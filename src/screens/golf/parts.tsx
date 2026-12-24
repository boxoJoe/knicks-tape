// Shared GolfGrip pieces: tour chips, leaderboard rows, the player card and a
// hook that loads any event's leaderboard on demand.
import { useEffect, useRef, useState } from 'react'
import { Icon } from '../../components/Icon'
import { fetchLeaderboard, money, TOURS, tourById, worldRank, type GolfEvent, type GolfPlayer, type TourId } from '../../data/golf'
import { tvLine } from '../../data/golf-watch'
import { tap } from '../../lib/haptics'
import { gameTime } from '../../lib/time'
import { useApp } from '../../state'
import { useBackToClose } from '../../lib/backSwipe'

export function Flag({ src, alt }: { src?: string; alt?: string }) {
  if (!src) return null
  return <img className="flag" src={src} alt={alt ?? ''} title={alt} loading="lazy" onError={(e) => (e.currentTarget.style.display = 'none')} />
}

export const parClass = (s?: string) => (!s || s === 'E' || s === '-' ? 'par e' : s.startsWith('-') ? 'par u' : 'par o')
export const thruText = (t?: string) => (t?.startsWith('tee:') ? gameTime(t.slice(4)) : t ?? '')

export function TourChips({ value, onChange, tours, extra }: { value: string; onChange: (t: string) => void; tours?: TourId[]; extra?: { id: string; label: string }[] }) {
  const list = (tours ?? TOURS.map((t) => t.id)).map(tourById)
  // Keep the chosen tour in view (e.g. Specials, far right, when it's the one being played).
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = row.current?.querySelector<HTMLElement>('.chip.on')
    if (el && row.current) row.current.scrollTo({ left: el.offsetLeft - 12, behavior: 'smooth' })
  }, [value])
  return (
    <div className="chips tour-chips" role="tablist" ref={row}>
      {extra?.map((o) => (
        <button key={o.id} role="tab" aria-selected={value === o.id} className={value === o.id ? 'chip on' : 'chip'} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
      {list.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} className={value === t.id ? 'chip on' : 'chip'} onClick={() => onChange(t.id)}>
          <i className="tour-dot" style={{ background: t.color }} />
          {t.short}
        </button>
      ))}
    </div>
  )
}

/** Leaderboard for any event: the bundled one if we have it, else fetched from ESPN. */
export function useBoard(ev?: GolfEvent): { board: GolfPlayer[] | null; loading: boolean } {
  const { golf } = useApp()
  const have = ev ? golf.boards[ev.id] : undefined
  const [fetched, setFetched] = useState<Record<string, GolfPlayer[]>>({})
  const [loading, setLoading] = useState(false)
  const id = ev?.id
  const tour = ev?.tour
  const future = ev?.state === 'pre' && new Date(ev.start).getTime() - Date.now() > 10 * 864e5
  useEffect(() => {
    if (!id || !tour || tour === 'more' || tour === 'world' || have?.length || fetched[id] || future || import.meta.env.MODE === 'preview') return
    let alive = true
    setLoading(true)
    fetchLeaderboard(async (u) => {
      const r = await fetch(u)
      if (!r.ok) throw new Error(String(r.status))
      return r.text()
    }, tour, id)
      .then((r) => alive && r && setFetched((m) => ({ ...m, [id]: r.board })))
      .catch(() => undefined)
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [id, tour, have, fetched, future])
  const b = have?.length ? have : id ? fetched[id] ?? null : null
  return { board: b?.length ? b : null, loading }
}

export function PlayerRow({ p, ev, onOpen, rounds, fav }: { p: GolfPlayer; ev: GolfEvent; onOpen?: () => void; rounds?: boolean; fav?: boolean }) {
  const done = ev.state === 'post'
  // No player card behind it (some tours have none): a plain row, not a button that does nothing.
  const Row = onOpen ? 'button' : 'div'
  return (
    <Row className={`lb-row${p.out ? ' out' : ''}${fav ? ' fav' : ''}`} onClick={onOpen}>
      <span className="lb-pos">{p.pos || '–'}</span>
      <span className="lb-name">
        <Flag src={p.flag} alt={p.country} />
        <b>{p.name}</b>
        {p.amateur && <small className="am">a</small>}
        {fav && <Icon name="star" size={12} />}
      </span>
      <span className={parClass(p.toPar)}>{p.toPar}</span>
      {ev.state === 'in' && <span className={`lb-today ${parClass(p.today)}`}>{p.today ?? ''}</span>}
      <span className="lb-thru">{done ? (p.earnings ? money(p.earnings) : p.rounds.filter(Boolean).reduce((a, b) => (a ?? 0) + (b ?? 0), 0) || '') : thruText(p.thru)}</span>
      {rounds && (
        <span className="lb-rds">
          {p.rounds.slice(0, ev.rounds ?? 4).map((r, i) => (
            <i key={i}>{r ?? ''}</i>
          ))}
        </span>
      )}
    </Row>
  )
}

/** Header strip for an event: status, dates, purse, TV, cut, defending champion. */
export function EventHead({ ev }: { ev: GolfEvent }) {
  const t = tourById(ev.tour)
  const d = (iso: string) => new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' })
  return (
    <div className="ev-head" style={{ ['--tour' as string]: t.color }}>
      <span className="ev-tour">
        {t.name}
        {ev.major ? ' · Major' : ''}
      </span>
      <h2>{ev.name}</h2>
      <p>
        {ev.state === 'in' ? <span className="live-dot">{ev.detail || 'Live'}</span> : ev.canceled ? 'Canceled' : ev.state === 'post' ? 'Final' : `${d(ev.start)} – ${d(ev.end)}`}
        {ev.purse ? ` · ${ev.purse} purse` : ''}
        {ev.state !== 'post' && tvLine(ev.tv, ev.tour) ? ` · ${tvLine(ev.tv, ev.tour)}` : ev.tv ? ` · ${ev.tv}` : ''}
      </p>
      {(ev.cut || ev.defending || ev.teamResult) && (
        <p className="ev-sub">
          {ev.teamResult && <b>{ev.teamResult}</b>}
          {ev.cut && <span>Cut {ev.cut}</span>}
          {ev.defending && <span>Defending: {ev.defending}</span>}
        </p>
      )}
    </div>
  )
}

/** Player card: bio, season numbers, splits, recent finishes. Opens over the screen. */
export function PlayerCard({ id, name, tour, onClose }: { id: string; name: string; tour: TourId; onClose: () => void }) {
  const app = useApp()
  const p = app.players[id]
  useBackToClose(true, onClose)
  useEffect(() => app.wantPlayer(id, tour), [id, tour, app])
  const isFav = app.favs.some((f) => f.id === id)
  const wr = worldRank(app.golf, name)
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="more-sheet player-card" role="dialog" aria-label={name}>
        <div className="grabber" />
        <header className="pc-head">
          {p?.headshot && <img className="pc-shot" src={p.headshot} alt="" onError={(e) => (e.currentTarget.style.display = 'none')} />}
          <div>
            <h2>
              <Flag src={p?.flag} alt={p?.country} /> {name}
            </h2>
            <p>
              {[wr ? `World No. ${wr}` : '', p?.age ? `${p.age} yrs` : '', p?.country, p?.college, p?.turnedPro ? `Pro since ${p.turnedPro}` : ''].filter(Boolean).join(' · ')}
            </p>
          </div>
          <button
            className={isFav ? 'fav-btn on' : 'fav-btn'}
            aria-pressed={isFav}
            onClick={() => {
              tap()
              app.toggleFav({ id, name })
            }}
          >
            <Icon name="star" size={16} /> {isFav ? 'My player' : 'Follow'}
          </button>
        </header>
        {!p ? (
          <p className="empty sm">Loading player card…</p>
        ) : (
          <>
            {p.season.length > 0 && (
              <div className="pc-stats">
                {p.season.map((s) => (
                  <div key={s.label}>
                    <b>{s.value}</b>
                    <small>
                      {s.label}
                      {s.rank ? ` · ${s.rank}` : ''}
                    </small>
                  </div>
                ))}
              </div>
            )}
            {p.splits.length > 0 && (
              <table className="pc-table">
                <thead>
                  <tr>
                    <th />
                    <th>Events</th>
                    <th>Cuts</th>
                    <th>Top 10</th>
                    <th>Wins</th>
                    <th>Avg</th>
                    <th>Money</th>
                  </tr>
                </thead>
                <tbody>
                  {p.splits.map((s) => (
                    <tr key={s.label}>
                      <th>{s.label}</th>
                      <td>{s.events}</td>
                      <td>{s.cuts}</td>
                      <td>{s.top10}</td>
                      <td>{s.wins}</td>
                      <td>{s.avg}</td>
                      <td>{s.money}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {p.recent.length > 0 && (
              <>
                <h3 className="h2">Recent finishes</h3>
                <ul className="pc-recent">
                  {p.recent.slice(0, 8).map((r) => (
                    <li key={r.id}>
                      <span>{r.name}</span>
                      <b>{r.pos}</b>
                      <span className={parClass(r.toPar)}>{r.toPar}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {p.stats.length > 0 && (
              <>
                <h3 className="h2">Season stats</h3>
                <div className="pc-grid">
                  {p.stats.map((s) => (
                    <div key={s.label}>
                      <small>{s.label}</small>
                      <b>{s.value}</b>
                      {s.rank && <i>{s.rank}</i>}
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
        <a className="link out-link" href={p?.link ?? `https://www.espn.com/golf/player/_/id/${id}`} target="_blank" rel="noreferrer">
          Full player page on ESPN <Icon name="out" size={14} />
        </a>
      </div>
    </>
  )
}

/** State for the player card: which player is open. */
export function usePlayerCard() {
  const [open, setOpen] = useState<{ id: string; name: string; tour: TourId } | null>(null)
  const card = open ? <PlayerCard {...open} onClose={() => setOpen(null)} /> : null
  return { card, openPlayer: (id: string, name: string, tour: TourId) => setOpen({ id, name, tour }) }
}
