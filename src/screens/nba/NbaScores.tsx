// The Handle: scores. Three days back to a week ahead; tonight's games refresh
// every 20 seconds while one is on. Tap a game for its gamecast.
import { useEffect, useState } from 'react'
import { etDate, lateGames, type ScoreGame } from '../../data/nba'
import { useApp } from '../../state'
import { Logo, openGame, TeamBar, tipTime, usePick, ymd } from './parts'

export function NbaScores() {
  const { nba, nbaScoresAt } = useApp()
  const pick = usePick()
  const today = etDate(0)
  const [day, setDay] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 5000)
    return () => clearInterval(id)
  }, [])
  // After midnight, open on last night while its late games are still being played
  // (and stay there once they end, until another day is tapped).
  const yesterday = etDate(-1)
  const late = lateGames(nba.days).length > 0
  useEffect(() => {
    if (late) setDay((cur) => cur ?? yesterday)
  }, [late, yesterday])
  const days = nba.days.length ? nba.days : [{ date: today, games: [] }]
  const d = days.find((x) => x.date === (day ?? today)) ?? days.find((x) => x.date === today) ?? days[0]
  const mine = d.games.filter((g) => pick.has(g.away.id, g.home.id))
  const list = pick.all || showAll ? d.games : mine
  const live = d.games.filter((g) => g.state === 'in').length
  const secs = nbaScoresAt ? Math.round((Date.now() - nbaScoresAt) / 1000) : null
  return (
    <div className="screen nba-scores">
      <TeamBar />
      <nav className="chips sc-days" aria-label="Day">
        {days.map((x) => {
          const n = pick.all ? x.games.length : x.games.filter((g) => pick.has(g.away.id, g.home.id)).length
          return (
            <button key={x.date} className={x.date === d.date ? 'chip on' : 'chip'} onClick={() => setDay(x.date)}>
              {x.date === today ? 'Today' : late && x.date === yesterday ? 'Last night' : ymd(x.date).toLocaleDateString([], { weekday: 'short', day: 'numeric' })} <small>{n}</small>
            </button>
          )
        })}
      </nav>
      <div className="sc-bar">
        <span className={live ? 'live-dot on' : 'live-dot off'}>{(d.date === today || (late && d.date === yesterday)) && secs !== null ? `Updated ${secs < 60 ? `${secs}s` : `${Math.round(secs / 60)} min`} ago${live ? ' · every 20 seconds' : ''}` : ymd(d.date).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</span>
        {live > 0 && <b>{live} live</b>}
      </div>
      {!pick.all && (
        <label className="nba-toggle">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show every game this day ({d.games.length})
        </label>
      )}
      {list.length === 0 ? (
        <p className="empty">{d.games.length ? 'Your teams are off this day.' : 'No games this day.'}</p>
      ) : (
        <ul className="nba-games">
          {[...list].sort(order).map((g) => (
            <GameCard key={g.id} g={g} mine={!pick.all && pick.has(g.away.id, g.home.id)} />
          ))}
        </ul>
      )}
      <p className="sample">Scores from ESPN. Tap any game for the gamecast: live box score, shot chart, play-by-play and what fans are saying.</p>
    </div>
  )
}

const rank = (g: ScoreGame) => (g.state === 'in' ? 0 : g.state === 'pre' ? 1 : 2)
const order = (a: ScoreGame, b: ScoreGame) => rank(a) - rank(b) || a.tipoff.localeCompare(b.tipoff)

export function GameCard({ g, mine, compact }: { g: ScoreGame; mine?: boolean; compact?: boolean }) {
  const { setNbaGameId } = useApp()
  const done = g.state === 'post'
  const lines = !compact && g.state !== 'pre' && g.away.lines?.length ? Math.max(4, g.away.lines.length, g.home.lines?.length ?? 0) : 0
  return (
    <li>
      <button className={'ngc' + (g.state === 'in' ? ' in' : '') + (mine ? ' mine' : '') + (compact ? ' compact' : '')} onClick={() => openGame(g.id, setNbaGameId)}>
        <span className={'ngc-s' + (g.state === 'in' ? ' live' : '')}>
          {g.state === 'pre' ? tipTime(g.tipoff) : g.detail}
          {g.tv && <small>{g.tv}</small>}
        </span>
        {[g.away, g.home].map((t, i) => {
          const other = i ? g.away : g.home
          const lead = (done || g.state === 'in') && (t.score ?? 0) > (other.score ?? 0)
          return (
            <span key={i} className={'ngc-t' + (lead || g.state === 'pre' ? ' won' : '') + (done && !lead ? ' lost' : '')}>
              <Logo id={t.id} abbr={t.abbr} size={compact ? 20 : 24} />
              <span className="ngc-n">
                {t.name} <small>{t.record}</small>
              </span>
              {lines > 0 && (
                <span className="sb-q">
                  {Array.from({ length: lines }, (_, q) => (
                    <i key={q}>{t.lines?.[q] ?? ''}</i>
                  ))}
                </span>
              )}
              <b>{t.score ?? ''}</b>
            </span>
          )
        })}
        {!compact && g.leaders && <span className="sb-l">{g.leaders.map((l) => `${l.name} ${l.line}`).join(' · ')}</span>}
        <span className="ngc-go">{g.state === 'in' ? 'Gamecast · live' : g.state === 'post' ? 'Box score' : 'Preview'} ›</span>
      </button>
    </li>
  )
}
