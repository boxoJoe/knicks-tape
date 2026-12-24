// The Snap's gamecast, for any NFL game. A strip of this week's games along the
// top (your teams first) switches between them. Before kickoff: countdown, line,
// ESPN's predictor, both matchups with league ranks, both injury reports and
// the fan chatter. During the game: score, down and distance, the field, last
// play, this drive, win probability, scoring, team stats, box score and every
// drive, refreshed every 15 seconds, with both teams' fans reacting live
// alongside. After: the final with all of it.
import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Ext } from '../../components/sport'
import { Chips, Section } from '../../components/ui'
import { Crowd } from '../../components/Crowd'
import { nflCrowd } from '../../data/crowd'
import { useGamecast } from '../../data/snap-state'
import { recOf, isLiveish } from '../../data/snap'
import { teamByAbbr } from '../../data/snap-teams'
import type { GameDetail, ScoreGame } from '../../data/nfl'
import { countdown, gameDay, gameTime } from '../../lib/time'
import { Block, Cols } from '../../components/Cols'
import { useApp } from '../../state'
import { InjuryList, NflBox, ScoringSummary, Tape, TeamStats } from '../giants/parts'
import { gameHas, quarterOf, SnapCrest, SnapField, SnapWin, teamsOf } from './parts'

/** Which game the tab opens on when none was picked: a live one (yours first), else your next, else the latest final. */
export function defaultGame(games: ScoreGame[], picked: string[]): ScoreGame | undefined {
  const mine = games.filter((g) => gameHas(g, picked))
  const pool = mine.length ? mine : games
  return pool.find((g) => g.state === 'in') ?? pool.find((g) => isLiveish(g)) ?? pool.find((g) => g.state === 'pre') ?? [...pool].reverse().find((g) => g.state === 'post')
}

const shortDay = (iso: string) => new Date(iso).toLocaleDateString([], { weekday: 'short' })

export function SnapGame({ tabletop, setTabletop }: { tabletop: boolean; setTabletop: (v: boolean) => void }) {
  const { snap, snapTeams, snapGameId, setSnapGameId } = useApp()
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [])
  const games = useMemo(() => {
    const all = snap.week?.games ?? []
    // Your teams' games first, then live, then by kickoff.
    const rank = (g: ScoreGame) => (gameHas(g, snapTeams) && snapTeams.length ? 0 : 1) * 10 + (g.state === 'in' ? 0 : g.state === 'pre' ? 1 : 2)
    return [...all].sort((a, b) => rank(a) - rank(b) || a.date.localeCompare(b.date))
  }, [snap.week, snapTeams])
  const fallback = defaultGame(snap.week?.games ?? [], snapTeams)
  const id = snapGameId ?? fallback?.id ?? null
  const sg = snap.week?.games.find((g) => g.id === id)
  const { d, failed } = useGamecast(id)

  const crowd = d && (
        <Crowd
brand="snap"
          id={d.id}
          config={nflCrowd(teamsOf([d.away.abbr, d.home.abbr]))}
          live={d.state === 'in'}
          start={sg?.date ?? d.date}
          title={d.state === 'in' ? `The crowd · ${d.away.short} and ${d.home.short} fans, live` : d.state === 'post' ? `The crowd · ${d.away.short} and ${d.home.short} fans` : `Fan chatter · ${d.away.short} and ${d.home.short}`}
        />
  )

  if (!snap.week && !id) return <p className="empty">Loading this week's games…</p>
  return (
    <div className={tabletop ? 'screen gameday nyg-gd sn-gd tabletop' : 'screen gameday nyg-gd sn-gd'}>
      {games.length > 0 && (
        <div className="sn-strip" role="tablist" aria-label={`${snap.week?.label ?? 'This week'}'s games`}>
          {games.map((g) => (
            <button key={g.id} role="tab" aria-selected={g.id === id} className={`sn-chipgame${g.id === id ? ' on' : ''}${g.state === 'in' ? ' live' : ''}`} onClick={() => setSnapGameId(g.id)}>
              <span>
                {g.away.abbr} {g.state !== 'pre' && <b>{g.away.score}</b>}
              </span>
              <span>
                {g.home.abbr} {g.state !== 'pre' && <b>{g.home.score}</b>}
              </span>
              <small>{g.state === 'pre' ? `${shortDay(g.date)} ${gameTime(g.date)}` : g.state === 'in' ? g.detail : 'Final'}</small>
            </button>
          ))}
        </div>
      )}
      {!d && failed && <p className="empty">Couldn't reach ESPN for this game. Pull down to try again.</p>}
      {!d && !failed && <p className="empty">Loading the gamecast…</p>}
      {d && (d.state === 'pre' ? <PreGame d={d} sg={sg} crowd={crowd} /> : <LiveGame d={d} sg={sg} tabletop={tabletop} setTabletop={setTabletop} />)}
      {d && d.state !== 'pre' && crowd}
    </div>
  )
}

function Board({ d, label, children, sit }: { d: GameDetail; label: string; children?: React.ReactNode; sit?: GameDetail['situation'] }) {
  const final = d.state === 'post'
  const side = (t: GameDetail['home'], home: boolean) => (
    <div className="board-team">
      <SnapCrest abbr={t.abbr} size="lg" />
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
    <div className="board" style={{ background: `linear-gradient(100deg, ${teamByAbbr(d.away.abbr)?.color ?? '#111'} 0%, #0b0f17 42%, #0b0f17 58%, ${teamByAbbr(d.home.abbr)?.color ?? '#111'} 100%)` }}>
      <span className="next-label">{label}</span>
      <div className="board-row">
        {side(d.away, false)}
        <div className="board-score">
          <span className={(d.away.score ?? 0) > (d.home.score ?? 0) ? 'lead' : ''}>{d.away.score ?? 0}</span>
          <span className="board-clock">{final ? <strong>{d.detail || 'Final'}</strong> : d.period ? <>{quarterOf(d.period)} <strong>{d.clock}</strong></> : d.detail}</span>
          <span className={(d.home.score ?? 0) > (d.away.score ?? 0) ? 'lead' : ''}>{d.home.score ?? 0}</span>
        </div>
        {side(d.home, true)}
      </div>
      {children}
    </div>
  )
}

const NETWORKS: [RegExp, string, string][] = [
  [/cbs|paramount/i, 'Paramount+', 'https://www.paramountplus.com/live-tv/'],
  [/fox/i, 'Fox One', 'https://www.fox.com/live/'],
  [/nbc|peacock/i, 'Peacock', 'https://www.peacocktv.com/sports/nfl'],
  [/espn|abc/i, 'ESPN app', 'https://www.espn.com/watch/'],
  [/prime|amazon/i, 'Prime Video', 'https://www.amazon.com/gp/video/storefront/?contentType=sports'],
  [/nfl ?net/i, 'NFL Network', 'https://www.nfl.com/network/watch/nfl-network-live'],
  [/netflix/i, 'Netflix', 'https://www.netflix.com/'],
  [/youtube/i, 'YouTube', 'https://www.youtube.com/'],
]
function Watch({ tv, link }: { tv?: string; link: string }) {
  const apps = NETWORKS.filter(([re]) => re.test(tv ?? '')).map(([, n, u]) => [n, u] as const)
  return (
    <div className="watch nfl-watch">
      {tv && !apps.some(([n]) => n === tv) && <span className="watch-btn">📺 {tv}</span>}
      {apps.map(([n, u]) => (
        <a key={n} className="watch-btn" href={u} target="_blank" rel="noreferrer">
          {n}
        </a>
      ))}
      <a className="watch-btn ghost" href="https://www.nfl.com/plus/" target="_blank" rel="noreferrer">
        NFL+
      </a>
      <Ext className="watch-btn ghost" href={link}>
        <Icon name="game" size={16} /> ESPN
      </Ext>
    </div>
  )
}

function LiveGame({ d, sg, tabletop, setTabletop }: { d: GameDetail; sg?: ScoreGame; tabletop: boolean; setTabletop: (v: boolean) => void }) {
  const final = d.state === 'post'
  // The game summary sometimes drops the situation between plays; the scoreboard keeps it.
  const sit = d.situation ?? sg?.situation
  const [tab, setTab] = useState<'drive' | 'scoring' | 'stats' | 'box' | 'drives'>(final ? 'scoring' : 'drive')
  const { snap } = useApp()
  const label = [snap.week?.label, d.venue?.split(',')[0]].filter(Boolean).join(' · ')
  return (
    <>
      <div className="gd-top">
        <Board d={d} label={label} sit={sit}>
          {!final && sit?.downDistance && <p className={sit.redZone ? 'dd rz' : 'dd'}>{sit.downDistance}{sit.redZone ? ' · Red zone' : ''}</p>}
          {!final && sit && <SnapField d={d} sit={sit} />}
          {!final && sit?.lastPlay && <p className="lastplay">{sit.lastPlay}</p>}
          {!final && <span className="live-dot">Live · updates every 15 seconds</span>}
        </Board>
        <div className="watch">
          <Watch tv={sg?.tv || d.tv} link={d.link} />
          <button className="watch-btn ghost" onClick={() => setTabletop(!tabletop)} aria-pressed={tabletop}>
            <Icon name="fold" size={18} /> {tabletop ? 'Exit tabletop' : 'Tabletop view'}
          </button>
        </div>
      </div>
      <div className="gd-bottom">
        <SnapWin d={d} />
        <Chips
          value={tab}
          options={[
            ...(final ? [] : [{ id: 'drive' as const, label: 'This drive' }]),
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
    <div className={`drive${drive.score ? ' sc' : ''}`} style={drive.score ? { boxShadow: `inset 3px 0 0 ${teamByAbbr(drive.team)?.color ?? '#f5b301'}` } : undefined}>
      <button className="drive-head" onClick={() => setShow(!show)} aria-expanded={show}>
        <SnapCrest abbr={drive.team} size="xs" />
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
                  {quarterOf(p.period)} {p.clock}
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

const matchup = (k1: 'off' | 'def', k2: 'off' | 'def') => {
  const k = (side: 'off' | 'def', key: string) => (side === 'off' ? key : `opp.${key}`)
  const row = (label: string, key: string) => ({ label, ka: k(k1, key), kb: k(k2, key), lowA: k1 === 'def', lowB: k2 === 'def' })
  return [
    row('Points', 'scoring.totalPointsPerGame'),
    row('Total yards', 'passing.yardsPerGame'),
    row('Passing yards', 'passing.netPassingYardsPerGame'),
    row('Rushing yards', 'rushing.rushingYardsPerGame'),
    row('3rd down %', 'miscellaneous.thirdDownConvPct'),
    { label: k1 === 'off' ? 'Sacks allowed / sacks' : 'Sacks / sacks allowed', ka: k1 === 'off' ? 'passing.sacks' : 'defensive.sacks', kb: k2 === 'off' ? 'passing.sacks' : 'defensive.sacks', lowA: k1 === 'off', lowB: k2 === 'off' },
  ]
}

function PreGame({ d, sg, crowd }: { d: GameDetail & { date?: string }; sg?: ScoreGame; crowd: React.ReactNode }) {
  const { snap } = useApp()
  const date = sg?.date ?? d.date ?? ''
  const cd = date ? countdown(date) : { s: 0, label: '' }
  const away = d.away
  const home = d.home
  const homePct = d.predictor?.home
  return (
    <>
      <div className="board pre" style={{ background: `linear-gradient(100deg, ${teamByAbbr(away.abbr)?.color ?? '#111'} 0%, #0b0f17 42%, #0b0f17 58%, ${teamByAbbr(home.abbr)?.color ?? '#111'} 100%)` }}>
        <span className="next-label">
          {snap.week?.label} · {date ? gameDay(date) : d.detail}
        </span>
        <div className="board-row">
          {[away, home].map((t, i) => (
            <div key={t.abbr} className="board-team" style={{ order: i === 0 ? 0 : 2 }}>
              <SnapCrest abbr={t.abbr} size="lg" />
              <span className="tname">{t.short}</span>
              <small>{t.record || recOf(snap, t.abbr)}</small>
            </div>
          ))}
          <div className="board-score cdwrap" style={{ order: 1 }}>
            <span className="cdn">{cd.s > 0 ? cd.label : 'Kickoff'}</span>
            <span className="board-clock">@</span>
          </div>
        </div>
        <p className="pre-meta">
          {date && gameTime(date)}
          {(sg?.tv || d.tv) && ` · ${sg?.tv || d.tv}`}
          {d.venue && ` · ${d.venue}`}
          {d.weather && ` · ${d.weather}`}
        </p>
        {(d.odds || homePct !== undefined) && (
          <p className="pre-meta odds">
            {d.odds && (
              <>
                Line <b>{d.odds.line}</b>
                {d.odds.ou ? ` · O/U ${d.odds.ou}` : ''}
              </>
            )}
            {homePct !== undefined && (
              <>
                {d.odds ? ' · ' : ''}ESPN predictor: {homePct >= 50 ? home.short : away.short} <b>{(homePct >= 50 ? homePct : 100 - homePct).toFixed(0)}%</b>
              </>
            )}
          </p>
        )}
      </div>
      <p className="gd-note">The live scoreboard, field and drive tracker take over here at kickoff.</p>
      <Watch tv={sg?.tv || d.tv} link={d.link} />

      <div className="gd-grid">
        <Section title={`When the ${away.short} have the ball`}>
          <Tape league={snap.league} a={away.id} b={home.id} aLabel={`${away.abbr} off.`} bLabel={`${home.abbr} def.`} rows={matchup('off', 'def')} />
        </Section>
        <Section title={`When the ${home.short} have the ball`}>
          <Tape league={snap.league} a={away.id} b={home.id} aLabel={`${away.abbr} def.`} bLabel={`${home.abbr} off.`} rows={matchup('def', 'off')} />
        </Section>
      </div>
      <p className="legend-note">Per game, with the NFL rank in each column. Green is top 8, red bottom 8.</p>

      <Cols min={400} max={2}>
      <Block w={8}>{crowd}</Block>
      <Block w={6}>
      <div className="gd-grid">
        {[away, home].map((t) => (
          <Section key={t.abbr} title={`${t.short} injury report`}>
            <InjuryList list={(snap.injuries[t.abbr] ?? d.injuries[t.abbr] ?? []).filter((i) => i.status !== 'Injured Reserve')} />
          </Section>
        ))}
      </div>
      </Block>
      </Cols>
    </>
  )
}
