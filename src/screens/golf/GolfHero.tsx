import { Course } from '../../components/Course'
import { featured, lastResult, BOARD_TOURS, tourById, type GolfEvent } from '../../data/golf'
import { tvLine } from '../../data/golf-watch'
import { gameDay } from '../../lib/time'
import { useApp } from '../../state'
import { parClass } from './parts'

const last = (n: string) => n.split(' ').slice(-1)[0]

export function GolfHero() {
  const { golf } = useApp()
  // What's on now anywhere, else the next start across the tours, else the PGA Tour's last result.
  const evs = BOARD_TOURS.map((t) => featured(golf, t)).filter(Boolean) as GolfEvent[]
  const live = evs.filter((e) => e.state === 'in')
  const next = golf.events.filter((e) => e.state === 'pre' && !e.canceled && BOARD_TOURS.includes(e.tour)).sort((a, b) => a.start.localeCompare(b.start))[0]
  const lead = live[0] && golf.boards[live[0].id]?.[0]
  const recent = BOARD_TOURS.map((t) => lastResult(golf, t)).filter((e): e is GolfEvent => !!e?.winner).sort((a, b) => b.end.localeCompare(a.end))[0]
  const tglNext = golf.matches.find((m) => m.state !== 'post')
  return (
    <header className="hero">
      <Course height={150} />
      <div className="hero-txt">
        <h1>GolfGrip</h1>
        {live.length ? <p>Live: {live.map((e) => tourById(e.tour).short).join(' · ')}</p> : next ? <p>Next: {next.name}</p> : null}
      </div>
      <div className="strip">
        {live[0] ? (
          <div>
            <span>Live · {tourById(live[0].tour).short}</span>
            <b>{lead ? `${last(lead.name)} ${lead.toPar}` : live[0].name}</b>
            <small>{live[0].detail ?? live[0].name}</small>
          </div>
        ) : next ? (
          <div>
            <span>Next · {tourById(next.tour).short}</span>
            <b>{next.name.replace(/ presented by .*| pres\. by .*/i, '')}</b>
            <small>
              {gameDay(next.start)}
              {tvLine(next.tv, next.tour) ? ` · ${tvLine(next.tv, next.tour)}` : ''}
            </small>
          </div>
        ) : null}
        {recent?.winner && (
          <div>
            <span>Last winner · {tourById(recent.tour).short}</span>
            <b>
              {last(recent.winner.name)} <i className={parClass(recent.winner.toPar)}>{recent.winner.toPar}</i>
            </b>
            <small>{recent.name}</small>
          </div>
        )}
        {tglNext && (
          <div>
            <span>{tglNext.tour.toUpperCase()}</span>
            <b>
              {tglNext.state === 'in' ? `${tglNext.away.abbr} ${tglNext.away.score ?? 0}-${tglNext.home.score ?? 0} ${tglNext.home.abbr}` : `${tglNext.away.abbr} v ${tglNext.home.abbr}`}
            </b>
            <small>
              {tglNext.state === 'in' ? tglNext.detail : gameDay(tglNext.date)}
              {tvLine(tglNext.tv, tglNext.tour) ? ` · ${tvLine(tglNext.tv, tglNext.tour)}` : ''}
            </small>
          </div>
        )}
      </div>
    </header>
  )
}
