// Currents' search: one index over everything the app already holds (operators, prices, zones,
// constraints, outages, dockets, rate cases, planned projects, planning regions, meetings), each entry
// knowing which screen shows it. It is built on the device from the files those screens read,
// so it adds nothing to the site. Substations, lines and plants come from the map's own index.
import { plain, STATES, type Kind } from './currents-atlas.ts'
import { leadHub, reactorSite } from './currents-grid.ts'
import { hotOf, type HotData } from './currents-hot.ts'
import { openCase, RATE_KIND, RATE_STATUS, type RatesData } from './currents-rates.ts'
import { baseDocket, constraintKey, DOCKETS, isoById, ISOS, outageKey, PLANNING_REGIONS, type CurrentsData, type FercDoc, type IsoId, type Point } from './currents.ts'
import { newest, UNIT_LABEL, type TariffsData } from './currents-tariffs.ts'
import { areaName, LOAD_ITEMS, LOAD_TOPICS } from './large-loads.ts'
import { BAAJA, LAW_TOPICS } from './planning-cycles.ts'
import { TX_STATUS, type PlacedProject, type PlanningData } from './planning.ts'

export type Group = 'page' | 'price' | 'grid' | 'wire' | 'fac' | 'docket' | 'rate' | 'project' | 'plan' | 'meeting'
export const GROUPS: Record<Group, string> = { page: 'Go to', price: 'Prices', docket: 'FERC dockets', fac: 'Substations, lines and plants', wire: 'Constraints and outages', rate: 'Rate cases', project: 'Planned projects', grid: 'Grid conditions', plan: 'Planning', meeting: 'Meetings' }
/** The same, short enough for a row of buttons. */
export const GROUP_SHORT: Record<Group, string> = { page: 'Go to', price: 'Prices', docket: 'Dockets', fac: 'Facilities', wire: 'Constraints & outages', rate: 'Rate cases', project: 'Projects', grid: 'Conditions', plan: 'Planning', meeting: 'Meetings' }

/** The part of the Grid tab to open, and the row in it. */
export interface GridAsk { iso?: IsoId; section: string; pick?: string }
/** Where a result leads. */
export type To =
  | { go: 'grid'; ask: GridAsk }
  | { go: 'docket'; docket: string }
  | { go: 'rate'; docket: string }
  | { go: 'tariff'; region: string; owner: string }
  | { go: 'project'; project: PlacedProject }
  | { go: 'region'; region: string; cases?: boolean }
  | { go: 'facility'; kind: Kind; osm: string; name: string }
  | { go: 'reactor'; unit: string }
  | { go: 'meeting'; id: string }
  | { go: 'plan'; view: 'regions' | 'projects' | 'rates' | 'news' }
  | { go: 'load'; item: string }
  | { go: 'baaja'; id: string }
  | { go: 'screen'; route: string }
  | { go: 'read'; doc: FercDoc }
  | { go: 'link'; url: string }
export interface Found { key: string; group: Group; title: string; sub: string; value?: string; to: To }
interface Entry extends Found {
  head: string
  hay: string
  /** At least one word typed has to be among these: "PJM" alone is not a search for each of PJM's sections. */
  need?: string
  /** Newer, larger or busier things first among equals; below 5. */
  lift: number
}

const ALIAS: Record<IsoId, string> = {
  PJM: 'PJM Interconnection Mid-Atlantic', MISO: 'MISO Midcontinent Midwest', ERCOT: 'ERCOT Texas', SPP: 'SPP Southwest Power Pool Great Plains',
  CAISO: 'CAISO California ISO', NYISO: 'NYISO New York ISO', ISONE: 'ISO-NE ISONE New England ISO',
}
const isoWords = (id?: string) => (id && id in ALIAS ? ALIAS[id as IsoId] : (id ?? ''))
/** What people call the places the operators price under a code. */
const PLACE: Record<string, string> = {
  COMED: 'Commonwealth Edison Chicago Illinois', DEOK: 'Duke Energy Ohio Kentucky Cincinnati', DOM: 'Dominion Virginia', DUQ: 'Duquesne Pittsburgh', PECO: 'Philadelphia', PEPCO: 'Potomac Electric Washington DC',
  AECO: 'Atlantic City Electric', AEP: 'American Electric Power', APS: 'Allegheny Power', ATSI: 'FirstEnergy Ohio', BGE: 'Baltimore Gas Maryland', DAY: 'Dayton', DPL: 'Delmarva Delaware', EKPC: 'East Kentucky', JCPL: 'Jersey Central', METED: 'Met-Ed Metropolitan Edison', PENELEC: 'Pennsylvania Electric', PPL: 'PPL Pennsylvania', PSEG: 'Public Service New Jersey', RECO: 'Rockland',
  NP15: 'Northern California', SP15: 'Southern California', ZP26: 'Central California',
  WEST: 'Zone A Buffalo', GENESE: 'Zone B Rochester', CENTRL: 'Zone C Syracuse', NORTH: 'Zone D', 'MHK VL': 'Zone E', CAPITL: 'Zone F Albany', 'HUD VL': 'Zone G', MILLWD: 'Zone H', DUNWOD: 'Zone I', 'N.Y.C.': 'Zone J NYC', LONGIL: 'Zone K',
}
/** "ER27-531" and "er27531" find the same docket, with or without its sub-docket. */
const docketWords = (d: string) => `${plain(baseDocket(d)).replace(/ /g, '')} ${plain(d)}`

const money = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`)
const price = (v: number) => `${v < 0 ? '−' : ''}$${Math.abs(v).toFixed(2)}`
const mw = (v: number) => (v >= 10000 ? `${(v / 1000).toFixed(1)} GW` : `${Math.round(v).toLocaleString()} MW`)
const day = (d: string) => new Date(d.length === 7 ? `${d}-15T17:00:00Z` : d.length === 10 ? `${d}T17:00:00Z` : d).toLocaleDateString([], { month: 'short', ...(d.length === 7 ? {} : { day: 'numeric' }), year: 'numeric' })
const ok = (v?: number): v is number => v !== undefined && Number.isFinite(v)
const some = (...x: (string | false | undefined)[]) => x.filter(Boolean).join(' · ')
const last = (p?: Point[]) => p?.at(-1)?.v

/** The sections of one operator's page, by the keys the Grid tab gives them. */
const SECTIONS: [string, string, string][] = [
  ['load', 'load and forecasts', 'load demand forecast peak'], ['prices', 'prices', 'prices lmp hub zone real-time day-ahead energy'], ['stress', 'stress', 'stress strain conditions status emergency'], ['reserves', 'reserves', 'reserves ancillary'],
  ['constraints', 'transmission constraints', 'transmission constraints congestion binding shadow'], ['outages', 'outages', 'outages generation transmission'], ['mix', 'generation by fuel', 'generation fuel mix gas coal nuclear hydro'], ['renewables', 'wind and solar', 'wind solar renewables forecast'],
]
const SCREENS: [string, string, To][] = [
  ['Live grid map', 'map grid stress substations lines plants', { go: 'screen', route: 'cur-map' }],
  ['FERC dockets and deadlines', 'ferc dockets comment deadlines rules hot filings open meeting', { go: 'screen', route: 'cur-dockets' }],
  ['Transmission formula rates', 'formula rates roe return on equity incentives revenue requirement rate cases', { go: 'plan', view: 'rates' }],
  ['Planned transmission projects', 'planned transmission projects lines construction cost', { go: 'plan', view: 'projects' }],
  ['Planning regions and Order No. 1920', 'planning regions order 1920 timeline studies interregional', { go: 'plan', view: 'regions' }],
  ['What BAAJA requires', 'baaja bipartisan american affordability and jobs act law deadlines statute legislative text hr 2347 permitting', { go: 'baaja', id: '' }],
  ['Large loads', 'large loads data centers computing interconnection study times colocation co-located curtailment timeline batch hill lars', { go: 'screen', route: 'cur-loads' }],
  ['Stakeholder meetings', 'stakeholder meetings committees calendar', { go: 'screen', route: 'cur-meetings' }],
  ['Utilities outside the markets', 'utilities outside markets southeast west demand', { go: 'grid', ask: { section: 'outside' } }],
  ['Nuclear fleet', 'nuclear fleet reactors nrc units power', { go: 'grid', ask: { section: 'nuclear' } }],
  ['Weather by region', 'weather storm heat cold wind warnings', { go: 'grid', ask: { section: 'weather' } }],
  ['Brattle in the news', 'brattle', { go: 'screen', route: 'cur-brattle' }],
]

export interface Sources { cur: CurrentsData; hot: HotData; rates: RatesData; tariffs: TariffsData; planning: PlanningData; followed: string[] }
export function buildIndex({ cur, hot, rates, tariffs, planning, followed }: Sources): Entry[] {
  const out: Entry[] = []
  const add = (e: Found & { words?: string; need?: string; lift?: number; head?: string }) => {
    const { words = '', need, lift = 0, head, ...f } = e
    out.push({ ...f, head: head ?? plain(f.title), hay: ` ${plain(`${f.title} ${f.sub} ${words}`)} `, need: need === undefined ? undefined : ` ${plain(need)} `, lift })
  }
  const now = new Date().toISOString()
  // ERCOT and MISO post load by zone a day late: too old to show as the load
  const recent = new Date(Date.now() - 6 * 3600e3).toISOString()

  for (const [title, words, to] of SCREENS) add({ key: `screen|${title}`, group: 'page', title, sub: '', words, to })
  for (const i of ISOS) {
    const s = cur.isos[i.id]
    if (!s) continue
    const at = (section: string, pick?: string): To => ({ go: 'grid', ask: { iso: i.id, section, pick } })
    const lead = leadHub(s)
    const load = last(s.load?.actual)
    const binding = s.constraints.filter((c) => Math.abs(c.shadow) >= 0.01)
    const has: Record<string, boolean> = { reserves: !!(s.reserves || s.reserveBoard), mix: !!s.mix?.rows.length, renewables: !!(s.windForecast?.length || s.solarForecast?.length), constraints: binding.length > 0 }
    const live: Record<string, string | undefined> = { load: ok(load) ? mw(load) : undefined, prices: ok(lead?.rt) ? price(lead.rt) : undefined, constraints: String(binding.length), outages: s.outages.length ? `${s.outages.length} lines` : undefined }
    add({ key: `iso|${i.id}`, group: 'page', title: i.name, sub: some(ok(load) && `${mw(load)} load`, ok(lead?.rt) && `${lead.label} ${price(lead.rt)}`), words: ALIAS[i.id], need: ALIAS[i.id], lift: 3, to: at('') })
    for (const [k, l, need] of SECTIONS) if (has[k] !== false) add({ key: `sec|${i.id}|${k}`, group: 'page', title: `${i.short} ${l}`, sub: k === 'prices' && lead ? `${lead.label} now` : '', value: live[k], words: `${ALIAS[i.id]} ${need}`, need, lift: 2, to: at(k) })
    for (const p of s.prices) {
      const v = ok(p.rt) ? p.rt : p.da
      if (!ok(v)) continue
      const code = p.label.replace(/ (zone|hub)$/i, '')
      add({ key: `price|${i.id}|${p.node}`, group: 'price', title: `${i.short} ${p.label}`, sub: some(ok(p.rt) ? 'Real-time' : 'Day-ahead, this hour', ok(p.rt) && ok(p.da) && `day-ahead ${price(p.da)}`), value: price(v), words: `${ALIAS[i.id]} ${p.node} ${PLACE[p.node] ?? PLACE[code] ?? ''} prices lmp power energy`, lift: p === lead ? 4 : /hub/i.test(p.label) ? 2 : 0, to: at('prices', p.node) })
    }
    for (const z of s.zones ?? []) add({ key: `zone|${i.id}|${z.name}`, group: 'grid', title: `${z.name} load`, sub: `${i.short} area`, value: (z.actual.at(-1)?.t ?? '') > recent ? mw(last(z.actual)!) : undefined, words: `${ALIAS[i.id]} zone demand forecast`, to: at('load', z.name) })
    for (const c of binding) add({ key: `con|${i.id}|${c.market}|${c.name}|${c.contingency ?? ''}`, group: 'wire', title: c.name, sub: some(`${i.short} constraint, ${c.market === 'RT' ? 'real-time' : 'day-ahead'}`, c.contingency && `for loss of ${c.contingency}`), value: price(c.shadow), words: `${ALIAS[i.id]} binding congestion shadow transmission`, lift: Math.min(4, Math.abs(c.shadow) / 50), to: at('constraints', constraintKey(c)) })
    for (const o of s.outages) add({ key: `out|${i.id}|${o.name}|${o.start}`, group: 'wire', title: o.name, sub: some(`${i.short} outage`, o.kind.toLowerCase(), o.owner, o.end && `back ${day(o.end)}`), value: o.kv ? `${o.kv} kV` : undefined, words: `${ALIAS[i.id]} transmission out`, lift: !o.start || o.start <= now ? 2 : 0, to: at('outages', outageKey(o)) })
  }
  for (const r of cur.reactors) add({ key: `nuke|${r.unit}`, group: 'grid', title: r.unit, sub: some('Nuclear unit', isoById(r.iso ?? '')?.short), value: `${r.power}% power`, words: `${isoWords(r.iso)} reactor plant nrc ${r.power < 100 ? 'outage' : ''}`, lift: r.power < 100 ? 3 : 0, to: reactorSite(r.unit) ? { go: 'reactor', unit: r.unit } : { go: 'grid', ask: { section: 'nuclear' } } })
  for (const a of cur.alerts) add({ key: `wx|${a.id}`, group: 'grid', title: a.event, sub: some(a.area, a.states.join(', ')), words: `weather ${a.isos.map(isoWords).join(' ')} ${a.states.map((s) => STATE_NAME[s] ?? '').join(' ')}`, to: { go: 'grid', ask: { iso: a.isos[0], section: 'weather', pick: a.id } } })
  for (const x of cur.eia) if (x.ba !== 'PJM' && x.demand.length) add({ key: `ba|${x.ba}`, group: 'grid', title: `${x.name} demand`, sub: 'Outside the markets', value: mw(last(x.demand)!), words: `${x.ba} load forecast utility`, to: { go: 'grid', ask: { section: 'outside', pick: x.ba } } })

  // ----- one entry a docket, whatever it was found in; its card gathers the rest -----
  const dockets = new Map<string, { title: string; who: string; words: string[]; lift: number; due?: string; n: number }>()
  const docket = (d: string, title = '', who = '', lift = 0) => {
    const k = baseDocket(d)
    let x = dockets.get(k)
    if (!x) dockets.set(k, (x = { title: '', who: '', words: [], lift: 0, n: 0 }))
    x.title ||= title
    x.who ||= who
    x.lift = Math.max(x.lift, lift)
    x.words.push(d, title, who)
    return x
  }
  for (const d of DOCKETS) docket(d.docket, d.title, '', 3).words.push(d.note, ...d.tags)
  for (const d of followed) docket(d, '', '', 4)
  for (const h of hot.dockets) docket(h.docket, h.title ?? h.recent[0]?.text, h.who, 2).words.push(isoWords(h.iso))
  for (const f of cur.filings) {
    const x = docket(f.docket, f.description, f.applicant)
    x.n++
    x.words.push(f.applicant, f.description, isoWords(f.iso))
    if (f.comment && f.comment > now && (!x.due || f.comment < x.due)) x.due = f.comment
  }
  for (const a of cur.openMeeting?.items ?? []) for (const d of a.dockets) docket(d, a.title, '', 1).words.push('open meeting agenda', a.item)
  for (const [d, x] of dockets) {
    const hotN = hotOf(hot, d)
    add({ key: `dk|${d}`, group: 'docket', title: `${d}${x.who || x.title ? ` ${x.who || x.title}` : ''}`, sub: some(x.who && x.title, x.due && `comments due ${day(x.due)}`), value: hotN ? `Hot · ${hotN}` : undefined, words: `${docketWords(d)} ${[...new Set(x.words)].join(' ')} ferc docket filing`, head: `${docketWords(d)} ${plain(x.title)}`, lift: Math.min(4.5, x.lift + (hotN ? 1 : 0) + (x.due ? 0.5 : 0)), to: { go: 'docket', docket: d } })
  }
  for (const d of cur.ferc) add({ key: `fr|${d.id}`, group: 'docket', title: d.title, sub: some(`Federal Register ${d.type.toLowerCase()}`, day(d.published), d.commentsClose && `comments close ${day(d.commentsClose)}`), words: `${d.dockets.map(docketWords).join(' ')} ${d.abstract ?? ''} ferc`, to: d.text ? { go: 'read', doc: d } : d.dockets.length ? { go: 'docket', docket: baseDocket(d.dockets[0]) } : { go: 'link', url: d.url } })

  for (const c of rates.cases) add({ key: `rate|${c.docket}`, group: 'rate', title: c.utility, sub: some(c.docket, RATE_KIND[c.kind], RATE_STATUS[c.status], `filed ${day(c.filed)}`), value: c.asks.find((a) => a.k === 'roe' || a.k === 'base')?.v, words: `${docketWords(c.docket)} ${c.title} ${isoWords(c.region)} transmission formula rate case roe`, lift: (openCase(c.status) ? 2.5 : 0) + (c.asks.length ? 1 : 0), to: { go: 'rate', docket: c.docket } })
  for (const r of tariffs.regions)
    for (const o of r.owners) {
      const p = newest(o, 'v', now.slice(0, 7))
      if (p) add({ key: `tariff|${r.id}|${o.id}`, group: 'rate', title: `${o.name} transmission rate`, sub: some(isoById(r.id)?.short ?? r.id, UNIT_LABEL[r.unit], `since ${p.d.length === 4 ? p.d : new Date(`${p.d}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`), value: `$${p.v!.toFixed(2)}`, words: `${isoWords(r.id)} network service tariff price trend`, lift: 1, to: { go: 'tariff', region: r.id, owner: o.id } })
    }
  for (const r of rates.pjm?.rows ?? []) add({ key: `atrr|${r.owner}`, group: 'rate', title: `${r.owner}, yearly transmission revenue`, sub: 'PJM owners’ revenue requirements', value: money(r.atrr), words: 'atrr collect', to: { go: 'rate', docket: 'atrr' } })

  for (const b of BAAJA) add({ key: `baaja|${b.id}`, group: 'plan', title: b.t, sub: some('BAAJA', day(b.d), b.sec), words: `${b.s} ${b.who} ${LAW_TOPICS[b.topic]} ${b.what} bipartisan american affordability and jobs act deadline`, lift: 1, to: { go: 'baaja', id: b.id } })
  for (const i of LOAD_ITEMS) add({ key: `load|${i.id}`, group: 'plan', title: i.name, sub: some('Large loads', areaName(i.area), LOAD_TOPICS[i.topic]), words: `${isoWords(i.area)} ${(i.dockets ?? []).map(docketWords).join(' ')} ${i.what} data center`, lift: 2, to: { go: 'load', item: i.id } })
  for (const r of [...PLANNING_REGIONS, { id: 'ERCOT', name: 'ERCOT', area: 'Most of Texas' }]) add({ key: `reg|${r.id}`, group: 'plan', title: `${r.name} planning`, sub: r.area, words: `${isoWords(r.id)} region transmission order 1920`, lift: 2, to: { go: 'region', region: r.id } })
  for (const [id, r] of Object.entries(planning.regions)) {
    for (const d of [...(r.studies ?? []).map((x) => ({ ...x, d: '', g: 'Latest study' })), ...r.docs]) add({ key: `doc|${d.u}|${d.t}`, group: 'plan', title: d.t, sub: some(isoById(id)?.short ?? id, d.g, d.d && day(d.d)), words: `${isoWords(id)} study document`, lift: 1, to: { go: 'link', url: d.u } })
    for (const c of r.cases) add({ key: `o1920|${c.docket}|${c.id}`, group: 'plan', title: `${c.utility}: ${c.title}`, sub: some(c.docket, c.status, `filed ${day(c.filed)}`), words: `${docketWords(c.docket)} ${isoWords(id)} ${id} order 1920 compliance`, to: { go: 'region', region: id, cases: true } })
  }
  const soon = new Date(Date.now() - 12 * 3600e3).toISOString()
  for (const m of cur.meetings) if (m.start > soon && !/^no meetings/i.test(m.title)) add({ key: `meet|${m.id}|${m.start}`, group: 'meeting', title: m.title, sub: some(isoById(m.org)?.short ?? m.org, m.location), value: new Date(m.start).toLocaleDateString([], { month: 'short', day: 'numeric' }), words: `${isoWords(m.org)} meeting committee`, lift: Math.max(0, 3 - (Date.parse(m.start) - Date.now()) / 864e5 / 10), to: { go: 'meeting', id: m.id } })
  return out
}

export const STATE_NAME: Record<string, string> = { ...Object.fromEntries(Object.entries(STATES).map(([n, a]) => [a, n])), DC: 'district of columbia', NH: 'new hampshire', NJ: 'new jersey', NM: 'new mexico', NY: 'new york', NC: 'north carolina', ND: 'north dakota', RI: 'rhode island', SC: 'south carolina', SD: 'south dakota', WV: 'west virginia' }

// ---------- matching ----------
const DROP = new Set(['the', 'of', 'in', 'at', 'for', 'and', 'to', 'a', 'an', 'on', 'kv'])
/** The words of a search: voltages without their unit, dockets as one word, plurals cut so "prices" finds "price". */
export function terms(q: string): string[] {
  const words = plain(q.replace(/(\d)\s*kv\b/gi, '$1').replace(/\b([a-z]{2}\d{2})-(\d+)(-\d+)?\b/gi, '$1$2')).split(' ').filter(Boolean)
  const kept = words.filter((w) => !DROP.has(w))
  return (kept.length ? kept : words).map((w) => (w.length > 4 && /[^s]s$/.test(w) ? w.slice(0, -1) : w))
}
/** Whether every word is there (a single letter or digit only as a word of its own), and how well it fits; 0 for no match. */
function score(t: string[], head: string, hay: string, lift: number, need?: string): number {
  let s = 1 + lift
  let inHead = 0
  for (const w of t) {
    const whole = hay.includes(` ${w} `)
    if (!whole && (w.length < 2 || !hay.includes(` ${w}`))) return 0
    if (whole) s += 2
    if (` ${head}`.includes(` ${w}`)) inHead++
  }
  if (need && !t.some((w) => need.includes(w.length < 2 ? ` ${w} ` : ` ${w}`))) return 0
  const all = t.join(' ')
  // a word in a short name says more than the same word in a paragraph of a title
  const brief = Math.max(0.3, Math.min(1, 6 / (head.split(' ').length || 1)))
  return s + brief * ((inHead / t.length) * 14 + (inHead === t.length ? 8 : 0) + (head === all ? 40 : head.startsWith(all) ? 16 : 0))
}

const projectHay = new WeakMap<PlacedProject[], { p: PlacedProject; head: string; hay: string }[]>()
function projectIndex(list: PlacedProject[]) {
  let h = projectHay.get(list)
  if (!h) projectHay.set(list, (h = list.map((p) => ({ p, head: plain(p.name), hay: ` ${plain([p.name, p.id, p.group, p.owner, p.ends?.join(' '), p.place, p.kv, p.states.map((s) => `${s} ${STATE_NAME[s] ?? ''}`).join(' '), isoWords(p.region), p.region, TX_STATUS[p.status], 'planned transmission project'].filter(Boolean).join(' '))} ` }))))
  return h
}

export interface Results { group: Group; total: number; top: number; hits: Found[] }
const KEEP = 60
/** Between groups that fit about as well, the more particular answer goes first. */
const FIRST: Record<Group, number> = { page: 6, price: 5, docket: 4, fac: 4, wire: 3, rate: 3, grid: 3, plan: 2, project: 1, meeting: 0 }
/** Everything that holds every word typed, in groups, the best group first. */
export function search(q: string, index: Entry[], projects: PlacedProject[] | null): Results[] {
  const t = terms(q)
  if (t.join('').length < 2) return []
  const by = new Map<Group, { f: () => Found; s: number }[]>()
  const put = (g: Group, s: number, f: () => Found) => {
    const l = by.get(g)
    if (l) l.push({ f, s })
    else by.set(g, [{ f, s }])
  }
  for (const e of index) {
    const s = score(t, e.head, e.hay, e.lift, e.need)
    if (s) put(e.group, s, () => e)
  }
  for (const { p, head, hay } of projects ? projectIndex(projects) : []) {
    const s = score(t, head, hay, Math.min(2, (p.cost ?? 0) / 5e8) + Math.min(1.5, (p.kv ?? 0) / 500) + (p.at ? 0.5 : 0))
    if (s) put('project', s, () => ({ key: `proj|${p.region}|${p.id}|${p.name}`, group: 'project', title: p.name, sub: some(TX_STATUS[p.status], isoById(p.region)?.short ?? p.region, p.kv ? `${p.kv} kV` : undefined, p.owner, p.due && `due ${day(p.due)}`), value: p.cost ? money(p.cost) : undefined, to: { go: 'project', project: p } }))
  }
  return [...by]
    .map(([group, l]) => {
      l.sort((a, b) => b.s - a.s)
      return { group, total: l.length, top: l[0].s + FIRST[group], hits: l.slice(0, KEEP).map((x) => x.f()) }
    })
    .sort((a, b) => b.top - a.top)
}
/** Where the facilities found on the map go among the other groups, by the name of the best of them. */
export const facilityRank = (q: string, name: string) => FIRST.fac + (score(terms(q), plain(name), ` ${plain(name)} `, 2) || 8)
/** "Marcy New York" as the map's index knows it: "Marcy NY". */
export function mapQuery(q: string) {
  const p = plain(q)
  for (const [a, n] of Object.entries(STATE_NAME)) if (n.includes(' ') && p.endsWith(` ${n}`)) return `${p.slice(0, -n.length)}${a}`
  return q
}
