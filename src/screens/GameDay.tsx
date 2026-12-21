// Game Day. Before tip: countdown, matchup and tale of the tape. During a real
// Knicks game: live score, quarters, box score and plays (refreshed every 20s).
// After: the final box score until the next game's window opens.
import { useEffect, useState, type ReactNode } from 'react'
import { Icon } from '../components/Icon'
import { Crest, Ext, f1, Rank, WL } from '../components/sport'
import { Chips, Section } from '../components/ui'
import type { BoxPlayer, GameDetail } from '../data/espn'
import { currentGame, lastGame, leagueTeam, nextGame, ordinal, teamRow, type SchedGame, type Sports } from '../data/sports'
import { thump } from '../lib/haptics'
import { countdown, gameDay, gameTime } from '../lib/time'
import { useApp } from '../state'
import { Crowd } from '../components/Crowd'
import { Block, Cols } from '../components/Cols'

const periodLabel = (p: number) => (p <= 4 ? `Q${p}` : `OT${p - 4}`)

export function GameDay({ tabletop, setTabletop }: { tabletop: boolean; setTabletop: (v: boolean) => void }) {
  const { sports } = useApp()
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [])
  const now = currentGame(sports)
  const live = now ? sports.games[now.id] : undefined
  const next = nextGame(sports)
  const last = lastGame(sports)
  const showLive = now && live && live.state !== 'pre'
  // Under the board, everything sits in one column on the outer display and two on the inner one.
  const crowd = (
    <Block key="crowd" w={10}>
      <Crowd brand="knicks" live={false} start={last?.tipoff} words={[...new Set([next?.opp.name, last?.opp.name].filter(Boolean) as string[])]} />
    </Block>
  )
  const box = last && sports.games[last.id] && (
    <Block key="last" w={7}>
      <Section title={`Last game · ${gameDay(last.tipoff)}`}>
        <BoxScore d={sports.games[last.id]} compact />
      </Section>
    </Block>
  )
  return (
    <div className={tabletop ? 'screen gameday tabletop' : 'screen gameday'}>
      {showLive ? (
        <LiveGame g={now} d={live} tabletop={tabletop} setTabletop={setTabletop} />
      ) : next ? (
        <PreGame g={next} s={sports} crowd={crowd} box={box} />
      ) : (
        <>
          <p className="empty">No games scheduled.</p>
          <Cols min={400} max={2}>
            {crowd}
            {box}
          </Cols>
        </>
      )}
    </div>
  )
}

function PreGame({ g, s, crowd, box }: { g: SchedGame; s: Sports; crowd: ReactNode; box: ReactNode }) {
  const cd = countdown(g.tipoff)
  const us = teamRow(s, '18')
  const them = teamRow(s, g.opp.id)
  const conf = (id: string) => (s.standings.east.some((r) => r.team.id === id) ? 'East' : 'West')
  const lu = leagueTeam(s, '18')
  const lt = leagueTeam(s, g.opp.id)
  const series = s.schedule.filter((x) => x.opp.id === g.opp.id)
  const oppInj = s.injuries[g.opp.abbr] ?? []
  const ourInj = s.players.filter((p) => p.injury)
  const tape: [string, string, boolean?][] = [
    ['avgPoints', 'Points'],
    ['opp_avgPoints', 'Allowed', true],
    ['fieldGoalPct', 'FG%'],
    ['threePointPct', '3P%'],
    ['avgThreePointFieldGoalsMade', '3s made'],
    ['avgRebounds', 'Rebounds'],
    ['avgAssists', 'Assists'],
    ['avgTurnovers', 'Turnovers', true],
    ['avgSteals', 'Steals'],
    ['avgBlocks', 'Blocks'],
  ]
  const rank = (k: string, v: number, low?: boolean) => 1 + s.league.filter((t) => (low ? t.stats[k] < v : t.stats[k] > v)).length
  return (
    <>
      <div className="board pre">
        <span className="next-label">Next game · {gameDay(g.tipoff)}</span>
        <div className="board-row">
          <div className="board-team">
            <Crest abbr="NY" id="18" size="lg" />
            <span className="tname">Knicks</span>
            {us && (
              <small>
                {us.w}-{us.l} · {ordinal(us.seed)} East
              </small>
            )}
          </div>
          <div className="board-score cdwrap">
            <span className="cdn">{cd.s > 0 ? cd.label : 'Tip-off'}</span>
            <span className="board-clock">{g.home ? 'vs' : '@'}</span>
          </div>
          <div className="board-team">
            <Crest abbr={g.opp.abbr} id={g.opp.id} size="lg" />
            <span className="tname">{g.opp.short}</span>
            {them && (
              <small>
                {them.w}-{them.l} · {ordinal(them.seed)} {conf(g.opp.id)}
              </small>
            )}
          </div>
        </div>
        <p className="pre-meta">
          {gameTime(g.tipoff)} · {g.tv || 'TV TBA'} · {g.home ? 'Madison Square Garden' : `at ${g.opp.name}`}
        </p>
      </div>
      <p className="gd-note">The live scoreboard, box score and play-by-play switch on here 30 minutes before tip-off.</p>
      <div className="watch">
        <Ext className="watch-btn" href={g.link}>
          <Icon name="tv" size={18} /> Preview on ESPN
        </Ext>
      </div>

      <Cols min={400} max={2}>
      {lu && lt && (
        <Block w={9}>
        <Section title="Tale of the tape">
          <table className="tot">
            <thead>
              <tr>
                <th>NYK</th>
                <th />
                <th>{g.opp.abbr}</th>
              </tr>
            </thead>
            <tbody>
              {tape.map(([k, label, low]) => {
                const a = lu.stats[k]
                const b = lt.stats[k]
                if (a === undefined || b === undefined) return null
                const better = low ? a < b : a > b
                return (
                  <tr key={k}>
                    <td className={better ? 'edge' : ''}>
                      {f1(a)} <Rank n={rank(k, a, low)} />
                    </td>
                    <th>{label}</th>
                    <td className={!better && a !== b ? 'edge' : ''}>
                      {f1(b)} <Rank n={rank(k, b, low)} />
                    </td>
                  </tr>
                )
              })}
              {us && them && (
                <>
                  <tr>
                    <td>{us.l10}</td>
                    <th>Last 10</th>
                    <td>{them.l10}</td>
                  </tr>
                  <tr>
                    <td>{g.home ? us.home : us.away}</td>
                    <th>{g.home ? 'Home' : 'Road'} record</th>
                    <td>{g.home ? them.away : them.home}</td>
                  </tr>
                  <tr>
                    <td>{us.strk}</td>
                    <th>Streak</th>
                    <td>{them.strk}</td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </Section>
        </Block>
      )}
      {crowd}
      <Block w={3}>
      <div className="gd-grid">
        <Section title="Season series">
          <ul className="series">
            {series.map((x) => (
              <li key={x.id}>
                <span>
                  {new Date(x.tipoff).toLocaleDateString([], { month: 'short', day: 'numeric' })} {x.home ? 'vs' : '@'} {x.opp.abbr}
                </span>
                {x.state === 'post' ? (
                  <span>
                    <WL us={x.us} them={x.them} /> {x.us}-{x.them}
                  </span>
                ) : (
                  <small>{x.id === g.id ? 'Next' : gameTime(x.tipoff)}{x.tv ? ` · ${x.tv}` : ''}</small>
                )}
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Knicks leaders">
          <ul className="leaders">
            {(
              [
                ['pts', 'PTS'],
                ['reb', 'REB'],
                ['ast', 'AST'],
                ['tpm', '3PM'],
              ] as const
            ).map(([k, l]) => {
              const p = [...s.players].sort((a, b) => b[k] - a[k])[0]
              return p ? (
                <li key={k}>
                  <strong>{p.name}</strong>
                  <span>
                    {f1(p[k])} {l}
                  </span>
                </li>
              ) : null
            })}
          </ul>
        </Section>
      </div>
      </Block>
      {box}
      <Block w={3}>
      <div className="gd-grid">
        <Section title="Knicks injuries">
          <InjuryList list={ourInj.map((p) => ({ name: p.name, status: p.injury!.status, note: p.injury!.note, ret: p.injury!.ret }))} />
        </Section>
        <Section title={`${g.opp.short} injuries`}>
          <InjuryList list={oppInj} />
        </Section>
      </div>
      </Block>
      </Cols>
    </>
  )
}

function InjuryList({ list }: { list: { name: string; status: string; note: string; ret?: string }[] }) {
  if (!list.length) return <p className="intro">No one listed.</p>
  return (
    <ul className="inj">
      {list.map((p) => (
        <li key={p.name}>
          <span className={`status ${/out/i.test(p.status) ? 'out' : 'questionable'}`}>{/out/i.test(p.status) ? 'Out' : p.status.replace('Day-To-Day', 'GTD')}</span>
          <strong>{p.name}</strong>
          <span>
            {p.note}
            {p.ret ? ` · ${p.ret}` : ''}
          </span>
        </li>
      ))}
    </ul>
  )
}

function LiveGame({ g, d, tabletop, setTabletop }: { g: SchedGame; d: GameDetail; tabletop: boolean; setTabletop: (v: boolean) => void }) {
  const app = useApp()
  const final = d.state === 'post'
  const candidates = [...d.box.us].filter((p) => !p.dnp).sort((a, b) => +b.pts - +a.pts).slice(0, 5)
  const vote = app.potg?.startsWith(g.id + ':') ? app.potg.split(':')[1] : null
  return (
    <>
      <div className="gd-top">
        <div className="board">
          <div className="board-row">
            <div className="board-team">
              <Crest abbr="NY" id="18" size="lg" />
              <span className="tname">Knicks</span>
              <small>{d.us.record}</small>
            </div>
            <div className="board-score">
              <span className={d.us.score >= d.them.score ? 'lead' : ''}>{d.us.score}</span>
              <span className="board-clock">{final ? <strong>{d.detail || 'Final'}</strong> : d.period ? <>{periodLabel(d.period)} <strong>{d.clock}</strong></> : d.detail}</span>
              <span className={d.them.score > d.us.score ? 'lead' : ''}>{d.them.score}</span>
            </div>
            <div className="board-team">
              <Crest abbr={d.them.abbr} id={g.opp.id} size="lg" />
              <span className="tname">{d.them.name}</span>
              <small>{d.them.record}</small>
            </div>
          </div>
          {d.winProb !== undefined && !final && (
            <div className="wp" aria-label={`Knicks win probability ${d.winProb} percent`}>
              <div className="wp-bar" style={{ width: `${d.winProb}%` }} />
              <span>Knicks win probability {d.winProb}%</span>
            </div>
          )}
          {!final && <span className="live-dot">Live · updates every 20 seconds</span>}
        </div>
        <div className="watch">
          {g.tv && (
            <span className="watch-btn">
              <Icon name="tv" size={18} /> {g.tv}
            </span>
          )}
          <Ext className="watch-btn" href={d.link}>
            <Icon name="game" size={18} /> Gamecast
          </Ext>
          <button className="watch-btn ghost" onClick={() => setTabletop(!tabletop)} aria-pressed={tabletop}>
            <Icon name="fold" size={18} /> {tabletop ? 'Exit tabletop' : 'Tabletop view'}
          </button>
        </div>
      </div>

      <div className="gd-bottom">
      <Cols min={400} max={2}>
        <Block w={8}>
          <Crowd brand="knicks" live={!final} start={g.tipoff} words={[d.them.name]} />
        </Block>
        <Block w={7}>
          <BoxScore d={d} />
        </Block>
        {d.plays.length > 0 && (
          <Block w={8}>
          <Section title="Play by play">
            <ul className="plays">
              {d.plays.map((p, i) => (
                <li key={i + p.t + p.text} className={(p.us ? 'us' : 'them') + (p.scoring ? ' sc' : '')}>
                  <span className="t">{p.t}</span>
                  <span>{p.text}</span>
                  <b>{p.score}</b>
                </li>
              ))}
            </ul>
          </Section>
          </Block>
        )}
        {candidates.length > 0 && (
          <Block w={2}>
          <Section title="Player of the game">
            <div className="vote">
              {candidates.map((p) => (
                <button
                  key={p.name}
                  className={vote === p.name ? 'vote-btn on' : 'vote-btn'}
                  aria-pressed={vote === p.name}
                  onClick={() => {
                    app.setPotg(`${g.id}:${p.name}`)
                    thump()
                  }}
                >
                  <span className="num">{p.pts}</span>
                  {p.short}
                </button>
              ))}
            </div>
          </Section>
          </Block>
        )}
      </Cols>
      </div>
    </>
  )
}

const BOX_COLS: [keyof BoxPlayer, string][] = [
  ['min', 'MIN'],
  ['pts', 'PTS'],
  ['reb', 'REB'],
  ['ast', 'AST'],
  ['fg', 'FG'],
  ['tp', '3PT'],
  ['ft', 'FT'],
  ['stl', 'STL'],
  ['blk', 'BLK'],
  ['to', 'TO'],
  ['pf', 'PF'],
  ['pm', '+/-'],
]

function BoxScore({ d, compact }: { d: GameDetail; compact?: boolean }) {
  const [side, setSide] = useState<'us' | 'them'>('us')
  const periods = Math.max(4, d.us.lines.length, d.them.lines.length)
  const rows = d.box[side]
  return (
    <div className="boxscore">
      <div className="scroll">
        <table className="lines">
          <thead>
            <tr>
              <th />
              {Array.from({ length: periods }, (_, i) => (
                <th key={i}>{periodLabel(i + 1)}</th>
              ))}
              <th>T</th>
            </tr>
          </thead>
          <tbody>
            {(['us', 'them'] as const).map((k) => (
              <tr key={k}>
                <th>{k === 'us' ? 'NYK' : d.them.abbr}</th>
                {Array.from({ length: periods }, (_, i) => (
                  <td key={i}>{d[k].lines[i] ?? '–'}</td>
                ))}
                <td className="tot">{d[k].score}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {compact && <p className="gd-sum">{d.venue && `${d.venue}${d.attendance ? ` · ${d.attendance.toLocaleString()} fans` : ''}`}</p>}
      {rows.length > 0 && (
        <>
          <Chips
            value={side}
            options={[
              { id: 'us', label: 'Knicks box' },
              { id: 'them', label: `${d.them.name} box` },
            ]}
            onChange={setSide}
          />
          <div className="scroll">
            <table className="ptab box">
              <thead>
                <tr>
                  <th className="tl sticky">Player</th>
                  {BOX_COLS.map(([, l]) => (
                    <th key={l}>{l}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((p, i) => (
                  <tr key={p.name} className={i === 4 && p.starter ? 'cut' : ''}>
                    <td className="tl sticky">
                      <b>{p.short}</b> <small>{p.pos}</small>
                    </td>
                    {p.dnp ? (
                      <td colSpan={BOX_COLS.length} className="dnp">
                        {p.dnp}
                      </td>
                    ) : (
                      BOX_COLS.map(([k]) => (
                        <td key={k} className={k === 'pts' ? 'srt' : ''}>
                          {p[k] as string}
                        </td>
                      ))
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <Ext className="more-link" href={d.link}>
        Full game on ESPN →
      </Ext>
    </div>
  )
}
