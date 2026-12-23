// How Riptide writes times, heights and bearings. Times are always the station's local time.
import { DAY, dayStart, type Station } from '../../data/riptide'
import type { Units } from '../../data/riptide-state'

const memo = new Map<string, Intl.DateTimeFormat>()
const f = (tz: string, o: Intl.DateTimeFormatOptions) => {
  const k = tz + JSON.stringify(o)
  let x = memo.get(k)
  if (!x) memo.set(k, (x = new Intl.DateTimeFormat('en-US', { timeZone: tz, ...o })))
  return x
}
type At = Pick<Station, 'tz'>
export const clock = (s: At, t: number) => f(s.tz, { hour: 'numeric', minute: '2-digit' }).format(t)
/** "7:12a" for tight spots */
export const clockShort = (s: At, t: number) => clock(s, t).replace(/\s?([AP])M/i, (_, a: string) => a.toLowerCase())
export const hourOf = (s: At, t: number) => f(s.tz, { hour: 'numeric' }).format(t).replace(/\s?([AP])M/i, (_, a: string) => a.toLowerCase())
export const weekday = (s: At, t: number, long = false) => f(s.tz, { weekday: long ? 'long' : 'short' }).format(t)
export const monthDay = (s: At, t: number) => f(s.tz, { month: 'short', day: 'numeric' }).format(t)
export const monthName = (s: At, t: number) => f(s.tz, { month: 'long', year: 'numeric' }).format(t)
export const dayNum = (s: At, t: number) => f(s.tz, { day: 'numeric' }).format(t)
export const zoneName = (s: At, t: number) => f(s.tz, { timeZoneName: 'short', hour: 'numeric' }).formatToParts(t).find((p) => p.type === 'timeZoneName')?.value ?? ''
export const dayDiff = (s: At, t: number, now: number) => Math.round((dayStart(s.tz, t) - dayStart(s.tz, now)) / DAY)
export function dayLabel(s: At, t: number, now: number) {
  const d = dayDiff(s, t, now)
  return d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d === -1 ? 'Yesterday' : `${weekday(s, t)}, ${monthDay(s, t)}`
}

export const conv = (ft: number, u: Units) => (u === 'm' ? ft * 0.3048 : ft)
export const num = (ft: number, u: Units, digits = u === 'm' ? 2 : 1) => {
  const v = conv(ft, u).toFixed(digits)
  return (Number(v) === 0 ? (0).toFixed(digits) : v).replace('-', '−')
}
export const height = (ft: number, u: Units) => `${num(ft, u)} ${u}`
export const signed = (ft: number, u: Units) => `${Number(num(ft, u).replace('−', '-')) > 0 ? '+' : ''}${height(ft, u)}`

/** "3h 12m", "12 min" */
export function until(ms: number) {
  const m = Math.max(0, Math.round(ms / 60e3))
  const h = Math.floor(m / 60)
  return h >= 48 ? `${Math.floor(h / 24)} days` : h ? `${h}h ${m % 60}m` : `${m} min`
}
const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
export const compass = (deg: number) => POINTS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16]
export const distance = (mi: number) => (mi < 10 ? `${mi.toFixed(1)} mi` : `${Math.round(mi)} mi`)
