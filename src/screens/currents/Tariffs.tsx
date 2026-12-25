// Transmission rates by region: what each utility's lines cost to use and how that has
// moved, one chart and one list that follow the region picked above them. Every figure
// links to the posting or filing it was read from (scripts/snapshot-currents-tariffs.ts).
import { useRef, useState } from 'react'
import { change, coming, GAP, has, newest, points, UNIT_LABEL, yearOf, type Measure, type RateOwner, type RatePoint, type RegionTariffs } from '../../data/currents-tariffs'
import { useTariffs } from '../../data/planning-state'
import { ExtLink, Mod } from '../register/parts'
import { DropBar, Folded, useWidth } from './parts'
import { dayText, moneyShort, regionName } from './planning-parts'

/** The regions of the rate desk, markets first. ERCOT is listed so that its missing source is said out loud. */
export const AREAS = ['PJM', 'MISO', 'SPP', 'CAISO', 'NYISO', 'ISONE', 'ERCOT', 'SERTP', 'SCRTP', 'FRCC', 'NorthernGrid', 'WestConnect']
const COLORS = ['light-dark(#0891b2, #0e9bbd)', 'light-dark(#c2570c, #e07b1f)', 'light-dark(#7c5cd6, #8f74e8)']
const NONE: Record<string, string> = {
  ERCOT: 'Texas regulators set the charges for ERCOT’s transmission lines, and no copy of them that this app can read has been found. Nothing is shown rather than a guess.',
}
const month = (d: string) => (d.length === 4 ? d : dayText(d))
const show = (v: number, m: Measure) => (m === 'r' ? (Math.abs(v) < 1e7 ? `$${(v / 1e6).toFixed(1)}M` : moneyShort(v)) : `${v < 0 ? '−' : ''}$${Math.abs(v).toFixed(2)}`)
const pct = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n * 100).toFixed(Math.abs(n) < 0.1 ? 1 : 0)}%`
const thisMonth = () => new Date().toISOString().slice(0, 7)

/** A rate holds until the next one starts; where years are missing the line stops after its own year. */
function steps(pts: RatePoint[], m: Measure, end: number): { x0: number; x1: number; v: number; p: RatePoint; joined: boolean }[] {
  return pts.map((p, i) => {
    const x0 = yearOf(p.d)
    const next = pts[i + 1] && yearOf(pts[i + 1].d)
    const held = next !== undefined && next - x0 <= GAP
    return { x0, x1: held ? next : Math.min(next ?? end, Math.max(x0 + 1, i === pts.length - 1 && end - x0 <= GAP ? end : 0)), v: p[m]!, p, joined: i > 0 && x0 - yearOf(pts[i - 1].d) <= GAP }
  })
}
const line = (s: ReturnType<typeof steps>, x: (n: number) => number, y: (n: number) => number) =>
  s.map((a) => `${a.joined ? 'V' : `M${x(a.x0).toFixed(1)} `}${y(a.v).toFixed(1)}H${x(a.x1).toFixed(1)}`).join('')

function Spark({ o, m, from, to }: { o: RateOwner; m: Measure; from: number; to: number }) {
  const s = steps(points(o, m), m, to)
  if (!s.length) return <span />
  const hi = Math.max(...s.map((a) => a.v), 0)
  const lo = Math.min(...s.map((a) => a.v), 0)
  return (
    <svg className="spark" viewBox="0 0 72 26" width="72" height="26" aria-hidden="true">
      <path d={line(s, (n) => 1 + ((n - from) / (to - from || 1)) * 70, (n) => 24 - ((n - lo) / (hi - lo || 1)) * 22)} />
    </svg>
  )
}

interface Shown { o: RateOwner; color: string; thick?: boolean }
function Trend({ all, picks, m, unit, label }: { all: RateOwner[]; picks: Shown[]; m: Measure; unit: string; label: string }) {
  const [box, w] = useWidth<HTMLDivElement>()
  const svg = useRef<SVGSVGElement>(null)
  const [at, setAt] = useState<number | null>(null)
  const pts = [...all, ...picks.map((p) => p.o)].flatMap((o) => points(o, m))
  if (!pts.length) return null
  const now = new Date()
  const today = now.getFullYear() + now.getMonth() / 12
  const from = Math.min(...pts.map((p) => yearOf(p.d)))
  const last = Math.max(...pts.map((p) => yearOf(p.d)))
  // a yearly average covers its whole year
  const to = Math.max(today, pts.some((p) => p.d.length === 4) ? last + 1 : last + 0.25)
  const vs = pts.map((p) => p[m]!)
  const raw = (Math.max(...vs, 0) - Math.min(...vs, 0)) / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw) ?? raw
  const [lo, hi] = [Math.floor(Math.min(...vs, 0) / step) * step, Math.ceil(Math.max(...vs) / step) * step]
  const W = Math.max(280, w)
  const H = W < 480 ? 210 : 250
  const pad = { l: 50, r: 8, t: 10, b: 24 }
  const x = (n: number) => pad.l + ((n - from) / (to - from)) * (W - pad.l - pad.r)
  const y = (n: number) => pad.t + (1 - (n - lo) / (hi - lo)) * (H - pad.t - pad.b)
  const ticks: number[] = []
  for (let v = lo; v <= hi + step / 1e6; v += step) ticks.push(v)
  const first = Math.ceil(from)
  const every = Math.ceil(((Math.floor(to) - first + 1) * 44) / (W - pad.l - pad.r))
  const years = Array.from({ length: Math.max(0, Math.floor(to) - first + 1) }, (_, i) => first + i).filter((n) => (Math.floor(to) - n) % every === 0)
  const axis = (v: number) => (m === 'r' ? (hi >= 1e9 ? `$${+(v / 1e9).toFixed(2)}B` : `$${+(v / 1e6).toFixed(1)}M`) : `${v < 0 ? '−' : ''}$${+Math.abs(v).toFixed(2)}`)
  const move = (e: React.PointerEvent) => {
    const r = svg.current?.getBoundingClientRect()
    if (r) setAt(Math.max(from, Math.min(to, from + (((e.clientX - r.left) / r.width) * W - pad.l) / (W - pad.l - pad.r) * (to - from))))
  }
  const value = (o: RateOwner, n: number) => steps(points(o, m), m, to).find((s) => n >= s.x0 - 1e-6 && n < s.x1 + 1e-6 && !(steps(points(o, m), m, to).some((t) => t.x0 > s.x0 && n >= t.x0)))
  const when = at ?? Math.min(today, to)
  const mo = new Date(Date.UTC(Math.floor(when + 1e-6), Math.min(11, Math.floor((when % 1) * 12 + 1e-6)), 15)).toISOString().slice(0, 7)
  return (
    <div ref={box} className="cur-tf-chart">
      <div className="cur-legend">
        {picks.map(({ o, color, thick }) => {
          const s = value(o, when)
          return <span key={o.id}><i style={{ background: color, height: thick ? 4 : 3 }} />{o.name} <b>{s ? show(s.v, m) : 'no figure'}</b></span>
        })}
        <small>{at === null ? 'Now' : dayText(mo)} · {unit}</small>
      </div>
      <svg ref={svg} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
        {ticks.map((v) => (
          <g key={v}>
            <line className={Math.abs(v) < step / 1e6 ? 'zero' : 'grid'} x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} />
            <text x={pad.l - 6} y={y(v) + 4} textAnchor="end">{axis(v)}</text>
          </g>
        ))}
        {years.map((n) => <text key={n} x={Math.max(pad.l + 12, Math.min(W - 16, x(n)))} y={H - 6} textAnchor="middle">{n}</text>)}
        {all.filter((o) => !picks.some((p) => p.o.id === o.id)).map((o) => <path key={o.id} className="rest" d={line(steps(points(o, m), m, to), x, y)} />)}
        {last > today && <line className="now" x1={x(today)} x2={x(today)} y1={pad.t} y2={H - pad.b} />}
        {at !== null && <line className="cross" x1={x(at)} x2={x(at)} y1={pad.t} y2={H - pad.b} />}
        {picks.map(({ o, color, thick }) => <path key={o.id} className="pick" d={line(steps(points(o, m), m, to), x, y)} style={{ stroke: color, strokeWidth: thick ? 3 : 2.25 }} />)}
        {picks.map(({ o, color }) => {
          const s = value(o, when)
          return s && <circle key={o.id} cx={x(when)} cy={y(s.v)} r="4.5" style={{ fill: color }} />
        })}
      </svg>
    </div>
  )
}

type Sort = 'high' | 'rise' | 'name'
function RegionRates({ r, start }: { r: RegionTariffs; start?: string }) {
  const now = thisMonth()
  const rated = r.owners.some((o) => has(o, 'v'))
  const [m, setM] = useState<Measure>('v')
  const [sort, setSort] = useState<Sort>('high')
  const [table, setTable] = useState(false)
  // New England's owners have revenue and share one rate
  const lm: Measure = m === 'v' && !rated ? 'r' : m
  const size = (o: RateOwner) => newest(o, 'r', now)?.r ?? 0
  const [picks, setPicks] = useState<(string | undefined)[]>(() => {
    const big = [...r.owners].filter((o) => {
      const p = newest(o, rated ? 'v' : 'r', now)
      return p && yearOf(now) - yearOf(p.d) <= GAP
    }).sort((a, b) => size(b) - size(a)).map((o) => o.id)
    return start && r.owners.some((o) => o.id === start) ? [start] : big.slice(0, r.pool ? 2 : 3)
  })
  const toggle = (id: string) => {
    if (m === 'v' && !rated) setM('r')
    setPicks((l) => {
      if (l.includes(id)) return l.map((x) => (x === id ? undefined : x))
      // a colour stays with its utility: a new one takes a free colour, or the last one
      const free = [0, 1, 2].find((i) => !l[i]) ?? 2
      return [0, 1, 2].map((i) => (i === free ? id : l[i]))
    })
  }
  const on: Shown[] = picks.flatMap((id, i) => {
    const o = r.owners.find((x) => x.id === id)
    return o && has(o, m) ? [{ o, color: COLORS[i] }] : []
  })
  const pool = r.pool && has(r.pool, m) ? r.pool : undefined
  const shown = [...(pool ? [{ o: pool, color: 'var(--ink)', thick: true }] : []), ...on]
  const listed = r.owners.filter((o) => has(o, lm))
  const rise = (o: RateOwner) => change(o, lm, now)?.total ?? -9
  const rows = [...listed].sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : sort === 'rise' ? rise(b) - rise(a) : newest(b, lm, now)![lm]! - newest(a, lm, now)![lm]!))
  const span = listed.flatMap((o) => points(o, lm).map((p) => yearOf(p.d)))
  const [from, to] = [Math.min(...span), Math.max(...span) + 1]
  const unit = m === 'r' ? 'collected a year' : UNIT_LABEL[r.unit]
  const poolNow = r.pool && newest(r.pool, 'v', now)
  const poolNext = r.pool && coming(r.pool, 'v', now)
  const poolMove = r.pool && change(r.pool, 'v', now)
  return (
    <>
      {r.pool && poolNow && (
        <p className="cur-tf-pool">
          <b>{show(poolNow.v!, 'v')}</b> <span>{r.pool.name}, {UNIT_LABEL[r.unit]}, since {month(poolNow.d)}{poolMove ? `. ${pct(poolMove.total)} since ${month(poolMove.from)}` : ''}{poolNext ? `. ${show(poolNext.v!, 'v')} from ${month(poolNext.d)}` : ''}</span>
        </p>
      )}
      <div className="cur-row">
        <div className="chips sm" role="tablist" aria-label="What to show">
          {([['v', r.unit === 'kw' ? 'Rate, $ per kW-year' : 'Rate, $ per MWh'], ['r', 'Revenue a year']] as [Measure, string][]).filter(([k]) => k === 'v' || r.owners.some((o) => has(o, 'r'))).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={m === k} className={m === k ? 'chip on' : 'chip'} onClick={() => setM(k)}>{l}</button>
          ))}
        </div>
      </div>
      <Trend all={r.owners} picks={shown} m={m} unit={unit} label={`${regionName(r.id)} transmission ${m === 'r' ? 'revenue' : 'rates'} over time`} />
      <div className="cur-row">
        <small className="cur-note">{m === 'v' && !rated ? 'Tap an owner to chart what it collects.' : 'Tap a utility to chart it, up to three. Grey lines are the others.'}</small>
        <label className="cur-pick"><span>Sort</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="high">Highest</option>
            <option value="rise">Fastest rise</option>
            <option value="name">Name</option>
          </select>
        </label>
      </div>
      <Folded items={rows} first={10} what="utilities" asked={(o) => o.id === start}>
        {(l) => (
          <ul className="cur-tf-list">
            {l.map((o) => {
              const p = newest(o, lm, now)!
              const c = change(o, lm, now)
              const next = coming(o, lm, now)
              const i = m === lm ? picks.indexOf(o.id) : -1
              return (
                <li key={o.id}>
                  <button aria-pressed={i >= 0} className={i >= 0 ? 'on' : undefined} onClick={() => toggle(o.id)}>
                    <i className="sw" style={i >= 0 ? { background: COLORS[i], borderColor: COLORS[i] } : undefined} />
                    <span className="nm"><b>{o.name}</b><small>{c ? `${pct(c.total)} since ${month(c.from)}` : `since ${month(p.d)}`}{next && next[lm] !== p[lm] ? ` · ${show(next[lm]!, lm)} from ${month(next.d)}` : ''}</small></span>
                    <Spark o={o} m={lm} from={from} to={to} />
                    <span className="v"><b>{show(p[lm]!, lm)}</b><small>{p.p ? `${p.d.slice(0, 4)} budget` : month(p.d)}</small></span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Folded>
      {shown.length > 0 && (
        <DropBar open={table} onToggle={() => setTable(!table)}>{table ? 'Hide the figures and sources' : 'Every charted figure, with its source'}</DropBar>
      )}
      {table && (
        <div className="cur-tf-tables">
          {shown.map(({ o, color }) => {
            const c = change(o, m, now)
            const paid = has(o, 'r')
            return (
              <section key={o.id}>
                <h4><i style={{ background: color }} />{o.name}</h4>
                {c && <small>{pct(c.yearly)} a year on average since {month(c.from)}</small>}
                <table>
                  <thead><tr><th>From</th><th>Rate</th>{paid && <th>Revenue</th>}<th>Source</th></tr></thead>
                  <tbody>
                    {[...o.pts].reverse().map((p) => (
                      <tr key={p.d}>
                        <td>{month(p.d)}</td>
                        <td>{p.v === undefined ? '' : show(p.v, 'v')}</td>
                        {paid && <td>{p.r === undefined ? '' : show(p.r, 'r')}</td>}
                        <td><ExtLink href={r.sources[p.s].u}>{r.sources[p.s].t.replace(`${o.name}, filed`, 'Filed')}</ExtLink>{p.p ? ' (budget)' : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )
          })}
        </div>
      )}
      <p className="cur-note">{r.owners.some((o) => o.pts.some((p) => p.p)) ? 'Figures marked budget are set ahead of the year and settled to real costs later. ' : ''}{r.note}</p>
    </>
  )
}

export function Tariffs({ region, start, pick }: { region: string; start?: string; pick: (region: string) => void }) {
  const { data, failed } = useTariffs()
  const now = thisMonth()
  if (NONE[region]) return <Mod title={`Transmission rates in ${regionName(region)}`} note="No readable source"><p className="cur-note">{NONE[region]}</p></Mod>
  if (!data) return <Mod title="Transmission rates"><p className="empty sm">{failed ? 'The transmission rates could not be loaded. They will be tried again when this screen next opens.' : 'Loading the transmission rates…'}</p></Mod>
  const r = data.regions.find((x) => x.id === region)
  if (region) return <Mod title={`Transmission rates in ${regionName(region)}`} note={r?.what}>{r ? <RegionRates r={r} start={start} /> : <p className="empty sm">No rates have been read for this region yet.</p>}</Mod>
  return (
    <Mod title="Transmission rates by region" note="Pick a region for every utility’s rate and its trend">
      <ul className="cur-tf-areas">
        {AREAS.map((id) => {
          const x = data.regions.find((y) => y.id === id)
          if (!x) return NONE[id] ? <li key={id}><button onClick={() => pick(id)}><b>{regionName(id)}</b><span>No readable source</span></button></li> : null
          const v = x.owners.flatMap((o) => newest(o, 'v', now)?.v ?? []).sort((a, b) => a - b)
          const p = x.pool && newest(x.pool, 'v', now)
          const c = x.pool && change(x.pool, 'v', now)
          return (
            <li key={id}>
              <button onClick={() => pick(id)}>
                <b>{regionName(id)}</b>
                <span>{p ? <><strong>{show(p.v!, 'v')}</strong> {UNIT_LABEL[x.unit]}, everyone pays the same</> : <><strong>{v.length > 1 ? `${show(v[0], 'v')} to ${show(v.at(-1)!, 'v')}` : show(v[0], 'v')}</strong> {UNIT_LABEL[x.unit]}</>}</span>
                <small>{x.owners.length} {x.owners.length === 1 ? 'utility' : 'utilities'}{c ? ` · ${pct(c.total)} since ${month(c.from)}` : ''}</small>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="cur-note">Regions bill in different units and pool different costs, so a rate in one region cannot be set against a rate in another.</p>
    </Mod>
  )
}
