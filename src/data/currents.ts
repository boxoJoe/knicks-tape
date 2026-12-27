// Currents: the electricity industry. Data model, reference lists and the
// parsers the scheduled GitHub build uses to read the grid operators' public
// data, FERC's Federal Register notices and stakeholder calendars.
// Framework-free, so a native port or another backend can reuse it.
import { zoneDay, zoneFormat } from '../lib/dates.ts'
import { zoneKey } from './currents-wx.ts'

// ---------- grid operators ----------
export type IsoId = 'PJM' | 'MISO' | 'ERCOT' | 'SPP' | 'CAISO' | 'NYISO' | 'ISONE'
export interface IsoInfo {
  id: IsoId
  name: string
  short: string
  color: string
  tz: string
  /** States (two-letter) wholly or largely inside the footprint, for weather alerts. */
  states: string[]
  site: string
  /** Where on the schematic map the operator sits (column, row on an 8 x 5 grid). */
  tile: [number, number, number, number]
  /** Under FERC's market rules (ERCOT is regulated by Texas). */
  ferc: boolean
}
export const ISOS: IsoInfo[] = [
  { id: 'PJM', name: 'PJM Interconnection', short: 'PJM', color: '#3b82f6', tz: 'America/New_York', states: ['PA', 'NJ', 'MD', 'DE', 'DC', 'VA', 'WV', 'OH'], site: 'https://www.pjm.com', tile: [4, 2, 1, 2], ferc: true },
  { id: 'MISO', name: 'Midcontinent ISO', short: 'MISO', color: '#06b6d4', tz: 'America/Chicago', states: ['MN', 'IA', 'WI', 'MI', 'IL', 'IN', 'MO', 'AR', 'LA', 'MS', 'ND'], site: 'https://www.misoenergy.org', tile: [2, 1, 2, 3], ferc: true },
  { id: 'ERCOT', name: 'ERCOT (Texas)', short: 'ERCOT', color: '#f97316', tz: 'America/Chicago', states: ['TX'], site: 'https://www.ercot.com', tile: [1, 4, 2, 1], ferc: false },
  { id: 'SPP', name: 'Southwest Power Pool', short: 'SPP', color: '#eab308', tz: 'America/Chicago', states: ['KS', 'OK', 'NE', 'SD'], site: 'https://www.spp.org', tile: [1, 1, 1, 3], ferc: true },
  { id: 'CAISO', name: 'California ISO', short: 'CAISO', color: '#22c55e', tz: 'America/Los_Angeles', states: ['CA'], site: 'https://www.caiso.com', tile: [0, 1, 1, 3], ferc: true },
  { id: 'NYISO', name: 'New York ISO', short: 'NYISO', color: '#a855f7', tz: 'America/New_York', states: ['NY'], site: 'https://www.nyiso.com', tile: [5, 1, 1, 1], ferc: true },
  { id: 'ISONE', name: 'ISO New England', short: 'ISO-NE', color: '#ec4899', tz: 'America/New_York', states: ['MA', 'CT', 'RI', 'NH', 'VT', 'ME'], site: 'https://www.iso-ne.com', tile: [5, 0, 1, 1], ferc: true },
]
export const isoById = (id: string) => ISOS.find((i) => i.id === id)
/** Words that point a headline or filing at one operator. */
export const ISO_WORDS: Record<IsoId, RegExp> = {
  PJM: /\bpjm\b/i,
  MISO: /\bmiso\b|midcontinent independent/i,
  ERCOT: /\bercot\b|electric reliability council of texas|texas grid/i,
  SPP: /\bspp\b|southwest power pool/i,
  CAISO: /\bcaiso\b|california (iso|independent system operator)/i,
  NYISO: /\bnyiso\b|new york independent system operator/i,
  ISONE: /\biso.?ne\b|iso new england/i,
}

export interface Point {
  t: string // ISO time
  v: number
}
export interface LoadSeries {
  /** Metered load, five-minute or hourly. */
  actual: Point[]
  /** The forecast made the day before (the day-ahead forecast). */
  dayAhead: Point[]
  /** The newest forecast (real-time / intraday). */
  latest: Point[]
  /** What the day-ahead market cleared. */
  cleared?: Point[]
  /** Available generating capacity, where the operator publishes it. */
  capacity?: Point[]
  unit: 'MW'
}
export interface PriceRow {
  node: string
  label: string
  rt?: number
  da?: number
  congestion?: number
  at?: string
}
export interface PriceSeries {
  label: string
  market: 'DA' | 'RT'
  points: Point[]
}
/** A day of real-time prices for one place in 15-minute slots: small enough to keep for every hub and zone. */
export interface PriceTrack {
  label: string
  /** Time of the first slot. */
  start: string
  v: (number | null)[]
}
export const TRACK_STEP = 900e3
export const TRACK_SLOTS = 104
export const trackPoints = (t?: PriceTrack): Point[] => {
  if (!t) return []
  const t0 = new Date(t.start).getTime()
  const out: Point[] = []
  t.v.forEach((v, i) => v !== null && out.push({ t: new Date(t0 + i * TRACK_STEP).toISOString(), v }))
  return out
}
/** Carry every priced place's track forward one run. `seed` gives history for a place seen for the first time. */
export function keepTracks(prev: PriceTrack[] | undefined, rows: PriceRow[], seed: PriceSeries[], now: number): PriceTrack[] {
  const slot = (ms: number) => Math.floor(ms / TRACK_STEP) * TRACK_STEP
  const start = slot(now) - (TRACK_SLOTS - 1) * TRACK_STEP
  return rows
    .filter((r) => Number.isFinite(r.rt))
    .map((r) => {
      const old = prev?.find((x) => x.label === r.label)
      const pts = old ? trackPoints(old) : (seed.find((x) => x.market === 'RT' && x.label === r.label)?.points ?? [])
      const v: (number | null)[] = Array(TRACK_SLOTS).fill(null)
      for (const p of [...pts, { t: r.at ?? new Date(now).toISOString(), v: r.rt! }]) {
        const i = (slot(new Date(p.t).getTime()) - start) / TRACK_STEP
        if (i >= 0 && i < TRACK_SLOTS) v[i] = Math.round(p.v * 100) / 100
      }
      return { label: r.label, start: new Date(start).toISOString(), v }
    })
}
export interface Constraint {
  name: string
  contingency?: string
  shadow: number // $/MWh
  market: 'RT' | 'DA'
  at?: string
  hours?: number // DA: hours binding today
}
export interface Outage {
  name: string
  kind: string
  start?: string
  end?: string
  status?: string
  owner?: string
  mw?: number
  /** Voltage in kV, where the posting gives it apart from the name. */
  kv?: number
}
export interface OutageTotal {
  label: string
  planned?: number
  unplanned?: number
  total: number
  at?: string
}
/** What tells one constraint or outage from the next on an operator's list. */
export const constraintKey = (c: { name: string; contingency?: string; market: string }) => `${c.market}|${c.name}|${c.contingency ?? ''}`
export const outageKey = (o: { name: string; start?: string }) => `${o.name}|${o.start ?? ''}`
export type Level = 'normal' | 'watch' | 'alert' | 'emergency'
export interface GridStatus {
  level: Level
  title: string
  note?: string
  at?: string
}
export interface GridEvent {
  t: string
  text: string
}
export type Fuel = 'gas' | 'coal' | 'nuclear' | 'wind' | 'solar' | 'hydro' | 'storage' | 'imports' | 'other'
export type MixRow = { t: string } & Partial<Record<Fuel, number>>
/** Generation by fuel: the newest reading and the last day and a half, about one row every 15 minutes. */
export interface FuelMix {
  rows: MixRow[]
  source: string
}
/** Operating reserves against the operator's own floor. */
export interface Reserves {
  mw: number
  /** The level the operator starts emergency steps at, where it publishes one. */
  floor?: number
  /** What the operator must be holding right now, where it posts that instead: a target it runs close to, not an alarm. */
  required?: number
  label: string
  at?: string
}
export interface ZoneLoad {
  name: string
  actual: Point[]
  forecast: Point[]
}
export interface ReservePrice {
  product: string
  /** The highest clearing price across the operator's reserve zones. */
  price: number
  /** The zone that set it, when zones differ. */
  zone?: string
}
/** One reserve product in one region: real-time, day-ahead for this hour, and the day-ahead day's highest hour. $/MW per hour. */
export interface ReserveBoardRow {
  product: string
  area: string
  rt?: number
  da?: number
  high?: number
}
export interface ReserveBoard {
  rtAt?: string
  daAt?: string
  rows: ReserveBoardRow[]
}
export interface IsoSnapshot {
  id: IsoId
  status?: GridStatus
  load?: LoadSeries
  mix?: FuelMix
  /** The operator's own wind and solar forecast, MW. */
  windForecast?: Point[]
  solarForecast?: Point[]
  reserves?: Reserves
  /** Net imports (+) or exports (−), MW, hourly, from EIA. */
  interchange?: Point[]
  prices: PriceRow[]
  series: PriceSeries[]
  constraints: Constraint[]
  outages: Outage[]
  outageTotals: OutageTotal[]
  outageSeries?: { label: string; points: Point[] }[]
  events: GridEvent[]
  updatedAt?: string
  /** Pieces that need an optional key, or that failed this run. */
  /** Day-ahead prices for every priced point, for the price table; `series` holds only what is charted. */
  daTable?: PriceSeries[]
  /** Real-time history for every priced point, in 15-minute slots. */
  rtTable?: PriceTrack[]
  /** Where the binding constraints came from, when not the operator's own feed. */
  constraintSource?: string
  /** Load by zone inside the footprint, hourly: the last day and the forecast ahead where one is published. */
  zones?: ZoneLoad[]
  /** Reserve (ancillary service) clearing prices in real time, $/MW per hour. */
  /** dayAhead: the prices are the day-ahead market's for this hour, where no real-time price is posted openly */
  reservePrices?: { at: string; rows: ReservePrice[]; dayAhead?: boolean }
  /** Every reserve product by region, real-time beside day-ahead. */
  reserveBoard?: ReserveBoard
  missing?: string[]
}

// ---------- FERC, meetings, planning ----------
export interface Filing {
  docket: string
  applicant: string
  description: string
  filed?: string // ISO date
  accession?: string
  comment?: string // comment / intervention deadline, ISO date-time (5 p.m. ET)
  url: string // the Federal Register notice
  published: string
  iso?: IsoId
}
export interface FercDoc {
  id: string
  title: string
  type: string // Rule, Proposed Rule, Notice
  published: string
  url: string
  dockets: string[]
  abstract?: string
  commentsClose?: string
  effective?: string
  /** The document's full text is on file (currents-ferc.json), so it can be read inside the app. */
  text?: boolean
}
export interface AgendaItem {
  item: string
  dockets: string[]
  title: string
}
export interface OpenMeeting {
  date: string
  url: string
  items: AgendaItem[]
}
export interface Meeting {
  id: string
  org: string // IsoId, 'FERC', 'NERC' …
  title: string
  start: string // ISO; date-only meetings carry T12:00 local
  allDay?: boolean
  location?: string
  url?: string
  source: string
}
export interface Reactor {
  unit: string
  power: number
  prior?: number
  iso?: IsoId
}
export interface WeatherAlert {
  id: string
  event: string
  severity: string
  area: string
  states: string[]
  isos: IsoId[]
  onset?: string
  ends?: string
  url: string
  /** Every Weather Service zone it covers ("forecast/MNZ012"); outlines are in currents-wx.json. */
  zones?: string[]
  /** The zones that lie in each market's footprint, by operator; 'outside' for those in none of the seven. */
  regions?: Partial<Record<WxRegion, string[]>>
  /** The separate warnings behind this row: neighboring offices issue their own, with their own end times. */
  parts?: WeatherPart[]
}
/** Where weather is read for: one market, or everywhere the seven do not reach. */
export type WxRegion = IsoId | 'outside'
export interface WeatherPart {
  area: string
  ends?: string
  what?: string
  office?: string
  zones: string[]
}
export interface DemandSeries {
  ba: string
  name: string
  demand: Point[]
  forecast: Point[]
}
export interface CurrentsData {
  updatedAt: string
  isos: Partial<Record<IsoId, IsoSnapshot>>
  filings: Filing[]
  ferc: FercDoc[]
  openMeeting?: OpenMeeting
  meetings: Meeting[]
  reactors: Reactor[]
  reactorDate?: string
  alerts: WeatherAlert[]
  /** EIA hourly demand and day-ahead forecasts by balancing authority (optional key). */
  eia: DemandSeries[]
  notes: string[]
}
export const EMPTY_CURRENTS: CurrentsData = { updatedAt: '', isos: {}, filings: [], ferc: [], meetings: [], reactors: [], alerts: [], eia: [], notes: [] }

/** Dockets worth following by default. The app adds the newest filings, notices and
 *  coverage for each; readers can follow more on the Dockets tab. */
export interface DocketInfo {
  docket: string
  title: string
  note: string
  tags: string[]
}
/** When the notes below were last checked. They change only by hand. */
export const DOCKETS_READ = '2026-12-27'
export const DOCKETS: DocketInfo[] = [
  { docket: 'RM26-4', title: 'Interconnection of large loads', note: 'The rulemaking DOE asked FERC to open in October 2025. In June 2026 FERC answered with show-cause orders to PJM, MISO, SPP, CAISO, ISO-NE and NYISO and kept this docket open; the operators filed responses in November 2026.', tags: ['large loads', 'data centers'] },
  { docket: 'ER27-531', title: 'PJM large-load tariff and Fast Energization', note: 'PJM tariff changes for large loads after the show-cause order. The comment deadline is Jan 15, 2027.', tags: ['PJM', 'large loads'] },
  { docket: 'ER27-520', title: 'PJM owners: large and co-located load costs', note: 'PJM transmission owners on cost allocation and recovery for large and co-located loads. The comment deadline is Jan 15, 2027.', tags: ['PJM', 'large loads'] },
  { docket: 'ER27-522', title: 'PJM operating rules for large computational loads', note: 'Operational requirements for large computing loads in PJM.', tags: ['PJM', 'large loads'] },
  { docket: 'EL25-49', title: 'PJM co-location', note: 'FERC’s show-cause proceeding on serving large loads co-located at PJM generating plants.', tags: ['PJM', 'co-location'] },
  { docket: 'RM21-17', title: 'Order No. 1920: long-term transmission planning', note: 'Long-term regional transmission planning and cost allocation. Planning regions file compliance on staggered dates through June 2027 (Planning tab).', tags: ['transmission', 'planning'] },
  { docket: 'RM22-14', title: 'Order No. 2023: generator interconnection', note: 'Cluster studies, readiness requirements and penalties for late studies in the interconnection queues.', tags: ['interconnection'] },
  { docket: 'RM22-7', title: 'Order No. 1977: backstop siting', note: 'FERC’s rules for permitting interstate transmission lines in national interest corridors.', tags: ['transmission', 'siting'] },
  { docket: 'RM20-16', title: 'Order No. 881: line ratings', note: 'Ambient-adjusted transmission line ratings.', tags: ['transmission'] },
  { docket: 'RM18-9', title: 'Order No. 2222: distributed energy aggregations', note: 'Letting aggregations of distributed resources sell into the RTO/ISO markets; operators are phasing it in.', tags: ['DER', 'markets'] },
]

export interface PlanningRegion {
  id: string
  name: string
  market: boolean
  area: string
  site: string
  /** Order No. 1920 compliance filing deadlines, from FERC's published schedule. */
  first?: string
  second?: string
  secondNote?: string
  words: RegExp
}
/** When the filing deadlines below were read from FERC's schedule. */
export const ORDER_1920_READ = '2026-12-20'
export const ORDER_1920_SCHEDULE_URL = 'https://www.ferc.gov/news-events/news/order-no-1920-compliance-filings-schedule'
export const PLANNING_REGIONS: PlanningRegion[] = [
  { id: 'SERTP', name: 'Southeastern RTP (SERTP)', market: false, area: 'Southeast: Southern Company, TVA and neighboring utilities', site: 'https://www.southeasternrtp.com', first: '2026-12-12', second: '2027-02-12', words: /\bsertp\b|southeastern regional transmission|southern company|\btva\b|tennessee valley/i },
  { id: 'SCRTP', name: 'South Carolina RTP (SCRTP)', market: false, area: 'South Carolina: Dominion Energy South Carolina and Santee Cooper', site: 'https://www.scrtp.com', first: '2026-12-12', second: '2027-02-12', words: /\bscrtp\b|santee cooper|dominion energy south carolina/i },
  { id: 'FRCC', name: 'Florida (FRCC)', market: false, area: 'Florida’s utilities', site: 'https://www.frcc.com', first: '2026-06-12', second: '2027-02-12', words: /\bfrcc\b|florida reliability|florida power & light|\bfpl\b|duke energy florida|tampa electric/i },
  { id: 'NorthernGrid', name: 'NorthernGrid', market: false, area: 'Pacific Northwest and Mountain West utilities', site: 'https://www.northerngrid.net', first: '2026-06-12', second: '2026-08-12', words: /northerngrid|northern grid|bonneville|\bbpa\b|pacificorp|idaho power|puget sound energy|portland general/i },
  { id: 'WestConnect', name: 'WestConnect', market: false, area: 'Desert Southwest and Rocky Mountain utilities', site: 'https://www.westconnect.com', first: '2026-06-12', second: '2026-08-12', words: /westconnect|arizona public service|\baps\b|salt river project|tucson electric|public service company of (colorado|new mexico)|\bpnm\b/i },
  { id: 'PJM', name: 'PJM', market: true, area: 'Mid-Atlantic and Ohio Valley', site: 'https://www.pjm.com/planning', first: '2025-12-12', second: '2027-02-12', secondNote: 'Feb 12, 2027 with SERTP and MISO; Jun 14, 2027 with NYISO and ISO-NE', words: /\bpjm\b/i },
  { id: 'MISO', name: 'MISO', market: true, area: 'Midwest and Mid-South', site: 'https://www.misoenergy.org/planning/', first: '2026-06-12', second: '2027-02-12', words: /\bmiso\b|midcontinent/i },
  { id: 'SPP', name: 'SPP', market: true, area: 'Great Plains', site: 'https://www.spp.org/engineering/transmission-planning/', first: '2026-06-12', second: '2027-02-12', words: /\bspp\b|southwest power pool/i },
  { id: 'CAISO', name: 'CAISO', market: true, area: 'California', site: 'https://www.caiso.com/generation-transmission/transmission/transmission-planning', first: '2025-12-12', second: '2026-02-12', words: /\bcaiso\b|california iso/i },
  { id: 'NYISO', name: 'NYISO', market: true, area: 'New York', site: 'https://www.nyiso.com/planning', first: '2026-06-29', second: '2027-06-14', words: /\bnyiso\b/i },
  { id: 'ISONE', name: 'ISO New England', market: true, area: 'New England', site: 'https://www.iso-ne.com/system-planning', first: '2027-06-14', second: '2027-06-14', words: /iso.?ne\b|iso new england/i },
]

// ---------- small helpers ----------
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
export const num = (s: string | number | undefined | null) => {
  if (s === undefined || s === null) return NaN
  const n = typeof s === 'number' ? s : parseFloat(String(s).replace(/[$,\s]/g, ''))
  return Number.isFinite(n) ? n : NaN
}
export const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d

/** Minutes east of UTC for a zone at an instant (e.g. -300 for New York in winter). */
function offsetMin(tz: string, at: Date) {
  const parts = zoneFormat('en-US', tz, { hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(at)
  const g = (t: string) => +parts.find((p) => p.type === t)!.value
  const asUtc = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute'), g('second'))
  return Math.round((asUtc - at.getTime()) / 60000)
}
/** A wall-clock time in a zone, as an ISO instant. */
export function zoned(y: number, mo: number, d: number, h: number, mi: number, tz: string): string {
  const guess = Date.UTC(y, mo - 1, d, h, mi)
  const off = offsetMin(tz, new Date(guess))
  let t = guess - off * 60000
  const off2 = offsetMin(tz, new Date(t))
  if (off2 !== off) t = guess - off2 * 60000
  return new Date(t).toISOString()
}
/** Today's date (y, m, d) in a zone. */
export function localDay(tz: string, at = new Date()) {
  const p = zoneDay(tz, at).split('-').map(Number)
  return { y: p[0], m: p[1], d: p[2], ymd: `${p[0]}${String(p[1]).padStart(2, '0')}${String(p[2]).padStart(2, '0')}` }
}
/** "12/20/2026 13:25:00" or "12/20/2026 13:25" in a zone. */
export function usStamp(s: string, tz: string): string | null {
  const m = s.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})/)
  return m ? zoned(+m[3], +m[1], +m[2], +m[4], +m[5], tz) : null
}
/** A fixed UTC offset stamp: MISO publishes in Eastern Standard Time all year. */
export const est = (y: number, mo: number, d: number, h: number, mi: number) => new Date(Date.UTC(y, mo - 1, d, h + 5, mi)).toISOString()

/** RFC 4180-ish CSV: quoted fields, commas and doubled quotes inside them. */
export function csv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let f = ''
  let q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          f += '"'
          i++
        } else q = false
      } else f += c
    } else if (c === '"') q = true
    else if (c === ',') {
      row.push(f)
      f = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(f)
      if (row.length > 1 || row[0] !== '') rows.push(row)
      row = []
      f = ''
    } else f += c
  }
  if (f !== '' || row.length) {
    row.push(f)
    rows.push(row)
  }
  return rows
}
/** CSV with a header row: one object per data row, keys trimmed. */
export function table(text: string, skip = 0): Record<string, string>[] {
  const rows = csv(text).slice(skip)
  if (!rows.length) return []
  const head = rows[0].map((h) => h.trim())
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])))
}
/** Cells of every row of every HTML table on a page, tags stripped. */
export function htmlRows(html: string): string[][] {
  const out: string[][] = []
  for (const tr of html.match(/<tr[\s\S]*?<\/tr>/gi) ?? []) {
    const cells = (tr.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/gi) ?? []).map((c) =>
      c
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    if (cells.length) out.push(cells)
  }
  return out
}
export const pick = (o: Record<string, string>, ...names: RegExp[]) => {
  for (const re of names) {
    const k = Object.keys(o).find((x) => re.test(x))
    if (k !== undefined) return o[k]
  }
  return undefined
}
/** Keep the last n points and drop NaNs. */
export const clean = (pts: Point[], n = 400) => pts.filter((p) => Number.isFinite(p.v) && p.t).sort((a, b) => a.t.localeCompare(b.t)).slice(-n)
const sumBy = (pts: Point[]) => {
  const m = new Map<string, number>()
  for (const p of pts) m.set(p.t, (m.get(p.t) ?? 0) + p.v)
  return [...m].map(([t, v]) => ({ t, v: round(v, 0) }))
}

// ---------- MISO (public-api.misoenergy.org, docs.misoenergy.org) ----------
export const MISO_HUBS: Record<string, string> = { 'ILLINOIS.HUB': 'Illinois', 'INDIANA.HUB': 'Indiana', 'MICHIGAN.HUB': 'Michigan', 'MINN.HUB': 'Minnesota', 'ARKANSAS.HUB': 'Arkansas', 'LOUISIANA.HUB': 'Louisiana', 'MS.HUB': 'Mississippi', 'TEXAS.HUB': 'Texas' }
export function parseMisoLoad(json: string): LoadSeries {
  const j = JSON.parse(json).LoadInfo
  const m = String(j.RefId).match(/(\d{1,2})-([A-Za-z]{3})-(\d{4})/)
  if (!m) throw new Error('no date')
  const y = +m[3]
  const mo = MONTHS.findIndex((x) => x.startsWith(m[2].toLowerCase())) + 1
  const d = +m[1]
  const actual = (j.FiveMinTotalLoad ?? []).map((x: { Load: { Time: string; Value: string } }) => {
    const [h, mi] = x.Load.Time.split(':').map(Number)
    return { t: est(y, mo, d, h, mi), v: num(x.Load.Value) }
  })
  // hour ending N covers N-1 .. N; plot it at the hour's start
  const cleared = (j.ClearedMW ?? []).map((x: { ClearedMWHourly: { Hour: string; Value: string } }) => ({ t: est(y, mo, d, num(x.ClearedMWHourly.Hour) - 1, 0), v: num(x.ClearedMWHourly.Value) }))
  const latest = (j.MediumTermLoadForecast ?? []).map((x: { Forecast: { HourEnding: string; LoadForecast: string } }) => ({ t: est(y, mo, d, num(x.Forecast.HourEnding) - 1, 0), v: num(x.Forecast.LoadForecast) }))
  return { actual: clean(actual), dayAhead: [], latest: clean(latest), cleared: clean(cleared), unit: 'MW' }
}
/** {headers, data} from GetRealTimeFiveMinExPost/Current: the hubs only. */
export function parseMisoRtPrices(json: string): PriceRow[] {
  const j = JSON.parse(json) as { headers: string[]; data: (string | number)[][] }
  const H = j.headers.map((h) => h.toUpperCase())
  const ix = (n: string) => H.indexOf(n)
  const rows: PriceRow[] = []
  for (const r of j.data) {
    const node = String(r[ix('CPNODE')])
    if (!MISO_HUBS[node]) continue
    const t = String(r[ix('INTERVAL')])
    rows.push({ node, label: MISO_HUBS[node], rt: num(r[ix('LMP')]), congestion: num(r[ix('MCC')]), at: est(+t.slice(0, 4), +t.slice(5, 7), +t.slice(8, 10), +t.slice(11, 13), +t.slice(14, 16)) })
  }
  return rows
}
/** docs.misoenergy.org/marketreports/YYYYMMDD_da_exante_lmp.csv: hub LMPs by hour. */
export function parseMisoDaLmp(text: string, y: number, mo: number, d: number): PriceSeries[] {
  const rows = csv(text)
  const hi = rows.findIndex((r) => r[0]?.trim() === 'Node')
  if (hi < 0) throw new Error('no header')
  const head = rows[hi].map((h) => h.trim())
  const he = head.map((h, i) => [h.match(/^HE\s*(\d+)/)?.[1], i] as const).filter(([h]) => h)
  const out: PriceSeries[] = []
  for (const r of rows.slice(hi + 1)) {
    const node = r[0]?.trim()
    if (!MISO_HUBS[node] || r[2]?.trim() !== 'LMP') continue
    out.push({ label: MISO_HUBS[node], market: 'DA', points: he.map(([h, i]) => ({ t: est(y, mo, d, +h! - 1, 0), v: num(r[i]) })) })
  }
  return out
}
export function parseMisoConstraints(json: string): Constraint[] {
  const j = JSON.parse(json) as { Constraint?: { Name: string; Period: string; Price: string }[] }
  return (j.Constraint ?? [])
    .filter((c) => c.Name && c.Name !== 'None' && Number.isFinite(num(c.Price)))
    .map((c) => ({ name: c.Name, shadow: num(c.Price), market: 'RT' as const, at: c.Period ? est(+c.Period.slice(0, 4), +c.Period.slice(5, 7), +c.Period.slice(8, 10), +c.Period.slice(11, 13), +c.Period.slice(14, 16)) : undefined }))
}

// ---------- ERCOT (www.ercot.com dashboards) ----------
export const ercotTime = (s: string) => {
  // "2026-12-20 05:35:00-0600"
  const m = s.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})([+-]\d{2})(\d{2})$/)
  return m ? new Date(`${m[1]}T${m[2]}${m[3]}:${m[4]}`).toISOString() : new Date(s).toISOString()
}
export function parseErcotSupplyDemand(json: string): LoadSeries {
  const j = JSON.parse(json) as { data: { timestamp: string; demand: number; capacity: number; forecast: number }[]; forecast?: { timestamp: string; forecastedDemand: number; availCapGen: number; deliveryDateHrBegin?: string }[] }
  const actual = j.data.filter((x) => !x.forecast && x.demand > 0).map((x) => ({ t: ercotTime(x.timestamp), v: x.demand }))
  const intraday = j.data.filter((x) => x.forecast && x.demand > 0).map((x) => ({ t: ercotTime(x.timestamp), v: x.demand }))
  // forecast rows are stamped at the hour's end; plot at its start
  const ahead = (j.forecast ?? []).map((x) => ({ t: new Date(new Date(ercotTime(x.timestamp)).getTime() - 3600e3).toISOString(), v: x.forecastedDemand }))
  const cap = [...j.data.filter((x) => x.capacity > 0).map((x) => ({ t: ercotTime(x.timestamp), v: x.capacity })), ...(j.forecast ?? []).map((x) => ({ t: new Date(new Date(ercotTime(x.timestamp)).getTime() - 3600e3).toISOString(), v: x.availCapGen }))]
  return { actual: clean(actual), dayAhead: [], latest: clean([...intraday, ...ahead], 300), capacity: clean(cap, 600), unit: 'MW' }
}
export function parseErcotCondition(json: string): GridStatus {
  const c = JSON.parse(json).current_condition as { title?: string; condition_note?: string; eea_level?: number; state?: string; prc_value?: string; datetime?: number }
  const eea = c.eea_level ?? 0
  const st = (c.state ?? '').toLowerCase()
  const level: Level = eea > 0 ? 'emergency' : /emergency/.test(st) ? 'emergency' : /watch|conserv|advisory/.test(st) ? (/conserv/.test(st) ? 'alert' : 'watch') : 'normal'
  return { level, title: eea > 0 ? `EEA level ${eea}` : c.title || 'Normal conditions', note: [c.condition_note, c.prc_value ? `Reserves (PRC) ${c.prc_value} MW` : ''].filter(Boolean).join(' · '), at: c.datetime ? new Date(c.datetime * 1000).toISOString() : undefined }
}
/** Real-time settlement point prices (hb_lz.html): hubs and load zones. */
export function parseErcotRtPrices(html: string): PriceRow[] {
  const at = new Date().toISOString()
  return htmlRows(html)
    .filter((r) => /^(HB|LZ)_/.test(r[0]) && Number.isFinite(num(r[1])))
    .map((r) => ({ node: r[0], label: ercotName(r[0]), rt: num(r[1]), at }))
}
const ercotName = (n: string) => ({ HB_HOUSTON: 'Houston hub', HB_NORTH: 'North hub', HB_SOUTH: 'South hub', HB_WEST: 'West hub', HB_PAN: 'Panhandle hub', HB_BUSAVG: 'Bus average', HB_HUBAVG: 'Hub average', LZ_AEN: 'Austin Energy', LZ_CPS: 'CPS (San Antonio)', LZ_LCRA: 'LCRA', LZ_RAYBN: 'Rayburn' })[n] ?? (n.startsWith('LZ_') ? `${n.slice(3).charAt(0)}${n.slice(4).toLowerCase()} zone` : n)
/** Day-ahead settlement point prices (YYYYMMDD_dam_spp.html), every hub and load zone by hour. */
export function parseErcotDam(html: string): PriceSeries[] {
  const rows = htmlRows(html)
  const head = rows.find((r) => r[0] === 'Oper Day')
  if (!head) throw new Error('no header')
  const cols = head.map((h, i) => [h, i] as const).filter(([h]) => /^(HB|LZ)_/.test(h))
  const out = cols.map(([h]) => ({ label: ercotName(h), market: 'DA' as const, points: [] as Point[] }))
  for (const r of rows) {
    const m = r[0]?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
    if (!m) continue
    const t = zoned(+m[3], +m[1], +m[2], num(r[1]) - 1, 0, 'America/Chicago')
    cols.forEach(([, i], k) => out[k].points.push({ t, v: num(r[i]) }))
  }
  return out.filter((s) => s.points.length)
}
export function parseErcotOutages(json: string): { totals: OutageTotal[]; series: { label: string; points: Point[] }[] } {
  const j = JSON.parse(json) as { current: Record<string, { deliveryTime: string; Combined: Totals; Dispatchable: Totals; Renewable: Totals }>; previous?: Record<string, { deliveryTime: string; Combined: Totals }> }
  type Totals = { unplanned: number; planned: number; total: number }
  const cur = Object.values(j.current ?? {}).sort((a, b) => a.deliveryTime.localeCompare(b.deliveryTime))
  const last = cur.at(-1)
  if (!last) throw new Error('empty')
  const at = ercotTime(last.deliveryTime)
  const totals: OutageTotal[] = (['Dispatchable', 'Renewable', 'Combined'] as const).map((k) => ({ label: k === 'Combined' ? 'All generation' : k === 'Dispatchable' ? 'Thermal & storage' : 'Wind & solar', planned: last[k].planned, unplanned: last[k].unplanned, total: last[k].total, at }))
  const all = [...Object.values(j.previous ?? {}), ...cur].sort((a, b) => a.deliveryTime.localeCompare(b.deliveryTime))
  // one point an hour is plenty for a week
  const hourly = new Map<string, number>()
  for (const x of all) hourly.set(ercotTime(x.deliveryTime).slice(0, 13), x.Combined.total)
  return { totals, series: [{ label: 'Generation on outage (MW)', points: [...hourly].map(([t, v]) => ({ t: `${t}:00:00.000Z`, v })) }] }
}

// ---------- SPP (portal.spp.org file browser) ----------
export const gmt = (s: string) => {
  // "12/20/2026 18:05:00" in GMT, or ISO-ish
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})/)
  return m ? new Date(Date.UTC(+m[3], +m[1] - 1, +m[2], +m[4], +m[5])).toISOString() : new Date(s.replace(' ', 'T') + (s.endsWith('Z') ? '' : 'Z')).toISOString()
}
export const SPP_HUBS: Record<string, string> = { SPPNORTH_HUB: 'North hub', SPPSOUTH_HUB: 'South hub' }
export function parseSppRtPrices(text: string): PriceRow[] {
  return table(text)
    .filter((r) => SPP_HUBS[pick(r, /^Settlement Location/i) ?? ''])
    .map((r) => ({ node: pick(r, /^Settlement Location/i)!, label: SPP_HUBS[pick(r, /^Settlement Location/i)!], rt: num(pick(r, /^LMP$/i)), congestion: num(pick(r, /^MCC$/i)), at: gmt(pick(r, /^GMTIntervalEnd/i) ?? '') }))
}
/** OP-MTLF-YYYYMMDDHH00.csv: mid-term load forecast with the averaged actual. */
export function parseSppMtlf(text: string): LoadSeries {
  const rows = table(text)
  const f: Point[] = []
  const a: Point[] = []
  for (const r of rows) {
    if (r.BAA && r.BAA !== 'SPP') continue
    const t = new Date(new Date(gmt(pick(r, /^GMTIntervalEnd/i) ?? '')).getTime() - 3600e3).toISOString()
    const fv = num(pick(r, /^MTLF$/i))
    const av = num(pick(r, /^Averaged Actual$/i))
    if (Number.isFinite(fv)) f.push({ t, v: fv })
    if (Number.isFinite(av)) a.push({ t, v: av })
  }
  // Files can carry the SPP and the smaller western (SWPW) areas side by side: keep SPP's, the larger.
  const maxBy = (pts: Point[]) => {
    const m = new Map<string, number>()
    for (const p of pts) m.set(p.t, Math.max(m.get(p.t) ?? 0, p.v))
    return [...m].map(([t, v]) => ({ t, v }))
  }
  return { actual: clean(maxBy(a)), dayAhead: [], latest: clean(maxBy(f)), unit: 'MW' }
}
export function parseSppConstraints(text: string, market: 'RT' | 'DA'): Constraint[] {
  const rows = table(text)
  const by = new Map<string, Constraint>()
  for (const r of rows) {
    const name = pick(r, /^Monitored Facility/i) || pick(r, /^Constraint Name/i) || ''
    const shadow = num(pick(r, /^Shadow Price/i))
    if (!name || !Number.isFinite(shadow)) continue
    const k = `${name}|${pick(r, /^Contingen/i) ?? ''}`
    const prev = by.get(k)
    if (!prev) by.set(k, { name, contingency: pick(r, /^Contingen(t Facility|cy Name)/i) || undefined, shadow, market, hours: 1, at: gmt(pick(r, /^GMTIntervalEnd/i) ?? '') })
    else {
      prev.hours = (prev.hours ?? 1) + 1
      if (Math.abs(shadow) > Math.abs(prev.shadow)) prev.shadow = shadow
    }
  }
  return [...by.values()]
}

// ---------- CAISO (caiso.com Today's Outlook, OASIS) ----------
export function parseCaisoDemand(text: string, y: number, mo: number, d: number): LoadSeries {
  const rows = table(text)
  const at = (hm: string) => {
    const [h, mi] = hm.split(':').map(Number)
    return zoned(y, mo, d, h, mi, 'America/Los_Angeles')
  }
  const col = (re: RegExp) => rows.map((r) => ({ t: at(pick(r, /^Time$/i) ?? '0:00'), v: num(pick(r, re)) })).filter((p) => Number.isFinite(p.v))
  // The day-ahead forecast repeats each hourly value every five minutes: keep one per hour.
  const da = col(/^Day ahead forecast/i).filter((p) => new Date(p.t).getUTCMinutes() === 0)
  return { actual: clean(col(/^Current demand/i)), dayAhead: clean(da), latest: clean(col(/^Hour ahead forecast/i)), unit: 'MW' }
}
export const CAISO_HUBS: Record<string, string> = { 'TH_NP15_GEN-APND': 'NP15', 'TH_SP15_GEN-APND': 'SP15', 'TH_ZP26_GEN-APND': 'ZP26' }
export function parseCaisoLmp(text: string, market: 'DA' | 'RT'): PriceSeries[] {
  const rows = table(text)
  const by = new Map<string, Point[]>()
  for (const r of rows) {
    if ((pick(r, /^LMP_TYPE$/i) ?? 'LMP') !== 'LMP') continue
    const node = pick(r, /^NODE$/i) ?? pick(r, /^NODE_ID$/i) ?? ''
    if (!CAISO_HUBS[node]) continue
    const v = num(pick(r, /^MW$/i) ?? pick(r, /^VALUE$/i) ?? pick(r, /^PRC$/i))
    const t = pick(r, /^INTERVALSTARTTIME_GMT$/i)
    if (!t || !Number.isFinite(v)) continue
    if (!by.has(node)) by.set(node, [])
    by.get(node)!.push({ t: new Date(t).toISOString(), v })
  }
  return [...by].map(([node, points]) => ({ label: CAISO_HUBS[node], market, points: clean(points) }))
}
export function parseCaisoNomogram(text: string): Constraint[] {
  const rows = table(text)
  const by = new Map<string, Constraint>()
  for (const r of rows) {
    const name = pick(r, /^NOMOGRAM_ID_XML$/i) ?? pick(r, /^NOMOGRAM_ID$/i) ?? pick(r, /CONSTRAINT/i) ?? ''
    const v = num(pick(r, /^PRC$/i) ?? pick(r, /SHADOW/i) ?? pick(r, /^MW$/i) ?? pick(r, /^VALUE$/i))
    if (!name || !Number.isFinite(v) || v === 0) continue
    const prev = by.get(name)
    if (!prev) by.set(name, { name, shadow: v, market: 'DA', hours: 1 })
    else {
      prev.hours = (prev.hours ?? 1) + 1
      if (Math.abs(v) > Math.abs(prev.shadow)) prev.shadow = v
    }
  }
  return [...by.values()]
}

// ---------- NYISO (oasis-postings.prod.nysdi.com, mis.nyiso.com) ----------
export const NY = 'America/New_York'
const nyZone = (n: string) => ({ 'N.Y.C.': 'New York City', 'LONGIL': 'Long Island', 'CAPITL': 'Capital', 'HUD VL': 'Hudson Valley', 'MILLWD': 'Millwood', 'DUNWOD': 'Dunwoodie', 'CENTRL': 'Central', 'GENESE': 'Genesee', 'WEST': 'West', 'NORTH': 'North', 'MHK VL': 'Mohawk Valley' })[n.toUpperCase()] ?? n
const NY_ZONES = new Set(['N.Y.C.', 'LONGIL', 'CAPITL', 'HUD VL', 'WEST', 'CENTRL', 'NORTH', 'GENESE', 'MHK VL', 'MILLWD', 'DUNWOD'])
export function parseNyisoRtPrices(text: string): PriceRow[] {
  return table(text)
    .filter((r) => NY_ZONES.has((pick(r, /^Name$/i) ?? '').toUpperCase()))
    .map((r) => ({ node: pick(r, /^Name$/i)!, label: nyZone(pick(r, /^Name$/i)!), rt: num(pick(r, /^LBMP/i)), congestion: num(pick(r, /Congestion/i)), at: usStamp(pick(r, /^Time Stamp/i) ?? '', NY) ?? undefined }))
}
/** NYISO's price at its PJM border (the "PJM" proxy row of the same zone file): a keyless read on eastern PJM prices. */
export function parseNyisoPjmBorder(text: string): PriceRow[] {
  return table(text)
    .filter((r) => (pick(r, /^Name$/i) ?? '').toUpperCase() === 'PJM')
    .map((r) => ({ node: 'NYISO:PJM', label: 'New York border (NYISO price)', rt: num(pick(r, /^LBMP/i)), congestion: num(pick(r, /Congestion/i)), at: usStamp(pick(r, /^Time Stamp/i) ?? '', NY) ?? undefined }))
    .filter((r) => Number.isFinite(r.rt))
    .slice(-1)
}
export function parseNyisoDaPrices(text: string): PriceSeries[] {
  const by = new Map<string, Point[]>()
  for (const r of table(text)) {
    const n = (pick(r, /^Name$/i) ?? '').toUpperCase()
    if (!NY_ZONES.has(n)) continue
    const t = usStamp(pick(r, /^Time Stamp/i) ?? '', NY)
    if (!t) continue
    if (!by.has(n)) by.set(n, [])
    by.get(n)!.push({ t, v: num(pick(r, /^LBMP/i)) })
  }
  return [...by].map(([n, points]) => ({ label: nyZone(n), market: 'DA' as const, points: clean(points) }))
}
export function parseNyisoForecast(text: string): Point[] {
  return clean(table(text).map((r) => ({ t: usStamp(pick(r, /^Time Stamp/i) ?? '', NY) ?? '', v: num(pick(r, /^NYISO$/i)) })), 200)
}
export function parseNyisoLoad(text: string): Point[] {
  return clean(sumBy(table(text).map((r) => ({ t: usStamp(pick(r, /^Time Stamp/i) ?? '', NY) ?? '', v: num(pick(r, /^Load$/i)) }))))
}
export function parseNyisoConstraints(text: string, market: 'RT' | 'DA'): Constraint[] {
  const by = new Map<string, Constraint>()
  for (const r of table(text)) {
    const name = pick(r, /^Limiting Facility/i) ?? ''
    const cost = num(pick(r, /Constraint Cost/i))
    if (!name || !Number.isFinite(cost)) continue
    const contingency = (pick(r, /^Contingency/i) ?? '').trim() || undefined
    const k = `${name}|${contingency ?? ''}`
    const prev = by.get(k)
    if (!prev) by.set(k, { name, contingency, shadow: cost, market, hours: 1, at: usStamp(pick(r, /^Time Stamp/i) ?? '', NY) ?? undefined })
    else {
      prev.hours = (prev.hours ?? 1) + 1
      if (Math.abs(cost) > Math.abs(prev.shadow)) prev.shadow = cost
    }
  }
  return [...by.values()]
}
/** Transmission outage schedule: what is out now and what goes out in the next week. */
export function parseNyisoOutages(text: string, now = Date.now()): Outage[] {
  const out: Outage[] = []
  for (const r of table(text)) {
    const start = usStamp(`${pick(r, /^Date Out/i)} ${pick(r, /^Time Out/i)}`, NY)
    const end = usStamp(`${pick(r, /^Date In/i)} ${pick(r, /^Time In/i)}`, NY)
    if (!start) continue
    const s = new Date(start).getTime()
    const e = end ? new Date(end).getTime() : s
    if (e < now || s > now + 7 * 864e5) continue
    out.push({ name: pick(r, /^Equipment Name/i) ?? '', kind: pick(r, /^Equipment Type/i) ?? 'Transmission', start, end: end ?? undefined, status: pick(r, /^Status$/i) || undefined, owner: pick(r, /^Called In/i) || undefined })
  }
  return out.sort((a, b) => (a.start ?? '').localeCompare(b.start ?? '')).slice(0, 400)
}
export function parseNyisoGenOutages(text: string): Point[] {
  return clean(
    table(text).map((r) => {
      const d = (pick(r, /^Date$/i) ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})|(\d{4})-(\d{2})-(\d{2})/)
      const t = d ? (d[1] ? zoned(+d[3], +d[1], +d[2], 0, 0, NY) : zoned(+d[4], +d[5], +d[6], 0, 0, NY)) : ''
      return { t, v: num(pick(r, /Generation Outage/i)) }
    }),
    60,
  )
}
export function parseNyisoEvents(text: string): GridEvent[] {
  const rows = csv(text)
  if (rows.length < 2) return []
  return rows
    .slice(1)
    .map((r) => ({ t: usStamp(r[0] ?? '', NY) ?? '', text: (r.at(-1) ?? '').trim() }))
    .filter((e) => e.t && e.text)
    .slice(-25)
    .reverse()
}

// ---------- ISO New England (www.iso-ne.com) ----------
export const ISONE_LOCS: Record<string, string> = { '4000': 'Internal hub', '4001': 'Maine', '4002': 'New Hampshire', '4003': 'Vermont', '4004': 'Connecticut', '4005': 'Rhode Island', '4006': 'SE Mass', '4007': 'W/C Mass', '4008': 'NE Mass/Boston' }
/** ISO Express CSV: C (comment), H (header) and D (data) rows. */
export function isoExpress(text: string): Record<string, string>[] {
  const rows = csv(text)
  const head = rows.find((r) => r[0] === 'H')
  if (!head) return []
  return rows.filter((r) => r[0] === 'D').map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])))
}
export function parseIsoneRtPrices(text: string): PriceRow[] {
  return isoExpress(text)
    .filter((r) => ISONE_LOCS[pick(r, /^Location ID$/i) ?? ''])
    .map((r) => {
      const t = (pick(r, /^Local Time$/i) ?? '').match(/(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/)
      return { node: pick(r, /^Location ID$/i)!, label: ISONE_LOCS[pick(r, /^Location ID$/i)!], rt: num(pick(r, /^LMP$/i)), congestion: num(pick(r, /^Congestion/i)), at: t ? zoned(+t[1], +t[2], +t[3], +t[4], +t[5], NY) : undefined }
    })
}
export function parseIsoneDaLmp(text: string): PriceSeries[] {
  const by = new Map<string, Point[]>()
  for (const r of isoExpress(text)) {
    const type = pick(r, /^Location Type$/i) ?? ''
    if (!/HUB|LOAD ZONE/i.test(type)) continue
    const label = ISONE_LOCS[pick(r, /^Location ID$/i) ?? '']
    if (!label) continue
    const d = (pick(r, /^Date$/i) ?? '').match(/(\d{2})\/(\d{2})\/(\d{4})/)
    const he = num(pick(r, /^Hour Ending$/i))
    if (!d || !Number.isFinite(he)) continue
    if (!by.has(label)) by.set(label, [])
    by.get(label)!.push({ t: zoned(+d[3], +d[1], +d[2], he - 1, 0, NY), v: num(pick(r, /^Locational Marginal Price$/i)) })
  }
  return [...by].map(([label, points]) => ({ label, market: 'DA' as const, points: clean(points) }))
}
export function parseIsoneLoad(json: string): LoadSeries {
  const d = JSON.parse(json)[0].data as { actual?: { BeginDate: string; LoadMw: number }[]; priorDay?: { BeginDate: string; Mw: number }[]; forecast?: { BeginDate: string; Mw: number }[]; cleared?: { BeginDate: string; Mw: number }[] }
  const pts = (a: { BeginDate: string; Mw?: number; LoadMw?: number }[] | undefined) => clean((a ?? []).map((x) => ({ t: new Date(x.BeginDate).toISOString(), v: num(x.LoadMw ?? x.Mw) })))
  return { actual: pts(d.actual), dayAhead: pts(d.priorDay), latest: pts(d.forecast), cleared: pts(d.cleared), unit: 'MW' }
}
export function parseIsoneCondition(json: string): GridStatus {
  const c = JSON.parse(json)[0].data.PowerSystemConditions.PowerSystemCondition[0] as { SystemCondition: string; ActionDescription?: string }
  const s = c.SystemCondition.toLowerCase()
  const level: Level = /normal/.test(s) ? 'normal' : /watch|caution/.test(s) ? 'watch' : /warning|alert|m.?lcc|oP.?4/i.test(s) ? 'alert' : /emergency|op.?7|load shed/i.test(s) ? 'emergency' : 'watch'
  return { level, title: c.SystemCondition.replace(/^\w/, (x) => x.toUpperCase()), note: (c.ActionDescription ?? '').replace(/<[^>]+>/g, '').trim(), at: new Date().toISOString() }
}

// ---------- PJM (api.pjm.com Data Miner 2: needs a free key) ----------
export interface PjmItem {
  [k: string]: string | number | null
}
export function pjmItems(json: string): PjmItem[] {
  const j = JSON.parse(json) as { items?: PjmItem[] }
  return j.items ?? []
}
export const PJM_HUBS: Record<string, string> = { 'WESTERN HUB': 'Western hub', 'EASTERN HUB': 'Eastern hub', 'AEP-DAYTON HUB': 'AEP-Dayton hub', 'N ILLINOIS HUB': 'N. Illinois hub', 'DOMINION HUB': 'Dominion hub', 'NEW JERSEY HUB': 'New Jersey hub', 'OHIO HUB': 'Ohio hub', 'WEST INT HUB': 'West interface hub', 'CHICAGO HUB': 'Chicago hub', 'CHICAGO GEN HUB': 'Chicago Gen hub', 'AEP GEN HUB': 'AEP Gen hub', 'ATSI GEN HUB': 'ATSI Gen hub' }
const pjmT = (v: unknown) => (typeof v === 'string' ? new Date(v.endsWith('Z') ? v : `${v}Z`).toISOString() : '')

// ---------- EIA hourly grid monitor (api.eia.gov v2: needs a free key) ----------
export const EIA_BAS: { ba: string; name: string }[] = [
  { ba: 'PJM', name: 'PJM' },
  { ba: 'SOCO', name: 'Southern Company' },
  { ba: 'TVA', name: 'TVA' },
  { ba: 'DUK', name: 'Duke Energy Carolinas' },
  { ba: 'CPLE', name: 'Duke Energy Progress East' },
  { ba: 'FPL', name: 'Florida Power & Light' },
  { ba: 'BPAT', name: 'Bonneville Power' },
  { ba: 'PACE', name: 'PacifiCorp East' },
  { ba: 'AZPS', name: 'Arizona Public Service' },
  { ba: 'PSCO', name: 'Public Service Co. of Colorado' },
]
/**
 * EIA's public Grid Monitor data (www.eia.gov/electricity/930-api, no key) reshaped into the rows the
 * keyed API returns, so one set of readers serves both. Its hours are stamped in UTC.
 */
export function eia930Rows(json: string): string {
  const j = JSON.parse(json) as { data?: { RESPONDENT_ID: string; TYPE_ID: string; FUEL_TYPE_ID?: string; VALUES?: { DATES?: string[]; DATA?: (number | null)[] } }[] }[]
  const data: { period: string; respondent: string; type: string; fueltype?: string; value: number | null }[] = []
  for (const s of j[0]?.data ?? []) {
    const dates = s.VALUES?.DATES ?? []
    dates.forEach((d, i) => {
      const m = d.match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2})/)
      const v = s.VALUES?.DATA?.[i]
      if (m && v !== null && v !== undefined) data.push({ period: `${m[3]}-${m[1]}-${m[2]}T${m[4]}`, respondent: s.RESPONDENT_ID, type: s.TYPE_ID, fueltype: s.FUEL_TYPE_ID, value: v })
    })
  }
  return JSON.stringify({ response: { data } })
}
export function parseEia(json: string): DemandSeries[] {
  const rows = (JSON.parse(json).response?.data ?? []) as { period: string; respondent: string; type: string; value: string | number }[]
  return EIA_BAS.map(({ ba, name }) => {
    const mine = rows.filter((r) => r.respondent === ba)
    const pts = (type: string) => clean(mine.filter((r) => r.type === type).map((r) => ({ t: new Date(`${r.period}:00:00Z`).toISOString(), v: num(r.value) })), 72)
    return { ba, name, demand: pts('D'), forecast: pts('DF') }
  }).filter((s) => s.demand.length || s.forecast.length)
}

// ---------- NRC: power reactor status ----------
// The NRC's daily text file: ReportDt|Unit|Power, newest day first.
export const REACTOR_ISO: [RegExp, IsoId][] = [
  [/beaver valley|braidwood|byron|calvert|\bcook\b|dresden|hope creek|lasalle|limerick|north anna|peach bottom|quad cities|salem|surry|susquehanna|davis-besse|perry/i, 'PJM'],
  [/clinton|fermi|monticello|prairie island|palisades|callaway|arkansas|river bend|waterford|grand gulf|point beach/i, 'MISO'],
  [/comanche|south texas/i, 'ERCOT'],
  [/wolf creek|cooper/i, 'SPP'],
  [/diablo/i, 'CAISO'],
  [/fitzpatrick|ginna|nine mile/i, 'NYISO'],
  [/millstone|seabrook/i, 'ISONE'],
]
export function parseReactors(text: string): { date: string; units: Reactor[] } {
  const lines = text.split(/\r?\n/).slice(1).map((l) => l.split('|')).filter((p) => p.length >= 3)
  if (!lines.length) throw new Error('empty')
  const day = (s: string) => s.split(' ')[0]
  const dates = [...new Set(lines.map((p) => day(p[0])))]
  const sortKey = (s: string) => {
    const [m, d, y] = s.split('/').map(Number)
    return y * 10000 + m * 100 + d
  }
  dates.sort((a, b) => sortKey(b) - sortKey(a))
  const [today, prior] = dates
  const priorPower = new Map(lines.filter((p) => day(p[0]) === prior).map((p) => [p[1].trim(), num(p[2])]))
  const units = lines
    .filter((p) => day(p[0]) === today)
    .map((p) => {
      const unit = p[1].trim()
      return { unit, power: num(p[2]), prior: priorPower.get(unit), iso: REACTOR_ISO.find(([re]) => re.test(unit))?.[1] }
    })
  const [m, d, y] = today.split('/').map(Number)
  return { date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, units }
}

// ---------- weather that strains the grid (api.weather.gov) ----------
export const GRID_WEATHER = /extreme heat|excessive heat|heat advisory|extreme cold|cold weather advisory|wind chill (warning|advisory)|winter storm warning|ice storm|blizzard|hurricane warning|tropical storm warning|high wind warning|red flag warning|fire weather/i
export function parseGridWeather(json: string): WeatherAlert[] {
  const j = JSON.parse(json) as { features: { id: string; properties: { event: string; severity: string; areaDesc: string; onset?: string; ends?: string; expires?: string; description?: string; senderName?: string; affectedZones?: string[]; geocode?: { UGC?: string[] }; '@id'?: string } }[] }
  const by = new Map<string, WeatherAlert>()
  for (const f of j.features ?? []) {
    const p = f.properties
    if (!GRID_WEATHER.test(p.event)) continue
    const states = [...new Set((p.geocode?.UGC ?? []).map((u) => u.slice(0, 2)))]
    const isos = ISOS.filter((i) => i.states.some((s) => states.includes(s))).map((i) => i.id)
    const zones = (p.affectedZones ?? []).map(zoneKey).filter(Boolean)
    const what = p.description?.match(/\*\s*WHAT\.{2,}([\s\S]*?)(?:\n\s*\n|\n\*|$)/)?.[1].replace(/\s+/g, ' ').trim()
    const part: WeatherPart = { area: p.areaDesc, ends: p.ends ?? p.expires, what: what?.slice(0, 400), office: p.senderName?.replace(/^NWS /, ''), zones }
    // one row per event type and state group, holding every warning behind it
    const k = `${p.event}|${states.join(',')}`
    const row = by.get(k)
    if (row) {
      row.parts!.push(part)
      row.zones = [...new Set([...row.zones!, ...zones])]
      if (part.ends && (!row.ends || Date.parse(part.ends) > Date.parse(row.ends))) row.ends = part.ends
      continue
    }
    by.set(k, { id: f.id, event: p.event, severity: p.severity, area: p.areaDesc.split(';').slice(0, 4).join(';') + (p.areaDesc.split(';').length > 4 ? '…' : ''), states, isos, onset: p.onset, ends: p.ends ?? p.expires, url: `https://alerts.weather.gov/search?id=${encodeURIComponent(f.id.split('/').at(-1) ?? '')}`, zones, parts: [part] })
  }
  const rank = (e: string) => (/warning/i.test(e) ? 0 : 1)
  return [...by.values()].sort((a, b) => rank(a.event) - rank(b.event)).slice(0, 60)
}

/** Notes which footprints each warning's zones lie in. `where` answers null for a zone that can't be placed; its state decides then. */
export function placeAlerts(alerts: WeatherAlert[], where: (zone: string) => IsoId[] | null): WeatherAlert[] {
  return alerts.map((a) => {
    if (!a.zones?.length) return a
    const regions: NonNullable<WeatherAlert['regions']> = {}
    for (const z of a.zones) {
      const st = z.split('/')[1]?.slice(0, 2)
      const at: WxRegion[] = where(z) ?? ISOS.filter((i) => i.states.includes(st)).map((i) => i.id)
      for (const r of at.length ? at : (['outside'] as const)) (regions[r] ??= []).push(z)
    }
    return { ...a, regions, isos: ISOS.filter((i) => regions[i.id]).map((i) => i.id) }
  })
}
/** The warnings in one region, each cut down to the areas, states and end time that apply there. */
export function regionAlerts(alerts: WeatherAlert[], id: WxRegion): WeatherAlert[] {
  return alerts.flatMap((a) => {
    // a copy saved before zones were matched to footprints knows only its states
    if (!a.regions || !a.parts) return (id === 'outside' ? !a.isos.length : a.isos.includes(id)) ? [a] : []
    const zones = a.regions[id]
    if (!zones?.length) return []
    const mine = new Set(zones)
    const parts = a.parts.flatMap((p) => {
      const names = p.area.split(';')
      const keep = p.zones.map((z) => mine.has(z))
      if (!keep.some(Boolean)) return []
      // the Weather Service names areas in the order it lists their zones
      return [{ ...p, area: names.length === p.zones.length ? names.filter((_, i) => keep[i]).join(';') : p.area, zones: p.zones.filter((_, i) => keep[i]) }]
    })
    const ends = parts.reduce<string | undefined>((m, p) => (p.ends && (!m || Date.parse(p.ends) > Date.parse(m)) ? p.ends : m), undefined)
    return [{ ...a, zones, parts, states: [...new Set(zones.map((z) => z.split('/')[1].slice(0, 2)))], area: parts.map((p) => p.area).join('; '), ends: ends ?? a.ends }]
  })
}

// ---------- FERC in the Federal Register ----------
export const FR_API = 'https://www.federalregister.gov/api/v1/documents.json'
const FR_FIELDS = ['title', 'type', 'abstract', 'publication_date', 'html_url', 'raw_text_url', 'docket_ids', 'comments_close_on', 'effective_on', 'document_number'].map((f) => `fields[]=${f}`).join('&')
export const frQuery = (term: string, n = 20, type?: string) => `${FR_API}?conditions[agencies][]=federal-energy-regulatory-commission${term ? `&conditions[term]=${encodeURIComponent(term)}` : ''}${type ? `&conditions[type][]=${type}` : ''}&order=newest&per_page=${n}&${FR_FIELDS}`
export interface FrDoc {
  title: string
  type: string
  abstract: string | null
  publication_date: string
  html_url: string
  raw_text_url?: string
  docket_ids?: string[]
  comments_close_on?: string | null
  effective_on?: string | null
  document_number: string
}
/**
 * A Federal Register document's plain text as paragraphs. The raw text comes wrapped at 72 columns inside
 * a <pre>; lines are rejoined, page markers and the print header dropped. Federal Register text is a work
 * of the U.S. government and in the public domain, so it may be shown in full.
 */
export function frParagraphs(raw: string, maxChars = 120000): string[] {
  const text = raw
    .replace(/<title>[\s\S]*?<\/title>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/\r/g, '')
    .replace(/\[\[Page \d+\]\]/g, '')
  const out: string[] = []
  let size = 0
  for (const block of text.split(/\n\s*\n/)) {
    const p = block.split('\n').map((l) => l.trim()).filter((l) => l && !/^[=\-_]{5,}$/.test(l)).join(' ').replace(/(\w)- (\w)/g, '$1-$2').replace(/\s+/g, ' ').trim()
    if (!p || /^\[Federal Register Volume|^\[(Notices|Rules and Regulations|Proposed Rules)\]$|^\[Pages? [\d-]+\]$|^From the Federal Register Online|^\[FR Doc No:|^=+$|^-+$/.test(p)) continue
    if (size + p.length > maxChars) {
      out.push('The document continues at the Federal Register (link above).')
      break
    }
    out.push(p)
    size += p.length
  }
  return out
}
export const frResults = (json: string) => (JSON.parse(json).results ?? []) as FrDoc[]
export const RTO_APPLICANT: [RegExp, IsoId][] = [
  [/pjm/i, 'PJM'],
  [/midcontinent independent|\bmiso\b/i, 'MISO'],
  [/southwest power pool/i, 'SPP'],
  [/california independent system operator/i, 'CAISO'],
  [/new york independent system operator/i, 'NYISO'],
  [/iso new england|new england power pool/i, 'ISONE'],
]
/** 1/2/27 or 1/2/2027 → ISO, at 5 p.m. Eastern (FERC's filing deadline). */
const fercDate = (s: string, hour = 17) => {
  const m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/)
  if (!m) return undefined
  const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]
  return zoned(y, +m[1], +m[2], hour, 0, NY)
}
/** FERC's "Combined Notice of Filings": one block per filing, with its comment date. */
export function parseCombinedNotice(text: string, url: string, published: string): Filing[] {
  // The Federal Register's page marks can land inside a filing.
  const t = text.replace(/\[\[Page \d+\]\]/g, ' ').replace(/\s+/g, ' ')
  const out: Filing[] = []
  const re = /Docket Numbers?:\s*(.+?)\s*Applicants?:\s*(.+?)\s*Description:\s*(.+?)\s*Filed Dates?:\s*(.+?)\s*Accession Numbers?:\s*(.+?)\s*Comment Date:\s*(.+?\d{1,2}\/\d{1,2}\/\d{2,4})/g
  for (const m of t.matchAll(re)) {
    const applicant = m[2].replace(/\.$/, '').trim()
    const docket = m[1].replace(/\.$/, '').trim()
    // electric rate, complaint, reliability, rulemaking and securities dockets; not gas pipelines or QF notices
    if (/^(RP|CP|PR|OR|IS|QF)\d/.test(docket)) continue
    out.push({ docket, applicant, description: m[3].replace(/\.$/, '').trim(), filed: fercDate(m[4], 12), accession: m[5].replace(/\.$/, '').trim(), comment: fercDate(m[6]), url, published, iso: RTO_APPLICANT.find(([r]) => r.test(applicant))?.[1] })
  }
  return out
}
/** The Sunshine Act notice for the monthly open meeting: date and agenda items. */
export function parseSunshine(text: string, url: string): OpenMeeting | null {
  const t = text.replace(/\r/g, '')
  const dm = t.match(/TIME AND DATE:\s*([A-Za-z]+ \d{1,2}, \d{4})/i) ?? t.match(/((?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4})/)
  if (!dm) return null
  const [mon, day, year] = dm[1].replace(',', '').split(' ')
  const date = zoned(+year, MONTHS.indexOf(mon.toLowerCase()) + 1, +day, 10, 0, NY)
  const items: AgendaItem[] = []
  const flat = t.replace(/\n(?![EGHMCA]-\d)/g, ' ')
  for (const m of flat.matchAll(/\b([EGHMCA]-\d{1,2})\b[\s.]+((?:[A-Z]{2}\d{2}-\d+-\d{3}[\s,;.]*(?:and\s+)?)+)(.*)/g)) {
    const dockets = [...m[2].matchAll(/[A-Z]{2}\d{2}-\d+-\d{3}/g)].map((x) => x[0])
    let title = m[3].replace(/\s+/g, ' ').replace(/^[\s.]+/, '').split(/\s+[EGHMCA]-\d{1,2}\b/)[0]
      .replace(/[.\s]*-{4,}[\s\S]*$/, '')
      .replace(/\s*([A-Z]{2}\d{2}-\d+-\d{3})\.{3,}\s*/g, '; $1 ')
      .trim()
    if (title.length > 200) title = `${title.slice(0, 200).replace(/\s+\S*$/, '')}…`
    if (!items.some((x) => x.item === m[1])) items.push({ item: m[1], dockets, title })
  }
  return { date, url, items }
}
/** Notices that FERC staff may attend RTO stakeholder meetings: each meeting with its date. */
export function parseStaffAttendance(text: string, url: string): Meeting[] {
  const t = text.replace(/\s+/g, ' ')
  const out: Meeting[] = []
  const re = /([A-Z][A-Za-z0-9&/().,'’ -]{6,140}?)[\s,:–-]+((January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2})(?:\s*[-–]\s*\d{1,2})?,? (\d{4}))/g
  for (const m of t.matchAll(re)) {
    const title = m[1].replace(/^(and|the|meeting of|including)\s+/i, '').replace(/^.*?(?=(PJM|MISO|Midcontinent|SPP|Southwest Power Pool|ISO New England|NEPOOL|New York|NYISO|California|CAISO|ERCOT|Western|WECC|NERC|SERTP|Southeast|Joint|Board))/, '').trim()
    if (!/PJM|MISO|Midcontinent|SPP|Southwest Power Pool|ISO New England|NEPOOL|NYISO|New York Independent|CAISO|California Independent|ERCOT|NERC|WECC|SERTP|Markets\+|WEIM|EDAM|Western Resource Adequacy/i.test(title)) continue
    if (/Commission|Federal Register|Docket No/i.test(title) || title.length < 8) continue
    const start = zoned(+m[5], MONTHS.indexOf(m[3].toLowerCase()) + 1, +m[4], 12, 0, NY)
    const org = /PJM/.test(title) ? 'PJM' : /MISO|Midcontinent/.test(title) ? 'MISO' : /SPP|Southwest Power Pool|Markets\+/.test(title) ? 'SPP' : /ISO New England|NEPOOL/.test(title) ? 'ISONE' : /NYISO|New York/.test(title) ? 'NYISO' : /CAISO|California|WEIM|EDAM/.test(title) ? 'CAISO' : /ERCOT/.test(title) ? 'ERCOT' : /NERC/.test(title) ? 'NERC' : 'Other'
    out.push({ id: `fr-${org}-${start.slice(0, 10)}-${title.slice(0, 30)}`, org, title, start, allDay: true, url, source: 'FERC staff attendance notice' })
  }
  return out
}

// ---------- stakeholder calendars ----------
const WINDOWS_TZ: Record<string, string> = { 'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago', 'Mountain Standard Time': 'America/Denver', 'Pacific Standard Time': 'America/Los_Angeles' }
function validZone(z?: string) {
  if (!z) return undefined
  const name = WINDOWS_TZ[z] ?? z
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name })
    return name
  } catch {
    return undefined
  }
}
/** iCalendar (RFC 5545): the VEVENTs, lines unfolded. */
export function parseIcs(text: string, org: string, source: string, tz: string): Meeting[] {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)
  const out: Meeting[] = []
  let ev: Record<string, string> | null = null
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') ev = {}
    else if (line === 'END:VEVENT' && ev) {
      const raw = ev.DTSTART ?? ''
      const m = raw.match(/(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/)
      if (m && ev.SUMMARY) {
        const allDay = !m[4]
        const zone = validZone(ev.DTSTART_TZID) ?? tz
        const start = m[7] ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])).toISOString() : zoned(+m[1], +m[2], +m[3], allDay ? 12 : +m[4], allDay ? 0 : +m[5], zone)
        const unesc = (s?: string) => s?.replace(/\\n/g, ' ').replace(/\\([,;\\])/g, '$1').trim()
        out.push({ id: ev.UID ?? `${org}-${start}-${ev.SUMMARY}`, org, title: unesc(ev.SUMMARY)!, start, allDay, location: unesc(ev.LOCATION) || undefined, url: unesc(ev.URL) || undefined, source })
      }
      ev = null
    } else if (ev) {
      const i = line.indexOf(':')
      if (i < 0) continue
      const [key, ...params] = line.slice(0, i).split(';')
      ev[key] = line.slice(i + 1)
      const tzid = params.find((p) => p.startsWith('TZID='))
      if (key === 'DTSTART' && tzid) ev.DTSTART_TZID = tzid.slice(5).replace(/"/g, '')
    }
  }
  return out
}
const MON3 = MONTHS.map((m) => m.slice(0, 3))
const titleCase = (s: string) => s.replace(/-+/g, ' ').replace(/\b(\w)/g, (c) => c.toUpperCase()).replace(/\b(Iso|Rto|Tac|Prs|Ros|Wms|Rms|Ipsac|Mtep|Pac|Mrc|Mc|Tc|Rc|Teac|Fera|Ercot|Spp|Miso|Caiso|Pjm|Nerc|Wecc)\b/g, (w) => w.toUpperCase())
/** Event links whose address carries the date: ERCOT (/calendar/MMDDYYYY-Title),
 *  CAISO (/meetings-events/calendar/title-mon-dd-yyyy-hhmm-am), SPP (/calendar-list/title-YYYYMMDD/). */
export function parseCalendarLinks(html: string, org: IsoId, base: string): Meeting[] {
  const out: Meeting[] = []
  const tz = isoById(org)!.tz
  let prevEnd = 0
  for (const m of html.matchAll(/href="([^"]+)"/g)) {
    const href = m[1].replace(/&amp;/g, '&')
    let title = ''
    let start = ''
    let timed = /-(am|pm)\/?$/.test(href)
    let x: RegExpMatchArray | null
    if ((x = href.match(/\/calendar\/(\d{2})(\d{2})(\d{4})-([^/?#"]+)/))) {
      title = titleCase(decodeURIComponent(x[4]))
      start = zoned(+x[3], +x[1], +x[2], 12, 0, tz)
    } else if ((x = href.match(/\/meetings-events\/calendar\/([a-z0-9-]+?)-([a-z]{3})-(\d{2})-(\d{4})(?:-(\d{2})(\d{2})-(am|pm))?\/?$/))) {
      title = titleCase(x[1])
      const mo = MON3.indexOf(x[2]) + 1
      const h = x[5] ? (+x[5] % 12) + (x[7] === 'pm' ? 12 : 0) : 12
      if (mo) start = zoned(+x[4], mo, +x[3], h, x[6] ? +x[6] : 0, tz)
    } else if ((x = href.match(/\/calendar-list\/([a-z0-9-]+?)-(\d{4})(\d{2})(\d{2})(?:-\d{1,2}){0,2}\/?$/))) {
      // SPP: the start time ("9:00 AM") is printed just before the meeting's link.
      title = titleCase(x[1]).replace(/^Marketsplus\b/, 'Markets+')
      const before = html.slice(prevEnd, m.index).replace(/<[^>]+>/g, ' ')
      const t = [...before.matchAll(/\b(\d{1,2}):(\d{2})\s*([AP])M\b/gi)].pop()
      prevEnd = (m.index ?? 0) + m[0].length
      timed = !!t
      start = zoned(+x[2], +x[3], +x[4], t ? (+t[1] % 12) + (t[3].toUpperCase() === 'P' ? 12 : 0) : 12, t ? +t[2] : 0, tz)
    }
    if (!title || !start) continue
    const url = href.startsWith('http') ? href : new URL(href, base).toString()
    if (!out.some((o) => o.url === url)) out.push({ id: url, org, title, start, allDay: !timed, url, source: `${isoById(org)!.short} calendar` })
  }
  return out
}
/**
 * California ISO "Upcoming meetings" list (caiso.com/meetings-events/meetings). Each entry reads, in order:
 * an optional kind ("Holiday", "Deadline"), the title, contact and notes, then the date ("12/22/2026"),
 * an optional time range ("1:00 PM - 2:00 PM") and an optional place ("Online").
 */
export function parseCaisoMeetings(html: string): Meeting[] {
  const from = html.search(/Upcoming meetings/i)
  const to = html.search(/Meetings by topic/i)
  const part = html.slice(from > 0 ? from : 0, to > from ? to : undefined)
  const H = '\u0001'
  const L = '\u0002'
  const lines = part
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<h[2-6][^>]*>/gi, `\n${H}`)
    .replace(/<a\b[^>]*href="([^"]+)"[^>]*>/gi, (_, h: string) => `${L}${h}${L}`)
    .replace(/<\/?(p|div|li|ul|ol|h\d|tr|td|th|br|section|article|header|footer|span|time|button|dl|dt|dd)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;|&rsquo;/g, "'")
    .split('\n')
    .map((l) => l.replace(/[ \t\r]+/g, ' ').trim())
    .filter((l) => l.replace(new RegExp(`[${H}]`, 'g'), '').trim())
  const text = (l: string) => l.replace(new RegExp(`${L}[^${L}]*${L}|${H}`, 'g'), '').replace(/\s+/g, ' ').trim()
  const KIND = /^(holiday|deadline|meeting|event|training|webinar|workshop|conference)s?$/i
  const PLACE = /^(online|close|hybrid\b.*|in[- ]person\b.*|.*\bfolsom\b.*|.*,\s*ca\b.*)$/i
  const DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/
  const TIME = /^(\d{1,2}):(\d{2})\s*([AP])M\b/i
  const out: Meeting[] = []
  let chunk: string[] = []
  for (let i = 0; i < lines.length; i++) {
    const d = text(lines[i]).match(DATE)
    if (!d) {
      chunk.push(lines[i])
      continue
    }
    const t = text(lines[i + 1] ?? '').match(TIME)
    if (t) i++
    let location: string | undefined
    if (PLACE.test(text(lines[i + 1] ?? '')) && !/^close$/i.test(text(lines[i + 1]))) location = text(lines[++i])
    // The entry's own lines: drop what the entry before left behind, the section heading and the kind.
    let body = chunk.filter((l) => text(l) && !/^upcoming meetings$/i.test(text(l)))
    chunk = []
    while (body.length && PLACE.test(text(body[0]))) body = body.slice(1)
    const kind = body.length && KIND.test(text(body[0])) ? text(body[0]).toLowerCase() : ''
    if (kind) body = body.slice(1)
    const head = body.find((l) => l.includes(H) && text(l).length > 3 && !KIND.test(text(l))) ?? body[0]
    let title = head ? text(head) : ''
    // "Canceled:" can be a heading of its own, with the meeting's name on the next line.
    if (/^(canceled|cancelled|postponed|rescheduled)\s*:?$/i.test(title)) {
      const name = body.slice(body.indexOf(head!) + 1).map(text).find((l) => l.length > 3 && !KIND.test(l) && !PLACE.test(l))
      if (!name) continue
      title = `${title.replace(/\s*:$/, '')}: ${name}`
    }
    if (!title || title.length > 160 || /^holiday/.test(kind) || /["<>]/.test(title)) continue
    title = title.replace(/^(canceled|cancelled|postponed|rescheduled)\s*[:-]?\s*/i, (_, w: string) => `${w[0].toUpperCase()}${w.slice(1).toLowerCase()}: `)
    const more = body.map((l) => l.match(new RegExp(`${L}(https?://[^${L}]*caiso\\.com/[^${L}]*|/[^${L}]*)${L}\\s*View more events`, 'i'))?.[1]).find(Boolean)
    const page = more ? new URL(more, 'https://www.caiso.com').toString() : 'https://www.caiso.com/meetings-events/meetings'
    const start = zoned(+d[3], +d[1], +d[2], t ? (+t[1] % 12) + (t[3].toUpperCase() === 'P' ? 12 : 0) : 12, t ? +t[2] : 0, isoById('CAISO')!.tz)
    const id = `caiso-${d[3]}${d[1].padStart(2, '0')}${d[2].padStart(2, '0')}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60)}`
    if (!out.some((o) => o.id === id)) out.push({ id, org: 'CAISO', title, start, allDay: !t, location, url: page, source: 'CAISO calendar' })
  }
  return out
}
/** ISO New England committee calendar pages: rows of title, location and "January 7, 2027 10:00AM". */
export function parseIsoneCalendar(html: string): Meeting[] {
  const out: Meeting[] = []
  for (const tr of html.match(/<tr[\s\S]*?<\/tr>/gi) ?? []) {
    const link = tr.match(/href="(\/event-details\?eventId=\d+)"[^>]*>([\s\S]*?)<\/a>/)
    const when = tr.match(/date-and-time">([\s\S]*?)<\/span>/)
    if (!link || !when) continue
    const w = when[1].replace(/<br\s*\/?>/gi, ' ').replace(/\s+/g, ' ').trim()
    const d = w.match(/([A-Za-z]+) (\d{1,2}), (\d{4})(?:.*?(\d{1,2}):(\d{2})\s*(AM|PM))?/i)
    const mo = d ? MONTHS.findIndex((x) => x.startsWith(d[1].toLowerCase().slice(0, 3))) + 1 : 0
    if (!d || !mo) continue
    const h = d[4] ? (+d[4] % 12) + (d[6].toUpperCase() === 'PM' ? 12 : 0) : 12
    const url = `https://www.iso-ne.com${link[1]}`
    const loc = tr.match(/Location:\s*([^<]*)</)?.[1]?.trim()
    out.push({ id: url, org: 'ISONE', title: link[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(), start: zoned(+d[3], mo, +d[2], h, d[5] ? +d[5] : 0, NY), allDay: !d[4], location: loc && loc !== 'TBD' ? loc : undefined, url, source: 'ISO-NE calendar' })
  }
  return out
}

/** A filing's base docket ("ER27-520-000" → "ER27-520"). */
export const baseDocket = (d: string) => d.trim().toUpperCase().match(/^[A-Z]{2}\d{2}-\d+/)?.[0] ?? d.trim().toUpperCase()
/** eLibrary's docket sheet for a docket. */
export const docketUrl = (d: string) => `https://elibrary.ferc.gov/eLibrary/docketsheet?docket_number=${encodeURIComponent(baseDocket(d))}&sub_docket=All`

export { pjmT }
