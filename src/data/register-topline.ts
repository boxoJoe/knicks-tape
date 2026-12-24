// The Register's top line: the few readings under the masthead that tell a reader something
// at a glance. Stocks, whatever danger is live right now, the next date on the calendar, then
// oil and borrowing costs. A reading with nothing behind it is left out, and the next one moves up.
import type { Quote, RegisterData } from './register'

export interface TopReading {
  id: 'stocks' | 'danger' | 'next' | 'oil' | 'rate'
  label: string
  value: string
  note: string
  dir?: 'up' | 'down'
  /** where a tap goes */
  to: 'economy' | 'hazards' | 'elections'
}

const DAY = 864e5
const day = (d: Date | string, o: Intl.DateTimeFormatOptions) => new Date(d).toLocaleDateString([], o)
const localYmd = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** These are daily closes, so say which day's: "Wed close", or the date once it is about a week old. */
const close = (q: Quote, now: number) => `${day(q.asOf, now - new Date(q.asOf).getTime() < 6 * DAY ? { weekday: 'short' } : { month: 'short', day: 'numeric' })} close`
const signed = (n: number, digits: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits)}`

// The Weather Service's "extreme" events, worst first; anything else extreme comes after.
const WX_RANK = [/tsunami/i, /tornado/i, /hurricane|typhoon/i, /storm surge/i, /extreme wind/i, /flash flood/i, /blizzard|ice storm/i]
const wxRank = (event: string) => {
  const i = WX_RANK.findIndex((re) => re.test(event))
  return i < 0 ? WX_RANK.length : i
}

/** The most serious thing happening now, or null when nothing reaches the bar. */
function danger(reg: RegisterData, now: number): TopReading | null {
  const since = (iso: string) => now - new Date(iso).getTime()
  const base = { id: 'danger', label: 'Danger now', to: 'hazards' } as const
  const quake = reg.quakes.filter((q) => since(q.time) < DAY && (q.mag >= 6.5 || q.alert === 'orange' || q.alert === 'red')).sort((a, b) => b.mag - a.mag)[0]
  if (quake) return { ...base, value: `M${quake.mag.toFixed(1)} quake`, note: quake.place.replace(/^\d+ km [NSEW]+ of /, 'Near ') }
  const red = reg.disasters.filter((d) => d.level === 'Red' && since(d.date) < 3 * DAY).sort((a, b) => b.date.localeCompare(a.date))[0]
  if (red) return { ...base, value: red.kind, note: red.country || 'Red alert' }
  const live = reg.alerts
    .filter((a) => a.severity === 'Extreme' && (!a.onset || new Date(a.onset).getTime() <= now) && (!a.ends || new Date(a.ends).getTime() > now))
    .sort((a, b) => wxRank(a.event) - wxRank(b.event))
  if (!live.length) return null
  return { ...base, value: live[0].event.replace(/ (Warning|Emergency)$/, ''), note: live[0].area.split(';')[0].trim() }
}

/** The next election or major economic report. */
function nextUp(reg: RegisterData, now: number): TopReading | null {
  const today = localYmd(now)
  const reports = (reg.econCalendar ?? [])
    .filter((e) => new Date(e.date).getTime() > now)
    .map((e) => ({ ymd: localYmd(new Date(e.date).getTime()), what: e.label, to: 'economy' as const }))
  // U.S. rows are lifted from articles and include dates that are not votes, so only the election days we set ourselves count.
  const votes = reg.elections
    .filter((e) => e.date.length === 10 && e.date >= today && e.country && (!e.us || e.country === 'United States'))
    .map((e) => ({ ymd: e.date, what: e.us ? 'U.S. Election Day' : `${e.country} votes`, to: 'elections' as const }))
  const n = [...reports, ...votes].sort((a, b) => a.ymd.localeCompare(b.ymd))[0]
  if (!n) return null
  return { id: 'next', label: 'Next up', value: n.ymd === today ? 'Today' : day(`${n.ymd}T12:00:00`, { month: 'short', day: 'numeric' }), note: n.what, to: n.to }
}

/** A closing level: its day's move joined to the day it closed. */
const reading = (q: Quote | undefined, now: number, make: (q: Quote, when: string) => TopReading) => (q ? make(q, close(q, now)) : null)

export function topLine(reg: RegisterData, now = Date.now()): TopReading[] {
  const quote = (id: string) => reg.quotes?.find((q) => q.id === id)
  const spx = quote('spx')
  const list = [
    reading(spx?.pct === undefined ? undefined : spx, now, (q, when) => {
      const p = q.pct ?? 0
      return { id: 'stocks', label: 'S&P 500', value: `${signed(p, 1)}%`, note: `${Math.round(q.value).toLocaleString()} · ${when}`, dir: p > 0 ? 'up' : p < 0 ? 'down' : undefined, to: 'economy' }
    }),
    danger(reg, now),
    nextUp(reg, now),
    reading(quote('wti'), now, (q, when) => ({ id: 'oil', label: 'Oil', value: `$${q.value.toFixed(2)}`, note: `${q.pct === undefined ? '' : `${signed(q.pct, 1)}% · `}${when}`, to: 'economy' })),
    reading(quote('us10'), now, (q, when) => ({ id: 'rate', label: '10-yr yield', value: `${q.value.toFixed(2)}%`, note: `${q.change === undefined ? '' : `${signed(q.change, 2)} · `}${when}`, to: 'economy' })),
  ]
  return list.filter((r): r is TopReading => r !== null)
}
