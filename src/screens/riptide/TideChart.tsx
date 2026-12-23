// The tide curve: predicted water against time, with daylight behind it, the
// gauge's real readings over it, and flood levels when the water could reach them.
// Drag or hover to read any minute.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { DAY, HOUR, between, dayStart, heightAt, lowerBound, sky, type Marks, type Point, type Station, type Tide } from '../../data/riptide'
import type { Units } from '../../data/riptide-state'
import { clock, clockShort, conv, dayLabel, height, hourOf, monthDay, num, signed, weekday } from './fmt'

export function useWidth<E extends HTMLElement>() {
  const ref = useRef<E>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => setW(el.clientWidth)
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

/** Round gridline spacing for a span: about four lines. */
export function step(span: number) {
  const raw = span / 4
  const p = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw * 0.9)!
}

export function TideChart({ s, list, curve, obs, marks, from, to, now, units, tall = 240 }: { s: Station; list: Tide[]; curve?: Point[] | null; obs?: Point[] | null; marks?: Marks | null; from: number; to: number; now: number; units: Units; tall?: number }) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const uid = useId().replace(/[^\w]/g, '')
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => setAt(null), [s.id, from, to])
  const H = tall
  const pad = { l: 34, r: 10, t: 34, b: 24 }
  const iw = Math.max(10, W - pad.l - pad.r)
  const ih = H - pad.t - pad.b
  const x = (t: number) => pad.l + ((t - from) / (to - from)) * iw

  const shape = useMemo(() => {
    const n = Math.min(400, Math.max(80, Math.round(iw / 2)))
    const pts: Point[] = []
    for (let i = 0; i <= n; i++) {
      const t = from + ((to - from) * i) / n
      const v = heightAt(t, list, curve)
      if (v !== null) pts.push({ t, v })
    }
    const tides = between(list, from, to)
    const seen = (obs ?? []).filter((o) => o.t >= from && o.t <= to)
    const all = [...pts, ...tides, ...seen].map((p) => p.v)
    let lo = Math.min(...all, 0)
    let hi = Math.max(...all)
    // A flood line is shown once the water is within reach of it.
    const floods = ([['Minor flood', marks?.minor], ['Moderate flood', marks?.moderate], ['Major flood', marks?.major]] as [string, number | undefined][]).filter((f): f is [string, number] => f[1] !== undefined && f[1] <= hi + 1.2)
    if (floods.length) hi = Math.max(hi, ...floods.map((f) => f[1]))
    const m = Math.max(0.25, (hi - lo) * 0.1)
    // more room underneath, for the labels of the lows
    return { pts, tides, seen, lo: lo - m * 2.2, hi: hi + m, floods }
  }, [from, to, list, curve, obs, marks, iw])

  const y = (v: number) => pad.t + (1 - (v - shape.lo) / (shape.hi - shape.lo)) * ih
  const path = (pts: Point[], gap = Infinity) => pts.map((p, i) => `${i && p.t - pts[i - 1].t <= gap ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join('')

  const days = useMemo(() => {
    const out: { d0: number; rise: number | null; set: number | null; allDay: boolean }[] = []
    for (let d = dayStart(s.tz, from); d < to; d = dayStart(s.tz, d + 30 * HOUR)) {
      const k = sky(s, d + 12 * HOUR)
      out.push({ d0: d, rise: k.sunrise, set: k.sunset, allDay: k.upAllDay })
    }
    return out
  }, [s, from, to])

  const span = to - from
  const hours = span <= 1.1 * DAY ? 4 : span <= 2.1 * DAY ? 8 : 24
  const ticks: number[] = []
  for (const d of days) for (let h = 0; h < 24; h += hours) if (d.d0 + h * HOUR >= from && d.d0 + h * HOUR <= to) ticks.push(d.d0 + h * HOUR)
  const g = step(conv(shape.hi, units) - conv(shape.lo, units))
  const lines: number[] = []
  for (let v = Math.ceil(conv(shape.lo, units) / g) * g; v <= conv(shape.hi, units); v += g) lines.push(Math.round(v * 1000) / 1000)
  const back = (v: number) => (units === 'm' ? v / 0.3048 : v)

  const live = now >= from && now <= to ? heightAt(now, list, curve) : null
  const lastObs = shape.seen.at(-1)
  // The dot sits on the real water when the gauge has just reported.
  const dot = lastObs && now - lastObs.t < 32 * 60e3 ? lastObs.v : live
  const near = at !== null ? shape.seen[Math.min(shape.seen.length - 1, lowerBound(shape.seen, at))] : undefined
  const read = at !== null ? { t: at, v: heightAt(at, list, curve), o: near && Math.abs(near.t - at) < 10 * 60e3 ? near : undefined } : null

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const t = from + ((e.clientX - box.left - pad.l) / iw) * span
    setAt(t < from || t > to ? null : t)
  }
  // Labels get crowded over a week: show times only while they fit.
  const roomy = iw / Math.max(1, shape.tides.length) > 44
  const medium = iw / Math.max(1, shape.tides.length) > 24

  return (
    <figure className="rt-chart">
      <div
        ref={ref}
        className="rt-plot"
        style={{ height: H }}
        role="img"
        aria-label={`Tide at ${s.name}: ${shape.tides.map((t) => `${t.hi ? 'high' : 'low'} ${height(t.v, units)} ${weekday(s, t.t)} ${clock(s, t.t)}`).join(', ')}`}
        onPointerDown={move}
        onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && move(e)}
        onPointerLeave={() => setAt(null)}
      >
        {W > 0 && (
          <svg width={W} height={H} aria-hidden="true">
            <defs>
              <linearGradient id={`${uid}w`} x1="0" x2="0" y1={pad.t} y2={H - pad.b} gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="var(--rt-pred)" stopOpacity="0.42" />
                <stop offset="1" stopColor="var(--rt-pred)" stopOpacity="0.08" />
              </linearGradient>
              <clipPath id={`${uid}c`}>
                <rect x={pad.l} y={0} width={iw} height={H} />
              </clipPath>
            </defs>
            <g clipPath={`url(#${uid}c)`}>
              <rect x={pad.l} y={pad.t - 10} width={iw} height={ih + 10} className="rt-night" />
              {days.map((d) => (d.allDay ? <rect key={d.d0} x={x(d.d0)} width={x(d.d0 + DAY) - x(d.d0)} y={pad.t - 10} height={ih + 10} className="rt-day" /> : d.rise && d.set ? <rect key={d.d0} x={x(d.rise)} width={Math.max(0, x(d.set) - x(d.rise))} y={pad.t - 10} height={ih + 10} className="rt-day" /> : null))}
              {span > 1.1 * DAY && days.map((d) => d.d0 > from && <line key={d.d0} x1={x(d.d0)} x2={x(d.d0)} y1={pad.t - 10} y2={H - pad.b} className="rt-mid" />)}
            </g>
            {lines.map((v) => (
              <g key={v}>
                <line x1={pad.l} x2={W - pad.r} y1={y(back(v))} y2={y(back(v))} className={v === 0 ? 'rt-grid zero' : 'rt-grid'} />
                <text x={pad.l - 6} y={y(back(v)) + 4} textAnchor="end" className="rt-ax">
                  {String(v).replace('-', '−')}
                </text>
              </g>
            ))}
            {ticks.map((t) => {
              if (hours === 24) {
                const c = x(t) + iw / (span / DAY) / 2
                return c < W - 14 ? (
                  <text key={t} x={c} y={H - 7} textAnchor="middle" className="rt-ax">
                    {iw / (span / DAY) > 62 ? `${weekday(s, t)} ${monthDay(s, t).split(' ')[1]}` : weekday(s, t)}
                  </text>
                ) : null
              }
              const first = t === dayStart(s.tz, t)
              const px = Math.min(W - 16, Math.max(pad.l + 10, x(t)))
              return (
                <text key={t} x={px} y={H - 7} textAnchor="middle" className={first ? 'rt-ax day' : 'rt-ax'}>
                  {first ? weekday(s, t) : hourOf(s, t)}
                </text>
              )
            })}
            <g clipPath={`url(#${uid}c)`}>
              {shape.pts.length > 1 && <path d={`${path(shape.pts)}L${x(shape.pts.at(-1)!.t)} ${H - pad.b}L${x(shape.pts[0].t)} ${H - pad.b}Z`} fill={`url(#${uid}w)`} />}
              {shape.floods.map(([n, v]) => (
                <g key={n}>
                  <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="rt-flood" />
                  <text x={pad.l + 6} y={y(v) - 4} className="rt-ax flood">
                    ⚠ {n} {num(v, units)}
                  </text>
                </g>
              ))}
              <path d={path(shape.pts)} className="rt-line pred" />
              {shape.seen.length > 1 && <path d={path(shape.seen, 40 * 60e3)} className="rt-line obs" />}
            </g>
            {shape.tides.map((t) => {
              const px = x(t.t)
              if (px < pad.l + 4 || px > W - pad.r - 4) return null
              const tx = Math.min(W - 24, Math.max(pad.l + 20, px))
              // clear of the measured line as well as the predicted one
              const by = shape.seen.filter((o) => Math.abs(o.t - t.t) < 50 * 60e3).map((o) => o.v)
              const ty = t.hi ? y(Math.max(t.v, ...by)) - (roomy ? 20 : 8) : y(Math.min(t.v, ...by)) + 16
              return (
                <g key={t.t}>
                  <circle cx={px} cy={y(t.v)} r={3.5} className="rt-dot" />
                  {medium && (
                    <text x={tx} y={ty} textAnchor="middle" className="rt-lab">
                      <tspan className="v">{num(t.v, units)}</tspan>
                      {roomy && (
                        <tspan x={tx} dy={12} className="t">
                          {clockShort(s, t.t)}
                        </tspan>
                      )}
                    </text>
                  )}
                </g>
              )
            })}
            {live !== null && (
              <g>
                <line x1={x(now)} x2={x(now)} y1={pad.t - 10} y2={H - pad.b} className="rt-now" />
                <circle cx={x(now)} cy={y(dot!)} r={11} className="rt-ping" />
                <circle cx={x(now)} cy={y(dot!)} r={6} className="rt-nowdot" />
              </g>
            )}
            {read && read.v !== null && (
              <g>
                <line x1={x(read.t)} x2={x(read.t)} y1={pad.t - 10} y2={H - pad.b} className="rt-cross" />
                <circle cx={x(read.t)} cy={y(read.v)} r={5} className="rt-readdot" />
                {read.o && <circle cx={x(read.o.t)} cy={y(read.o.v)} r={5} className="rt-readdot obs" />}
              </g>
            )}
          </svg>
        )}
        {read && read.v !== null && (
          <div className="rt-tip" style={{ left: Math.min(W - 160, Math.max(0, x(read.t) - 78)) }}>
            <b>
              {dayLabel(s, read.t, now)}, {clock(s, read.t)}
            </b>
            <span>
              <i className="pred" /> Predicted {height(read.v, units)}
            </span>
            {read.o && (
              <span>
                <i className="obs" /> Measured {height(read.o.v, units)} ({signed(read.o.v - (heightAt(read.o.t, list, curve) ?? read.o.v), units)})
              </span>
            )}
          </div>
        )}
      </div>
      <figcaption>
        <span>
          <i className="pred" /> Predicted
        </span>
        {lastObs && (
          <span>
            <i className="obs" /> Measured by the gauge
          </span>
        )}
        <span>
          <i className="night" /> Night
        </span>
        <span className="u">{units === 'm' ? 'meters' : 'feet'}</span>
      </figcaption>
    </figure>
  )
}

/** One line of a reading over time, with its own small axis. Used for wind, temperature and pressure. */
export function LineChart({ s, pts, now, fmt, tall = 130, forecast, label }: { s: Station; pts: Point[]; now: number; fmt: (v: number) => string; tall?: number; forecast?: Point[]; label: string }) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const [at, setAt] = useState<number | null>(null)
  const all = useMemo(() => [...pts, ...(forecast ?? [])], [pts, forecast])
  if (all.length < 2) return null
  const from = all[0].t
  const to = all.at(-1)!.t
  const pad = { l: 8, r: 46, t: 12, b: 20 }
  const vs = all.map((p) => p.v)
  let lo = Math.min(...vs)
  let hi = Math.max(...vs)
  if (hi - lo < 1) [lo, hi] = [lo - 0.5, hi + 0.5]
  const x = (t: number) => pad.l + ((t - from) / (to - from)) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (tall - pad.t - pad.b)
  const d = (l: Point[], gap: number) => l.map((p, i) => `${i && p.t - l[i - 1].t <= gap ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join('')
  const hit = at === null ? null : all.reduce((a, b) => (Math.abs(b.t - at) < Math.abs(a.t - at) ? b : a))
  const days: number[] = []
  for (let t = dayStart(s.tz, from); t < to; t = dayStart(s.tz, t + 30 * HOUR)) if (t > from) days.push(t)
  const every = Math.max(1, Math.ceil(days.length / Math.max(1, Math.floor(W / 52))))
  return (
    <div
      ref={ref}
      className="rt-plot"
      style={{ height: tall }}
      role="img"
      aria-label={`${label}: from ${fmt(lo)} to ${fmt(hi)}`}
      onPointerDown={(e) => setAt(from + ((e.clientX - e.currentTarget.getBoundingClientRect().left - pad.l) / (W - pad.l - pad.r)) * (to - from))}
      onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && setAt(from + ((e.clientX - e.currentTarget.getBoundingClientRect().left - pad.l) / (W - pad.l - pad.r)) * (to - from))}
      onPointerLeave={() => setAt(null)}
    >
      {W > 0 && (
        <svg width={W} height={tall} aria-hidden="true">
          {[hi, lo].map((v, i) => (
            <g key={i}>
              <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="rt-grid" />
              <text x={W - pad.r + 6} y={y(v) + 4} className="rt-ax">
                {fmt(v)}
              </text>
            </g>
          ))}
          {days.map((t, i) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={pad.t} y2={tall - pad.b} className="rt-mid" />
              {i % every === 0 && x(t) < W - pad.r - 12 && (
                <text x={x(t) + 4} y={tall - 5} className="rt-ax">
                  {weekday(s, t)}
                </text>
              )}
            </g>
          ))}
          {pts.length > 1 && <path d={d(pts, 2 * HOUR)} className="rt-line pred" />}
          {forecast && forecast.length > 1 && <path d={d(forecast, 7 * HOUR)} className="rt-line pred" strokeDasharray={pts.length ? '5 4' : undefined} />}
          {now > from && now < to && <line x1={x(now)} x2={x(now)} y1={pad.t} y2={tall - pad.b} className="rt-now" />}
          {hit && <circle cx={x(hit.t)} cy={y(hit.v)} r={5} className="rt-readdot" />}
        </svg>
      )}
      {hit && (
        <div className="rt-tip" style={{ left: Math.min(W - 130, Math.max(0, x(hit.t) - 64)) }}>
          <b>{fmt(hit.v)}</b>
          <span>
            {dayLabel(s, hit.t, now)}, {clock(s, hit.t)}
          </span>
        </div>
      )}
    </div>
  )
}

/** A bare tide curve for cards and rows. */
export function Spark({ list, from, to, now, w = 120, h = 34, lo, hi }: { list: Tide[]; from: number; to: number; now?: number; w?: number; h?: number; lo?: number; hi?: number }) {
  const pts: Point[] = []
  for (let i = 0; i <= 60; i++) {
    const t = from + ((to - from) * i) / 60
    const v = heightAt(t, list)
    if (v !== null) pts.push({ t, v })
  }
  if (pts.length < 2) return null
  const a = lo ?? Math.min(...pts.map((p) => p.v))
  const b = hi ?? Math.max(...pts.map((p) => p.v))
  const x = (t: number) => ((t - from) / (to - from)) * w
  const y = (v: number) => 5 + (1 - (v - a) / (b - a || 1)) * (h - 10)
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join('')
  const v = now !== undefined ? heightAt(now, list) : null
  return (
    <svg className="rt-spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={`${d}L${w} ${h}L0 ${h}Z`} className="a" />
      <path d={d} className="l" vectorEffect="non-scaling-stroke" />
      {v !== null && now! >= from && now! <= to && <line x1={x(now!)} x2={x(now!)} y1={0} y2={h} className="n" vectorEffect="non-scaling-stroke" />}
    </svg>
  )
}
