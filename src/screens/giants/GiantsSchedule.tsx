// The Giants' season week by week: results with the score and record, the bye,
// upcoming kickoffs with TV, and the playoffs once they're set.
import { useEffect, useState } from 'react'
import { Ext } from '../../components/sport'
import { Chips } from '../../components/ui'
import { myStanding, nextGame, recordText, result, type NflGame } from '../../data/nfl'
import { countdown, gameDay, gameTime } from '../../lib/time'
import { Cols } from '../../components/Cols'
import { SeasonStrip } from '../../components/Charts'
import { useApp } from '../../state'
import { NflCrest, WLT } from './parts'
import { dateText } from '../../lib/dates'

type F = 'all' | 'upcoming' | 'results' | 'home' | 'away'
const FILTERS: { id: F; label: string }[] = [
  { id: 'all', label: 'Full season' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'results', label: 'Results' },
  { id: 'home', label: 'Home' },
  { id: 'away', label: 'Road' },
]
const shortDate = (iso: string) => dateText(iso, { weekday: 'short', month: 'numeric', day: 'numeric' })

export function GiantsSchedule() {
  const { giants } = useApp()
  const [f, setF] = useState<F>('all')
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [])
  const all = giants.schedule
  const next = nextGame(giants)
  const me = myStanding(giants)
  const played = all.filter((g) => g.state === 'post' && g.us !== undefined)
  const games = all.filter((g) => (f === 'upcoming' ? g.state !== 'post' : f === 'results' ? g.state === 'post' : f === 'home' ? g.home : f === 'away' ? !g.home : true))
  const list = f === 'results' ? [...games].reverse() : games
  const pf = played.reduce((n, g) => n + (g.us ?? 0), 0)
  const pa = played.reduce((n, g) => n + (g.them ?? 0), 0)

  return (
    <div className="screen sched">
      <div className="sched-top">
      {next && (
        <div className="next">
          <span className="next-label">{next.state === 'in' ? 'On now' : `Next up · ${next.weekText}`}</span>
          <h2>
            {next.home ? 'vs' : '@'} {next.opp.name}
          </h2>
          <p>
            {gameDay(next.date, next.state === 'in')} · {gameTime(next.date)}
            {` · ${next.tv || 'TV TBA'}`}
          </p>
          <div className="cd">{next.state === 'in' ? `Live · ${next.us ?? 0}-${next.them ?? 0}` : countdown(next.date).s > 0 ? countdown(next.date).label : 'Kickoff'}</div>
        </div>
      )}
      {me && (
        <div className="recbar">
          {[
            [recordText(me), 'Overall'],
            [me.home, 'Home'],
            [me.road, 'Road'],
            [me.divRec, 'Division'],
            [me.strk, 'Streak'],
            [`${pf - pa > 0 ? '+' : ''}${pf - pa}`, 'Point diff'],
          ].map(([v, k]) => (
            <div key={k}>
              <b>{v}</b>
              <span>{k}</span>
            </div>
          ))}
        </div>
      )}
      </div>
      <SeasonStrip
        games={all.filter((g) => g.state !== 'post' || g.us !== undefined).map((g) => ({ id: g.id, when: g.date, opp: `${g.home ? 'vs' : '@'} ${g.opp.abbr}`, margin: g.state === 'post' ? g.us! - g.them! : undefined }))}
        nextId={next?.id}
        jump={(id) => {
          setF('all')
          requestAnimationFrame(() => document.getElementById(`g-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
        }}
      />
      <Chips value={f} options={FILTERS} onChange={setF} />
      <Cols className="games dense nyg-games" min={380} max={2} down>
        {list.map((g, i) => (
          <Row key={g.id} g={g} isNext={g.id === next?.id} bye={f === 'all' && giants.bye && list[i - 1] && list[i - 1].week < giants.bye && g.week > giants.bye ? giants.bye : undefined} />
        ))}
      </Cols>
      <p className="sample">
        {played.length} played · {all.length - played.length} to go{giants.bye ? ` · bye in week ${giants.bye}` : ''}. From ESPN. Tap a game for ESPN's game page.
      </p>
    </div>
  )
}

function Row({ g, isNext, bye }: { g: NflGame; isNext: boolean; bye?: number }) {
  const done = g.state === 'post' && g.us !== undefined
  return (
    <>
      {bye && (
        <div className="g-month bye">
          Week {bye} · Bye
        </div>
      )}
      <div id={`g-${g.id}`} className={isNext ? 'game now' : 'game'}>
        <Ext href={g.link} className="g-link">
          <div className="g-date">
            <strong>{g.seasonType === 3 ? g.weekText : `Wk ${g.week}`}</strong>
            <span>{shortDate(g.date)}</span>
          </div>
          <div className="g-opp">
            <span className="ha">{g.home ? 'vs' : '@'}</span>
            <NflCrest abbr={g.opp.abbr} id={g.opp.id} size="xs" />
            <div className="g-name">
              <span className="oname">{g.opp.short}</span>
              <small className="g-lead">{done ? g.detail : g.state === 'in' ? 'Live' : gameTime(g.date)}{g.tv ? ` · ${g.tv}` : ''}</small>
            </div>
          </div>
          <div className="g-res">
            {done ? (
              <>
                <span className="g-score">
                  <WLT r={result(g.us, g.them)} /> {g.us}-{g.them}
                </span>
                <small>{g.record}</small>
              </>
            ) : g.state === 'in' ? (
              <span className="g-score live">
                {g.us ?? 0}-{g.them ?? 0}
              </span>
            ) : (
              <span className="tv">{g.tv || '—'}</span>
            )}
          </div>
        </Ext>
      </div>
    </>
  )
}
