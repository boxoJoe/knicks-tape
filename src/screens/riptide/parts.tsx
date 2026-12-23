// Pieces shared by Riptide's sections.
import type { ReactNode } from 'react'
import { Icon } from '../../components/Icon'
import type { Station, TideTable } from '../../data/riptide'
import { useTides } from '../../data/riptide-state'
import { tap } from '../../lib/haptics'
import { useApp } from '../../state'
import { zoneName } from './fmt'

export type Go = (r: string) => void

export function Star({ s, size = 22 }: { s: Station; size?: number }) {
  const { rip } = useApp()
  const on = rip.isFav(s.id)
  return (
    <button
      className={on ? 'rt-star-b on' : 'rt-star-b'}
      aria-pressed={on}
      aria-label={on ? `Remove ${s.name} from favorites` : `Add ${s.name} to favorites`}
      onClick={(e) => {
        e.stopPropagation()
        tap()
        rip.toggleFav(s.id)
      }}
    >
      <Icon name="star" size={size} />
    </button>
  )
}

/** Favorites as a row of tabs. The station on screen is listed even when it isn't a favorite. */
export function StationTabs({ go }: { go: Go }) {
  const { rip } = useApp()
  const list = rip.station && !rip.isFav(rip.station.id) ? [rip.station, ...rip.favs] : rip.favs
  return (
    <div className="rt-tabs" role="tablist" aria-label="Your stations">
      {list.map((s) => (
        <button key={s.id} role="tab" aria-selected={s.id === rip.station?.id} className={s.id === rip.station?.id ? 'on' : ''} onClick={() => (tap(), rip.pick(s))}>
          {rip.isFav(s.id) && <Icon name="star" size={13} />}
          <span>{s.name}</span>
        </button>
      ))}
      <button className="add" onClick={() => go('rip-find')}>
        + Station
      </button>
    </div>
  )
}

/** Name of the station a section is about, with its star. */
export function StationHead({ s, note }: { s: Station; note?: ReactNode }) {
  const { rip } = useApp()
  const ref = s.ref ? rip.byId.get(s.ref) : null
  return (
    <div className="rt-head">
      <div>
        <strong>{s.name}</strong>
        <span>{note ?? `${s.state ? `${s.state} · ` : ''}NOAA ${s.id} · ${zoneName(s, Date.now())}${ref ? ` · worked out from ${ref.name}` : ''}`}</span>
      </div>
      <Star s={s} />
    </div>
  )
}

/** Runs a section once there is a station and its tides; explains the wait or the failure otherwise. */
export function WithTides({ go, long = true, children }: { go: Go; long?: boolean; children: (s: Station, table: TideTable, year: boolean) => ReactNode }) {
  const { rip } = useApp()
  const { table, error, year } = useTides(rip.station, long)
  if (!rip.station) return <PickFirst go={go} />
  return (
    <div className="screen rt">
      <StationTabs go={go} />
      <StationHead s={rip.station} />
      {table ? children(rip.station, table, year) : error ? <p className="rt-note bad">{error}</p> : <Wait>Getting tides from NOAA…</Wait>}
    </div>
  )
}

export function Wait({ children }: { children: ReactNode }) {
  return (
    <p className="rt-wait" role="status">
      <Icon name="wave" size={26} />
      {children}
    </p>
  )
}

export function PickFirst({ go }: { go: Go }) {
  const { rip } = useApp()
  if (!rip.stations.length)
    return (
      <div className="screen rt">
        {rip.stationsFailed ? <p className="rt-note bad">The station list did not load. Pull down to try again.</p> : <Wait>Loading stations…</Wait>}
      </div>
    )
  return (
    <div className="screen rt">
      <div className="rt-first">
        <h2>Pick a tide station first</h2>
        <p>Enter your ZIP code or tap one on the map, and this section fills in for that spot.</p>
        <button className="primary" onClick={() => go('rip-find')}>
          <Icon name="pin" size={20} /> Find a station
        </button>
      </div>
    </div>
  )
}

export function Card({ title, action, children, className = '' }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rt-card ${className}`}>
      <header>
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  )
}

/** Compass needle pointing where something is going. */
export function Needle({ deg, size = 22 }: { deg: number; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ rotate: `${deg}deg` }} className="rt-needle">
      <path d="M12 2 18 21 12 17 6 21Z" fill="currentColor" />
    </svg>
  )
}

/** Save a text file from the page (an .ics opens in the calendar). */
export function saveFile(name: string, text: string, type = 'text/calendar') {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60e3)
}
