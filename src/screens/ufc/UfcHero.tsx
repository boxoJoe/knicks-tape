import { Arena } from '../../components/Octagon'
import { lastEvent, mainEvent, nextEvent, resultLine, winnerName } from '../../data/ufc'
import { gameDay, gameTime } from '../../lib/time'
import { useApp } from '../../state'

export function UfcHero() {
  const { ufc } = useApp()
  const next = nextEvent(ufc)
  const last = lastEvent(ufc)
  const nm = next && mainEvent(next)
  const lm = last && mainEvent(last)
  return (
    <header className="hero">
      <Arena height={150} />
      <div className="hero-txt">
        <h1>UFCTape</h1>
        {next && <p>{next.state === 'in' ? `Live: ${next.short}` : `Next: ${next.name}`}</p>}
      </div>
      <div className="strip">
        {next && (
          <div>
            <span>{next.state === 'in' ? 'Live' : 'Next'}</span>
            <b>{next.short.replace('UFC Fight Night', 'Fight Night')}</b>
            <small>
              {gameDay(next.date, next.state === 'in')} {gameTime(next.date)}
              {next.tv ? ` · ${next.tv}` : ''}
            </small>
          </div>
        )}
        {nm && (
          <div>
            <span>Main event</span>
            <b>{nm.a.name.split(' ').at(-1)} v {nm.b.name.split(' ').at(-1)}</b>
            <small>{nm.weight}{nm.title ? ' · title' : ''}</small>
          </div>
        )}
        {lm && (
          <div>
            <span>Last main event</span>
            <b className="w">{winnerName(lm)?.split(' ').at(-1) ?? '—'}</b>
            <small>{resultLine(lm)}</small>
          </div>
        )}
      </div>
    </header>
  )
}
