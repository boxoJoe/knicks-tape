// What is stressing a grid, drawn: the drivers scored side by side, the fuel
// mix against yesterday, wind and solar against the forecast, price separation
// across the footprint, reserves. Every panel is built from fields all the
// operators share, and hides unless at least two operators can fill it.
import { useMemo, useState } from 'react'
import { ISOS, isoById, trackPoints, type Fuel, type IsoId, type IsoSnapshot, type MixRow, type Point } from '../../data/currents'
import { diagnose, fuelInfo, FUELS, mixNowAndBefore, priceColor, sharedBy, stress, STRESS_COLOR, STRESS_WORD, topConstraint, type Driver } from '../../data/currents-grid'
import { useApp } from '../../state'
import { fmtClock, fmtGW, fmtMW, fmtPrice, fmtShadow, TimeChart, useWidth, valueAt, type ChartSeries } from './parts'

const DRIVER_ICON: Record<Driver['id'], string> = { declared: '!', congestion: '⇄', demand: '▲', supply: '◧', reserves: '◔', scarcity: '$', renewables: '≋', thermal: '☢', imports: '⇥', weather: '❄' }

/** Each grid's drivers and its overall stress, computed once per data refresh. */
export function useDiagnosis() {
  const { cur } = useApp()
  return useMemo(() => {
    const by = {} as Record<IsoId, { drivers: Driver[]; score: 0 | 1 | 2 | 3; lead?: Driver }>
    for (const i of ISOS) {
      const drivers = diagnose(cur.isos[i.id], cur)
      by[i.id] = { drivers, ...stress(cur.isos[i.id], drivers) }
    }
    return by
  }, [cur])
}

export function StressBadge({ score }: { score: 0 | 1 | 2 | 3 }) {
  return (
    <span className="cur-stress" style={{ ['--c' as string]: STRESS_COLOR[score] }}>
      <i />
      {STRESS_WORD[score]}
    </span>
  )
}

interface Trend {
  series: ChartSeries[]
  unit: string
  fmt: (v: number) => string
  zero?: boolean
  note: string
}
const gw = (v: number) => (v / 1000).toFixed(1)
const usd0 = (v: number) => `$${Math.round(v)}`
const fuelLine = (s: IsoSnapshot, f: Fuel): Point[] => (s.mix?.rows ?? []).filter((r) => r[f] !== undefined).map((r) => ({ t: r.t, v: r[f]! }))
/** Highest minus lowest price across the footprint, slot by slot. */
function spreadOf(sets: Point[][]): Point[] {
  const by = new Map<string, { lo: number; hi: number; n: number }>()
  for (const pts of sets)
    for (const p of pts) {
      const k = p.t.slice(0, 16)
      const c = by.get(k)
      if (!c) by.set(k, { lo: p.v, hi: p.v, n: 1 })
      else {
        c.lo = Math.min(c.lo, p.v)
        c.hi = Math.max(c.hi, p.v)
        c.n++
      }
    }
  return [...by].filter(([, c]) => c.n >= 2).map(([k, c]) => ({ t: new Date(`${k}:00Z`).toISOString(), v: c.hi - c.lo })).sort((a, b) => a.t.localeCompare(b.t))
}
/** The day behind a reading and, where a day-ahead market or forecast gives one, the day ahead of it. */
export function driverTrend(id: Driver['id'], s: IsoSnapshot): Trend | null {
  const L = s.load
  const lead = s.prices.find((p) => Number.isFinite(p.rt))
  const daSets = s.daTable?.length ? s.daTable : s.series.filter((x) => x.market === 'DA')
  switch (id) {
    case 'congestion': {
      const rt = spreadOf((s.rtTable ?? []).map(trackPoints))
      const da = spreadOf(daSets.map((x) => x.points))
      return { series: [{ label: 'Real-time spread', color: '#f97316', points: rt, fill: true }, { label: 'Day-ahead spread', color: '#f59e0b', points: da, dash: true, step: true }], unit: '$/MWh', fmt: usd0, zero: true, note: 'Highest price minus lowest across the footprint. Real time in 15-minute steps; the dashed line is what the day-ahead market cleared, through tomorrow where it has run.' }
    }
    case 'demand':
      if (!L) return null
      return { series: [{ label: 'Actual', color: '#22d3ee', points: L.actual, fill: true, width: 2.4 }, { label: 'Day-ahead forecast', color: '#f59e0b', points: L.dayAhead, dash: true, step: true }, { label: 'Latest forecast', color: '#a78bfa', points: L.latest, dash: true }], unit: 'GW', fmt: gw, note: 'Load against the forecast made the day before and the newest forecast, through tomorrow.' }
    case 'scarcity': {
      if (!lead) return null
      const rt5 = s.series.find((x) => x.market === 'RT' && x.label === lead.label)?.points ?? []
      const rt = rt5.length > 1 ? rt5 : trackPoints(s.rtTable?.find((x) => x.label === lead.label))
      const da = daSets.find((x) => x.label === lead.label)?.points ?? []
      return { series: [{ label: `${lead.label} real-time`, color: '#22d3ee', points: rt, width: 2.2 }, { label: 'Day-ahead', color: '#f59e0b', points: da, dash: true, step: true }], unit: '$/MWh', fmt: usd0, note: 'Real time running above the dashed day-ahead line means the system is shorter than the market planned for.' }
    }
    case 'renewables':
      return { series: [{ label: 'Wind', color: '#22d3ee', points: fuelLine(s, 'wind') }, { label: 'Wind forecast', color: '#22d3ee', points: s.windForecast ?? [], dash: true, step: true }, { label: 'Solar', color: '#facc15', points: fuelLine(s, 'solar') }, { label: 'Solar forecast', color: '#facc15', points: s.solarForecast ?? [], dash: true, step: true }], unit: 'GW', fmt: gw, zero: true, note: 'Wind and solar output over the last day; dashed lines are the operator’s own forecast where it publishes one.' }
    case 'thermal':
      return { series: [{ label: 'Nuclear output', color: '#a78bfa', points: fuelLine(s, 'nuclear'), fill: true }], unit: 'GW', fmt: gw, note: 'Nuclear generation over the last day. The unit list above is the NRC’s once-a-day report.' }
    case 'supply':
      return { series: (['gas', 'coal', 'nuclear', 'wind', 'solar', 'hydro'] as Fuel[]).map((f) => ({ label: fuelInfo(f).label, color: fuelInfo(f).color, points: fuelLine(s, f) })), unit: 'GW', fmt: gw, zero: true, note: 'What has carried the load over the last day, fuel by fuel.' }
    case 'imports': {
      const pts = s.interchange?.length ? s.interchange : fuelLine(s, 'imports')
      return { series: [{ label: 'Net imports', color: '#34d399', points: pts, fill: true }], unit: 'GW', fmt: gw, zero: true, note: 'Above zero the grid is leaning on its neighbors; below zero it is sending power out.' }
    }
    case 'reserves': {
      if (!L?.capacity?.length) return null
      const loadLine = [...L.actual, ...L.latest.filter((p) => p.t > (L.actual.at(-1)?.t ?? ''))]
      const margin = L.capacity.map((c) => ({ t: c.t, v: c.v - (valueAt(loadLine, c.t) ?? NaN) })).filter((p) => Number.isFinite(p.v))
      return { series: [{ label: 'Capacity minus load', color: '#22c55e', points: margin, fill: true }], unit: 'GW', fmt: gw, zero: true, note: 'Available capacity less load (forecast load for the hours ahead).' }
    }
    default:
      return null
  }
}

const ROW_WORD = ['Fine', 'Watch', 'Tight', 'Emergency'] as const
/** The trend under a reading: a day back, and a day ahead only where a forecast or day-ahead market reaches there. */
function TrendBox({ d, s }: { d: Driver; s: IsoSnapshot }) {
  const { cur } = useApp()
  if (d.id === 'weather') {
    const wx = cur.alerts.filter((a) => a.isos.includes(s.id))
    return wx.length ? (
      <ul className="cur-d-wx">
        {wx.slice(0, 8).map((a) => (
          <li key={a.id}>
            <b>{a.event}</b> {a.area}
            {a.ends ? <small> · until {new Date(a.ends).toLocaleString([], { weekday: 'short', hour: 'numeric' })}</small> : null}
          </li>
        ))}
      </ul>
    ) : (
      <p className="cur-note">No warnings in the footprint now. The National Weather Service feed carries no history.</p>
    )
  }
  if (d.id === 'declared') return <p className="cur-note">{s.status?.note ?? 'Nothing declared.'}{s.status?.at ? ` Posted ${fmtClock(s.status.at)}.` : ''}</p>
  const trend = driverTrend(d.id, s)
  const live = trend?.series.filter((x) => x.points.length > 1) ?? []
  if (!trend || !live.length) return <p className="cur-note">No history is on file for this reading yet{d.id === 'reserves' ? ': the operator posts only the current figure' : ''}.</p>
  const now = Date.now()
  const stamps = live.flatMap((x) => [x.points[0].t, x.points.at(-1)!.t]).map((t) => new Date(t).getTime())
  const newest = Math.max(...stamps)
  // measured lines end where the data ends; the chart runs on only as far as a forecast does
  const solidEnd = Math.max(...live.filter((x) => !x.dash).map((x) => new Date(x.points.at(-1)!.t).getTime()), 0)
  const to = Math.min(now + 24 * 3600e3, Math.max(newest, Math.min(now, solidEnd + 30 * 60e3)))
  const from = Math.min(now - 24 * 3600e3, solidEnd ? solidEnd - 24 * 3600e3 : now)
  const lag = solidEnd ? (now - solidEnd) / 3600e3 : 0
  return (
    <>
      <TimeChart series={trend.series} unit={trend.unit} fmt={trend.fmt} from={new Date(from).toISOString()} to={new Date(to).toISOString()} zero={trend.zero} height={160} label={`${d.label}, last day`} />
      <p className="cur-note">
        {trend.note}
        {lag >= 2 ? ` Latest reading ${new Date(solidEnd).toLocaleString([], { weekday: 'short', hour: 'numeric' })}: this source reports about ${Math.round(lag)} hours behind.` : ''}
      </p>
    </>
  )
}

/**
 * Is the grid under stress? The six signals as cards (question, answer, a bar, a verdict), worst first,
 * then the context readings in a quieter list that carries no verdict. Tap any of them for its trend.
 */
export function DriverList({ drivers, s }: { drivers: Driver[]; s?: IsoSnapshot }) {
  const [open, setOpen] = useState<Driver['id'] | null>(null)
  if (!drivers.length) return <p className="empty sm">No readings from this operator yet.</p>
  const signals = drivers.filter((d) => d.group === 'signal').sort((a, b) => b.score - a.score)
  const context = drivers.filter((d) => d.group === 'context')
  const flagged = signals.filter((d) => d.score > 0)
  const toggle = (id: Driver['id']) => setOpen(open === id ? null : id)
  return (
    <div className="cur-stressp">
      <p className="cur-verdict">
        {flagged.length ? (
          <>
            <b>{flagged.length} of {signals.length}</b> signals raised: {flagged.map((d) => d.label.toLowerCase()).join(', ')}.
          </>
        ) : (
          <>
            <b>All {signals.length} signals are clear.</b> Reserves, prices, congestion and weather show no strain.
          </>
        )}
      </p>
      <ul className="cur-signals">
        {signals.map((d) => {
          const on = open === d.id
          return (
            <li key={d.id} className={`s${d.score}${on ? ' open' : ''}`} style={{ ['--c' as string]: STRESS_COLOR[d.score] }}>
              <button onClick={() => toggle(d.id)} aria-expanded={on} disabled={!s}>
                <span className="cur-sig-q">
                  <i aria-hidden="true">{DRIVER_ICON[d.id]}</i>
                  {d.question}
                </span>
                <span className="cur-sig-a">
                  <b>{d.value}</b>
                  <em>{ROW_WORD[d.score]}</em>
                </span>
                {d.bar && (
                  <span className="cur-sig-bar" aria-hidden="true">
                    <i style={{ width: `${Math.max(2, d.bar.at * 100)}%` }} />
                    {d.bar.mark !== undefined && <u style={{ left: `${d.bar.mark * 100}%` }} title={d.bar.markLabel} />}
                  </span>
                )}
                <small>{d.why}</small>
                {s && <span className="cur-sig-more">{on ? 'Hide' : d.id === 'weather' ? 'The warnings' : d.id === 'declared' ? 'What was posted' : 'Trend'}<i aria-hidden="true" /></span>}
              </button>
              {on && s && (
                <div className="cur-d-trend">
                  <TrendBox d={d} s={s} />
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {context.length > 0 && (
        <>
          <h3 className="reg-h3 cur-ctx-h">
            Context <small>explains the day; does not change the status</small>
          </h3>
          <ul className="cur-context">
            {context.map((d) => {
              const on = open === d.id
              return (
                <li key={d.id} className={on ? 'open' : undefined}>
                  <button onClick={() => toggle(d.id)} aria-expanded={on} disabled={!s}>
                    <i aria-hidden="true">{DRIVER_ICON[d.id]}</i>
                    <span>
                      <strong>{d.label}</strong>
                      <small>{d.why}</small>
                    </span>
                    <b>{d.value}</b>
                  </button>
                  {on && s && (
                    <div className="cur-d-trend">
                      <TrendBox d={d} s={s} />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}

const pos = (v?: number) => Math.max(0, v ?? 0)
/** Two stacked bars: the fuel mix now and at this time yesterday. */
export function MixBars({ s }: { s: IsoSnapshot }) {
  const { now, before } = mixNowAndBefore(s.mix)
  if (!now) return null
  const sum = (r: MixRow) => FUELS.reduce((a, f) => a + pos(r[f.id]), 0)
  const max = Math.max(sum(now), before ? sum(before) : 0, 1)
  const bar = (r: MixRow, label: string) => (
    <div className="cur-mixbar">
      <span>{label}</span>
      <div style={{ width: `${(sum(r) / max) * 100}%` }}>
        {FUELS.filter((f) => pos(r[f.id]) > 0).map((f) => (
          <i key={f.id} style={{ flexGrow: pos(r[f.id]), background: f.color }} title={`${f.label} ${fmtMW(r[f.id])}`} />
        ))}
      </div>
      <b>{fmtGW(sum(r))}</b>
    </div>
  )
  const rows = FUELS.map((f) => ({ f, now: now[f.id] ?? 0, d: before ? (now[f.id] ?? 0) - (before[f.id] ?? 0) : undefined })).filter((x) => Math.abs(x.now) > 0.004 * max || Math.abs(x.d ?? 0) > 0.004 * max)
  return (
    <div className="cur-mix">
      {bar(now, `Now, ${fmtClock(now.t)}`)}
      {before && bar(before, 'This time yesterday')}
      <ul className="cur-mixkey">
        {rows.map(({ f, now: v, d }) => (
          <li key={f.id}>
            <i style={{ background: f.color }} />
            <span>{f.label}</span>
            <b>{fmtMW(v)}</b>
            {d !== undefined && <small className={d < -0.02 * max ? 'dn' : d > 0.02 * max ? 'up' : undefined}>{d >= 0 ? '+' : '−'}{fmtMW(Math.abs(d)).replace(' MW', '').replace(' GW', 'k')}</small>}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The last day of generation, stacked by fuel. */
export function MixArea({ s, height = 150 }: { s: IsoSnapshot; height?: number }) {
  const [box, w] = useWidth<HTMLDivElement>(360)
  const rows = useMemo(() => {
    const cut = Date.now() - 26 * 3600e3
    return (s.mix?.rows ?? []).filter((r) => new Date(r.t).getTime() >= cut)
  }, [s.mix])
  if (rows.length < 4) return <div ref={box} />
  const W = Math.max(260, w)
  const H = height
  const pad = { l: 34, r: 6, t: 6, b: 18 }
  const t0 = new Date(rows[0].t).getTime()
  const t1 = new Date(rows.at(-1)!.t).getTime()
  const tops = rows.map((r) => FUELS.reduce((a, f) => a + pos(r[f.id]), 0))
  const max = Math.max(...tops, 1)
  const x = (t: string) => pad.l + ((new Date(t).getTime() - t0) / Math.max(1, t1 - t0)) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b)
  const base = rows.map(() => 0)
  const layers = FUELS.map((f) => {
    const lo = [...base]
    rows.forEach((r, i) => (base[i] += pos(r[f.id])))
    const hi = [...base]
    const up = rows.map((r, i) => `${i ? 'L' : 'M'}${x(r.t).toFixed(1)} ${y(hi[i]).toFixed(1)}`).join('')
    const down = [...rows].reverse().map((r, k) => `L${x(r.t).toFixed(1)} ${y(lo[rows.length - 1 - k]).toFixed(1)}`).join('')
    return { f, d: `${up}${down}Z`, any: hi.some((v, i) => v > lo[i]) }
  })
  const ticks = [0.5, 1].map((k) => k * max)
  const hours: number[] = []
  const first = new Date(t0)
  first.setMinutes(0, 0, 0)
  for (let t = first.getTime(); t <= t1; t += 3600e3) if (t >= t0 && new Date(t).getHours() % 6 === 0) hours.push(t)
  return (
    <div ref={box}>
      <svg className="cur-area" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Generation by fuel, last 24 hours">
        {layers.filter((l) => l.any).map((l) => <path key={l.f.id} d={l.d} fill={l.f.color} opacity="0.9" />)}
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="grid" />
            <text x={pad.l - 4} y={y(v) + 4} textAnchor="end" className="tick">{(v / 1000).toFixed(0)}</text>
          </g>
        ))}
        {hours.map((t) => (
          <text key={t} x={x(new Date(t).toISOString())} y={H - 4} textAnchor="middle" className="tick">
            {new Date(t).getHours() === 0 ? new Date(t).toLocaleDateString([], { weekday: 'short' }) : new Date(t).toLocaleTimeString([], { hour: 'numeric' })}
          </text>
        ))}
      </svg>
    </div>
  )
}

const mixSeries = (s: IsoSnapshot, f: 'wind' | 'solar'): Point[] => (s.mix?.rows ?? []).filter((r) => r[f] !== undefined).map((r) => ({ t: r.t, v: r[f]! }))
/** Wind and solar output against the operator's own forecast. */
export function RenewablesChart({ s }: { s: IsoSnapshot }) {
  const series: ChartSeries[] = [
    { label: 'Wind', color: '#22d3ee', points: mixSeries(s, 'wind') },
    { label: 'Wind forecast', color: '#22d3ee', points: s.windForecast ?? [], dash: true, step: true },
    { label: 'Solar', color: '#facc15', points: mixSeries(s, 'solar') },
    { label: 'Solar forecast', color: '#facc15', points: s.solarForecast ?? [], dash: true, step: true },
  ]
  const from = new Date(Date.now() - 18 * 3600e3).toISOString()
  const to = new Date(Date.now() + 12 * 3600e3).toISOString()
  return <TimeChart series={series} unit="GW" fmt={(v) => (v / 1000).toFixed(1)} from={from} to={to} zero height={170} label="Wind and solar against forecast" />
}

/** Every priced point in the footprint as a bar from the lead hub: where congestion is pushing prices apart. */
export function PriceSpread({ s }: { s: IsoSnapshot }) {
  const priced = s.prices.filter((p) => Number.isFinite(p.rt))
  if (priced.length < 2) return null
  const ref = priced[0].rt!
  const rows = [...priced].sort((a, b) => b.rt! - a.rt!)
  const max = Math.max(15, ...rows.map((p) => Math.abs(p.rt! - ref)))
  return (
    <ul className="cur-spread">
      {rows.map((p) => {
        const d = p.rt! - ref
        return (
          <li key={p.node}>
            <span>{p.label}</span>
            <span className="cur-spread-t">
              <i className={d >= 0 ? 'hi' : 'lo'} style={{ width: `${(Math.abs(d) / max) * 50}%`, [d >= 0 ? 'left' : 'right']: '50%' }} />
            </span>
            <b>{fmtPrice(p.rt)}</b>
          </li>
        )
      })}
    </ul>
  )
}

/** Reserves as a gauge against the operator's floor (or against load where it publishes none). */
export function ReserveGauge({ s }: { s: IsoSnapshot }) {
  const r = s.reserves
  if (!r) return null
  const load = s.load?.actual.at(-1)?.v
  const mark = r.required ?? r.floor
  const scale = mark && mark > 0 ? mark * 3 : load ? load * 0.3 : Math.max(1, Math.abs(r.mw) * 2)
  const share = Math.max(0, Math.min(1, r.mw / scale))
  const floorAt = mark && mark > 0 ? mark / scale : undefined
  const color = floorAt !== undefined ? (r.mw < mark! * (r.required ? 0.9 : 1) ? '#ef4444' : r.mw < mark! * (r.required ? 1 : 1.5) ? '#eab308' : '#22c55e') : r.mw < 0 ? '#ef4444' : load && r.mw / load < 0.06 ? '#eab308' : '#22c55e'
  return (
    <div className="cur-gauge">
      <div className="cur-gauge-t">
        <i style={{ width: `${share * 100}%`, background: color }} />
        {floorAt !== undefined && <u style={{ left: `${floorAt * 100}%` }} title={r.required ? 'Required now' : 'Emergency floor'} />}
      </div>
      <p>
        <b>{fmtMW(r.mw)}</b> {r.label.charAt(0).toLowerCase() + r.label.slice(1)}
        {r.required ? `, against ${fmtMW(r.required)} required` : r.floor ? `; emergency steps start near ${fmtMW(r.floor)}` : ''}.
      </p>
    </div>
  )
}

/** The whole diagnosis for one operator. `compact` drops the charts that need width. */
export function Diagnosis({ id, drivers }: { id: IsoId; drivers: Driver[] }) {
  const { cur } = useApp()
  const s = cur.isos[id]
  const info = isoById(id)!
  if (!s) return <p className="empty sm">No data from {info.short} yet.</p>
  const top = topConstraint(s.constraints)
  const showMix = !!s.mix?.rows.length && sharedBy(cur, (x) => !!x.mix?.rows.length)
  const showRenew = !!(s.windForecast?.length || s.solarForecast?.length) && sharedBy(cur, (x) => !!(x.windForecast?.length || x.solarForecast?.length))
  const showReserves = !!s.reserves && sharedBy(cur, (x) => !!x.reserves)
  const showSpread = s.prices.filter((p) => Number.isFinite(p.rt)).length >= 2
  const showConstraints = s.constraints.length > 0 && sharedBy(cur, (x) => x.constraints.length > 0)
  const nowIso = new Date().toISOString()
  const outNow = s.outages.filter((o) => (!o.start || o.start <= nowIso) && (!o.end || o.end >= nowIso))
  const showOutages = outNow.length > 0 && sharedBy(cur, (x) => x.outages.length > 0)
  return (
    <div className="cur-diag">
      <DriverList drivers={drivers} s={s} />
      {showMix && (
        <section>
          <h3 className="reg-h3">What is running</h3>
          <MixBars s={s} />
          <MixArea s={s} />
          <p className="cur-note">Generation by fuel, GW, last 24 hours. Source: {s.mix!.source}.</p>
        </section>
      )}
      {showRenew && (
        <section>
          <h3 className="reg-h3">Wind and solar against forecast</h3>
          <RenewablesChart s={s} />
        </section>
      )}
      {showSpread && (
        <section>
          <h3 className="reg-h3">Price separation</h3>
          <PriceSpread s={s} />
          <p className="cur-note">Real-time $/MWh. Bars run from {s.prices[0].label}: right is dearer, left is cheaper. Wide bars mean a constraint is splitting the footprint.</p>
        </section>
      )}
      {showConstraints && (
        <section>
          <h3 className="reg-h3">Binding limits{s.constraintSource ? ` · ${s.constraintSource}` : ''}</h3>
          <ol className="cur-constraints">
            {[...s.constraints].sort((a, b) => Math.abs(b.shadow) - Math.abs(a.shadow)).slice(0, 5).map((c, i) => (
              <li key={`${c.name}${i}`}>
                <span className="cur-c-name">
                  <strong>{c.name}</strong>
                  {c.contingency && <small>for loss of {c.contingency}</small>}
                </span>
                <span className="cur-c-bar">
                  <i style={{ width: `${(Math.abs(c.shadow) / Math.max(1, Math.abs(top!.shadow))) * 100}%` }} />
                </span>
                <b>{fmtShadow(c.shadow)}</b>
              </li>
            ))}
          </ol>
        </section>
      )}
      {showOutages && (
        <section>
          <h3 className="reg-h3">Transmission out now ({outNow.length})</h3>
          <ul className="cur-mini">
            {outNow.slice(0, 6).map((o, i) => (
              <li key={`${o.name}${i}`}>
                <small>{o.kind}{o.end ? ` · back ${new Date(o.end).toLocaleDateString([], { month: 'short', day: 'numeric' })}` : ''}</small> {o.name}
              </li>
            ))}
          </ul>
        </section>
      )}
      {showReserves && (
        <section>
          <h3 className="reg-h3">Reserves</h3>
          <ReserveGauge s={s} />
        </section>
      )}
    </div>
  )
}

/**
 * Every priced point on one scale, highest first: the bar is the real-time price, the tick is what the
 * day-ahead market cleared for this hour, so the gap between them is the surprise. The same view for
 * every operator, whether it prices hubs, zones or both.
 */
export function PriceLadder({ s }: { s: IsoSnapshot }) {
  const [all, setAll] = useState(false)
  const rows = s.prices.filter((p) => Number.isFinite(p.rt)).sort((a, b) => b.rt! - a.rt!)
  if (!rows.length) return null
  const vals = rows.flatMap((p) => (Number.isFinite(p.da) ? [p.rt!, p.da!] : [p.rt!]))
  const lo = Math.min(0, ...vals)
  const hi = Math.max(10, ...vals)
  const x = (v: number) => ((v - lo) / (hi - lo)) * 100
  const shown = all ? rows : rows.slice(0, 12)
  return (
    <div className="cur-ladder">
      <p className="cur-ladder-head">
        <span>
          <i /> real-time
        </span>
        <span>
          <u /> day-ahead, this hour
        </span>
        <span>$/MWh{rows[0].at ? `, ${fmtClock(rows[0].at)}` : ''}</span>
      </p>
      {shown.map((p) => {
        const d = Number.isFinite(p.da) ? p.rt! - p.da! : undefined
        return (
          <div key={p.node} className="cur-ladder-row" title={p.congestion !== undefined && Number.isFinite(p.congestion) ? `Congestion ${fmtPrice(p.congestion)}` : undefined}>
            <span>{p.label}</span>
            <span className="cur-ladder-track">
              {lo < 0 && <em style={{ left: `${x(0)}%` }} />}
              <i style={{ left: `${x(Math.min(0, p.rt!))}%`, width: `${Math.max(1, Math.abs(x(p.rt!) - x(0)))}%`, background: priceColor(p.rt) }} />
              {Number.isFinite(p.da) && <u style={{ left: `${x(p.da!)}%` }} />}
            </span>
            <b>{fmtPrice(p.rt)}</b>
            <small className={d === undefined ? undefined : d >= 10 ? 'up' : d <= -10 ? 'dn' : undefined}>{d === undefined ? '' : `${d >= 0 ? '+' : '−'}$${Math.abs(d).toFixed(0)}`}</small>
          </div>
        )
      })}
      {rows.length > 12 && (
        <button className="reg-more" onClick={() => setAll(!all)}>
          {all ? 'Show the top 12' : `Show all ${rows.length} locations`}
        </button>
      )}
    </div>
  )
}
