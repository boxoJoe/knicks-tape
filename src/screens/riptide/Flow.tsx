// Tidal currents: how fast the water itself is running, which way, and when it
// goes slack. High tide and slack water are rarely the same moment, so NOAA
// predicts them separately, at their own stations.
import { useMemo, useState } from 'react'
import { DAY, HOUR, between, dayStart, flowAt, lowerBound, miles, nearest, type Flow as Turn, type Station } from '../../data/riptide'
import { useCurrentStations, useFlow, useNow } from '../../data/riptide-state'
import { usePersistent } from '../../lib/storage'
import { tap } from '../../lib/haptics'
import { useApp } from '../../state'
import { clock, clockShort, compass, dayDiff, dayLabel, distance, hourOf, until, weekday } from './fmt'
import { Card, PickFirst, StationHead, StationTabs, Wait, type Go } from './parts'
import { useWidth } from './TideChart'

const WORD = { slack: 'Slack', flood: 'Flood', ebb: 'Ebb' } as const

export function Flow({ go }: { go: Go }) {
  const { rip } = useApp()
  if (!rip.station) return <PickFirst go={go} />
  return (
    <div className="screen rt">
      <StationTabs go={go} />
      <StationHead s={rip.station} />
      <FlowOf key={rip.station.id} s={rip.station} />
    </div>
  )
}

function FlowOf({ s }: { s: Station }) {
  const all = useCurrentStations()
  // The current station chosen for each tide station is remembered.
  const [chosen, setChosen] = usePersistent<Record<string, string>>('rip.flowAt', {})
  const near = useMemo(() => (all.data ? nearest(all.data, s, 10).filter((x) => x.mi < 40) : []), [all.data, s])
  const id = chosen[s.id] && all.data?.some((c) => c.id === chosen[s.id]) ? chosen[s.id] : (near[0]?.s.id ?? null)
  const st = all.data?.find((c) => c.id === id)
  const flow = useFlow(id)
  const now = useNow()
  const [day, setDay] = useState(0)
  if (!all.data) return all.error ? <p className="rt-note bad">{all.error}</p> : <Wait>Looking for current stations…</Wait>
  if (!near.length) return <p className="rt-note">NOAA has no tidal current station within 40 miles of {s.name}. Currents are predicted mostly in inlets, bays and channels.</p>
  const list = flow.data?.list
  const v = list ? flowAt(now, list) : null
  const i = list ? lowerBound(list, now + 1) : 0
  const next = list?.[i]
  const slack = list?.slice(i).find((f) => f.type === 'slack')
  const going = v === null ? null : Math.abs(v) < 0.15 ? 'slack' : v > 0 ? 'flood' : 'ebb'
  const dir = going === 'flood' ? flow.data?.floodDir : going === 'ebb' ? flow.data?.ebbDir : undefined
  const from = dayStart(s.tz, now, day)
  const to = dayStart(s.tz, now, day + 1)
  return (
    <div className="rt-main">
      <div>
        <Card title={st?.name ?? 'Currents'} action={st && <small className="rt-src">{distance(miles(s, st))} from the tide station</small>}>
          {!list ? (
            flow.error ? <p className="rt-note bad">{flow.error}</p> : <Wait>Getting currents from NOAA…</Wait>
          ) : (
            <>
              <div className="rt-flow">
                <Dial deg={dir} kt={v ?? 0} />
                <div>
                  <p className="rt-fig">
                    {Math.abs(v ?? 0).toFixed(1)} <small>knots</small>
                  </p>
                  <p>
                    <strong>{going === 'slack' ? 'Slack water' : going === 'flood' ? 'Flooding' : 'Ebbing'}</strong>
                    {dir !== undefined && `, toward the ${compass(dir)}`}
                  </p>
                  {slack && slack.t !== next?.t && (
                    <p>
                      {going === 'slack' ? 'Next slack' : 'Slack'} in {until(slack.t - now)}, {clock(s, slack.t)}
                    </p>
                  )}
                  {next && (
                    <p>
                      {next.type === 'slack' ? `Slack in ${until(next.t - now)}, ${clock(s, next.t)}` : `Strongest ${next.type} ${clock(s, next.t)}, ${Math.abs(next.kt).toFixed(1)} kt`}
                    </p>
                  )}
                </div>
              </div>
              <div className="rt-seg wide" role="tablist" aria-label="Day">
                {[0, 1, 2, 3].map((d) => (
                  <button key={d} role="tab" aria-selected={d === day} className={d === day ? 'on' : ''} onClick={() => (tap(), setDay(d))}>
                    {d === 0 ? 'Today' : weekday(s, dayStart(s.tz, now, d) + HOUR)}
                  </button>
                ))}
              </div>
              <FlowChart s={s} list={list} from={from} to={to} now={now} />
              <ul className="rt-day-t">
                {between(list, from, to).map((f) => (
                  <li key={f.t} className={f.t < now ? 'past' : f === next ? 'next' : ''}>
                    <span className={`k ${f.type}`}>{f.type === 'slack' ? '○ Slack' : f.type === 'flood' ? '▲ Max flood' : '▼ Max ebb'}</span>
                    <b>{clock(s, f.t)}</b>
                    <span className="v">{f.type === 'slack' ? '' : `${Math.abs(f.kt).toFixed(1)} kt`}</span>
                    <small>{f.t < now ? `${until(now - f.t)} ago` : `in ${until(f.t - now)}`}</small>
                  </li>
                ))}
              </ul>
              <p className="rt-cap">Flood runs in from the sea, ebb runs back out. The curve between NOAA’s predicted turns is drawn smoothly; wind and river flow can shift it.{flow.data?.depth ? ` Predicted at ${flow.data.depth} ft deep.` : ''}</p>
            </>
          )}
        </Card>
      </div>
      <div>
        <Card title="Current stations nearby">
          <ul className="rt-rows">
            {near.map(({ s: c, mi }) => (
              <li key={c.id}>
                <button className={c.id === id ? 'on' : ''} aria-pressed={c.id === id} onClick={() => (tap(), setChosen((x) => ({ ...x, [s.id]: c.id })))}>
                  <strong>{c.name}</strong>
                  <small>{distance(mi)}</small>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  )
}

function Dial({ deg, kt }: { deg?: number; kt: number }) {
  return (
    <div className="rt-dial" aria-hidden="true">
      <svg viewBox="0 0 120 120" width="124" height="124">
        <circle cx="60" cy="60" r="54" className="ring" />
        {Array.from({ length: 36 }, (_, i) => (
          <line key={i} x1="60" x2="60" y1="6" y2={i % 9 ? 10 : 15} transform={`rotate(${i * 10} 60 60)`} className="tick" />
        ))}
        <text x="60" y="27" textAnchor="middle" className="pt">
          N
        </text>
        {deg === undefined ? (
          <circle cx="60" cy="60" r="13" className="still" />
        ) : (
          <g transform={`rotate(${deg} 60 60)`}>
            {[0, 1, 2].map((i) => (
              <path key={i} d="M44 72 60 56 76 72" className="chev" style={{ animationDelay: `${i * 0.35}s`, animationDuration: `${Math.max(0.9, 3 - Math.abs(kt))}s` }} />
            ))}
          </g>
        )}
      </svg>
    </div>
  )
}

function FlowChart({ s, list, from, to, now }: { s: Station; list: Turn[]; from: number; to: number; now: number }) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const [at, setAt] = useState<number | null>(null)
  const H = 190
  const pad = { l: 34, r: 10, t: 16, b: 22 }
  const turns = between(list, from - DAY / 2, to + DAY / 2)
  const top = Math.max(0.5, ...turns.map((f) => Math.abs(f.kt))) * 1.18
  const x = (t: number) => pad.l + ((t - from) / (to - from)) * (W - pad.l - pad.r)
  const mid = pad.t + (H - pad.t - pad.b) / 2
  const y = (v: number) => mid - (v / top) * ((H - pad.t - pad.b) / 2)
  const pts = Array.from({ length: 145 }, (_, i) => from + ((to - from) * i) / 144).map((t) => ({ t, v: flowAt(t, turns) })).filter((p): p is { t: number; v: number } => p.v !== null)
  if (!pts.length) return null
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join('')
  const area = `${d}L${x(pts.at(-1)!.t)} ${mid}L${x(pts[0].t)} ${mid}Z`
  const v = at !== null ? flowAt(at, turns) : null
  const t = from + ((to - from) / Math.max(1, W - pad.l - pad.r))
  const move = (cx: number, left: number) => setAt(Math.max(from, Math.min(to, from + ((cx - left - pad.l) * (t - from)))))
  return (
    <div ref={ref} className="rt-plot" style={{ height: H }} role="img" aria-label={`Current through the day: ${between(list, from, to).map((f) => `${f.type} ${clock(s, f.t)}`).join(', ')}`} onPointerDown={(e) => move(e.clientX, e.currentTarget.getBoundingClientRect().left)} onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && move(e.clientX, e.currentTarget.getBoundingClientRect().left)} onPointerLeave={() => setAt(null)}>
      {W > 0 && (
        <svg width={W} height={H} aria-hidden="true">
          <clipPath id="rt-fu">
            <rect x="0" y="0" width={W} height={mid} />
          </clipPath>
          <clipPath id="rt-fd">
            <rect x="0" y={mid} width={W} height={H - mid} />
          </clipPath>
          <path d={area} className="rt-fill flood" clipPath="url(#rt-fu)" />
          <path d={area} className="rt-fill ebb" clipPath="url(#rt-fd)" />
          <line x1={pad.l} x2={W - pad.r} y1={mid} y2={mid} className="rt-grid zero" />
          <text x={pad.l + 4} y={pad.t} className="rt-ax">
            Flood
          </text>
          <text x={pad.l + 4} y={H - pad.b - 2} className="rt-ax">
            Ebb
          </text>
          <path d={d} className="rt-line pred" clipPath="url(#rt-fu)" />
          <path d={d} className="rt-line obs" clipPath="url(#rt-fd)" />
          {[top / 1.18, 0, -top / 1.18].map((k) => (
            <text key={k} x={pad.l - 6} y={y(k) + 4} textAnchor="end" className="rt-ax">
              {Math.abs(k).toFixed(1)}
            </text>
          ))}
          {[0, 4, 8, 12, 16, 20].map((h) => (
            <text key={h} x={Math.max(pad.l + 10, x(from + h * HOUR))} y={H - 5} textAnchor="middle" className="rt-ax">
              {hourOf(s, from + h * HOUR)}
            </text>
          ))}
          {between(list, from, to).map((f, i, l) => {
            const px = x(f.t)
            const crowded = l.slice(0, i).some((g) => g.type !== 'slack' && px - x(g.t) < 44)
            return f.type === 'slack' ? (
              <circle key={f.t} cx={px} cy={mid} r={4} className="rt-dot" />
            ) : (
              px > pad.l + 40 && px < W - 20 && !crowded && (
                <text key={f.t} x={px} y={y(f.kt) + (f.kt > 0 ? -7 : 15)} textAnchor="middle" className="rt-lab">
                  <tspan className="t">{clockShort(s, f.t)}</tspan>
                </text>
              )
            )
          })}
          {now >= from && now <= to && <line x1={x(now)} x2={x(now)} y1={pad.t - 6} y2={H - pad.b} className="rt-now" />}
          {at !== null && v !== null && <circle cx={x(at)} cy={y(v)} r={5} className="rt-readdot" />}
        </svg>
      )}
      {at !== null && v !== null && (
        <div className="rt-tip" style={{ left: Math.min(W - 140, Math.max(0, x(at) - 68)) }}>
          <b>
            {dayDiff(s, at, now) ? `${dayLabel(s, at, now)}, ` : ''}
            {clock(s, at)}
          </b>
          <span>
            {Math.abs(v) < 0.1 ? WORD.slack : `${v > 0 ? WORD.flood : WORD.ebb} ${Math.abs(v).toFixed(1)} kt`}
          </span>
        </div>
      )}
    </div>
  )
}
