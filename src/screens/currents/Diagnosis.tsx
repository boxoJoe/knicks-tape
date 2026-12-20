// What is stressing a grid, drawn: the drivers scored side by side, the fuel
// mix against yesterday, wind and solar against the forecast, price separation
// across the footprint, reserves. Every panel is built from fields all the
// operators share, and hides unless at least two operators can fill it.
import { useMemo, useState } from 'react'
import { ISOS, isoById, type IsoId, type IsoSnapshot, type MixRow, type Point } from '../../data/currents'
import { diagnose, FUELS, mixNowAndBefore, priceColor, sharedBy, stress, STRESS_COLOR, STRESS_WORD, topConstraint, type Driver } from '../../data/currents-grid'
import { useApp } from '../../state'
import { fmtClock, fmtGW, fmtMW, fmtPrice, fmtShadow, TimeChart, useWidth, type ChartSeries } from './parts'

const DRIVER_ICON: Record<Driver['id'], string> = { congestion: '⇄', demand: '▲', supply: '◧', reserves: '◔', scarcity: '$', renewables: '≋', thermal: '☢', imports: '⇥', weather: '❄' }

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

/** The drivers as a scored list: four pips each, worst first. */
export function DriverList({ drivers }: { drivers: Driver[] }) {
  const sorted = [...drivers].sort((a, b) => b.score - a.score)
  if (!sorted.length) return <p className="empty sm">No readings from this operator yet.</p>
  return (
    <ul className="cur-drivers">
      {sorted.map((d) => (
        <li key={d.id} className={`s${d.score}`}>
          <span className="cur-d-ico" aria-hidden="true">{DRIVER_ICON[d.id]}</span>
          <span className="cur-d-body">
            <span className="cur-d-h">
              <strong>{d.label}</strong>
              <b>{d.value}</b>
            </span>
            <small>{d.why}</small>
          </span>
          <span className="cur-pips" role="img" aria-label={STRESS_WORD[d.score]}>
            {[1, 2, 3].map((n) => (
              <i key={n} className={d.score >= n ? 'on' : undefined} style={d.score >= n ? { background: STRESS_COLOR[d.score] } : undefined} />
            ))}
          </span>
        </li>
      ))}
    </ul>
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
  const scale = r.floor && r.floor > 0 ? r.floor * 3 : load ? load * 0.3 : Math.max(1, Math.abs(r.mw) * 2)
  const share = Math.max(0, Math.min(1, r.mw / scale))
  const floorAt = r.floor && r.floor > 0 ? r.floor / scale : undefined
  const color = floorAt !== undefined ? (r.mw < r.floor! ? '#ef4444' : r.mw < r.floor! * 1.5 ? '#eab308' : '#22c55e') : r.mw < 0 ? '#ef4444' : load && r.mw / load < 0.06 ? '#eab308' : '#22c55e'
  return (
    <div className="cur-gauge">
      <div className="cur-gauge-t">
        <i style={{ width: `${share * 100}%`, background: color }} />
        {floorAt !== undefined && <u style={{ left: `${floorAt * 100}%` }} title="Emergency floor" />}
      </div>
      <p>
        <b>{fmtMW(r.mw)}</b> {r.label.charAt(0).toLowerCase() + r.label.slice(1)}
        {r.floor ? `; emergency steps start near ${fmtMW(r.floor)}` : ''}.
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
  return (
    <div className="cur-diag">
      <DriverList drivers={drivers} />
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
          <h3 className="reg-h3">Binding limits</h3>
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
