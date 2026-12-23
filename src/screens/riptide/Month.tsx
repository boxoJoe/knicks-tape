// The month in tides: each day's range drawn to one scale, so spring and neap
// tides and the season's highest water stand out. Any day opens in full.
import { useMemo, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Moon } from '../../components/RiptideArt'
import { DAY, HOUR, between, dayStart, phaseName, sky, type Station, type Tide, type TideTable } from '../../data/riptide'
import { useCurve, useMarks, useNow } from '../../data/riptide-state'
import { tap } from '../../lib/haptics'
import { useApp } from '../../state'
import { clock, clockShort, conv, dayLabel, dayNum, height, monthDay, monthName, num, weekday } from './fmt'
import { Card, WithTides, type Go } from './parts'
import { TideChart, step, useWidth } from './TideChart'
import { DayTable } from './Tides'

export const Month = ({ go }: { go: Go }) => <WithTides go={go}>{(s, table, year) => <MonthOf key={s.id} s={s} table={table} year={year} />}</WithTides>

function MonthOf({ s, table, year }: { s: Station; table: TideTable; year: boolean }) {
  const { rip } = useApp()
  const u = rip.units
  const now = useNow(60e3)
  const curve = useCurve(s)
  const marks = useMarks(s)
  const [add, setAdd] = useState(0)
  const [day, setDay] = useState(() => dayStart(s.tz, Date.now()))
  const list = table.list

  // The first of the month on screen, then every day in it.
  const first = useMemo(() => {
    let d = dayStart(s.tz, Date.now())
    d = dayStart(s.tz, d + 12 * HOUR, 1 - Number(dayNum(s, d)))
    for (let i = 0; i < add; i++) {
      const next = dayStart(s.tz, d + 12 * HOUR, 32)
      d = dayStart(s.tz, next + 12 * HOUR, 1 - Number(dayNum(s, next)))
    }
    return d
  }, [s, add])
  const days = useMemo(() => {
    const name = monthName(s, first + 12 * HOUR)
    const out = []
    for (let i = 0; i < 31; i++) {
      const a = dayStart(s.tz, first + 12 * HOUR, i)
      if (monthName(s, a + 12 * HOUR) !== name) break
      out.push({ a, tides: between(list, a, dayStart(s.tz, a + 12 * HOUR, 1)), k: sky(s, a + 12 * HOUR) })
    }
    return out
  }, [s, first, list])
  const all = days.flatMap((d) => d.tides.map((t) => t.v))
  const lo = Math.min(0, ...all)
  const hi = Math.max(...all, 0.1)
  const lead = new Date(first + 12 * HOUR).getUTCDay()
  const canNext = dayStart(s.tz, first + 12 * HOUR, 32) < table.to - 5 * DAY
  const top = Math.max(...days.flatMap((d) => d.tides.filter((t) => t.hi).map((t) => t.v)))
  const pct = (v: number) => ((v - lo) / (hi - lo)) * 100
  const chosen = between(list, day, dayStart(s.tz, day + 12 * HOUR, 1))
  const k = sky(s, day + 12 * HOUR)

  return (
    <>
      <div className="rt-main">
        <div>
          <Card
            title={monthName(s, first + 12 * HOUR)}
            action={
              <div className="rt-arrows">
                <button aria-label="Month before" disabled={add === 0} onClick={() => (tap(), setAdd(add - 1))}>
                  <Icon name="back" size={18} />
                </button>
                <button aria-label="Month after" disabled={!canNext} onClick={() => (tap(), setAdd(add + 1))}>
                  <span style={{ display: 'inline-grid', rotate: '180deg' }}>
                    <Icon name="back" size={18} />
                  </span>
                </button>
              </div>
            }
          >
            <div className="rt-cal" role="grid" aria-label="Tides by day">
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                <span key={i} className="wd">
                  {d}
                </span>
              ))}
              {days.map((d, i) => {
                const vs = d.tides.map((t) => t.v)
                const max = Math.max(...vs)
                const min = Math.min(...vs)
                const moon = d.k.phase < 0.018 || d.k.phase > 0.982 || Math.abs(d.k.phase - 0.5) < 0.018 || Math.abs(d.k.phase - 0.25) < 0.017 || Math.abs(d.k.phase - 0.75) < 0.017
                const past = d.a + DAY < now
                return (
                  <button
                    key={d.a}
                    style={i === 0 ? { gridColumnStart: lead + 1 } : undefined}
                    className={`${d.a === day ? 'on' : ''}${past ? ' past' : ''}${max === top ? ' peak' : ''}`}
                    aria-label={`${monthDay(s, d.a)}: ${d.tides.map((t) => `${t.hi ? 'high' : 'low'} ${height(t.v, u)} ${clock(s, t.t)}`).join(', ') || 'no tides loaded'}`}
                    aria-pressed={d.a === day}
                    onClick={() => (tap(), setDay(d.a))}
                  >
                    <b>{dayNum(s, d.a)}</b>
                    {moon && <Moon phase={d.k.phase} size={13} />}
                    {vs.length > 0 && (
                      <span className="bar">
                        <i style={{ bottom: `${pct(min)}%`, height: `${pct(max) - pct(min)}%` }} />
                      </span>
                    )}
                    {vs.length > 0 && <small>{num(max, u, 1)}</small>}
                  </button>
                )
              })}
            </div>
            <p className="rt-cap">Bars run from the day’s lowest to highest tide; the number is the highest, in {u === 'm' ? 'meters' : 'feet'}. The month’s highest tide is outlined.</p>
          </Card>
        </div>
        <div>
          <Card title={dayLabel(s, day + HOUR, now)}>
            <TideChart s={s} list={list} curve={curve.data} marks={marks.data} from={day} to={dayStart(s.tz, day + 12 * HOUR, 1)} now={now} units={u} tall={190} />
            {chosen.length ? <DayTable s={s} list={list} day={day} now={now} /> : <p className="rt-note">This day isn’t loaded yet.</p>}
            <p className="rt-cap">
              {phaseName(k.phase)}, {Math.round(k.lit * 100)}% lit.{k.sunrise && k.sunset ? ` Sun ${clock(s, k.sunrise)} to ${clock(s, k.sunset)}.` : ''}
            </p>
          </Card>
        </div>
      </div>
      {year ? <Year s={s} list={list} now={now} onDay={setDay} onMonth={setAdd} /> : <p className="rt-note">Loading the rest of the year…</p>}
    </>
  )
}

function Year({ s, list, now, onDay, onMonth }: { s: Station; list: Tide[]; now: number; onDay: (d: number) => void; onMonth: (n: number) => void }) {
  const { rip } = useApp()
  const u = rip.units
  const [ref, W] = useWidth<HTMLDivElement>()
  const [at, setAt] = useState<number | null>(null)
  const days = useMemo(() => {
    const out: { a: number; lo: Tide; hi: Tide }[] = []
    let i = 0
    for (let a = dayStart(s.tz, now); ; a = dayStart(s.tz, a + 12 * HOUR, 1)) {
      const b = dayStart(s.tz, a + 12 * HOUR, 1)
      const l = between(list, a, b)
      if (b > list[list.length - 1].t || i++ > 366) break
      if (l.length > 1) out.push({ a, lo: l.reduce((x, y) => (y.v < x.v ? y : x)), hi: l.reduce((x, y) => (y.v > x.v ? y : x)) })
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, list, dayStart(s.tz, now)])
  if (days.length < 60) return null
  // One entry per run of days, so a single spring tide doesn't fill the list.
  const pick = (key: 'hi' | 'lo') => {
    const out: Tide[] = []
    for (const d of [...days].sort((a, b) => (key === 'hi' ? b.hi.v - a.hi.v : a.lo.v - b.lo.v))) if (out.length < 5 && out.every((t) => Math.abs(t.t - d[key].t) > 6 * DAY)) out.push(d[key])
    return out.sort((a, b) => a.t - b.t)
  }
  const H = 170
  const pad = { l: 34, r: 8, t: 10, b: 20 }
  const lo = Math.min(...days.map((d) => d.lo.v))
  const hi = Math.max(...days.map((d) => d.hi.v))
  const x = (i: number) => pad.l + (i / (days.length - 1)) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b)
  const g = step(conv(hi, u) - conv(lo, u))
  const lines = []
  for (let v = Math.ceil(conv(lo, u) / g) * g; v <= conv(hi, u); v += g) lines.push(Math.round(v * 100) / 100)
  const area = `${days.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(d.hi.v).toFixed(1)}`).join('')}${[...days].reverse().map((d, i) => `L${x(days.length - 1 - i).toFixed(1)} ${y(d.lo.v).toFixed(1)}`).join('')}Z`
  const line = (k: 'hi' | 'lo') => days.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(d[k].v).toFixed(1)}`).join('')
  const hit = at === null ? null : days[Math.max(0, Math.min(days.length - 1, Math.round(((at - pad.l) / (W - pad.l - pad.r)) * (days.length - 1))))]
  const jump = (t: Tide) => {
    tap()
    const d = dayStart(s.tz, t.t)
    onDay(d)
    const m = (ms: number) => {
      const p = new Intl.DateTimeFormat('en-US', { timeZone: s.tz, year: 'numeric', month: 'numeric' }).formatToParts(ms)
      return Number(p.find((q) => q.type === 'year')!.value) * 12 + Number(p.find((q) => q.type === 'month')!.value)
    }
    onMonth(m(t.t) - m(now))
    document.querySelector('.content')?.scrollTo({ top: 0 })
  }
  return (
    <Card title="The year ahead">
      <div ref={ref} className="rt-plot" style={{ height: H }} role="img" aria-label={`Daily highest and lowest tides for ${days.length} days`} onPointerDown={(e) => setAt(e.clientX - e.currentTarget.getBoundingClientRect().left)} onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && setAt(e.clientX - e.currentTarget.getBoundingClientRect().left)} onPointerLeave={() => setAt(null)}>
        {W > 0 && (
          <svg width={W} height={H} aria-hidden="true">
            {lines.map((v) => (
              <g key={v}>
                <line x1={pad.l} x2={W - pad.r} y1={y(u === 'm' ? v / 0.3048 : v)} y2={y(u === 'm' ? v / 0.3048 : v)} className={v === 0 ? 'rt-grid zero' : 'rt-grid'} />
                <text x={pad.l - 6} y={y(u === 'm' ? v / 0.3048 : v) + 4} textAnchor="end" className="rt-ax">
                  {String(v).replace('-', '−')}
                </text>
              </g>
            ))}
            {days.map((d, i) => dayNum(s, d.a) === '1' && x(i) < W - 24 && (
              <text key={d.a} x={x(i)} y={H - 5} className="rt-ax">
                {W < 560 ? monthDay(s, d.a).slice(0, W < 420 ? 1 : 3) : monthDay(s, d.a).split(' ')[0]}
              </text>
            ))}
            <path d={area} className="rt-env" />
            <path d={line('hi')} className="rt-line pred thin" />
            <path d={line('lo')} className="rt-line pred thin" />
            {hit && <line x1={x(days.indexOf(hit))} x2={x(days.indexOf(hit))} y1={y(hit.hi.v)} y2={y(hit.lo.v)} className="rt-now" />}
          </svg>
        )}
        {hit && (
          <div className="rt-tip" style={{ left: Math.min(W - 150, Math.max(0, x(days.indexOf(hit)) - 72)) }}>
            <b>
              {weekday(s, hit.a)}, {monthDay(s, hit.a)}
            </b>
            <span>
              ▲ {height(hit.hi.v, u)} {clockShort(s, hit.hi.t)}
            </span>
            <span>
              ▼ {height(hit.lo.v, u)} {clockShort(s, hit.lo.t)}
            </span>
          </div>
        )}
      </div>
      <div className="rt-kings">
        {(['hi', 'lo'] as const).map((key) => (
          <div key={key}>
            <h3>{key === 'hi' ? '▲ Highest tides (king tides)' : '▼ Lowest tides'}</h3>
            <ul>
              {pick(key).map((t) => (
                <li key={t.t}>
                  <button onClick={() => jump(t)}>
                    <span>
                      {weekday(s, t.t)}, {monthDay(s, t.t)}
                    </span>
                    <small>{clock(s, t.t)}</small>
                    <b>{height(t.v, u)}</b>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Card>
  )
}
