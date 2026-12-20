// Currents' grid picture: generation by fuel for every operator, the operators'
// wind and solar forecasts, reserves, where each price point sits on the map,
// and the diagnosis that turns all of it into "what is stressing this grid".
// Every parser returns the same shape for every operator so the app never
// shows a panel one region alone could fill.
import { clean, csv, ercotTime, gmt, ISOS, NY, num, pick, round, table, usStamp, type Constraint, type CurrentsData, type Fuel, type FuelMix, type IsoId, type IsoSnapshot, type Level, type MixRow, type OutageTotal, type Point, type PriceRow, type Reserves } from './currents.ts'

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
  const mine = catalog.filter((d) => d.id.startsWith(GS_PREFIX[iso]) && /constraint|shadow_price/.test(d.id) && !/correction|supplemental|forecast|yearly|monthly|weekly|daily|historical|transfer|limit(s)?$/.test(d.id) && d.cols.some((c) => /shadow|marginal_value/.test(c)))
  const rt = mine.filter((d) => /real_time|sced|5_min|15_min|intraday|_rt(_|$)/.test(d.id)).sort((a, b) => Number(/prelim/.test(a.id)) - Number(/prelim/.test(b.id)) || a.id.length - b.id.length)[0]
  if (rt) return { id: rt.id, market: 'RT' }
  const da = mine.filter((d) => /day_ahead|dam/.test(d.id)).sort((a, b) => a.id.length - b.id.length)[0]
  return da ? { id: da.id, market: 'DA' } : undefined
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
    const end = gmt(pick(r, /^GMTInterval/i) ?? '')
    if (!end) continue
    const t = new Date(new Date(end).getTime() - 3600e3).toISOString()
    const w = num(pick(r, /^Wind Forecast/i))
    const s = num(pick(r, /^Solar Forecast/i))
    if (Number.isFinite(w)) wind.push({ t, v: w })
    if (Number.isFinite(s)) solar.push({ t, v: s })
  }
  if (!wind.length && !solar.length) throw new Error('no forecast rows')
  return { wind: clean(wind, 96), solar: clean(solar, 96) }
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
export type DriverId = 'congestion' | 'demand' | 'supply' | 'reserves' | 'scarcity' | 'renewables' | 'thermal' | 'imports' | 'weather'
export interface Driver {
  id: DriverId
  label: string
  /** 0 calm, 1 worth watching, 2 strained, 3 severe. */
  score: 0 | 1 | 2 | 3
  /** The reading in a few words: "+6.2% over forecast". */
  value: string
  /** One sentence: what is happening and where. */
  why: string
}
const s3 = (v: number, a: number, b: number, c: number): 0 | 1 | 2 | 3 => (v >= c ? 3 : v >= b ? 2 : v >= a ? 1 : 0)
const mw = (v: number) => (Math.abs(v) >= 10000 ? `${(v / 1000).toFixed(1)} GW` : `${Math.round(v).toLocaleString()} MW`)
const usd = (v: number) => `${v < 0 ? '−' : ''}$${Math.abs(v).toFixed(Math.abs(v) >= 100 ? 0 : 2)}`
const at = (pts: Point[] | undefined, t: string) => (pts?.length ? [...pts].reverse().find((p) => p.t <= t)?.v : undefined)
const total = (r: MixRow, skip: Fuel[] = []) => FUELS.reduce((a, f) => a + (skip.includes(f.id) ? 0 : Math.max(0, r[f.id] ?? 0)), 0)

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

/** What is stressing one grid right now, the same nine questions for every operator.
 *  A driver is left out when the operator publishes nothing that answers it. */
export function diagnose(s: IsoSnapshot | undefined, cur: CurrentsData): Driver[] {
  if (!s) return []
  const out: Driver[] = []
  const info = ISOS.find((i) => i.id === s.id)!
  const last = s.load?.actual.at(-1)

  // 1. congestion: price separation inside the footprint, and what is binding
  const priced = s.prices.filter((p) => Number.isFinite(p.rt))
  if (priced.length >= 2) {
    const hi = priced.reduce((a, b) => (b.rt! > a.rt! ? b : a))
    const lo = priced.reduce((a, b) => (b.rt! < a.rt! ? b : a))
    const spread = hi.rt! - lo.rt!
    const top = topConstraint(s.constraints)
    out.push({ id: 'congestion', label: 'Congestion', score: s3(spread, 25, 75, 200), value: `${usd(spread)} spread`, why: spread < 25 ? `Prices are within ${usd(spread)} of each other across the footprint.` : `${hi.label} is ${usd(spread)} above ${lo.label}${top ? `; the costliest binding limit is ${top.name} at ${usd(Math.abs(top.shadow))}/MWh` : ''}.` })
  }

  // 2. demand against the forecast
  const fc = last ? at(s.load?.dayAhead.length ? s.load.dayAhead : s.load?.latest, last.t) : undefined
  if (last && fc) {
    const miss = ((last.v - fc) / fc) * 100
    out.push({ id: 'demand', label: 'Demand vs forecast', score: s3(miss, 3, 6, 10), value: `${miss >= 0 ? '+' : '−'}${Math.abs(miss).toFixed(1)}%`, why: miss >= 3 ? `Load is ${mw(last.v - fc)} above what was forecast for this hour.` : miss <= -3 ? `Load is ${mw(fc - last.v)} below forecast.` : 'Load is tracking the forecast.' })
  }

  // 3. reserves
  const res = s.reserves ?? capacityMargin(s)
  if (res && Number.isFinite(res.mw)) {
    const share = last ? (res.mw / last.v) * 100 : undefined
    const score = res.floor === 0 ? (res.mw < 0 ? 3 : share !== undefined && share < 3 ? 2 : share !== undefined && share < 8 ? 1 : 0) : res.floor !== undefined && res.floor > 0 ? (res.mw < res.floor * 0.85 ? 3 : res.mw < res.floor ? 2 : res.mw < res.floor * 1.5 ? 1 : 0) : share !== undefined ? (share < 3 ? 3 : share < 6 ? 2 : share < 10 ? 1 : 0) : res.mw < 0 ? 3 : 0
    out.push({ id: 'reserves', label: 'Reserves', score: score as 0 | 1 | 2 | 3, value: mw(res.mw), why: `${res.label}: ${mw(res.mw)}${res.floor ? `, against a ${mw(res.floor)} floor` : share !== undefined ? `, ${share.toFixed(0)}% of load` : ''}.` })
  }

  // 4. scarcity pricing: real-time against day-ahead at the lead hub
  const hub = priced[0]
  if (hub && Number.isFinite(hub.da)) {
    const d = hub.rt! - hub.da!
    out.push({ id: 'scarcity', label: 'Real-time vs day-ahead price', score: hub.rt! >= 1000 ? 3 : hub.rt! < 60 ? 0 : s3(d, 40, 100, 300), value: `${d >= 0 ? '+' : '−'}${usd(Math.abs(d))}`, why: d >= 20 ? `${hub.label} is ${usd(hub.rt!)} in real time against ${usd(hub.da!)} day-ahead: the system is shorter than the day-ahead market expected.` : d <= -20 ? `${hub.label} is ${usd(Math.abs(d))} under its day-ahead price: more supply or less load than expected.` : `${hub.label} is close to its day-ahead price.` })
  }

  // 5. wind and solar against the forecast (or against yesterday where no forecast is published)
  const { now, before } = mixNowAndBefore(s.mix)
  if (now) {
    const parts: { f: 'wind' | 'solar'; short: number; basis: string }[] = []
    for (const f of ['wind', 'solar'] as const) {
      const exp = at(f === 'wind' ? s.windForecast : s.solarForecast, now.t)
      if (exp !== undefined && exp > 200) parts.push({ f, short: exp - (now[f] ?? 0), basis: 'forecast' })
      else if (before && (before[f] ?? 0) > 200) parts.push({ f, short: (before[f] ?? 0) - (now[f] ?? 0), basis: 'this time yesterday' })
    }
    if (parts.length) {
      const worst = parts.reduce((a, b) => (b.short > a.short ? b : a))
      const share = last ? (worst.short / last.v) * 100 : (worst.short / Math.max(1, total(now))) * 100
      out.push({ id: 'renewables', label: 'Wind and solar', score: s3(share, 3, 7, 12), value: `${worst.short >= 0 ? '−' : '+'}${mw(Math.abs(worst.short))} ${worst.f}`, why: worst.short > 0 ? `${worst.f === 'wind' ? 'Wind' : 'Solar'} is ${mw(worst.short)} below ${worst.basis}${share >= 3 ? `, ${share.toFixed(0)}% of load that other plants have to cover` : ''}.` : `${worst.f === 'wind' ? 'Wind' : 'Solar'} is ${mw(-worst.short)} above ${worst.basis}.` })
    }
  }

  // 6. thermal fleet: nuclear units down or derated, gas and coal against yesterday
  const units = cur.reactors.filter((r) => r.iso === s.id)
  if (units.length) {
    const down = units.filter((r) => r.power < 90)
    const lost = down.reduce((a, r) => a + (100 - r.power) / 100, 0)
    out.push({ id: 'thermal', label: 'Nuclear fleet', score: s3(lost / units.length, 0.08, 0.2, 0.35), value: down.length ? `${down.length} of ${units.length} units reduced` : `${units.length} units at full power`, why: down.length ? `${down.map((r) => `${r.unit} ${r.power}%`).slice(0, 4).join(', ')}${down.length > 4 ? ` and ${down.length - 4} more` : ''}.` : 'Every nuclear unit in the footprint is at or near full power.' })
  }

  // 7. supply mix shift: what is carrying the load compared with yesterday
  if (now && before) {
    const moves = (['gas', 'coal', 'nuclear', 'hydro', 'wind', 'solar', 'imports'] as Fuel[]).map((f) => ({ f, d: (now[f] ?? 0) - (before[f] ?? 0) })).sort((a, b) => a.d - b.d)
    const down = moves[0]
    const up = moves.at(-1)!
    const base = Math.max(1, total(before))
    out.push({ id: 'supply', label: 'Supply mix shift', score: s3((-down.d / base) * 100, 4, 9, 15), value: `${fuelInfo(down.f).label} ${down.d <= 0 ? '−' : '+'}${mw(Math.abs(down.d))}`, why: down.d < 0 ? `${fuelInfo(down.f).label} is ${mw(-down.d)} below this time yesterday${up.d > 0 ? `; ${fuelInfo(up.f).label.toLowerCase()} is up ${mw(up.d)}` : ''}.` : 'Every fuel is producing as much as this time yesterday or more.' })
  }

  // 8. imports
  const ti = s.interchange?.at(-1) ?? (now?.imports !== undefined ? { t: now.t, v: now.imports } : undefined)
  if (ti && last) {
    const share = (ti.v / last.v) * 100
    out.push({ id: 'imports', label: 'Imports', score: s3(share, 10, 18, 25), value: `${ti.v >= 0 ? 'importing' : 'exporting'} ${mw(Math.abs(ti.v))}`, why: ti.v >= 0 ? `Neighbors are supplying ${share.toFixed(0)}% of load.` : `${info.short} is sending ${mw(-ti.v)} to its neighbors.` })
  }

  // 9. weather
  const wx = cur.alerts.filter((a) => a.isos.includes(s.id))
  const warn = wx.filter((a) => /warning/i.test(a.event))
  out.push({ id: 'weather', label: 'Weather', score: warn.length >= 3 ? 2 : wx.length ? 1 : 0, value: wx.length ? `${wx.length} warning${wx.length === 1 ? '' : 's'}` : 'quiet', why: wx.length ? `${[...new Set(wx.map((a) => a.event))].slice(0, 3).join(', ')} in ${[...new Set(wx.flatMap((a) => a.states))].slice(0, 6).join(', ')}.` : 'No grid-straining weather warnings in the footprint.' })
  // Context drivers explain a grid's day; on their own they are not distress, so their scale stops short of red.
  for (const d of out) d.score = Math.min(d.score, CONTEXT_CAP[d.id] ?? 3) as 0 | 1 | 2 | 3
  return out
}
/** How far a driver that only gives context can climb. Reserves and scarcity pricing are the direct signs and are not capped. */
const CONTEXT_CAP: Partial<Record<Driver['id'], number>> = { supply: 1, imports: 1, congestion: 2, renewables: 2, thermal: 2, weather: 2 }
export const topConstraint = (cs: Constraint[]) => {
  const rt = cs.filter((c) => c.market === 'RT')
  const pool = rt.length ? rt : cs
  return pool.length ? pool.reduce((a, b) => (Math.abs(b.shadow) > Math.abs(a.shadow) ? b : a)) : undefined
}
/**
 * One level per grid. What can raise it: the operator's own declared condition, thin reserves, and
 * scarcity pricing. Everything else (a shifted fuel mix, imports, congestion, a forecast miss, weather)
 * is context: it can put a grid on Watch, and a large forecast miss counts as Tight only when prices
 * confirm it. A change in the supply mix alone never reads as a grid in trouble.
 */
export function stress(s: IsoSnapshot | undefined, drivers: Driver[]): { score: 0 | 1 | 2 | 3; level: Level; lead?: Driver } {
  const declared = ({ normal: 0, watch: 1, alert: 2, emergency: 3 } as const)[s?.status?.level ?? 'normal']
  const direct = drivers.filter((d) => d.id === 'reserves' || d.id === 'scarcity').sort((a, b) => b.score - a.score)
  const context = drivers.filter((d) => d.id !== 'reserves' && d.id !== 'scarcity').sort((a, b) => b.score - a.score)
  const rt = s?.prices.find((p) => Number.isFinite(p.rt))?.rt
  const price = rt === undefined ? 0 : rt >= 1000 ? 3 : rt >= 400 ? 2 : rt >= 150 ? 1 : 0
  const hard = Math.max(direct[0]?.score ?? 0, price)
  let score = Math.max(declared, hard)
  if (score < 1 && (context[0]?.score ?? 0) >= 2) score = 1
  if (score < 2 && hard >= 1 && (drivers.find((d) => d.id === 'demand')?.score ?? 0) >= 2) score = 2
  const lead = direct[0]?.score ? direct[0] : context[0]?.score ? context[0] : undefined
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
