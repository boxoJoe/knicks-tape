// The Snap's front page header: the stadium art, the week, and a scoreboard
// strip of this week's games (your teams first). Tap a game for its gamecast.
import { useMemo } from 'react'
import { SnapStadium } from '../../components/SnapArt'
import { ordinalShort } from '../../components/sport'
import { recordText } from '../../data/nfl'
import { standingOf } from '../../data/snap'
import { teamByAbbr } from '../../data/snap-teams'
import { gameDay, gameTime } from '../../lib/time'
import { useApp } from '../../state'
import { gameHas, TeamBar } from './parts'

export function SnapHero() {
  const { snap, snapTeams, setSnapGameId } = useApp()
  const games = useMemo(() => {
    const all = snap.week?.games ?? []
    const rank = (g: (typeof all)[number]) => (snapTeams.length && gameHas(g, snapTeams) ? 0 : 10) + (g.state === 'in' ? 0 : g.state === 'pre' ? 1 : 2)
    return [...all].sort((a, b) => rank(a) - rank(b) || (a.state === 'post' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)))
  }, [snap.week, snapTeams])
  const live = games.filter((g) => g.state === 'in').length
  const next = games.find((g) => g.state === 'pre')
  const me = snapTeams.length === 1 ? standingOf(snap, snapTeams[0]) : undefined
  const open = (id: string) => {
    setSnapGameId(id)
    location.hash = 'snap-game'
  }
  return (
    <>
      <header className="hero">
        <SnapStadium height={150} />
        <div className="hero-txt">
          <h1>The Snap</h1>
          <p>
            {me
              ? `${teamByAbbr(me.team.abbr)?.short} ${recordText(me)} · ${me.seed ? `${me.conf} ${ordinalShort(me.seed)} seed` : me.div}`
              : `${snap.week?.label ?? 'The NFL'}${live ? ` · ${live} live now` : next ? ` · next kickoff ${gameDay(next.date)} ${gameTime(next.date)}` : ''}`}
          </p>
        </div>
        {games.length > 0 && (
          <div className="sn-strip sn-herostrip" aria-label={`${snap.week?.label ?? 'This week'}'s games`}>
            {games.map((g) => (
              <button key={g.id} className={`sn-chipgame${g.state === 'in' ? ' live' : ''}${snapTeams.length && gameHas(g, snapTeams) ? ' mine' : ''}`} onClick={() => open(g.id)}>
                <span>
                  {g.away.abbr} {g.state !== 'pre' && <b>{g.away.score}</b>}
                </span>
                <span>
                  {g.home.abbr} {g.state !== 'pre' && <b>{g.home.score}</b>}
                </span>
                <small>{g.state === 'pre' ? `${new Date(g.date).toLocaleDateString([], { weekday: 'short' })} ${gameTime(g.date)}` : g.state === 'in' ? g.detail : 'Final'}</small>
              </button>
            ))}
          </div>
        )}
      </header>
      <TeamBar />
    </>
  )
}
