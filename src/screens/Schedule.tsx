import { useEffect, useState } from 'react'
import { Chips } from '../components/ui'
import { getGames, isSample, nextGame } from '../data/repository'
import { countdown, gameDay, gameTime } from '../lib/time'
import { useApp } from '../state'

type F = 'all' | 'home' | 'away'

export function Schedule() {
  const { live } = useApp()
  const [f, setF] = useState<F>('all')
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [])
  const games = getGames().filter((g) => f === 'all' || (f === 'home') === g.home)
  const next = nextGame()
  const played = getGames().filter((g) => g.result)
  const last5 = played.slice(-5)
  return (
    <div className="screen">
      {next && (
        <div className="next">
          <span className="next-label">{next.id === live.gameId ? 'On now' : 'Next up'}</span>
          <h2>
            {next.home ? 'vs' : '@'} {next.opponent}
          </h2>
          <p>
            {gameDay(next.tipoff)} · {gameTime(next.tipoff)} · {next.tv} · {next.home ? 'Madison Square Garden' : 'Away'}
          </p>
          <div className="cd">
            {next.id === live.gameId ? `Live · ${live.us}-${live.them}` : countdown(next.tipoff).s > 0 ? countdown(next.tipoff).label : 'Tip-off!'}
          </div>
        </div>
      )}
      <div className="form">
        <span>Recent</span>
        {last5.map((g) => (
          <span key={g.id} className={g.result!.us > g.result!.them ? 'wl w' : 'wl l'}>
            {g.result!.us > g.result!.them ? 'W' : 'L'}
          </span>
        ))}
      </div>
      <Chips value={f} options={[{ id: 'all', label: 'All' }, { id: 'home', label: 'Home' }, { id: 'away', label: 'Away' }]} onChange={setF} />
      <ul className="games">
        {games.map((g) => {
          const won = g.result && g.result.us > g.result.them
          return (
            <li key={g.id} className={g.id === next?.id ? 'game now' : 'game'}>
              <div className="g-date">
                <strong>{gameDay(g.tipoff)}</strong>
                <span>{g.result ? 'Final' : gameTime(g.tipoff)}</span>
              </div>
              <div className="g-opp">
                <span className="ha">{g.home ? 'vs' : '@'}</span>
                <span className="crest sm">{g.oppAbbr}</span>
                <span className="oname">{g.opponent}</span>
              </div>
              <div className="g-res">
                {g.result ? (
                  <>
                    <span className={won ? 'wl w' : 'wl l'}>{won ? 'W' : 'L'}</span>
                    <span>
                      {g.result.us}-{g.result.them}
                    </span>
                  </>
                ) : (
                  <span className="tv">{g.tv}</span>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {isSample && <p className="sample">Sample schedule for the preview.</p>}
    </div>
  )
}
