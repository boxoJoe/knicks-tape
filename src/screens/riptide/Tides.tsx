// Riptide's front page: the harbor at this minute, today's curve, the week ahead,
// and what could change the plan (alerts, surge, wind, light).
import { useMemo, useState } from 'react'
import { Icon } from '../../components/Icon'
import { HarborScene, Moon } from '../../components/RiptideArt'
import { DAY, HOUR, between, dayStart, heightAt, moonAltitude, phaseName, sky, sunAltitude, tideNow, type Alert, type Station, type Tide } from '../../data/riptide'
import { useAlerts, useCurve, useMarine, useMarks, useNow, useReading, useSensor, useTides, useWater, useWind } from '../../data/riptide-state'
import { tap } from '../../lib/haptics'
import { useApp } from '../../state'
import { clock, clockShort, compass, conv, dayDiff, dayLabel, distance, height, monthDay, num, until, weekday, zoneName } from './fmt'
import { Card, Needle, PickFirst, Star, StationTabs, Wait, type Go } from './parts'
import { Spark, TideChart, step } from './TideChart'
import { Find } from './Find'

type Span = '1' | '2' | '7'

export function Tides({ go }: { go: Go }) {
  const { rip } = useApp()
  // The first visit stays on the finder while stations are being starred, until one is opened.
  const [choosing, setChoosing] = useState(false)
  if (rip.stations.length && !rip.station && !choosing) setChoosing(true)
  if (choosing) return <Find go={go} welcome={() => setChoosing(false)} />
  if (!rip.station) return <PickFirst go={go} />
  return <Station_ key={rip.station.id} s={rip.station} go={go} />
}

/** How far the gauge is from the prediction, averaged over the last hour so waves don't sway it. */
export function useSurge(s: Station | null, list: Tide[] | undefined) {
  const { rip } = useApp()
  const gauge = useSensor(s, rip.stations, 'live', 25)
  const own = gauge && gauge.s.id === s?.id
  const water = useWater(gauge?.s ?? null)
  const curve = useCurve(gauge?.s ?? null)
  const theirs = useTides(own ? null : (gauge?.s ?? null), false)
  const table = own ? list : theirs.table?.list
  return useMemo(() => {
    const last = water.data?.at(-1)
    if (!gauge || !last || !table || Date.now() - last.t > 2 * HOUR) return null
    const diffs = between(water.data!, last.t - HOUR, last.t + 1).map((o) => o.v - (heightAt(o.t, table, curve.data) ?? NaN)).filter(Number.isFinite)
    if (!diffs.length) return null
    return { by: diffs.reduce((a, b) => a + b, 0) / diffs.length, at: last.t, level: last.v, from: gauge.s, mi: gauge.mi, own: !!own }
  }, [water.data, table, curve.data, gauge, own])
}

function Station_({ s, go }: { s: Station; go: Go }) {
  const { rip } = useApp()
  const u = rip.units
  const now = useNow()
  const { table, error, year } = useTides(s)
  const curve = useCurve(s)
  const water = useWater(s)
  const marks = useMarks(s)
  const marine = useMarine(s)
  const alerts = useAlerts(s)
  const surge = useSurge(s, table?.list)
  const [span, setSpan] = useState<Span>('1')
  const [day, setDay] = useState(0)

  const list = table?.list
  const n = list ? tideNow(now, list, curve.data) : null
  const month = useMemo(() => {
    const m = list ? between(list, Date.now() - 3 * DAY, Date.now() + 30 * DAY).map((x) => x.v) : []
    return m.length ? { lo: Math.min(...m), hi: Math.max(...m) } : null
  }, [list])

  // The gauge is the truth when it has reported in the last half hour.
  const gauge = surge?.own && now - surge.at < 32 * 60e3 ? surge : null
  const level = gauge ? gauge.level : (n?.v ?? 0)
  const t0 = dayStart(s.tz, now, day)
  const from = t0
  const to = dayStart(s.tz, now, day + Number(span))
  const wave = marine.data?.hours[0]?.wave ?? 0

  return (
    <div className="screen rt">
      <div className="hero rt-hero">
        {n && month ? <Scene s={s} now={now} level={level} month={month} n={n} chop={wave} units={u} /> : <div className="rt-scene blank" />}
        <div className="rt-hero-t">
          <div className="rt-where">
            <h1>{s.name}</h1>
            <Star s={s} />
          </div>
          {n ? (
            <>
              <p className="rt-big">
                {num(level, u)}
                <small>{u}</small>
                <span className={n.rising ? 'dir up' : 'dir down'}>{n.rising ? 'Rising' : 'Falling'}</span>
              </p>
              <p className="rt-sub">
                {gauge ? `Measured ${clock(s, gauge.at)}` : `Predicted for ${clock(s, now)}`}
                {Math.abs(n.perHour) > 0.05 && (
                  <span>
                    {n.rising ? 'Up' : 'Down'} {height(Math.abs(n.perHour), u)} an hour
                  </span>
                )}
              </p>
            </>
          ) : (
            <p className="rt-sub">{error ? '' : 'Reading the tide…'}</p>
          )}
        </div>
        {n && (
          <div className="rt-next">
            {[n.next, n.after].map(
              (t, i) =>
                t && (
                  <div key={t.t}>
                    <span>{i === 0 ? `Next ${t.hi ? 'high' : 'low'} in ${until(t.t - now)}` : `Then ${t.hi ? 'high' : 'low'}`}</span>
                    <b>{clock(s, t.t)}</b>
                    <small>
                      {height(t.v, u)}
                      {dayDiff(s, t.t, now) > 0 ? ` · ${dayLabel(s, t.t, now)}` : ''}
                    </small>
                  </div>
                ),
            )}
          </div>
        )}
      </div>
      <StationTabs go={go} />
      {(alerts.data ?? []).map((a) => (
        <AlertRow key={a.id} a={a} s={s} now={now} />
      ))}
      {!list ? (
        error ? (
          <p className="rt-note bad">{error}</p>
        ) : (
          <Wait>Getting tides from NOAA…</Wait>
        )
      ) : (
        <div className="rt-main">
          <div>
            <Card
              title={day === 0 && span === '1' ? 'Today' : span === '1' ? dayLabel(s, t0 + HOUR, now) : `${dayLabel(s, t0 + HOUR, now)} to ${weekday(s, to - HOUR)}`}
              action={
                <div className="rt-seg" role="tablist" aria-label="How much to show">
                  {(['1', '2', '7'] as Span[]).map((x) => (
                    <button key={x} role="tab" aria-selected={span === x} className={span === x ? 'on' : ''} onClick={() => (tap(), setSpan(x))}>
                      {x === '1' ? 'Day' : x === '2' ? '2 days' : 'Week'}
                    </button>
                  ))}
                </div>
              }
            >
              <TideChart s={s} list={list} curve={curve.data} obs={water.data} marks={marks.data} from={from} to={to} now={now} units={u} />
              {span === '1' && <DayTable s={s} list={list} day={t0} now={now} />}
            </Card>
            <Week s={s} list={list} now={now} day={day} onDay={(d) => (tap(), setDay(d), setSpan('1'))} month={month!} />
          </div>
          <div>
            {surge && n && <SurgeCard s={s} surge={surge} next={list.find((x) => x.hi && x.t > now)} minor={surge.own ? marks.data?.minor : undefined} />}
            <WeatherCard s={s} go={go} />
            <SkyCard s={s} now={now} />
            <button className="rt-cta" onClick={() => go('rip-cal')}>
              <Icon name="calplus" size={26} />
              <span>
                <strong>Put these tides on your iPhone calendar</strong>
                Every high and low, always at least 6 months ahead
              </span>
            </button>
            {year && <NextBig s={s} list={list} now={now} go={go} />}
            <Share s={s} list={list} now={now} />
          </div>
        </div>
      )}
      <p className="rt-foot">
        Heights are above mean lower low water, the zero on US nautical charts. Times are local to the station ({zoneName(s, now)}). Predictions and readings: NOAA CO-OPS{table ? `, tides saved on this device through ${monthDay(s, table.to - 5 * DAY)}` : ''}. Not for navigation.
      </p>
    </div>
  )
}

function Scene({ s, now, level, month, n, chop, units }: { s: Station; now: number; level: number; month: { lo: number; hi: number }; n: NonNullable<ReturnType<typeof tideNow>>; chop: number; units: 'ft' | 'm' }) {
  const k = sky(s, now)
  const alt = sunAltitude(s, now)
  const malt = moonAltitude(s, now)
  // Sun and moon cross the picture from left to right between rising and setting.
  const along = (a: number | null, b: number | null) => (a && b && b > a ? 490 + Math.min(1, Math.max(0, (now - a) / (b - a))) * 120 : 550)
  const lo = Math.min(month.lo, level)
  const hi = Math.max(month.hi, level)
  const g = step(conv(hi, units) - conv(lo, units))
  const ticks = []
  for (let v = Math.ceil(conv(lo, units) / g - 0.6) * g; v <= conv(hi, units) + g * 0.6; v += g) ticks.push({ v: units === 'm' ? v / 0.3048 : v, label: String(Math.round(v * 100) / 100).replace('-', '−') })
  const lastHigh = n.prev.hi ? n.prev.v : level
  return (
    <HarborScene
      level={level}
      lo={lo}
      hi={hi}
      wet={lastHigh}
      nextV={n.next.v}
      nextLabel={`${n.next.hi ? 'High' : 'Low'} ${clock(s, n.next.t)}`}
      rising={n.rising}
      sunAlt={alt}
      sunX={along(k.sunrise, k.sunset)}
      moon={{ up: malt > 0, alt: malt, x: along(k.moonrise, k.moonset ?? (k.moonrise ? k.moonrise + 12 * HOUR : null)), phase: k.phase }}
      ticks={ticks}
      chop={chop}
    />
  )
}

export function AlertRow({ a, s, now }: { a: Alert; s: Station; now: number }) {
  const bad = /severe|extreme/i.test(a.severity) || /warning/i.test(a.event)
  const end = a.until ? Date.parse(a.until) : NaN
  return (
    <details className={bad ? 'rt-alert warn' : 'rt-alert'}>
      <summary>
        <span aria-hidden="true">⚠</span>
        <strong>{a.event}</strong>
        {Number.isFinite(end) && <small>until {dayLabel(s, end, now) === 'Today' ? clock(s, end) : `${weekday(s, end)} ${clock(s, end)}`}</small>}
      </summary>
      <p>{a.text}</p>
      <small>National Weather Service</small>
    </details>
  )
}

/** The day's highs and lows, sunrise and sunset, in the order they happen. */
export function DayTable({ s, list, day, now }: { s: Station; list: Tide[]; day: number; now: number }) {
  const { rip } = useApp()
  const rows = between(list, day, dayStart(s.tz, day + 12 * HOUR, 1))
  const next = rows.find((t) => t.t > now)
  return (
    <ul className="rt-day-t">
      {rows.map((t) => (
        <li key={t.t} className={t.t < now ? 'past' : t === next ? 'next' : ''}>
          <span className={t.hi ? 'k hi' : 'k lo'}>{t.hi ? '▲ High' : '▼ Low'}</span>
          <b>{clock(s, t.t)}</b>
          <span className="v">{height(t.v, rip.units)}</span>
          <small>{t.t < now ? `${until(now - t.t)} ago` : `in ${until(t.t - now)}`}</small>
        </li>
      ))}
    </ul>
  )
}

function Week({ s, list, now, day, onDay, month }: { s: Station; list: Tide[]; now: number; day: number; onDay: (d: number) => void; month: { lo: number; hi: number } }) {
  const { rip } = useApp()
  return (
    <Card title="Next 7 days">
      <ul className="rt-week">
        {Array.from({ length: 7 }, (_, i) => {
          const a = dayStart(s.tz, now, i)
          const b = dayStart(s.tz, now, i + 1)
          const k = sky(s, a + 12 * HOUR)
          return (
            <li key={a}>
              <button className={i === day ? 'on' : ''} aria-pressed={i === day} onClick={() => onDay(i)}>
                <span className="d">
                  <b>{i === 0 ? 'Today' : weekday(s, a)}</b>
                  <small>{monthDay(s, a)}</small>
                </span>
                <Moon phase={k.phase} size={18} />
                <Spark list={list} from={a} to={b} now={i === 0 ? now : undefined} lo={month.lo} hi={month.hi} />
                <span className="x">
                  {between(list, a, b).map((t) => (
                    <span key={t.t}>
                      <i className={t.hi ? 'hi' : 'lo'}>{t.hi ? '▲' : '▼'}</i> {clockShort(s, t.t)} <b>{num(t.v, rip.units)}</b>
                    </span>
                  ))}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

function SurgeCard({ s, surge, next, minor }: { s: Station; surge: NonNullable<ReturnType<typeof useSurge>>; next?: Tide; minor?: number }) {
  const { rip } = useApp()
  const u = rip.units
  const flat = Math.abs(surge.by) < 0.15
  const top = next ? next.v + surge.by : null
  const flood = top !== null && minor !== undefined && top >= minor
  return (
    <Card title="Real water against the prediction" className={flood ? 'warn' : ''}>
      <div className="rt-surge">
        <b className={flat ? '' : surge.by > 0 ? 'up' : 'dn'}>{flat ? 'On the prediction' : `${height(Math.abs(surge.by), u)} ${surge.by > 0 ? 'higher' : 'lower'}`}</b>
        <p>
          {surge.own ? 'Gauge here' : `Nearest gauge, ${surge.from.name} (${distance(surge.mi)} away)`}, {clock(s, surge.at)}.
          {next && top !== null && !flat && ` If that holds, the ${clock(s, next.t)} high reaches about ${height(top, u)} instead of ${num(next.v, u)}.`}
          {flood && ' That is at or above the minor flood level.'}
        </p>
      </div>
    </Card>
  )
}

function WeatherCard({ s, go }: { s: Station; go: Go }) {
  const { rip } = useApp()
  const windAt = useSensor(s, rip.stations, 'wind', 30)
  const tempAt = useSensor(s, rip.stations, 'waterTemp', 40)
  const wind = useWind(windAt?.s).data?.at(-1)
  const temp = useReading(tempAt?.s, 'water_temperature').data?.at(-1)
  const marine = useMarine(s)
  const h = marine.data?.hours[0]
  const fresh = (t?: { t: number }) => t && Date.now() - t.t < 3 * HOUR
  const w = fresh(wind) ? { kt: wind!.kt, gust: wind!.gust, deg: wind!.deg } : h?.wind !== undefined ? { kt: h.wind, gust: h.gust ?? NaN, deg: h.dir ?? NaN } : null
  const c = (f: number) => (rip.units === 'm' ? `${Math.round(((f - 32) * 5) / 9)}°C` : `${Math.round(f)}°F`)
  if (!w && !h && !temp) return null
  return (
    <Card
      title="On the water now"
      action={
        <button className="rt-more" onClick={() => go('rip-live')}>
          All conditions
        </button>
      }
    >
      <div className="rt-tiles">
        {w && (
          <div>
            <span>Wind</span>
            <b>
              {Math.round(w.kt)} <small>kt</small> {Number.isFinite(w.deg) && <Needle deg={w.deg + 180} size={16} />}
            </b>
            <small>
              {Number.isFinite(w.deg) ? `from ${compass(w.deg)}` : ''}
              {Number.isFinite(w.gust) && w.gust > w.kt + 2 ? `, gusts ${Math.round(w.gust)}` : ''}
            </small>
          </div>
        )}
        {temp && fresh(temp) && (
          <div>
            <span>Water</span>
            <b>{c(temp.v)}</b>
            <small>{tempAt!.mi ? `${distance(tempAt!.mi)} away` : 'at the gauge'}</small>
          </div>
        )}
        {h?.temp !== undefined && (
          <div>
            <span>Air</span>
            <b>{c(h.temp)}</b>
            <small>{h.rain !== undefined ? `${Math.round(h.rain)}% rain` : 'forecast'}</small>
          </div>
        )}
        {h?.wave !== undefined && (
          <div>
            <span>Waves</span>
            <b>{h.wave < 0.3 ? 'Calm' : height(Math.round(h.wave), rip.units)}</b>
            <small>{h.period && h.wave >= 0.3 ? `every ${Math.round(h.period)} s` : 'forecast'}</small>
          </div>
        )}
      </div>
    </Card>
  )
}

function SkyCard({ s, now }: { s: Station; now: number }) {
  const k = sky(s, now)
  const row = (l: string, t: number | null) =>
    t !== null && (
      <div>
        <span>{l}</span>
        <b>{clock(s, t)}</b>
      </div>
    )
  return (
    <Card title="Sun and moon">
      <div className="rt-sky">
        <div className="m">
          <Moon phase={k.phase} size={46} />
          <span>
            <b>{phaseName(k.phase)}</b>
            <small>{Math.round(k.lit * 100)}% lit</small>
          </span>
        </div>
        <div className="g">
          {row('First light', k.dawn)}
          {row('Sunrise', k.sunrise)}
          {row('Sunset', k.sunset)}
          {row('Last light', k.dusk)}
          {row('Moonrise', k.moonrise)}
          {row('Moonset', k.moonset)}
        </div>
      </div>
    </Card>
  )
}

function NextBig({ s, list, now, go }: { s: Station; list: Tide[]; now: number; go: Go }) {
  const { rip } = useApp()
  const ahead = between(list, now, now + 90 * DAY)
  const top = ahead.filter((t) => t.hi).sort((a, b) => b.v - a.v)[0]
  const low = ahead.filter((t) => !t.hi).sort((a, b) => a.v - b.v)[0]
  if (!top || !low) return null
  return (
    <Card
      title="Biggest tides, next 90 days"
      action={
        <button className="rt-more" onClick={() => go('rip-month')}>
          Year ahead
        </button>
      }
    >
      <div className="rt-tiles two">
        {[top, low].map((t) => (
          <div key={t.t}>
            <span>{t.hi ? '▲ Highest' : '▼ Lowest'}</span>
            <b>{height(t.v, rip.units)}</b>
            <small>
              {dayLabel(s, t.t, now)}, {clock(s, t.t)}
            </small>
          </div>
        ))}
      </div>
    </Card>
  )
}

function Share({ s, list, now }: { s: Station; list: Tide[]; now: number }) {
  const { rip } = useApp()
  if (typeof navigator.share !== 'function') return null
  const text = () => {
    const a = dayStart(s.tz, now)
    return `Tides at ${s.name}, ${monthDay(s, now)}\n${between(list, a, dayStart(s.tz, now, 1)).map((t) => `${t.hi ? 'High' : 'Low'} ${clock(s, t.t)}, ${height(t.v, rip.units)}`).join('\n')}`
  }
  return (
    <button className="rt-share" onClick={() => navigator.share({ text: text() }).catch(() => {})}>
      <Icon name="out" size={18} /> Share today’s tides
    </button>
  )
}

