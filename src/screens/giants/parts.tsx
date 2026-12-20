// Shared pieces for Royal Blue's football screens.
import { useState } from 'react'
import { Chips } from '../../components/ui'
import { NYG, injuryRank, leagueRank, type BoxGroup, type GameDetail, type Injury, type LeagueTeam, type Situation } from '../../data/nfl'
import { ordinalShort } from '../../components/sport'
import './giants.css'

export const isNyg = (id?: string, abbr?: string) => id === NYG.id || abbr === NYG.abbr

export function NflCrest({ abbr, id, size = 'sm' }: { abbr: string; id?: string; size?: 'xs' | 'sm' | 'lg' }) {
  return <span className={`crest ${size}${isNyg(id, abbr) ? ' nyk' : ''}`}>{abbr}</span>
}

export function WLT({ r }: { r?: 'W' | 'L' | 'T' }) {
  if (!r) return null
  return <span className={`wl ${r === 'W' ? 'w' : r === 'L' ? 'l' : 't'}`}>{r}</span>
}

export const quarter = (p: number) => (p <= 4 ? `Q${p}` : p === 5 ? 'OT' : `${p - 4}OT`)

/** League rank pill: green top 8, red bottom 8 (of 32). */
export function NflRank({ n }: { n: number }) {
  return <span className={n <= 8 ? 'rk good' : n > 24 ? 'rk bad' : 'rk'}>{ordinalShort(n)}</span>
}

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1))

/** Season comparison with league ranks: one side's offense against the other's defense, or straight across. */
export function Tape({ league, a, b, rows, aLabel, bLabel }: { league: LeagueTeam[]; a: string; b: string; rows: { label: string; ka: string; kb: string; lowA?: boolean; lowB?: boolean }[]; aLabel: string; bLabel: string }) {
  const ta = league.find((t) => t.team.id === a)
  const tb = league.find((t) => t.team.id === b)
  if (!ta || !tb) return <p className="empty sm">League stats load with the next refresh.</p>
  return (
    <table className="tot">
      <thead>
        <tr>
          <th>{aLabel}</th>
          <th />
          <th>{bLabel}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const va = ta.s[r.ka]
          const vb = tb.s[r.kb]
          if (va === undefined || vb === undefined) return null
          const ra = leagueRank(league, r.ka, va, r.lowA)
          const rb = leagueRank(league, r.kb, vb, r.lowB)
          return (
            <tr key={r.label}>
              <td className={ra < rb ? 'edge' : ''}>
                {fmt(va)} <NflRank n={ra} />
              </td>
              <th>{r.label}</th>
              <td className={rb < ra ? 'edge' : ''}>
                {fmt(vb)} <NflRank n={rb} />
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

const statusClass = (s: string) => (/^out|injured reserve|physically|suspen/i.test(s) ? 'out' : /doubt/i.test(s) ? 'doubtful' : /^inactive/i.test(s) ? 'scratch' : 'questionable')
export function InjuryList({ list, limit, notes }: { list: Injury[]; limit?: number; notes?: boolean }) {
  if (!list.length) return <p className="empty sm">ESPN has not posted an injury report yet.</p>
  const sorted = [...list].sort((a, b) => injuryRank(a.status) - injuryRank(b.status))
  return (
    <ul className="inj nfl-inj">
      {sorted.slice(0, limit ?? sorted.length).map((p) => (
        <li key={p.id + p.status}>
          <span>
            <strong>{p.name}</strong> <small>{[p.pos, p.jersey && `#${p.jersey}`].filter(Boolean).join(' ')}</small>
            {(p.body || p.detail) && <small className="inj-note">{[p.side, p.body, p.detail !== p.body && p.detail].filter(Boolean).join(' · ')}</small>}
            {notes && p.note && <small className="inj-note">{p.note}</small>}
          </span>
          <span className={`status ${statusClass(p.status)}`}>{p.status === 'Injured Reserve' ? 'IR' : p.status === 'Inactive' ? 'Scratch' : p.status}</span>
        </li>
      ))}
    </ul>
  )
}

/** The field, drawn left (away goal line) to right (home goal line), with the ball and the line to gain. */
export function Field({ d, sit }: { d: GameDetail; sit: Situation }) {
  const x = sit.yardLine
  const homeBall = sit.possession === d.home.id
  const dir = homeBall ? -1 : 1 // the away team attacks the right end zone
  const toGain = x !== undefined && sit.distance ? Math.max(0, Math.min(100, x + dir * sit.distance)) : undefined
  const X = (v: number) => 10 + v * 0.8 // 100 yards over 80 units, 10-unit end zones
  return (
    <svg className="field" viewBox="0 0 100 34" role="img" aria-label={sit.downDistance ?? 'Field position'}>
      <rect x="0" y="0" width="100" height="34" rx="2" fill="#1b6e36" />
      <rect x="0" y="0" width="10" height="34" fill={isNyg(d.away.id) ? '#1d47b8' : '#2b2f3a'} />
      <rect x="90" y="0" width="10" height="34" fill={isNyg(d.home.id) ? '#1d47b8' : '#2b2f3a'} />
      <text x="5" y="17" className="ez" transform="rotate(-90 5 17)">{d.away.abbr}</text>
      <text x="95" y="17" className="ez" transform="rotate(90 95 17)">{d.home.abbr}</text>
      {Array.from({ length: 19 }, (_, i) => (i + 1) * 5).map((v) => (
        <line key={v} x1={X(v)} y1="1" x2={X(v)} y2="33" stroke="#fff" strokeOpacity={v % 10 ? 0.18 : 0.4} strokeWidth="0.3" />
      ))}
      {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((v) => (
        <text key={`n${v}`} x={X(v)} y="31" className="yd">{v > 50 ? 100 - v : v}</text>
      ))}
      {sit.redZone && <rect x={homeBall ? X(0) : X(80)} y="0" width="16" height="34" fill="#d4213d" opacity="0.18" />}
      {toGain !== undefined && <line x1={X(toGain)} y1="0" x2={X(toGain)} y2="34" stroke="#f2c230" strokeWidth="0.8" />}
      {x !== undefined && (
        <>
          <line x1={X(x)} y1="0" x2={X(x)} y2="34" stroke="#5aa9ff" strokeWidth="0.8" />
          <g transform={`translate(${X(x)} 15)`}>
            <ellipse rx="3" ry="1.8" fill="#7a3b12" stroke="#fff" strokeWidth="0.3" />
            <path d={dir > 0 ? 'M4 0 l3 0 m-1.2 -1.2 l1.2 1.2 l-1.2 1.2' : 'M-4 0 l-3 0 m1.2 -1.2 l-1.2 1.2 l1.2 1.2'} stroke="#fff" strokeWidth="0.5" fill="none" />
          </g>
        </>
      )}
    </svg>
  )
}

/** Giants win probability through the game. */
export function WinChart({ d }: { d: GameDetail }) {
  const pts = d.winProb.map((h) => (isNyg(d.home.id) ? h : 100 - h))
  if (pts.length < 2) return null
  const w = 100
  const path = pts.map((v, i) => `${i ? 'L' : 'M'}${((i / (pts.length - 1)) * w).toFixed(2)} ${(40 - v * 0.4).toFixed(2)}`).join(' ')
  const now = Math.round(pts.at(-1)!)
  return (
    <div className="winchart">
      <div className="winchart-head">
        <span>Giants win probability</span>
        <b>{now}%</b>
      </div>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" y1="20" x2="100" y2="20" stroke="currentColor" strokeOpacity="0.25" strokeDasharray="1 1" strokeWidth="0.3" />
        <path d={`${path} L100 40 L0 40 z`} fill="#1d47b8" opacity="0.25" />
        <path d={path} fill="none" stroke="#2a5bd7" strokeWidth="0.8" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  )
}

const GROUP_LABEL: Record<string, string> = { passing: 'Passing', rushing: 'Rushing', receiving: 'Receiving', defensive: 'Defense', interceptions: 'Interceptions', fumbles: 'Fumbles', kickReturns: 'Kick returns', puntReturns: 'Punt returns', kicking: 'Kicking', punting: 'Punting' }

export function NflBox({ d }: { d: GameDetail }) {
  const [side, setSide] = useState<'away' | 'home'>(isNyg(d.home.id) ? 'home' : 'away')
  const groups: BoxGroup[] = d.box[side]
  const periods = Math.max(4, d.away.lines?.length ?? 0, d.home.lines?.length ?? 0)
  return (
    <div className="boxscore">
      <div className="scroll">
        <table className="lines">
          <thead>
            <tr>
              <th />
              {Array.from({ length: periods }, (_, i) => (
                <th key={i}>{quarter(i + 1)}</th>
              ))}
              <th>T</th>
            </tr>
          </thead>
          <tbody>
            {[d.away, d.home].map((t) => (
              <tr key={t.abbr} className={isNyg(t.id) ? 'me' : ''}>
                <th>{t.abbr}</th>
                {Array.from({ length: periods }, (_, i) => (
                  <td key={i}>{t.lines?.[i] ?? '–'}</td>
                ))}
                <td>
                  <b>{t.score ?? 0}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(d.box.away.length > 0 || d.box.home.length > 0) && (
        <>
          <Chips
            value={side}
            options={[
              { id: 'away', label: d.away.short || d.away.abbr },
              { id: 'home', label: d.home.short || d.home.abbr },
            ]}
            onChange={setSide}
          />
          {groups.map((g) => (
            <div key={g.name} className="scroll nfl-box">
              <table className="ptab box">
                <thead>
                  <tr>
                    <th className="tl sticky">{GROUP_LABEL[g.name] ?? g.name}</th>
                    {g.labels.map((l, i) => (
                      <th key={i}>{l}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {g.rows.map((r) => (
                    <tr key={r.id + r.name}>
                      <td className="tl sticky">{r.name}</td>
                      {r.stats.map((s, i) => (
                        <td key={i}>{s}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </>
      )}
    </div>
  )
}

export function TeamStats({ d }: { d: GameDetail }) {
  if (!d.teamStats.length) return null
  const KEEP = /^(1st Downs|3rd down|4th down|Total Yards|Yards per Play|Passing$|Comp\/Att|Rushing$|Yards per rush|Red Zone|Penalties|Turnovers|Sacks|Possession)/
  return (
    <table className="tot nfl-ts">
      <thead>
        <tr>
          <th>{d.away.abbr}</th>
          <th />
          <th>{d.home.abbr}</th>
        </tr>
      </thead>
      <tbody>
        {d.teamStats
          .filter((s) => KEEP.test(s.label))
          .map((s) => (
            <tr key={s.label}>
              <td>{s.away}</td>
              <th>{s.label}</th>
              <td>{s.home}</td>
            </tr>
          ))}
      </tbody>
    </table>
  )
}

export function ScoringSummary({ d }: { d: GameDetail }) {
  if (!d.scoring.length) return <p className="empty sm">No scoring yet.</p>
  return (
    <ul className="plays nfl-scoring">
      {d.scoring.map((p, i) => (
        <li key={i} className={(isNyg(undefined, p.team) ? 'us' : 'them') + ' sc'}>
          <span className="t">
            {quarter(p.period)} {p.clock}
          </span>
          <span>
            <b className="sc-type">{p.team} {p.type}</b> {p.text}
          </span>
          <b>
            {p.away}-{p.home}
          </b>
        </li>
      ))}
    </ul>
  )
}

/** Where the game is on: network apps, NFL+ on a phone, and Giants radio. */
const NETWORKS: [RegExp, string, string][] = [
  [/cbs/i, 'Paramount+', 'https://www.paramountplus.com/live-tv/'],
  [/fox/i, 'FOX One', 'https://www.foxone.com/'],
  [/nbc|peacock/i, 'Peacock', 'https://www.peacocktv.com/sports/nfl'],
  [/espn|abc/i, 'ESPN app', 'https://www.espn.com/watch/'],
  [/prime|amazon/i, 'Prime Video', 'https://www.amazon.com/gp/video/storefront/?contentType=sports'],
  [/nfl ?net/i, 'NFL Network', 'https://www.nfl.com/network/watch/nfl-network-live'],
  [/netflix/i, 'Netflix', 'https://www.netflix.com/'],
  [/youtube/i, 'YouTube', 'https://www.youtube.com/'],
]
export function WatchLinks({ tv }: { tv?: string }) {
  const apps = NETWORKS.filter(([re]) => re.test(tv ?? '')).map(([, n, u]) => [n, u] as const)
  return (
    <div className="watch nfl-watch">
      {tv && <span className="watch-btn">📺 {tv}</span>}
      {apps.map(([n, u]) => (
        <a key={n} className="watch-btn" href={u} target="_blank" rel="noreferrer">
          {n}
        </a>
      ))}
      <a className="watch-btn ghost" href="https://www.nfl.com/plus/" target="_blank" rel="noreferrer">
        NFL+
      </a>
      <a className="watch-btn ghost" href="https://www.audacy.com/wfan" target="_blank" rel="noreferrer">
        Radio: WFAN
      </a>
    </div>
  )
}
