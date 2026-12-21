// The Handle: a gamecast for every NBA game. Pick any game from the strip on top
// (yours first, then live, upcoming, finals). Live: score and clock, win
// probability, the crowd (both teams' fans, live), play-by-play, box scores,
// a shot chart and team stats, refreshed every 15 seconds. Before tip: the
// matchup, injuries and a tale of the tape. After: the final box score.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Icon } from '../../components/Icon'
import { Crowd } from '../../components/Crowd'
import { Ext, f1, Rank } from '../../components/sport'
import { Chips, Section } from '../../components/ui'
import { nbaCrowd } from '../../data/crowd'
import { etDate, type BoxPlayer, type GameCast, type ScoreGame } from '../../data/nba'
import { nbaTeam } from '../../data/nba-teams'
import { useGameCast } from '../../data/nba-state'
import { countdown, gameDay } from '../../lib/time'
import { Block, Cols } from '../../components/Cols'
import { useApp } from '../../state'
import { Logo, tipTime, usePick } from './parts'

const periodLabel = (p: number) => (p <= 4 ? `Q${p}` : p === 5 ? 'OT' : `${p - 4}OT`)
type Tab = 'crowd' | 'plays' | 'box' | 'shots' | 'stats'

/** The games the strip offers: yesterday's late ones still on, today, then tomorrow. */
function useSlate() {
  const { nba } = useApp()
  const pick = usePick()
  return useMemo(() => {
    const today = etDate(0)
    const yest = nba.days.find((d) => d.date === etDate(-1))?.games ?? []
    const tod = nba.days.find((d) => d.date === today)?.games ?? []
    const tom = nba.days.find((d) => d.date === etDate(1))?.games ?? []
    const rank = (g: ScoreGame) => (pick.has(g.away.id, g.home.id) && !pick.all ? 0 : 1) * 10 + (g.state === 'in' ? 0 : g.state === 'pre' ? 1 : 2)
    const list = [...yest.filter((g) => g.state === 'in'), ...tod].sort((a, b) => rank(a) - rank(b) || a.tipoff.localeCompare(b.tipoff))
    return { list: list.length ? list : tom, all: [...nba.days.flatMap((d) => d.games)] }
  }, [nba.days, pick])
}

export function NbaGame({ tabletop, setTabletop, wide }: { tabletop: boolean; setTabletop: (v: boolean) => void; wide: boolean }) {
  const app = useApp()
  const slate = useSlate()
  const chosen = app.nbaGameId && (slate.all.some((g) => g.id === app.nbaGameId) || app.nbaGames.some((g) => g.id === app.nbaGameId)) ? app.nbaGameId : null
  const id = chosen ?? slate.list[0]?.id ?? null
  const { cast, at, failed } = useGameCast(id)
  const score = slate.all.find((g) => g.id === id)
  const slim = app.nbaGames.find((g) => g.id === id)
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [])
  if (!id) return <p className="empty">No games scheduled in the next few days.</p>
  const awayId = cast?.away.id ?? score?.away.id ?? slim?.a ?? ''
  const homeId = cast?.home.id ?? score?.home.id ?? slim?.h ?? ''
  const tipoff = cast?.tipoff || score?.tipoff || slim?.t || ''
  const state = cast?.state ?? score?.state ?? slim?.st ?? 'pre'
  return (
    <div className={tabletop ? 'screen gameday nba-gc tabletop' : 'screen gameday nba-gc'}>
      <div className="gd-top">
        <Slate list={slate.list} current={id} />
        <Board cast={cast} score={score} awayId={awayId} homeId={homeId} tipoff={tipoff} at={at} failed={failed} />
        <div className="watch">
          {(cast?.tv || score?.tv) && (
            <span className="watch-btn">
              <Icon name="tv" size={18} /> {cast?.tv || score?.tv}
            </span>
          )}
          <Ext className="watch-btn" href={cast?.link ?? `https://www.espn.com/nba/game/_/gameId/${id}`}>
            <Icon name="game" size={18} /> ESPN
          </Ext>
          <button className="watch-btn ghost" onClick={() => setTabletop(!tabletop)} aria-pressed={tabletop}>
            <Icon name="fold" size={18} /> {tabletop ? 'Exit tabletop' : 'Tabletop'}
          </button>
        </div>
      </div>
      <div className="gd-bottom">
        <Body id={id} cast={cast} awayId={awayId} homeId={homeId} tipoff={tipoff} state={state} wide={wide} />
      </div>
    </div>
  )
}

function Slate({ list, current }: { list: ScoreGame[]; current: string }) {
  const { setNbaGameId } = useApp()
  const pick = usePick()
  if (list.length < 2) return null
  return (
    <nav className="gc-slate" aria-label="Games">
      {list.map((g) => (
        <button key={g.id} className={'gc-g' + (g.id === current ? ' on' : '') + (g.state === 'in' ? ' live' : '') + (!pick.all && pick.has(g.away.id, g.home.id) ? ' mine' : '')} onClick={() => setNbaGameId(g.id)} aria-pressed={g.id === current}>
          <span>
            <Logo id={g.away.id} size={16} /> {g.away.abbr} <b>{g.away.score ?? ''}</b>
          </span>
          <span>
            <Logo id={g.home.id} size={16} /> {g.home.abbr} <b>{g.home.score ?? ''}</b>
          </span>
          <small>{g.state === 'pre' ? tipTime(g.tipoff) : g.detail}</small>
        </button>
      ))}
    </nav>
  )
}

function Board({ cast, score, awayId, homeId, tipoff, at, failed }: { cast: GameCast | null; score?: ScoreGame; awayId: string; homeId: string; tipoff: string; at: number; failed: boolean }) {
  const { nba } = useApp()
  const state = cast?.state ?? score?.state ?? 'pre'
  const side = (id: string, which: 'away' | 'home') => {
    const t = nbaTeam(id)
    const c = cast?.[which]
    const s = score?.[which]
    return { id, abbr: c?.abbr ?? s?.abbr ?? t?.abbr ?? '', name: c?.name ?? t?.short ?? s?.name ?? '', score: c?.score ?? s?.score ?? 0, record: c?.record ?? s?.record ?? '' }
  }
  const a = side(awayId, 'away')
  const h = side(homeId, 'home')
  const seed = (id: string) => {
    const e = nba.standings.east.find((r) => r.team.id === id)
    const w = nba.standings.west.find((r) => r.team.id === id)
    const r = e ?? w
    return r ? `${r.seed}${['th', 'st', 'nd', 'rd'][r.seed % 10 > 3 || [11, 12, 13].includes(r.seed) ? 0 : r.seed % 10]} ${e ? 'East' : 'West'}` : ''
  }
  const wp = cast?.wp.at(-1)
  const cd = countdown(tipoff)
  const clock = state === 'post' ? <strong>{cast?.detail || score?.detail || 'Final'}</strong> : state === 'in' ? cast?.period ? <>{periodLabel(cast.period)} <strong>{cast.clock}</strong></> : score?.detail : <><strong>{cd.s > 0 ? cd.label : 'Tip-off'}</strong> {gameDay(tipoff)} {tipTime(tipoff)}</>
  return (
    <div className={'board nba-board' + (state === 'pre' ? ' pre' : '')} style={{ ['--ac' as string]: nbaTeam(awayId)?.color ?? '#333', ['--hc' as string]: nbaTeam(homeId)?.color ?? '#333' }}>
      <div className="board-row">
        <div className="board-team">
          <Logo id={awayId} size={56} />
          <span className="tname">{a.name}</span>
          <small>
            {a.record}
            {seed(awayId) && ` · ${seed(awayId)}`}
          </small>
        </div>
        <div className="board-score">
          {state !== 'pre' && <span className={a.score > h.score ? 'lead' : ''}>{a.score}</span>}
          <span className="board-clock">{clock}</span>
          {state !== 'pre' && <span className={h.score > a.score ? 'lead' : ''}>{h.score}</span>}
        </div>
        <div className="board-team">
          <Logo id={homeId} size={56} />
          <span className="tname">{h.name}</span>
          <small>
            {h.record}
            {seed(homeId) && ` · ${seed(homeId)}`}
          </small>
        </div>
      </div>
      {cast && state !== 'pre' && cast.away.lines.length > 0 && <LineScore c={cast} />}
      {wp !== undefined && state === 'in' && (
        <div className="wp nba-wp" aria-label={`Win probability: ${h.name} ${wp} percent`}>
          <div className="wp-bar" style={{ width: `${100 - wp}%` }} />
          <span>
            Win probability · {a.abbr} {100 - wp}% · {h.abbr} {wp}%
          </span>
        </div>
      )}
      {state === 'in' && <span className="live-dot">Live · updates every 15 seconds{at ? ` · ${Math.max(0, Math.round((Date.now() - at) / 1000))}s ago` : ''}</span>}
      {failed && !cast && <span className="gc-note">Couldn't reach ESPN for this game yet. Retrying.</span>}
      {state === 'pre' && (cast?.odds || cast?.series) && <span className="gc-note">{[cast.series, cast.odds].filter(Boolean).join(' · ')}</span>}
    </div>
  )
}

function LineScore({ c }: { c: GameCast }) {
  const n = Math.max(4, c.away.lines.length, c.home.lines.length)
  return (
    <div className="scroll">
      <table className="lines gc-lines">
        <thead>
          <tr>
            <th />
            {Array.from({ length: n }, (_, i) => (
              <th key={i}>{periodLabel(i + 1)}</th>
            ))}
            <th>T</th>
          </tr>
        </thead>
        <tbody>
          {(['away', 'home'] as const).map((k) => (
            <tr key={k}>
              <th>{c[k].abbr}</th>
              {Array.from({ length: n }, (_, i) => (
                <td key={i}>{c[k].lines[i] ?? '–'}</td>
              ))}
              <td className="tot">{c[k].score}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Body({ id, cast, awayId, homeId, tipoff, state, wide }: { id: string; cast: GameCast | null; awayId: string; homeId: string; tipoff: string; state: 'pre' | 'in' | 'post'; wide: boolean }) {
  const { nbaTeams } = useApp()
  // The crowd listens for both teams and their best-known players.
  const names = useMemo(
    () =>
      [awayId, homeId].flatMap((t) =>
        nbaTeams.players
          .filter((p) => p.team === t)
          .sort((a, b) => b.pts - a.pts)
          .slice(0, 4)
          .map((p) => p.name.split(' ').slice(-1)[0]),
      ),
    [awayId, homeId, nbaTeams.players],
  )
  const crowdCfg = useMemo(() => nbaCrowd(awayId, homeId, names), [awayId, homeId, names])
  const [tab, setTab] = useState<Tab>(state === 'post' ? 'box' : 'crowd')
  useEffect(() => setTab(state === 'post' ? 'box' : 'crowd'), [id, state])
  const a = nbaTeam(awayId)
  const h = nbaTeam(homeId)
  const crowd = <Crowd brand="nba" config={crowdCfg} id={id} live={state === 'in'} start={tipoff} title={state === 'in' ? 'Live comments' : state === 'post' ? 'What fans said' : 'Pregame chatter'} />
  if (state === 'pre') return (
    <PreGame cast={cast} awayId={awayId} homeId={homeId} crowd={crowd} />
  )
  const tabs: { id: Tab; label: string }[] = [
    ...(wide ? [] : [{ id: 'crowd' as Tab, label: 'Live comments' }]),
    { id: 'plays', label: 'Plays' },
    { id: 'box', label: 'Box score' },
    { id: 'shots', label: 'Shot chart' },
    { id: 'stats', label: 'Team stats' },
  ]
  const cur = wide && tab === 'crowd' ? 'plays' : tab
  const panel = !cast ? (
    <p className="empty">Loading the gamecast…</p>
  ) : cur === 'crowd' ? (
    crowd
  ) : cur === 'plays' ? (
    <Plays c={cast} />
  ) : cur === 'box' ? (
    <Box c={cast} />
  ) : cur === 'shots' ? (
    <ShotChart c={cast} />
  ) : (
    <TeamStats c={cast} />
  )
  return (
    <>
      {cast && cast.leaders.length > 0 && <Leaders c={cast} />}
      {cast && cast.wp.length > 4 && <WinChart c={cast} />}
      <div className="gc-tabs">
        <Chips value={cur} options={tabs} onChange={setTab} />
      </div>
      {wide ? (
        <div className="gc-split">
          <div>{panel}</div>
          <div>{crowd}</div>
        </div>
      ) : (
        panel
      )}
      <p className="sample">
        {a?.name} at {h?.name}. Gamecast data from ESPN.
      </p>
    </>
  )
}

function Leaders({ c }: { c: GameCast }) {
  const cats: [string, string][] = [
    ['points', 'PTS'],
    ['rebounds', 'REB'],
    ['assists', 'AST'],
  ]
  return (
    <div className="gc-leaders">
      {(['away', 'home'] as const).map((k) => (
        <div key={k} style={{ ['--tc' as string]: c[k].color }}>
          <h4>
            <Logo id={c[k].id} size={18} /> {c[k].name}
          </h4>
          {cats.map(([cat, l]) => {
            const x = c.leaders.find((y) => y.team === c[k].id && y.cat === cat)
            return x ? (
              <p key={cat}>
                <b>{x.value}</b> {l} <span>{x.name}</span>
              </p>
            ) : null
          })}
        </div>
      ))}
    </div>
  )
}

function WinChart({ c }: { c: GameCast }) {
  const pts = c.wp
  const w = 300
  const hgt = 60
  const d = pts.map((v, i) => `${i ? 'L' : 'M'}${((i / (pts.length - 1)) * w).toFixed(1)} ${(hgt - (v / 100) * hgt).toFixed(1)}`).join(' ')
  const last = pts.at(-1)!
  return (
    <div className="winchart nba-win">
      <div className="winchart-head">
        <span>Win probability</span>
        <span>
          <i className="wc-dot" style={{ background: c.home.color }} />
          <b>
            {c.home.abbr} {last}%
          </b>{' '}
          · <i className="wc-dot" style={{ background: c.away.color }} />
          <b>
            {c.away.abbr} {100 - last}%
          </b>
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${hgt}`} preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" x2={w} y1={hgt / 2} y2={hgt / 2} stroke="currentColor" strokeOpacity="0.25" strokeDasharray="3 3" />
        <path d={`${d} L${w} ${hgt / 2} L0 ${hgt / 2} Z`} fill={c.home.color} fillOpacity="0.35" />
        <path d={d} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="winchart-foot">
        <span>{c.home.abbr} ahead ↑</span>
        <span>↓ {c.away.abbr} ahead</span>
      </div>
    </div>
  )
}

function Plays({ c }: { c: GameCast }) {
  const [only, setOnly] = useState<'all' | 'scoring'>('all')
  const [per, setPer] = useState(0)
  const [n, setN] = useState(60)
  const periods = [...new Set(c.plays.map((p) => p.p))].sort((a, b) => a - b)
  const list = c.plays.filter((p) => (only === 'all' || p.scoring) && (!per || p.p === per))
  return (
    <Section
      title="Play by play"
      action={
        <Chips
          value={only}
          onChange={setOnly}
          options={[
            { id: 'all', label: 'All' },
            { id: 'scoring', label: 'Scoring' },
          ]}
        />
      }
    >
      <div className="chips gc-per">
        <button className={!per ? 'chip on' : 'chip'} onClick={() => setPer(0)}>
          Whole game
        </button>
        {periods.map((p) => (
          <button key={p} className={per === p ? 'chip on' : 'chip'} onClick={() => setPer(p)}>
            {periodLabel(p)}
          </button>
        ))}
      </div>
      {list.length ? (
        <ul className="plays nba-plays">
          {list.slice(0, n).map((p) => {
            const t = nbaTeam(p.team)
            return (
              <li key={p.id} className={p.scoring ? 'sc' : ''} style={{ ['--tc' as string]: t?.color ?? 'var(--line)' }}>
                <span className="t">
                  {periodLabel(p.p)} {p.c}
                </span>
                <span>
                  {t && <Logo id={t.id} size={14} />} {p.text}
                </span>
                <b>
                  {p.a}-{p.h}
                </b>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="empty sm">No plays yet.</p>
      )}
      {list.length > n && (
        <button className="crowd-more" onClick={() => setN((x) => x + 100)}>
          Show {Math.min(100, list.length - n)} more plays
        </button>
      )}
    </Section>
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
  ['oreb', 'OREB'],
  ['pf', 'PF'],
  ['pm', '+/-'],
]

function Box({ c }: { c: GameCast }) {
  const [side, setSide] = useState<'away' | 'home'>('away')
  const rows = c.box[side]
  return (
    <Section title="Box score">
      <Chips
        value={side}
        options={[
          { id: 'away', label: c.away.full || c.away.name },
          { id: 'home', label: c.home.full || c.home.name },
        ]}
        onChange={setSide}
      />
      {rows.length ? (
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
                <tr key={p.name + i} className={i === 4 && p.starter ? 'cut' : ''}>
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
      ) : (
        <p className="empty sm">The box score fills in once the game starts.</p>
      )}
      {(c.venue || c.attendance) && <p className="gd-sum">{[c.venue, c.attendance ? `${c.attendance.toLocaleString()} fans` : ''].filter(Boolean).join(' · ')}</p>}
    </Section>
  )
}

/** Every shot from the floor on one half court: filled = made, ring = missed. */
function ShotChart({ c }: { c: GameCast }) {
  const [who, setWho] = useState<'both' | 'away' | 'home'>('both')
  const [per, setPer] = useState(0)
  const shots = c.shots.filter((s) => (who === 'both' || s.team === c[who].id) && (!per || s.p === per))
  const stat = (team: string) => {
    const s = c.shots.filter((x) => x.team === team && (!per || x.p === per))
    const made = s.filter((x) => x.made).length
    const t3 = s.filter((x) => x.three)
    return `${made}/${s.length} FG${s.length ? ` (${Math.round((made / s.length) * 100)}%)` : ''} · ${t3.filter((x) => x.made).length}/${t3.length} 3PT`
  }
  const periods = [...new Set(c.shots.map((s) => s.p))].sort((a, b) => a - b)
  return (
    <Section
      title="Shot chart"
      action={
        <Chips
          value={who}
          onChange={setWho}
          options={[
            { id: 'both', label: 'Both' },
            { id: 'away', label: c.away.abbr },
            { id: 'home', label: c.home.abbr },
          ]}
        />
      }
    >
      <div className="chips gc-per">
        <button className={!per ? 'chip on' : 'chip'} onClick={() => setPer(0)}>
          Whole game
        </button>
        {periods.map((p) => (
          <button key={p} className={per === p ? 'chip on' : 'chip'} onClick={() => setPer(p)}>
            {periodLabel(p)}
          </button>
        ))}
      </div>
      <svg className="court" viewBox="-1 -1 52 48" role="img" aria-label={`Shot chart, ${shots.length} shots`}>
        <rect x="0" y="0" width="50" height="47" className="court-floor" />
        <g className="court-lines">
          <rect x="0" y="0" width="50" height="47" />
          <rect x="17" y="0" width="16" height="19" />
          <circle cx="25" cy="19" r="6" />
          <path d="M3 0 V14 A23.75 23.75 0 0 0 47 14 V0" />
          <path d="M21 5.25 A4 4 0 0 0 29 5.25" />
          <line x1="22" y1="4" x2="28" y2="4" />
          <circle cx="25" cy="5.25" r="0.75" />
          <path d="M19 47 A6 6 0 0 1 31 47" />
        </g>
        {shots.map((s, i) => {
          const col = s.team === c.home.id ? c.home.color : c.away.color
          return s.made ? (
            <circle key={i} cx={s.x} cy={s.y} r="0.85" fill={col} stroke="#fff" strokeWidth="0.2">
              <title>{s.text}</title>
            </circle>
          ) : (
            <circle key={i} cx={s.x} cy={s.y} r="0.7" fill="none" stroke={col} strokeWidth="0.35" opacity="0.85">
              <title>{s.text}</title>
            </circle>
          )
        })}
      </svg>
      <div className="court-key">
        {(['away', 'home'] as const).map((k) => (
          <span key={k}>
            <i style={{ background: c[k].color }} /> <b>{c[k].abbr}</b> {stat(c[k].id)}
          </span>
        ))}
        <span className="muted">Filled: made · ring: missed. Free throws not shown.</span>
      </div>
    </Section>
  )
}

function TeamStats({ c }: { c: GameCast }) {
  return (
    <Section title="Team stats">
      <table className="tot gc-ts">
        <thead>
          <tr>
            <th>{c.away.abbr}</th>
            <th />
            <th>{c.home.abbr}</th>
          </tr>
        </thead>
        <tbody>
          {c.teamStats.map((s) => {
            const av = parseFloat(s.away)
            const hv = parseFloat(s.home)
            const low = /turnover|fouls/i.test(s.label)
            const aEdge = Number.isFinite(av) && Number.isFinite(hv) && av !== hv && (low ? av < hv : av > hv)
            const hEdge = Number.isFinite(av) && Number.isFinite(hv) && av !== hv && !aEdge
            return (
              <tr key={s.label}>
                <td className={aEdge && !s.away.includes('-') ? 'edge' : ''}>{s.away}</td>
                <th>{s.label}</th>
                <td className={hEdge && !s.home.includes('-') ? 'edge' : ''}>{s.home}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </Section>
  )
}

const TAPE: [string, string, boolean?][] = [
  ['avgPoints', 'Points'],
  ['opp_avgPoints', 'Allowed', true],
  ['diff', 'Point differential'],
  ['fieldGoalPct', 'FG%'],
  ['threePointPct', '3P%'],
  ['avgThreePointFieldGoalsMade', '3s made'],
  ['avgRebounds', 'Rebounds'],
  ['avgAssists', 'Assists'],
  ['avgTurnovers', 'Turnovers', true],
  ['avgSteals', 'Steals'],
  ['avgBlocks', 'Blocks'],
]

function PreGame({ cast, awayId, homeId, crowd }: { cast: GameCast | null; awayId: string; homeId: string; crowd: ReactNode }) {
  const { nba, nbaTeams } = useApp()
  const la = nba.league.find((t) => t.team.id === awayId)
  const lh = nba.league.find((t) => t.team.id === homeId)
  const row = (id: string) => [...nba.standings.east, ...nba.standings.west].find((r) => r.team.id === id)
  const ra = row(awayId)
  const rh = row(homeId)
  const rank = (k: string, v: number, low?: boolean) => 1 + nba.league.filter((t) => (low ? t.stats[k] < v : t.stats[k] > v)).length
  const inj = (id: string) => {
    const fromGame = cast?.injuries[id]
    if (fromGame?.length) return fromGame
    return nba.injuries.filter((i) => i.team === id).map((i) => ({ name: i.name, status: i.status, note: i.note }))
  }
  const top = (id: string) => nbaTeams.players.filter((p) => p.team === id && p.gp > 0).sort((a, b) => b.pts - a.pts).slice(0, 3)
  const a = nbaTeam(awayId)
  const h = nbaTeam(homeId)
  return (
    <>
      <p className="gd-note">The live board, play-by-play, box scores and shot chart switch on at tip-off. Fans' comments are below.</p>
      <Cols min={400} max={2}>
      {la && lh && (
        <Block w={9}>
        <Section title="Tale of the tape">
          <table className="tot">
            <thead>
              <tr>
                <th>{a?.abbr}</th>
                <th />
                <th>{h?.abbr}</th>
              </tr>
            </thead>
            <tbody>
              {TAPE.map(([k, label, low]) => {
                const x = la.stats[k]
                const y = lh.stats[k]
                if (x === undefined || y === undefined) return null
                const better = low ? x < y : x > y
                return (
                  <tr key={k}>
                    <td className={better ? 'edge' : ''}>
                      {f1(x)} <Rank n={rank(k, x, low)} />
                    </td>
                    <th>{label}</th>
                    <td className={!better && x !== y ? 'edge' : ''}>
                      {f1(y)} <Rank n={rank(k, y, low)} />
                    </td>
                  </tr>
                )
              })}
              {ra && rh && (
                <>
                  <tr>
                    <td>{ra.l10}</td>
                    <th>Last 10</th>
                    <td>{rh.l10}</td>
                  </tr>
                  <tr>
                    <td>{ra.away}</td>
                    <th>Road / home</th>
                    <td>{rh.home}</td>
                  </tr>
                  <tr>
                    <td>{ra.strk}</td>
                    <th>Streak</th>
                    <td>{rh.strk}</td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </Section>
        </Block>
      )}
      <Block w={10}>{crowd}</Block>
      <Block w={3}>
      <div className="gd-grid">
        {[awayId, homeId].map((id) => (
          <Section key={id} title={`${nbaTeam(id)?.short ?? ''} to watch`}>
            <ul className="leaders">
              {top(id).map((p) => (
                <li key={p.id}>
                  <strong>{p.name}</strong>
                  <span>
                    {f1(p.pts)} PTS · {f1(p.reb)} REB · {f1(p.ast)} AST
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        ))}
      </div>
      </Block>
      <Block w={3}>
      <div className="gd-grid">
        {[awayId, homeId].map((id) => (
          <Section key={id} title={`${nbaTeam(id)?.short ?? ''} injuries`}>
            <InjuryList list={inj(id)} />
          </Section>
        ))}
      </div>
      </Block>
      </Cols>
    </>
  )
}

export function InjuryList({ list }: { list: { name: string; status: string; note: string }[] }) {
  if (!list.length) return <p className="intro">No one listed.</p>
  return (
    <ul className="inj">
      {list.map((p) => (
        <li key={p.name}>
          <span className={`status ${/out/i.test(p.status) ? 'out' : 'questionable'}`}>{/out/i.test(p.status) ? 'Out' : p.status.replace('Day-To-Day', 'GTD')}</span>
          <strong>{p.name}</strong>
          <span>{p.note}</span>
        </li>
      ))}
    </ul>
  )
}
