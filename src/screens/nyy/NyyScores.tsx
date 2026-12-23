// Every MLB game on a day, live from ESPN: score, inning, outs and runners,
// probable starters before first pitch, decisions after. Yankees game first.
import { useEffect, useState } from 'react'
import { Cols } from '../../components/Cols'
import { Icon } from '../../components/Icon'
import { Empty } from '../../components/ui'
import { fetchScoreboard, isUs, nextGame, type MGame, type ScoreGame } from '../../data/nyy'
import { gameTime } from '../../lib/time'
import { useApp } from '../../state'
import { Diamond, GameRow, Tm } from './parts'

const day = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

export function NyyScores() {
  const { nyy, nyyGet } = useApp()
  // Until 6 AM, open on last night: West Coast games run past midnight.
  const [date, setDate] = useState(() => new Date(Date.now() - 6 * 3600e3))
  const [games, setGames] = useState<ScoreGame[] | null>(null)
  const [err, setErr] = useState(false)
  const key = date.toDateString()
  useEffect(() => {
    let alive = true
    setGames(null)
    setErr(false)
    const load = () =>
      fetchScoreboard(nyyGet, date)
        .then((g) => alive && setGames(g))
        .catch(() => alive && setErr(true))
    load()
    const id = setInterval(() => document.visibilityState === 'visible' && load(), 20e3)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const next = nextGame(nyy)
  const sorted = (games ?? []).slice().sort((a, b) => Number(isUs(b.home.id) || isUs(b.away.id)) - Number(isUs(a.home.id) || isUs(a.away.id)) || a.date.localeCompare(b.date))
  return (
    <div className="screen">
      <div className="datebar">
        <button onClick={() => setDate((d) => day(d, -1))} aria-label="Previous day">
          <Icon name="back" />
        </button>
        <strong>{date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</strong>
        <button onClick={() => setDate((d) => day(d, 1))} aria-label="Next day" className="fwd">
          <Icon name="back" />
        </button>
      </div>
      {err && <Empty>Scores could not load. Pull to refresh or try again in a moment.</Empty>}
      {!err && games === null && <Empty>Loading scores…</Empty>}
      {games && !games.length && (
        <Empty>
          No MLB games on this day.
          {next && (
            <>
              {' '}
              <button className="link" onClick={() => setDate(new Date(next.date))}>
                Jump to the Yankees' next game ({new Date(next.date).toLocaleDateString([], { month: 'short', day: 'numeric' })})
              </button>
            </>
          )}
        </Empty>
      )}
      {games && !games.length && next && <Ahead games={nyy.games.filter((g) => g.state === 'pre' && !g.postponed && g.date >= date.toISOString()).slice(0, 9)} />}
      <div className="sb-grid">
        {sorted.map((g) => (
          <ScoreCard key={g.id} g={g} />
        ))}
      </div>
    </div>
  )
}

/** A day without baseball still shows what is coming. */
function Ahead({ games }: { games: MGame[] }) {
  if (!games.length) return null
  return (
    <section className="sec">
      <header className="sec-h">
        <h2>Next for the Yankees</h2>
      </header>
      <Cols min={280} max={3} className="rowgap">
        {games.map((g) => (
          <GameRow key={g.id} g={g} />
        ))}
      </Cols>
    </section>
  )
}

function ScoreCard({ g }: { g: ScoreGame }) {
  const ours = isUs(g.home.id) || isUs(g.away.id)
  const row = (s: ScoreGame['away'], other: ScoreGame['away']) => (
    <div className={`sb-team${g.state === 'post' && (s.score ?? 0) > (other.score ?? 0) ? ' win' : ''}`}>
      <Tm abbr={s.abbr} id={s.id} size="xs" />
      <span className="sb-name">
        {s.name}
        <small>{g.state === 'pre' ? s.probable ?? s.record : s.record}</small>
      </span>
      {g.state !== 'pre' && (
        <>
          <span className="sb-he">
            {s.hits ?? ''}
            <i>{s.errors ?? ''}</i>
          </span>
          <b>{s.score}</b>
        </>
      )}
    </div>
  )
  return (
    <a className={`sb-card${ours ? ' ours' : ''}${g.state === 'in' ? ' live' : ''}`} href={`https://www.espn.com/mlb/game/_/gameId/${g.id}`} target="_blank" rel="noreferrer">
      <div className="sb-teams">
        {row(g.away, g.home)}
        {row(g.home, g.away)}
      </div>
      <div className="sb-side">
        {g.state === 'in' ? (
          <>
            <span className="sb-inn">{g.detail}</span>
            {g.on && <Diamond on={g.on} outs={g.outs} size={40} />}
          </>
        ) : (
          <span className="sb-inn">{g.state === 'pre' ? gameTime(g.date) : g.detail}</span>
        )}
        {g.tv[0] && <small>{g.tv.slice(0, 2).join(', ')}</small>}
      </div>
      {(g.note || (g.state === 'post' && g.wp) || (g.state === 'in' && g.pitcher)) && (
        <p className="sb-foot">
          {g.note && <i>{g.note}</i>}
          {g.state === 'post' && [g.wp && `W ${g.wp}`, g.lp && `L ${g.lp}`, g.sv && `S ${g.sv}`].filter(Boolean).join(' · ')}
          {g.state === 'in' && g.pitcher && `P ${g.pitcher}${g.batter ? ` · AB ${g.batter}` : ''}`}
        </p>
      )}
    </a>
  )
}
