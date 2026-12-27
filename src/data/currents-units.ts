// What the live map knows about a plant or a line beyond its place on the map: EIA's monthly list of every
// generating unit, each plant's output over the last year, the capacity operators credit it with, and the
// New England owners' public list of every line and transformer with its age. Parsers for the build
// (scripts/snapshot-currents-map.ts) and the shapes the app reads.

import type { MorePlant } from './currents-atlas.ts'

/** One generating unit in EIA's monthly inventory (Form EIA-860M). */
export interface Unit {
  id: string
  /** EIA's technology, e.g. "Natural Gas Fired Combined Cycle" */
  tech: string
  /** EIA's energy source code, e.g. NG */
  fuel: string
  /** prime mover code, e.g. CT */
  mover: string
  nameplate: number
  summer?: number
  winter?: number
  /** storage energy, MWh */
  mwh?: number
  /** first ran, or is due to: YYYY-MM */
  on: string
  /** planned to retire, or did: YYYY-MM */
  off?: string
  /** EIA's status in words, code left out */
  status: string
}
export interface FleetPlant {
  id: string
  name: string
  owner: string
  county: string
  state: string
  /** balancing authority code */
  ba: string
  sector: string
  at: [number, number]
  running: Unit[]
  planned: Unit[]
  retired: Unit[]
}
type PackedUnit = [string, number, string, string, number, number, number, number, string, string, number]
type PackedPlant = [string, string, number, string, string, string, number, number, number, PackedUnit[], PackedUnit[], PackedUnit[]]
export interface FleetFile {
  updatedAt: string
  /** month the inventory describes: YYYY-MM */
  month: string
  url: string
  words: string[]
  plants: PackedPlant[]
  /** by plant: net generation in MWh for each of the last twelve reported months */
  output?: Record<string, Record<string, number>>
}

export function packFleet(list: FleetPlant[], meta: { updatedAt: string; month: string; url: string }): FleetFile {
  const words = ['']
  const at = new Map([['', 0]])
  const w = (s: string) => {
    let n = at.get(s)
    if (n === undefined) at.set(s, (n = words.push(s) - 1))
    return n
  }
  const unit = (u: Unit): PackedUnit => [u.id, w(u.tech), u.fuel, u.mover, u.nameplate, u.summer ?? 0, u.winter ?? 0, u.mwh ?? 0, u.on, u.off ?? '', w(u.status)]
  return { ...meta, words, plants: list.map((p) => [p.id, p.name, w(p.owner), p.county, p.state, p.ba, w(p.sector), p.at[0], p.at[1], p.running.map(unit), p.planned.map(unit), p.retired.map(unit)]) }
}
export function unpackFleet(f: FleetFile): FleetPlant[] {
  const unit = (u: PackedUnit): Unit => ({ id: u[0], tech: f.words[u[1]], fuel: u[2], mover: u[3], nameplate: u[4], summer: u[5] || undefined, winter: u[6] || undefined, mwh: u[7] || undefined, on: u[8], off: u[9] || undefined, status: f.words[u[10]] })
  return f.plants.map((p) => ({ id: p[0], name: p[1], owner: f.words[p[2]], county: p[3], state: p[4], ba: p[5], sector: f.words[p[6]], at: [p[7], p[8]], running: p[9].map(unit), planned: p[10].map(unit), retired: p[11].map(unit) }))
}

interface Sheet { name: string; rows: string[][] }
const table = (rows: string[][], first: RegExp) => {
  const hi = rows.findIndex((r) => r.some((c) => first.test(c ?? '')))
  if (hi < 0) throw new Error(`no header row (${first.source})`)
  const head = rows[hi].map((h) => (h ?? '').replace(/\s+/g, ' ').trim())
  return {
    body: rows.slice(hi + 1),
    col: (re: RegExp, must = true) => {
      const i = head.findIndex((h) => re.test(h))
      if (i < 0 && must) throw new Error(`no ${re.source} column among ${head.slice(0, 14).join(' | ')}`)
      return i
    },
  }
}
const num = (s: string | undefined) => {
  const n = Number((s ?? '').replace(/,/g, ''))
  return (s ?? '').trim() && Number.isFinite(n) ? n : undefined
}
const r1 = (n: number | undefined) => (n === undefined ? undefined : Math.round(n * 10) / 10)

/** EIA-860M's workbook: its Operating, Planned and Retired sheets, one row per generating unit. */
export function parseEia860m(sheets: Sheet[]): FleetPlant[] {
  const plants = new Map<string, FleetPlant>()
  const read = (sheet: RegExp, into: 'running' | 'planned' | 'retired') => {
    const s = sheets.find((x) => sheet.test(x.name))
    if (!s) throw new Error(`no ${sheet.source} sheet among ${sheets.map((x) => x.name).join(', ')}`)
    const { body, col } = table(s.rows, /^Plant ID$/i)
    const c = { owner: col(/^Entity Name$/i), id: col(/^Plant ID$/i), name: col(/^Plant Name$/i), state: col(/^Plant State$/i), county: col(/^County$/i), ba: col(/^Balancing Authority Code$/i), sector: col(/^Sector$/i), gen: col(/^Generator ID$/i), mw: col(/^Nameplate Capacity \(MW\)$/i), sum: col(/^Net Summer Capacity/i), win: col(/^Net Winter Capacity/i), tech: col(/^Technology$/i), fuel: col(/^Energy Source Code$/i), mover: col(/^Prime Mover Code$/i), mwh: col(/^Nameplate Energy Capacity/i, false), mo: col(into === 'planned' ? /^Planned Operation Month$/i : /^Operating Month$/i), yr: col(into === 'planned' ? /^Planned Operation Year$/i : /^Operating Year$/i), offMo: col(into === 'retired' ? /^Retirement Month$/i : /^Planned Retirement Month$/i, false), offYr: col(into === 'retired' ? /^Retirement Year$/i : /^Planned Retirement Year$/i, false), status: col(/^Status$/i, false), lat: col(/^Latitude$/i), lng: col(/^Longitude$/i) }
    const month = (y: number, m: number, r: string[]) => {
      const yy = y < 0 ? 0 : (num(r[y]) ?? 0)
      const mm = m < 0 ? 0 : (num(r[m]) ?? 0)
      return yy > 1800 ? `${yy}${mm >= 1 && mm <= 12 ? `-${String(mm).padStart(2, '0')}` : ''}` : ''
    }
    for (const r of body) {
      const id = String(num(r[c.id]) ?? '')
      const nameplate = num(r[c.mw])
      if (!id || !r[c.gen] || nameplate === undefined) continue
      const lat = num(r[c.lat])
      const lng = num(r[c.lng])
      let p = plants.get(id)
      if (!p) plants.set(id, (p = { id, name: r[c.name], owner: r[c.owner], county: r[c.county], state: r[c.state], ba: r[c.ba] ?? '', sector: r[c.sector] ?? '', at: [Math.round((lng ?? 0) * 1e4) / 1e4, Math.round((lat ?? 0) * 1e4) / 1e4], running: [], planned: [], retired: [] }))
      p[into].push({ id: r[c.gen], tech: r[c.tech], fuel: r[c.fuel], mover: r[c.mover], nameplate: r1(nameplate)!, summer: r1(num(r[c.sum])), winter: r1(num(r[c.win])), mwh: c.mwh < 0 ? undefined : r1(num(r[c.mwh])), on: month(c.yr, c.mo, r), off: month(c.offYr, c.offMo, r) || undefined, status: into === 'retired' ? 'Retired' : c.status < 0 ? '' : (r[c.status] ?? '').replace(/^\([A-Z]+\)\s*/, '') })
    }
  }
  read(/^Operating$/i, 'running')
  read(/^Planned$/i, 'planned')
  read(/^Retired$/i, 'retired')
  // a plant all of whose units are long gone says nothing about the grid now
  return [...plants.values()].filter((p) => p.running.length || p.planned.length || p.retired.some((u) => (u.off ?? '') >= '2015')).sort((a, b) => Number(a.id) - Number(b.id))
}

/** A plant's year of output from Form EIA-923: net generation by month, newest last. */
export interface Output { months: string[]; mwh: number[] }
/** EIA-923's Page 1: net generation by plant, prime mover and fuel, a column per month. A month nobody has reported yet is blank or a dot. */
export function parseEia923(rows: string[][]): Map<string, Map<string, number>> {
  const { body, col } = table(rows, /^Plant Id$/i)
  const id = col(/^Plant Id$/i)
  const year = col(/^YEAR$/i)
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((m) => col(new RegExp(`^Netgen ${m}$`, 'i')))
  const out = new Map<string, Map<string, number>>()
  for (const r of body) {
    const p = String(num(r[id]) ?? '')
    const y = num(r[year])
    if (!p || p === '99999' || !y) continue
    const mine = out.get(p) ?? new Map<string, number>()
    out.set(p, mine)
    months.forEach((c, m) => {
      const v = num(r[c])
      if (v === undefined) return
      const k = `${y}-${String(m + 1).padStart(2, '0')}`
      mine.set(k, (mine.get(k) ?? 0) + v)
    })
  }
  return out
}

// ---------- capacity the operators credit ----------
/** PJM's published share of nameplate-like capacity (ICAP) that counts as accredited (UCAP), by class. */
export interface ClassRatings { title: string; year: string; url: string; auction: boolean; rates: Record<string, number> }
export function parseElcc(lines: string[], url: string): ClassRatings | null {
  const rates: Record<string, number> = {}
  for (const l of lines) {
    // the PDF breaks words into pieces: "Fixed - Tilt Solar 7 %"
    const m = l.replace(/\s+/g, ' ').replace(/ ?- ?/g, '-').replace(/ %/, '%').trim().match(/^([A-Z0-9][A-Za-z0-9 -]+?) (\d{1,3})%$/)
    if (m) rates[m[1]] = Number(m[2])
  }
  const year = lines.join(' ').match(/20\d\d\/20\d\d/)?.[0]
  if (!year || Object.keys(rates).length < 12) return null
  const auction = !/final/i.test(lines.slice(0, 4).join(' '))
  return { title: `${year} ${auction ? 'auction' : 'delivery year'} class ratings`, year, url, auction, rates }
}
/** The PJM classes a unit could be in. EIA's list does not say whether a panel tracks or a turbine burns two fuels, so there can be two. */
export function pjmClasses(u: Unit): string[] {
  const t = u.tech.toLowerCase()
  if (/offshore wind/.test(t)) return ['Offshore Wind']
  if (/wind/.test(t)) return ['Onshore Wind']
  if (/solar photovoltaic/.test(t)) return ['Fixed-Tilt Solar', 'Tracking Solar']
  if (/batter/.test(t)) {
    const h = u.mwh ? u.mwh / (u.summer || u.nameplate) : 0
    // PJM rates storage by how long it can hold its output; shorter than four hours has no class rate
    return h >= 9.9 ? ['10-hr Storage'] : h >= 7.9 ? ['8-hr Storage'] : h >= 5.9 ? ['6-hr Storage'] : h >= 3.9 ? ['4-hr Storage'] : []
  }
  if (/nuclear/.test(t)) return ['Nuclear']
  if (/combined cycle/.test(t)) return ['Gas Combined Cycle']
  if (/natural gas fired combustion turbine/.test(t)) return ['Gas Combustion Turbine', 'Gas Combustion Turbine Dual Fuel']
  if (/coal/.test(t)) return ['Coal']
  if (/natural gas steam/.test(t)) return ['Steam']
  if (/petroleum liquids/.test(t)) return u.mover === 'IC' ? ['Diesel Utility'] : u.mover === 'GT' ? ['Oil-Fired Combustion Turbine'] : u.mover === 'ST' ? ['Steam'] : []
  if (/landfill/.test(t)) return ['Landfill Intermittent']
  return []
}

/** A plant's credited capacity as its operator publishes it, summed over the operator's own entries for it. */
export interface Credit { iso: 'CAISO' | 'ISONE'; names: string[]; /** summer and winter, MW */ summer?: number; winter?: number; /** January to December, MW */ months?: number[] }
export interface CreditRow { name: string; state: string; fuel: string; summer?: number; winter?: number; months?: number[]; lead?: string }
/** ISO New England's monthly Seasonal Claimed Capability report: what each generator has shown it can make. */
export function parseScc(sheets: Sheet[]): { asOf: string; rows: CreditRow[] } {
  const s = sheets.find((x) => /^SCC_Report_Current$/i.test(x.name))
  if (!s) throw new Error('no SCC_Report_Current sheet')
  const { body, col } = table(s.rows, /^Asset ID$/i)
  const head = s.rows.find((r) => /^Asset ID$/i.test(r[0] ?? ''))!.map((h) => h.replace(/\s+/g, ' ').trim())
  const scc = head.flatMap((h, i) => (/^SCC \(MW\)$/i.test(h) ? [i] : []))
  // the row above names the halves of the table: summer first, then winter
  const over = s.rows[s.rows.findIndex((r) => /^Asset ID$/i.test(r[0] ?? '')) - 1] ?? []
  const at = (re: RegExp) => over.findIndex((x) => re.test(x ?? ''))
  if (scc.length !== 2 || at(/^Summer/i) < 0 || at(/^Winter/i) < 0) throw new Error('the summer and winter columns moved')
  const [first, second] = scc
  const summerFirst = at(/^Summer/i) < at(/^Winter/i)
  const c = { name: col(/^Generator Name$/i), status: col(/^Generator Status$/i), state: col(/^State$/i), fuel: col(/^Fuel Type$/i), lead: col(/^LP Name$/i) }
  return {
    asOf: over.find((x) => /^\d{4}-\d\d-\d\d$/.test(x ?? '')) ?? '',
    rows: body.filter((r) => /^active$/i.test(r[c.status] ?? '')).map((r) => ({ name: r[c.name], state: r[c.state], fuel: r[c.fuel], lead: r[c.lead], summer: num(r[summerFirst ? first : second]), winter: num(r[summerFirst ? second : first]) })),
  }
}
/** California ISO's Net Qualifying Capacity list: the megawatts each resource counts for, month by month. */
export function parseNqc(sheets: Sheet[]): { year: string; rows: CreditRow[] } {
  const s = sheets.find((x) => /^20\d\d NQC List$/i.test(x.name))
  if (!s) throw new Error('no NQC List sheet')
  const { body, col } = table(s.rows, /^Resource ID$/i)
  const mo = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'].map((m) => col(new RegExp(`^${m}$`, 'i')))
  const c = { id: col(/^Resource ID$/i), name: col(/^Generator Name$/i) }
  return { year: s.name.slice(0, 4), rows: body.filter((r) => r[c.id] && r[c.name]).map((r) => ({ name: r[c.name], state: 'CA', fuel: r[c.id], months: mo.map((i) => num(r[i]) ?? 0) })) }
}

const GENERIC = new Set('the and of at power plant station generating generation energy center centre facility project llc lp inc company co hydro hydroelectric hydropower nuclear solar photovoltaic pv wind windfarm farm farms park storage battery bess battey ess cogeneration cogen cc ct gt st ic unit units gen no electric dam powerhouse aggregate aggregated grid csf block sta sys project projects'.split(' '))
/** The words that tell one plant from another, without the kind of plant it is or its unit numbers. */
export const plantCore = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w && !GENERIC.has(w))
const unitless = (w: string[]) => w.filter((x) => !/^\d+[a-z]{0,2}$|^[a-z]\d*$/.test(x))
/** The kinds of plant a name or fuel code can stand for; empty when it does not say. */
function kindOf(s: string, state: string): string[] {
  const t = ` ${s.toLowerCase().replace(/[^a-z]+/g, ' ')} `
  if (/ (sun|solar|slr|sr|pv) /.test(t) || (state === 'CA' && /solar|_s(o)?l?r/i.test(s))) return ['solar', 'battery']
  if (/ (bat|bess|storage|battery|bt|bx|ess) /.test(t)) return ['battery', 'solar', 'wind']
  if (/ (wnd|wind|wd) /.test(t)) return ['wind', 'battery']
  if (/ (nuc|nuclear) /.test(t)) return ['nuclear']
  if (/ (wat|hydro) /.test(t)) return ['hydro']
  return []
}
export interface PlantName { key: string; state: string; names: string[]; mw: number; fuel: string }
/**
 * The operator's entries matched to plants by name, or not at all: the telling words must be the same, one plant only
 * in the state may have them, the fuel must agree where the entry gives one, and the sum may not be more than the plant can make.
 */
export function matchCredits(rows: CreditRow[], plants: PlantName[], iso: Credit['iso']): Record<string, Credit> {
  const index = new Map<string, Set<string>>()
  const by = new Map(plants.map((p) => [p.key, p]))
  const put = (state: string, words: string[], key: string) => {
    if (words.join('').length < 4) return
    const k = `${state}|${words.join(' ')}`
    index.set(k, (index.get(k) ?? new Set()).add(key))
  }
  for (const p of plants) for (const n of p.names) {
    const w = plantCore(n)
    put(p.state, w, p.key)
  }
  const got = new Map<string, CreditRow[]>()
  for (const r of rows) {
    const kinds = kindOf(iso === 'CAISO' ? `${r.name} ${r.fuel.split('_').at(-1)}` : r.fuel, r.state)
    const w = plantCore(r.name)
    const find = (words: string[]) => [...(index.get(`${r.state}|${words.join(' ')}`) ?? [])].filter((k) => !kinds.length || !by.get(k)!.fuel || kinds.includes(by.get(k)!.fuel))
    const exact = find(w)
    // "Dighton 2" may be a unit of Dighton, but "Blythe Solar 1" is not a unit of Blythe Solar 2
    const hit = exact.length === 1 ? exact : exact.length ? [] : find(unitless(w))
    if (hit.length === 1) got.set(hit[0], [...(got.get(hit[0]) ?? []), r])
  }
  const out: Record<string, Credit> = {}
  const sum = (l: (number | undefined)[]) => (l.every((x) => x === undefined) ? undefined : Math.round(l.reduce((a: number, x) => a + (x ?? 0), 0) * 10) / 10)
  for (const [key, l] of got) {
    const c: Credit = { iso, names: l.map((x) => x.name), summer: sum(l.map((x) => x.summer)), winter: sum(l.map((x) => x.winter)), months: l[0].months ? l[0].months.map((_, m) => sum(l.map((x) => x.months?.[m])) ?? 0) : undefined }
    const top = Math.max(c.summer ?? 0, c.winter ?? 0, ...(c.months ?? []))
    // more than the plant can make means the wrong plant, or a second one of the same name
    if (by.get(key)!.mw > 0 && top <= by.get(key)!.mw * 1.2 + 1) out[key] = c
  }
  return out
}

// ---------- New England's transmission owners' asset list ----------
export interface LineAsset { owner: string; no: string; kv: number; from: string; to: string; state: string; miles?: number; since?: string; conductor?: string; under: string; cable?: string; structure?: string; structures?: number; material?: string; original?: string; inspected?: string; next?: string }
export interface GearAsset { owner: string; id: string; kv: string; sub: string; state: string; made?: string; since?: string; inspected?: string }
/** ISO New England posts the owners' list of pool lines, control houses and transformers each December, with the year each went in. */
export function parsePtf(sheets: Sheet[]): { lines: LineAsset[]; transformers: GearAsset[] } {
  const some = (s: string | undefined) => (s && !/^(n\/?a|-|tbd|unknown)$/i.test(s) ? s : undefined)
  const yr = (s: string | undefined) => s?.match(/^(1[89]|20)\d\d/)?.[0]
  // the workbook spells out its structure codes on its first sheet: "SCHF", "Single-Circuit H-Frame"
  const codes = new Map((sheets.find((s) => /^Legend/i.test(s.name))?.rows ?? []).filter((r) => /^[A-Z]{4}$/.test(r[0] ?? '') && r[1]).map((r) => [r[0], r[1]]))
  const l = sheets.find((s) => /Transmission Lines$/i.test(s.name))
  if (!l) throw new Error('no Transmission Lines sheet')
  const t = table(l.rows, /^Line Number$/i)
  const c = { owner: t.col(/^Primary Equipment Owner/i), no: t.col(/^Line Number/i), kv: t.col(/^kV/i), from: t.col(/^Station$/i), to: t.col(/^Station2/i), state: t.col(/^State/i), mi: t.col(/^Circuit Length/i), since: t.col(/^In-Service Year/i), cond: t.col(/Conductor Type/i), under: t.col(/^OH or/i), cable: t.col(/^UG Line/i), st: t.col(/Primary Structure Type/i), n: t.col(/Number of Structures/i), mat: t.col(/Structure Material/i), orig: t.col(/Original Structures/i), last: t.col(/Last Comprehensive/i), next: t.col(/Next Planned/i) }
  const lines = t.body.filter((r) => r[c.no] && num(r[c.kv])).map((r): LineAsset => ({ owner: r[c.owner], no: r[c.no], kv: num(r[c.kv])!, from: r[c.from], to: r[c.to], state: r[c.state], miles: num(r[c.mi]) ? Math.round(num(r[c.mi])! * 100) / 100 : undefined, since: yr(r[c.since]), conductor: some(r[c.cond]), under: r[c.under], cable: some(r[c.cable]), structure: codes.get(r[c.st]) ?? some(r[c.st]), structures: num(r[c.n]), material: some(r[c.mat]), original: some(r[c.orig]), inspected: yr(r[c.last]), next: yr(r[c.next]) }))
  const x = sheets.find((s) => /Transformers$/i.test(s.name))
  if (!x) throw new Error('no Transformers sheet')
  const u = table(x.rows, /^Transformer ID$/i)
  const d = { owner: u.col(/^Primary Equipment Owner/i), id: u.col(/^Transformer ID/i), kv: u.col(/^kV/i), sub: u.col(/^Substation Name/i), state: u.col(/^State/i), made: u.col(/Manufacture Year/i), since: u.col(/In Service Year/i), last: u.col(/Last Offline/i) }
  return { lines, transformers: u.body.filter((r) => r[d.id] && r[d.sub]).map((r) => ({ owner: r[d.owner], id: r[d.id], kv: r[d.kv], sub: r[d.sub], state: r[d.state], made: yr(r[d.made]), since: yr(r[d.since]), inspected: yr(r[d.last]) })) }
}

/** currents-mapfacts.json */
export interface MapFacts {
  updatedAt: string
  sources: Record<string, { title: string; url: string; asOf: string }>
  elcc: ClassRatings[]
  /** by EIA plant number, or "osm:" and the map id where there is none */
  credits: Record<string, Credit>
  /** by the map id of the line */
  lines: Record<string, LineAsset[]>
  /** by the map id of the substation */
  transformers: Record<string, GearAsset[]>
  /** plants of 5 MW and up that EIA lists and the map's index lacks */
  more?: MorePlant[]
  /** EIA's number for plants in the index without one, by map id */
  numbers?: Record<string, string>
}
