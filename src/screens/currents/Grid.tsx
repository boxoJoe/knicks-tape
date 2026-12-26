// Currents' grid visualizer: every RTO/ISO's operations in one place. A map of
// the operators colored by price, then one operator at a time: conditions,
// load against the day-ahead and latest forecasts, hub prices day-ahead and
// real-time, binding transmission constraints, generation and transmission
// outages, the weather warnings in its footprint on a map, and its own event log.
// The utilities outside the markets have their own half. Below either: the nuclear units of the
// region being read, with every other region's behind a dropdown.
import { Fragment, useState, type ReactNode } from 'react'
import { constraintKey, ISOS, isoById, outageKey, trackPoints, type IsoId, type IsoSnapshot, type Reactor, type ZoneLoad } from '../../data/currents'
import type { GridAsk } from '../../data/currents-search'
import { handoff } from '../../data/planning-state'
import { useApp } from '../../state'
import { ago } from '../../lib/time'
import { ExtLink, Mod } from '../register/parts'
import { boardGroups, WHOLE } from '../../data/currents-reserves'
import { capacityMargin, leadReservePrice, priceColor, sharedBy, STRESS_COLOR } from '../../data/currents-grid'
import { useArrive } from './arrive'
import { DriverList, MixArea, MixBars, PriceLadder, RenewablesChart, ReserveGauge, StressBadge, useDiagnosis } from './Diagnosis'
import { WeatherSection } from './Weather'
import { DropBar, fmtClock, fmtDay, fmtGW, fmtMW, fmtPrice, fmtShadow, Folded, IsoChips, KeyNote, nowValue, StatusPill, TimeChart, valueAt, type ChartSeries } from './parts'


/** All seven side by side: price now, load now, how far load is from the forecast. */
function Compare({ onOpen }: { onOpen: (id: IsoId) => void }) {
  const { cur } = useApp()
  const [open, setOpen] = useState<IsoId | null>(null)
  const diag = useDiagnosis()
  const rows = ISOS.map((i) => {
    const s = cur.isos[i.id]
    const load = nowValue(s?.load?.actual)
    const t = s?.load?.actual.at(-1)?.t
    const fc = t ? valueAt(s?.load?.dayAhead?.length ? s.load.dayAhead : s?.load?.latest, t) : undefined
    const peak = Math.max(0, ...(s?.load?.latest ?? []).filter((p) => p.t.slice(0, 10) === new Date().toISOString().slice(0, 10)).map((p) => p.v))
    const res = s ? (s.reserves ?? capacityMargin(s)) : undefined
    const rp = leadReservePrice(s)
    return { i, s, load, res, rp, miss: load && fc ? ((load - fc) / fc) * 100 : undefined, peak: peak || undefined, rt: s?.prices[0]?.rt, da: s?.prices[0]?.da }
  })
  const rpShared = sharedBy(cur, (x) => !!x.reservePrices?.rows.length)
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
            <th className="n">Reserves</th>
            {rpShared && <th className="n">Reserve price</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ i, s, load, res, rp, miss, peak, rt, da }) => (
            <Fragment key={i.id}>
            <tr className={open === i.id ? 'open' : undefined}>
              <td>
                <button className="cur-rowdrop" onClick={() => setOpen(open === i.id ? null : i.id)} aria-expanded={open === i.id} aria-label={`${i.short}: why it reads ${diag[i.id].score ? 'stressed' : 'normal'}`}>
                  <i className="dot" style={{ background: i.color }} /> {i.short}
                  <u aria-hidden="true" />
                </button>
              </td>
              <td>
                {s && (s.prices.length > 0 || !!s.load?.actual.length) ? <StressBadge score={diag[i.id].score} /> : <StatusPill s={s?.status} />}
              </td>
              <td className="n">{fmtGW(load)}</td>
              <td className={`n ${miss !== undefined && Math.abs(miss) > 3 ? 'warn' : ''}`}>{miss !== undefined ? `${miss >= 0 ? '+' : '−'}${Math.abs(miss).toFixed(1)}%` : '—'}</td>
              <td className="n">{fmtGW(peak)}</td>
              <td className="n" style={{ color: rt !== undefined && rt > 100 ? '#f97316' : undefined }}>{fmtPrice(rt)}</td>
              <td className="n">{fmtPrice(da)}</td>
              <td className={`n ${res && res.floor && res.mw < res.floor * 1.5 ? 'warn' : ''}`} title={res?.label}>
                {res && Number.isFinite(res.mw) ? fmtMW(res.mw) : '—'}
                {res && load ? <small> {((res.mw / load) * 100).toFixed(0)}%</small> : null}
              </td>
              {rpShared && (
                <td className={`n ${rp && rp.price >= 100 ? 'warn' : ''}`} title={rp ? `${rp.product}${rp.zone ? `, ${rp.zone}` : ''}` : undefined}>
                  {rp ? fmtPrice(rp.price) : '—'}
                </td>
              )}
            </tr>
            {open === i.id && (
              <tr className="cur-rowmore">
                <td colSpan={rpShared ? 9 : 8}>
                  <div>
                    <ul>
                      {diag[i.id].drivers.filter((d) => d.group === 'signal').sort((a, b) => b.score - a.score).map((d) => (
                        <li key={d.id} style={{ ['--c' as string]: STRESS_COLOR[d.score] }}>
                          <b>{d.label}</b> {d.why}
                        </li>
                      ))}
                    </ul>
                    <button className="reg-more" onClick={() => onOpen(i.id)}>Everything on {i.short}</button>
                  </div>
                </td>
              </tr>
            )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** What an area is using now: its last reading, or its forecast for this hour where load is posted a day late. */
function areaNow(z: ZoneLoad): { v?: number; forecast: boolean } {
  const last = z.actual.at(-1)
  if (last && last.t > new Date(Date.now() - 6 * 3600e3).toISOString()) return { v: last.v, forecast: false }
  return { v: valueAt(z.forecast, new Date().toISOString()), forecast: true }
}

/** Every load area of one operator, largest first; a tap opens its chart. */
function AreaLadder({ zones, onPick }: { zones: ZoneLoad[]; onPick: (name: string) => void }) {
  const rows = zones.map((z) => ({ z, ...areaNow(z) })).sort((a, b) => (b.v ?? 0) - (a.v ?? 0))
  const max = Math.max(1, ...rows.map((r) => r.v ?? 0))
  return (
    <>
      <ul className="cur-out">
        {rows.map(({ z, v, forecast }) => (
          <li key={z.name}>
            <button onClick={() => onPick(z.name)}>
              <span>{z.name}</span>
              <span className="cur-c-bar">
                <i style={{ width: `${((v ?? 0) / max) * 100}%`, background: '#22d3ee' }} />
              </span>
              <b>{fmtMW(v)}</b>
              <small>{v === undefined ? '' : forecast ? 'forecast' : 'actual'}</small>
            </button>
          </li>
        ))}
      </ul>
      <p className="cur-note">Tap an area for its chart.</p>
    </>
  )
}

function LoadPanel({ s, height, pick }: { s: IsoSnapshot; height?: number; pick?: string }) {
  const { cur } = useApp()
  const capShared = sharedBy(cur, (x) => !!x.load?.capacity?.length)
  const clearedShared = sharedBy(cur, (x) => !!x.load?.cleared?.length)
  const [zone, setZone] = useState(pick ?? '')
  const [areas, setAreas] = useState(false)
  const zones = sharedBy(cur, (x) => !!x.zones?.length) ? (s.zones ?? []) : []
  const z = zones.find((x) => x.name === zone)
  const picker = zones.length > 0 && (
    <label className="cur-pick wide">
      Area
      <select value={z ? z.name : ''} onChange={(e) => setZone(e.target.value)} aria-label="Load area">
        <option value="">All of {isoById(s.id)!.short}</option>
        {zones.map((x) => (
          <option key={x.name} value={x.name}>
            {x.name}
            {x.forecast.length || x.actual.length ? ` · ${fmtMW(areaNow(x).v)}` : ''}
          </option>
        ))}
      </select>
    </label>
  )
  if (z) {
    const nowIso = new Date().toISOString()
    const last = z.actual.at(-1)
    // ERCOT and MISO post load by zone the day after: the forecast says what is happening now
    const late = !!last && last.t < new Date(Date.now() - 6 * 3600e3).toISOString() && z.forecast.length > 0
    // SPP's headline load is its eastern area alone, so its two areas are measured against their sum
    const whole = !last ? undefined : s.id === 'SPP' ? zones.reduce((a, x) => a + (x.actual.find((p) => p.t === last.t)?.v ?? 0), 0) : valueAt(s.load?.actual, last.t)
    const ahead = z.forecast.filter((p) => p.t > nowIso)
    const peak = ahead.reduce<{ t: string; v: number } | undefined>((a, b) => (!a || b.v > a.v ? b : a), undefined)
    return (
      <>
        {picker}
        <div className="cur-kpis">
          <div>
            <span>{late ? 'Forecast now' : 'Load'}</span>
            <b>{fmtMW(late ? valueAt(z.forecast, nowIso) : last?.v)}</b>
            <small>{late ? `load is posted a day later, through ${fmtDay(last!.t, { weekday: 'short', hour: 'numeric' })}` : last ? `hour of ${fmtClock(last.t)}` : 'no reading yet'}</small>
          </div>
          {last && whole && !late ? (
            <div>
              <span>Share of {isoById(s.id)!.short}</span>
              <b>{((last.v / whole) * 100).toFixed(0)}%</b>
              <small>of load in that hour</small>
            </div>
          ) : null}
          {peak ? (
            <div>
              <span>Forecast peak ahead</span>
              <b>{fmtMW(peak.v)}</b>
              <small>around {fmtClock(peak.t)}</small>
            </div>
          ) : null}
        </div>
        <TimeChart
          series={[
            { label: 'Actual', color: '#22d3ee', points: z.actual, width: 2.6, fill: true },
            { label: 'Forecast', color: '#a78bfa', points: z.forecast, dash: true },
          ]}
          unit="GW"
          fmt={(v) => fmtGW(v).replace(' GW', '')}
          from={new Date(Date.now() - (late ? 46 : 24) * 3600e3).toISOString()}
          to={new Date(Date.now() + 28 * 3600e3).toISOString()}
          height={height}
          label={`${z.name} load and forecast`}
        />
        <p className="cur-note">GW, hourly, from the operator’s own postings. {z.forecast.length ? 'The forecast is the operator’s newest run for this area.' : 'The operator publishes no forecast for this area.'}</p>
      </>
    )
  }
  const L = s.load
  if (!L || (!L.actual.length && !L.latest.length && !L.dayAhead.length)) return <>{picker}<p className="empty sm">No load data from {isoById(s.id)!.short} yet.</p></>
  // today in the operator's own zone, out to the end of tomorrow's forecast where there is one
  const start = new Date(Date.now() - 20 * 3600e3).toISOString()
  const end = new Date(Date.now() + 28 * 3600e3).toISOString()
  const series: ChartSeries[] = [
    { label: 'Actual', color: '#22d3ee', points: L.actual, width: 2.6, fill: true },
    { label: 'Day-ahead forecast', color: '#f59e0b', points: L.dayAhead, dash: true, step: true },
    { label: 'Latest forecast', color: '#a78bfa', points: L.latest, dash: true },
    ...(L.cleared?.length && clearedShared ? [{ label: 'Day-ahead cleared', color: '#34d399', points: L.cleared, step: true, width: 1.4 }] : []),
    ...(L.capacity?.length && capShared ? [{ label: 'Available capacity', color: '#64748b', points: L.capacity, width: 1.2 }] : []),
  ]
  const peakToday = Math.max(0, ...[...L.latest, ...L.dayAhead].filter((p) => new Date(p.t).toDateString() === new Date().toDateString()).map((p) => p.v))
  const peakAt = [...L.latest, ...L.dayAhead].find((p) => p.v === peakToday)
  return (
    <>
      {picker}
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
        {L.capacity?.length && capShared ? (
          <div>
            <span>Capacity margin</span>
            <b>{fmtMW((nowValue(L.capacity) ?? 0) - (nowValue(L.actual) ?? 0))}</b>
            <small>available minus load</small>
          </div>
        ) : null}
      </div>
      <TimeChart series={series} unit="GW" fmt={(v) => fmtGW(v).replace(' GW', '')} from={start} to={end} height={height} label={`${s.id} load and forecasts`} />
      <p className="cur-note">GW. Day-ahead forecast is the operator’s forecast made the day before; latest forecast is its newest intraday run.</p>
      {zones.length > 1 && (
        <>
          <DropBar open={areas} onToggle={() => setAreas(!areas)}>{areas ? 'Hide the areas' : `Compare all ${zones.length} areas`}</DropBar>
          {areas && <AreaLadder zones={zones} onPick={setZone} />}
        </>
      )}
    </>
  )
}

/** One priced place at a time: its real-time and day-ahead price now, and both through the day. */
function PricePanel({ s, height, pick }: { s: IsoSnapshot; height?: number; pick?: string }) {
  const rows = s.prices.filter((p) => Number.isFinite(p.rt) || Number.isFinite(p.da))
  const [node, setNode] = useState(pick ?? rows[0]?.node ?? '')
  const [all, setAll] = useState(false)
  const p = rows.find((x) => x.node === node) ?? rows[0]
  if (!p) return <p className="empty sm">No price data from {isoById(s.id)!.short} yet.</p>
  const rt5 = s.series.find((x) => x.market === 'RT' && x.label === p.label)?.points ?? []
  const track = trackPoints(s.rtTable?.find((x) => x.label === p.label))
  // five-minute points where they are kept, the 15-minute track for every other place
  const rt = rt5.length > track.length ? rt5 : track
  const da = (s.daTable?.find((x) => x.label === p.label) ?? s.series.find((x) => x.market === 'DA' && x.label === p.label))?.points ?? []
  const live = Number.isFinite(p.rt)
  const gap = live && Number.isFinite(p.da) ? p.rt! - p.da! : undefined
  const series: ChartSeries[] = [
    { label: 'Real-time', color: '#22d3ee', points: rt, width: 2.4, fill: true },
    { label: 'Day-ahead', color: '#f59e0b', points: da, dash: true, step: true, width: 1.8 },
  ]
  const start = new Date(Date.now() - 24 * 3600e3).toISOString()
  const end = new Date(Date.now() + 24 * 3600e3).toISOString()
  const hubs = rows.filter((x) => !/zone/i.test(x.label))
  const zones = rows.filter((x) => /zone/i.test(x.label))
  const opt = (x: (typeof rows)[number]) => (
    <option key={x.node} value={x.node}>
      {x.label} · {Number.isFinite(x.rt) ? fmtPrice(x.rt) : `${fmtPrice(x.da)} day-ahead`}
    </option>
  )
  return (
    <>
      <label className="cur-pick wide">
        Location
        <select value={p.node} onChange={(e) => setNode(e.target.value)} aria-label="Price location">
          {zones.length > 0 && hubs.length > 0 ? (
            <>
              <optgroup label="Hubs">{hubs.map(opt)}</optgroup>
              <optgroup label="Zones">{zones.map(opt)}</optgroup>
            </>
          ) : (
            rows.map(opt)
          )}
        </select>
      </label>
      <div className="cur-kpis">
        <div>
          <span>Real-time</span>
          <b style={{ color: live ? priceColor(p.rt) : undefined }}>{live ? fmtPrice(p.rt) : '—'}</b>
          <small>{!live ? 'not published live for this place' : p.at ? `as of ${fmtClock(p.at)}` : '$/MWh'}</small>
        </div>
        <div>
          <span>Day-ahead, this hour</span>
          <b>{fmtPrice(p.da)}</b>
          <small>{!live ? 'what the day-ahead market cleared' : gap === undefined ? 'not posted for this place' : `real time is ${gap >= 0 ? '+' : '−'}$${Math.abs(gap).toFixed(2)}`}</small>
        </div>
        {p.congestion !== undefined && Number.isFinite(p.congestion) && (
          <div>
            <span>Congestion part</span>
            <b>{fmtPrice(p.congestion)}</b>
            <small>of the real-time price</small>
          </div>
        )}
      </div>
      <TimeChart series={series} unit="$/MWh" fmt={(v) => `$${Math.round(v)}`} from={start} to={end} height={height} label={`${p.label} prices`} />
      <p className="cur-note">Solid: real-time, collected every five minutes{rt === track && rt.length ? ' and kept in 15-minute steps' : ''}. Dashed steps: day-ahead hourly prices{da.length ? ', through tomorrow once that market has cleared' : ' (not posted for this place)'}.</p>
      <DropBar open={all} onToggle={() => setAll(!all)}>
        {all ? 'Hide the comparison' : `Compare the ${rows.filter((x) => Number.isFinite(x.rt)).length} live locations`}
      </DropBar>
      {all && <PriceLadder s={s} />}
    </>
  )
}

// Said under the table where an operator's regions need explaining.
const RESERVE_NOTE: Partial<Record<IsoId, string>> = {
  PJM: 'PJM posts real-time prices openly; its day-ahead ones are read once a day through Grid Status.',
  SPP: 'SPP runs two separate grids: its main eastern footprint, which sets the headline price, and a western one. Reserves in one cannot serve the other.',
  CAISO: 'California’s regions sit inside one another, and each figure is that region’s own part of the price.',
  ISONE: 'Energy reserve is what the day-ahead market pays to cover any gap between cleared supply and forecast load. Day-ahead prices are for all of New England.',
}
/** Every reserve product the operator buys, by region: real-time beside day-ahead. Regions with the same prices share a line. */
function ReservePrices({ s }: { s: IsoSnapshot }) {
  const b = s.reserveBoard
  const cell = (v?: number) => (v === undefined ? '—' : fmtPrice(v))
  if (!b) return null
  return (
    <>
      <div className="cur-table-wrap">
        <table className="cur-table cur-rp">
          <thead>
            <tr>
              <th>Product</th>
              <th className="n">Real-time</th>
              <th className="n">Day-ahead</th>
              <th className="n">DA high</th>
            </tr>
          </thead>
          {boardGroups(b.rows).map((g) => (
            <tbody key={g.product}>
              {g.lines.map((l, i) => (
                <tr key={l.areas[0]} className={(l.rt ?? l.da ?? 0) >= 100 ? 'hot' : undefined}>
                  <td>
                    {i === 0 && <strong>{g.product}</strong>}
                    {!(g.lines.length === 1 && l.areas[0] === WHOLE) && <small>{g.lines.length === 1 && l.areas.length > 1 ? 'All regions' : l.areas.join(', ')}</small>}
                  </td>
                  <td className="n"><b>{cell(l.rt)}</b></td>
                  <td className="n">{cell(l.da)}</td>
                  <td className="n">{cell(l.high)}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      <p className="cur-note">$ per MW of reserve for an hour{b.rtAt ? `, real-time as of ${fmtClock(b.rtAt)}` : ''}. Day-ahead is what that market cleared for this hour, and DA high is its dearest hour today. Near zero means reserves are plentiful; prices climb into the hundreds when the operator is short. {RESERVE_NOTE[s.id]}</p>
    </>
  )
}

function ConstraintPanel({ s, pick }: { s: IsoSnapshot; pick?: string }) {
  const [m, setM] = useState<'RT' | 'DA'>(pick ? (pick.slice(0, 2) as 'RT' | 'DA') : s.constraints.some((c) => c.market === 'RT') ? 'RT' : 'DA')
  const list = s.constraints.filter((c) => c.market === m).sort((a, b) => Math.abs(b.shadow) - Math.abs(a.shadow))
  const max = Math.max(1, ...list.map((c) => Math.abs(c.shadow)))
  const has = (x: 'RT' | 'DA') => s.constraints.some((c) => c.market === x)
  if (!s.constraints.length) return <p className="empty sm">No binding constraints from {isoById(s.id)!.short} right now.</p>
  return (
    <>
      <div className="chips sm">
        {(['RT', 'DA'] as const).filter(has).map((x) => (
          <button key={x} className={m === x ? 'chip on' : 'chip'} onClick={() => setM(x)}>
            {x === 'RT' ? 'Real-time, now' : 'Day-ahead, today'} ({s.constraints.filter((c) => c.market === x).length})
          </button>
        ))}
      </div>
      <Folded key={m} items={list} first={8} what="constraints" asked={(c) => constraintKey(c) === pick}>
        {(shown) => (
      <ol className="cur-constraints">
        {shown.map((c, i) => (
          <li id={constraintKey(c) === pick ? 'cur-asked' : undefined} key={`${c.name}|${c.contingency}|${i}`}>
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
        )}
      </Folded>
      <p className="cur-note">{s.constraintSource ? `Read hourly through ${s.constraintSource}. ` : ''}Shadow price ($/MWh): what one more megawatt of room on the facility would be worth. {m === 'DA' ? 'Day-ahead: the highest price across the hours it binds.' : `Real-time: the latest interval${s.id === 'ERCOT' && s.constraints[0]?.at ? `, ${fmtClock(s.constraints[0].at)}; ERCOT posts these once an hour` : ''}.`}</p>
    </>
  )
}

// Where each operator's generation outage figures come from: its own daily posting.
const OUTAGE_SOURCE: Partial<Record<IsoSnapshot['id'], string>> = {
  ERCOT: "ERCOT's generation outages dashboard",
  MISO: "MISO's regional look-ahead market report, posted daily",
  SPP: "SPP's Capacity of Generation on Outage report, posted each morning",
  CAISO: "California ISO's aggregated generation outage report (OASIS); it counts capacity that is derated, such as hydro short of water, as well as units fully out",
  NYISO: "NYISO's generation maintenance report",
  ISONE: "ISO New England's morning report",
  PJM: "PJM's generation outage feed",
}
// And its transmission outages, where it posts them openly.
const LINE_SOURCE: Partial<Record<IsoSnapshot['id'], string>> = {
  NYISO: "NYISO's outage schedule",
  ISONE: "ISO New England's short-term outage list, lines and transformers only",
}

function OutagePanel({ s, pick }: { s: IsoSnapshot; pick?: string }) {
  const { cur } = useApp()
  const reactors = cur.reactors.filter((r) => r.iso === s.id && r.power < 100)
  const totals = sharedBy(cur, (x) => x.outageTotals.length > 0) ? s.outageTotals : []
  const series = sharedBy(cur, (x) => !!x.outageSeries?.length) ? (s.outageSeries ?? []) : []
  const lines = sharedBy(cur, (x) => x.outages.length > 0) ? s.outages : []
  const nothing = !totals.length && !lines.length && !series.length && !reactors.length
  if (nothing) return <p className="empty sm">No generation outage figures from {isoById(s.id)!.short} right now; every nuclear unit in its footprint is at full power.</p>
  return (
    <>
      {totals.length > 0 && (
        <div className="cur-kpis">
          {totals.map((o) => (
            <div key={o.label}>
              <span>{o.label}</span>
              <b>{fmtMW(o.total)}</b>
              <small>{o.unplanned !== undefined ? `${fmtMW(o.unplanned)} forced · ${fmtMW(o.planned)} planned` : o.at ? fmtDay(o.at) : ''}</small>
            </div>
          ))}
        </div>
      )}
      {(totals.length > 0 || series.length > 0) && OUTAGE_SOURCE[s.id] && <p className="cur-note">Source: {OUTAGE_SOURCE[s.id]}.</p>}
      {series.map((x) => <TimeChart key={x.label} series={[{ label: x.label, color: '#f97316', points: x.points, fill: true }]} unit="GW" fmt={(v) => fmtGW(v).replace(' GW', '')} label={x.label} zero />)}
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
      {lines.length > 0 && (
        <>
          <h3 className="reg-h3">Transmission outages, now and next 7 days ({lines.length})</h3>
          <Folded items={lines} first={8} what="outages" asked={(o) => outageKey(o) === pick}>
            {(shown) => (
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
                {shown.map((o, i) => (
                  <tr key={i} id={outageKey(o) === pick ? 'cur-asked' : undefined} className={o.start && o.start <= new Date().toISOString() ? 'now' : undefined}>
                    <td>{o.name}{o.kv ? ` ${o.kv} kV` : ''}</td>
                    <td>{o.kind}</td>
                    <td className="d">{o.start ? fmtDay(o.start, { month: 'short', day: 'numeric', hour: 'numeric' }) : ''}</td>
                    <td className="d">{o.end ? fmtDay(o.end, { month: 'short', day: 'numeric', hour: 'numeric' }) : ''}</td>
                    <td>{o.owner}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
            )}
          </Folded>
          {LINE_SOURCE[s.id] && <p className="cur-note">Source: {LINE_SOURCE[s.id]}.</p>}
        </>
      )}
    </>
  )
}

/** Generation by fuel, for the operator being read or any other picked from the drop-down. */
function MixPanel({ id, height = 170 }: { id: IsoId; height?: number }) {
  const { cur } = useApp()
  const [pick, setPick] = useState<IsoId>(id)
  const have = ISOS.filter((i) => !!cur.isos[i.id]?.mix?.rows.length)
  if (have.length < 2) return null
  const s = cur.isos[pick]?.mix?.rows.length ? cur.isos[pick]! : cur.isos[have[0].id]!
  return (
    <Mod
      title="Generation by fuel"
      note={`Now against this time yesterday · ${s.mix!.source}`}
      action={
        <label className="cur-pick">
          <select value={s.id} onChange={(e) => setPick(e.target.value as IsoId)} aria-label="Operator for generation by fuel">
            {have.map((i) => (
              <option key={i.id} value={i.id}>
                {i.short}
              </option>
            ))}
          </select>
        </label>
      }
    >
      <MixBars s={s} />
      <MixArea s={s} height={height} />
    </Mod>
  )
}

/**
 * Everything one operator publishes, as titled sections in reading order. The Grid tab stacks them
 * under a jump bar; the front page's wide layout shows one at a time behind tabs, with taller charts.
 */
export function useIsoSections(id: IsoId, height?: number, ask?: GridAsk) {
  const { cur } = useApp()
  const diag = useDiagnosis()
  const s: IsoSnapshot = cur.isos[id] ?? { id, prices: [], series: [], constraints: [], outages: [], outageTotals: [], events: [] }
  const needsKey = id === 'PJM' && cur.notes.includes('GRIDSTATUS_API_KEY')
  const picked = (section: string) => (ask?.iso === id && ask.section === section ? ask.pick : undefined)
  // Load and prices lead; the jump bar lists whatever this operator has.
  const sections: { key: string; label: string; show: boolean; node: ReactNode }[] = [
    { key: 'load', label: 'Load', show: true, node: (
      <Mod title="Load and forecasts">
        <LoadPanel s={s} key={`load-${id}`} height={height} pick={picked('load')} />
      </Mod>
    ) },
    { key: 'prices', label: 'Prices', show: true, node: (
      <Mod title="Prices">
        <PricePanel s={s} key={id} height={height} pick={picked('prices')} />
      </Mod>
    ) },
    { key: 'stress', label: 'Stress', show: true, node: (
      <Mod title="Is it under stress?" note="Reserves, prices, congestion and weather decide" action={<StressBadge score={diag[id].score} />}>
        <DriverList drivers={diag[id].drivers} s={cur.isos[id]} />
      </Mod>
    ) },
    { key: 'reserves', label: 'Reserves', show: ((!!s.reserves && sharedBy(cur, (x) => !!x.reserves)) || (!!s.reserveBoard && sharedBy(cur, (x) => !!x.reserveBoard))), node: (
        <Mod title="Reserves" note={s.reserveBoard ? 'What is held back, and what the market pays for it' : undefined}>
          {!!s.reserves && sharedBy(cur, (x) => !!x.reserves) && <ReserveGauge s={s} />}
          {!!s.reserveBoard && sharedBy(cur, (x) => !!x.reserveBoard) && (
            <ReservePrices s={s} />
          )}
        </Mod>
    ) },
    { key: 'constraints', label: 'Constraints', show: true, node: (
      <Mod title="Transmission constraints">
        <ConstraintPanel s={s} pick={picked('constraints')} />
      </Mod>
    ) },
    { key: 'outages', label: 'Outages', show: true, node: (
      <Mod title="Outages">
        <OutagePanel s={s} pick={picked('outages')} />
      </Mod>
    ) },
    { key: 'mix', label: 'Fuel mix', show: true, node: (
      <MixPanel id={id} key={`mix-${id}`} height={height} />
    ) },
    { key: 'renewables', label: 'Wind and solar', show: !!(s.windForecast?.length || s.solarForecast?.length) && sharedBy(cur, (x) => !!(x.windForecast?.length || x.solarForecast?.length)), node: (
        <Mod title="Wind and solar against forecast" note="The operator’s own forecast, dashed">
          <RenewablesChart s={s} />
        </Mod>
    ) },
    { key: 'weather', label: 'Weather', show: true, node: (
        <Mod title={`Weather straining ${isoById(id)!.short}`} note="National Weather Service warnings in this footprint">
          <WeatherSection key={id} region={id} pick={picked('weather')} />
        </Mod>
    ) },
    { key: 'events', label: 'Event log', show: s.events.length > 0 && sharedBy(cur, (x) => x.events.length > 0), node: (
        <Mod title="Operator event log" note="As posted">
          <Folded items={s.events} first={6} what="entries">
            {(shown) => (
              <ul className="cur-events">
                {shown.map((e, i) => (
                  <li key={i}>
                    <b>{fmtClock(e.t)}</b> {e.text}
                  </li>
                ))}
              </ul>
            )}
          </Folded>
        </Mod>
    ) },
  ].filter((x) => x.show)
  return { s, sections, needsKey }
}

function IsoPanel({ id, ask }: { id: IsoId; ask?: GridAsk }) {
  const info = isoById(id)!
  const { s, sections, needsKey } = useIsoSections(id, undefined, ask)
  const jump = (key: string) => document.getElementById(`cur-sec-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  return (
    <div className="cur-iso cur-sec" id="cur-iso" style={{ ['--iso' as string]: info.color }}>
      <header className="cur-iso-h">
        <h2>{info.name}</h2>
        <StatusPill s={s.status} />
        <small>{s.updatedAt ? `Updated ${ago(s.updatedAt)} ago` : 'Waiting for the first update'} · <ExtLink href={info.site}>{info.site.replace('https://www.', '')}</ExtLink></small>
      </header>
      {s.status?.note && <p className="cur-status-note">{s.status.note}</p>}
      {needsKey && <KeyNote name="GRIDSTATUS_API_KEY" what="PJM’s live zone and hub prices come through Grid Status, which takes a free account (gridstatus.io). Until then PJM’s load, forecast and fuel mix come hourly from EIA and its price is NYISO’s price at the PJM border." />}
      <nav className="cur-jump" aria-label="Jump to a section">
        {sections.map((x) => (
          <button key={x.key} onClick={() => jump(x.key)}>{x.label}</button>
        ))}
      </nav>
      {sections.map((x) => (
        <div key={x.key} id={`cur-sec-${x.key}`} className="cur-sec">
          {x.node}
        </div>
      ))}
    </div>
  )
}

/** The utilities with no organized market: hourly demand against their own day-ahead forecast, side by side, then one in full. */
function OutsideMarkets({ go, pick = '' }: { go: (r: string) => void; pick?: string }) {
  const { cur } = useApp()
  const [ba, setBa] = useState(pick)
  const list = cur.eia.filter((x) => x.ba !== 'PJM' && x.demand.length)
  if (!list.length) return <p className="empty sm">Waiting for EIA’s hourly grid monitor.</p>
  const rows = list
    .map((x) => {
      const last = x.demand.at(-1)!
      const fc = valueAt(x.forecast, last.t)
      const today = x.forecast.filter((p) => new Date(p.t).toDateString() === new Date().toDateString())
      const peak = today.length ? today.reduce((a, b) => (b.v > a.v ? b : a)) : undefined
      return { x, last, miss: fc ? ((last.v - fc) / fc) * 100 : undefined, peak }
    })
    .sort((a, b) => b.last.v - a.last.v)
  const max = Math.max(...rows.map((r) => r.last.v), 1)
  const sel = rows.find((r) => r.x.ba === ba) ?? rows[0]
  const start = new Date(Date.now() - 30 * 3600e3).toISOString()
  const end = new Date(Date.now() + 24 * 3600e3).toISOString()
  return (
    <>
      <p className="cur-sub">
        Southeast and Western utilities run their own systems and trade bilaterally, so there are no market prices here. What can be compared is demand against each utility’s own forecast, hourly, from EIA’s grid monitor.
      </p>
      <ul className="cur-out">
        {rows.map((r) => (
          <li key={r.x.ba}>
            <button className={r === sel ? 'on' : undefined} onClick={() => setBa(r.x.ba)} aria-pressed={r === sel}>
              <span>{r.x.name}</span>
              <span className="cur-c-bar">
                <i style={{ width: `${(r.last.v / max) * 100}%` }} />
              </span>
              <b>{fmtGW(r.last.v)}</b>
              <small className={r.miss !== undefined && Math.abs(r.miss) > 4 ? 'warn' : undefined}>{r.miss !== undefined ? `${r.miss >= 0 ? '+' : '−'}${Math.abs(r.miss).toFixed(1)}%` : '—'}</small>
            </button>
          </li>
        ))}
      </ul>
      <p className="cur-note">Demand in the latest hour reported, and how far it is from that utility’s day-ahead forecast.</p>
      <label className="cur-pick wide">
        Utility
        <select value={sel.x.ba} onChange={(e) => setBa(e.target.value)} aria-label="Utility">
          {rows.map((r) => (
            <option key={r.x.ba} value={r.x.ba}>
              {r.x.name}
            </option>
          ))}
        </select>
      </label>
      <div className="cur-kpis">
        <div>
          <span>Demand</span>
          <b>{fmtMW(sel.last.v)}</b>
          <small>hour ending {fmtClock(sel.last.t)}</small>
        </div>
        <div>
          <span>Today’s forecast peak</span>
          <b>{fmtMW(sel.peak?.v)}</b>
          <small>{sel.peak ? `around ${fmtClock(sel.peak.t)}` : ''}</small>
        </div>
      </div>
      <TimeChart series={[{ label: 'Demand', color: '#22d3ee', points: sel.x.demand, fill: true, width: 2.4 }, { label: 'Day-ahead forecast', color: '#f59e0b', points: sel.x.forecast, dash: true, step: true }]} unit="GW, hourly (EIA)" fmt={(v) => fmtGW(v).replace(' GW', '')} from={start} to={end} label={`${sel.x.name} demand`} />
      <div className="cur-row">
        <button className="reg-more" onClick={() => go('cur-planning')}>Planning regions and Order 1920 timelines</button>
        <button className="reg-more" onClick={() => go('cur-map')}>See them on the map</button>
      </div>
    </>
  )
}

function ReactorRows({ units }: { units: Reactor[] }) {
  return (
    <ul className="cur-reactors">
      {units.map((r) => (
        <li key={r.unit}>
          <span>{r.unit}</span>
          <span className="cur-c-bar">
            <i style={{ width: `${r.power}%`, background: r.power === 0 ? '#ef4444' : r.power < 100 ? '#f59e0b' : '#22c55e' }} />
          </span>
          <b>{r.power}%</b>
        </li>
      ))}
    </ul>
  )
}

type FleetRegion = IsoId | 'outside'
const fleetOf = (units: Reactor[], region: FleetRegion) => units.filter((r) => (r.iso ?? 'outside') === region)
const fleetName = (region: FleetRegion) => (region === 'outside' ? 'Outside the markets' : isoById(region)!.short)

function FleetCount({ units }: { units: Reactor[] }) {
  const full = units.filter((r) => r.power >= 100).length
  const off = units.filter((r) => r.power === 0).length
  return (
    <p className="cur-sub">
      <b>{full}</b> of {units.length} units at full power · <b>{units.length - full - off}</b> reduced · <b>{off}</b> offline
    </p>
  )
}

/** One region's units: the ones below full power, and the rest behind a dropdown. */
function RegionFleet({ region, units }: { region: FleetRegion; units: Reactor[] }) {
  const [open, setOpen] = useState(false)
  const down = units.filter((r) => r.power < 100).sort((a, b) => a.power - b.power)
  const full = units.filter((r) => r.power >= 100)
  return (
    <>
      <h3 className="reg-h3">{fleetName(region)}</h3>
      {units.length ? <FleetCount units={units} /> : <p className="empty sm">No nuclear units in this region.</p>}
      {down.length > 0 && <ReactorRows units={down} />}
      {full.length > 0 && (
        <DropBar open={open} onToggle={() => setOpen(!open)}>
          {open ? 'Hide' : 'Show'} the {full.length} {full.length === 1 ? 'unit' : 'units'} at full power
        </DropBar>
      )}
      {open && <ReactorRows units={full} />}
    </>
  )
}

/** The nuclear units of the region being read, opening into every region's. */
function NuclearFleet({ region, wide = false }: { region: FleetRegion; wide?: boolean }) {
  const { cur } = useApp()
  const [all, setAll] = useState(wide)
  if (!cur.reactors.length) return <p className="empty sm">Waiting for the NRC’s daily report.</p>
  const others = ([...ISOS.map((i) => i.id), 'outside'] as FleetRegion[]).filter((x) => x !== region && fleetOf(cur.reactors, x).length)
  return (
    <>
      <RegionFleet key={region} region={region} units={fleetOf(cur.reactors, region)} />
      <DropBar open={all} onToggle={() => setAll(!all)}>{all ? 'Hide the other regions' : 'Show all regions'}</DropBar>
      {all && (
        <>
          <h3 className="reg-h3">All regions together</h3>
          <FleetCount units={cur.reactors} />
          {others.map((x) => (
            <RegionFleet key={x} region={x} units={fleetOf(cur.reactors, x)} />
          ))}
        </>
      )}
    </>
  )
}

export function Grid({ go }: { go: (r: string) => void }) {
  const app = useApp()
  const { cur } = app
  const pick = (ISOS.some((i) => i.id === app.isoPick) ? app.isoPick : 'PJM') as IsoId
  const [ask] = useState(() => {
    const g = handoff.grid
    delete handoff.grid
    return g
  })
  useArrive(ask && ['constraints', 'outages', 'weather'].includes(ask.section) && ask.pick && 'cur-asked', ask?.section && `cur-sec-${ask.section}`, ask && 'cur-iso')
  const [area, setArea] = useState<'markets' | 'outside'>(ask?.section === 'outside' || (ask?.section === 'weather' && ask.pick && !ask.iso) ? 'outside' : 'markets')
  return (
    <div className="screen cur-grid">
      <Mod title="The grid now" note={cur.updatedAt ? `Updated ${ago(cur.updatedAt)} ago · rebuilt every 5 minutes` : undefined} action={<button className="reg-more" onClick={() => go('cur-map')}>Open the live map</button>}>
        <Compare
          onOpen={(id) => {
            setArea('markets')
            app.setIsoPick(id)
            setTimeout(() => document.getElementById('cur-iso')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
          }}
        />
      </Mod>
      <div className="cur-areas cur-sec" id="cur-sec-outside" role="tablist" aria-label="Part of the grid">
        <button role="tab" aria-selected={area === 'markets'} className={area === 'markets' ? 'on' : undefined} onClick={() => setArea('markets')}>
          <strong>Markets</strong>
          <small>The seven RTOs and ISOs</small>
        </button>
        <button role="tab" aria-selected={area === 'outside'} className={area === 'outside' ? 'on' : undefined} onClick={() => setArea('outside')}>
          <strong>Outside the markets</strong>
          <small>Southeast and Western utilities</small>
        </button>
      </div>
      {area === 'outside' ? (
        <>
          <Mod title="Outside the markets" note="Demand and day-ahead forecast, hourly, from EIA">
            <OutsideMarkets go={go} pick={ask?.section === 'outside' ? ask.pick : undefined} />
          </Mod>
          <div id="cur-sec-weather" className="cur-sec">
            <Mod title="Weather outside the markets" note="National Weather Service warnings beyond the seven footprints">
              <WeatherSection region="outside" pick={ask?.section === 'weather' && !ask.iso ? ask.pick : undefined} />
            </Mod>
          </div>
        </>
      ) : (
        <>
          <IsoChips value={pick} onChange={app.setIsoPick} />
          <IsoPanel id={pick} ask={ask} />
        </>
      )}
      <div id="cur-sec-nuclear" className="cur-sec">
      <Mod title="Nuclear fleet" note={cur.reactorDate ? `NRC daily status, ${fmtDay(cur.reactorDate + 'T12:00:00Z')}` : 'NRC daily status'}>
        <NuclearFleet region={area === 'outside' ? 'outside' : pick} wide={ask?.section === 'nuclear'} />
      </Mod>
      </div>
    </div>
  )
}
