// The field at a glance: how many players sit on each score, and which round played easiest.
// Counted from the leaderboard itself, so it works for every tour and any past event.
import type { GolfEvent, GolfPlayer } from '../../data/golf'

const par = (s: string) => (s === 'E' ? 0 : Number(s.replace('+', '')))
const text = (n: number) => (n === 0 ? 'E' : n > 0 ? `+${n}` : String(n))
const last = (n: string) => n.split(' ').slice(1).join(' ') || n

export function BoardInsights({ board, ev }: { board: GolfPlayer[]; ev: GolfEvent }) {
  const field = board.filter((p) => !p.out && p.toPar && Number.isFinite(par(p.toPar)))
  if (field.length < 10) return null
  const at = new Map<number, number>()
  for (const p of field) at.set(par(p.toPar), (at.get(par(p.toPar)) ?? 0) + 1)
  const lo = Math.min(...at.keys())
  // A long tail of high scores folds into the last bar.
  const hi = Math.min(Math.max(...at.keys()), lo + 27)
  const bars = Array.from({ length: hi - lo + 1 }, (_, i) => {
    const s = lo + i
    return { s, n: s === hi ? field.filter((p) => par(p.toPar) >= hi).length : at.get(s) ?? 0 }
  })
  const top = Math.max(...bars.map((b) => b.n))
  const label = (s: number) => s === lo || s === 0 || s === hi
  const done = Array.from({ length: ev.rounds ?? 4 }, (_, r) => {
    const got = board.filter((p) => (p.rounds[r] ?? 0) > 50)
    if (got.length < 10) return null
    const low = got.reduce((a, b) => (b.rounds[r]! < a.rounds[r]! ? b : a))
    return { r: r + 1, avg: got.reduce((a, p) => a + p.rounds[r]!, 0) / got.length, low: low.rounds[r]!, who: got.filter((p) => p.rounds[r] === low.rounds[r]) }
  }).filter((x) => x !== null)
  const under = field.filter((p) => par(p.toPar) < 0).length
  return (
    <aside className="golf-ins">
      <figure>
        <figcaption>
          <b>{under}</b> of {field.length} under par
        </figcaption>
        <div className="ins-bars" role="img" aria-label={`Players on each score, from ${text(lo)} to ${text(hi)}`}>
          {bars.map((b) => (
            <span key={b.s} title={`${b.n} at ${text(b.s)}${b.s === hi ? ' or worse' : ''}`}>
              <i className={b.s < 0 ? 'u' : b.s > 0 ? 'o' : 'e'} style={{ height: `${(b.n / top) * 100}%` }} />
              {label(b.s) && <small>{text(b.s)}</small>}
            </span>
          ))}
        </div>
      </figure>
      {done.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Round</th>
              <th>Average</th>
              <th className="l">Low round</th>
            </tr>
          </thead>
          <tbody>
            {done.map((d) => (
              <tr key={d.r}>
                <td>{d.r}</td>
                <td>{d.avg.toFixed(1)}</td>
                <td className="l">
                  <b>{d.low}</b> {d.who.length > 2 ? `${d.who.length} players` : d.who.map((p) => last(p.name)).join(', ')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </aside>
  )
}
