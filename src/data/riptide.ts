// Riptide's data: NOAA CO-OPS tide and current predictions and live readings, and
// the National Weather Service's marine conditions. Both answer browsers directly
// (no key, no server of ours in between). Heights are feet above mean lower low
// water (MLLW), the zero on US charts; the app converts for display.
import { load, save } from '../lib/storage'
import * as SunCalc from 'suncalc'

export const HOUR = 36e5
export const DAY = 864e5

// ---------- stations and ZIP codes (public/riptide/*, built by scripts/snapshot-riptide.ts) ----------

export interface Station {
  id: string
  name: string
  state: string
  lat: number
  lng: number
  tz: string
  /** NOAA models this station itself, so minute-by-minute predictions exist (others: highs and lows only). */
  harmonic: boolean
  /** Has a water level gauge reporting now. */
  live: boolean
  wind: boolean
  waterTemp: boolean
  pressure: boolean
  /** The station its highs and lows are worked out from. */
  ref: string
}
export interface CurrentStation { id: string; name: string; lat: number; lng: number }
export interface Place { zip: string; lat: number; lng: number; label: string }

const file = async <T,>(name: string): Promise<T> => {
  const r = await fetch(new URL(`./riptide/${name}`, document.baseURI))
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`)
  return (await r.json()) as T
}
/** Remember a finished download; forget a failed one, so it is asked for again. */
const once = <T,>(make: () => Promise<T>) => {
  let p: Promise<T> | null = null
  return () =>
    (p ??= make().catch((e) => {
      p = null
      throw e
    }))
}

type Row = [string, string, string, number, number, number, number, string]
export const loadStations = once(async () => {
  const j = await file<{ zones: string[]; stations: Row[] }>('stations.json')
  return j.stations.map(
    ([id, name, state, lat, lng, z, bits, ref]): Station => ({ id, name, state, lat, lng, tz: j.zones[z], harmonic: !!(bits & 1), live: !!(bits & 2), wind: !!(bits & 4), waterTemp: !!(bits & 8), pressure: !!(bits & 16), ref }),
  )
})
export const loadCurrentStations = once(async () => {
  const j = await file<{ stations: [string, string, number, number, number][] }>('currents.json')
  return j.stations.map(([id, name, lat, lng]): CurrentStation => ({ id, name, lat, lng }))
})
export async function findZip(zip: string): Promise<Place | null> {
  const j = await file<Record<string, [number, number, string, string]>>(`zips-${zip[0]}.json`)
  const z = j[zip]
  return z ? { zip, lat: z[0], lng: z[1], label: z[2] ? `${z[2]}, ${z[3]}` : z[3] } : null
}

export function miles(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2
  return 7917.5 * Math.asin(Math.min(1, Math.sqrt(h)))
}
export const nearest = <S extends { lat: number; lng: number }>(list: S[], at: { lat: number; lng: number }, n: number) =>
  list
    .map((s) => ({ s, mi: miles(at, s) }))
    .sort((a, b) => a.mi - b.mi)
    .slice(0, n)

export const fullName = (s: Station) => (s.state ? `${s.name}, ${s.state}` : s.name)

// ---------- NOAA CO-OPS ----------

export interface Tide { t: number; v: number; hi: boolean }
export interface Point { t: number; v: number }

const COOPS = 'https://api.tidesandcurrents.noaa.gov'
const ymd = (t: number) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '')
const utc = (s: string) => Date.parse(`${s.replace(' ', 'T')}Z`)

export class NoaaError extends Error {}
async function coops<T>(q: Record<string, string>): Promise<T> {
  const p = new URLSearchParams({ application: 'riptide', format: 'json', units: 'english', time_zone: 'gmt', ...q })
  const r = await fetch(`${COOPS}/api/prod/datagetter?${p}`, { cache: 'no-store' })
  const j = (await r.json()) as T & { error?: { message: string } }
  if (j.error) throw new NoaaError(j.error.message.trim())
  return j
}

const parseTides = (list: { t: string; v: string; type: string }[] | undefined) =>
  (list ?? []).map((p): Tide => ({ t: utc(p.t), v: Number(p.v), hi: p.type.startsWith('H') })).filter((x) => Number.isFinite(x.t) && Number.isFinite(x.v))

export async function fetchTides(id: string, from: number, to: number): Promise<Tide[]> {
  const j = await coops<{ predictions?: { t: string; v: string; type: string }[] }>({ station: id, product: 'predictions', datum: 'MLLW', interval: 'hilo', begin_date: ymd(from), end_date: ymd(to) })
  const list = parseTides(j.predictions)
  if (!list.length) throw new NoaaError('NOAA has no tide predictions for this station right now.')
  return list
}

/** Minute-by-minute shape of the tide, for stations NOAA models directly. */
export async function fetchCurve(id: string, from: number, to: number): Promise<Point[]> {
  const j = await coops<{ predictions?: { t: string; v: string }[] }>({ station: id, product: 'predictions', datum: 'MLLW', interval: '6', begin_date: ymd(from), end_date: ymd(to) })
  return (j.predictions ?? []).map((p) => ({ t: utc(p.t), v: Number(p.v) })).filter((x) => Number.isFinite(x.v))
}

type Obs = { t: string; v?: string; s?: string; d?: string; dr?: string; g?: string }
/** Live readings over the last `hours`. Blank readings (a sensor dropping out) are left out. */
export async function fetchObs(id: string, product: 'water_level' | 'air_temperature' | 'water_temperature' | 'air_pressure', hours: number): Promise<Point[]> {
  const j = await coops<{ data?: Obs[] }>({ station: id, product, range: String(hours), ...(product === 'water_level' ? { datum: 'MLLW' } : {}) })
  return (j.data ?? []).filter((o) => o.v !== undefined && o.v !== '').map((o) => ({ t: utc(o.t), v: Number(o.v) })).filter((x) => Number.isFinite(x.v))
}
export interface Wind { t: number; kt: number; gust: number; deg: number; dir: string }
export async function fetchWind(id: string, hours: number): Promise<Wind[]> {
  const j = await coops<{ data?: Obs[] }>({ station: id, product: 'wind', range: String(hours) })
  return (j.data ?? []).filter((o) => o.s !== undefined && o.s !== '').map((o) => ({ t: utc(o.t), kt: Number(o.s), gust: Number(o.g), deg: Number(o.d), dir: o.dr ?? '' })).filter((x) => Number.isFinite(x.kt))
}

/** The station's own yardsticks, in feet above MLLW. */
export interface Marks { mhhw?: number; msl?: number; hat?: number; lat?: number; minor?: number; moderate?: number; major?: number; record?: { v: number; on: string } }
export async function fetchMarks(id: string): Promise<Marks> {
  const key = `rip.m.${id}.cache`
  const old = await load<{ at: number; marks: Marks } | null>(key, null)
  if (old && Date.now() - old.at < 30 * DAY) return old.marks
  const r = await fetch(`${COOPS}/mdapi/prod/webapi/stations/${id}.json?expand=floodlevels,datums`)
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  type Raw = { floodlevels?: Record<string, number | string | null>; datums?: { datums?: { name: string; value: number }[] | null; HAT?: number; LAT?: number; max?: number; maxdate?: string } }
  const s = ((await r.json()) as { stations?: Raw[] }).stations?.[0]
  const zero = s?.datums?.datums?.find((d) => d.name === 'MLLW')?.value
  // Everything here is measured from the station's private zero, so without MLLW none of it can be placed.
  const at = (v: unknown) => (typeof v === 'number' && v !== 0 && zero !== undefined ? Math.round((v - zero) * 100) / 100 : undefined)
  const d = (n: string) => at(s?.datums?.datums?.find((x) => x.name === n)?.value)
  const f = s?.floodlevels ?? {}
  const max = at(s?.datums?.max)
  const marks: Marks = {
    mhhw: d('MHHW'),
    msl: d('MSL'),
    hat: at(s?.datums?.HAT),
    lat: at(s?.datums?.LAT),
    // The local forecast office's levels first; NOAA's own national estimate where it sets none.
    minor: at(f.nws_minor) ?? at(f.nos_minor),
    moderate: at(f.nws_moderate) ?? at(f.nos_moderate),
    major: at(f.nws_major) ?? at(f.nos_major),
    record: max !== undefined && s?.datums?.maxdate ? { v: max, on: s.datums.maxdate } : undefined,
  }
  save(key, { at: Date.now(), marks })
  return marks
}

// ---------- a year of highs and lows per station, kept on the device so it works out of signal ----------

export const YEAR_AHEAD = 370
interface TideStore { at: number; from: number; to: number; t: number[]; v: number[]; h: string }
const tideKey = (id: string) => `rip.t.${id}.cache`
const pack = (list: Tide[], from: number, to: number): TideStore => ({ at: Date.now(), from, to, t: list.map((x) => Math.round(x.t / 60e3)), v: list.map((x) => Math.round(x.v * 100)), h: list.map((x) => (x.hi ? 'H' : 'L')).join('') })
const unpack = (s: TideStore): Tide[] => s.t.map((t, i) => ({ t: t * 60e3, v: s.v[i] / 100, hi: s.h[i] === 'H' }))

export interface TideTable { list: Tide[]; to: number; at: number }
const mem = new Map<string, TideTable>()
const pending = new Map<string, Promise<TideTable>>()

export async function savedTides(id: string): Promise<TideTable | null> {
  const m = mem.get(id)
  if (m) return m
  const s = await load<TideStore | null>(tideKey(id), null)
  if (!s?.t?.length) return null
  const table = { list: unpack(s), to: s.to, at: s.at }
  mem.set(id, table)
  return table
}
const covers = (t: TideTable | null, days: number) => !!t && t.to > Date.now() + days * DAY && Date.now() - t.at < 30 * DAY

/** Highs and lows for at least `days` ahead: the saved copy if it reaches that far, else NOAA. */
export async function tides(id: string, days: number): Promise<TideTable> {
  const have = await savedTides(id)
  if (covers(have, days)) return have!
  const key = `${id}:${days}`
  const running = pending.get(key)
  if (running) return running
  const job = (async () => {
    // back far enough to fill the month so far
    const from = Date.now() - 33 * DAY
    const to = Date.now() + (days + 5) * DAY
    try {
      const list = await fetchTides(id, from, to)
      const table = { list, to, at: Date.now() }
      const cur = mem.get(id)
      if (!cur || cur.to <= to || Date.now() - cur.at > DAY) {
        mem.set(id, table)
        save(tideKey(id), pack(list, from, to))
      }
      return table
    } catch (e) {
      // no signal: an older copy that still covers the coming days beats nothing
      if (have && have.to > Date.now() + DAY) return have
      throw e
    }
  })().finally(() => pending.delete(key))
  pending.set(key, job)
  return job
}

// ---------- reading the tide ----------

/** Height at any moment: NOAA's curve where we have it, else a smooth line through the highs and lows. */
export function heightAt(t: number, list: Tide[], curve?: Point[] | null): number | null {
  if (curve?.length && t >= curve[0].t && t <= curve[curve.length - 1].t) {
    const i = lowerBound(curve, t)
    const b = curve[i]
    if (i === 0 || b.t === t) return b.v
    const a = curve[i - 1]
    if (b.t - a.t < 20 * 60e3) return a.v + ((b.v - a.v) * (t - a.t)) / (b.t - a.t)
  }
  const i = lowerBound(list, t)
  const b = list[i]
  if (!b) return null
  if (b.t === t) return b.v
  const a = list[i - 1]
  if (!a) return null
  return (a.v + b.v) / 2 + ((a.v - b.v) / 2) * Math.cos((Math.PI * (t - a.t)) / (b.t - a.t))
}
/** First index at or after t. */
export function lowerBound(list: { t: number }[], t: number) {
  let lo = 0
  let hi = list.length
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (list[m].t < t) lo = m + 1
    else hi = m
  }
  return lo
}
export const between = <T extends { t: number }>(list: T[], from: number, to: number) => list.slice(lowerBound(list, from), lowerBound(list, to))

export interface Now { v: number; rising: boolean; next: Tide; prev: Tide; after?: Tide; perHour: number }
export function tideNow(t: number, list: Tide[], curve?: Point[] | null): Now | null {
  const i = lowerBound(list, t + 1)
  const next = list[i]
  const prev = list[i - 1]
  const v = heightAt(t, list, curve)
  if (!next || !prev || v === null) return null
  const soon = heightAt(t + 10 * 60e3, list, curve) ?? v
  return { v, rising: next.hi, next, prev, after: list[i + 1], perHour: (soon - v) * 6 }
}

/** Stretches of time when `ok(height)` holds. Edges are found to the minute. */
export interface Window { from: number; to: number; best: Tide | null }
export function windows(list: Tide[], from: number, to: number, ok: (v: number) => boolean): Window[] {
  const out: Window[] = []
  const step = 10 * 60e3
  const at = (t: number) => {
    const v = heightAt(t, list)
    return v !== null && ok(v)
  }
  const edge = (a: number, b: number) => {
    const want = at(b)
    while (b - a > 60e3) {
      const m = (a + b) / 2
      if (at(m) === want) b = m
      else a = m
    }
    return Math.round(b / 60e3) * 60e3
  }
  let start: number | null = at(from) ? from : null
  for (let t = from + step; t <= to; t += step) {
    const now = at(t)
    if (now && start === null) start = edge(t - step, t)
    else if (!now && start !== null) {
      out.push({ from: start, to: edge(t - step, t), best: null })
      start = null
    }
  }
  if (start !== null) out.push({ from: start, to, best: null })
  for (const w of out) w.best = between(list, w.from, w.to)[0] ?? null
  return out
}

// ---------- tidal currents ----------

export interface Flow { t: number; kt: number; type: 'slack' | 'flood' | 'ebb' }
export interface FlowTable { list: Flow[]; floodDir?: number; ebbDir?: number; depth?: string }
export async function fetchFlow(id: string, days: number): Promise<FlowTable> {
  const j = await coops<{ current_predictions?: { cp?: { Type: string; Time: string; Velocity_Major: number | string; meanFloodDir?: number; meanEbbDir?: number; Depth?: string | null }[] } }>({ station: id, product: 'currents_predictions', interval: 'MAX_SLACK', begin_date: ymd(Date.now() - DAY), end_date: ymd(Date.now() + days * DAY) })
  const cp = j.current_predictions?.cp ?? []
  const list = cp.map((c): Flow => ({ t: utc(c.Time), kt: Number(c.Velocity_Major), type: c.Type === 'flood' || c.Type === 'ebb' ? c.Type : 'slack' })).filter((x) => Number.isFinite(x.kt) && Number.isFinite(x.t))
  if (!list.length) throw new NoaaError('NOAA has no current predictions for this station right now.')
  return { list, floodDir: cp[0]?.meanFloodDir, ebbDir: cp[0]?.meanEbbDir, depth: cp[0]?.Depth ?? undefined }
}
export const flowAt = (t: number, list: Flow[]) => heightAt(t, list.map((f) => ({ t: f.t, v: f.kt, hi: false })))

// ---------- National Weather Service ----------

const NWS = 'https://api.weather.gov'
/** Four decimals at most and no trailing zeros, or the service answers with a redirect. */
const spot = (at: { lat: number; lng: number }) => `${Number(at.lat.toFixed(4))},${Number(at.lng.toFixed(4))}`
type Series = { uom?: string; values?: { validTime: string; value: number | null }[] }
export interface Hour { t: number; temp?: number; wind?: number; gust?: number; dir?: number; wave?: number; period?: number; rain?: number; sky?: number; vis?: number }
export interface Marine { hours: Hour[]; office: string; at: number }

const spanMs = (d: string) => {
  const m = d.match(/P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/)
  return m ? Number(m[1] ?? 0) * DAY + Number(m[2] ?? 0) * HOUR + Number(m[3] ?? 0) * 60e3 : HOUR
}
/** The forecast grid holds runs of equal values ("until 5 PM: 12 km/h"); spread them over the hours. */
export async function fetchMarine(at: { lat: number; lng: number }): Promise<Marine> {
  const pt = await fetch(`${NWS}/points/${spot(at)}`)
  if (!pt.ok) throw new Error(pt.status === 404 ? 'The National Weather Service has no forecast for this spot.' : `HTTP ${pt.status}`)
  const url = ((await pt.json()) as { properties?: { forecastGridData?: string } }).properties?.forecastGridData
  if (!url) throw new Error('The National Weather Service has no forecast for this spot.')
  const r = await fetch(url)
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  const p = ((await r.json()) as { properties: Record<string, Series> & { gridId?: string } }).properties
  const start = Math.floor(Date.now() / HOUR) * HOUR
  const hours: Hour[] = Array.from({ length: 7 * 24 }, (_, i) => ({ t: start + i * HOUR }))
  const fill = (name: string, key: Exclude<keyof Hour, 't'>, conv: (v: number) => number) => {
    for (const x of p[name]?.values ?? []) {
      if (x.value === null) continue
      const [a, d] = x.validTime.split('/')
      const from = Date.parse(a)
      const to = from + spanMs(d ?? 'PT1H')
      for (let i = Math.max(0, Math.ceil((from - start) / HOUR)); i < hours.length && hours[i].t < to; i++) hours[i][key] = conv(x.value)
    }
  }
  fill('temperature', 'temp', (v) => (v * 9) / 5 + 32)
  fill('windSpeed', 'wind', (v) => v / 1.852)
  fill('windGust', 'gust', (v) => v / 1.852)
  fill('windDirection', 'dir', (v) => v)
  fill('waveHeight', 'wave', (v) => v * 3.28084)
  fill('wavePeriod', 'period', (v) => v)
  fill('probabilityOfPrecipitation', 'rain', (v) => v)
  fill('skyCover', 'sky', (v) => v)
  fill('visibility', 'vis', (v) => v / 1852)
  return { hours: hours.filter((h) => h.temp !== undefined || h.wind !== undefined), office: String(p.gridId ?? ''), at: Date.now() }
}

export interface Alert { id: string; event: string; severity: string; headline: string; text: string; until: string | null; water: boolean }
export async function fetchAlerts(at: { lat: number; lng: number }): Promise<Alert[]> {
  const r = await fetch(`${NWS}/alerts/active?point=${spot(at)}`)
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  type F = { id: string; properties: { event: string; severity: string; headline: string | null; description: string | null; instruction: string | null; ends: string | null; expires: string | null } }
  const j = (await r.json()) as { features?: F[] }
  return (j.features ?? [])
    .map(({ id, properties: p }) => ({
      id,
      event: p.event,
      severity: p.severity,
      headline: p.headline ?? p.event,
      text: [p.description, p.instruction].filter(Boolean).join('\n\n'),
      until: p.ends ?? p.expires,
      water: /flood|surge|marine|gale|storm|craft|rip|surf|beach|tsunami|seas|water|hurricane|tropical|spray/i.test(p.event),
    }))
    .sort((a, b) => Number(b.water) - Number(a.water))
}

// ---------- sun and moon, worked out on the device ----------

/** Minutes east of UTC in a time zone at a moment. */
export function offsetMin(tz: string, t: number) {
  const p = Object.fromEntries(parts(tz).formatToParts(t).map((x) => [x.type, x.value]))
  return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - t) / 60e3)
}
const fmtCache = new Map<string, Intl.DateTimeFormat>()
const parts = (tz: string) => {
  let f = fmtCache.get(tz)
  if (!f) fmtCache.set(tz, (f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })))
  return f
}
/** Midnight at the station, `add` days from the day holding t. */
export function dayStart(tz: string, t: number, add = 0) {
  const off = offsetMin(tz, t) * 60e3
  const utcMidnight = Math.floor((t + off) / DAY) * DAY + add * DAY
  const guess = utcMidnight - off
  return utcMidnight - offsetMin(tz, guess) * 60e3
}

export interface Sky { sunrise: number | null; sunset: number | null; dawn: number | null; dusk: number | null; moonrise: number | null; moonset: number | null; overhead: number | null; underfoot: number | null; phase: number; lit: number; upAllDay: boolean }
const skyMemo = new Map<string, Sky>()
export function sky(s: { lat: number; lng: number; tz: string }, t: number): Sky {
  const midnight = dayStart(s.tz, t)
  const key = `${s.lat},${s.lng},${midnight}`
  const hit = skyMemo.get(key)
  if (hit) return hit
  const noon = new Date(midnight + 12 * HOUR)
  const off = offsetMin(s.tz, noon.getTime())
  const sun = SunCalc.getTimes(noon, s.lat, s.lng, 0, off)
  const moon = SunCalc.getMoonTimes(noon, s.lat, s.lng, off)
  const ill = SunCalc.getMoonIllumination(noon)
  const ms = (d: Date | null | undefined) => (d ? d.getTime() : null)
  const v: Sky = { sunrise: ms(sun.sunrise), sunset: ms(sun.sunset), dawn: ms(sun.dawn), dusk: ms(sun.dusk), moonrise: ms(moon.rise), moonset: ms(moon.set), overhead: ms(moon.transit), underfoot: ms(moon.lowerTransit), phase: ill.phase, lit: ill.fraction, upAllDay: !!sun.alwaysUp }
  if (skyMemo.size > 900) skyMemo.clear()
  skyMemo.set(key, v)
  return v
}
export const isDay = (s: { lat: number; lng: number }, t: number) => SunCalc.getPosition(new Date(t), s.lat, s.lng).altitude > -0.8
export const sunAltitude = (s: { lat: number; lng: number }, t: number) => SunCalc.getPosition(new Date(t), s.lat, s.lng).altitude
export const moonAltitude = (s: { lat: number; lng: number }, t: number) => SunCalc.getMoonPosition(new Date(t), s.lat, s.lng).altitude
export function phaseName(p: number) {
  return p < 0.02 || p > 0.98 ? 'New moon' : p < 0.23 ? 'Waxing crescent' : p < 0.27 ? 'First quarter' : p < 0.48 ? 'Waxing gibbous' : p < 0.52 ? 'Full moon' : p < 0.73 ? 'Waning gibbous' : p < 0.77 ? 'Last quarter' : 'Waning crescent'
}

// ---------- calendars ----------

const CAL_BASE = 'raw.githubusercontent.com/boxoJoe/knicks-tape/tide-calendars/'
export const calendarUrl = (id: string) => `https://${CAL_BASE}${id}.ics`
export const webcalUrl = (id: string) => `webcal://${CAL_BASE}${id}.ics`
