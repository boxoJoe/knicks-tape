// Shared pieces of Currents: the mark, the masthead art, status pills, the
// time-series chart the Grid tab is built on, and small formatters.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ISOS, isoById, trackPoints, type GridStatus, type IsoId, type IsoSnapshot, type Level, type Point } from '../../data/currents'
import type { Story } from '../../data/types'
import { useApp } from '../../state'
import { useRegisterStories } from '../register/parts'
import { clockText, dateText } from '../../lib/dates'
import '../../currents.css'

/** The mark: a drop of water with a lightning bolt through it, riding a wave. Current, both kinds. */
export function CurrentsMark({ size = 40 }: { size?: number }) {
  return (
    <svg className="cur-mark" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="cur-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#67e8f9" />
          <stop offset="0.55" stopColor="#0ea5e9" />
          <stop offset="1" stopColor="#1d4ed8" />
        </linearGradient>
        <clipPath id="cur-drop">
          <path d="M24 5.5C24 5.5 10.5 20.5 10.5 29.5a13.5 13.5 0 0 0 27 0C37.5 20.5 24 5.5 24 5.5Z" />
        </clipPath>
      </defs>
      <circle cx="24" cy="24" r="23.5" fill="#0b1220" />
      <path d="M24 5.5C24 5.5 10.5 20.5 10.5 29.5a13.5 13.5 0 0 0 27 0C37.5 20.5 24 5.5 24 5.5Z" fill="url(#cur-water)" />
      <g clipPath="url(#cur-drop)" fill="none" strokeLinecap="round">
        <path d="M8 31.5q4-3.6 8 0t8 0 8 0 8 0" stroke="#e0f2fe" strokeWidth="1.6" opacity="0.75" />
        <path d="M8 36.5q4-3.6 8 0t8 0 8 0 8 0" stroke="#e0f2fe" strokeWidth="1.4" opacity="0.45" />
      </g>
      <path d="M27.5 12.5 17.5 27.5H23.5L20.5 39.5 31 23.5H25Z" fill="#fbbf24" stroke="#0b1220" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  )
}

/** Masthead art: lattice towers carrying lines across the top of the page. */
export function MastArt() {
  const tower = (x: number, h: number) => (
    <g key={x} transform={`translate(${x} ${170 - h})`}>
      <path d={`M0 ${h} L14 0 L28 ${h} M4 ${h * 0.7} L24 ${h * 0.7} M8 ${h * 0.4} L20 ${h * 0.4} M2 ${h * 0.85} L20 ${h * 0.55} M26 ${h * 0.85} L8 ${h * 0.55} M-10 ${h * 0.18} H38 M-4 ${h * 0.32} H32`} fill="none" stroke="currentColor" strokeWidth="1.6" />
    </g>
  )
  const xs = [40, 230, 420, 610, 800 - 60]
  const hs = [120, 104, 128, 110, 122]
  return (
    <svg className="mast-art" viewBox="0 0 800 170" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <g opacity="0.5">{xs.map((x, i) => tower(x, hs[i]))}</g>
      {[0.18, 0.32].map((f) => (
        <path key={f} d={xs.slice(0, -1).map((x, i) => `M${x + (f === 0.18 ? -10 : -4)} ${170 - hs[i] + hs[i] * f} Q${(x + xs[i + 1]) / 2 + 14} ${170 - (hs[i] + hs[i + 1]) / 2 + ((hs[i] + hs[i + 1]) / 2) * f + 22} ${xs[i + 1] + (f === 0.18 ? -10 : -4)} ${170 - hs[i + 1] + hs[i + 1] * f}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="1" opacity="0.45" />
      ))}
      <path className="cur-pulse" d="M0 150 C60 120, 100 120, 160 150 S260 180, 320 150 S420 120, 480 150 S580 180, 640 150 S740 120, 800 150" fill="none" stroke="#22d3ee" strokeWidth="2" opacity="0.55" />
    </svg>
  )
}

export const LEVEL_LABEL: Record<Level, string> = { normal: 'Normal', watch: 'Watch', alert: 'Alert', emergency: 'Emergency' }
export const LEVEL_COLOR: Record<Level, string> = { normal: '#22c55e', watch: '#eab308', alert: '#f97316', emergency: '#ef4444' }
export function StatusPill({ s }: { s?: GridStatus }) {
  if (!s) return <span className="cur-pill none">No status feed</span>
  return (
    <span className={`cur-pill ${s.level}`} title={s.note}>
      <i style={{ background: LEVEL_COLOR[s.level] }} />
      {s.title}
    </span>
  )
}

export const fmtMW = (v?: number) => (v === undefined || !Number.isFinite(v) ? '—' : v >= 10000 ? `${(v / 1000).toFixed(1)} GW` : `${Math.round(v).toLocaleString()} MW`)
export const fmtGW = (v?: number) => (v === undefined || !Number.isFinite(v) ? '—' : `${(v / 1000).toFixed(1)} GW`)
export const fmtPrice = (v?: number) => (v === undefined || !Number.isFinite(v) ? '—' : `${v < 0 ? '−' : ''}$${Math.abs(v).toFixed(2)}`)
export const fmtShadow = (v: number) => `${v < 0 ? '−' : ''}$${Math.abs(v) >= 1000 ? Math.round(Math.abs(v)).toLocaleString() : Math.abs(v).toFixed(2)}`
export const fmtDay = (iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }) => (iso ? dateText(iso, opts) : '')
export const fmtClock = (iso: string) => (iso ? clockText(iso) : '')
export const daysUntil = (iso: string) => Math.ceil((new Date(iso).getTime() - Date.now()) / 864e5)
export const untilLabel = (iso: string) => {
  const ms = new Date(iso).getTime() - Date.now()
  if (ms < 0) return 'passed'
  const h = ms / 3600e3
  if (h < 24) return h < 1 ? 'within the hour' : `in ${Math.round(h)} h`
  const d = Math.round(h / 24)
  return d === 1 ? 'tomorrow' : `in ${d} days`
}

/** The newest value at or before now. */
export const nowValue = (pts?: Point[]) => {
  if (!pts?.length) return undefined
  const t = new Date().toISOString()
  return [...pts].reverse().find((p) => p.t <= t)?.v ?? pts[0].v
}
/** The value of a series at a time (nearest earlier point). */
export const valueAt = (pts: Point[] | undefined, t: string) => (pts?.length ? [...pts].reverse().find((p) => p.t <= t)?.v : undefined)

/** One place's last day of real-time prices and its day-ahead prices, wherever the snapshot keeps them. */
export function trackSeries(s: IsoSnapshot, label: string): { rt: Point[]; da: Point[] } {
  const track = s.rtTable?.find((x) => x.label === label)
  const of = (m: 'RT' | 'DA') => s.series.find((x) => x.market === m && x.label === label)?.points ?? []
  return { rt: track ? trackPoints(track) : of('RT'), da: s.daTable?.find((x) => x.label === label)?.points ?? of('DA') }
}

/** The rendered width of an element, so charts draw at real pixels and their text stays readable on a phone. */
export function useWidth<T extends HTMLElement>(fallback = 640) {
  const ref = useRef<T>(null)
  const [w, setW] = useState(fallback)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => {
      const next = Math.round(e.contentRect.width)
      if (next > 0) setW(next)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

export interface ChartSeries {
  label: string
  color: string
  points: Point[]
  dash?: boolean
  step?: boolean
  fill?: boolean
  width?: number
}
/** A time-series chart: shared time axis, gridlines, a "now" rule, and a readout
 *  that follows the pointer (or a tap) across every series. */
export function TimeChart({ series, unit, height = 200, fmt, from, to, zero = false, label }: { series: ChartSeries[]; unit: string; height?: number; fmt: (v: number) => string; from?: string; to?: string; zero?: boolean; label: string }) {
  const ref = useRef<SVGSVGElement>(null)
  const [box, boxW] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const W = Math.max(280, boxW)
  const H = W < 480 ? Math.round(height * 0.85) : height
  const pad = { l: 46, r: 10, t: 10, b: 24 }
  const live = series.filter((s) => s.points.length > 1)
  const all = live.flatMap((s) => s.points)
  const t0 = from ? new Date(from).getTime() : Math.min(...all.map((p) => new Date(p.t).getTime()))
  const t1 = to ? new Date(to).getTime() : Math.max(...all.map((p) => new Date(p.t).getTime()))
  const vals = all.filter((p) => {
    const t = new Date(p.t).getTime()
    return t >= t0 && t <= t1
  }).map((p) => p.v)
  const ticks = useMemo(() => {
    if (!vals.length) return { lo: 0, hi: 1, step: 1 }
    let lo = Math.min(...vals)
    let hi = Math.max(...vals)
    if (zero) lo = Math.min(0, lo)
    if (hi === lo) hi = lo + 1
    const raw = (hi - lo) / 4
    const mag = 10 ** Math.floor(Math.log10(raw))
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw
    return { lo: Math.floor(lo / step) * step, hi: Math.ceil(hi / step) * step, step }
  }, [vals.join(','), zero])
  if (!live.length || !Number.isFinite(t0) || !Number.isFinite(t1) || t1 <= t0) return (
      <div ref={box}>
        <p className="empty sm">No data for this chart yet.</p>
      </div>
    )
  const x = (t: string | number) => pad.l + ((new Date(t).getTime() - t0) / (t1 - t0)) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - (v - ticks.lo) / (ticks.hi - ticks.lo)) * (H - pad.t - pad.b)
  const path = (s: ChartSeries) => {
    const pts = s.points.filter((p) => {
      const t = new Date(p.t).getTime()
      return t >= t0 - 3600e3 && t <= t1 + 3600e3
    })
    let d = ''
    pts.forEach((p, i) => {
      const px = Math.max(pad.l, Math.min(W - pad.r, x(p.t)))
      if (i === 0) d += `M${px.toFixed(1)} ${y(p.v).toFixed(1)}`
      else if (s.step) d += `H${px.toFixed(1)}V${y(p.v).toFixed(1)}`
      else d += `L${px.toFixed(1)} ${y(p.v).toFixed(1)}`
    })
    return { d, pts }
  }
  const yTicks: number[] = []
  for (let v = ticks.lo; v <= ticks.hi + 1e-9; v += ticks.step) yTicks.push(v)
  // hour ticks every 3 or 6 hours, labelled in local time
  const span = (t1 - t0) / 3600e3
  const every = span > 60 ? 24 : span > 30 || W < 480 ? 6 : 3
  let xTicks: number[] = []
  const first = new Date(t0)
  first.setMinutes(0, 0, 0)
  for (let t = first.getTime(); t <= t1; t += 3600e3) {
    const d = new Date(t)
    if (t >= t0 && d.getHours() % every === 0) xTicks.push(t)
  }
  // weeks of days: only as many labels as fit, by date, since weekday names would repeat
  const long = span > 24 * 8
  const skip = Math.ceil((xTicks.length * 52) / Math.max(1, W - pad.l - pad.r))
  if (long) xTicks = xTicks.filter((_, i) => i % skip === 0)
  const now = Date.now()
  const hx = hover !== null ? pad.l + hover * (W - pad.l - pad.r) : null
  const ht = hx !== null ? new Date(t0 + hover! * (t1 - t0)).toISOString() : null
  const move = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    const f = ((clientX - r.left) / r.width) * W
    setHover(Math.max(0, Math.min(1, (f - pad.l) / (W - pad.l - pad.r))))
  }
  return (
    <div ref={box}>
    <figure className="cur-chart">
      <svg ref={ref} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} onPointerMove={(e) => move(e.clientX)} onPointerDown={(e) => move(e.clientX)} onPointerLeave={() => setHover(null)}>
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="grid" />
            <text x={pad.l - 6} y={y(v) + 4} textAnchor="end" className="tick">
              {fmt(v)}
            </text>
          </g>
        ))}
        {xTicks.map((t) => {
          const d = new Date(t)
          return (
            <text key={t} x={x(t)} y={H - 6} textAnchor="middle" className="tick">
              {d.getHours() === 0 ? d.toLocaleDateString([], long ? { month: 'short', day: 'numeric' } : { weekday: 'short' }) : d.toLocaleTimeString([], { hour: 'numeric' })}
            </text>
          )
        })}
        {now > t0 && now < t1 && (
          <g>
            <line x1={x(now)} x2={x(now)} y1={pad.t} y2={H - pad.b} className="now" />
            <text x={x(now) + 4} y={pad.t + 10} className="tick now-l">
              now
            </text>
          </g>
        )}
        {live.map((s) => {
          const { d, pts } = path(s)
          if (!pts.length) return null
          return (
            <g key={s.label}>
              {s.fill && <path d={`${d}V${H - pad.b}H${Math.max(pad.l, x(pts[0].t))}Z`} fill={s.color} opacity="0.12" />}
              <path d={d} fill="none" stroke={s.color} strokeWidth={s.width ?? 2} strokeDasharray={s.dash ? '5 4' : undefined} strokeLinejoin="round" />
            </g>
          )
        })}
        {hx !== null && <line x1={hx} x2={hx} y1={pad.t} y2={H - pad.b} className="hover" />}
        {hx !== null &&
          live.map((s) => {
            const v = valueAt(s.points, ht!)
            return v === undefined ? null : <circle key={s.label} cx={hx} cy={y(v)} r="3.5" fill={s.color} />
          })}
      </svg>
      <figcaption className="cur-legend">
        {ht && <b className="cur-legend-t">{new Date(ht).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</b>}
        {live.map((s) => {
          const v = ht ? valueAt(s.points, ht) : nowValue(s.points)
          return (
            <span key={s.label}>
              <i style={{ background: s.color, opacity: s.dash ? 0.6 : 1 }} className={s.dash ? 'dash' : undefined} />
              {s.label}
              {v !== undefined && <b>{fmt(v)}</b>}
            </span>
          )
        })}
        <small>{unit}</small>
      </figcaption>
    </figure>
    </div>
  )
}

/** Operator picker chips with each one's color and status dot. */
export function IsoChips({ value, onChange, withAll }: { value: string; onChange: (id: string) => void; withAll?: boolean }) {
  const { cur } = useApp()
  return (
    <div className="chips cur-isochips" role="tablist">
      {withAll && (
        <button className={value === 'all' ? 'chip on' : 'chip'} onClick={() => onChange('all')}>
          All
        </button>
      )}
      {ISOS.map((i) => {
        const s = cur.isos[i.id]?.status
        return (
          <button key={i.id} role="tab" aria-selected={value === i.id} className={value === i.id ? 'chip on' : 'chip'} onClick={() => onChange(i.id)}>
            <i className="dot" style={{ background: s ? LEVEL_COLOR[s.level] : i.color }} />
            {i.short}
          </button>
        )
      })}
    </div>
  )
}

export const isoColor = (id: string) => isoById(id)?.color ?? '#94a3b8'
export const isoShort = (id: string) => isoById(id)?.short ?? id

/** Currents' ranked stories (The Register's cleanup, Currents' own ranking). */
export function useCurrentsStories(): Story[] {
  return useRegisterStories()
}

export function KeyNote({ name, what }: { name: string; what: ReactNode }) {
  return (
    <p className="cur-keynote">
      <b>Needs a free key.</b> {what} Add the repository secret <code>{name}</code> on GitHub and the next build fills this in.
    </p>
  )
}

export const isoIds = ISOS.map((i) => i.id) as IsoId[]

/** The one control on the Grid tab that opens a section further: a full-width bar with an arrow. */
export function DropBar({ open, onToggle, children }: { open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <button className="cur-drop" onClick={onToggle} aria-expanded={open}>
      <span>{children}</span>
      <i aria-hidden="true" />
    </button>
  )
}

/**
 * A list that shows its first rows and opens into the rest, with the count on the bar. Gets no bar when
 * everything already fits. `asked` finds a row someone was sent to, which opens the list if it is further down.
 */
export function Folded<T>({ items, first, what, asked, children }: { items: T[]; first: number; what: string; asked?: (x: T) => boolean; children: (shown: T[]) => ReactNode }) {
  const [open, setOpen] = useState(() => !!asked && items.findIndex(asked) >= first)
  // one or two leftovers are shown outright: a dropdown for them would take the same room
  const fits = items.length <= first + 2
  return (
    <>
      {children(fits || open ? items : items.slice(0, first))}
      {!fits && (
        <DropBar open={open} onToggle={() => setOpen(!open)}>
          {open ? `Show the first ${first}` : `Show all ${items.length} ${what}`}
        </DropBar>
      )}
    </>
  )
}
