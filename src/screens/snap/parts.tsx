// Shared pieces for The Snap: team crests in each team's colors, the team
// picker every screen shares, the team filter, the field and the game cards.
import { useState, type ReactNode } from 'react'
import { Icon } from '../../components/Icon'
import { DIVISIONS, TEAMS, teamByAbbr, teamsIn, type SnapTeam } from '../../data/snap-teams'
import { sourceById } from '../../data/sources'
import type { GameDetail, ScoreGame, Situation } from '../../data/nfl'
import type { Story, Video } from '../../data/types'
import { gameDay, gameTime } from '../../lib/time'
import { tap } from '../../lib/haptics'
import { useApp } from '../../state'
import '../giants/giants.css'
import './snap.css'

/** A team's crest: its abbreviation on its own colors. */
export function SnapCrest({ abbr, size = 'sm' }: { abbr: string; size?: 'xs' | 'sm' | 'lg' }) {
  const t = teamByAbbr(abbr)
  return (
    <span className={`crest ${size} sn-crest`} style={t ? { background: t.color, color: '#fff', boxShadow: `inset 0 0 0 2px ${t.alt === '#ffffff' || t.alt === '#000000' ? 'rgb(255 255 255 / 0.35)' : t.alt}` } : undefined}>
      {abbr}
    </span>
  )
}

/** A small team tag (abbreviation on the team's color), for tight lists. */
export function TeamTag({ abbr }: { abbr: string }) {
  const t = teamByAbbr(abbr)
  return (
    <span className="sn-tm" style={t ? { background: t.color } : undefined}>
      {abbr}
    </span>
  )
}

// ---------- the team filter ----------
/** The teams a story is about: the team its source covers, plus any team named in it. */
export const storyTeams = (s: Pick<Story, 'sourceId' | 'title' | 'dek'>) => {
  const own = sourceById(s.sourceId).team
  const named = teamsIn(`${s.title} ${s.dek ?? ''}`)
  return own && !named.includes(own) ? [own, ...named] : named
}
export const videoTeams = (v: Pick<Video, 'sourceId' | 'title'>) => {
  const own = sourceById(v.sourceId).team
  return own ? [own] : teamsIn(v.title)
}
export const hits = (teams: string[], picked: string[]) => !picked.length || teams.some((t) => picked.includes(t))
export const gameHas = (g: { home: { abbr: string }; away: { abbr: string } }, picked: string[]) => !picked.length || picked.includes(g.home.abbr) || picked.includes(g.away.abbr)

/**
 * The team bar at the top of The Snap's screens: "All teams" or the teams the fan
 * picked, and a button to change them. Saved on the device for every screen.
 */
export function TeamBar({ note }: { note?: ReactNode }) {
  const { snapTeams, setSnapTeams } = useApp()
  const [open, setOpen] = useState(false)
  return (
    <>
      <div className="sn-teambar" role="group" aria-label="Teams">
        <button className={snapTeams.length ? 'chip' : 'chip on'} onClick={() => { tap(); setSnapTeams([]) }}>
          All 32 teams
        </button>
        {snapTeams.map((a) => (
          <button key={a} className="chip on sn-teamchip" onClick={() => setOpen(true)} aria-label={`${teamByAbbr(a)?.name ?? a}, change teams`}>
            <SnapCrest abbr={a} size="xs" /> {teamByAbbr(a)?.short ?? a}
          </button>
        ))}
        <button className="chip sn-pick" onClick={() => { tap(); setOpen(true) }}>
          <Icon name="star" size={14} /> {snapTeams.length ? 'Change' : 'Pick teams'}
        </button>
        {note && <span className="sn-note">{note}</span>}
      </div>
      {open && <TeamSheet picked={snapTeams} onDone={(v) => { setSnapTeams(v); setOpen(false) }} />}
    </>
  )
}

function TeamSheet({ picked, onDone }: { picked: string[]; onDone: (v: string[]) => void }) {
  const [sel, setSel] = useState<string[]>(picked)
  const flip = (a: string) => {
    tap()
    setSel((cur) => (cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a]))
  }
  return (
    <>
      <div className="scrim" onClick={() => onDone(sel)} />
      <div className="more-sheet sn-sheet" role="dialog" aria-label="Pick your teams">
        <div className="grabber" />
        <div className="sn-sheet-head">
          <h2 className="h2">Your teams</h2>
          <span>
            <button className="chip" onClick={() => setSel([])}>
              Clear
            </button>
            <button className="chip on" onClick={() => onDone(sel)}>
              Done
            </button>
          </span>
        </div>
        <p className="sn-sheet-note">Pick one team or several. News, video, scores, schedules and the fan crowd narrow to them. Pick none for the whole league.</p>
        <div className="sn-divs">
          {DIVISIONS.map((d) => (
            <section key={d}>
              <h3>{d}</h3>
              {TEAMS.filter((t) => t.div === d).map((t) => (
                <button key={t.abbr} className={sel.includes(t.abbr) ? 'sn-team on' : 'sn-team'} onClick={() => flip(t.abbr)} aria-pressed={sel.includes(t.abbr)}>
                  <SnapCrest abbr={t.abbr} size="xs" />
                  <span>{t.name}</span>
                  {sel.includes(t.abbr) && <Icon name="check" size={16} />}
                </button>
              ))}
            </section>
          ))}
        </div>
      </div>
    </>
  )
}

/** One team to look at, for the screens that show a single team (schedule, team page). */
export function TeamSelect({ value, onChange }: { value: string; onChange: (a: string) => void }) {
  return (
    <label className="sn-select">
      <span className="sr-only">Team</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {!value && <option value="">Pick a team…</option>}
        {DIVISIONS.map((d) => (
          <optgroup key={d} label={d}>
            {TEAMS.filter((t) => t.div === d).map((t) => (
              <option key={t.abbr} value={t.abbr}>
                {t.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  )
}

// ---------- the field and win probability, in the two teams' colors ----------
export function SnapField({ d, sit }: { d: GameDetail; sit: Situation }) {
  const x = sit.yardLine
  const homeBall = sit.possession === d.home.id
  const dir = homeBall ? -1 : 1 // the away team attacks the right end zone
  const toGain = x !== undefined && sit.distance ? Math.max(0, Math.min(100, x + dir * sit.distance)) : undefined
  const X = (v: number) => 10 + v * 0.8
  const ta = teamByAbbr(d.away.abbr)
  const th = teamByAbbr(d.home.abbr)
  return (
    <svg className="field" viewBox="0 0 100 34" role="img" aria-label={sit.downDistance ?? 'Field position'}>
      <rect x="0" y="0" width="100" height="34" rx="2" fill="#1b6e36" />
      <rect x="0" y="0" width="10" height="34" fill={ta?.color ?? '#2b2f3a'} />
      <rect x="90" y="0" width="10" height="34" fill={th?.color ?? '#2b2f3a'} />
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

/** Win probability through the game: the home team's line, in its color. */
export function SnapWin({ d }: { d: GameDetail }) {
  const pts = d.winProb
  if (pts.length < 2) return null
  const path = pts.map((v, i) => `${i ? 'L' : 'M'}${((i / (pts.length - 1)) * 100).toFixed(2)} ${(40 - v * 0.4).toFixed(2)}`).join(' ')
  const now = Math.round(pts.at(-1)!)
  const lead = now >= 50 ? d.home : d.away
  const c = teamByAbbr(lead.abbr)?.color ?? '#f5b301'
  return (
    <div className="winchart">
      <div className="winchart-head">
        <span>Win probability · higher = {d.home.abbr}</span>
        <b>
          {lead.abbr} {now >= 50 ? now : 100 - now}%
        </b>
      </div>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" y1="20" x2="100" y2="20" stroke="currentColor" strokeOpacity="0.25" strokeDasharray="1 1" strokeWidth="0.3" />
        <path d={`${path} L100 40 L0 40 z`} fill={teamByAbbr(d.home.abbr)?.color ?? '#1c6b37'} opacity="0.3" />
        <path d={path} fill="none" stroke={c} strokeWidth="0.8" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  )
}

export const quarterOf = (p: number) => (p <= 4 ? `Q${p}` : p === 5 ? 'OT' : `${p - 4}OT`)

/** A game on a scoreboard. Tap to open its gamecast. */
export function GameCard({ g, mine, onOpen }: { g: ScoreGame; mine?: boolean; onOpen: () => void }) {
  const live = g.state === 'in'
  const final = g.state === 'post'
  const line = (t: ScoreGame['home'], other: ScoreGame['home']) => (
    <div className={final && (t.score ?? 0) > (other.score ?? 0) ? 'nfl-line win' : 'nfl-line'}>
      <span className="nfl-team">
        <SnapCrest abbr={t.abbr} size="xs" />
        {t.short || t.abbr}
        {live && g.situation?.possession === t.id && <span className="poss" aria-label="has the ball" />}
        <small>{t.record}</small>
      </span>
      <span />
      <b>{g.state === 'pre' ? '' : t.score ?? 0}</b>
    </div>
  )
  return (
    <button className={`nfl-card sn-card${live ? ' live' : ''}${mine ? ' mine' : ''}`} onClick={onOpen}>
      {line(g.away, g.home)}
      {line(g.home, g.away)}
      <div className="nfl-foot">
        <span className={live ? 'live-dot' : ''}>{g.state === 'pre' ? `${gameDay(g.date)} ${gameTime(g.date)}` : g.detail}</span>
        <span className={g.situation?.redZone ? 'rz' : ''}>{live ? g.situation?.shortDownDistance ?? g.situation?.downDistance ?? '' : g.tv || (g.state === 'pre' && g.odds) || ''}</span>
      </div>
      {live && g.situation?.lastPlay && <p className="nfl-last">{g.situation.lastPlay}</p>}
      <span className="sn-open">
        Gamecast <Icon name="game" size={14} />
      </span>
    </button>
  )
}

export const teamsOf = (abbrs: string[]): SnapTeam[] => abbrs.map(teamByAbbr).filter(Boolean) as SnapTeam[]
