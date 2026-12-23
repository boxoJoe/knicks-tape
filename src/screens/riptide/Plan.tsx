// Best times: say what you want from the water and get every matching stretch in
// the next month, with the light and the forecast for each.
import { useMemo, useState } from 'react'
import { DAY, HOUR, between, dayStart, isDay, sky, windows, type Hour, type Station, type Tide, type TideTable } from '../../data/riptide'
import { useMarine, useNow } from '../../data/riptide-state'
import { icsFile } from '../../lib/ics'
import { usePersistent } from '../../lib/storage'
import { tap } from '../../lib/haptics'
import { useApp } from '../../state'
import { clock, compass, dayLabel, height, until } from './fmt'
import { Card, WithTides, saveFile, type Go } from './parts'

type Kind = 'low' | 'high' | 'turn' | 'fish'
const KINDS: { id: Kind; label: string; what: string }[] = [
  { id: 'low', label: 'Low water', what: 'Clamming, tidepools, shelling, a wide beach to walk' },
  { id: 'high', label: 'Deep water', what: 'Launch ramps, shallow channels, docking, a kayak in the marsh' },
  { id: 'turn', label: 'Around the turn', what: 'Diving, paddling and swimming, when the tide pauses' },
  { id: 'fish', label: 'Moving water', what: 'Fishing the two hours before and the hour after high tide' },
]
interface Prefs { kind: Kind; low: number; high: number; day: boolean; weekend: boolean }
interface Slot { from: number; to: number; best: Tide | null }

export const Plan = ({ go }: { go: Go }) => <WithTides go={go}>{(s, table) => <PlanOf key={s.id} s={s} table={table} />}</WithTides>

function PlanOf({ s, table }: { s: Station; table: TideTable }) {
  const { rip } = useApp()
  const u = rip.units
  const now = useNow(60e3)
  const marine = useMarine(s)
  const list = table.list
  const vs = useMemo(() => between(list, Date.now() - DAY, Date.now() + 30 * DAY), [list])
  const lows = vs.filter((t) => !t.hi).map((t) => t.v).sort((a, b) => a - b)
  const highs = vs.filter((t) => t.hi).map((t) => t.v).sort((a, b) => a - b)
  const floor = Math.min(...vs.map((t) => t.v))
  const roof = Math.max(...vs.map((t) => t.v))
  const q = (l: number[], k: number) => Math.round((l[Math.floor((l.length - 1) * k)] ?? 0) * 10) / 10
  // Starting points that suit this station: a middling low, a middling high.
  const [saved, setSaved] = usePersistent<Record<string, Prefs>>('rip.plan', {})
  const p: Prefs = saved[s.id] ?? { kind: 'low', low: Math.round((q(lows, 0.6) + 0.2) * 10) / 10, high: Math.round((q(highs, 0.4) - 0.5) * 10) / 10, day: true, weekend: false }
  const set = (x: Partial<Prefs>) => setSaved((cur) => ({ ...cur, [s.id]: { ...p, ...x } }))
  const [more, setMore] = useState(false)
  const start = Math.floor(now / (10 * 60e3)) * 10 * 60e3

  const slots = useMemo(() => {
    const to = start + 30 * DAY
    let raw: Slot[]
    if (p.kind === 'low' || p.kind === 'high') {
      const line = p.kind === 'low' ? p.low : p.high
      raw = windows(list, start, to, (v) => (p.kind === 'low' ? v <= line : v >= line))
    } else if (p.kind === 'turn') raw = between(list, start - 45 * 60e3, to).map((t) => ({ from: t.t - 45 * 60e3, to: t.t + 45 * 60e3, best: t }))
    else raw = between(list, start - HOUR, to).filter((t) => t.hi).map((t) => ({ from: t.t - 2 * HOUR, to: t.t + HOUR, best: t }))
    const out: Slot[] = []
    for (const w of raw) {
      if (p.day) {
        // keep only the part in daylight
        const k = sky(s, (w.from + w.to) / 2)
        if (!k.upAllDay) {
          if (!k.dawn || !k.dusk) continue
          w.from = Math.max(w.from, k.dawn)
          w.to = Math.min(w.to, k.dusk)
        }
      }
      if (w.to - w.from < 30 * 60e3 || w.to < now) continue
      if (p.weekend && !/Sat|Sun/.test(new Intl.DateTimeFormat('en-US', { timeZone: s.tz, weekday: 'short' }).format(w.from))) continue
      out.push(w)
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, list, start, p.kind, p.low, p.high, p.day, p.weekend])

  const kind = KINDS.find((k) => k.id === p.kind)!
  const groups = new Map<number, Slot[]>()
  for (const w of more ? slots : slots.slice(0, 14)) {
    const d = dayStart(s.tz, w.from)
    groups.set(d, [...(groups.get(d) ?? []), w])
  }
  const add = (w: Slot) => {
    tap()
    saveFile(
      'riptide.ics',
      icsFile('Riptide', 'Planned in Riptide', [{ uid: `${s.id}-${w.from}-${p.kind}@riptide-plan`, start: w.from, minutes: Math.round((w.to - w.from) / 60e3), title: `${kind.label} at ${s.name}`, place: s.state ? `${s.name}, ${s.state}` : s.name, notes: w.best ? `${w.best.hi ? 'High' : 'Low'} tide ${clock(s, w.best.t)}, ${height(w.best.v, u)}. Predicted by NOAA; check conditions before you go.` : 'Predicted by NOAA; check conditions before you go.' }], Date.now()),
    )
  }
  return (
    <div className="rt-main plan">
      <div>
        <Card title="What do you need?">
          <div className="rt-kinds">
            {KINDS.map((k) => (
              <button key={k.id} className={k.id === p.kind ? 'on' : ''} aria-pressed={k.id === p.kind} onClick={() => (tap(), set({ kind: k.id }))}>
                <strong>{k.label}</strong>
                <small>{k.what}</small>
              </button>
            ))}
          </div>
          {(p.kind === 'low' || p.kind === 'high') && (
            <label className="rt-slide">
              <span>
                Water {p.kind === 'low' ? 'at or below' : 'at or above'} <b>{height(p[p.kind], u)}</b>
              </span>
              <input type="range" min={Math.floor(floor * 10) / 10} max={Math.ceil(roof * 10) / 10} step={0.1} value={p[p.kind]} onChange={(e) => set({ [p.kind]: Number(e.target.value) })} />
              <small>
                <span>{height(floor, u)}</span>
                <span>{height(roof, u)}</span>
              </small>
            </label>
          )}
          <div className="rt-checks">
            <button className={p.day ? 'chip on' : 'chip'} aria-pressed={p.day} onClick={() => (tap(), set({ day: !p.day }))}>
              Daylight only
            </button>
            <button className={p.weekend ? 'chip on' : 'chip'} aria-pressed={p.weekend} onClick={() => (tap(), set({ weekend: !p.weekend }))}>
              Weekends only
            </button>
          </div>
          {p.kind === 'turn' && <p className="rt-cap">Water in inlets and channels can keep running after the tide turns. Check Currents for slack water there.</p>}
        </Card>
      </div>
      <div>
        <Card title={slots.length ? `${slots.length} time${slots.length === 1 ? '' : 's'} in the next 30 days` : 'No matches in the next 30 days'}>
          {!slots.length && <p className="rt-note">Move the slider{p.day || p.weekend ? ' or turn off a filter' : ''} to widen the search.</p>}
          <ul className="rt-slots">
            {[...groups].map(([d, ws]) => (
              <li key={d}>
                <h3>{dayLabel(s, d + HOUR, now)}</h3>
                {ws.map((w) => (
                  <div key={w.from}>
                    <span>
                      <b>
                        {clock(s, w.from)} to {clock(s, w.to)}
                      </b>
                      <small>
                        {until(w.to - w.from)}
                        {w.best && `, ${w.best.hi ? 'high' : 'low'} ${height(w.best.v, u)} at ${clock(s, w.best.t)}`}
                        {!p.day && !isDay(s, (w.from + w.to) / 2) && ', after dark'}
                        <Weather hours={marine.data?.hours} from={w.from} to={w.to} units={u} />
                      </small>
                    </span>
                    <button className="rt-more" onClick={() => add(w)} aria-label={`Add ${dayLabel(s, w.from, now)} ${clock(s, w.from)} to calendar`}>
                      + Calendar
                    </button>
                  </div>
                ))}
              </li>
            ))}
          </ul>
          {!more && slots.length > 14 && (
            <button className="rt-more big" onClick={() => setMore(true)}>
              Show all {slots.length}
            </button>
          )}
        </Card>
      </div>
    </div>
  )
}

function Weather({ hours, from, to, units }: { hours?: Hour[]; from: number; to: number; units: 'ft' | 'm' }) {
  const h = (hours ?? []).filter((x) => x.t >= from - HOUR && x.t < to)
  if (!h.length) return null
  const w = h.reduce((a, b) => ((b.wind ?? 0) > (a.wind ?? 0) ? b : a))
  const rain = Math.max(...h.map((x) => x.rain ?? 0))
  const t = h[Math.floor(h.length / 2)].temp
  return (
    <>
      <br />
      {t !== undefined && `${units === 'm' ? Math.round(((t - 32) * 5) / 9) : Math.round(t)}°, `}
      {w.wind !== undefined && `wind ${Math.round(w.wind)} kt${w.dir !== undefined ? ` ${compass(w.dir)}` : ''}`}
      {rain >= 20 && `, ${Math.round(rain)}% rain`}
    </>
  )
}
