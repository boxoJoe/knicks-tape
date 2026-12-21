// Royal Blue Game Day. Before kickoff: countdown, line, matchup predictor, both
// matchups (Giants offense vs their defense and the other way), injury reports,
// the NFC East race. During the game: score, down and distance, the field, last
// play, current drive, win probability, scoring, team stats and box score,
// refreshed every 15 seconds. After: the final with every drive.
import { useEffect, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Ext } from '../../components/sport'
import { Chips, Section } from '../../components/ui'
import { currentGame, divisionTable, lastGame, myStanding, NYG, nextGame, recordText, type GameDetail, type Giants, type NflGame } from '../../data/nfl'
import { countdown, gameDay, gameTime } from '../../lib/time'
import { Block, Cols } from '../../components/Cols'
import { useApp } from '../../state'
import { Field, InjuryList, isNyg, NflBox, NflCrest, quarter, ScoringSummary, Tape, TeamStats, WatchLinks, WinChart } from './parts'
import { Crowd } from '../../components/Crowd'

export function GiantsGameDay({ tabletop, setTabletop }: { tabletop: boolean; setTabletop: (v: boolean) => void }) {
  const { giants } = useApp()
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [])
  if (!giants.schedule.length) return <p className="empty">Loading the Giants schedule…</p>
  const now = currentGame(giants)
  const live = now ? giants.games[now.id] : undefined
  const next = nextGame(giants)
  const last = lastGame(giants)
  const showLive = now && live && live.state !== 'pre'
  // Under the board, everything sits in one column on the outer display and two on the inner one.
  const crowd = (
    <Block key="crowd" w={9}>
      <Crowd brand="giants" live={false} start={last?.date} />
    </Block>
  )
  const final = last && giants.games[last.id] && (
    <Block key="last" w={8}>
      <Final g={last} d={giants.games[last.id]} />
    </Block>
  )
  return (
    <div className={tabletop ? 'screen gameday nyg-gd tabletop' : 'screen gameday nyg-gd'}>
      {showLive ? (
        <LiveGame g={now} d={live} tabletop={tabletop} setTabletop={setTabletop} />
      ) : next ? (
        <PreGame g={next} s={giants} crowd={crowd} last={final} />
      ) : (
        <p className="empty">The season is over. See you in September.</p>
      )}
      {showLive && <Crowd brand="giants" live={live.state === 'in'} start={now.date} />}
      {!showLive && !next && (
        <Cols min={400} max={2}>
          {crowd}
          {final}
        </Cols>
      )}
    </div>
  )
}

function Board({ d, g, children }: { d: GameDetail; g: NflGame; children?: React.ReactNode }) {
  const final = d.state === 'post'
  const sit = d.situation
  const side = (t: GameDetail['home'], home: boolean) => (
    <div className="board-team">
      <NflCrest abbr={t.abbr} id={t.id} size="lg" />
      <span className="tname">
        {t.short || t.abbr}
        {!final && sit?.possession === t.id && <span className="poss" aria-label="has the ball" />}
      </span>
      <small>
        {t.record}
        {!final && sit && (
          <span className="tos" aria-label="timeouts left">
            {Array.from({ length: 3 }, (_, i) => (
              <i key={i} className={i < ((home ? sit.homeTimeouts : sit.awayTimeouts) ?? 0) ? 'on' : ''} />
            ))}
          </span>
        )}
      </small>
    </div>
  )
  return (
    <div className="board">
      <span className="next-label">
        {g.weekText} · {g.home ? 'MetLife Stadium' : d.venue?.split(',')[0] ?? `at ${g.opp.short}`}
      </span>
      <div className="board-row">
        {side(d.away, false)}
        <div className="board-score">
          <span className={(d.away.score ?? 0) > (d.home.score ?? 0) ? 'lead' : ''}>{d.away.score ?? 0}</span>
          <span className="board-clock">{final ? <strong>{d.detail || 'Final'}</strong> : d.period ? <>{quarter(d.period)} <strong>{d.clock}</strong></> : d.detail}</span>
          <span className={(d.home.score ?? 0) > (d.away.score ?? 0) ? 'lead' : ''}>{d.home.score ?? 0}</span>
        </div>
        {side(d.home, true)}
      </div>
      {children}
    </div>
  )
}

function LiveGame({ g, d, tabletop, setTabletop }: { g: NflGame; d: GameDetail; tabletop: boolean; setTabletop: (v: boolean) => void }) {
  const final = d.state === 'post'
  const sit = d.situation
  const [tab, setTab] = useState<'drive' | 'scoring' | 'stats' | 'box' | 'drives'>('drive')
  return (
    <>
      <div className="gd-top">
        <Board d={d} g={g}>
          {!final && sit?.downDistance && <p className={sit.redZone ? 'dd rz' : 'dd'}>{sit.downDistance}{sit.redZone ? ' · Red zone' : ''}</p>}
          {!final && sit && <Field d={d} sit={sit} />}
          {!final && sit?.lastPlay && <p className="lastplay">{sit.lastPlay}</p>}
          {!final && <span className="live-dot">Live · updates every 15 seconds</span>}
        </Board>
        <div className="watch">
          <WatchLinks tv={g.tv || d.tv} />
          <Ext className="watch-btn" href={d.link}>
            <Icon name="game" size={18} /> Gamecast
          </Ext>
          <button className="watch-btn ghost" onClick={() => setTabletop(!tabletop)} aria-pressed={tabletop}>
            <Icon name="fold" size={18} /> {tabletop ? 'Exit tabletop' : 'Tabletop view'}
          </button>
        </div>
      </div>
      <div className="gd-bottom">
        <WinChart d={d} />
        <Chips
          value={tab}
          options={[
            { id: 'drive', label: 'This drive' },
            { id: 'scoring', label: 'Scoring' },
            { id: 'stats', label: 'Team stats' },
            { id: 'box', label: 'Box score' },
            { id: 'drives', label: 'All drives' },
          ]}
          onChange={setTab}
        />
        {tab === 'drive' && (d.current ? <DriveCard drive={d.current} open /> : d.drives.at(-1) ? <DriveCard drive={d.drives.at(-1)!} open /> : <p className="empty sm">Kickoff coming up.</p>)}
        {tab === 'scoring' && <ScoringSummary d={d} />}
        {tab === 'stats' && <TeamStats d={d} />}
        {tab === 'box' && <NflBox d={d} />}
        {tab === 'drives' && <DriveList d={d} />}
      </div>
    </>
  )
}

function DriveCard({ drive, open }: { drive: GameDetail['drives'][number]; open?: boolean }) {
  const [show, setShow] = useState(!!open)
  return (
    <div className={`drive${drive.score ? ' sc' : ''}${isNyg(undefined, drive.team) ? ' us' : ''}`}>
      <button className="drive-head" onClick={() => setShow(!show)} aria-expanded={show}>
        <NflCrest abbr={drive.team} size="xs" />
        <span>
          <b>{drive.result || 'In progress'}</b>
          <small>
            {drive.desc}
            {drive.start && ` · from ${drive.start}`}
          </small>
        </span>
        <Icon name={show ? 'close' : 'more'} size={16} />
      </button>
      {show && (
        <ol className="drive-plays">
          {[...drive.plays].reverse().map((p, i) => (
            <li key={i} className={p.scoring ? 'sc' : ''}>
              <span className="t">
                {p.dd ?? ''}
                <small>
                  {quarter(p.period)} {p.clock}
                </small>
              </span>
              <span>{p.text}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function DriveList({ d }: { d: GameDetail }) {
  if (!d.drives.length) return <p className="empty sm">No drives yet.</p>
  return (
    <div className="drives">
      {[...d.drives].reverse().map((dr) => (
        <DriveCard key={dr.id} drive={dr} />
      ))}
    </div>
  )
}

function PreGame({ g, s, crowd, last }: { g: NflGame; s: Giants; crowd: React.ReactNode; last: React.ReactNode }) {
  const cd = countdown(g.date)
  const d = s.games[g.id]
  const me = myStanding(s)
  const them = s.standings.find((r) => r.team.id === g.opp.id)
  const us = { abbr: NYG.abbr, id: NYG.id, short: 'Giants' }
  const away = g.home ? { ...g.opp } : us
  const home = g.home ? us : { ...g.opp }
  const nygPct = d?.predictor ? (g.home ? d.predictor.home : d.predictor.away) : undefined
  const div = me ? divisionTable(s.standings, me.div) : []
  const matchup = (k1: string, k2: string) => [
    { label: 'Points', ka: k1 === 'off' ? 'scoring.totalPointsPerGame' : 'opp.scoring.totalPointsPerGame', kb: k2 === 'off' ? 'scoring.totalPointsPerGame' : 'opp.scoring.totalPointsPerGame', lowA: k1 === 'def', lowB: k2 === 'def' },
    { label: 'Total yards', ka: k1 === 'off' ? 'passing.yardsPerGame' : 'opp.passing.yardsPerGame', kb: k2 === 'off' ? 'passing.yardsPerGame' : 'opp.passing.yardsPerGame', lowA: k1 === 'def', lowB: k2 === 'def' },
    { label: 'Passing yards', ka: k1 === 'off' ? 'passing.netPassingYardsPerGame' : 'opp.passing.netPassingYardsPerGame', kb: k2 === 'off' ? 'passing.netPassingYardsPerGame' : 'opp.passing.netPassingYardsPerGame', lowA: k1 === 'def', lowB: k2 === 'def' },
    { label: 'Rushing yards', ka: k1 === 'off' ? 'rushing.rushingYardsPerGame' : 'opp.rushing.rushingYardsPerGame', kb: k2 === 'off' ? 'rushing.rushingYardsPerGame' : 'opp.rushing.rushingYardsPerGame', lowA: k1 === 'def', lowB: k2 === 'def' },
    { label: '3rd down %', ka: k1 === 'off' ? 'miscellaneous.thirdDownConvPct' : 'opp.miscellaneous.thirdDownConvPct', kb: k2 === 'off' ? 'miscellaneous.thirdDownConvPct' : 'opp.miscellaneous.thirdDownConvPct', lowA: k1 === 'def', lowB: k2 === 'def' },
    { label: k1 === 'off' ? 'Sacks allowed / sacks' : 'Sacks / sacks allowed', ka: k1 === 'off' ? 'passing.sacks' : 'defensive.sacks', kb: k2 === 'off' ? 'passing.sacks' : 'defensive.sacks', lowA: k1 === 'off', lowB: k2 === 'off' },
  ]
  return (
    <>
      <div className="board pre">
        <span className="next-label">
          {g.weekText} · {gameDay(g.date)}
        </span>
        <div className="board-row">
          {[away, home].map((t, i) => (
            <div key={t.abbr} className="board-team" style={{ order: i === 0 ? 0 : 2 }}>
              <NflCrest abbr={t.abbr} id={t.id} size="lg" />
              <span className="tname">{t.short}</span>
              <small>{t.id === NYG.id ? me && recordText(me) : them && recordText(them)}</small>
            </div>
          ))}
          <div className="board-score cdwrap" style={{ order: 1 }}>
            <span className="cdn">{cd.s > 0 ? cd.label : 'Kickoff'}</span>
            <span className="board-clock">{g.home ? 'at MetLife' : '@'}</span>
          </div>
        </div>
        <p className="pre-meta">
          {gameTime(g.date)} · {g.tv || 'TV TBA'}
          {d?.venue && ` · ${d.venue}`}
          {d?.weather && ` · ${d.weather}`}
        </p>
        {(d?.odds || nygPct !== undefined) && (
          <p className="pre-meta odds">
            {d?.odds && (
              <>
                Line <b>{d.odds.line}</b>
                {d.odds.ou ? ` · O/U ${d.odds.ou}` : ''}
              </>
            )}
            {nygPct !== undefined && (
              <>
                {d?.odds ? ' · ' : ''}ESPN predictor: Giants <b>{nygPct.toFixed(0)}%</b>
              </>
            )}
          </p>
        )}
      </div>
      <p className="gd-note">The live scoreboard, field and drive tracker switch on here 45 minutes before kickoff.</p>
      <WatchLinks tv={g.tv} />

      <div className="gd-grid">
        <Section title="When the Giants have the ball">
          <Tape league={s.league} a={NYG.id} b={g.opp.id} aLabel="NYG off." bLabel={`${g.opp.abbr} def.`} rows={matchup('off', 'def')} />
        </Section>
        <Section title={`When the ${g.opp.short} have the ball`}>
          <Tape league={s.league} a={NYG.id} b={g.opp.id} aLabel="NYG def." bLabel={`${g.opp.abbr} off.`} rows={matchup('def', 'off')} />
        </Section>
      </div>
      <p className="legend-note">Per game, with the NFL rank in each column. Green is top 8, red bottom 8.</p>

      <Cols min={400} max={2}>
      {crowd}
      {last}
      <Block w={5}>
      <div className="gd-grid">
        <Section title="Giants injury report">
          <InjuryList list={s.injuries.filter((i) => i.status !== 'Injured Reserve')} />
        </Section>
        <Section title={`${g.opp.short} injury report`}>
          <InjuryList list={(s.report?.[g.opp.abbr] ?? d?.injuries?.[g.opp.abbr] ?? []).filter((i) => i.status !== 'Injured Reserve')} />
        </Section>
      </div>
      </Block>

      <Block w={4}>
      <div className="gd-grid">
        <Section title="Giants leaders">
          <ul className="leaders">
            {s.leaders
              .filter((c) => ['passing', 'rushing', 'receiving', 'defensive'].includes(c.key))
              .map((c) =>
                c.players[0] ? (
                  <li key={c.key}>
                    <strong>{c.players[0].name}</strong>
                    <span>{c.players[0].line}</span>
                  </li>
                ) : null,
              )}
          </ul>
        </Section>
        {div.length > 0 && (
          <Section title={me?.div ?? 'Division'}>
            <table className="stand mini">
              <tbody>
                {div.map((r) => (
                  <tr key={r.team.id} className={isNyg(r.team.id) ? 'me' : ''}>
                    <td className="tl team-c">
                      <NflCrest abbr={r.team.abbr} id={r.team.id} size="xs" />
                      <span>{r.team.short}</span>
                    </td>
                    <td>{recordText(r)}</td>
                    <td>{r.divRec}</td>
                    <td className={r.strk.startsWith('W') ? 'pos' : 'neg'}>{r.strk}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        )}
      </div>
      </Block>
      </Cols>
      <div className="watch">
        <Ext className="watch-btn" href={g.link}>
          <Icon name="tv" size={18} /> Preview on ESPN
        </Ext>
      </div>
    </>
  )
}

function Final({ g, d }: { g: NflGame; d: GameDetail }) {
  const [tab, setTab] = useState<'scoring' | 'stats' | 'box' | 'drives'>('scoring')
  return (
    <Section title={`Last game · ${g.weekText}`}>
      <Board d={d} g={g} />
      <WinChart d={d} />
      <Chips
        value={tab}
        options={[
          { id: 'scoring', label: 'Scoring' },
          { id: 'stats', label: 'Team stats' },
          { id: 'box', label: 'Box score' },
          { id: 'drives', label: 'Drives' },
        ]}
        onChange={setTab}
      />
      {tab === 'scoring' && <ScoringSummary d={d} />}
      {tab === 'stats' && <TeamStats d={d} />}
      {tab === 'box' && <NflBox d={d} />}
      {tab === 'drives' && <DriveList d={d} />}
    </Section>
  )
}
