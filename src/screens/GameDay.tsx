import { Icon } from '../components/Icon'
import { Section } from '../components/ui'
import { getGames, getPlayers, isSample, nextGame } from '../data/repository'
import { gameDay, gameTime } from '../lib/time'
import { useApp } from '../state'
import { thump } from '../lib/haptics'

const periodLabel = (p: number) => (p <= 4 ? `Q${p}` : `OT${p - 4}`)

export function ScoreBug({ onClick }: { onClick?: () => void }) {
  const next = nextGame()
  const last = getGames().filter((g) => g.result).at(-1)
  if (!next) return null
  return (
    <button className="scorebug next-bug" onClick={onClick} aria-label="Open schedule">
      <div className="nb-main">
        <span className="nb-label">Next game</span>
        <strong>
          {next.home ? 'vs' : '@'} {next.opponent}
        </strong>
        <span>
          {gameDay(next.tipoff)} · {gameTime(next.tipoff)} · {next.tv}
        </span>
      </div>
      {last?.result && (
        <div className="nb-last">
          <span className="nb-label">Last</span>
          <span className={last.result.us > last.result.them ? 'wl w' : 'wl l'}>{last.result.us > last.result.them ? 'W' : 'L'}</span>
          <span>
            {last.result.us}-{last.result.them} {last.home ? 'vs' : '@'} {last.oppAbbr}
          </span>
        </div>
      )}
    </button>
  )
}

export function GameDay({ tabletop, setTabletop }: { tabletop: boolean; setTabletop: (v: boolean) => void }) {
  const app = useApp()
  const { live } = app
  const game = live
  const injuries = getPlayers().filter((p) => p.status !== 'active')
  const candidates = getPlayers().slice(0, 5)
  const quarters = Math.max(4, live.quarters.us.length)
  return (
    <div className={tabletop ? 'screen gameday tabletop' : 'screen gameday'}>
      <div className="gd-top">
        <span className="demo-pill">Demo game</span>
        <div className="board">
          <div className="board-row">
            <div className="board-team">
              <span className="crest nyk">NYK</span>
              <span className="tname">Knicks</span>
            </div>
            <div className="board-score">
              <span className={live.us >= live.them ? 'lead' : ''}>{live.us}</span>
              <span className="board-clock">
                {periodLabel(live.period)} <strong>{live.clock}</strong>
              </span>
              <span className={live.them > live.us ? 'lead' : ''}>{live.them}</span>
            </div>
            <div className="board-team">
              <span className="crest">{game.oppAbbr}</span>
              <span className="tname">{game.opponent.split(' ').pop()}</span>
            </div>
          </div>
          <div className="wp" aria-label={`Knicks win probability ${live.winProb} percent`}>
            <div className="wp-bar" style={{ width: `${live.winProb}%` }} />
            <span>Win probability {live.winProb}%</span>
          </div>
        </div>
        <div className="watch">
          <a className="watch-btn" href="https://www.msgnetworks.com" target="_blank" rel="noreferrer">
            <Icon name="tv" size={18} /> {game.tv}
          </a>
          <a className="watch-btn" href="https://www.iheart.com" target="_blank" rel="noreferrer">
            <Icon name="radio" size={18} /> Radio
          </a>
          <button className="watch-btn ghost" onClick={() => setTabletop(!tabletop)} aria-pressed={tabletop}>
            <Icon name="fold" size={18} /> {tabletop ? 'Exit tabletop' : 'Tabletop view'}
          </button>
        </div>
      </div>

      <div className="gd-bottom">
        <Section title="By quarter">
          <div className="scroll">
            <table className="lines">
              <thead>
                <tr>
                  <th />
                  {Array.from({ length: quarters }, (_, i) => (
                    <th key={i}>{periodLabel(i + 1)}</th>
                  ))}
                  <th>T</th>
                </tr>
              </thead>
              <tbody>
                {(['us', 'them'] as const).map((k) => (
                  <tr key={k}>
                    <th>{k === 'us' ? 'NYK' : game.oppAbbr}</th>
                    {Array.from({ length: quarters }, (_, i) => (
                      <td key={i}>{live.quarters[k][i] ?? '–'}</td>
                    ))}
                    <td className="tot">{k === 'us' ? live.us : live.them}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <div className="gd-grid">
          <Section title="Knicks leaders">
            <ul className="leaders">
              {live.leaders.map((l) => (
                <li key={l.name}>
                  <strong>{l.name}</strong>
                  <span>{l.line}</span>
                </li>
              ))}
            </ul>
          </Section>
          <Section title="Play by play">
            <ul className="plays">
              {live.plays.map((p, i) => (
                <li key={i + p.t + p.text} className={p.team}>
                  <span className="t">{p.t}</span>
                  <span>{p.text}</span>
                </li>
              ))}
            </ul>
          </Section>
        </div>

        <Section title="Garden meter">
          <div className="meter">
            <div className="meter-fill" style={{ width: `${Math.min(96, 40 + (live.us - live.them) * 4)}%` }} />
          </div>
          <p className="meter-cap">How loud r/NYKnicks is right now, from the live game thread.</p>
        </Section>

        <Section title="Player of the game">
          <div className="vote">
            {candidates.map((p) => (
              <button
                key={p.id}
                className={app.potg === p.id ? 'vote-btn on' : 'vote-btn'}
                aria-pressed={app.potg === p.id}
                onClick={() => {
                  app.setPotg(p.id)
                  thump()
                }}
              >
                <span className="num">{p.number}</span>
                {p.name.split(' ').slice(-1)[0]}
              </button>
            ))}
          </div>
        </Section>

        <Section title="Injury report">
          <ul className="inj">
            {injuries.map((p) => (
              <li key={p.id}>
                <span className={`status ${p.status}`}>{p.status === 'out' ? 'Out' : 'Questionable'}</span>
                <strong>{p.name}</strong>
                <span>{p.note}</span>
              </li>
            ))}
          </ul>
        </Section>
        {isSample && <p className="sample">Demo game: it plays forward every few seconds to show the live view. Real play-by-play needs a scores feed, which comes next.</p>}
      </div>
    </div>
  )
}
