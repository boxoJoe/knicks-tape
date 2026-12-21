// Small charts shared by the sports apps: a season at a glance and a standings race.
// Drawn from the schedule and standings already on file.
import { useLayoutEffect, useRef, useState } from 'react'

function useBox<T extends HTMLElement>(fallback = 340) {
  const ref = useRef<T>(null)
  const [w, setW] = useState(fallback)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => el.clientWidth && setW(el.clientWidth)
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

export interface SeasonGame {
  id: string
  /** Points or runs won by; negative for a loss. Missing until played. */
  margin?: number
  /** "vs BOS", "@ MIA" */
  opp: string
  when: string // ISO
}

/** Every game of a season as one bar: up for a win, down for a loss, taller for a bigger margin. Tap a bar to jump to the game. */
export function SeasonStrip({ games, nextId, jump, unit = 'by' }: { games: SeasonGame[]; nextId?: string; jump?: (id: string) => void; unit?: string }) {
  const played = games.filter((g) => g.margin !== undefined)
  if (played.length < 3) return null
  const cap = Math.max(...played.map((g) => Math.abs(g.margin!)), 1)
  const h = (m: number) => `${Math.max(10, Math.sqrt(Math.abs(m) / cap) * 100)}%`
  const best = played.reduce((a, b) => (b.margin! > a.margin! ? b : a))
  const worst = played.reduce((a, b) => (b.margin! < a.margin! ? b : a))
  let run = 0
  let long = 0
  for (const g of played) long = Math.max(long, (run = g.margin! > 0 ? run + 1 : 0))
  // A month tick under the first game of each month.
  const months = games.map((g, i) => {
    const m = new Date(g.when).getMonth()
    return i === 0 || new Date(games[i - 1].when).getMonth() !== m ? new Date(g.when).toLocaleDateString([], { month: 'short' }) : ''
  })
  const gap = games.length > 100 ? 0 : games.length < 30 ? 4 : 1
  return (
    <figure className={`season${games.length > 100 ? ' many' : ''}`}>
      <div className="season-c" style={{ gap }}>
        {games.map((g, i) => (
          <button
            key={g.id}
            className={`season-g${g.margin === undefined ? ' f' : g.margin > 0 ? ' w' : g.margin < 0 ? ' l' : ' t'}${g.id === nextId ? ' nx' : ''}`}
            onClick={() => jump?.(g.id)}
            tabIndex={-1}
            aria-label={`${g.opp}${g.margin === undefined ? '' : g.margin > 0 ? ` won by ${g.margin}` : ` lost by ${-g.margin}`}`}
            title={`${new Date(g.when).toLocaleDateString([], { month: 'short', day: 'numeric' })} ${g.opp}${g.margin === undefined ? '' : ` ${g.margin > 0 ? '+' : ''}${g.margin}`}`}
          >
            <span className="up">{g.margin !== undefined && g.margin > 0 && <i style={{ height: h(g.margin) }} />}</span>
            <span className="dn">{g.margin !== undefined && g.margin < 0 && <i style={{ height: h(g.margin) }} />}</span>
            {months[i] && <small>{months[i]}</small>}
          </button>
        ))}
      </div>
      <figcaption>
        {best.margin! > 0 && (
          <span>
            Biggest win <b className="pos">{unit} {best.margin}</b> {best.opp}
          </span>
        )}
        {worst.margin! < 0 && (
          <span>
            Worst loss <b className="neg">{unit} {-worst.margin!}</b> {worst.opp}
          </span>
        )}
        {long > 1 && (
          <span>
            Longest win streak <b>{long}</b>
          </span>
        )}
      </figcaption>
    </figure>
  )
}

export interface RaceTeam {
  id: string
  label: string
  pct: number // 0..1
  me?: boolean
  color?: string
  /** Inside the playoff places right now. */
  in?: boolean
}

/** Teams placed by winning percentage, so bunches and gaps show. Ties stack. */
export function RaceStrip({ rows, title }: { rows: RaceTeam[]; title?: string }) {
  const [ref, w] = useBox<HTMLDivElement>()
  if (rows.length < 4) return null
  const list = [...rows].sort((a, b) => a.pct - b.pct)
  const lo = Math.max(0, Math.floor(list[0].pct * 10) / 10)
  const hi = Math.min(1, Math.ceil(list.at(-1)!.pct * 10) / 10)
  const pill = 35
  const x = (p: number) => (hi === lo ? 0 : ((p - lo) / (hi - lo)) * (w - pill))
  const lanes: number[] = []
  const placed = list.map((r) => {
    const at = x(r.pct)
    let lane = lanes.findIndex((end) => end + 2 <= at)
    if (lane < 0) lane = lanes.push(0) - 1
    lanes[lane] = at + pill
    return { r, at, lane }
  })
  const ticks: number[] = []
  for (let t = lo; t <= hi + 0.001; t += hi - lo > 0.55 ? 0.2 : 0.1) ticks.push(Math.round(t * 10) / 10)
  return (
    <figure className="race">
      {title && <figcaption>{title}</figcaption>}
      <div ref={ref} className="race-c" style={{ height: lanes.length * 21 + 20 }} role="img" aria-label={`Winning percentage: ${[...list].reverse().map((r) => `${r.label} ${r.pct.toFixed(3).replace(/^0/, '')}`).join(', ')}`}>
        {ticks.map((t) => (
          <span key={t} className="race-x" style={{ left: x(t) + pill / 2 }}>
            <small>{t.toFixed(3).replace(/^0/, '')}</small>
          </span>
        ))}
        {placed.map(({ r, at, lane }) => (
          <b key={r.id} className={`race-t${r.me ? ' me' : ''}${r.in ? ' in' : ''}`} style={{ left: at, bottom: 20 + lane * 21, width: pill, ...(r.color ? { background: r.color, color: '#fff' } : {}) }} title={`${r.label} ${r.pct.toFixed(3).replace(/^0/, '')}`}>
            {r.label}
          </b>
        ))}
      </div>
    </figure>
  )
}
