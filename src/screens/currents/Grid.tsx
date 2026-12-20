// Currents' grid visualizer: every RTO/ISO's operations in one place. A map of
// the operators colored by price, then one operator at a time: conditions,
// load against the day-ahead and latest forecasts, hub prices day-ahead and
// real-time, binding transmission constraints, generation and transmission
// outages, and the operator's own event log. Below: nuclear units below full
// power, weather straining the grid, and (with a key) the utilities outside the markets.
import { useMemo, useState } from 'react'
import { ISOS, isoById, type IsoId, type IsoSnapshot } from '../../data/currents'
import { useApp } from '../../state'
import { ago } from '../../lib/time'
import { ExtLink, Mod } from '../register/parts'
import { fmtClock, fmtDay, fmtGW, fmtMW, fmtPrice, fmtShadow, IsoChips, KeyNote, LEVEL_COLOR, nowValue, StatusPill, TimeChart, valueAt, type ChartSeries } from './parts'

const PRICE_COLORS = ['#22d3ee', '#f59e0b', '#a78bfa', '#34d399', '#f472b6', '#60a5fa']
/** A price on the map: cool to hot. */
function heat(p?: number) {
  if (p === undefined || !Number.isFinite(p)) return 'var(--surface2)'
  if (p < 0) return '#1e3a8a'
  const stops: [number, string][] = [
    [0, '#0e7490'],
    [25, '#0891b2'],
    [40, '#16a34a'],
    [60, '#ca8a04'],
    [100, '#ea580c'],
    [250, '#dc2626'],
    [1000, '#7f1d1d'],
  ]
  for (let i = stops.length - 1; i >= 0; i--) if (p >= stops[i][0]) return stops[i][1]
  return stops[0][1]
}

/** Schematic map: each operator a block placed roughly where it sits, filled by its lead hub's real-time price. */
function GridMap({ pick, value }: { pick: (id: IsoId) => void; value: string }) {
  const { cur } = useApp()
  const cw = 84
  const ch = 66
  return (
    <figure className="cur-map">
      <svg viewBox={`0 0 ${6 * cw + 8} ${5 * ch + 8}`} role="img" aria-label="Grid operators by real-time price">
        {ISOS.map((i) => {
          const s = cur.isos[i.id]
          const [cx, cy, w, h] = i.tile
          const price = s?.prices[0]?.rt
          const lvl = s?.status?.level
          const x0 = 4 + cx * cw
          const y0 = 4 + cy * ch
          return (
            <g key={i.id} className={[value === i.id ? 'on' : '', price === undefined ? 'nodata' : ''].join(' ').trim() || undefined} onClick={() => pick(i.id)} style={{ cursor: 'pointer' }}>
              <rect x={x0} y={y0} width={w * cw - 6} height={h * ch - 6} rx="10" fill={heat(price)} style={{ stroke: value === i.id ? 'var(--ink)' : lvl && lvl !== 'normal' ? LEVEL_COLOR[lvl] : 'transparent' }} strokeWidth={value === i.id ? 3 : 2.5} />
              <text x={x0 + 9} y={y0 + 21} className="map-name">
                {i.short}
              </text>
              <text x={x0 + 9} y={y0 + 42} className="map-price">
                {price !== undefined ? fmtPrice(price) : '—'}
              </text>
              {h > 1 && s?.load?.actual.length ? (
                <text x={x0 + 9} y={y0 + 60} className="map-sub">
                  {fmtGW(nowValue(s.load.actual))}
                </text>
              ) : null}
            </g>
          )
        })}
      </svg>
      <figcaption className="cur-heat">
        <span>Real-time $/MWh at each operator’s lead hub</span>
        {[0, 25, 40, 60, 100, 250].map((p) => (
          <i key={p} style={{ background: heat(p + 1) }}>{p}+</i>
        ))}
      </figcaption>
    </figure>
  )
}

/** All seven side by side: price now, load now, how far load is from the forecast. */
function Compare() {
  const { cur } = useApp()
  const rows = ISOS.map((i) => {
    const s = cur.isos[i.id]
    const load = nowValue(s?.load?.actual)
    const t = s?.load?.actual.at(-1)?.t
    const fc = t ? valueAt(s?.load?.dayAhead?.length ? s.load.dayAhead : s?.load?.latest, t) : undefined
    const peak = Math.max(0, ...(s?.load?.latest ?? []).filter((p) => p.t.slice(0, 10) === new Date().toISOString().slice(0, 10)).map((p) => p.v))
    return { i, s, load, miss: load && fc ? ((load - fc) / fc) * 100 : undefined, peak: peak || undefined, rt: s?.prices[0]?.rt, da: s?.prices[0]?.da }
  })
  return (
    <div className="cur-table-wrap">
      <table className="cur-table">
        <thead>
          <tr>
            <th>Operator</th>
            <th>Conditions</th>
            <th className="n">Load now</th>
            <th className="n">vs forecast</th>
            <th className="n">Peak forecast</th>
            <th className="n">RT price</th>
            <th className="n">DA price</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ i, s, load, miss, peak, rt, da }) => (
            <tr key={i.id}>
              <td>
                <i className="dot" style={{ background: i.color }} /> {i.short}
              </td>
              <td>
                <StatusPill s={s?.status} />
              </td>
              <td className="n">{fmtGW(load)}</td>
              <td className={`n ${miss !== undefined && Math.abs(miss) > 3 ? 'warn' : ''}`}>{miss !== undefined ? `${miss >= 0 ? '+' : '−'}${Math.abs(miss).toFixed(1)}%` : '—'}</td>
              <td className="n">{fmtGW(peak)}</td>
              <td className="n" style={{ color: rt !== undefined && rt > 100 ? '#f97316' : undefined }}>{fmtPrice(rt)}</td>
              <td className="n">{fmtPrice(da)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function LoadPanel({ s }: { s: IsoSnapshot }) {
  const L = s.load
  if (!L || (!L.actual.length && !L.latest.length && !L.dayAhead.length)) return <p className="empty sm">No load data from {isoById(s.id)!.short} yet.</p>
  // today in the operator's own zone, out to the end of tomorrow's forecast where there is one
  const start = new Date(Date.now() - 20 * 3600e3).toISOString()
  const end = new Date(Date.now() + 28 * 3600e3).toISOString()
  const series: ChartSeries[] = [
    { label: 'Actual', color: '#22d3ee', points: L.actual, width: 2.6, fill: true },
    { label: 'Day-ahead forecast', color: '#f59e0b', points: L.dayAhead, dash: true, step: true },
    { label: 'Latest forecast', color: '#a78bfa', points: L.latest, dash: true },
    ...(L.cleared?.length ? [{ label: 'Day-ahead cleared', color: '#34d399', points: L.cleared, step: true, width: 1.4 }] : []),
    ...(L.capacity?.length ? [{ label: 'Available capacity', color: '#64748b', points: L.capacity, width: 1.2 }] : []),
  ]
  const peakToday = Math.max(0, ...[...L.latest, ...L.dayAhead].filter((p) => new Date(p.t).toDateString() === new Date().toDateString()).map((p) => p.v))
  const peakAt = [...L.latest, ...L.dayAhead].find((p) => p.v === peakToday)
  return (
    <>
      <div className="cur-kpis">
        <div>
          <span>Load now</span>
          <b>{fmtMW(nowValue(L.actual))}</b>
          <small>{L.actual.at(-1) ? `as of ${fmtClock(L.actual.at(-1)!.t)}` : ''}</small>
        </div>
        <div>
          <span>Today’s forecast peak</span>
          <b>{fmtMW(peakToday || undefined)}</b>
          <small>{peakAt ? `around ${fmtClock(peakAt.t)}` : ''}</small>
        </div>
        {L.capacity?.length ? (
          <div>
            <span>Capacity margin</span>
            <b>{fmtMW((nowValue(L.capacity) ?? 0) - (nowValue(L.actual) ?? 0))}</b>
            <small>available minus load</small>
          </div>
        ) : null}
      </div>
      <TimeChart series={series} unit="GW" fmt={(v) => fmtGW(v).replace(' GW', '')} from={start} to={end} label={`${s.id} load and forecasts`} />
      <p className="cur-note">GW. Day-ahead forecast is the operator’s forecast made the day before{s.id === 'MISO' ? ' (MISO publishes the day-ahead cleared load and its medium-term forecast)' : ''}; latest forecast is its newest intraday run.</p>
    </>
  )
}

function PricePanel({ s }: { s: IsoSnapshot }) {
  const [market, setMarket] = useState<'both' | 'DA' | 'RT'>('both')
  const labels = [...new Set(s.series.map((x) => x.label))].slice(0, 5)
  const color = (l: string) => PRICE_COLORS[labels.indexOf(l) % PRICE_COLORS.length]
  const series: ChartSeries[] = s.series
    .filter((x) => labels.includes(x.label) && (market === 'both' || x.market === market))
    .map((x) => ({ label: `${x.label} ${x.market}`, color: color(x.label), points: x.points, dash: x.market === 'DA', step: x.market === 'DA', width: x.market === 'RT' ? 2 : 1.6 }))
  const start = new Date(Date.now() - 20 * 3600e3).toISOString()
  const end = new Date(Date.now() + 12 * 3600e3).toISOString()
  return (
    <>
      {s.prices.length ? (
        <div className="cur-table-wrap">
          <table className="cur-table">
            <thead>
              <tr>
                <th>Location</th>
                <th className="n">Real-time</th>
                <th className="n">Day-ahead</th>
                <th className="n">RT − DA</th>
                <th className="n">Congestion</th>
              </tr>
            </thead>
            <tbody>
              {s.prices.map((p) => {
                const spread = p.rt !== undefined && p.da !== undefined ? p.rt - p.da : undefined
                return (
                  <tr key={p.node}>
                    <td>{p.label}</td>
                    <td className="n">
                      <span className="cur-heatdot" style={{ background: heat(p.rt) }} />
                      {fmtPrice(p.rt)}
                    </td>
                    <td className="n">{fmtPrice(p.da)}</td>
                    <td className={`n ${spread !== undefined && Math.abs(spread) > 20 ? 'warn' : ''}`}>{spread !== undefined ? fmtPrice(spread) : '—'}</td>
                    <td className="n">{fmtPrice(p.congestion)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="cur-note">$/MWh{s.prices[0]?.at ? `, interval ending ${fmtClock(s.prices[0].at)}` : ''}. Day-ahead is this hour’s cleared price.</p>
        </div>
      ) : (
        <p className="empty sm">No price data from {isoById(s.id)!.short} yet.</p>
      )}
      {series.length > 0 && (
        <>
          <div className="chips sm">
            {(['both', 'DA', 'RT'] as const).map((m) => (
              <button key={m} className={market === m ? 'chip on' : 'chip'} onClick={() => setMarket(m)}>
                {m === 'both' ? 'Day-ahead + real-time' : m === 'DA' ? 'Day-ahead' : 'Real-time'}
              </button>
            ))}
          </div>
          <TimeChart series={series} unit="$/MWh" fmt={(v) => `$${Math.round(v)}`} from={start} to={end} label={`${s.id} hub prices`} />
          <p className="cur-note">Dashed steps: day-ahead hourly prices. Solid: real-time five-minute prices, collected every five minutes.</p>
        </>
      )}
    </>
  )
}

function ConstraintPanel({ s }: { s: IsoSnapshot }) {
  const [m, setM] = useState<'RT' | 'DA'>(s.constraints.some((c) => c.market === 'RT') ? 'RT' : 'DA')
  const list = s.constraints.filter((c) => c.market === m).sort((a, b) => Math.abs(b.shadow) - Math.abs(a.shadow))
  const max = Math.max(1, ...list.map((c) => Math.abs(c.shadow)))
  const has = (x: 'RT' | 'DA') => s.constraints.some((c) => c.market === x)
  if (!s.constraints.length) return <p className="empty sm">{s.id === 'ERCOT' ? 'ERCOT posts its shadow prices only through its registered API.' : s.id === 'ISONE' ? 'ISO-NE posts binding constraints only through its registered web services.' : `No binding constraints from ${isoById(s.id)!.short} right now.`}</p>
  return (
    <>
      <div className="chips sm">
        {(['RT', 'DA'] as const).filter(has).map((x) => (
          <button key={x} className={m === x ? 'chip on' : 'chip'} onClick={() => setM(x)}>
            {x === 'RT' ? 'Real-time, now' : 'Day-ahead, today'} ({s.constraints.filter((c) => c.market === x).length})
          </button>
        ))}
      </div>
      <ol className="cur-constraints">
        {list.slice(0, 25).map((c, i) => (
          <li key={`${c.name}|${c.contingency}|${i}`}>
            <span className="cur-c-name">
              <strong>{c.name}</strong>
              {c.contingency && <small>for loss of {c.contingency}</small>}
            </span>
            <span className="cur-c-bar">
              <i style={{ width: `${(Math.abs(c.shadow) / max) * 100}%` }} />
            </span>
            <b>{fmtShadow(c.shadow)}</b>
            {c.market === 'DA' && c.hours && <small className="cur-c-h">{c.hours} h</small>}
          </li>
        ))}
      </ol>
      <p className="cur-note">Shadow price ($/MWh): what one more megawatt of room on the facility would be worth. {m === 'DA' ? 'Day-ahead: the highest price across the hours it binds.' : 'Real-time: the latest interval.'}</p>
    </>
  )
}

function OutagePanel({ s }: { s: IsoSnapshot }) {
  const { cur } = useApp()
  const reactors = cur.reactors.filter((r) => r.iso === s.id && r.power < 100)
  const nothing = !s.outageTotals.length && !s.outages.length && !s.outageSeries?.length && !reactors.length
  if (nothing) return <p className="empty sm">{s.id === 'PJM' ? '' : `No outage data from ${isoById(s.id)!.short} yet.`}</p>
  return (
    <>
      {s.outageTotals.length > 0 && (
        <div className="cur-kpis">
          {s.outageTotals.map((o) => (
            <div key={o.label}>
              <span>{o.label}</span>
              <b>{fmtMW(o.total)}</b>
              <small>{o.unplanned !== undefined ? `${fmtMW(o.unplanned)} forced · ${fmtMW(o.planned)} planned` : o.at ? fmtDay(o.at) : ''}</small>
            </div>
          ))}
        </div>
      )}
      {s.outageSeries?.map((x) => <TimeChart key={x.label} series={[{ label: x.label, color: '#f97316', points: x.points, fill: true }]} unit="GW" fmt={(v) => fmtGW(v).replace(' GW', '')} label={x.label} zero />)}
      {reactors.length > 0 && (
        <>
          <h3 className="reg-h3">Nuclear units below full power ({cur.reactorDate ? fmtDay(cur.reactorDate + 'T12:00:00Z') : 'NRC'})</h3>
          <ul className="cur-reactors">
            {reactors.map((r) => (
              <li key={r.unit}>
                <span>{r.unit}</span>
                <span className="cur-c-bar">
                  <i style={{ width: `${r.power}%`, background: r.power === 0 ? '#ef4444' : '#f59e0b' }} />
                </span>
                <b>{r.power}%</b>
                {r.prior !== undefined && r.prior !== r.power && <small>was {r.prior}%</small>}
              </li>
            ))}
          </ul>
        </>
      )}
      {s.outages.length > 0 && (
        <>
          <h3 className="reg-h3">Transmission outages, now and next 7 days ({s.outages.length})</h3>
          <div className="cur-table-wrap">
            <table className="cur-table">
              <thead>
                <tr>
                  <th>Equipment</th>
                  <th>Type</th>
                  <th>Out</th>
                  <th>Back</th>
                  <th>Owner</th>
                </tr>
              </thead>
              <tbody>
                {s.outages.slice(0, 60).map((o, i) => (
                  <tr key={i} className={o.start && o.start <= new Date().toISOString() ? 'now' : undefined}>
                    <td>{o.name}</td>
                    <td>{o.kind}</td>
                    <td>{o.start ? fmtDay(o.start, { month: 'short', day: 'numeric', hour: 'numeric' }) : ''}</td>
                    <td>{o.end ? fmtDay(o.end, { month: 'short', day: 'numeric', hour: 'numeric' }) : ''}</td>
                    <td>{o.owner}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  )
}

function IsoPanel({ id }: { id: IsoId }) {
  const { cur } = useApp()
  const info = isoById(id)!
  const s: IsoSnapshot = cur.isos[id] ?? { id, prices: [], series: [], constraints: [], outages: [], outageTotals: [], events: [] }
  const needsKey = id === 'PJM' && cur.notes.includes('PJM_API_KEY')
  const alerts = cur.alerts.filter((a) => a.isos.includes(id))
  return (
    <div className="cur-iso" style={{ ['--iso' as string]: info.color }}>
      <header className="cur-iso-h">
        <h2>{info.name}</h2>
        <StatusPill s={s.status} />
        <small>{s.updatedAt ? `Updated ${ago(s.updatedAt)} ago` : 'Waiting for the first update'} · <ExtLink href={info.site}>{info.site.replace('https://www.', '')}</ExtLink></small>
      </header>
      {s.status?.note && <p className="cur-status-note">{s.status.note}</p>}
      {needsKey && <KeyNote name="PJM_API_KEY" what="PJM publishes its live data through Data Miner 2, which takes a free account. Until then PJM’s load and day-ahead forecast come from EIA (if that key is set)." />}
      <Mod title="Load and forecasts">
        <LoadPanel s={s} />
      </Mod>
      <Mod title="Prices">
        <PricePanel s={s} />
      </Mod>
      <Mod title="Transmission constraints">
        <ConstraintPanel s={s} />
      </Mod>
      <Mod title="Outages">
        <OutagePanel s={s} />
      </Mod>
      {alerts.length > 0 && (
        <Mod title="Weather on this grid" note="National Weather Service warnings in the footprint">
          <WeatherList alerts={alerts} />
        </Mod>
      )}
      {s.events.length > 0 && (
        <Mod title="Operator event log" note="As posted">
          <ul className="cur-events">
            {s.events.slice(0, 15).map((e, i) => (
              <li key={i}>
                <b>{fmtClock(e.t)}</b> {e.text}
              </li>
            ))}
          </ul>
        </Mod>
      )}
    </div>
  )
}

function WeatherList({ alerts }: { alerts: { id: string; event: string; area: string; ends?: string; url: string; isos: string[] }[] }) {
  return (
    <ul className="cur-wx">
      {alerts.slice(0, 20).map((a) => (
        <li key={a.id}>
          <span className={/warning/i.test(a.event) ? 'w' : 'a'}>{a.event}</span>
          <span>
            {a.area}
            <small>
              {a.isos.join(', ')}
              {a.ends ? ` · until ${fmtDay(a.ends, { weekday: 'short', hour: 'numeric' })}` : ''}
            </small>
          </span>
        </li>
      ))}
    </ul>
  )
}

function OutsideMarkets() {
  const { cur } = useApp()
  const [ba, setBa] = useState('SOCO')
  if (cur.notes.includes('EIA_API_KEY') && !cur.eia.length) return <KeyNote name="EIA_API_KEY" what="Hourly demand and day-ahead forecasts for Southern Company, TVA, Duke, FPL, Bonneville, PacifiCorp and other utilities outside the RTO markets come from EIA’s grid monitor, which takes a free key." />
  const s = cur.eia.find((x) => x.ba === ba) ?? cur.eia[0]
  if (!s) return null
  return (
    <>
      <div className="chips sm">
        {cur.eia.filter((x) => x.ba !== 'PJM').map((x) => (
          <button key={x.ba} className={s.ba === x.ba ? 'chip on' : 'chip'} onClick={() => setBa(x.ba)}>
            {x.name}
          </button>
        ))}
      </div>
      <TimeChart series={[{ label: 'Demand', color: '#22d3ee', points: s.demand, fill: true }, { label: 'Day-ahead forecast', color: '#f59e0b', points: s.forecast, dash: true, step: true }]} unit="MW, hourly (EIA)" fmt={(v) => fmtGW(v).replace(' GW', '')} label={`${s.name} demand`} />
    </>
  )
}

export function Grid() {
  const app = useApp()
  const { cur } = app
  const pick = (ISOS.some((i) => i.id === app.isoPick) ? app.isoPick : 'PJM') as IsoId
  const reactorsDown = useMemo(() => cur.reactors.filter((r) => r.power < 100).sort((a, b) => a.power - b.power), [cur.reactors])
  const offline = reactorsDown.filter((r) => r.power === 0).length
  return (
    <div className="screen cur-grid">
      <Mod title="The grid now" note={cur.updatedAt ? `Updated ${ago(cur.updatedAt)} ago · rebuilt every 5 minutes` : undefined}>
        <GridMap pick={app.setIsoPick} value={pick} />
        <Compare />
      </Mod>
      <IsoChips value={pick} onChange={app.setIsoPick} />
      <IsoPanel id={pick} />
      <Mod title="Nuclear fleet" note={cur.reactorDate ? `NRC daily status, ${fmtDay(cur.reactorDate + 'T12:00:00Z')}` : 'NRC daily status'}>
        {cur.reactors.length ? (
          <>
            <p className="cur-sub">
              <b>{cur.reactors.length - reactorsDown.length}</b> of {cur.reactors.length} units at full power · <b>{reactorsDown.length - offline}</b> reduced · <b>{offline}</b> offline
            </p>
            <ul className="cur-reactors">
              {reactorsDown.slice(0, 30).map((r) => (
                <li key={r.unit}>
                  <span>
                    {r.unit} {r.iso && <small>{isoById(r.iso)?.short}</small>}
                  </span>
                  <span className="cur-c-bar">
                    <i style={{ width: `${r.power}%`, background: r.power === 0 ? '#ef4444' : '#f59e0b' }} />
                  </span>
                  <b>{r.power}%</b>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="empty sm">Waiting for the NRC’s daily report.</p>
        )}
      </Mod>
      <Mod title="Weather straining the grid" note="Heat, cold, winter storms, wind and fire warnings by operator">
        {cur.alerts.length ? <WeatherList alerts={cur.alerts} /> : <p className="empty sm">No grid-relevant weather warnings right now.</p>}
      </Mod>
      <Mod title="Outside the markets" note="Southeast and Western utilities: demand and day-ahead forecast">
        <OutsideMarkets />
      </Mod>
    </div>
  )
}
