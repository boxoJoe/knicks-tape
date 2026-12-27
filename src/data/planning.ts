// Currents' planning data: the transmission projects each region has planned or
// under construction.
// Everything here is read from a published source; a field the source leaves out
// stays undefined and the app says so.

// ---------- transmission projects ----------
export type TxStatus = 'concept' | 'proposed' | 'planned' | 'building'
export const TX_STATUS: Record<TxStatus, string> = { building: 'Under construction', planned: 'Planned', proposed: 'Proposed', concept: 'Concept' }
export interface TxProject {
  id: string
  /** planning region id, as in PLANNING_REGIONS */
  region: string
  name: string
  /** the program or larger project it belongs to */
  group?: string
  owner?: string
  states: string[]
  status: TxStatus
  /** expected in service: YYYY-MM-DD, or YYYY-MM when the source gives only a month or season */
  due?: string
  /** dollars */
  cost?: number
  /** what the source says when it gives no figure of its own */
  costNote?: string
  kv?: number
  driver?: string
  /** the stations it runs between or sits at, as the source names them */
  ends?: string[]
  /** where the work is, when the source says (a county) */
  place?: string
  /** circuit miles, new and rebuilt */
  miles?: number
  /** the source's own words on progress, e.g. "Delay - Mitigation" or "60% complete" */
  progress?: string
}
export interface TxSource {
  region: string
  title: string
  url: string
  /** when the operator published this edition */
  published: string
  /** projects on the list already in service or cancelled, which the app leaves out */
  done: number
  cancelled: number
}

/** The highest voltage a description mentions, in kV. */
export const topKv = (s: string) => {
  const all = [...s.matchAll(/(\d{2,3}(?:\.\d+)?(?:\s*\/\s*\d{2,3}(?:\.\d+)?)*)\s*-?\s*kV/gi)].flatMap((m) => m[1].split('/').map(Number)).filter((n) => n >= 34 && n <= 800)
  return all.length ? Math.max(...all) : undefined
}
export const txStatus = (s: string): TxStatus | 'done' | 'cancelled' | null =>
  /cancel|withdrawn/i.test(s) ? 'cancelled' : /in.?service|complete/i.test(s) ? 'done' : /construction/i.test(s) ? 'building' : /planned/i.test(s) ? 'planned' : /proposed/i.test(s) ? 'proposed' : /concept/i.test(s) ? 'concept' : null

/** ISO New England's RSP Project List or Asset Condition List: one row per project, the newest status and cost columns last. */
export function parseIsoneProjects(rows: string[][], kind: 'RSP' | 'ACL'): TxRead {
  const hi = rows.findIndex((r) => r.some((c) => /^Primary Driver/i.test(c)))
  if (hi < 0) throw new Error('no header row')
  const head = rows[hi].map((h) => h.replace(/\s+/g, ' ').trim())
  const col = (re: RegExp) => head.findIndex((h) => re.test(h))
  const last = (re: RegExp) => head.findLastIndex((h) => re.test(h))
  const c = { driver: 0, id: col(/^(Project|Asset Condition) ID$/i), state: col(/^State$/i), owner: col(/^Primary Equipment Owner/i), due: col(/In-Service/i), group: col(/^(Major Project|Asset Condition Grouping)$/i), name: col(/^(Project|Description)$/i), status: last(/^\w{3} ?-\d\d Status$/i), cost: last(/Estimated PTF Costs$/i) }
  if (c.id < 0 || c.name < 0 || c.status < 0) throw new Error(`columns moved: ${head.slice(0, 12).join(' | ')}`)
  const out: TxProject[] = []
  const built: BuiltWork[] = []
  let done = 0
  let cancelled = 0
  for (const r of rows.slice(hi + 1)) {
    const st = txStatus(r[c.status] ?? '')
    if (st === 'done') done++
    else if (st === 'cancelled') cancelled++
    if (!st || st === 'cancelled' || !r[c.id]) continue
    const name = (r[c.name] || r[c.group] || '').replace(/\s+/g, ' ').trim()
    const money = Number((r[c.cost] ?? '').replace(/[$,\s]/g, ''))
    const note = (r[c.cost] ?? '').replace(/\s+/g, ' ')
    if (st === 'done') {
      if (/^\d{4}-\d\d-\d\d$/.test(r[c.due] ?? '')) built.push({ id: `${kind} ${r[c.id]}`, region: 'ISONE', name: tidy(name, 160), owner: r[c.owner] || undefined, states: (r[c.state] ?? '').split(/[^A-Z]+/).filter((x) => x.length === 2), on: r[c.due], kv: topKv(`${name} ${r[c.group] ?? ''}`), cost: money > 0 ? money : undefined })
      continue
    }
    out.push({
      id: `${kind} ${r[c.id]}`,
      region: 'ISONE',
      name,
      group: r[c.group]?.replace(/\s+/g, ' ') || undefined,
      owner: r[c.owner] || undefined,
      states: (r[c.state] ?? '').split(/[^A-Z]+/).filter((s) => s.length === 2),
      status: st,
      due: /^\d{4}-\d\d-\d\d$/.test(r[c.due] ?? '') ? r[c.due] : undefined,
      cost: money > 0 ? money : undefined,
      costNote: !(money > 0) && note && !/^(NR|TBD|N\/A)$/i.test(note) ? note : undefined,
      kv: topKv(`${name} ${r[c.group] ?? ''}`),
      driver: r[c.driver] || undefined,
    })
  }
  return { projects: out, done, cancelled, built }
}

const tidy = (s: string | undefined, max = 220) => {
  const t = (s ?? '').replace(/_x000D_/g, ' ').replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : t
}
const dollars = (s: string | undefined) => {
  const n = Number((s ?? '').replace(/[$,\s]/g, ''))
  return n > 0 ? Math.round(n) : undefined
}
const usDay = (s: string | undefined) => {
  const m = s?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : /^\d{4}-\d\d-\d\d$/.test(s ?? '') ? s : undefined
}
/** Work the operator lists as finished: what the live map shows on a line's or substation's card. */
export interface BuiltWork {
  id: string
  region: string
  name: string
  owner?: string
  states: string[]
  /** the day it went into service, as the operator gives it */
  on: string
  kv?: number
  cost?: number
  ends?: string[]
  miles?: number
}
/** currents-built.json: finished work, by list. Each row: id, name, owner, in service, kV, cost, the substations it was placed at (lng, lat, ...). */
export interface BuiltFile {
  updatedAt: string
  lists: Record<string, { region: string; title: string; url: string; published: string; rows: [string, string, string, string, number, number, number[]][] }>
}
export interface TxRead { projects: TxProject[]; done: number; cancelled: number; built?: BuiltWork[] }
const STATES = /\b(AL|AZ|AR|CA|CO|CT|DE|DC|FL|GA|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)\b/g
const statesIn = (s: string | undefined) => [...new Set((s ?? '').match(STATES) ?? [])]
/** Column finder over a header row: the first header that matches. */
const finder = (rows: string[][], first: RegExp) => {
  const hi = rows.findIndex((r) => first.test(r[0] ?? ''))
  if (hi < 0) throw new Error('no header row')
  const head = rows[hi].map((h) => h.replace(/\s+/g, ' ').trim())
  return { body: rows.slice(hi + 1), col: (re: RegExp) => {
    const i = head.findIndex((h) => re.test(h))
    if (i < 0) throw new Error(`no ${re.source} column`)
    return i
  } }
}

/** PJM's transmission construction status file (projectCostUpgrades.xml): baseline, supplemental and network upgrades. Costs are in millions. */
export function parsePjmProjects(xml: string): TxRead {
  const out: TxRead & { built: BuiltWork[] } = { projects: [], done: 0, cancelled: 0, built: [] }
  const un = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(+n)).replace(/&amp;/g, '&')
  for (const m of xml.matchAll(/<Upgrade>([\s\S]*?)<\/Upgrade>/g)) {
    const f = (k: string) => un(m[1].match(new RegExp(`<${k}>([\\s\\S]*?)</${k}>`))?.[1] ?? '').trim()
    // PJM's codes: IS in service, UC under construction, EP engineering and procurement, PL planned, Active (a generator's upgrade still in the queue), W withdrawn
    const code = f('Status')
    if (code === 'IS') out.done++
    else if (/^(cancelled|w)$/i.test(code)) out.cancelled++
    const status: TxStatus | null = /^UC/.test(code) ? 'building' : /^(EP|PL|On Hold)$/.test(code) ? 'planned' : code === 'Active' ? 'proposed' : null
    const cost = Number(f('CostEstimate'))
    const kv = f('Voltage').split(/[^\d.]+/).map(Number).filter((n) => n >= 34 && n <= 800)
    const on = code === 'IS' ? usDay(f('ActualInServiceDate')) : undefined
    if (on) out.built.push({ id: f('UpgradeId'), region: 'PJM', name: tidy(f('Description'), 160), owner: f('TransmissionOwner') || undefined, states: statesIn(f('State')), on, kv: kv.length ? Math.max(...kv) : undefined, cost: cost > 0 ? Math.round(cost * 1e6) : undefined, ends: f('Location').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 4) })
    if (!status) continue
    const pct = Number(f('PercentComplete'))
    out.projects.push({
      id: f('UpgradeId'),
      region: 'PJM',
      name: tidy(f('Description')),
      owner: f('TransmissionOwner') || undefined,
      states: statesIn(f('State')),
      status,
      due: usDay(f('RevisedInServiceDate')) ?? usDay(f('ProjectedInServiceDate')),
      cost: cost > 0 ? Math.round(cost * 1e6) : undefined,
      kv: kv.length ? Math.max(...kv) : undefined,
      driver: [f('ProjectType'), f('Driver')].filter(Boolean).join(': ') || undefined,
      ends: f('Location').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 4),
      progress: code === 'On Hold' ? 'On hold' : code === 'EP' ? 'Engineering and procurement' : pct > 0 && pct < 100 ? `${pct}% complete` : undefined,
    })
  }
  if (!out.projects.length) throw new Error('no upgrades read')
  return out
}

/** ERCOT's Transmission Project and Information Tracking workbook, public version (no costs in it). The people named in it are left out. */
export function parseErcotProjects(sheets: { name: string; rows: string[][] }[]): TxRead {
  const out: TxRead & { built: BuiltWork[] } = { projects: [], done: 0, cancelled: 0, built: [] }
  for (const s of sheets) {
    const kind = s.name.match(/^(Future|Planned|Completed|Cancell?ed)TPIT/i)?.[1].toLowerCase()
    if (!kind) continue
    const { body, col } = finder(s.rows, /^ERCOT Project Number/i)
    if (kind[0] === 'c') {
      const n = body.filter((r) => r[0]).length
      if (kind === 'completed') {
        out.done += n
        const c = { title: col(/^Project Title/i), from: col(/from. Location/i), to: col(/to. Location/i), owner: col(/^Transmission Owner \(/i), on: col(/^Actual In-Service/i), kv: col(/^Service Level/i), nu: col(/Miles New/i), re: col(/Miles Rebuilt/i) }
        for (const r of body) {
          const on = usDay(r[c.on])
          if (!r[0] || !on) continue
          const miles = (Number(r[c.nu]) || 0) + (Number(r[c.re]) || 0)
          const kv = Math.max(0, ...(r[c.kv] ?? '').split(/[^\d.]+/).map(Number).filter((x) => x >= 34 && x <= 800))
          out.built.push({ id: `TPIT ${r[0]}`, region: 'ERCOT', name: tidy(r[c.title], 160), owner: r[c.owner] || undefined, states: ['TX'], on, kv: kv || undefined, ends: [r[c.from], r[c.to]].map((x) => (x ?? '').trim()).filter((x) => /[a-z]{3}/i.test(x)), miles: miles > 0 ? Math.round(miles * 10) / 10 : undefined })
        }
      } else out.cancelled += n
      continue
    }
    const c = { title: col(/^Project Title/i), desc: col(/^Project Description/i), from: col(/from. Location/i), to: col(/to. Location/i), status: col(/^Transmission Status/i), owner: col(/^Transmission Owner \(/i), due: col(/^Projected In-Service/i), kv: col(/^Service Level/i), nu: col(/Miles New/i), re: col(/Miles Rebuilt/i), county: col(/^County Location for Sub/i), county2: col(/^County Location for End/i), tier: col(/^Planning Charter Tier/i) }
    for (const r of body) {
      if (!r[0] || !r[c.title]) continue
      const raw = r[c.status] ?? ''
      const st = txStatus(raw)
      if (st === 'done' || st === 'cancelled') {
        out[st]++
        continue
      }
      const miles = (Number(r[c.nu]) || 0) + (Number(r[c.re]) || 0)
      const kv = Math.max(0, ...(r[c.kv] ?? '').split(/[^\d.]+/).map(Number).filter((n) => n >= 34 && n <= 800))
      out.projects.push({
        id: `TPIT ${r[0]}`,
        region: 'ERCOT',
        name: tidy(r[c.title]),
        states: ['TX'],
        owner: r[c.owner] || undefined,
        // a blank status is on the operator's planned list, so it is shown as planned
        status: st ?? (/concept/i.test(raw) ? 'concept' : 'planned'),
        due: usDay(r[c.due]),
        kv: kv || undefined,
        driver: r[c.tier] ? `ERCOT ${r[c.tier]}` : undefined,
        ends: [r[c.from], r[c.to]].map((x) => (x ?? '').trim()).filter((x) => /[a-z]{3}/i.test(x)),
        place: [...new Set([r[c.county], r[c.county2]].filter(Boolean))].join(' and ') || undefined,
        miles: miles > 0 ? Math.round(miles * 10) / 10 : undefined,
      })
    }
  }
  if (!out.projects.length) throw new Error('no projects read')
  return out
}

/** SPP's quarterly project tracking report: Appendix 1 (every upgrade) and Appendix 2 (how far the late ones have got). */
export function parseSppProjects(one: string[][], two: string[][]): TxRead {
  const out: TxRead & { built: BuiltWork[] } = { projects: [], done: 0, cancelled: 0, built: [] }
  const building = new Set<string>()
  if (two.length) {
    const { body, col } = finder(two, /^NTC ID/i)
    const [u, k] = [col(/^Upgrade ID/i), col(/^Construction Status/i)]
    for (const r of body) if (/in progress/i.test(r[k] ?? '')) building.add(r[u])
  }
  const { body, col } = finder(one, /^NTC ID/i)
  const c = { uid: col(/^UID$/i), owner: col(/^Project Owner$/i), state: col(/^State/i), group: col(/^Project Name/i), name: col(/^Upgrade Name/i), type: col(/^Project Type/i), due: col(/^Project Owner Indicated/i), study: col(/^Source Study/i), cost: col(/^Current Cost/i), status: col(/^Project Status/i), from: col(/^From Bus Name/i), to: col(/^To Bus Name/i), kv: col(/^Voltages/i), nu: col(/^Number of New/i), re: col(/^Number of Rebuild/i) }
  for (const r of body) {
    if (!r[c.uid]) continue
    const raw = r[c.status] ?? ''
    const done = /^(complete|in service)/i.test(raw)
    if (done) out.done++
    if (/withdrawn|cancel/i.test(raw)) {
      out.cancelled++
      continue
    }
    const miles = (Number(r[c.nu]) || 0) + (Number(r[c.re]) || 0)
    const kv = (r[c.kv] ?? '').split(/[^\d.]+/).map(Number).filter((n) => n >= 34 && n <= 800)
    if (done) {
      const on = usDay(r[c.due])
      if (on && on <= new Date().toISOString().slice(0, 10)) out.built.push({ id: `SPP ${r[c.uid]}`, region: 'SPP', name: tidy(r[c.name] || r[c.group], 160), owner: r[c.owner] || undefined, states: statesIn(r[c.state]), on, kv: kv.length ? Math.max(...kv) : undefined, cost: dollars(r[c.cost]), ends: [r[c.from], r[c.to]].map((x) => (x ?? '').trim()).filter(Boolean), miles: miles > 0 ? Math.round(miles * 10) / 10 : undefined })
      continue
    }
    out.projects.push({
      id: `SPP ${r[c.uid]}`,
      region: 'SPP',
      name: tidy(r[c.name] || r[c.group]),
      group: r[c.group] && r[c.group] !== r[c.name] ? tidy(r[c.group], 120) : undefined,
      owner: r[c.owner] || undefined,
      states: statesIn(r[c.state]),
      // a notification to construct with conditions, or one still pending, is not yet a commitment to build
      status: building.has(r[c.uid]) ? 'building' : /estimate window|pending/i.test(raw) ? 'proposed' : 'planned',
      due: usDay(r[c.due]),
      cost: dollars(r[c.cost]),
      kv: kv.length ? Math.max(...kv) : undefined,
      driver: [r[c.type], r[c.study]].filter(Boolean).join(', ') || undefined,
      ends: [r[c.from], r[c.to]].map((x) => (x ?? '').trim()).filter(Boolean),
      miles: miles > 0 ? Math.round(miles * 10) / 10 : undefined,
      progress: raw || undefined,
    })
  }
  if (!out.projects.length) throw new Error('no upgrades read')
  return out
}

/** A line of a PDF table: text runs with where they start. */
type Bits = { page: number; y: number; bits: { x: number; s: string; w: number }[] }
/** The runs of a line whose middle falls between two x positions. */
const between = (l: Bits, a: number, b: number) => l.bits.filter((t) => t.x + t.w / 2 >= a && t.x + t.w / 2 < b).map((t) => t.s.trim()).join(' ').replace(/\s+/g, ' ').trim()
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** California ISO's Transmission Development Forum workbook (PDF): each approved project's current date and status. */
export function parseCaisoProjects(lines: Bits[]): TxRead {
  const out: TxRead = { projects: [], done: 0, cancelled: 0 }
  let last: { p: TxProject; page: number; y: number } | null = null
  for (const l of lines) {
    const id = l.bits[0]?.s.trim() ?? ''
    if (!/^\d{2,4}(-\d{2,4})?-[A-Z]{1,2}-\d+[a-z]?$/.test(id)) {
      // the rest of a long name sits on the lines below, in the name column
      if (last && l.page === last.page && l.y - last.y < 12 && l.bits[0] && Math.abs(l.bits[0].x - (last.p as TxProject & { x?: number }).x!) < 3 && l.bits[0].w > 6) {
        last.p.name = tidy(`${last.p.name} ${l.bits[0].s}`)
        last.y = l.y
      }
      continue
    }
    last = null
    const si = l.bits.findIndex((b) => /^(in-?flight|initiating|permitting|construction|cancell?ed|in-service|completed?|on hold|engineering|design|planning)\b/i.test(b.s.trim()) && b.x > 330)
    if (si < 0) continue
    const raw = l.bits[si].s.trim()
    const st = txStatus(raw)
    if (st === 'done' || st === 'cancelled') {
      out[st]++
      continue
    }
    // the date just left of the status is the current one
    const dates = l.bits.slice(2, si).map((b) => b.s.trim()).filter((s) => /^[A-Z][a-z]{2}-\d\d$/.test(s))
    const d = dates.at(-1)
    const name = l.bits[1]?.s.trim() ?? ''
    const p: TxProject & { x?: number } = {
      id: `CAISO ${id}`,
      region: 'CAISO',
      name: tidy(name),
      owner: l.bits[2]?.s.trim() || undefined,
      states: ['CA'],
      status: /construction/i.test(raw) ? 'building' : 'planned',
      due: d ? `20${d.slice(4)}-${String(MON.indexOf(d.slice(0, 3).toLowerCase()) + 1).padStart(2, '0')}` : undefined,
      driver: /-R-/.test(id) ? 'Reliability' : /-P-/.test(id) ? 'Policy' : /-E-/.test(id) ? 'Economic' : undefined,
      progress: raw,
    }
    Object.defineProperty(p, 'x', { value: l.bits[1]?.x, enumerable: false })
    out.projects.push(p)
    last = { p, page: l.page, y: l.y }
  }
  for (const p of out.projects) p.kv = topKv(p.name)
  if (out.projects.length < 20) throw new Error(`only ${out.projects.length} projects read`)
  return out
}

/** NYISO's Gold Book, Table VII: proposed transmission facilities. */
export function parseNyisoProjects(lines: Bits[]): TxRead {
  const out: TxRead = { projects: [], done: 0, cancelled: 0 }
  const on = new Set(lines.filter((l) => l.bits.some((b) => /^Table VII: Proposed Transmission/.test(b.s))).map((l) => l.page))
  let n = 0
  for (const l of lines) {
    if (!on.has(l.page)) continue
    // season and year mark a project row: "S 2028", "W 2030" or "In-Service 2025"
    const yi = l.bits.findIndex((b) => /^20[2-4]\d$/.test(b.s.trim()) && b.x > 335 && b.x < 362)
    if (yi < 1) continue
    const season = between(l, 318, 345)
    const year = l.bits[yi].s.trim()
    n++
    if (/in-?service/i.test(season)) {
      out.done++
      continue
    }
    const owner = between(l, 72, 122)
    const a = between(l, 122, 196)
    const b = between(l, 196, 276)
    const what = between(l, 276, 318)
    const kv = between(l, 385, 418).split(/[^\d.]+/).map(Number).filter((v) => v >= 34 && v <= 800)
    const desc = between(l, 482, 726)
    if (!a || !owner) continue
    const miles = Number(what)
    if (miles < 0) continue // the retired half of a rebuild
    out.projects.push({
      id: `NYISO VII-${n}`,
      region: 'NYISO',
      name: tidy(desc || `${a}${b && b !== a ? ` to ${b}` : ''} ${what}`),
      owner,
      states: ['NY'],
      status: 'proposed',
      due: `${year}-${/^S/i.test(season) ? '06' : '12'}`,
      kv: kv.length ? Math.max(...kv) : undefined,
      ends: [...new Set([a, b].filter((x) => x && !/^(N\/?A|TBD|-)$/.test(x)))],
      miles: miles > 0 ? miles : undefined,
    })
  }
  if (out.projects.length < 20) throw new Error(`only ${out.projects.length} rows read`)
  return out
}

/** South Carolina's list of planned projects of $2 million and up: one project a page, each under fixed headings. */
export function parseScrtpProjects(lines: Bits[]): TxRead {
  const out: TxRead = { projects: [], done: 0, cancelled: 0 }
  const text = (l: Bits) => l.bits.map((b) => b.s).join(' ').replace(/\s+/g, ' ').trim()
  const HEADS = /^(Project ID|Project Description|Project Need|Project Status|Planned In-Service Date|Estimated Project Cost)$/
  for (const page of new Set(lines.map((l) => l.page))) {
    const ls = lines.filter((l) => l.page === page).map(text).filter(Boolean)
    const i = ls.indexOf('Project ID')
    if (i < 1) continue
    const part = (h: string) => {
      const a = ls.indexOf(h)
      if (a < 0) return ''
      const b = ls.findIndex((x, k) => k > a && HEADS.test(x))
      return ls.slice(a + 1, b < 0 ? undefined : b).join(' ')
    }
    // the name runs from below the page's own title down to the first heading
    const t = ls.findIndex((x) => /5 Year Budget/i.test(x))
    const name = ls.slice(t + 1, i).join(' ')
    const st = txStatus(part('Project Status'))
    if (st === 'done' || st === 'cancelled') {
      out[st]++
      continue
    }
    if (!name) continue
    const due = part('Planned In-Service Date').match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/)
    const cost = part('Estimated Project Cost').match(/\$ ?[\d,]+/g)?.at(-1)
    const raw = part('Project Status')
    out.projects.push({
      id: `SCRTP ${part('Project ID')}`,
      region: 'SCRTP',
      name: tidy(name),
      owner: /santee cooper/i.test(ls.slice(0, t).join(' ')) ? 'Santee Cooper' : 'Dominion Energy South Carolina',
      states: ['SC'],
      // "In Progress" covers design as well as building, so it is not called construction
      status: st ?? 'planned',
      // the list has a "4/31": a day that does not exist leaves the month
      due: due ? `20${due[3].slice(-2)}-${due[1].padStart(2, '0')}${+due[2] > new Date(2000 + +due[3].slice(-2), +due[1], 0).getDate() ? '' : `-${due[2].padStart(2, '0')}`}` : undefined,
      cost: dollars(cost?.replace('$', '')),
      kv: topKv(name) ?? topKv(part('Project Description')),
      driver: tidy(part('Project Need'), 140) || undefined,
      progress: raw || undefined,
    })
  }
  if (out.projects.length < 10) throw new Error(`only ${out.projects.length} projects read`)
  return out
}

/** The owners NorthernGrid's study scope abbreviates. */
const NG_OWNER: Record<string, string> = { IPCO: 'Idaho Power', PGN: 'Portland General Electric', AVA: 'Avista', NEVP: 'NV Energy', BPA: 'Bonneville Power Administration', PSEI: 'Puget Sound Energy', NWMT: 'NorthWestern Energy', PACE: 'PacifiCorp', PACW: 'PacifiCorp', PAC: 'PacifiCorp' }
/** NorthernGrid's study scope: the members' committed and uncommitted projects, and those other developers submitted. */
export function parseNorthernGridProjects(lines: Bits[]): TxRead {
  const out: TxRead = { projects: [], done: 0, cancelled: 0 }
  let on: 'planned' | 'proposed' | 'other' | null = null
  let last: TxProject | null = null
  for (const l of lines) {
    const s = l.bits.map((b) => b.s).join(' ').replace(/\s+/g, ' ').trim()
    if (/^Committed Projects$/i.test(s)) on = 'planned'
    else if (/^Uncommitted Projects$/i.test(s)) on = 'proposed'
    else if (/^Non-Incumbent Transmission Projects$/i.test(s)) on = 'other'
    else if (on && /^[A-Z][A-Za-z -]{6,60}$/.test(s) && !/^\d/.test(s) && l.bits[0].x < 80 && !/Study Scope/.test(s) && s.split(' ').length < 7) {
      if (on !== 'other') on = null
      last = null
      continue
    }
    if (!on) continue
    const m = s.match(/^(\d{1,2})\. ?(.+)$/)
    if (!m) {
      if (last && on === 'proposed' && l.bits[0].x > 100 && !/Study Scope/.test(s) && !/^\d+$/.test(s)) last.name = tidy(`${last.name} ${s}`)
      last = null
      continue
    }
    const own = on === 'other' ? null : m[2].match(/^((?:[A-Z]{3,4}(?:, )?)+) (.+)$/)
    if (on !== 'other' && !own) continue
    const name = own ? own[2] : m[2]
    last = {
      id: `NG ${on === 'other' ? 'N' : on === 'planned' ? 'C' : 'U'}${m[1]}`,
      region: 'NorthernGrid',
      name: tidy(name),
      owner: own ? own[1].split(', ').map((c) => NG_OWNER[c] ?? c).join(' and ') : undefined,
      states: [],
      status: on === 'planned' ? 'planned' : 'proposed',
      kv: topKv(name),
      progress: on === 'planned' ? 'Committed by the member' : on === 'proposed' ? 'Not yet committed' : 'Submitted by an outside developer',
    }
    out.projects.push(last)
  }
  for (const p of out.projects) p.kv ??= topKv(p.name)
  if (out.projects.length < 15) throw new Error(`only ${out.projects.length} projects read`)
  return out
}

// ---------- the planning process ----------
export interface PlanDoc { d: string; t: string; u: string; /** the study or committee it belongs to */ g?: string }
export interface PlanCase { docket: string; utility: string; title: string; filed: string; id: string; status: string; on?: string; by?: string }
export interface PlanRegion {
  /** the study cycles its newest documents name, e.g. "2026-2027 Study Scope" */
  studies?: { t: string; d: string; u: string }[]
  docs: PlanDoc[]
  source?: { title: string; url: string; checked: string }
  /** Order No. 1920 filings at FERC */
  cases: PlanCase[]
}
export interface PlanningData {
  updatedAt: string
  regions: Record<string, PlanRegion>
  lists: TxSource[]
}
export const EMPTY_PLANNING: PlanningData = { updatedAt: '', regions: {}, lists: [] }

// ---------- the project list as published ----------
export type Pt = [number, number]
/** A project with where it sits: one station, or both ends of a line. */
export interface PlacedProject extends TxProject { at?: Pt[] }
type Packed = [string, number, string, number, number, string, number, string | 0, number, number, number, number | string[], string | 0, number, number, number[] | 0]
export interface ProjectsFile { updatedAt: string; words: string[]; rows: Packed[] }
const ST: TxStatus[] = ['building', 'planned', 'proposed', 'concept']
/** Rows of plain values with repeated words kept once: a third of the size of one object per project. */
export function packProjects(list: PlacedProject[], updatedAt: string): ProjectsFile {
  const words: string[] = ['']
  const at = new Map<string, number>([['', 0]])
  const w = (s?: string) => {
    if (!s) return 0
    let n = at.get(s)
    if (n === undefined) at.set(s, (n = words.push(s) - 1))
    return n
  }
  const rows = list.map((p): Packed => [p.id, w(p.region), p.name, w(p.group), w(p.owner), p.states.join(' '), ST.indexOf(p.status), p.due ?? 0, p.cost ?? 0, p.kv ?? 0, w(p.driver), p.ends?.length ? p.ends : 0, p.place ?? 0, p.miles ?? 0, w(p.progress ?? (p.costNote ? `Cost: ${p.costNote}` : undefined)), p.at ? p.at.flat() : 0])
  return { updatedAt, words, rows }
}
export function unpackProjects(f: ProjectsFile): PlacedProject[] {
  const w = (n: number) => f.words[n] || undefined
  return f.rows.map((r) => ({
    id: r[0], region: f.words[r[1]], name: r[2], group: w(r[3]), owner: w(r[4]), states: r[5] ? r[5].split(' ') : [], status: ST[r[6]], due: r[7] || undefined, cost: r[8] || undefined, kv: r[9] || undefined, driver: w(r[10]),
    ends: Array.isArray(r[11]) ? r[11] : undefined, place: r[12] || undefined, miles: r[13] || undefined, progress: w(r[14]),
    at: Array.isArray(r[15]) ? Array.from({ length: r[15].length / 2 }, (_, i) => [(r[15] as number[])[i * 2], (r[15] as number[])[i * 2 + 1]] as Pt) : undefined,
  }))
}
