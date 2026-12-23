// My stations: every favorite at a glance, live. The first one opens with the app.
import { Icon } from '../../components/Icon'
import { DAY, HOUR, between, dayStart, tideNow, type Station } from '../../data/riptide'
import { useCurve, useNow, useTides, useWater } from '../../data/riptide-state'
import { tap } from '../../lib/haptics'
import { useApp } from '../../state'
import { clock, dayLabel, height, monthDay, num, until } from './fmt'
import { PickFirst, type Go } from './parts'
import { Spark } from './TideChart'

export function Mine({ go }: { go: Go }) {
  const { rip } = useApp()
  if (!rip.stations.length) return <PickFirst go={go} />
  return (
    <div className="screen rt">
      {rip.favs.length === 0 ? (
        <div className="rt-first">
          <h2>No favorites yet</h2>
          <p>Tap the star on any station and it lives here, with its tide updating by itself. The first one opens with Riptide.</p>
          <button className="primary" onClick={() => go('rip-find')}>
            <Icon name="pin" size={20} /> Find a station
          </button>
        </div>
      ) : (
        <>
          <div className="rt-cards">
            {rip.favs.map((s, i) => (
              <FavCard key={s.id} s={s} i={i} n={rip.favs.length} go={go} />
            ))}
          </div>
          <button className="rt-cta" onClick={() => go('rip-find')}>
            <Icon name="pin" size={24} />
            <span>
              <strong>Add another station</strong>
              By ZIP code, name, or on the map
            </span>
          </button>
        </>
      )}
    </div>
  )
}

function FavCard({ s, i, n, go }: { s: Station; i: number; n: number; go: Go }) {
  const { rip } = useApp()
  const now = useNow()
  const { table, error } = useTides(s, false)
  const curve = useCurve(s)
  const water = useWater(s)
  const at = table ? tideNow(now, table.list, curve.data) : null
  const last = water.data?.at(-1)
  const gauge = last && now - last.t < 32 * 60e3 ? last : null
  const a = dayStart(s.tz, now)
  const month = table ? between(table.list, now - 3 * DAY, now + 30 * DAY).map((t) => t.v) : []
  const open = () => {
    tap()
    rip.pick(s)
    go('rip')
  }
  const lo = Math.min(...month)
  const hi = Math.max(...month)
  const full = at ? Math.max(0.04, Math.min(1, ((gauge?.v ?? at.v) - lo) / (hi - lo || 1))) : 0
  return (
    <article className="rt-fav">
      <button className="rt-fav-m" onClick={open} aria-label={`Open ${s.name}`}>
        <span className="n">
          <strong>{s.name}</strong>
          <small>
            {s.state}
            {i === 0 ? `${s.state ? ' · ' : ''}Opens first` : ''}
            {gauge ? ' · Live gauge' : ''}
          </small>
        </span>
        {at ? (
          <>
            <span className="lv">
              <span className="staff" aria-hidden="true">
                <i style={{ height: `${full * 100}%` }} />
              </span>
              <span>
                <b>{num(gauge?.v ?? at.v, rip.units)}</b>
                <em className={at.rising ? 'up' : 'dn'}>
                  {rip.units} {at.rising ? '▲ rising' : '▼ falling'}
                </em>
              </span>
            </span>
            <Spark list={table!.list} from={a} to={dayStart(s.tz, now, 1)} now={now} w={300} h={58} lo={lo} hi={hi} />
            <span className="nx">
              {[at.next, at.after].map(
                (t) =>
                  t && (
                    <span key={t.t}>
                      <small>{t === at.next ? `${t.hi ? 'High' : 'Low'} in ${until(t.t - now)}` : `${t.hi ? 'High' : 'Low'}, ${dayLabel(s, t.t, now).toLowerCase() === 'today' ? 'today' : t.t - now < 36 * HOUR ? 'tomorrow' : monthDay(s, t.t)}`}</small>
                      <b>
                        {clock(s, t.t)} <i>{height(t.v, rip.units)}</i>
                      </b>
                    </span>
                  ),
              )}
            </span>
          </>
        ) : (
          <span className="rt-fav-w">{error ?? 'Getting tides…'}</span>
        )}
      </button>
      <div className="rt-fav-b">
        <button className="order-btn" aria-label={`Move ${s.name} up`} disabled={i === 0} onClick={() => (tap(), rip.moveFav(s.id, -1))}>
          <Icon name="up" size={18} />
        </button>
        <button className="order-btn" aria-label={`Move ${s.name} down`} disabled={i === n - 1} onClick={() => (tap(), rip.moveFav(s.id, 1))}>
          <Icon name="down" size={18} />
        </button>
        <button
          className="rt-more"
          onClick={() => {
            rip.pick(s)
            go('rip-cal')
          }}
        >
          Add to calendar
        </button>
        <button className="rt-more q" onClick={() => (tap(), rip.toggleFav(s.id))}>
          Remove
        </button>
      </div>
    </article>
  )
}
