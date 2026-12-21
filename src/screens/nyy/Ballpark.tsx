// Game Day for The Pinstripe. Live: score, inning, count, outs, runners,
// pitcher vs. batter, the current at-bat pitch by pitch, line score, win
// probability, play-by-play and box score (refreshed every 10 seconds).
// Before first pitch: countdown, probable starters, TV, tale of the tape.
// Offseason: the countdown to the next game, key dates and last game's box.
import { useEffect, useState, type ReactNode } from 'react'
import { Block, Cols } from '../../components/Cols'
import { Icon } from '../../components/Icon'
import { Chips, Section } from '../../components/ui'
import { currentGame, isUs, lastGame, nextGame, ordinal, teamRowOf, type GameDetail, type MGame, type Yanks } from '../../data/nyy'
import { thump } from '../../lib/haptics'
import { countdown, gameDay, gameTime } from '../../lib/time'
import { useApp } from '../../state'
import { AtBatView, BoxScore, Count, Diamond, LineScore, PlayByPlay, Tm, WinTrend, ordinalInning } from './parts'
import { Crowd } from '../../components/Crowd'

export function Ballpark({ tabletop, setTabletop }: { tabletop: boolean; setTabletop: (v: boolean) => void }) {
  const { nyy, nyyDetails, wantGame, gameFocus, setGameFocus } = useApp()
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [])
  const focused = gameFocus ? nyy.games.find((g) => g.id === gameFocus) : undefined
  const cur = currentGame(nyy)
  const next = nextGame(nyy)
  const last = lastGame(nyy)
  const g = focused ?? cur ?? next
  const soon = g && g.state === 'pre' && new Date(g.date).getTime() - Date.now() < 7 * 864e5
  useEffect(() => {
    if (g && (g.state !== 'pre' || soon)) wantGame(g.id)
    if (last) wantGame(last.id)
  }, [g?.id, g?.state, soon, last?.id, wantGame]) // eslint-disable-line react-hooks/exhaustive-deps
  const d = g ? nyyDetails[g.id] : undefined
  const lastD = last ? nyyDetails[last.id] ?? (nyy.last?.id === last.id ? nyy.last : undefined) : undefined

  const crowd = (start?: string) => <Crowd brand="nyy" live={false} start={start} />
  return (
    <div className={tabletop ? 'screen gameday nyy-gd tabletop' : 'screen gameday nyy-gd'}>
      {focused && (
        <button className="back-link" onClick={() => setGameFocus(null)}>
          <Icon name="back" size={16} /> Back to today's game
        </button>
      )}
      {g && d && d.state === 'in' ? (
        <Live d={d} start={g.date} tabletop={tabletop} setTabletop={setTabletop} />
      ) : g && g.state === 'post' && (d || (nyy.last?.id === g.id && nyy.last)) ? (
        <Final g={g} d={(d ?? nyy.last)!} crowd={crowd(g.date)} />
      ) : g ? (
        <Pre g={g} d={d} y={nyy}>
          {!focused && g.state === 'pre' && nyy.keyDates.length > 0 && (
            <Block key="dates" w={4}>
              <Section title="On the calendar">
                <ul className="keydates">
                  {nyy.keyDates.map((k) => (
                    <li key={k.label}>
                      <b>{new Date(k.date).toLocaleDateString([], { month: 'short', day: 'numeric' })}</b>
                      <span>{k.label}</span>
                      <small>{Math.max(0, Math.ceil((new Date(k.date).getTime() - Date.now()) / 864e5))} days</small>
                    </li>
                  ))}
                </ul>
              </Section>
            </Block>
          )}
          <Block key="crowd" w={6}>
            {crowd(last?.date)}
          </Block>
          {!focused && g.state === 'pre' && last && lastD && (
            <Block key="last" w={6}>
              <Section title={`Last game · ${last.note ?? gameDay(last.date)}`}>
                <LineScore d={lastD} />
                <Decisions d={lastD} />
                <h3 className="h3">Scoring plays</h3>
                <PlayByPlay d={lastD} onlyScoring />
              </Section>
            </Block>
          )}
          {!focused && g.state === 'pre' && last && lastD && (
            <Block key="box" w={8}>
              <Section title="Last game box score">
                <BoxScore d={lastD} />
              </Section>
            </Block>
          )}
        </Pre>
      ) : (
        <p className="empty">No games on the calendar yet.</p>
      )}
    </div>
  )
}

function Decisions({ d }: { d: GameDetail }) {
  const parts = [d.wp && `W: ${d.wp}`, d.lp && `L: ${d.lp}`, d.sv && `S: ${d.sv}`].filter(Boolean)
  return parts.length ? <p className="gd-sum">{parts.join(' · ')}</p> : null
}

function Watch({ tv, href }: { tv: string[]; href: string }) {
  return (
    <div className="watch">
      {tv.length > 0 && (
        <span className="watch-btn ghost">
          <Icon name="tv" size={18} /> {tv.slice(0, 3).join(' · ')}
        </span>
      )}
      <a className="watch-btn" href="https://www.audacy.com/wfan" target="_blank" rel="noreferrer">
        <Icon name="radio" size={18} /> WFAN radio
      </a>
      <a className="watch-btn" href={href} target="_blank" rel="noreferrer">
        <Icon name="out" size={16} /> Gamecast
      </a>
    </div>
  )
}
const gamecast = (id: string) => `https://www.espn.com/mlb/game/_/gameId/${id}`

function Live({ d, start, tabletop, setTabletop }: { d: GameDetail; start: string; tabletop: boolean; setTabletop: (v: boolean) => void }) {
  const [tab, setTab] = useState<'plays' | 'box' | 'scoring'>('plays')
  const s = d.sit
  const cur = d.atBats[d.atBats.length - 1]
  const showAb = cur && !cur.result && cur.pitches.length > 0 ? cur : d.atBats.filter((a) => a.pitches.length).at(-1)
  const between = /mid|end/i.test(d.half ?? '')
  const usHome = isUs(d.home.id)
  return (
    <>
      <div className="gd-top">
        <div className="board nyy-board">
          <div className="board-row">
            <div className="board-team">
              <Tm abbr={d.away.abbr} id={d.away.id} size="lg" />
              <small>{d.away.record}</small>
            </div>
            <div className="board-score">
              <span className={(d.away.runs ?? 0) >= (d.home.runs ?? 0) ? 'lead' : ''}>{d.away.runs ?? 0}</span>
              <span className="board-clock">
                <strong>
                  {between ? (d.half ?? '') : d.half === 'Top' ? '▲' : '▼'} {ordinalInning(d.inning ?? 1)}
                </strong>
                {s && !between && <Diamond on={s.on} outs={s.outs} size={58} />}
              </span>
              <span className={(d.home.runs ?? 0) >= (d.away.runs ?? 0) ? 'lead' : ''}>{d.home.runs ?? 0}</span>
            </div>
            <div className="board-team">
              <Tm abbr={d.home.abbr} id={d.home.id} size="lg" />
              <small>{d.home.record}</small>
            </div>
          </div>
          {s && !between && (
            <div className="matchup">
              <span>
                <small>Pitching</small>
                <b>{s.pitcher ?? '–'}</b>
                <em>{[s.pitcherLine, s.pitchCount !== undefined && `${s.pitchCount} P this AB`].filter(Boolean).join(' · ')}</em>
              </span>
              <Count b={s.balls} s={s.strikes} o={s.outs} />
              <span>
                <small>At bat</small>
                <b>{s.batter ?? '–'}</b>
                <em>{s.batterLine ? `${s.batterLine} today` : ''}</em>
              </span>
            </div>
          )}
        </div>
        <div className="watch">
          <button className="watch-btn ghost" aria-pressed={tabletop} onClick={() => (thump(), setTabletop(!tabletop))}>
            <Icon name="fold" size={18} /> Tabletop
          </button>
          <a className="watch-btn" href={gamecast(d.id)} target="_blank" rel="noreferrer">
            <Icon name="out" size={16} /> Gamecast
          </a>
          {d.tv.length > 0 && (
            <span className="watch-btn ghost">
              <Icon name="tv" size={18} /> {d.tv.slice(0, 2).join(' · ')}
            </span>
          )}
        </div>
      </div>
      <div className="gd-bottom">
        <Crowd brand="nyy" live start={start} />
        {showAb && (
          <Section title={showAb === cur ? `${showAb.batter} vs ${showAb.pitcher}` : `Last at-bat: ${showAb.batter}`}>
            <AtBatView ab={showAb} />
            {showAb.result && <p className="gd-sum">{showAb.result}</p>}
          </Section>
        )}
        <LineScore d={d} />
        <WinTrend d={d} />
        {d.homeWin !== undefined && !d.winTrend && <p className="gd-sum">Yankees win probability {Math.round((usHome ? d.homeWin : 1 - d.homeWin) * 100)}%</p>}
        <Chips
          value={tab}
          options={[
            { id: 'plays', label: 'Play-by-play' },
            { id: 'scoring', label: 'Scoring' },
            { id: 'box', label: 'Box score' },
          ]}
          onChange={setTab}
        />
        {tab === 'box' ? <BoxScore d={d} /> : <PlayByPlay d={d} onlyScoring={tab === 'scoring'} />}
      </div>
    </>
  )
}

function Final({ g, d, crowd }: { g: MGame; d: GameDetail; crowd: ReactNode }) {
  const [tab, setTab] = useState<'box' | 'plays' | 'scoring'>('box')
  const won = (g.us ?? 0) > (g.them ?? 0)
  return (
    <>
      <div className="board nyy-board final">
        <span className="next-label">
          {g.note ?? (g.kind === 'spring' ? 'Spring Training' : 'Final')} · {new Date(g.date).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
        </span>
        <div className="board-row">
          <div className="board-team">
            <Tm abbr={d.away.abbr} id={d.away.id} size="lg" />
            <small>{d.away.record}</small>
          </div>
          <div className="board-score">
            <span className={(d.away.runs ?? 0) > (d.home.runs ?? 0) ? 'lead' : ''}>{d.away.runs}</span>
            <span className="board-clock">
              <strong>{d.detail || 'Final'}</strong>
              <span className={won ? 'wl w' : 'wl l'}>{won ? 'W' : 'L'}</span>
            </span>
            <span className={(d.home.runs ?? 0) > (d.away.runs ?? 0) ? 'lead' : ''}>{d.home.runs}</span>
          </div>
          <div className="board-team">
            <Tm abbr={d.home.abbr} id={d.home.id} size="lg" />
            <small>{d.home.record}</small>
          </div>
        </div>
        <p className="pre-meta">{[d.venue, d.attendance ? `${d.attendance.toLocaleString()} fans` : '', d.series].filter(Boolean).join(' · ')}</p>
      </div>
      <Cols min={330} max={2} className="gap">
        <Block w={5}>
          <div className="gd-stack">
      <LineScore d={d} />
      <Decisions d={d} />
      <WinTrend d={d} />
          </div>
        </Block>
        <Block w={10}>
          <div className="gd-stack">
      <Chips
        value={tab}
        options={[
          { id: 'box', label: 'Box score' },
          { id: 'scoring', label: 'Scoring' },
          { id: 'plays', label: 'Play-by-play' },
        ]}
        onChange={setTab}
      />
      {tab === 'box' ? <BoxScore d={d} /> : <PlayByPlay d={d} onlyScoring={tab === 'scoring'} />}
          </div>
        </Block>
        <Block w={6}>{crowd}</Block>
      </Cols>
      <Watch tv={[]} href={gamecast(d.id)} />
    </>
  )
}

function Pre({ g, d, y, children }: { g: MGame; d?: GameDetail; y: Yanks; children: ReactNode }) {
  const cd = countdown(g.date)
  const days = Math.ceil(cd.s / 86400)
  const us = teamRowOf(y, '10')
  const them = teamRowOf(y, g.opp.id)
  const usSide = d ? (g.home ? d.home : d.away) : undefined
  const themSide = d ? (g.home ? d.away : d.home) : undefined
  const meeting = y.games.filter((x) => x.opp.id === g.opp.id && x.state === 'post' && x.kind === 'reg' && !x.postponed)
  const mw = meeting.filter((x) => (x.us ?? 0) > (x.them ?? 0)).length
  const rows: [string, string | number | undefined, string | number | undefined][] = us && them
    ? [
        ['Record', `${us.w}-${us.l}`, `${them.w}-${them.l}`],
        ['Run diff', fmtDiff(us.diff), fmtDiff(them.diff)],
        ['Runs / game', (us.rs / Math.max(1, us.w + us.l)).toFixed(2), (them.rs / Math.max(1, them.w + them.l)).toFixed(2)],
        ['Allowed / game', (us.ra / Math.max(1, us.w + us.l)).toFixed(2), (them.ra / Math.max(1, them.w + them.l)).toFixed(2)],
        ['Last 10', us.l10, them.l10],
        [g.home ? 'Home / road' : 'Road / home', g.home ? us.home : us.away, g.home ? them.away : them.home],
        ['Streak', us.strk, them.strk],
      ]
    : []
  return (
    <>
      <div className="board nyy-board pre">
        <span className="next-label">
          {g.note ?? (g.kind === 'spring' ? 'Spring Training' : g.kind === 'reg' && y.keyDates.some((k) => k.date === g.date && /opening/i.test(k.label)) ? 'Opening Day' : 'Next game')} · {gameDay(g.date)}
        </span>
        <div className="board-row">
          <div className="board-team">
            <Tm abbr="NYY" id="10" size="lg" />
            <span className="tname">Yankees</span>
            {us && <small>{y.statsSeason}: {us.w}-{us.l}</small>}
          </div>
          <div className="board-score cdwrap">
            <span className="cdn">{cd.s > 0 ? (days >= 2 ? `${days} days` : cd.label) : 'First pitch'}</span>
            <span className="board-clock">{g.home ? 'vs' : '@'}</span>
          </div>
          <div className="board-team">
            <Tm abbr={g.opp.abbr} id={g.opp.id} size="lg" />
            <span className="tname">{g.opp.short}</span>
            {them && (
              <small>
                {y.statsSeason}: {them.w}-{them.l}
              </small>
            )}
          </div>
        </div>
        <p className="pre-meta">
          {g.timeTbd ? 'Time TBA' : gameTime(g.date)} · {g.tv.length ? g.tv.join(', ') : 'TV TBA'} · {g.venue ?? (g.home ? 'Yankee Stadium' : '')}
        </p>
        {(usSide?.probable || themSide?.probable) && (
          <div className="probables">
            <span>
              <small>Yankees starter</small>
              <b>{usSide?.probable?.name ?? 'TBA'}</b>
              {usSide?.probable?.line && <em>{usSide.probable.line}</em>}
            </span>
            <span>
              <small>{g.opp.abbr} starter</small>
              <b>{themSide?.probable?.name ?? 'TBA'}</b>
              {themSide?.probable?.line && <em>{themSide.probable.line}</em>}
            </span>
          </div>
        )}
      </div>
      <p className="gd-note">The live board, count, pitches, box score and play-by-play switch on here 30 minutes before first pitch.</p>
      <Watch tv={g.tv} href={gamecast(g.id)} />
      <Cols min={330} max={2} className="gap">
      {rows.length > 0 && g.kind !== 'spring' && (
        <Block w={6}>
        <Section title={`Tale of the tape · ${y.statsSeason}`}>
          <table className="tot">
            <thead>
              <tr>
                <th>NYY</th>
                <th />
                <th>{g.opp.abbr}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, a, b]) => (
                <tr key={label}>
                  <td>{a}</td>
                  <th>{label}</th>
                  <td>{b}</td>
                </tr>
              ))}
              {meeting.length > 0 && (
                <tr>
                  <td>{mw}</td>
                  <th>Head to head {y.statsSeason}</th>
                  <td>{meeting.length - mw}</td>
                </tr>
              )}
            </tbody>
          </table>
          {us && them && (
            <p className="gd-sum">
              {ordinal(1 + y.standings.flatMap((x) => x.rows).filter((r) => r.diff > us.diff).length)} in MLB by run differential; {g.opp.short} {ordinal(1 + y.standings.flatMap((x) => x.rows).filter((r) => r.diff > them.diff).length)}.
            </p>
          )}
        </Section>
        </Block>
      )}
      {children}
      </Cols>
    </>
  )
}
const fmtDiff = (n: number) => (n > 0 ? `+${n}` : String(n))
