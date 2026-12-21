// This week around the NFL: every game with the live situation, the Giants and
// NFC East games first among the ones on at the same time.
import { Ext } from '../../components/sport'
import type { ScoreGame } from '../../data/nfl'
import { gameDay, gameTime } from '../../lib/time'
import { useApp } from '../../state'
import { isNyg, NflCrest } from './parts'

const EAST = new Set(['NYG', 'DAL', 'PHI', 'WSH'])
const slot = (g: ScoreGame) => (g.state === 'in' ? 'On now' : g.state === 'post' ? 'Final' : `${gameDay(g.date)} · ${gameTime(g.date)}`)

export function GiantsScores() {
  const { giants } = useApp()
  const w = giants.week
  if (!w?.games.length) return <p className="empty">This week's games load with the next refresh.</p>
  const order = (g: ScoreGame) => (isNyg(g.home.id) || isNyg(g.away.id) ? 0 : EAST.has(g.home.abbr) || EAST.has(g.away.abbr) ? 1 : 2)
  const groups = new Map<string, ScoreGame[]>()
  const sorted = [...w.games].sort((a, b) => (a.state === 'in' ? 0 : a.state === 'pre' ? 1 : 2) - (b.state === 'in' ? 0 : b.state === 'pre' ? 1 : 2) || a.date.localeCompare(b.date) || order(a) - order(b))
  for (const g of sorted) groups.set(slot(g), [...(groups.get(slot(g)) ?? []), g])
  return (
    <div className="screen scores nyg-scores">
      <p className="legend-note">
        {w.label} · {w.games.filter((g) => g.state === 'in').length ? 'live, updates every 30 seconds' : 'from ESPN'}
      </p>
      <div className="daypack">
      {[...groups.entries()].map(([label, games]) => (
        <section key={label} className={`sec g${Math.min(3, games.length)}`}>
          <header className="sec-h">
            <h2>{label}</h2>
          </header>
          <div className="nfl-cards">
            {games.map((g) => (
              <Card key={g.id} g={g} />
            ))}
          </div>
        </section>
      ))}
      </div>
    </div>
  )
}

function Card({ g }: { g: ScoreGame }) {
  const s = g.situation
  const line = (t: ScoreGame['home']) => (
    <div className={`nfl-line${t.winner ? ' win' : ''}${isNyg(t.id) ? ' me' : ''}`}>
      <NflCrest abbr={t.abbr} id={t.id} size="xs" />
      <span className="nfl-team">
        {t.short || t.abbr}
        {s?.possession === t.id && <span className="poss" aria-label="has the ball" />}
        <small>{t.record}</small>
      </span>
      <b>{g.state === 'pre' ? '' : (t.score ?? 0)}</b>
    </div>
  )
  return (
    <Ext href={g.link} className={`nfl-card${g.state === 'in' ? ' live' : ''}${isNyg(g.home.id) || isNyg(g.away.id) ? ' mine' : ''}`}>
      {line(g.away)}
      {line(g.home)}
      <div className="nfl-foot">
        {g.state === 'in' ? (
          <>
            <span className="live-dot">{g.detail}</span>
            {g.tv && <span>{g.tv}</span>}
            {s?.shortDownDistance && <span className={s.redZone ? 'rz' : ''}>{s.shortDownDistance}</span>}
          </>
        ) : g.state === 'post' ? (
          <>
            <span>{g.detail}</span>
            {g.tv && <span>{g.tv}</span>}
          </>
        ) : (
          <>
            <span>{gameTime(g.date)}</span>
            <span>{[g.tv, g.odds].filter(Boolean).join(' · ')}</span>
          </>
        )}
      </div>
      {g.state === 'in' && s?.lastPlay && <p className="nfl-last">{s.lastPlay}</p>}
    </Ext>
  )
}
