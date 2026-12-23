// Currents' grid picture: generation by fuel for every operator, the operators'
// wind and solar forecasts, reserves, where each price point sits on the map,
// and the diagnosis that turns all of it into "what is stressing this grid".
// Every parser returns the same shape for every operator so the app never
// shows a panel one region alone could fill.
import { clean, csv, ercotTime, gmt, ISOS, NY, num, pick, PJM_HUBS, round, table, usStamp, zoned, type Constraint, type CurrentsData, type Fuel, type FuelMix, type IsoId, type IsoSnapshot, type Level, type MixRow, type OutageTotal, type Point, type LoadSeries, type PriceRow, type PriceSeries, type ReservePrice, type Reserves, type ZoneLoad } from './currents.ts'

export const FUELS: { id: Fuel; label: string; color: string }[] = [
  { id: 'nuclear', label: 'Nuclear', color: '#a78bfa' },
  { id: 'coal', label: 'Coal', color: '#78716c' },
  { id: 'gas', label: 'Gas', color: '#f97316' },
  { id: 'hydro', label: 'Hydro', color: '#3b82f6' },
  { id: 'wind', label: 'Wind', color: '#22d3ee' },
  { id: 'solar', label: 'Solar', color: '#facc15' },
  { id: 'storage', label: 'Storage', color: '#ec4899' },
  { id: 'imports', label: 'Imports', color: '#94a3b8' },
  { id: 'other', label: 'Other', color: '#84cc16' },
]
export const fuelInfo = (id: Fuel) => FUELS.find((f) => f.id === id)!

/** Any operator's fuel name to the nine shared fuels. */
export function fuelOf(name: string): Fuel | null {
  const n = name.toLowerCase().trim()
  if (!n || /^(time|load|total|interval|date|hour|marginal|demand|forecast|average)/.test(n)) return null
  if (/nuc/.test(n)) return 'nuclear'
  if (/coal|lignite|^col$/.test(n)) return 'coal'
  if (/wind|^wnd$/.test(n)) return 'wind'
  if (/solar|^sun$|photovolt/.test(n)) return 'solar'
  if (/batter|storage|^bat$|pumped|^ps$/.test(n)) return 'storage'
  if (/hydro|^wat$|water/.test(n)) return 'hydro'
  if (/import|interchange|tie/.test(n)) return 'imports'
  if (/gas|dual fuel|^ng$|combined cycle|landfill gas/.test(n) && !/biogas/.test(n)) return 'gas'
  return 'other'
}
const addTo = (row: MixRow, fuel: Fuel | null, v: number) => {
  if (!fuel || !Number.isFinite(v)) return
  row[fuel] = round((row[fuel] ?? 0) + v, 0)
}
const mixRows = (m: Map<string, MixRow>) => [...m.values()].filter((r) => Object.keys(r).length > 2).sort((a, b) => a.t.localeCompare(b.t))
const rowAt = (m: Map<string, MixRow>, t: string) => {
  let r = m.get(t)
  if (!r) m.set(t, (r = { t }))
  return r
}
/** Fold a run's rows into what earlier runs kept: one row per 15 minutes, last 36 hours. */
export function keepMix(prev: FuelMix | undefined, rows: MixRow[], source: string, now = Date.now()): FuelMix | undefined {
  const by = new Map<string, MixRow>()
  for (const r of [...(prev?.rows ?? []), ...rows]) {
    const ms = new Date(r.t).getTime()
    if (!Number.isFinite(ms) || ms < now - 36 * 3600e3 || ms > now + 600e3) continue
    const slot = new Date(Math.floor(ms / 900e3) * 900e3).toISOString()
    const cur = by.get(slot)
    if (!cur || r.t >= cur.t) by.set(slot, r)
  }
  const out = [...by.values()].sort((a, b) => a.t.localeCompare(b.t))
  return out.length ? { rows: out, source } : prev
}

// ---------- each operator's fuel mix ----------
/** MISO public API /api/FuelMix: { Fuel: { Type: [{ INTERVALEST, CATEGORY, ACT }] } } (Eastern Standard Time). */
export function parseMisoFuelMix(json: string): MixRow[] {
  const types = (JSON.parse(json).Fuel?.Type ?? []) as { INTERVALEST: string; CATEGORY: string; ACT: string }[]
  const m = new Map<string, MixRow>()
  for (const x of types) {
    const p = x.INTERVALEST.match(/(\d{4})-(\d{2})-(\d{2}) (\d{1,2}):(\d{2}):\d{2}\s*(AM|PM)?/i)
    if (!p) continue
    let h = +p[4]
    if (p[6]) h = (h % 12) + (/pm/i.test(p[6]) ? 12 : 0)
    const t = new Date(Date.UTC(+p[1], +p[2] - 1, +p[3], h + 5, +p[5])).toISOString()
    addTo(rowAt(m, t), fuelOf(x.CATEGORY), num(x.ACT))
  }
  return mixRows(m)
}
/** ERCOT dashboards fuel-mix.json: { data: { day: { timestamp: { fuel: { gen } } } } }. */
export function parseErcotFuelMix(json: string): MixRow[] {
  const data = (JSON.parse(json).data ?? {}) as Record<string, Record<string, Record<string, { gen?: number } | null>>>
  const m = new Map<string, MixRow>()
  for (const day of Object.values(data))
    for (const [stamp, fuels] of Object.entries(day)) {
      const t = ercotTime(stamp)
      if (!t) continue
      for (const [name, v] of Object.entries(fuels)) if (v && typeof v === 'object') addTo(rowAt(m, t), fuelOf(name), num(v.gen))
    }
  return mixRows(m)
}
/** SPP GenMix2Hour.csv: "GMT MKT Interval", then a Market and a Self column per fuel. */
export function parseSppFuelMix(text: string): MixRow[] {
  const m = new Map<string, MixRow>()
  for (const r of table(text)) {
    const t = gmt(pick(r, /^GMT ?MKT Interval/i, /^GMTTime/i) ?? '')
    if (!t) continue
    for (const [k, v] of Object.entries(r)) {
      if (/GMT|Interval|Load|Time/i.test(k)) continue
      addTo(rowAt(m, t), fuelOf(k.replace(/\s*(Market|Self)\s*$/i, '')), num(v))
    }
  }
  return mixRows(m)
}
/** CAISO Today's Outlook fuelsource.csv: Time (HH:MM Pacific), then one column per fuel. */
export function parseCaisoFuelMix(text: string, y: number, mo: number, d: number, zoned: (y: number, mo: number, d: number, h: number, mi: number, tz: string) => string): MixRow[] {
  const m = new Map<string, MixRow>()
  for (const r of table(text)) {
    const tm = (pick(r, /^Time/i) ?? '').match(/^(\d{1,2}):(\d{2})/)
    if (!tm) continue
    const t = zoned(y, mo, d, +tm[1], +tm[2], 'America/Los_Angeles')
    for (const [k, v] of Object.entries(r)) if (!/^Time/i.test(k) && v !== '') addTo(rowAt(m, t), fuelOf(k), num(v))
  }
  // batteries charging show as negative generation; keep the sign
  return mixRows(m)
}
/** NYISO RT_FUEL_MIX: Time Stamp, Time Zone, Fuel Category, Gen MW. */
export function parseNyisoFuelMix(text: string): MixRow[] {
  const m = new Map<string, MixRow>()
  for (const r of table(text)) {
    const t = usStamp(pick(r, /^Time Stamp/i) ?? '', NY)
    if (!t) continue
    addTo(rowAt(m, t), fuelOf(pick(r, /^Fuel Category/i) ?? ''), num(pick(r, /^Gen MW/i)))
  }
  return mixRows(m)
}
/** ISO-NE genfuelmix CSV: "D", date, time, Gen Mw, Fuel Category, Marginal Flag. */
export function parseIsoneFuelMix(text: string): MixRow[] {
  const rows = csv(text)
  const head = rows.find((r) => r[0] === 'H' && r.some((c) => /Fuel Category/i.test(c)))
  if (!head) throw new Error('no header')
  const ix = (re: RegExp) => head.findIndex((c) => re.test(c))
  const [iD, iT, iMw, iF] = [ix(/^Date/i), ix(/^Time/i), ix(/Gen M/i), ix(/Fuel Category$/i)]
  const m = new Map<string, MixRow>()
  const seen = new Set<string>()
  for (const r of rows) {
    if (r[0] !== 'D') continue
    const t = usStamp(`${r[iD]} ${r[iT]}`, NY)
    // the file can repeat a reading; count each fuel category once per timestamp
    const k = `${r[iD]} ${r[iT]}|${r[iF]}`
    if (!t || seen.has(k)) continue
    seen.add(k)
    // two readings can fall in the same minute: keep them apart by their full stamp
    const raw = `${r[iD]} ${r[iT]}`
    let row = m.get(raw)
    if (!row) m.set(raw, (row = { t }))
    addTo(row, fuelOf(r[iF] ?? ''), num(r[iMw]))
  }
  return mixRows(m)
}
/** PJM Data Miner gen_by_fuel items. */
export function parsePjmFuelMix(items: Record<string, string | number | null>[]): MixRow[] {
  const m = new Map<string, MixRow>()
  for (const x of items) {
    const raw = String(x.datetime_beginning_utc ?? '')
    if (!raw) continue
    const t = new Date(raw.endsWith('Z') ? raw : `${raw}Z`).toISOString()
    addTo(rowAt(m, t), fuelOf(String(x.fuel_type ?? '')), num(x.mw as number))
  }
  return mixRows(m)
}

// ---------- Grid Status (api.gridstatus.io): PJM with a free key ----------
/** Rows of a Grid Status dataset query, whether it answers with objects or with a header row and arrays. */
export function gsRows(json: string): Record<string, string | number | null>[] {
  const d = (JSON.parse(json) as { data?: unknown[] }).data ?? []
  if (Array.isArray(d[0])) {
    const cols = d[0] as string[]
    return (d.slice(1) as (string | number | null)[][]).map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i]])))
  }
  return d as Record<string, string | number | null>[]
}
const gsT = (v: unknown) => (typeof v === 'string' && v ? new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : `${v.replace(' ', 'T')}Z`).toISOString() : '')
/** pjm_lmp_* rows: every hub and zone with its price, newest interval last. */
export function parseGsLmp(json: string): { t: string; location: string; zone: boolean; lmp: number; congestion: number }[] {
  return gsRows(json)
    .map((r) => ({ t: gsT(r.interval_start_utc), location: String(r.location ?? ''), zone: /zone/i.test(String(r.location_type ?? '')), lmp: num(r.lmp as number), congestion: num(r.congestion as number) }))
    .filter((r) => r.t && r.location && Number.isFinite(r.lmp))
    .sort((a, b) => a.t.localeCompare(b.t))
}
/** pjm_load rows. */
export function parseGsLoad(json: string): Point[] {
  return gsRows(json)
    .map((r) => ({ t: gsT(r.interval_start_utc), v: num((r.load ?? r.load_mw) as number) }))
    .filter((p) => p.t && p.v > 0)
    .sort((a, b) => a.t.localeCompare(b.t))
}
/** pjm_fuel_mix rows: one column per fuel. */
export function parseGsFuelMix(json: string): MixRow[] {
  const m = new Map<string, MixRow>()
  for (const r of gsRows(json)) {
    const t = gsT(r.interval_start_utc)
    if (!t) continue
    for (const [k, v] of Object.entries(r)) if (!/_utc$|^interval|^publish/.test(k) && typeof v === 'number') addTo(rowAt(m, t), fuelOf(k.replace(/_/g, ' ')), v)
  }
  return mixRows(m)
}

// ---------- Grid Status catalog: binding constraints for the operators with no open feed of their own ----------
export interface GsDataset { id: string; name?: string; cols: string[]; freq?: string }
/** The catalog's active datasets, trimmed to what choosing one needs. */
export function parseGsCatalog(json: string): GsDataset[] {
  const d = (JSON.parse(json) as { data?: { id?: string; name?: string; status?: string; data_frequency?: string; all_columns?: { name: string }[] }[] }).data ?? []
  return d.filter((x) => x.id && (x.status ?? 'active') === 'active').map((x) => ({ id: x.id!, name: x.name, cols: (x.all_columns ?? []).map((c) => c.name), freq: x.data_frequency }))
}
const GS_PREFIX: Record<IsoId, string> = { PJM: 'pjm_', ERCOT: 'ercot_', MISO: 'miso_', SPP: 'spp_', CAISO: 'caiso_', NYISO: 'nyiso_', ISONE: 'isone_' }
/** The dataset of binding constraints to read for an operator: real-time before day-ahead, never a corrections or archive table. */
export function pickGsConstraints(catalog: GsDataset[], iso: IsoId): { id: string; market: 'RT' | 'DA' } | undefined {
  const mine = catalog.filter((d) => d.id.startsWith(GS_PREFIX[iso]) && /constraint|shadow_price|marginal_value/.test(d.id) && !/correction|supplemental|forecast|yearly|monthly|weekly|daily|historical|transfer|limit(s)?$/.test(d.id) && d.cols.some((c) => /shadow|marginal_value/.test(c)))
  const rt = mine.filter((d) => /real_time|sced|5_min|15_min|intraday|_rt(_|$)/.test(d.id)).sort((a, b) => Number(/prelim/.test(a.id)) - Number(/prelim/.test(b.id)) || a.id.length - b.id.length)[0]
  if (rt) return { id: rt.id, market: 'RT' }
  const da = mine.filter((d) => /day_ahead|dam/.test(d.id)).sort((a, b) => a.id.length - b.id.length)[0]
  return da ? { id: da.id, market: 'DA' } : undefined
}
// ---------- ISO-NE ISO Express: zone load, zone forecast, reserve prices and binding constraints, all open CSV ----------
/** Data rows ("D", ...) of an ISO Express CSV, cells unquoted and trimmed. */
function isoneRows(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .filter((l) => /^"?D"?,/.test(l))
    .map((l) => (l.match(/("[^"]*"|[^,]+)(?=\s*,|\s*$)/g) ?? []).slice(1).map((c) => c.trim().replace(/^"|"$/g, '').trim()))
}
/** "12/20/2026 18:55:00" or "2026-12-20 19:05:00", Eastern, to ISO. */
function isoneStamp(s: string): string {
  const a = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})/)
  if (a) return zoned(+a[3], +a[1], +a[2], +a[4], +a[5], NY)
  const b = s.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})/)
  return b ? zoned(+b[1], +b[2], +b[3], +b[4], +b[5], NY) : ''
}
const hourOf = (t: string) => `${t.slice(0, 13)}:00:00.000Z`
const toSeries = (by: Map<string, Map<string, number>>) => new Map([...by].map(([name, m]) => [name, [...m].map(([t, v]) => ({ t, v })).sort((a, b) => a.t.localeCompare(b.t))]))
/** Five-minute estimated zonal load: zone → hourly MW (the last reading of each hour). */
export function parseIsoneZonalLoad(text: string): Map<string, Point[]> {
  const by = new Map<string, Map<string, number>>()
  for (const r of isoneRows(text).sort((a, b) => isoneStamp(a[0]).localeCompare(isoneStamp(b[0])))) {
    const t = isoneStamp(r[0])
    const v = Number(r[3])
    if (!t || !r[2] || !Number.isFinite(v) || v <= 0) continue
    const name = zoneName(r[2], 'ISONE')
    if (!by.has(name)) by.set(name, new Map())
    by.get(name)!.set(hourOf(t), round(v, 0))
  }
  return toSeries(by)
}
/** Three-day reliability region forecast: zone → hourly MW, the newest published run for each hour. */
export function parseIsoneZonalForecast(text: string): Map<string, Point[]> {
  const best = new Map<string, { pub: string; v: number }>()
  for (const r of isoneRows(text)) {
    const d = r[0]?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
    const he = Number(r[1])
    const v = Number(r[3])
    if (!d || !Number.isFinite(he) || !r[2] || !Number.isFinite(v)) continue
    const t = zoned(+d[3], +d[1], +d[2], he - 1, 0, NY)
    const pub = isoneStamp(r[5] ?? '')
    const k = `${zoneName(r[2], 'ISONE')}|${t}`
    if (!best.has(k) || best.get(k)!.pub < pub) best.set(k, { pub, v })
  }
  const by = new Map<string, Map<string, number>>()
  for (const [k, x] of best) {
    const [name, t] = k.split('|')
    if (!by.has(name)) by.set(name, new Map())
    by.get(name)!.set(t, round(x.v, 0))
  }
  return toSeries(by)
}
/** Five-minute reserve zone prices, newest interval: per product, the highest price across the reserve zones. */
export function parseIsoneReservePrices(text: string): { at: string; rows: ReservePrice[] } | undefined {
  const rows = isoneRows(text).map((r) => ({ zone: r[1], t: isoneStamp(r[2] ?? ''), p: [Number(r[6]), Number(r[7]), Number(r[8])] })).filter((r) => r.t)
  const at = rows.map((r) => r.t).sort().at(-1)
  if (!at) return undefined
  const now = rows.filter((r) => r.t === at)
  const out: ReservePrice[] = []
  ;['10-minute spinning', '10-minute', '30-minute'].forEach((product, i) => {
    const have = now.filter((r) => Number.isFinite(r.p[i]))
    if (!have.length) return
    const top = have.reduce((a, b) => (b.p[i] > a.p[i] ? b : a))
    out.push({ product, price: round(top.p[i], 2), zone: have.some((r) => Math.abs(r.p[i] - top.p[i]) > 0.005) ? top.zone : undefined })
  })
  return out.length ? { at, rows: out } : undefined
}
// ---------- Reserve prices from SPP's and CAISO's own postings ----------
function topReservePrices(rows: { t: string; zone: string; product: string; price: number }[]): { at: string; rows: ReservePrice[] } | undefined {
  const at = rows.map((r) => r.t).sort().at(-1)
  if (!at) return undefined
  const by = new Map<string, { zone: string; price: number }[]>()
  for (const r of rows.filter((x) => x.t === at)) by.set(r.product, [...(by.get(r.product) ?? []), r])
  const out: ReservePrice[] = []
  for (const [product, list] of by) {
    const top = list.reduce((a, b) => (b.price > a.price ? b : a))
    out.push({ product, price: round(top.price, 2), zone: list.some((r) => Math.abs(r.price - top.price) > 0.005) ? top.zone : undefined })
  }
  return out.length ? { at, rows: out } : undefined
}
/** SPP real-time market clearing prices for reserves, newest five-minute interval (RTBM-MCP). */
export function parseSppReservePrices(text: string): { at: string; rows: ReservePrice[] } | undefined {
  const cols: [RegExp, string][] = [[/^\s*Spin\s*$/i, 'Spinning'], [/^\s*Supp\s*$/i, 'Supplemental'], [/^\s*RegUPService\s*$/i, 'Regulation up'], [/^\s*RegDNService\s*$/i, 'Regulation down'], [/^\s*RampUP\s*$/i, 'Ramp up'], [/^\s*RampDN\s*$/i, 'Ramp down'], [/^\s*UncUP\s*$/i, 'Uncertainty']]
  const rows: { t: string; zone: string; product: string; price: number }[] = []
  for (const r of table(text)) {
    const raw = (pick(r, /GMTIntervalEnd/i) ?? '').trim()
    if (!raw) continue
    const t = gmt(raw)
    const zone = (pick(r, /Reserve ?Zone/i) ?? '').trim()
    for (const [re, product] of cols) {
      const price = num(pick(r, re))
      if (Number.isFinite(price)) rows.push({ t, zone: zone ? `zone ${zone}` : '', product, price })
    }
  }
  return topReservePrices(rows)
}
/** CAISO OASIS real-time ancillary service prices (PRC_INTVL_AS), newest fifteen-minute interval. */
export function parseCaisoReservePrices(text: string): { at: string; rows: ReservePrice[] } | undefined {
  const names: Record<string, string> = { SR: 'Spinning', NR: 'Non-spinning', RU: 'Regulation up', RD: 'Regulation down' }
  const rows: { t: string; zone: string; product: string; price: number }[] = []
  for (const r of table(text)) {
    const start = pick(r, /^INTERVALSTARTTIME_GMT$/i, /START.*GMT/i) ?? ''
    const product = names[(pick(r, /^ANC_TYPE$/i) ?? '').trim().toUpperCase()]
    const price = num(pick(r, /^MW$/i, /PRC$/i, /PRICE/i))
    if (!start || !product || !Number.isFinite(price)) continue
    rows.push({ t: new Date(/[zZ]$|[+-]\d{2}:?\d{2}$/.test(start) ? start : `${start}Z`).toISOString(), zone: (pick(r, /^ANC_REGION$/i) ?? '').trim().replace(/^AS_/, '').replace(/_EXP$/, ''), product, price })
  }
  return topReservePrices(rows)
}

// ---------- Reserve prices from MISO's and ERCOT's own postings ----------
const MISO_MCP: [RegExp, string][] = [[/^Gen ?Reg ?MCP$/i, 'Regulation'], [/^Gen ?Spin ?MCP$/i, 'Spinning'], [/^Gen ?Supp ?MCP$/i, 'Supplemental'], [/^STR ?MCP$/i, 'Short-term reserve'], [/^Rcp ?Up ?MCP$/i, 'Ramp up'], [/^Rcp ?Down ?MCP$/i, 'Ramp down']]
/** MISO's real-time display feed "AncillaryServicesMCP": one row per reserve zone, a column per product. The first table is used. */
export function parseMisoMcpRealTime(text: string, at: string): { at: string; rows: ReservePrice[] } | undefined {
  const lines = text.split(/\r?\n/)
  const h = lines.findIndex((l) => /GenRegMCP/i.test(l))
  if (h < 0) throw new Error('no price table')
  const end = lines.findIndex((l, i) => i > h && !l.trim())
  const rows: { t: string; zone: string; product: string; price: number }[] = []
  for (const r of table(lines.slice(h, end < 0 ? undefined : end).join('\n'))) {
    const zone = (pick(r, /^\s*number\s*$/i, /zone/i) ?? '').trim()
    for (const [k, v] of Object.entries(r)) {
      const product = MISO_MCP.find(([re]) => re.test(k.trim()))?.[1]
      const price = num(v)
      if (product && Number.isFinite(price)) rows.push({ t: at, zone: zone ? `zone ${zone}` : '', product, price })
    }
  }
  return topReservePrices(rows)
}
/** MISO's day-ahead ancillary services prices (market report "asm_exante_damcp"): by zone and product, a column per hour ending (EST). */
export function parseMisoMcpDayAhead(text: string, nowMs: number): { at: string; rows: ReservePrice[]; dayAhead: boolean } | undefined {
  const start = text.search(/Pnode\s*,\s*Zone\s*,\s*MCP Type/i)
  if (start < 0) throw new Error('no zone table')
  const e = new Date(nowMs - 5 * 3600e3)
  const he = e.getUTCHours() + 1
  const at = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate(), e.getUTCHours() + 5)).toISOString()
  const rows: { t: string; zone: string; product: string; price: number }[] = []
  for (const r of table(text.slice(start))) {
    const product = MISO_MCP.find(([re]) => re.test((pick(r, /MCP Type/i) ?? '').trim()))?.[1]
    const price = num(pick(r, new RegExp(`^\\s*HE\\s*0?${he}\\s*$`, 'i')))
    const zone = (pick(r, /^\s*Zone\s*$/i) ?? '').replace(/\D+/g, '')
    if (product && Number.isFinite(price)) rows.push({ t: at, zone: zone ? `zone ${zone}` : '', product, price })
  }
  const got = topReservePrices(rows)
  return got ? { ...got, dayAhead: true } : undefined
}
const ERCOT_AS: Record<string, string> = { REGUP: 'Regulation up', REGDN: 'Regulation down', RRS: 'Responsive reserve', ECRS: 'Contingency reserve', NSPIN: 'Non-spinning' }
/** ERCOT's real-time indicative clearing prices for capacity (one file per dispatch run, eleven intervals ahead): the nearest interval of the newest run. */
export function parseErcotMcpRealTime(text: string): { at: string; rows: ReservePrice[] } | undefined {
  const rows = table(text)
    .map((r) => ({ run: usStamp(pick(r, /^RTDTimestamp/i) ?? '', 'America/Chicago') ?? '', end: usStamp(pick(r, /^IntervalEnding$/i) ?? '', 'America/Chicago') ?? '', r }))
    .filter((x) => x.end)
    .sort((a, b) => b.run.localeCompare(a.run) || a.end.localeCompare(b.end))
  const first = rows[0]
  if (!first) return undefined
  const out: ReservePrice[] = []
  for (const [k, product] of Object.entries(ERCOT_AS)) {
    const price = num(pick(first.r, new RegExp(`^${k}$`, 'i')))
    if (Number.isFinite(price)) out.push({ product, price: round(price, 2) })
  }
  return out.length ? { at: new Date(new Date(first.end).getTime() - 300e3).toISOString(), rows: out } : undefined
}
/** ERCOT's day-ahead clearing prices for capacity: one row per hour ending and service; this hour's. */
export function parseErcotMcpDayAhead(text: string, nowMs: number): { at: string; rows: ReservePrice[]; dayAhead: boolean } | undefined {
  const out: ReservePrice[] = []
  let at = ''
  for (const r of table(text)) {
    const d = (pick(r, /^DeliveryDate$/i, /Delivery ?Date/i) ?? '').trim()
    const he = Number((pick(r, /^HourEnding$/i, /Hour ?Ending/i) ?? '').trim().split(':')[0])
    const start = Number.isFinite(he) ? usStamp(`${d} ${he - 1}:00`, 'America/Chicago') : null
    if (!start || nowMs < new Date(start).getTime() || nowMs >= new Date(start).getTime() + 3600e3) continue
    const product = ERCOT_AS[(pick(r, /^AncillaryType$/i, /Ancillary/i) ?? '').trim().toUpperCase()]
    const price = num(pick(r, /^MCPC$/i))
    if (product && Number.isFinite(price)) {
      out.push({ product, price: round(price, 2) })
      at = start
    }
  }
  return out.length ? { at, rows: out, dayAhead: true } : undefined
}

// ---------- Generation on outage, from each operator's own daily postings ----------
export type OutageRead = { totals: OutageTotal[]; series: { label: string; points: Point[] }[] }
const nowPoint = (pts: Point[], nowMs: number) => pts.filter((p) => new Date(p.t).getTime() <= nowMs).at(-1) ?? pts[0]
/** MISO's regional look-ahead (market report "sr_la_rg"): hourly generation on outage by region for the week, in GW, hours ending in EST. */
export function parseMisoOutages(text: string, nowMs: number): OutageRead {
  const rows = csv(text)
  const h = rows.findIndex((r) => /^hourend/i.test((r[0] ?? '').trim()))
  if (h < 0) throw new Error('no header row')
  const cols = rows[h].map((c, i) => ({ i, d: c.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/), out: /outage/i.test(c) })).filter((c) => c.d && c.out)
  if (!cols.length) throw new Error('no outage columns')
  const by = new Map<string, Map<string, number>>()
  for (const r of rows.slice(h + 1)) {
    const he = Number((r[0] ?? '').match(/hour\s+(\d{1,2})/i)?.[1])
    const region = (r[1] ?? '').trim()
    if (!Number.isFinite(he) || !region) continue
    for (const c of cols) {
      const v = num(r[c.i])
      if (!Number.isFinite(v)) continue
      const t = new Date(Date.UTC(+c.d![3], +c.d![1] - 1, +c.d![2], he - 1 + 5)).toISOString()
      if (!by.has(region)) by.set(region, new Map())
      by.get(region)!.set(t, round(v * 1000, 0))
    }
  }
  const series = toSeries(by)
  const whole = [...series.keys()].find((k) => /^miso$/i.test(k))
  let all = whole ? series.get(whole)! : []
  if (!whole) {
    const sum = new Map<string, number>()
    for (const pts of series.values()) for (const p of pts) sum.set(p.t, (sum.get(p.t) ?? 0) + p.v)
    all = [...sum].map(([t, v]) => ({ t, v })).sort((a, b) => a.t.localeCompare(b.t))
  }
  if (!all.length) throw new Error('empty')
  const totals: OutageTotal[] = [{ label: 'All of MISO', total: nowPoint(all, nowMs).v, at: nowPoint(all, nowMs).t }]
  for (const [name, pts] of series) if (name !== whole && pts.length) totals.push({ label: `${name} region`, total: nowPoint(pts, nowMs).v, at: nowPoint(pts, nowMs).t })
  return { totals, series: [{ label: 'Generation on outage (MW, this week)', points: all }] }
}
/** SPP's "Capacity of Generation on Outage": hourly MW for the next seven days, posted each morning. Hours ending, GMT. */
export function parseSppOutages(text: string, nowMs: number): OutageRead {
  // The file carries several rows an hour (parts and their total), told apart by any other text column.
  const hours = new Map<string, { kind: string; v: number }[]>()
  for (const r of table(text)) {
    const raw = (pick(r, /^\s*Market ?Hour/i) ?? '').trim()
    const end = !raw ? NaN : /[zZ]$|[+-]\d{2}:?\d{2}$/.test(raw) ? new Date(raw).getTime() : new Date(gmt(raw)).getTime()
    const v = round(num(pick(r, /Outaged? ?MW/i)), 0)
    if (!Number.isFinite(end) || !Number.isFinite(v)) continue
    const kind = Object.entries(r).find(([k, val]) => !/Market ?Hour|MW/i.test(k) && /[a-z]/i.test(val ?? ''))?.[1]?.trim() ?? ''
    const t = new Date(end - 3600e3).toISOString()
    hours.set(t, [...(hours.get(t) ?? []), { kind, v }])
  }
  const total = (rows: { kind: string; v: number }[]) => rows.find((x) => /total|all/i.test(x.kind))?.v ?? Math.max(...rows.map((x) => x.v))
  const pts = [...hours].map(([t, rows]) => ({ t, v: total(rows) })).sort((a, b) => a.t.localeCompare(b.t))
  if (!pts.length) throw new Error('empty')
  const at = nowPoint(pts, nowMs)
  const totals: OutageTotal[] = [{ label: 'Generation on outage now', total: at.v, at: at.t }]
  // SPP reports its main balancing area and its western one (SWPW) apart
  const areas: Record<string, string> = { SPP: 'Main balancing area', SWPW: 'Western balancing area' }
  for (const x of hours.get(at.t) ?? []) if (x.kind && !/total|all/i.test(x.kind) && x.v !== at.v) totals.push({ label: areas[x.kind.toUpperCase()] ?? x.kind, total: x.v, at: at.t })
  return { totals, series: [{ label: 'Generation on outage (MW, next 7 days)', points: pts }] }
}
/** First line and the distinct values of the short text columns of a CSV, for the build log when a new file is first read. */
export function csvShape(text: string): string {
  const rows = table(text)
  const cols = Object.keys(rows[0] ?? {})
  const kinds = cols
    .map((c) => [c, [...new Set(rows.map((r) => (r[c] ?? '').trim()))]] as const)
    .filter(([, vals]) => vals.length <= 12 && vals.some((v) => /[a-z]/i.test(v)) && !vals.some((v) => /\d{2}:\d{2}/.test(v)))
    .map(([c, vals]) => `${c.trim()}=${vals.join('|')}`)
  return `${rows.length} rows; columns ${cols.map((c) => c.trim()).join(',')}; ${kinds.join('; ')}`.slice(0, 1400)
}
/** CAISO OASIS "Aggregated Generation Outages": hourly MW out by trading hub and fuel category. */
export function parseCaisoOutages(text: string, nowMs: number): OutageRead {
  // newest report for each hour, hub and category
  const best = new Map<string, { rep: string; t: string; hub: string; cat: string; v: number }>()
  for (const r of table(text)) {
    const start = pick(r, /^INTERVALSTARTTIME_GMT$/i, /^INTERVAL_START_GMT$/i, /START.*GMT/i) ?? ''
    const t = start ? new Date(/[zZ]$|[+-]\d{2}:?\d{2}$/.test(start) ? start : `${start}Z`).toISOString() : ''
    const hub = (pick(r, /^TRADING_HUB/i, /HUB/i) ?? '').trim()
    const cat = (pick(r, /^FUEL_CATEGORY/i, /FUEL/i) ?? '').trim() || 'Aggregated'
    const v = num(pick(r, /^MW$/i, /OUTAGE.*MW/i, /MW/i))
    const rep = pick(r, /^REPORT_DATE/i) ?? ''
    if (!t || !Number.isFinite(v)) continue
    const k = `${t}|${hub}|${cat}`
    if (!best.has(k) || best.get(k)!.rep <= rep) best.set(k, { rep, t, hub, cat, v })
  }
  if (!best.size) throw new Error('empty')
  // per hour and hub: the published aggregate, else the sum of its categories
  const cell = new Map<string, { agg?: number; parts: Map<string, number> }>()
  for (const x of best.values()) {
    const k = `${x.t}|${x.hub}`
    if (!cell.has(k)) cell.set(k, { parts: new Map() })
    if (/^aggregat/i.test(x.cat)) cell.get(k)!.agg = x.v
    else cell.get(k)!.parts.set(x.cat, x.v)
  }
  // per hour: each hub's MW. A hub that equals the sum of the others is the system total, not one more hub.
  const hubs = new Map<string, Map<string, { v: number; parts: Map<string, number> }>>()
  for (const [k, c] of cell) {
    const [t, hub] = k.split('|')
    if (!hubs.has(t)) hubs.set(t, new Map())
    hubs.get(t)!.set(hub, { v: c.agg ?? [...c.parts.values()].reduce((a, b) => a + b, 0), parts: c.parts })
  }
  const total = new Map<string, number>()
  const cats = new Map<string, Map<string, number>>()
  for (const [t, m] of hubs) {
    const list = [...m.entries()]
    const sum = list.reduce((a, [, x]) => a + x.v, 0)
    const whole = list.find(([hub, x]) => /^(caiso|all|total|system)/i.test(hub) || (list.length > 2 && Math.abs(x.v - (sum - x.v)) <= 0.02 * x.v))
    const counted = whole ? list.filter((e) => e !== whole) : list
    total.set(t, whole ? whole[1].v : sum)
    for (const [, x] of whole && whole[1].parts.size ? [whole] : counted)
      for (const [cat, v] of x.parts) {
        if (!cats.has(cat)) cats.set(cat, new Map())
        cats.get(cat)!.set(t, (cats.get(cat)!.get(t) ?? 0) + v)
      }
  }
  // the report runs a month out; the week ahead is what is firm enough to chart
  const pts = [...total].map(([t, v]) => ({ t, v: round(v, 0) })).sort((a, b) => a.t.localeCompare(b.t)).filter((p) => new Date(p.t).getTime() < nowMs + 8 * 864e5)
  const at = nowPoint(pts, nowMs)
  const totals: OutageTotal[] = [{ label: 'Out or derated, all generation', total: at.v, at: at.t }]
  for (const [cat, m] of cats) {
    const v = m.get(at.t)
    if (v !== undefined && !/not avail/i.test(cat)) totals.push({ label: cat[0].toUpperCase() + cat.slice(1).toLowerCase(), total: round(v, 0), at: at.t })
  }
  return { totals, series: [{ label: 'Capacity out or derated (MW)', points: pts }] }
}

// ---------- NYISO's own public files: load by zone (pal), zone forecast (isolf), reserve prices (rtasp) ----------
/** Real-time actual load, one row per zone and reading: zone → hourly MW. */
export function parseNyisoZonalLoad(text: string): Map<string, Point[]> {
  const by = new Map<string, Map<string, number>>()
  const rows = table(text).map((r) => ({ t: usStamp(pick(r, /^Time Stamp/i) ?? '', NY) ?? '', name: (pick(r, /^Name$/i) ?? '').trim(), v: num(pick(r, /^Load$/i)) }))
  for (const r of rows.filter((x) => x.t && x.name && Number.isFinite(x.v) && x.v > 0).sort((a, b) => a.t.localeCompare(b.t))) {
    const name = zoneName(r.name, 'NYISO')
    if (!by.has(name)) by.set(name, new Map())
    by.get(name)!.set(hourOf(r.t), round(r.v, 0))
  }
  return toSeries(by)
}
/** The ISO load forecast, one column per zone: zone → hourly MW. */
export function parseNyisoZonalForecast(text: string): Map<string, Point[]> {
  const by = new Map<string, Map<string, number>>()
  for (const r of table(text)) {
    const t = usStamp(pick(r, /^Time Stamp/i) ?? '', NY)
    if (!t) continue
    for (const [k, raw] of Object.entries(r)) {
      const v = num(raw)
      if (/^Time|^NYISO$/i.test(k.trim()) || !Number.isFinite(v) || v <= 0) continue
      const name = zoneName(k, 'NYISO')
      if (!by.has(name)) by.set(name, new Map())
      by.get(name)!.set(hourOf(t), round(v, 0))
    }
  }
  return toSeries(by)
}
/** Real-time ancillary service prices, newest interval: per product, the highest price across the zones. */
export function parseNyisoReservePrices(text: string): { at: string; rows: ReservePrice[] } | undefined {
  const cols: [RegExp, string][] = [[/10 Min Spin/i, '10-minute spinning'], [/10 Min Non/i, '10-minute non-spinning'], [/30 Min/i, '30-minute'], [/Regulation Capacity/i, 'Regulation']]
  const rows = table(text).map((r) => ({ t: usStamp(pick(r, /^Time Stamp/i) ?? '', NY) ?? '', zone: (pick(r, /^Name$/i) ?? '').trim(), p: cols.map(([re]) => num(pick(r, re))) })).filter((r) => r.t)
  const at = rows.map((r) => r.t).sort().at(-1)
  if (!at) return undefined
  const now = rows.filter((r) => r.t === at)
  const out: ReservePrice[] = []
  cols.forEach(([, product], i) => {
    const have = now.filter((r) => Number.isFinite(r.p[i]))
    if (!have.length) return
    const top = have.reduce((a, b) => (b.p[i] > a.p[i] ? b : a))
    out.push({ product, price: round(top.p[i], 2), zone: have.some((r) => Math.abs(r.p[i] - top.p[i]) > 0.005) ? zoneName(top.zone, 'NYISO') : undefined })
  })
  return out.length ? { at, rows: out } : undefined
}
/** Preliminary five-minute binding constraints: those binding in the last quarter hour. */
export function parseIsoneConstraints(text: string, nowMs: number): Constraint[] {
  const by = new Map<string, Constraint>()
  for (const r of isoneRows(text)) {
    const at = isoneStamp(`${r[0]} ${r[2]}`)
    const shadow = Number(r[4])
    if (!at || !r[3] || !Number.isFinite(shadow) || nowMs - new Date(at).getTime() > 16 * 60e3) continue
    if (!by.has(r[3]) || (by.get(r[3])!.at ?? '') < at) by.set(r[3], { name: r[3], shadow: round(shadow, 2), market: 'RT', at })
  }
  return [...by.values()].sort((a, b) => Math.abs(b.shadow) - Math.abs(a.shadow))
}

// ---------- PJM Data Viewer (dataviewer.pjm.com): PJM's public, sign-in-free displays ----------
// Each display loads a small JSON file from /dataviewer/rest/public/data/...; the constraints table is drawn by the page itself.
export const PJM_VIEWER = 'https://dataviewer.pjm.com/dataviewer'
/** The areas the public load display offers, after PJM RTO. */
export const PJM_VIEWER_AREAS = ['Mid-Atlantic Region', 'Southern Region', 'Western Region', 'AE', 'AEP', 'APS', 'ATSI', 'BC', 'COMED', 'DAYTON', 'DEOK', 'DOM', 'DPL', 'DUQ', 'EKPC', 'JC', 'ME', 'PE', 'PEP', 'PL', 'PN', 'PS', 'RECO', 'UG']
type DvSeries = { name: string; data: Point[] }
function dvSeries(json: string): DvSeries[] {
  const d = JSON.parse(json) as { series?: { name?: unknown; data?: unknown[] }[] }
  return (d.series ?? []).map((s) => ({
    name: String(s.name ?? ''),
    data: (s.data ?? [])
      .filter((p): p is { x: number; y: number } => !!p && typeof p === 'object' && Number.isFinite((p as { x: number }).x) && Number.isFinite((p as { y: number }).y))
      .map((p) => ({ t: new Date(p.x).toISOString(), v: p.y }))
      .sort((a, b) => a.t.localeCompare(b.t)),
  }))
}
const pjmPlace = (n: string) => PJM_HUBS[n] ?? `${n} zone`
/** The price display: real-time five-minute and day-ahead hourly prices for the places PJM shows a guest. */
export function parsePjmViewerLmp(json: string): { prices: PriceRow[]; rt: PriceSeries[]; da: PriceSeries[] } {
  const all = dvSeries(json).filter((s) => s.data.length)
  const da = all.filter((s) => /\(DA\)$/.test(s.name)).map((s) => ({ label: pjmPlace(s.name.replace(/\s*\(DA\)$/, '')), market: 'DA' as const, points: s.data.map((p) => ({ t: p.t, v: round(p.v, 2) })) }))
  const rt = all.filter((s) => !/\(DA\)$/.test(s.name))
  const prices = rt.map((s) => {
    const last = s.data.at(-1)!
    const d = da.find((x) => x.label === pjmPlace(s.name))?.points.filter((p) => p.t <= last.t).at(-1)
    return { node: s.name, label: pjmPlace(s.name), rt: round(last.v, 2), da: d?.v, at: last.t }
  })
  return { prices, rt: rt.map((s) => ({ label: pjmPlace(s.name), market: 'RT' as const, points: s.data.map((p) => ({ t: p.t, v: round(p.v, 2) })) })), da }
}
/** The dashboard's "LMP Snapshot" tiles: a place and its newest real-time price. */
export function parsePjmViewerSnapshots(html: string, at: string): PriceRow[] {
  const out: PriceRow[] = []
  for (const m of html.matchAll(/LMP Snapshot[\s\S]{0,700}?title="([^"]+)"[\s\S]{0,300}?\$\s*(-?[\d,]+(?:\.\d+)?)/g)) {
    const v = Number(m[2].replace(/,/g, ''))
    if (Number.isFinite(v) && !out.some((r) => r.node === m[1])) out.push({ node: m[1], label: pjmPlace(m[1]), rt: v, at })
  }
  return out
}
/** The load display for one area: metered load, the newest forecast, the first forecast and what the day-ahead market cleared. */
export function parsePjmViewerLoad(json: string): LoadSeries {
  const s = dvSeries(json)
  const of = (re: RegExp) => s.find((x) => re.test(x.name))?.data.map((p) => ({ t: p.t, v: round(p.v, 0) })) ?? []
  return { actual: of(/^instantaneous/i), latest: of(/^forecast/i), dayAhead: of(/^original/i), cleared: of(/^day-ahead/i), unit: 'MW' }
}
type DvColumns = { series?: { name?: string; data?: number[] }[]; xAxis?: string[]; xaxis?: string[] }
/** Operational reserves: what is held now against the reliability requirement, RTO-wide synchronized reserve first. */
export function parsePjmViewerReserves(json: string, at: string): Reserves | undefined {
  const d = JSON.parse(json) as DvColumns
  const names = d.xAxis ?? d.xaxis ?? []
  const actual = d.series?.find((s) => /actual/i.test(s.name ?? ''))?.data ?? []
  const need = d.series?.find((s) => /reliability/i.test(s.name ?? ''))?.data ?? []
  const i = names.findIndex((n) => /^RTO synchronized/i.test(n))
  if (i < 0 || !Number.isFinite(actual[i])) return undefined
  return { mw: Math.round(actual[i]), floor: Number.isFinite(need[i]) && need[i] > 0 ? Math.round(need[i]) : undefined, label: 'Synchronized reserve across PJM', at }
}
const PJM_MCP: Record<string, string> = { SR: 'Synchronized reserve', NSR: 'Non-synchronized reserve', SECR: 'Secondary (30-minute) reserve', RUC: 'Regulation up', RDC: 'Regulation down' }
/** Market clearing prices for reserves and regulation, newest interval: the higher of the RTO and Mid-Atlantic prices per product. */
export function parsePjmViewerMcp(json: string): { at: string; rows: ReservePrice[] } | undefined {
  const s = dvSeries(json).filter((x) => x.data.length)
  const at = s.map((x) => x.data.at(-1)!.t).sort().at(-1)
  if (!at) return undefined
  const rows: ReservePrice[] = []
  for (const [code, product] of Object.entries(PJM_MCP)) {
    const now = s
      .filter((x) => x.name.replace(/^(RTO|MAD)/, '') === code && new Date(at).getTime() - new Date(x.data.at(-1)!.t).getTime() <= 15 * 60e3)
      .map((x) => ({ area: /^MAD/.test(x.name) ? 'Mid-Atlantic/Dominion' : 'RTO', v: x.data.at(-1)!.v }))
    if (!now.length) continue
    const top = now.reduce((a, b) => (b.v > a.v ? b : a))
    rows.push({ product, price: round(top.v, 2), zone: now.some((x) => Math.abs(x.v - top.v) > 0.005) ? top.area : undefined })
  }
  return rows.length ? { at, rows } : undefined
}
/** The constraints table as the page draws it: time (Eastern), facility, contingency, shadow price. Only constraints binding in the last quarter hour count as "now". */
export function parsePjmViewerConstraints(xml: string, nowMs: number): Constraint[] {
  const cell = (s: string) => decodeXml(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
  const by = new Map<string, Constraint>()
  for (const tr of xml.matchAll(/<tr[^>]*data-ri[^>]*>([\s\S]*?)<\/tr>/g)) {
    const c = [...tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => cell(m[1]))
    const when = c[0]?.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})\s+(\d{1,2}):(\d{2})/)
    const shadow = Number((c[3] ?? '').replace(/[$,\s]/g, ''))
    if (!when || !c[1] || !Number.isFinite(shadow)) continue
    const at = zoned(+when[3], +when[1], +when[2], +when[4], +when[5], NY)
    if (nowMs - new Date(at).getTime() > 16 * 60e3) continue
    const contingency = c[2] ? c[2].split(';').map((x) => x.trim()).filter(Boolean)[0] : undefined
    const key = `${c[1]}|${contingency ?? ''}`
    if (!by.has(key) || (by.get(key)!.at ?? '') < at) by.set(key, { name: c[1], contingency, shadow: round(shadow, 2), market: 'RT', at })
  }
  return [...by.values()].sort((a, b) => Math.abs(b.shadow) - Math.abs(a.shadow))
}
const decodeXml = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
/** Generation by fuel, as the public pie shows it, stamped with the hour it was read. */
export function parsePjmViewerFuel(json: string, hour: string): MixRow[] {
  const d = JSON.parse(json) as { series?: { data?: { name?: string; y?: number }[] }[] }
  return parsePjmFuelMix((d.series?.[0]?.data ?? []).filter((x) => x.name && Number.isFinite(x.y)).map((x) => ({ datetime_beginning_utc: hour, fuel_type: x.name!, mw: x.y! })))
}
/** One area's load reading folded to the hourly shape the zone picker uses. */
export function pjmViewerZone(area: string, load: LoadSeries): ZoneLoad {
  const hourly = (pts: Point[]) => [...new Map(pts.map((p) => [`${p.t.slice(0, 13)}:00:00.000Z`, p.v])).entries()].map(([t, v]) => ({ t, v }))
  return { name: zoneName(area, 'PJM'), actual: hourly(load.actual), forecast: hourly(load.latest) }
}

// ---------- Grid Status: load by zone and reserve prices, the same shape for every operator ----------
/** A dataset that is either wide (one column per zone) or long (`key` names the zone, `val` holds the MW). */
export interface GsZoneSet {
  id: string
  key?: string
  val?: string
  /** The dataset posts days late or in five-minute steps: ask for its newest interval only and build the day up hour by hour. */
  latest?: boolean
}
export const GS_ZONE_LOAD: Partial<Record<IsoId, { actual: GsZoneSet; forecast?: GsZoneSet }>> = {
  PJM: { actual: { id: 'pjm_load' }, forecast: { id: 'pjm_load_forecast_hourly' } },
  NYISO: { actual: { id: 'nyiso_load' }, forecast: { id: 'nyiso_zonal_load_forecast_hourly' } },
  ERCOT: { actual: { id: 'ercot_load_by_weather_zone' }, forecast: { id: 'ercot_load_forecast_by_weather_zone' } },
  MISO: { actual: { id: 'miso_zonal_load_hourly' }, forecast: { id: 'miso_load_forecast_mid_term' } },
  ISONE: { actual: { id: 'isone_zonal_load_estimated_5_min', key: 'load_zone_name', val: 'estimated_load', latest: true }, forecast: { id: 'isone_reliability_region_load_forecast', key: 'location', val: 'load_forecast' } },
  SPP: { actual: { id: 'spp_load_hourly', key: 'control_zone_name', val: 'load', latest: true } },
  CAISO: { actual: { id: 'caiso_load_hourly', key: 'tac_area_name', val: 'load' }, forecast: { id: 'caiso_load_forecast_day_ahead', key: 'tac_area_name', val: 'load_forecast' } },
}
const ZONE_TOTAL = /^(load|load_forecast|total|system_total|pjm_rto|rto|miso|miso_mtlf|nyiso|caiso|ca_iso(_tac)?|spp|isone|iso_ne(_ca)?|.*_total)$/i
const zoneKey = (raw: string) => raw.trim().toLowerCase().replace(/^\.z\./, '').replace(/[\s.-]+/g, '_')
const ZONE_NAMES: Partial<Record<IsoId, Record<string, string>>> = {
  // PJM transmission zones, as the load and the forecast files each spell them
  PJM: {
  ae: 'Atlantic City Electric', aep: 'AEP', aps: 'Allegheny Power', ap: 'Allegheny Power', atsi: 'ATSI (FirstEnergy Ohio)', bc: 'BGE', bge: 'BGE', comed: 'ComEd', dayton: 'Dayton', deok: 'Duke Ohio/Kentucky', dom: 'Dominion', dominion: 'Dominion',
  dpl: 'Delmarva', duq: 'Duquesne', duquesne: 'Duquesne', ekpc: 'East Kentucky', jc: 'JCP&L', jcpl: 'JCP&L', me: 'Met-Ed', meted: 'Met-Ed', pe: 'PECO', peco: 'PECO', pep: 'Pepco', pepco: 'Pepco', pl: 'PPL', ppl: 'PPL', pn: 'Penelec', penelec: 'Penelec',
  ps: 'PSEG', pseg: 'PSEG', reco: 'Rockland Electric', ug: 'UGI', ugi: 'UGI', pjm_mid_atlantic_region: 'Mid-Atlantic region', mid_atlantic_region: 'Mid-Atlantic region', pjm_western_region: 'Western region', western_region: 'Western region', pjm_southern_region: 'Southern region', southern_region: 'Southern region',
  },
  NYISO: {
  capitl: 'Capital', centrl: 'Central', dunwod: 'Dunwoodie', genese: 'Genesee', hud_vl: 'Hudson Valley', longil: 'Long Island', mhk_vl: 'Mohawk Valley', millwd: 'Millwood', nyc: 'New York City', n_y_c_: 'New York City', n_y_c: 'New York City', north: 'North', west: 'West',
  },
  // ISO-NE load zones, and the reliability regions its forecast uses for the same areas
  ISONE: {
    maine: 'Maine', me: 'Maine', newhampshire: 'New Hampshire', nh: 'New Hampshire', vermont: 'Vermont', vt: 'Vermont', connecticut: 'Connecticut', ct: 'Connecticut', rhodeisland: 'Rhode Island', ri: 'Rhode Island',
    semass: 'Southeast Massachusetts', sema: 'Southeast Massachusetts', wcmass: 'West-Central Massachusetts', wcma: 'West-Central Massachusetts', nemassbost: 'Northeast Massachusetts and Boston', nema: 'Northeast Massachusetts and Boston',
  },
}
const zoneName = (raw: string, iso: IsoId) => {
  const k = zoneKey(raw).replace(/_(midatl|mtlf|tac)$/, '')
  const known = ZONE_NAMES[iso]?.[k]
  if (known) return known
  const lrz = k.match(/^lrz([\d_]+)$/)
  if (lrz) return `Zone ${lrz[1].split('_').join(', ')}`
  return k.split('_').map((w) => (w.length <= 3 && !/^(far|new)$/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(' ')
}
/** Zone → hourly MW (the last reading of each hour; for forecasts, the newest run of each hour). */
export function parseGsZones(json: string, set: GsZoneSet, iso: IsoId): Map<string, Point[]> {
  const rows = gsRows(json)
    .map((r) => ({ r, t: gsT(r.interval_start_utc ?? r.time_utc), pub: gsT(r.publish_time_utc) }))
    .filter((x) => x.t)
    .sort((a, b) => a.pub.localeCompare(b.pub) || a.t.localeCompare(b.t))
  const by = new Map<string, Map<string, number>>()
  const put = (name: string, t: string, v: unknown) => {
    const n = num(v as number)
    if (!name || ZONE_TOTAL.test(zoneKey(name)) || !Number.isFinite(n) || n <= 0) return
    const label = zoneName(name, iso)
    if (!by.has(label)) by.set(label, new Map())
    by.get(label)!.set(`${t.slice(0, 13)}:00:00.000Z`, round(n, 0))
  }
  for (const { r, t } of rows) {
    if (set.key) put(String(r[set.key] ?? ''), t, r[set.val ?? 'load'])
    else for (const [k, v] of Object.entries(r)) if (typeof v === 'number' && !/_utc$|^interval|^publish|^time/.test(k)) put(k, t, v)
  }
  return new Map([...by].map(([name, m]) => [name, [...m].map(([t, v]) => ({ t, v })).sort((a, b) => a.t.localeCompare(b.t))]))
}
/** Fold this run's zone readings into what is on file: 26 hours of actuals, the forecast from an hour ago onward, the 24 largest zones. */
export function keepZones(prev: ZoneLoad[] | undefined, actual: Map<string, Point[]> | undefined, forecast: Map<string, Point[]> | undefined, nowMs: number, hoursKept = 26): ZoneLoad[] {
  const cut = new Date(nowMs - hoursKept * 3600e3).toISOString()
  const until = new Date(nowMs + 40 * 3600e3).toISOString()
  const names = new Set([...(prev ?? []).map((z) => z.name), ...(actual?.keys() ?? []), ...(forecast?.keys() ?? [])])
  const out: ZoneLoad[] = []
  for (const name of names) {
    const old = prev?.find((z) => z.name === name)
    const a = new Map((old?.actual ?? []).map((p) => [p.t, p.v]))
    for (const p of actual?.get(name) ?? []) a.set(p.t, p.v)
    const f = forecast?.get(name)?.length ? forecast.get(name)! : (old?.forecast ?? [])
    const seen = [...a].map(([t, v]) => ({ t, v })).filter((p) => p.t >= cut).sort((x, y) => x.t.localeCompare(y.t))
    // the forecast picks up where the readings stop, which is a day back for the operators that post load the day after
    const from = [new Date(nowMs - 3600e3).toISOString(), seen.at(-1)?.t ?? ''].filter(Boolean).sort()[0]
    const z = { name, actual: seen, forecast: f.filter((p) => p.t >= from && p.t <= until) }
    if (z.actual.length || z.forecast.length) out.push(z)
  }
  const size = (z: ZoneLoad) => z.actual.at(-1)?.v ?? z.forecast[0]?.v ?? 0
  return out.sort((x, y) => size(y) - size(x)).slice(0, 24).sort((x, y) => x.name.localeCompare(y.name))
}

/** Where each operator's real-time reserve clearing prices are: long (a product column and a price column) or wide (one column per product). */
export const GS_RESERVE_PRICES: Partial<Record<IsoId, { id: string; zone: string; long?: { product: string; price: string }; cols?: Record<string, string> }>> = {
  PJM: { id: 'pjm_as_market_results_real_time_5_min', zone: 'locale', long: { product: 'ancillary_service', price: 'market_clearing_price' } },
  MISO: { id: 'miso_as_mcp_real_time_5_min_ex_ante', zone: 'zone', cols: { spin: '10-minute spinning', supplemental: 'Supplemental', regulation: 'Regulation', ramp_up: 'Ramp up' } },
  SPP: { id: 'spp_as_prices_real_time_5_min', zone: 'reserve_zone', cols: { spin: '10-minute spinning', supp: 'Supplemental', reg_up_service: 'Regulation up', ramp_up: 'Ramp up', unc_up: 'Uncertainty up' } },
  NYISO: { id: 'nyiso_as_prices_real_time_5_min', zone: 'zone', cols: { spin_reserves_10_min: '10-minute spinning', non_spin_reserves_10_min: '10-minute non-spinning', reserves_30_min: '30-minute', regulation_capacity: 'Regulation' } },
  CAISO: { id: 'caiso_as_prices_real_time_15_min', zone: 'region', cols: { spinning_reserves: '10-minute spinning', non_spinning_reserves: '10-minute non-spinning', regulation_up: 'Regulation up', regulation_down: 'Regulation down' } },
  ISONE: { id: 'isone_reserve_zone_prices_designations_real_time_5_min', zone: 'reserve_zone_name', cols: { tmsr_clearing_price: '10-minute spinning', tmnsr_clearing_price: '10-minute non-spinning', tmor_clearing_price: '30-minute' } },
}
/** The newest interval's reserve prices: per product, the highest price across reserve zones and the zone that set it. */
export function parseGsReservePrices(json: string, iso: IsoId): { at: string; rows: ReservePrice[] } | undefined {
  const spec = GS_RESERVE_PRICES[iso]
  const rows = gsRows(json)
  if (!spec || !rows.length) return undefined
  const stamp = (r: Record<string, unknown>) => gsT(r.interval_start_utc ?? r.time_utc)
  const at = rows.map(stamp).sort().at(-1) ?? ''
  const best = new Map<string, { price: number; zone: string; lo: number }>()
  const put = (product: string, zone: string, v: unknown) => {
    if (typeof v !== 'number' || !Number.isFinite(v) || !product) return
    const cur = best.get(product)
    if (!cur) best.set(product, { price: v, zone, lo: v })
    else {
      cur.lo = Math.min(cur.lo, v)
      if (v > cur.price) Object.assign(cur, { price: v, zone })
    }
  }
  for (const r of rows) {
    if (stamp(r) !== at) continue
    const zone = tidy(r[spec.zone])
    if (spec.long) put(tidy(r[spec.long.product]).replace(/_/g, ' '), zone, r[spec.long.price])
    else for (const [col, label] of Object.entries(spec.cols ?? {})) put(label, zone, r[col])
  }
  const out = [...best].map(([product, b]) => ({ product, price: round(b.price, 2), zone: b.price - b.lo > 0.005 && b.zone ? b.zone : undefined }))
  return out.length ? { at, rows: out } : undefined
}
/** The spinning (or first listed) reserve price: the one number for a summary row. */
export function leadReservePrice(s?: IsoSnapshot): ReservePrice | undefined {
  const rows = s?.reservePrices?.rows ?? []
  return rows.find((r) => /spin|synch/i.test(r.product) && !/non/i.test(r.product)) ?? rows.find((r) => !/regulation|ramp/i.test(r.product)) ?? rows[0]
}

const tidy = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim()
const firstKey = (r: Record<string, unknown>, tests: RegExp[], want: 'string' | 'number') => {
  for (const re of tests) for (const [k, v] of Object.entries(r)) if (re.test(k) && typeof v === want && !/_utc$|^interval|^publish|time/.test(k)) return k
  return undefined
}
/** Binding constraints from whichever columns the dataset uses: the facility, the contingency and the shadow price, newest interval only. */
export function parseGsConstraints(json: string, market: 'RT' | 'DA'): Constraint[] {
  const rows = gsRows(json)
  if (!rows.length) return []
  const sample = rows.find((r) => Object.values(r).some((v) => typeof v === 'number')) ?? rows[0]
  const nameK = firstKey(sample, [/^constraint_name$/, /^monitored_(facility|line|element)/, /^(limiting_)?facility(_name)?$/, /^constraint$/, /flowgate_name/, /constraint|facility|flowgate|nomogram|monitored|element|branch/], 'string')
  const contK = firstKey(sample, [/contingen/], 'string')
  const shadowK = firstKey(sample, [/^shadow_price$/, /shadow/, /marginal_value/, /constraint_cost|price/], 'number')
  if (!nameK || !shadowK) return []
  const stamp = (r: Record<string, unknown>) => gsT(r.interval_start_utc ?? r.sced_timestamp_utc ?? r.time_utc)
  const newest = rows.map(stamp).sort().at(-1) ?? ''
  const by = new Map<string, Constraint>()
  for (const r of rows) {
    const t = stamp(r)
    const shadow = num(r[shadowK] as number)
    const name = tidy(r[nameK])
    if ((market === 'RT' && t !== newest) || !name || !Number.isFinite(shadow) || Math.abs(shadow) < 0.01) continue
    const contingency = contK ? tidy(r[contK]) || undefined : undefined
    const key = `${name}|${contingency ?? ''}`
    const cur = by.get(key)
    if (!cur) by.set(key, { name, contingency, shadow: round(shadow, 2), market, at: t || undefined, hours: market === 'DA' ? 1 : undefined })
    else if (market === 'DA') {
      cur.hours = (cur.hours ?? 1) + 1
      if (Math.abs(shadow) > Math.abs(cur.shadow)) cur.shadow = round(shadow, 2)
    }
  }
  return [...by.values()].sort((a, b) => Math.abs(b.shadow) - Math.abs(a.shadow))
}

// ---------- placing a constraint or an outage on the map by the stations in its name ----------
const PLACE_NOISE = /\b(KV|LINE|LN|XFMR|XFORMER|TRANSFORMER|TR|TX|BANK|BK|CKT|CIRCUIT|BUS|BRKR|BREAKER|CB|SUBSTATION|SUB|SWITCHING|SWITCHYARD|STATION|STA|SS|TAP|TP|PLANT|UNIT|FLO|LOSS|OF|THE|AND|TO|FOR|NO)\b/g
export const placeKey = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').replace(/\b\d+(\.\d+)?\b/g, ' ').replace(PLACE_NOISE, ' ').replace(/\s+/g, ' ').trim()
/**
 * The stations a facility name mentions. A line is named for its two ends ("Bedington - Black Oak 500 kV"),
 * so up to two named substations are returned, the longest names first. Names shorter than four letters
 * are skipped: they match by accident.
 */
export function matchPlaces<T extends { name: string }>(facility: string, stations: T[]): T[] {
  const hay = ` ${placeKey(facility)} `
  const hits: { s: T; key: string; at: number }[] = []
  for (const s of stations) {
    const key = placeKey(s.name)
    if (key.length < 4) continue
    const at = hay.indexOf(` ${key} `)
    if (at >= 0) hits.push({ s, key, at })
  }
  hits.sort((a, b) => b.key.length - a.key.length)
  const out: typeof hits = []
  for (const h of hits) {
    // one station per stretch of the name, and not the same station twice
    if (out.some((o) => o.key === h.key || (h.at < o.at + o.key.length && o.at < h.at + h.key.length))) continue
    out.push(h)
    if (out.length === 2) break
  }
  return out.sort((a, b) => a.at - b.at).map((h) => h.s)
}

export interface Station { name: string; at: [number, number] }
export interface StationIndex { key: string; name: string; at: [number, number][] }
/** Substations grouped by the name a facility would use for them. */
export function stationIndex(stations: Station[]): StationIndex[] {
  const by = new Map<string, StationIndex>()
  for (const s of stations) {
    const key = placeKey(s.name)
    if (key.length < 4) continue
    const cur = by.get(key)
    if (!cur) by.set(key, { key, name: s.name, at: [s.at] })
    else if (!cur.at.some((p) => Math.abs(p[0] - s.at[0]) < 0.02 && Math.abs(p[1] - s.at[1]) < 0.02)) cur.at.push(s.at)
  }
  return [...by.values()]
}
const km = (a: [number, number], b: [number, number]) => Math.hypot((a[0] - b[0]) * 111 * Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180)), (a[1] - b[1]) * 111)
/**
 * Where a named facility is: both ends of a line when two substations are named, one point when one is.
 * A name shared by several substations is placed only when the other end settles which one is meant
 * (the closest pair, and never more than 400 km apart); otherwise the facility is left off the map.
 */
export function placeFacility(facility: string, index: StationIndex[]): { pts: [number, number][]; names: string[] } | null {
  const hay = ` ${placeKey(facility)} `
  const hits = index.map((s) => ({ s, at: hay.indexOf(` ${s.key} `) })).filter((h) => h.at >= 0).sort((a, b) => b.s.key.length - a.s.key.length)
  const got: typeof hits = []
  for (const h of hits) {
    if (got.some((o) => h.at < o.at + o.s.key.length && o.at < h.at + h.s.key.length)) continue
    got.push(h)
    if (got.length === 2) break
  }
  got.sort((a, b) => a.at - b.at)
  if (got.length === 2) {
    let best: { d: number; pts: [number, number][] } | null = null
    for (const a of got[0].s.at) for (const b of got[1].s.at) {
      const d = km(a, b)
      if (!best || d < best.d) best = { d, pts: [a, b] }
    }
    if (best && best.d <= 400) return { pts: best.pts, names: got.map((g) => g.s.name) }
    return null
  }
  if (got.length === 1 && got[0].s.at.length === 1) return { pts: [got[0].s.at[0]], names: [got[0].s.name] }
  return null
}

/** EIA's hourly grid monitor names for the seven operators. */
export const EIA_ISO: Record<string, IsoId> = { PJM: 'PJM', MISO: 'MISO', ERCO: 'ERCOT', SWPP: 'SPP', CISO: 'CAISO', NYIS: 'NYISO', ISNE: 'ISONE' }
type EiaRow = { period: string; respondent: string; fueltype?: string; type?: string; value: string | number | null }
const eiaT = (period: string) => new Date(`${period}:00:00Z`).toISOString()
/** EIA fuel-type-data: hourly net generation by fuel, the same series for every operator. */
export function parseEiaFuel(json: string): Partial<Record<IsoId, MixRow[]>> {
  const rows = (JSON.parse(json).response?.data ?? []) as EiaRow[]
  const by: Partial<Record<IsoId, Map<string, MixRow>>> = {}
  for (const r of rows) {
    const id = EIA_ISO[r.respondent]
    if (!id || r.value === null) continue
    const m = (by[id] ??= new Map())
    addTo(rowAt(m, eiaT(r.period)), fuelOf(r.fueltype ?? ''), num(r.value))
  }
  return Object.fromEntries(Object.entries(by).map(([k, m]) => [k, mixRows(m!)]))
}
/** EIA region-data, type TI: total interchange. EIA counts exports as positive; we flip it so imports are positive. */
export function parseEiaInterchange(json: string): Partial<Record<IsoId, Point[]>> {
  const rows = (JSON.parse(json).response?.data ?? []) as EiaRow[]
  const by: Partial<Record<IsoId, Point[]>> = {}
  for (const r of rows) {
    const id = EIA_ISO[r.respondent]
    if (!id || r.type !== 'TI' || r.value === null) continue
    ;(by[id] ??= []).push({ t: eiaT(r.period), v: -num(r.value) })
  }
  for (const k of Object.keys(by) as IsoId[]) by[k] = clean(by[k]!, 72)
  return by
}

// ---------- the operators' wind and solar forecasts ----------
/** ERCOT dashboards combine-wind-solar.json: hourly rows for yesterday, today and tomorrow, with
 *  actuals and the short-term forecasts (STWPF for wind, STPPF for solar). Keys are matched loosely. */
export function parseErcotWindSolar(json: string): { wind: Point[]; solar: Point[] } {
  const j = JSON.parse(json) as Record<string, unknown>
  const wind: Point[] = []
  const solar: Point[] = []
  const visit = (o: unknown) => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(visit)
    const r = o as Record<string, unknown>
    const stamp = (r.timestamp ?? r.interval ?? r.epoch ?? r.deliveryDate) as string | number | undefined
    const keys = Object.keys(r)
    const kw = keys.find((k) => /stwpf/i.test(k) && !/region|zone/i.test(k)) ?? keys.find((k) => /cop.?hsl.*wind|wind.*cop.?hsl/i.test(k))
    const ks = keys.find((k) => /stppf/i.test(k) && !/region|zone/i.test(k)) ?? keys.find((k) => /cop.?hsl.*solar|solar.*cop.?hsl/i.test(k))
    if (stamp !== undefined && (kw || ks)) {
      const t = typeof stamp === 'number' ? new Date(stamp > 1e11 ? stamp : stamp * 1000).toISOString() : ercotTime(String(stamp))
      if (t && kw && Number.isFinite(num(r[kw] as number))) wind.push({ t, v: num(r[kw] as number) })
      if (t && ks && Number.isFinite(num(r[ks] as number))) solar.push({ t, v: num(r[ks] as number) })
      return
    }
    Object.values(r).forEach(visit)
  }
  visit(j)
  if (!wind.length && !solar.length) throw new Error('no forecast rows')
  return { wind: clean(wind, 96), solar: clean(solar, 96) }
}
/** SPP mid-term resource forecast (OP-MTRF): GMTIntervalEnd, Wind Forecast MW, Solar Forecast MW. */
export function parseSppResourceForecast(text: string): { wind: Point[]; solar: Point[] } {
  const wind: Point[] = []
  const solar: Point[] = []
  for (const r of table(text)) {
    // SPP's western area (SWPW) sits in the same file, row by row; the fuel mix and load shown are the main area's
    if (r.BAA && r.BAA !== 'SPP') continue
    const end = gmt(pick(r, /^GMTInterval/i) ?? '')
    if (!end) continue
    const t = new Date(new Date(end).getTime() - 3600e3).toISOString()
    const w = num(pick(r, /^Wind Forecast/i))
    const s = num(pick(r, /^Solar Forecast/i))
    if (Number.isFinite(w)) wind.push({ t, v: w })
    if (Number.isFinite(s)) solar.push({ t, v: s })
  }
  if (!wind.length && !solar.length) throw new Error('no forecast rows')
  return { wind: clean(wind, 200), solar: clean(solar, 200) }
}
/** CAISO OASIS SLD_REN_FCST (day-ahead): one row per hub, type and hour; summed across hubs. */
export function parseCaisoRenewables(text: string): { wind: Point[]; solar: Point[] } {
  const w = new Map<string, number>()
  const s = new Map<string, number>()
  for (const r of table(text)) {
    const t = pick(r, /^INTERVALSTARTTIME_GMT/i)
    const type = (pick(r, /^RENEWABLE_TYPE/i) ?? '').toLowerCase()
    const mw = num(pick(r, /^MW$/i))
    if (!t || !Number.isFinite(mw)) continue
    const iso = new Date(t).toISOString()
    const m = type.startsWith('wind') ? w : type.startsWith('solar') ? s : null
    m?.set(iso, (m.get(iso) ?? 0) + mw)
  }
  const pts = (m: Map<string, number>) => clean([...m].map(([t, v]) => ({ t, v: round(v, 0) })), 96)
  if (!w.size && !s.size) throw new Error('no forecast rows')
  return { wind: pts(w), solar: pts(s) }
}

// ---------- reserves ----------
/** ERCOT's physical responsive capability; it starts emergency steps near 3,000 MW and declares EEA below 2,500. */
export function parseErcotReserves(json: string): Reserves {
  const c = JSON.parse(json).current_condition as { prc_value?: string; datetime?: number }
  const mw = num(String(c?.prc_value ?? '').replace(/,/g, ''))
  if (!Number.isFinite(mw)) throw new Error('no PRC')
  return { mw, floor: 3000, label: 'Physical responsive capability', at: c.datetime ? new Date(c.datetime * 1000).toISOString() : undefined }
}
/** ISO-NE's morning report: the capacity surplus at today's peak after load and the reserve requirement,
 *  and generation out of service (forced and planned). */
export function parseIsoneMorning(json: string): { reserves: Reserves; outages: OutageTotal[] } {
  const r = JSON.parse(json)[0].data.MorningReports.MorningReport[0] as Record<string, number | string>
  const n = (k: string) => num(r[k] as number)
  if (!Number.isFinite(n('SurplusDeficiencyMw'))) throw new Error('no surplus figure')
  const at = String(r.CreationDate ?? '') ? new Date(String(r.CreationDate)).toISOString() : undefined
  const outages: OutageTotal[] = Number.isFinite(n('GenOutagesReductionMW')) ? [{ label: 'Generation out of service today', planned: n('GenPlannedOutagesReductionMW'), unplanned: n('GenForcedOutagesReductionMW'), total: n('GenOutagesReductionMW'), at }] : []
  return { reserves: { mw: n('SurplusDeficiencyMw'), floor: 0, label: `Capacity surplus at today's peak, after load and the ${Math.round(n('TotalOperReserveReqMw')).toLocaleString()} MW reserve requirement`, at }, outages }
}
/** CAISO, SPP and others publish reserve prices rather than a margin; where available capacity is
 *  published, the margin over load is the same measure. */
export function capacityMargin(s: IsoSnapshot): Reserves | undefined {
  const cap = s.load?.capacity
  const act = s.load?.actual
  if (!cap?.length || !act?.length) return undefined
  const last = act.at(-1)!
  const c = [...cap].reverse().find((p) => p.t <= last.t)
  return c ? { mw: round(c.v - last.v, 0), label: 'Available capacity above load', at: last.t } : undefined
}

// ---------- where things are ----------
/** Where each priced hub or zone sits, [lon, lat]: approximate centers, for bubbles on the map. */
export const PRICE_POINTS: Record<string, [number, number]> = {
  'MISO:ILLINOIS.HUB': [-89.4, 39.8], 'MISO:INDIANA.HUB': [-86.3, 39.9], 'MISO:MICHIGAN.HUB': [-84.6, 43.2], 'MISO:MINN.HUB': [-94.3, 45.3], 'MISO:ARKANSAS.HUB': [-92.3, 34.8], 'MISO:LOUISIANA.HUB': [-91.6, 30.7], 'MISO:MS.HUB': [-89.9, 32.6], 'MISO:TEXAS.HUB': [-94.3, 30.5],
  'ERCOT:HB_HOUSTON': [-95.4, 29.9], 'ERCOT:HB_NORTH': [-97.0, 32.9], 'ERCOT:HB_SOUTH': [-98.3, 28.3], 'ERCOT:HB_WEST': [-101.6, 32.0], 'ERCOT:HB_PAN': [-101.8, 35.2],
  'ERCOT:LZ_HOUSTON': [-95.2, 29.3], 'ERCOT:LZ_NORTH': [-96.2, 32.2], 'ERCOT:LZ_SOUTH': [-97.7, 27.4], 'ERCOT:LZ_WEST': [-100.3, 31.2], 'ERCOT:LZ_AEN': [-97.74, 30.27], 'ERCOT:LZ_CPS': [-98.5, 29.42], 'ERCOT:LZ_LCRA': [-98.5, 30.7], 'ERCOT:LZ_RAYBN': [-96.0, 33.2],
  'SPP:SPPNORTH_HUB': [-97.5, 41.3], 'SPP:SPPSOUTH_HUB': [-97.5, 35.8],
  'CAISO:NP15': [-121.5, 38.6], 'CAISO:SP15': [-117.8, 34.0], 'CAISO:ZP26': [-120.0, 35.6],
  'NYISO:WEST': [-78.8, 42.9], 'NYISO:GENESE': [-77.6, 43.1], 'NYISO:CENTRL': [-76.1, 43.0], 'NYISO:NORTH': [-74.5, 44.6], 'NYISO:MHK VL': [-75.0, 43.2], 'NYISO:CAPITL': [-73.8, 42.8], 'NYISO:HUD VL': [-74.1, 41.7], 'NYISO:MILLWD': [-73.8, 41.28], 'NYISO:DUNWOD': [-73.85, 40.97], 'NYISO:N.Y.C.': [-73.95, 40.72], 'NYISO:LONGIL': [-73.1, 40.82],
  'ISONE:4000': [-71.9, 42.25], 'ISONE:4001': [-69.3, 45.0], 'ISONE:4002': [-71.5, 43.6], 'ISONE:4003': [-72.7, 44.0], 'ISONE:4004': [-72.7, 41.6], 'ISONE:4005': [-71.5, 41.7], 'ISONE:4006': [-70.9, 41.9], 'ISONE:4007': [-72.6, 42.4], 'ISONE:4008': [-71.06, 42.36],
  'PJM:AECO': [-74.7, 39.45], 'PJM:AEP': [-82.3, 39.3], 'PJM:APS': [-79.6, 39.45], 'PJM:ATSI': [-81.6, 41.2], 'PJM:BGE': [-76.6, 39.3], 'PJM:COMED': [-88.6, 41.2], 'PJM:DAY': [-84.2, 39.76], 'PJM:DEOK': [-84.5, 39.1], 'PJM:DOM': [-77.5, 37.3], 'PJM:DPL': [-75.5, 38.7], 'PJM:DUQ': [-80.0, 40.44], 'PJM:EKPC': [-84.3, 37.6], 'PJM:JCPL': [-74.3, 40.5], 'PJM:METED': [-76.2, 40.3], 'PJM:OVEC': [-82.6, 38.75], 'PJM:PECO': [-75.3, 40.05], 'PJM:PENELEC': [-78.4, 41.0], 'PJM:PEPCO': [-77.0, 38.9], 'PJM:PPL': [-76.0, 41.0], 'PJM:PSEG': [-74.2, 40.75], 'PJM:RECO': [-74.05, 41.05],
  'PJM:AEP GEN HUB': [-81.6, 38.9], 'PJM:ATSI GEN HUB': [-80.8, 41.5], 'PJM:CHICAGO GEN HUB': [-87.9, 41.4], 'PJM:CHICAGO HUB': [-87.75, 41.85],
  'PJM:WESTERN HUB': [-79.0, 39.9], 'PJM:EASTERN HUB': [-75.4, 39.7], 'PJM:AEP-DAYTON HUB': [-83.5, 39.9], 'PJM:N ILLINOIS HUB': [-88.4, 41.7], 'PJM:DOMINION HUB': [-77.8, 37.7], 'PJM:NEW JERSEY HUB': [-74.5, 40.2], 'PJM:OHIO HUB': [-82.0, 40.9], 'PJM:WEST INT HUB': [-81.3, 38.4],
}
export const pricePoint = (iso: string, p: PriceRow): [number, number] | undefined => PRICE_POINTS[`${iso}:${p.node}`] ?? PRICE_POINTS[`${iso}:${p.node.toUpperCase()}`] ?? PRICE_POINTS[`${iso}:${p.label}`]

/** The place each grid's price is quoted at when one number has to stand for the grid: its most traded hub. */
const LEAD_HUB: Record<IsoId, string> = { PJM: 'Western hub', MISO: 'Indiana', ERCOT: 'North hub', SPP: 'South hub', CAISO: 'SP15', NYISO: 'New York City', ISONE: 'Internal hub' }
export function leadHub(s?: IsoSnapshot): PriceRow | undefined {
  const live = (s?.prices ?? []).filter((p) => Number.isFinite(p.rt))
  return live.find((p) => p.label === LEAD_HUB[s!.id]) ?? live.find((p) => Number.isFinite(p.da)) ?? live[0]
}

/** Nuclear plants as the NRC names them, [lon, lat]. */
export const REACTOR_SITES: [RegExp, [number, number]][] = [
  [/arkansas nuclear/i, [-93.23, 35.31]], [/beaver valley/i, [-80.43, 40.62]], [/braidwood/i, [-88.23, 41.24]], [/browns ferry/i, [-87.12, 34.7]], [/brunswick/i, [-78.01, 33.96]], [/byron/i, [-89.28, 42.07]],
  [/callaway/i, [-91.78, 38.76]], [/calvert cliffs/i, [-76.44, 38.43]], [/catawba/i, [-81.07, 35.05]], [/clinton/i, [-88.83, 40.17]], [/columbia/i, [-119.33, 46.47]], [/comanche peak/i, [-97.79, 32.3]],
  [/cook/i, [-86.57, 41.98]], [/cooper/i, [-95.64, 40.36]], [/davis-besse/i, [-83.09, 41.6]], [/diablo canyon/i, [-120.85, 35.21]], [/dresden/i, [-88.27, 41.39]], [/farley/i, [-85.11, 31.22]],
  [/fermi/i, [-83.26, 41.96]], [/fitzpatrick/i, [-76.4, 43.52]], [/ginna/i, [-77.31, 43.28]], [/grand gulf/i, [-91.05, 32.01]], [/harris/i, [-78.96, 35.63]], [/hatch/i, [-82.34, 31.93]],
  [/hope creek/i, [-75.54, 39.47]], [/lasalle/i, [-88.67, 41.25]], [/limerick/i, [-75.59, 40.22]], [/mcguire/i, [-80.95, 35.43]], [/millstone/i, [-72.17, 41.31]], [/monticello/i, [-93.85, 45.33]],
  [/nine mile/i, [-76.41, 43.52]], [/north anna/i, [-77.79, 38.06]], [/oconee/i, [-82.9, 34.79]], [/palisades/i, [-86.31, 42.32]], [/palo verde/i, [-112.86, 33.39]], [/peach bottom/i, [-76.27, 39.76]],
  [/perry/i, [-81.14, 41.8]], [/point beach/i, [-87.54, 44.28]], [/prairie island/i, [-92.63, 44.62]], [/quad cities/i, [-90.31, 41.73]], [/river bend/i, [-91.33, 30.76]], [/robinson/i, [-80.16, 34.4]],
  [/saint lucie|st\.? lucie/i, [-80.25, 27.35]], [/salem/i, [-75.54, 39.46]], [/seabrook/i, [-70.85, 42.9]], [/sequoyah/i, [-85.09, 35.23]], [/south texas/i, [-96.05, 28.8]], [/summer/i, [-81.32, 34.3]],
  [/surry/i, [-76.7, 37.17]], [/susquehanna/i, [-76.15, 41.09]], [/turkey point/i, [-80.33, 25.44]], [/vogtle/i, [-81.76, 33.14]], [/waterford/i, [-90.47, 29.99]], [/watts bar/i, [-84.79, 35.6]], [/wolf creek/i, [-95.69, 38.24]],
]
export const reactorSite = (unit: string) => REACTOR_SITES.find(([re]) => re.test(unit))?.[1]

/** State centers [lon, lat], to pin a weather warning to the map. */
export const STATE_CENTER: Record<string, [number, number]> = {
  AL: [-86.8, 32.8], AZ: [-111.7, 34.3], AR: [-92.4, 34.9], CA: [-119.5, 37.2], CO: [-105.5, 39.0], CT: [-72.7, 41.6], DE: [-75.5, 39.0], DC: [-77.0, 38.9], FL: [-81.7, 28.6], GA: [-83.4, 32.7], ID: [-114.6, 44.4], IL: [-89.2, 40.0], IN: [-86.3, 39.9], IA: [-93.5, 42.1],
  KS: [-98.4, 38.5], KY: [-85.3, 37.5], LA: [-92.0, 31.1], ME: [-69.2, 45.4], MD: [-76.8, 39.0], MA: [-71.8, 42.3], MI: [-84.7, 43.3], MN: [-94.3, 46.3], MS: [-89.7, 32.7], MO: [-92.5, 38.4], MT: [-109.6, 47.0], NE: [-99.8, 41.5], NV: [-116.6, 39.3],
  NH: [-71.6, 43.7], NJ: [-74.7, 40.2], NM: [-106.1, 34.4], NY: [-75.5, 42.9], NC: [-79.4, 35.6], ND: [-100.5, 47.5], OH: [-82.8, 40.3], OK: [-97.5, 35.6], OR: [-120.6, 43.9], PA: [-77.8, 40.9], RI: [-71.5, 41.7], SC: [-80.9, 33.9], SD: [-100.2, 44.4],
  TN: [-86.3, 35.9], TX: [-99.3, 31.5], UT: [-111.7, 39.3], VT: [-72.7, 44.1], VA: [-78.7, 37.5], WA: [-120.4, 47.4], WV: [-80.6, 38.6], WI: [-89.9, 44.6], WY: [-107.6, 43.0],
}

// ---------- the diagnosis ----------
export type DriverId = 'declared' | 'congestion' | 'demand' | 'supply' | 'reserves' | 'scarcity' | 'renewables' | 'thermal' | 'imports' | 'weather'
export interface Driver {
  id: DriverId
  /**
   * A signal answers "is this grid under stress?" and can move its status. Context explains the day
   * (what is running, what is flowing in) and never moves the status, whatever its size.
   */
  group: 'signal' | 'context'
  label: string
  /** The question the reading answers, as an operator would ask it. */
  question: string
  /** 0 fine, 1 worth watching, 2 tight, 3 emergency. Always 0 for context. */
  score: 0 | 1 | 2 | 3
  /** The reading in a few words: "2,100 MW", "$310". */
  value: string
  /** One sentence: what is happening and where. */
  why: string
  /** A bar for the card: where the reading sits between lo and hi, with an optional reference mark. */
  bar?: { at: number; mark?: number; markLabel?: string }
}
const s3 = (v: number, a: number, b: number, c: number): 0 | 1 | 2 | 3 => (v >= c ? 3 : v >= b ? 2 : v >= a ? 1 : 0)
const mw = (v: number) => (Math.abs(v) >= 10000 ? `${(v / 1000).toFixed(1)} GW` : `${Math.round(v).toLocaleString()} MW`)
const usd = (v: number) => `${v < 0 ? '−' : ''}$${Math.abs(v).toFixed(Math.abs(v) >= 100 ? 0 : 2)}`
const at = (pts: Point[] | undefined, t: string) => (pts?.length ? [...pts].reverse().find((p) => p.t <= t)?.v : undefined)
const total = (r: MixRow, skip: Fuel[] = []) => FUELS.reduce((a, f) => a + (skip.includes(f.id) ? 0 : Math.max(0, r[f.id] ?? 0)), 0)
const clamp = (v: number) => Math.max(0, Math.min(1, v))
const hourLabel = (t: string) => new Date(t).toLocaleTimeString([], { hour: 'numeric' })

/** The mix now and a day earlier (nearest row within 45 minutes). */
export function mixNowAndBefore(mix?: FuelMix): { now?: MixRow; before?: MixRow } {
  const now = mix?.rows.at(-1)
  if (!now) return {}
  const want = new Date(now.t).getTime() - 24 * 3600e3
  let best: MixRow | undefined
  let gap = 45 * 60e3
  for (const r of mix!.rows) {
    const g = Math.abs(new Date(r.t).getTime() - want)
    if (g < gap) {
      gap = g
      best = r
    }
  }
  return { now, before: best }
}

/**
 * Is this grid under stress? Six questions an operator would ask, the same for every grid, answered
 * from what it publishes: has it declared anything, are reserves thin, are prices signalling scarcity,
 * is the network congested, is severe weather on the footprint, is demand running past the plan.
 * After those come four readings that explain the day without judging it: wind and solar, the fuel
 * mix against yesterday, imports and the nuclear fleet. A reading is left out when nothing answers it.
 */
export function diagnose(s: IsoSnapshot | undefined, cur: CurrentsData): Driver[] {
  if (!s) return []
  const out: Driver[] = []
  const info = ISOS.find((i) => i.id === s.id)!
  const last = s.load?.actual.at(-1)
  const nowIso = new Date().toISOString()
  const priced = s.prices.filter((p) => Number.isFinite(p.rt))

  // 1. the operator's own word
  if (s.status) {
    const lv = ({ normal: 0, watch: 1, alert: 2, emergency: 3 } as const)[s.status.level]
    out.push({ id: 'declared', group: 'signal', label: 'Operator', question: 'Has the operator declared anything?', score: lv, value: lv === 0 ? 'Normal operations' : s.status.title, why: lv === 0 ? `${info.short} has no alert, watch or emergency notice in effect.` : (s.status.note ?? s.status.title) })
  }

  // 2. reserves: spare capacity now, and at the thinnest hour ahead where the operator posts its capacity
  const res = s.reserves ?? capacityMargin(s)
  // what the market pays for spinning reserve: near zero when plentiful, hundreds of dollars when short
  const rp = leadReservePrice(s)
  const rpScore = rp ? (rp.price >= 300 ? 2 : rp.price >= 100 ? 1 : 0) : 0
  const rpNote = rp ? ` ${rp.product} reserve is clearing at $${rp.price.toFixed(2)}${rp.zone ? ` in ${rp.zone}` : ''}${rpScore ? ', a price that says reserves are short' : ''}.` : ''
  if (!(res && Number.isFinite(res.mw)) && rp) {
    out.push({
      id: 'reserves', group: 'signal', label: 'Reserves', question: 'Is there enough in reserve?', score: rpScore as 0 | 1 | 2, value: `$${rp.price.toFixed(2)}`,
      why: `${ISOS.find((i) => i.id === s.id)?.short ?? s.id} publishes no live reserve total, so the reserve price stands in.${rpNote} Watch from $100, tight from $300.`,
      bar: { at: clamp(rp.price / 400), mark: 0.25, markLabel: '$100' },
    })
  }
  if (res && Number.isFinite(res.mw)) {
    const share = last ? (res.mw / last.v) * 100 : undefined
    const score = res.required ? (res.mw < res.required * 0.9 ? 2 : res.mw < res.required ? 1 : 0) : res.floor !== undefined && res.floor > 0 ? (res.mw < res.floor * 0.85 ? 3 : res.mw < res.floor ? 2 : res.mw < res.floor * 1.5 ? 1 : 0) : res.mw < 0 ? 3 : share !== undefined ? (share < 3 ? 2 : share < 6 ? 1 : 0) : 0
    // the thinnest hour in the next day: available capacity less forecast load
    const fcst = s.load?.latest.length ? s.load.latest : (s.load?.dayAhead ?? [])
    let thin: { t: string; v: number } | undefined
    for (const c of s.load?.capacity ?? []) {
      if (c.t <= nowIso) continue
      const f = at(fcst, c.t)
      if (f !== undefined && (!thin || c.v - f < thin.v)) thin = { t: c.t, v: c.v - f }
    }
    const mark = res.required ?? res.floor
    const scale = mark && mark > 0 ? mark * 3 : last ? last.v * 0.25 : Math.max(1, Math.abs(res.mw) * 2)
    out.push({
      id: 'reserves', group: 'signal', label: 'Reserves', question: 'Is there enough in reserve?', score: Math.max(score, rpScore) as 0 | 1 | 2 | 3, value: mw(res.mw),
      why: `${res.label}${res.required ? `, against ${mw(res.required)} required right now` : res.floor ? `, against a ${mw(res.floor)} floor where emergency steps begin` : share !== undefined ? `: ${share.toFixed(0)}% of load` : ''}.${thin ? ` Thinnest hour ahead: ${mw(thin.v)} spare around ${hourLabel(thin.t)}.` : ''}${rpNote}`,
      bar: { at: clamp(res.mw / scale), mark: mark && mark > 0 ? clamp(mark / scale) : undefined, markLabel: res.required ? 'required' : res.floor ? 'floor' : undefined },
    })
  }

  // 3. prices: is the market pricing scarcity? The level matters first, then the jump over day-ahead.
  const hub = priced[0]
  if (hub) {
    const hi = priced.reduce((a, b) => (b.rt! > a.rt! ? b : a))
    const d = Number.isFinite(hub.da) ? hub.rt! - hub.da! : undefined
    const level = hub.rt! >= 1000 ? 3 : hub.rt! >= 400 ? 2 : hub.rt! >= 150 ? 1 : 0
    const jump = d !== undefined && hub.rt! >= 100 && d >= 75 ? 1 : 0
    const hot = priced.filter((p) => p.rt! >= 150).length
    const top = Math.max(100, hub.rt! * 1.25, (hub.da ?? 0) * 1.25)
    out.push({
      id: 'scarcity', group: 'signal', label: 'Prices', question: 'Are prices signalling scarcity?', score: Math.max(level, jump) as 0 | 1 | 2 | 3, value: usd(hub.rt!),
      why: `${hub.label} is ${usd(hub.rt!)} in real time${d !== undefined ? `, ${d >= 0 ? `${usd(d)} above` : `${usd(-d)} below`} its day-ahead price` : ''}.${hot > 0 ? ` ${hot} of ${priced.length} priced points are above $150; the highest is ${hi.label} at ${usd(hi.rt!)}.` : level === 0 ? ' Nothing in the footprint is priced like a shortage.' : ''}`,
      bar: { at: clamp(Math.max(0, hub.rt!) / top), mark: Number.isFinite(hub.da) ? clamp(Math.max(0, hub.da!) / top) : undefined, markLabel: 'day-ahead' },
    })
  }

  // 4. congestion: how far apart prices are inside the footprint, and what is binding
  if (priced.length >= 2) {
    const hi = priced.reduce((a, b) => (b.rt! > a.rt! ? b : a))
    const lo = priced.reduce((a, b) => (b.rt! < a.rt! ? b : a))
    const spread = hi.rt! - lo.rt!
    const top = topConstraint(s.constraints)
    out.push({
      id: 'congestion', group: 'signal', label: 'Congestion', question: 'Is the network splitting prices apart?', score: s3(spread, 50, 150, Infinity), value: `${usd(spread)} apart`,
      why: spread < 50 ? `Prices are within ${usd(spread)} of each other across the footprint${top ? `; the costliest binding limit is ${top.name} at ${usd(Math.abs(top.shadow))}` : ''}.` : `${hi.label} (${usd(hi.rt!)}) is ${usd(spread)} above ${lo.label} (${usd(lo.rt!)})${top ? `; the costliest binding limit is ${top.name} at ${usd(Math.abs(top.shadow))}/MWh` : ''}.`,
      bar: { at: clamp(spread / 200) },
    })
  }

  // 5. weather on the footprint
  {
    const wx = cur.alerts.filter((a) => a.isos.includes(s.id))
    const warn = wx.filter((a) => /warning|emergency/i.test(a.event))
    const kinds = [...new Set(wx.map((a) => a.event))]
    out.push({
      id: 'weather', group: 'signal', label: 'Weather', question: 'Is severe weather on the footprint?', score: warn.length >= 3 ? 2 : wx.length ? 1 : 0, value: wx.length ? `${wx.length} alert${wx.length === 1 ? '' : 's'}` : 'Quiet',
      why: wx.length ? `${kinds.slice(0, 3).join(', ')} in ${[...new Set(wx.flatMap((a) => a.states))].slice(0, 6).join(', ')}.` : 'No heat, cold, winter storm, wind or fire warnings in the footprint.',
    })
  }

  // 6. demand against the plan, and the peak still to come
  const fc = last ? at(s.load?.dayAhead.length ? s.load.dayAhead : s.load?.latest, last.t) : undefined
  if (last && fc) {
    const miss = ((last.v - fc) / fc) * 100
    const ahead = [...(s.load?.latest ?? []), ...(s.load?.dayAhead ?? [])].filter((p) => p.t > nowIso && p.t < new Date(Date.now() + 18 * 3600e3).toISOString())
    const peak = ahead.length ? ahead.reduce((a, b) => (b.v > a.v ? b : a)) : undefined
    out.push({
      id: 'demand', group: 'signal', label: 'Demand', question: 'Is demand running past the forecast?', score: s3(miss, 4, 8, Infinity), value: `${miss >= 0 ? '+' : '−'}${Math.abs(miss).toFixed(1)}%`,
      why: `${miss >= 4 ? `Load is ${mw(last.v - fc)} above what was forecast for this hour.` : miss <= -4 ? `Load is ${mw(fc - last.v)} below forecast.` : `Load (${mw(last.v)}) is tracking the forecast.`}${peak ? ` Next peak: ${mw(peak.v)} around ${hourLabel(peak.t)}.` : ''}`,
      bar: { at: clamp(0.5 + miss / 20), mark: 0.5, markLabel: 'forecast' },
    })
  }

  // ----- context: explains the day, never changes the status -----
  const { now, before } = mixNowAndBefore(s.mix)
  if (now) {
    const parts: string[] = []
    for (const f of ['wind', 'solar'] as const) {
      const have = now[f] ?? 0
      const exp = at(f === 'wind' ? s.windForecast : s.solarForecast, now.t)
      const name = f === 'wind' ? 'Wind' : 'Solar'
      if (exp !== undefined && exp > 200) parts.push(`${name} is ${mw(have)}, ${have >= exp ? `${mw(have - exp)} above` : `${mw(exp - have)} below`} the operator’s forecast`)
      else if (have > 50 || (before?.[f] ?? 0) > 50) parts.push(`${name} is ${mw(have)}${before ? ` (${mw(before[f] ?? 0)} this time yesterday)` : ''}`)
    }
    const both = (now.wind ?? 0) + (now.solar ?? 0)
    const share = (both / Math.max(1, total(now))) * 100
    if (parts.length) out.push({ id: 'renewables', group: 'context', label: 'Wind and solar', question: 'How much is wind and solar carrying?', score: 0, value: `${share.toFixed(0)}% of output`, why: `${parts.join('. ')}.` })
  }
  if (now && before) {
    const moves = (['gas', 'coal', 'nuclear', 'hydro', 'wind', 'solar'] as Fuel[]).map((f) => ({ f, d: (now[f] ?? 0) - (before[f] ?? 0) })).sort((a, b) => a.d - b.d)
    const down = moves[0]
    const up = moves.at(-1)!
    const big = Math.abs(down.d) >= Math.abs(up.d) ? down : up
    out.push({ id: 'supply', group: 'context', label: 'Fuel mix', question: 'What changed from yesterday?', score: 0, value: `${fuelInfo(big.f).label} ${big.d < 0 ? '−' : '+'}${mw(Math.abs(big.d))}`, why: `${down.d < 0 ? `${fuelInfo(down.f).label} is ${mw(-down.d)} below this time yesterday` : 'Nothing is running below yesterday'}${up.d > 0 ? `; ${fuelInfo(up.f).label.toLowerCase()} is ${mw(up.d)} higher` : ''}. Plants trade places every day as wind, sun and prices move.` })
  }
  const ti = s.interchange?.at(-1) ?? (now?.imports !== undefined ? { t: now.t, v: now.imports } : undefined)
  if (ti && last) {
    const share = (Math.abs(ti.v) / last.v) * 100
    out.push({ id: 'imports', group: 'context', label: 'Imports', question: 'Is power flowing in or out?', score: 0, value: `${ti.v >= 0 ? 'Importing' : 'Exporting'} ${mw(Math.abs(ti.v))}`, why: ti.v >= 0 ? `Neighbors are supplying about ${share.toFixed(0)}% of load.` : `${info.short} is sending ${mw(-ti.v)} to its neighbors.` })
  }
  const units = cur.reactors.filter((r) => r.iso === s.id)
  if (units.length) {
    const down = units.filter((r) => r.power < 90)
    out.push({ id: 'thermal', group: 'context', label: 'Nuclear fleet', question: 'Are the nuclear units running?', score: 0, value: down.length ? `${units.length - down.length} of ${units.length} at full power` : `All ${units.length} at full power`, why: down.length ? `${down.map((r) => `${r.unit} ${r.power}%`).slice(0, 4).join(', ')}${down.length > 4 ? ` and ${down.length - 4} more` : ''}. Refueling and maintenance outages are routine outside summer and deep winter.` : 'Every nuclear unit in the footprint is at or near full power.' })
  }
  return out
}
export const topConstraint = (cs: Constraint[]) => {
  const rt = cs.filter((c) => c.market === 'RT')
  const pool = rt.length ? rt : cs
  return pool.length ? pool.reduce((a, b) => (Math.abs(b.shadow) > Math.abs(a.shadow) ? b : a)) : undefined
}
/**
 * One level per grid, set by the signals alone. The operator's own declaration, thin reserves and
 * scarcity prices set it directly. Congestion, weather and a demand miss are secondary: on their own
 * they can raise a grid to Watch and no higher, and it takes a strong one (tight, not merely present).
 * Context readings (fuel mix, wind and solar, imports, nuclear units) never change it.
 */
export function stress(s: IsoSnapshot | undefined, drivers: Driver[]): { score: 0 | 1 | 2 | 3; level: Level; lead?: Driver } {
  void s
  const sig = drivers.filter((d) => d.group === 'signal')
  const primary = sig.filter((d) => d.id === 'declared' || d.id === 'reserves' || d.id === 'scarcity').sort((a, b) => b.score - a.score)
  const secondary = sig.filter((d) => d.id === 'congestion' || d.id === 'weather' || d.id === 'demand').sort((a, b) => b.score - a.score)
  let score: number = primary[0]?.score ?? 0
  if (score < 1 && (secondary[0]?.score ?? 0) >= 2) score = 1
  // already short, and a second strain on top of it
  if (score === 1 && primary[0]?.score === 1 && secondary.filter((d) => d.score >= 2).length >= 2) score = 2
  const lead = primary[0]?.score ? primary[0] : (secondary[0]?.score ?? 0) >= 2 ? secondary[0] : undefined
  return { score: score as 0 | 1 | 2 | 3, level: (['normal', 'watch', 'alert', 'emergency'] as const)[score], lead: score > 0 ? lead : undefined }
}
export const STRESS_COLOR = ['#22c55e', '#eab308', '#f97316', '#ef4444'] as const
export const STRESS_WORD = ['Normal', 'Watch', 'Tight', 'Emergency'] as const

/** Panels appear only when at least two operators can fill them, so no region gets a view the others lack. */
export function sharedBy(cur: CurrentsData, has: (s: IsoSnapshot) => boolean): boolean {
  return Object.values(cur.isos).filter((s) => s && has(s)).length >= 2
}

/** A price as a color, cool to hot; the same scale everywhere on the map. */
export function priceColor(p?: number) {
  if (p === undefined || !Number.isFinite(p)) return '#64748b'
  if (p < 0) return '#1e3a8a'
  const stops: [number, string][] = [[0, '#0e7490'], [25, '#0891b2'], [40, '#16a34a'], [60, '#ca8a04'], [100, '#ea580c'], [250, '#dc2626'], [1000, '#7f1d1d']]
  for (let i = stops.length - 1; i >= 0; i--) if (p >= stops[i][0]) return stops[i][1]
  return stops[0][1]
}
