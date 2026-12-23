// iCalendar files: the tide calendars published for every station
// (scripts/riptide-calendars.ts) and one-off events added from the app.
// Times are UTC, so a phone shows them in its own time zone.

export interface CalEvent { uid: string; start: number; title: string; minutes?: number; notes?: string; place?: string }

const stampUtc = (t: number) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1')
/** Lines over 75 bytes must be folded (RFC 5545 3.1). */
const fold = (line: string) => {
  const enc = new TextEncoder()
  if (enc.encode(line).length <= 75) return line
  let out = ''
  let n = 0
  for (const ch of line) {
    const b = enc.encode(ch).length
    if (n + b > 73) {
      out += '\r\n '
      n = 1
    }
    out += ch
    n += b
  }
  return out
}

export function icsFile(name: string, about: string, events: CalEvent[], made: number): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Riptide//Tides//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(name)}`,
    `NAME:${esc(name)}`,
    `X-WR-CALDESC:${esc(about)}`,
    'REFRESH-INTERVAL;VALUE=DURATION:P1D',
    'X-PUBLISHED-TTL:P1D',
    'COLOR:teal',
    'X-APPLE-CALENDAR-COLOR:#0B8F86',
  ]
  const at = stampUtc(made)
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${at}`, `DTSTART:${stampUtc(e.start)}`, `DURATION:PT${e.minutes ?? 15}M`, `SUMMARY:${esc(e.title)}`)
    if (e.place) lines.push(`LOCATION:${esc(e.place)}`)
    if (e.notes) lines.push(`DESCRIPTION:${esc(e.notes)}`)
    lines.push('TRANSP:TRANSPARENT', 'END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}

/** "High tide 5.7 ft", "Low tide -0.5 ft" */
export const tideTitle = (hi: boolean, ft: number) => `${hi ? '▲ High' : '▼ Low'} tide ${(Math.abs(ft) < 0.05 ? 0 : ft).toFixed(1).replace('-', '−')} ft`

export const tideEvents = (id: string, list: { t: number; v: number; hi: boolean }[]): CalEvent[] =>
  list.map((x) => ({ uid: `${id}-${x.hi ? 'H' : 'L'}${Math.round(x.t / 60e3)}@riptide`, start: x.t, title: tideTitle(x.hi, x.v) }))
