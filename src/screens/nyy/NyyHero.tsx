import { Bronx } from '../../components/Pinstripe'
import { lastGame, nextGame, ordinal, ourRow, type Yanks } from '../../data/nyy'
import { gameDay, gameTime } from '../../lib/time'
import { useApp } from '../../state'

/** How last October ended, from the postseason games on file. */
export function octoberLine(y: Yanks) {
  const post = y.games.filter((g) => g.kind === 'post' && g.state === 'post' && !g.postponed)
  if (!post.length) return null
  const last = post[post.length - 1]
  const round = (last.note ?? '').split(' - ')[0] || 'postseason'
  const won = (last.us ?? 0) > (last.them ?? 0)
  if (won && /world series/i.test(round)) return 'World Series champions'
  return won ? `Won the ${round}` : `Out in the ${round}`
}

export function NyyHero() {
  const { nyy } = useApp()
  const next = nextGame(nyy)
  const last = lastGame(nyy)
  const me = ourRow(nyy)
  const inSeason = nyy.games.some((g) => g.kind === 'reg' && g.state !== 'pre' && new Date(g.date).getFullYear() === new Date().getFullYear()) && next?.kind !== 'spring'
  const oct = octoberLine(nyy)
  const days = next ? Math.ceil((new Date(next.date).getTime() - Date.now()) / 864e5) : 0
  return (
    <header className="hero">
      <Bronx height={150} />
      <div className="hero-txt">
        <h1>The Pinstripe</h1>
        {me && (
          <p>
            {inSeason ? '' : `${nyy.statsSeason}: `}
            {me.row.w}-{me.row.l} · {ordinal(me.place)} {me.div}
            {inSeason ? ` · ${me.row.strk}` : oct ? ` · ${oct}` : ''}
          </p>
        )}
      </div>
      <div className="strip">
        {next && (
          <div>
            <span>{next.state === 'in' ? 'Live' : next.kind === 'spring' && days > 1 ? 'Spring Training' : 'Next'}</span>
            <b>
              {next.state === 'in' ? `${next.us ?? 0}-${next.them ?? 0} ` : next.home ? 'vs ' : '@ '}
              {next.opp.abbr}
            </b>
            <small>{next.state === 'in' ? `${next.detail}${next.tv[0] ? ' · ' + next.tv[0] : ''}` : days > 6 ? `${new Date(next.date).toLocaleDateString([], { month: 'short', day: 'numeric' })} · in ${days} days${next.tv[0] ? ' · ' + next.tv[0] : ''}` : `${gameDay(next.date)} ${gameTime(next.date)}${next.tv[0] ? ' · ' + next.tv[0] : ''}`}</small>
          </div>
        )}
        {last && (
          <div>
            <span>{last.kind === 'post' && last.note ? last.note.split(' - ')[0] : 'Last'}</span>
            <b className={last.us! > last.them! ? 'w' : 'l'}>
              {last.us! > last.them! ? 'W' : 'L'} {last.us}-{last.them}
            </b>
            <small>
              {last.home ? 'vs' : '@'} {last.opp.abbr} · {gameDay(last.date)}
            </small>
          </div>
        )}
        {me && (
          <div>
            <span>{me.div}</span>
            <b>{ordinal(me.place)}</b>
            <small>{me.row.gb === '-' || me.row.gb === '0' ? 'Division lead' : `${me.row.gb} GB · ${me.row.l10} L10`}</small>
          </div>
        )}
      </div>
    </header>
  )
}
