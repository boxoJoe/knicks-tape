// Dates and times as text. The browser builds a formatter from scratch every time
// toLocaleDateString is called, which is slow in lists of hundreds of dates, so each
// kind is built once here and reused.
type Opts = Intl.DateTimeFormatOptions

const made = new Map<string, Intl.DateTimeFormat>()
const formatter = (locale: string | undefined, o: Opts) => {
  const k = `${locale}|${JSON.stringify(o)}`
  let f = made.get(k)
  if (!f) made.set(k, (f = new Intl.DateTimeFormat(locale, o)))
  return f
}

// A formatter keeps the time zone it was made in. When the phone lands in another one, start over.
const [WINTER, SUMMER] = [new Date(Date.UTC(2026, 0, 1)), new Date(Date.UTC(2026, 6, 1))]
let zone = ''
function here(o: Opts) {
  const now = `${WINTER.getTimezoneOffset()},${SUMMER.getTimezoneOffset()}`
  if (now !== zone) {
    zone = now
    made.clear()
  }
  return formatter(undefined, o)
}

/** A date in the reader's own language and time zone. `o` names the parts wanted: { month: 'short', day: 'numeric' }. */
export function dateText(d: Date | string | number, o: Opts): string {
  const t = new Date(d)
  return Number.isNaN(t.getTime()) ? 'Invalid Date' : here(o).format(t)
}
const CLOCK: Opts = { hour: 'numeric', minute: '2-digit' }
/** "7:30 PM" */
export const clockText = (d: Date | string | number) => dateText(d, CLOCK)

/** A reusable formatter for one named time zone, whatever the phone is set to. */
export const zoneFormat = (locale: string, timeZone: string, o: Opts) => formatter(locale, { timeZone, ...o })
const YMD: Opts = { year: 'numeric', month: '2-digit', day: '2-digit' }
/** "2026-12-23": the calendar day in a time zone. */
export const zoneDay = (timeZone: string, at: Date | number) => zoneFormat('en-CA', timeZone, YMD).format(at)
