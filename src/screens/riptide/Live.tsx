// Conditions: what the instruments say now, what the weather service expects, and
// how the gauge compares with the prediction and with past floods.
import { useMemo } from 'react'
import { DAY, HOUR, dayStart, heightAt, type Hour, type Point, type Station, type TideTable, type Wind } from '../../data/riptide'
import { useAlerts, useCurve, useMarine, useMarks, useNow, useReading, useSensor, useWater, useWind } from '../../data/riptide-state'
import { useApp } from '../../state'
import { clock, compass, dayLabel, distance, height, hourOf, monthDay, num, signed, weekday } from './fmt'
import { Card, Needle, Wait, WithTides, type Go } from './parts'
import { LineChart, TideChart } from './TideChart'
import { AlertRow, useSurge } from './Tides'

export const Live = ({ go }: { go: Go }) => <WithTides go={go}>{(s, table) => <LiveOf key={s.id} s={s} table={table} />}</WithTides>

function LiveOf({ s, table }: { s: Station; table: TideTable }) {
  const { rip } = useApp()
  const u = rip.units
  const now = useNow()
  const curve = useCurve(s)
  const water = useWater(s)
  const marks = useMarks(s)
  const marine = useMarine(s)
  const alerts = useAlerts(s)
  const surge = useSurge(s, table.list)
  const windAt = useSensor(s, rip.stations, 'wind', 30)
  const tempAt = useSensor(s, rip.stations, 'waterTemp', 40)
  const pressAt = useSensor(s, rip.stations, 'pressure', 60)
  const wind = useWind(windAt?.s)
  const temp = useReading(tempAt?.s, 'water_temperature')
  const press = useReading(pressAt?.s, 'air_pressure')
  const c = (f: number) => (u === 'm' ? `${(((f - 32) * 5) / 9).toFixed(1)}°C` : `${Math.round(f)}°F`)
  const w = wind.data?.at(-1)
  const p = press.data?.at(-1)
  const p3 = p && press.data!.find((x) => x.t >= p.t - 3 * HOUR)
  const trend = p && p3 ? p.v - p3.v : 0
  const t = temp.data?.at(-1)
  const hours = marine.data?.hours ?? []
  const away = (x: { mi: number; s: Station } | null) => (x && x.mi ? `${x.s.name}, ${distance(x.mi)} away` : 'At this station')

  // Prediction taken out of the gauge: what wind and weather are adding.
  const residual = useMemo(
    () => (water.data ?? []).map((o): Point => ({ t: o.t, v: o.v - (heightAt(o.t, table.list, curve.data) ?? NaN) })).filter((x) => Number.isFinite(x.v)),
    [water.data, table.list, curve.data],
  )

  return (
    <>
      {(alerts.data ?? []).map((a) => (
        <AlertRow key={a.id} a={a} s={s} now={now} />
      ))}
      {alerts.data?.length === 0 && <p className="rt-ok">✓ No weather service alerts for this spot.</p>}
      <div className="rt-main even">
        <div>
          <Card title="Water level, measured">
            {s.live ? (
              water.data?.length ? (
                <>
                  <TideChart s={s} list={table.list} curve={curve.data} obs={water.data} marks={marks.data} from={now - 36 * HOUR} to={now + 12 * HOUR} now={now} units={u} />
                  <div className="rt-tiles">
                    <div>
                      <span>Now</span>
                      <b>{height(water.data.at(-1)!.v, u)}</b>
                      <small>{clock(s, water.data.at(-1)!.t)}</small>
                    </div>
                    {surge && (
                      <div>
                        <span>Against prediction</span>
                        <b>{signed(surge.by, u)}</b>
                        <small>last hour</small>
                      </div>
                    )}
                    {marks.data?.mhhw !== undefined && (
                      <div>
                        <span>Usual high tide</span>
                        <b>{height(marks.data.mhhw, u)}</b>
                        <small>average daily highest</small>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <p className="rt-note">{water.error ?? 'Reading the gauge…'}</p>
              )
            ) : (
              <p className="rt-note">
                This station has predictions but no gauge.{surge ? ` The nearest one, ${surge.from.name} (${distance(surge.mi)}), is running ${Math.abs(surge.by) < 0.15 ? 'right on its prediction' : `${height(Math.abs(surge.by), u)} ${surge.by > 0 ? 'higher' : 'lower'} than predicted`}.` : ''}
              </p>
            )}
          </Card>
          {residual.length > 10 && (
            <Card title="Surge: gauge minus prediction, 2 days">
              <LineChart s={s} pts={residual} now={now} fmt={(v) => num(v, u)} label="Surge" />
              <p className="rt-cap">Above zero, wind or low pressure is piling water in. Below zero, it is being pushed out.</p>
            </Card>
          )}
          {marks.data?.minor !== undefined && <Ladder m={marks.data} level={surge?.own ? surge.level : undefined} />}
        </div>
        <div>
          <Card title="Wind" action={w && <small className="rt-src">{away(windAt)}</small>}>
            {w ? <WindNow w={w} s={s} /> : <p className="rt-note">{windAt ? (wind.error ?? 'Reading the wind…') : 'No wind sensor nearby. The forecast below covers this spot.'}</p>}
            {wind.data && <LineChart s={s} pts={wind.data.map((x) => ({ t: x.t, v: x.kt }))} now={now} fmt={(v) => `${Math.round(v)} kt`} label="Wind speed" forecast={hours.slice(0, 36).filter((h) => h.wind !== undefined).map((h) => ({ t: h.t, v: h.wind! }))} />}
            {wind.data && hours.length > 0 && <p className="rt-cap">Solid is measured, dashed is the forecast.</p>}
          </Card>
          <div className="rt-duo">
            {t && (
              <Card title="Water temperature">
                <p className="rt-fig">{c(t.v)}</p>
                <LineChart s={s} pts={temp.data!} now={now} fmt={c} tall={96} label="Water temperature" />
                <small className="rt-src">{away(tempAt)}</small>
              </Card>
            )}
            {p && (
              <Card title="Pressure">
                <p className="rt-fig">
                  {u === 'm' ? `${p.v.toFixed(0)} hPa` : `${(p.v * 0.02953).toFixed(2)} in`} <small>{trend > 1 ? '▲ rising' : trend < -1 ? '▼ falling' : 'steady'}</small>
                </p>
                <LineChart s={s} pts={press.data!} now={now} fmt={(v) => (u === 'm' ? v.toFixed(0) : (v * 0.02953).toFixed(2))} tall={96} label="Air pressure" />
                <small className="rt-src">{away(pressAt)}</small>
              </Card>
            )}
          </div>
        </div>
      </div>
      <Card title="Marine forecast, 7 days">{hours.length ? <Forecast s={s} hours={hours} now={now} /> : marine.error ? <p className="rt-note">{marine.error}</p> : <Wait>Getting the forecast…</Wait>}</Card>
    </>
  )
}

function WindNow({ w, s }: { w: Wind; s: Station }) {
  return (
    <div className="rt-wind">
      <svg viewBox="0 0 120 120" width="112" height="112" role="img" aria-label={`Wind from ${compass(w.deg)} at ${Math.round(w.kt)} knots`}>
        <circle cx="60" cy="60" r="50" className="ring" />
        {Array.from({ length: 24 }, (_, i) => (
          <line key={i} x1="60" x2="60" y1="10" y2={i % 6 ? 14 : 18} transform={`rotate(${i * 15} 60 60)`} className="tick" />
        ))}
        {(['N', 'E', 'S', 'W'] as const).map((d, i) => (
          <text key={d} x={60 + [0, 34, 0, -34][i]} y={64 + [-30, 0, 32, 0][i]} textAnchor="middle" className="pt">
            {d}
          </text>
        ))}
        <g transform={`rotate(${w.deg + 180} 60 60)`}>
          <path d="M60 14 69 46H63V100H57V46H51Z" className="arrow" />
        </g>
      </svg>
      <div>
        <p className="rt-fig">
          {Math.round(w.kt)} <small>knots</small>
        </p>
        <p>
          From the {compass(w.deg)}
          {w.gust > w.kt + 1 && `, gusting ${Math.round(w.gust)}`}
        </p>
        <small className="rt-src">{clock(s, w.t)}</small>
      </div>
    </div>
  )
}

/** Where the water stands on the way to flooding. */
function Ladder({ m, level }: { m: NonNullable<ReturnType<typeof useMarks>['data']>; level?: number }) {
  const { rip } = useApp()
  const u = rip.units
  const rows = ([
    [m.record ? `Record, ${new Date(`${m.record.on.slice(0, 4)}-${m.record.on.slice(4, 6)}-${m.record.on.slice(6, 8)}T12:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })}` : '', m.record?.v, 'rec'],
    ['Major flood', m.major, 'f3'],
    ['Moderate flood', m.moderate, 'f2'],
    ['Minor flood', m.minor, 'f1'],
    ['Highest predicted tide', m.hat, ''],
    ['Usual high tide', m.mhhw, ''],
    ['Now', level, 'now'],
  ] as [string, number | undefined, string][])
    .filter((r): r is [string, number, string] => r[1] !== undefined)
    .sort((a, b) => b[1] - a[1])
  const top = rows[0][1]
  return (
    <Card title="On the way to flooding">
      <ul className="rt-ladder">
        {rows.map(([l, v, k]) => (
          <li key={l} className={k}>
            <span>{l}</span>
            <i>
              <i style={{ width: `${Math.max(1, (v / top) * 100)}%` }} />
            </i>
            <b>{height(v, u)}</b>
          </li>
        ))}
      </ul>
      {level !== undefined && m.minor !== undefined && <p className="rt-cap">{level >= m.minor ? 'The water is at or above minor flood level now.' : `The water is ${height(m.minor - level, u)} below minor flood level.`}</p>}
    </Card>
  )
}

function Forecast({ s, hours, now }: { s: Station; hours: Hour[]; now: number }) {
  const { rip } = useApp()
  const days: { a: number; h: Hour[] }[] = []
  for (let i = 0; i < 7; i++) {
    const a = dayStart(s.tz, now, i)
    const h = hours.filter((x) => x.t >= a && x.t < a + DAY)
    if (h.length > 2) days.push({ a, h })
  }
  const max = (h: Hour[], k: 'wind' | 'gust' | 'wave' | 'rain' | 'temp') => Math.max(...h.map((x) => x[k] ?? -Infinity))
  const waves = hours.some((h) => (h.wave ?? 0) > 0.3)
  const c = (f: number) => (rip.units === 'm' ? Math.round(((f - 32) * 5) / 9) : Math.round(f))
  return (
    <>
      <div className="rt-hours" role="list" aria-label="Next 24 hours">
        {hours.slice(0, 24).map((h) => (
          <div key={h.t} role="listitem">
            <small>{hourOf(s, h.t)}</small>
            {h.dir !== undefined && <Needle deg={h.dir + 180} size={18} />}
            <b>{h.wind !== undefined ? Math.round(h.wind) : '—'}</b>
            <small>kt</small>
            {h.temp !== undefined && <span>{c(h.temp)}°</span>}
          </div>
        ))}
      </div>
      <div className="scroll">
        <table className="rt-fc">
          <thead>
            <tr>
              <th>Day</th>
              <th>Wind</th>
              <th>Gusts</th>
              {waves && <th>Waves</th>}
              <th>Air</th>
              <th>Rain</th>
            </tr>
          </thead>
          <tbody>
            {days.map(({ a, h }) => {
              const lead = h.reduce((x, y) => ((y.wind ?? 0) > (x.wind ?? 0) ? y : x))
              const wave = max(h, 'wave')
              return (
                <tr key={a}>
                  <th>
                    {dayLabel(s, a + HOUR, now) === 'Today' ? 'Today' : weekday(s, a + HOUR)} <small>{monthDay(s, a + HOUR)}</small>
                  </th>
                  <td>
                    {Number.isFinite(max(h, 'wind')) ? `${Math.round(max(h, 'wind'))} kt ${lead.dir !== undefined ? compass(lead.dir) : ''}` : '—'}
                  </td>
                  <td>{Number.isFinite(max(h, 'gust')) ? `${Math.round(max(h, 'gust'))}` : '—'}</td>
                  {waves && <td>{Number.isFinite(wave) ? height(Math.round(wave), rip.units) : '—'}</td>}
                  <td>{Number.isFinite(max(h, 'temp')) ? `${c(max(h, 'temp'))}°` : '—'}</td>
                  <td>{Number.isFinite(max(h, 'rain')) ? `${Math.round(max(h, 'rain'))}%` : '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="rt-cap">Highest of each day. National Weather Service.</p>
    </>
  )
}
