// The Byte's top line: what a chip-hour and a million tokens cost, what is broken, and what to
// patch. Named things and moves, not counts. A reading with nothing behind it is left out.
import { chipName, tokenGauge, type ByteData, type Chip, type ServiceStatus } from './byte.ts'

export interface ByteReading { id: 'chip' | 'tokens' | 'down' | 'patch' | 'spot'; label: string; value: string; note: string; to: 'byte-compute' | 'byte-outages' | 'byte-security' }

export const usd = (n: number) => `$${n < 1 ? n.toFixed(n < 0.1 ? 3 : 2) : n >= 100 ? Math.round(n).toLocaleString() : n.toFixed(2)}`
const DAY = 864e5
const day = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' })

/** The latest price against the one from about `weeks` ago, from the weekly record. */
export function chipMove(c: Chip | undefined, weeks: number): { pct: number; from: string } | null {
  if (!c?.od || c.weeks.length < 2) return null
  const now = c.weeks.at(-1)!
  const target = new Date(now.w).getTime() - weeks * 7 * DAY
  const was = c.weeks.filter((w) => w.od && w !== now).sort((a, b) => Math.abs(new Date(a.w).getTime() - target) - Math.abs(new Date(b.w).getTime() - target))[0]
  if (!was?.od || Math.abs(new Date(was.w).getTime() - target) > Math.max(5, weeks) * DAY) return null
  return { pct: ((now.od ?? c.od) / was.od - 1) * 100, from: was.w }
}
export const moveText = (pct: number) => (Math.abs(pct) < 0.5 ? 'flat' : `${pct > 0 ? '▲' : '▼'} ${Math.abs(pct).toFixed(Math.abs(pct) < 10 ? 1 : 0)}%`)

/** A day's reading against the one nearest `days` earlier, once the record is that long. */
export function logMove(log: [string, number][], days: number): number | null {
  const now = log.at(-1)
  if (!now) return null
  const target = new Date(now[0]).getTime() - days * DAY
  const was = [...log].reverse().find(([d]) => new Date(d).getTime() <= target)
  return was && was[1] ? (now[1] / was[1] - 1) * 100 : null
}

const RANK = { critical: 0, major: 1, minor: 2, maintenance: 3, ok: 4 }
const newest = (s: ServiceStatus) => Math.max(0, ...s.incidents.map((i) => (i.since ? new Date(i.since).getTime() : 0)))
/** Services reporting trouble, worst first, then the one with the newest incident. A page not read for six hours says nothing about now. */
export const troubled = (list: ServiceStatus[], now = Date.now()) =>
  list.filter((s) => RANK[s.level] < 3 && now - new Date(s.at).getTime() < 6 * 3600e3).sort((a, b) => RANK[a.level] - RANK[b.level] || newest(b) - newest(a))

export function byteTopLine(b: ByteData, chip: string, now = Date.now()): ByteReading[] {
  const out: ByteReading[] = []
  const c = b.chips.list.find((x) => x.slug === chip) ?? b.chips.list[0]
  if (c?.od) {
    const m = chipMove(c, 4)
    out.push({ id: 'chip', label: `${chipName(c.slug)} per hour`, value: usd(c.od), note: m ? `${moveText(m.pct)} in a month` : `week of ${day(c.weeks.at(-1)!.w)}`, to: 'byte-compute' })
  }
  const g = tokenGauge(b.models.list)
  if (g) {
    const m = logMove(b.models.daily, 7)
    out.push({ id: 'tokens', label: 'Million tokens', value: usd(g), note: m === null ? '20 most used models' : `${moveText(m)} in a week`, to: 'byte-compute' })
  }
  // Companies leave small incidents open for weeks. Only a serious one or a new one leads the page.
  const bad = troubled(b.status, now).filter((s) => s.level !== 'minor' || now - newest(s) < 2 * DAY)
  if (bad.length) out.push({ id: 'down', label: bad[0].level === 'minor' ? 'Having trouble' : 'Down now', value: bad[0].name.replace(/^(Amazon|Microsoft|Google) /, ''), note: bad.length > 1 ? `also ${bad[1].name}${bad.length > 2 ? ', more' : ''}` : bad[0].text, to: 'byte-outages' })
  const hole = b.exploits.list[0]
  if (hole && now - new Date(hole.added).getTime() < 14 * DAY) out.push({ id: 'patch', label: 'Patch now', value: hole.vendor, note: `${hole.product} · due ${day(hole.due)}`, to: 'byte-security' })
  // Until the market price is read, the best offer on a cloud's own list.
  if (out.length < 4) {
    const low = b.clouds.list.filter((x) => x.chip === 'nvidia-h100' && x.od).sort((x, y) => x.od! - y.od!)[0]
    if (low) out.push({ id: 'spot', label: 'Cheapest H100', value: usd(low.od!), note: 'an hour, cloud list price', to: 'byte-compute' })
  }
  return out
}
