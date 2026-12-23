import { useEffect, useState } from 'react'
import { SeasonStrip } from '../components/Charts'
import { Block, Cols } from '../components/Cols'
import { Crest, Ext, WL } from '../components/sport'
import { Chips } from '../components/ui'
import { myRow, nextGame, type SchedGame } from '../data/sports'
import { countdown, gameDay, gameTime } from '../lib/time'
import { useApp } from '../state'

type F = 'all' | 'upcoming' | 'results' | 'home' | 'away'
const FILTERS: { id: F; label: string }[] = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'all', label: 'Full season' },
  { id: 'results', label: 'Results' },
  { id: 'home', label: 'Home' },
  { id: 'away', label: 'Road' },
]

const month = (iso: string) => new Date(iso).toLocaleDateString([], { month: 'long', year: 'numeric' })
function byMonth(list: SchedGame[]) {
  const m = new Map<string, SchedGame[]>()
  for (const g of list) m.set(month(g.tipoff), [...(m.get(month(g.tipoff)) ?? []), g])
  return [...m]
}
const last = (n: string) => n.replace(/^\w\. /, '')
const shortDate = (iso: string) => new Date(iso).toLocaleDateString([], { weekday: 'short', month: 'numeric', day: 'numeric' })

export function Schedule() {
  const { sports } = useApp()
  const [f, setF] = useState<F>('upcoming')
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [])
  const all = sports.schedule
  const next = nextGame(sports)
  const played = all.filter((g) => g.state === 'post' && g.us !== undefined)
  const me = myRow(sports)
  const games = all.filter((g) => {
    if (f === 'upcoming') return g.state !== 'post'
    if (f === 'results') return g.state === 'post'
    if (f === 'home') return g.home
    if (f === 'away') return !g.home
    return true
  })
  const list = f === 'results' ? [...games].reverse() : games

  return (
    <div className="screen sched">
      <div className="sched-top">
      {next && (
        <div className="next">
          <span className="next-label">{next.state === 'in' ? 'On now' : 'Next up'}</span>
          <h2>
            {next.home ? 'vs' : '@'} {next.opp.name}
          </h2>
          <p>
            {gameDay(next.tipoff, next.state === 'in')} · {gameTime(next.tipoff)}
            {` · ${next.tv || 'TV TBA'}`}
          </p>
          <div className="cd">{next.state === 'in' ? `Live · ${next.us ?? 0}-${next.them ?? 0}` : countdown(next.tipoff).s > 0 ? countdown(next.tipoff).label : 'Tip-off'}</div>
        </div>
      )}
      {me && (
        <div className="recbar">
          {[
            [`${me.row.w}-${me.row.l}`, 'Overall'],
            [me.row.home, 'Home'],
            [me.row.away, 'Road'],
            [me.row.l10, 'Last 10'],
            [me.row.strk, 'Streak'],
            [me.row.diff, 'Diff'],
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
        games={all.filter((g) => g.state !== 'post' || g.us !== undefined).map((g) => ({ id: g.id, when: g.tipoff, opp: `${g.home ? 'vs' : '@'} ${g.opp.abbr}`, margin: g.state === 'post' ? g.us! - g.them! : undefined }))}
        nextId={next?.id}
        jump={(id) => {
          setF('all')
          requestAnimationFrame(() => document.getElementById(`g-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
        }}
      />
      <Chips value={f} options={FILTERS} onChange={setF} />
      <Cols min={380} max={2}>
        {byMonth(list).map(([m, gs]) => (
          <Block key={m} w={gs.length + 1}>
            <ul className="games dense">
              <li className="g-month">{m}</li>
              {gs.map((g) => (
                <GameRow key={g.id} g={g} isNext={g.id === next?.id} />
              ))}
            </ul>
          </Block>
        ))}
      </Cols>
      <p className="sample">
        {all.length} games · {played.length} played · {all.length - played.length} to go. Scores and leaders from ESPN. Tap a game for the full box score.
      </p>
    </div>
  )
}

function GameRow({ g, isNext }: { g: SchedGame; isNext: boolean }) {
  const done = g.state === 'post' && g.us !== undefined
  return (
    <li id={`g-${g.id}`} className={isNext ? 'game now' : 'game'}>
      <Ext href={g.link} className="g-link">
        <div className="g-date">
          <strong>{shortDate(g.tipoff)}</strong>
          <span>{done ? g.detail : g.state === 'in' ? 'Live' : gameTime(g.tipoff)}</span>
        </div>
        <div className="g-opp">
          <span className="ha">{g.home ? 'vs' : '@'}</span>
          <Crest abbr={g.opp.abbr} id={g.opp.id} size="xs" />
          <div className="g-name">
            <span className="oname">
              {g.opp.short}
              {g.type === 'cup' && <span className="cup">Cup</span>}
            </span>
            {done && (
              <small className="g-lead">
                {[g.pts && `${last(g.pts.name)} ${g.pts.value} pts`, g.reb && `${last(g.reb.name)} ${g.reb.value} reb`, g.ast && `${last(g.ast.name)} ${g.ast.value} ast`].filter(Boolean).join(' · ')}
              </small>
            )}
          </div>
        </div>
        <div className="g-res">
          {done ? (
            <>
              <span className="g-score">
                <WL us={g.us} them={g.them} /> {g.us}-{g.them}
              </span>
              <small>{[g.record, g.tv].filter(Boolean).join(' · ')}</small>
            </>
          ) : g.state === 'in' ? (
            <>
              <span className="g-score live">
                {g.us ?? 0}-{g.them ?? 0}
              </span>
              {g.tv && <small>{g.tv}</small>}
            </>
          ) : (
            <span className="tv">{g.tv || '—'}</span>
          )}
        </div>
      </Ext>
    </li>
  )
}
