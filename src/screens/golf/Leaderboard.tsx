// Live leaderboards for every tour. Live boards refresh every 30 seconds; any
// event of the season can be picked, and tapping a player opens their card.
// "My players" are pinned to the top.
import { useMemo, useState } from 'react'
import { Icon } from '../../components/Icon'
import { BOARD_TOURS, featured, tourById, tourEvents, type GolfEvent, type GolfPlayer, type TourId } from '../../data/golf'
import { tvLine } from '../../data/golf-watch'
import { gameTime } from '../../lib/time'
import { tap } from '../../lib/haptics'
import { useApp } from '../../state'
import { EventHead, PlayerRow, TourChips, useBoard, usePlayerCard } from './parts'
import { BoardInsights } from './BoardInsights'
import { Crowd } from '../../components/Crowd'

export function Leaderboard({ wide }: { wide: boolean }) {
  const app = useApp()
  const { golf, favs, focus } = app
  // Opens on what's being played today: a live event on any tour (PGA first), else one starting today.
  // (Follows the data as it loads until a tour is picked.)
  const [picked, setTour] = useState<TourId | null>(null)
  const tour: TourId = picked ?? focus?.tour ?? todayTour(golf.events) ?? 'pga'
  const [pick, setPick] = useState<string | null>(focus?.id ?? null)
  const [q, setQ] = useState('')
  const events = tourEvents(golf, tour).filter((e) => !e.canceled)
  const ev = events.find((e) => e.id === pick) ?? featured(golf, tour)
  const { board, loading } = useBoard(ev)
  const { card, openPlayer } = usePlayerCard()
  const favIds = useMemo(() => new Set(favs.map((f) => f.id)), [favs])
  const rows = (board ?? []).filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()))
  const onOpen = (p: GolfPlayer) => (ev && ev.tour !== 'more' && ev.tour !== 'world' ? () => openPlayer(p.id, p.name, ev.tour) : undefined)
  const mine = rows.filter((p) => favIds.has(p.id))
  // A cut line between the last player who made it and the first who didn't.
  const firstOut = rows.findIndex((p) => p.out)

  return (
    <div className="screen golf-board">
      <TourChips
        value={tour}
        tours={BOARD_TOURS}
        onChange={(t) => {
          tap()
          setTour(t as TourId)
          setPick(null)
          app.setFocus(null)
        }}
      />
      <AlsoToday
        tour={tour}
        onPick={(e) => {
          tap()
          setTour(e.tour)
          setPick(e.id)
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
            <p className="empty">{loading ? 'Loading leaderboard…' : ev.tour === 'world' && ev.state !== 'post' ? 'Live scores for this tour aren\'t available. Final results appear here a day or two after it ends.' : ev.state === 'pre' ? 'The field and tee times appear here the week of the event.' : ev.teamResult ? ev.teamResult : 'Leaderboard not available.'}</p>
          ) : (
            <div className="golf-two">
              <BoardInsights board={board} ev={ev} />
              <div className="golf-main">
              {mine.length > 0 && (
                <section className="sec">
                  <h2 className="h2">
                    <Icon name="star" size={14} /> My players
                  </h2>
                  <div className="lb">
                    {mine.map((p) => (
                      <PlayerRow key={`m${p.id}`} p={p} ev={ev} rounds={wide} fav onOpen={onOpen(p)} />
                    ))}
                  </div>
                </section>
              )}
              <div className="lb">
                <div className="lb-row lb-h" aria-hidden="true">
                  <span className="lb-pos">Pos</span>
                  <span className="lb-name">Player</span>
                  <span className="par">{ev.tour === 'world' ? 'Behind' : 'To par'}</span>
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
                {q && !rows.length && <p className="empty sm">Nobody on this leaderboard matches “{q}”.</p>}
                {rows.map((p, i) => (
                  <div key={p.id} style={{ display: 'contents' }}>
                    {i === firstOut && firstOut > 0 && <div className="cut-line">{ev.state === 'post' ? 'Cut' : 'Cut line'}{ev.cut ? ` · ${ev.cut}` : ''}</div>}
                    <PlayerRow p={p} ev={ev} rounds={wide} fav={favIds.has(p.id)} onOpen={onOpen(p)} />
                  </div>
                ))}
              </div>
              </div>
            </div>
          )}
          <a className="link out-link" href={ev.link} target="_blank" rel="noreferrer">
            Full leaderboard and shot tracker on ESPN <Icon name="out" size={14} />
          </a>
          <Crowd
            brand="golf"
            live={ev.state === 'in'}
            // A tournament runs for days: during play, the crowd covers the last 8 hours.
            start={ev.state === 'in' ? new Date(Math.floor((Date.now() - 8 * 36e5) / 36e5) * 36e5).toISOString() : undefined}
            words={[ev.name.replace(/^(the|\d{4})\s+/i, '').split(/\s+/).slice(0, 2).join(' '), ...(board ?? []).slice(0, 15).map((p) => p.name.split(' ').at(-1) ?? p.name)]}
            title={ev.state === 'in' ? 'The gallery · live' : 'Golf chatter'}
          />
        </>
      )}
      {card}
    </div>
  )
}

const isToday = (e: GolfEvent, now = Date.now()) => e.state === 'in' || (e.state !== 'post' && new Date(e.start).getTime() <= now + 18 * 3600e3 && new Date(e.end).getTime() + 30 * 3600e3 >= now)
function todayTour(events: GolfEvent[]): TourId | undefined {
  const live = events.filter((e) => BOARD_TOURS.includes(e.tour) && !e.canceled && isToday(e))
  return BOARD_TOURS.find((t) => live.some((e) => e.tour === t && e.state === 'in')) ?? BOARD_TOURS.find((t) => live.some((e) => e.tour === t))
}

/** Everything else on today: other tours' live events, and TGL/WTGL matches (they have their own tab). */
function AlsoToday({ tour, onPick }: { tour: TourId; onPick: (e: GolfEvent) => void }) {
  const { golf } = useApp()
  const now = Date.now()
  const others = golf.events.filter((e) => BOARD_TOURS.includes(e.tour) && e.tour !== tour && !e.canceled && isToday(e, now))
  const day = new Date().toDateString()
  const matches = golf.matches.filter((m) => m.state === 'in' || (m.state === 'pre' && new Date(m.date).toDateString() === day))
  if (!others.length && !matches.length) return null
  return (
    <div className="also-today">
      <span className="also-k">Also today</span>
      {others.map((e) => (
        <button key={e.id} className="also-ev" onClick={() => onPick(e)}>
          <i className="tour-dot" style={{ background: tourById(e.tour).color }} />
          {tourById(e.tour).short} · {e.name.replace(/ presented by .*/i, '')}
          {e.state === 'in' ? <b className="live-dot">Live</b> : null}
        </button>
      ))}
      {matches.map((m) => (
        <a key={m.id} className="also-ev" href="#golf-tgl">
          <i className="tour-dot" style={{ background: tourById(m.tour).color }} />
          {tourById(m.tour).short} · {m.away.abbr} vs {m.home.abbr} {m.state === 'in' ? <b className="live-dot">Live</b> : gameTime(m.date)}
          {tvLine(m.tv, m.tour) ? ` · ${tvLine(m.tv, m.tour)}` : ''}
        </a>
      ))}
    </div>
  )
}
