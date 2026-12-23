// NBA scores: tonight and the next seven days. While this page is open,
// tonight's games refresh every 20 seconds.
import { useEffect, useState } from 'react'
import { Crest, Ext } from '../components/sport'
import { etDate, type ScoreGame } from '../data/espn'
import { ageText, isUs, useScores } from '../data/sports'
import { gameTime } from '../lib/time'
import { useApp } from '../state'

const dayLabel = (yyyymmdd: string) => {
  const d = new Date(+yyyymmdd.slice(0, 4), +yyyymmdd.slice(4, 6) - 1, +yyyymmdd.slice(6, 8))
  const long = d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })
  return yyyymmdd === etDate(-1) ? `Last night · ${long}` : yyyymmdd === etDate(0) ? `Tonight · ${long}` : yyyymmdd === etDate(1) ? `Tomorrow · ${long}` : long
}
const shortDay = (yyyymmdd: string) =>
  yyyymmdd === etDate(-1) ? 'Last night' : yyyymmdd === etDate(0) ? 'Tonight' : new Date(+yyyymmdd.slice(0, 4), +yyyymmdd.slice(4, 6) - 1, +yyyymmdd.slice(6, 8)).toLocaleDateString([], { weekday: 'short', day: 'numeric' })

export function Scores() {
  const { sports } = useApp()
  const { days, updated, live } = useScores(sports.week ?? [])
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [])
  const secs = updated ? Math.max(0, Math.round((Date.now() - updated) / 1000)) : null
  const liveCount = days.flatMap((d) => d.games).filter((g) => g.state === 'in').length
  return (
    <div className="screen scores">
      <div className="sc-bar">
        <span className={live ? 'live-dot on' : 'live-dot off'}>{live && secs !== null ? `Updated ${secs}s ago · refreshes every 20s` : `Scores from ${ageText(sports)} · reconnecting`}</span>
        {liveCount > 0 && <b>{liveCount} live</b>}
      </div>
      <nav className="chips sc-days" aria-label="Jump to day">
        {days.map((d) => (
          <button key={d.date} className="chip" onClick={() => document.getElementById(`d-${d.date}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })}>
            {shortDay(d.date)} <small>{d.games.length}</small>
          </button>
        ))}
      </nav>
      {days.map((d) => (
        <section key={d.date} id={`d-${d.date}`} className="sc-day">
          <h3>
            {dayLabel(d.date)} <small>{d.games.length ? `${d.games.length} game${d.games.length > 1 ? 's' : ''}` : ''}</small>
          </h3>
          {d.games.length === 0 ? (
            <p className="intro">No games.</p>
          ) : (
            <ul className="sb-list">
              {[...d.games].sort((a, b) => order(a) - order(b) || a.tipoff.localeCompare(b.tipoff)).map((g) => (
                <GameCard key={g.id} g={g} />
              ))}
            </ul>
          )}
        </section>
      ))}
      <p className="sample">Scores from ESPN. Tap a game for the box score.</p>
    </div>
  )
}

// Knicks first, then live, upcoming, finals.
const order = (g: ScoreGame) => (isUs(g.away.id) || isUs(g.home.id) ? -1 : g.state === 'in' ? 0 : g.state === 'pre' ? 1 : 2)

function GameCard({ g }: { g: ScoreGame }) {
  const knicks = isUs(g.away.id) || isUs(g.home.id)
  const done = g.state === 'post'
  const lines = g.state !== 'pre' && g.away.lines?.length ? Math.max(4, g.away.lines.length, g.home.lines?.length ?? 0) : 0
  return (
    <li>
      <Ext href={g.link} className={'sb-g' + (knicks ? ' nyk' : '') + (g.state === 'in' ? ' in' : '')}>
        <span className={'sb-s' + (g.state === 'in' ? ' live' : '')}>
          {g.state === 'pre' ? gameTime(g.tipoff) : g.detail}
          {g.tv && <small>{g.tv}</small>}
        </span>
        {[g.away, g.home].map((t, i) => {
          const other = i ? g.away : g.home
          const won = done && (t.score ?? 0) > (other.score ?? 0)
          const ahead = g.state === 'in' && (t.score ?? 0) > (other.score ?? 0)
          return (
            <span key={i} className={'sb-t' + (won || ahead || g.state === 'pre' ? ' won' : '')}>
              <Crest abbr={t.abbr} id={t.id} size="xs" />
              <span className="sb-n">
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
        {g.leaders && <span className="sb-l">{g.leaders.map((l) => `${l.name} ${l.line}`).join(' · ')}</span>}
      </Ext>
    </li>
  )
}
