// Shared pieces of The Byte: masthead art, the price chart, filing helpers.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { BITS } from '../../components/ByteMark'
import type { Story, StoryTag } from '../../data/types'
import { dateText } from '../../lib/dates'
import { useRegisterStories } from '../register/parts'

export { usd } from '../../data/byte-topline'

export type ByteDesk = 'all' | StoryTag
export const BYTE_DESKS: { id: ByteDesk; label: string }[] = [
  { id: 'all', label: 'Top' },
  { id: 'breaking', label: 'Breaking' },
  { id: 'ai', label: 'AI' },
  { id: 'chips', label: 'Chips & data centers' },
  { id: 'security', label: 'Security' },
  { id: 'policy', label: 'Law & policy' },
  { id: 'bigtech', label: 'Big tech' },
  { id: 'startups', label: 'Deals & layoffs' },
  { id: 'science', label: 'Science & space' },
  { id: 'software', label: 'Software' },
  { id: 'gadgets', label: 'Gadgets' },
  { id: 'feature', label: 'Long reads' },
  { id: 'company', label: 'From the companies' },
]
export const BYTE_TONE: Partial<Record<StoryTag, string>> = Object.fromEntries(BYTE_DESKS.map((d) => [d.id, 'var(--byte-bar)']))

/** Masthead art: "THE BYTE" in ASCII, one column of eight bits a letter, repeated across the page. */
export function ByteArt() {
  const letters = 'THE BYTE THE BYTE THE BYTE THE BYTE '.split('')
  return (
    <svg className="byte-art" viewBox="0 0 864 192" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      {letters.map((ch, x) => BITS(ch).map((on, y) => (on ? <rect key={`${x}-${y}`} x={x * 24 + 3} y={y * 24 + 3} width="18" height="18" rx="4" className={x % 9 === 4 ? 'hot' : undefined} /> : <rect key={`${x}-${y}`} x={x * 24 + 10} y={y * 24 + 10} width="4" height="4" rx="2" />)))}
    </svg>
  )
}

export function useWidth<T extends HTMLElement>(fallback = 360) {
  const ref = useRef<T>(null)
  const [w, setW] = useState(fallback)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => e.contentRect.width > 0 && setW(Math.round(e.contentRect.width)))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

export interface Line { label: string; color: string; pts: [string, number][] }
const at = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00` : d).getTime()
const short = (d: string | number, year?: boolean) => dateText(typeof d === 'number' ? d : at(d), year ? { month: 'short', year: '2-digit' } : { month: 'short', day: 'numeric' })

/** Prices over time: thin lines named at their ends, a reading that follows the finger, and the same numbers as a table. */
export function PriceLines({ lines, label, fmt, height = 210 }: { lines: Line[]; label: string; fmt: (n: number) => string; height?: number }) {
  const [box, W] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const [table, setTable] = useState(false)
  const live = lines.filter((l) => l.pts.length > 1)
  const days = useMemo(() => [...new Set(live.flatMap((l) => l.pts.map(([d]) => d)))].sort(), [live])
  if (days.length < 2) return <div ref={box}><p className="empty sm">The record starts here: the line appears after a second reading.</p></div>
  const pad = { l: 40, r: 84, t: 12, b: 24 }
  const all = live.flatMap((l) => l.pts.map(([, v]) => v))
  const raw = (Math.max(...all) - Math.min(...all) || 1) / 3
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!
  const lo = Math.max(0, Math.floor(Math.min(...all) / step) * step)
  const hi = Math.ceil(Math.max(...all) / step + 0.001) * step
  const [t0, t1] = [at(days[0]), at(days.at(-1)!)]
  const x = (d: string | number) => pad.l + (((typeof d === 'number' ? d : at(d)) - t0) / (t1 - t0)) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (height - pad.t - pad.b)
  const ticks: number[] = []
  for (let v = lo; v <= hi + step / 100; v += step) ticks.push(v)
  const long = t1 - t0 > 200 * 864e5
  const nMarks = Math.max(2, Math.min(5, Math.floor((W - pad.l - pad.r) / 80)))
  const marks = Array.from({ length: nMarks }, (_, i) => t0 + ((t1 - t0) * i) / (nMarks - 1))
  // Names at the line ends, nudged apart so none sits on another.
  const ends = live.map((l) => ({ l, y: y(l.pts.at(-1)![1]) })).sort((a, b) => a.y - b.y)
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 26) ends[i].y = ends[i - 1].y + 26
  const over = (ends.at(-1)?.y ?? 0) - (height - pad.b)
  if (over > 0) for (const e of ends) e.y -= over
  const d = hover === null ? null : days[hover]
  const find = (clientX: number, el: Element) => {
    const px = clientX - el.getBoundingClientRect().left
    let best = 0
    days.forEach((day, i) => Math.abs(x(day) - px) < Math.abs(x(days[best]) - px) && (best = i))
    setHover(best)
  }
  return (
    <div className="byte-chart" ref={box}>
      <div className="byte-chart-top">
        <p className="byte-legend">
          {live.map((l) => (
            <span key={l.label}>
              <i style={{ background: l.color }} />
              {l.label}
            </span>
          ))}
        </p>
        <button className="reg-more" onClick={() => setTable(!table)}>{table ? 'Chart' : 'Table'}</button>
      </div>
      {table ? (
        <div className="byte-table-box">
          <table className="byte-table">
            <thead><tr><th>Date</th>{live.map((l) => <th key={l.label}>{l.label}</th>)}</tr></thead>
            <tbody>{[...days].reverse().map((day) => <tr key={day}><td>{short(day)}</td>{live.map((l) => { const v = l.pts.find((p) => p[0] === day)?.[1]; return <td key={l.label}>{v === undefined ? '' : fmt(v)}</td> })}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div className="byte-plot">
          <svg width={W} height={height} role="img" aria-label={`${label}. ${live.map((l) => `${l.label} ${fmt(l.pts.at(-1)![1])}`).join(', ')}`} onPointerMove={(e) => find(e.clientX, e.currentTarget)} onPointerDown={(e) => find(e.clientX, e.currentTarget)} onPointerLeave={() => setHover(null)}>
            {ticks.map((v) => (
              <g key={v}>
                <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="byte-gridline" />
                <text x={pad.l - 6} y={y(v) + 4} textAnchor="end">{fmt(v).replace(/\.00$/, '')}</text>
              </g>
            ))}
            {marks.map((m, i) => <text key={m} x={x(m)} y={height - 6} textAnchor={i ? 'middle' : 'start'}>{short(m, long)}</text>)}
            {d && <line x1={x(d)} x2={x(d)} y1={pad.t} y2={height - pad.b} className="byte-cross" />}
            {live.map((l) => (
              <g key={l.label}>
                <path d={l.pts.map(([day, v], i) => `${i ? 'L' : 'M'}${x(day).toFixed(1)} ${y(v).toFixed(1)}`).join('')} fill="none" stroke={l.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
                {(() => {
                  const p = d ? l.pts.find((q) => q[0] === d) : l.pts.at(-1)
                  return p && <circle cx={x(p[0])} cy={y(p[1])} r="4.5" fill={l.color} className="byte-dot" />
                })()}
              </g>
            ))}
            {ends.map(({ l, y: ey }) => (
              <text key={l.label} x={W - pad.r + 10} y={ey} className="byte-end">
                <tspan className="v">{fmt(l.pts.at(-1)![1])}</tspan>
                <tspan x={W - pad.r + 10} dy="12">{l.label}</tspan>
              </text>
            ))}
          </svg>
          {d && (
            <div className="byte-tip" style={x(d) > W / 2 ? { right: W - x(d) + 10 } : { left: x(d) + 10 }}>
              <b>{dateText(at(d), { month: 'short', day: 'numeric', year: 'numeric' })}</b>
              {live.map((l) => {
                const p = l.pts.find((q) => q[0] === d)
                return p && <span key={l.label}><i style={{ background: l.color }} />{l.label} <strong>{fmt(p[1])}</strong></span>
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** Where a block's numbers come from, and how old they are. */
export const Credit = ({ children }: { children: ReactNode }) => <p className="byte-credit">{children}</p>
export const Out = ({ href, children }: { href: string; children: ReactNode }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>

export function useDesk(tag: StoryTag, limit = 40): Story[] {
  const all = useRegisterStories()
  return useMemo(() => all.filter((s) => s.tags.includes(tag) && !s.tags.includes('company')).slice(0, limit), [all, tag, limit])
}
