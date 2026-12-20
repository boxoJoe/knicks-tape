// Live leaderboards for every tour. Live boards refresh every 30 seconds; any
// event of the season can be picked, and tapping a player opens their card.
// "My players" are pinned to the top.
import { useMemo, useState } from 'react'
import { Icon } from '../../components/Icon'
import { featured, STROKE_TOURS, tourEvents, type TourId } from '../../data/golf'
import { tap } from '../../lib/haptics'
import { useApp } from '../../state'
import { EventHead, PlayerRow, TourChips, useBoard, usePlayerCard } from './parts'

export function Leaderboard({ wide }: { wide: boolean }) {
  const app = useApp()
  const { golf, favs, focus } = app
  const [tour, setTour] = useState<TourId>(() => focus?.tour ?? ((STROKE_TOURS.find((t) => featured(golf, t)?.state === 'in') ?? 'pga') as TourId))
  const [pick, setPick] = useState<string | null>(focus?.id ?? null)
  const [q, setQ] = useState('')
  const events = tourEvents(golf, tour).filter((e) => !e.canceled)
  const ev = events.find((e) => e.id === pick) ?? featured(golf, tour)
  const { board, loading } = useBoard(ev)
  const { card, openPlayer } = usePlayerCard()
  const favIds = useMemo(() => new Set(favs.map((f) => f.id)), [favs])
  const rows = (board ?? []).filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()))
  const mine = rows.filter((p) => favIds.has(p.id))
  // A cut line between the last player who made it and the first who didn't.
  const firstOut = rows.findIndex((p) => p.out)

  return (
    <div className="screen golf-board">
      <TourChips
        value={tour}
        tours={STROKE_TOURS}
        onChange={(t) => {
          tap()
          setTour(t as TourId)
          setPick(null)
          app.setFocus(null)
        }}
      />
      <div className="lb-pick">
        <label className="srcpick">
          <span className="srcpick-k">Event</span>
          <span className="srcpick-v">{ev?.name ?? 'No events'}</span>
          <select
            aria-label="Event"
            value={ev?.id ?? ''}
            onChange={(e) => {
              setPick(e.target.value)
              app.setFocus(null)
            }}
          >
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {new Date(e.start).toLocaleDateString([], { month: 'short', day: 'numeric' })} · {e.name}
                {e.winner ? ` (${e.winner.name})` : e.state === 'in' ? ' (live)' : ''}
              </option>
            ))}
          </select>
        </label>
        <input className="lb-search" type="search" placeholder="Find a player" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a player" />
      </div>
      {!ev ? (
        <p className="empty">Loading the schedule…</p>
      ) : (
        <>
          <EventHead ev={ev} />
          {!board ? (
            <p className="empty">{loading ? 'Loading leaderboard…' : ev.state === 'pre' ? 'The field and tee times appear here the week of the event.' : ev.teamResult ? ev.teamResult : 'Leaderboard not available.'}</p>
          ) : (
            <>
              {mine.length > 0 && (
                <section className="sec">
                  <h2 className="h2">
                    <Icon name="star" size={14} /> My players
                  </h2>
                  <div className="lb">
                    {mine.map((p) => (
                      <PlayerRow key={`m${p.id}`} p={p} ev={ev} rounds={wide} fav onOpen={() => openPlayer(p.id, p.name, ev.tour)} />
                    ))}
                  </div>
                </section>
              )}
              <div className="lb">
                <div className="lb-row lb-h" aria-hidden="true">
                  <span className="lb-pos">Pos</span>
                  <span className="lb-name">Player</span>
                  <span className="par">To par</span>
                  {ev.state === 'in' && <span className="lb-today">Today</span>}
                  <span className="lb-thru">{ev.state === 'post' ? (rows.some((p) => p.earnings) ? 'Money' : 'Total') : 'Thru'}</span>
                  {wide && (
                    <span className="lb-rds">
                      {Array.from({ length: ev.rounds ?? 4 }, (_, i) => (
                        <i key={i}>R{i + 1}</i>
                      ))}
                    </span>
                  )}
                </div>
                {rows.map((p, i) => (
                  <div key={p.id} style={{ display: 'contents' }}>
                    {i === firstOut && firstOut > 0 && <div className="cut-line">{ev.state === 'post' ? 'Cut' : 'Cut line'}{ev.cut ? ` · ${ev.cut}` : ''}</div>}
                    <PlayerRow p={p} ev={ev} rounds={wide} fav={favIds.has(p.id)} onOpen={() => openPlayer(p.id, p.name, ev.tour)} />
                  </div>
                ))}
              </div>
            </>
          )}
          <a className="link out-link" href={ev.link} target="_blank" rel="noreferrer">
            Full leaderboard and shot tracker on ESPN <Icon name="out" size={14} />
          </a>
        </>
      )}
      {card}
    </div>
  )
}
