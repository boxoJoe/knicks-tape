// The Handle: art, logo, team crests and the team picker every screen shares.
import { useMemo, useState, type ReactNode } from 'react'
import { DIVISIONS, NBA_TEAMS, nbaTeam, teamLogo, type NbaTeam } from '../../data/nba-teams'
import { useApp } from '../../state'
import { tap } from '../../lib/haptics'
import './nba.css'

function rand(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}

/** Masthead: an arena at night. Hardwood with the lane and the arc, rafters of all 30 teams' colors, a ball on a dribble. */
export function HandleArt({ height = 150 }: { height?: number }) {
  const banners = useMemo(() => NBA_TEAMS.map((t, i) => ({ x: 6 + i * 13.1, c: t.color, a: t.alt, h: 14 + ((i * 7) % 9) })), [])
  const crowd = useMemo(() => {
    const r = rand(11)
    return Array.from({ length: 140 }, () => ({ x: r() * 400, y: 58 + r() * 30, o: 0.15 + r() * 0.35 }))
  }, [])
  return (
    <svg className="skyline handle-art" viewBox="0 0 400 150" preserveAspectRatio="xMidYMax slice" style={{ height }} aria-hidden="true">
      <defs>
        <linearGradient id="hd-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#05070d" />
          <stop offset="0.6" stopColor="#0d1830" />
          <stop offset="1" stopColor="#16264a" />
        </linearGradient>
        <linearGradient id="hd-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7a4a22" />
          <stop offset="1" stopColor="#c98a4b" />
        </linearGradient>
        <radialGradient id="hd-light" cx="0.5" cy="0" r="0.8">
          <stop offset="0" stopColor="#fff6d8" stopOpacity="0.38" />
          <stop offset="1" stopColor="#fff6d8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="hd-ball" cx="0.35" cy="0.3" r="0.75">
          <stop offset="0" stopColor="#ffa25a" />
          <stop offset="1" stopColor="#d4501b" />
        </radialGradient>
      </defs>
      <rect width="400" height="150" fill="url(#hd-sky)" />
      {/* rafters: a banner for every team */}
      <g>
        {banners.map((b, i) => (
          <g key={i}>
            <path d={`M${b.x} 0 h9 v${b.h} l-4.5 4 l-4.5 -4 z`} fill={b.c} opacity="0.85" />
            <rect x={b.x + 1.5} y={b.h - 6} width="6" height="1.3" fill={b.a} opacity="0.8" />
          </g>
        ))}
      </g>
      {/* the stands */}
      {crowd.map((c, i) => (
        <circle key={i} cx={c.x} cy={c.y} r="1.1" fill="#9fb3d9" opacity={c.o} />
      ))}
      <rect y="86" width="400" height="6" fill="#0a0f1c" />
      <rect y="88" width="400" height="2" fill="#ee6730" opacity="0.9" />
      {/* hardwood in perspective */}
      <path d="M-40 150 L60 92 H340 L440 150 Z" fill="url(#hd-wood)" />
      <g stroke="#5c3416" strokeOpacity="0.35" strokeWidth="0.6">
        {Array.from({ length: 16 }, (_, i) => {
          const t = i / 15
          return <line key={i} x1={60 + 280 * t} y1="92" x2={-40 + 480 * t} y2="150" />
        })}
      </g>
      <g fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth="1.1">
        <path d="M150 92 L132 150 M250 92 L268 150" />
        <path d="M156 92 H244" />
        <path d="M150 112 Q200 126 250 112" strokeOpacity="0.6" />
        <path d="M88 92 Q200 168 312 92" />
      </g>
      <rect width="400" height="150" fill="url(#hd-light)" />
      {/* the handle: a dribble, low and quick */}
      <g fill="none" stroke="#ee6730" strokeLinecap="round">
        <path d="M248 70 Q262 122 276 122 Q292 122 302 82" strokeWidth="1.4" strokeDasharray="2 4" opacity="0.7" />
        <path d="M216 68 Q232 118 248 118" strokeWidth="1.2" strokeDasharray="2 4" opacity="0.4" />
      </g>
      <ellipse cx="276" cy="134" rx="10" ry="2.4" fill="#000" opacity="0.35" />
      <g className="hd-ball">
        <circle cx="304" cy="76" r="9.5" fill="url(#hd-ball)" />
        <g fill="none" stroke="#3a1606" strokeWidth="0.9">
          <path d="M294.5 76 H313.5" />
          <path d="M304 66.5 V85.5" />
          <path d="M297.5 69 Q302 76 297.5 83" />
          <path d="M310.5 69 Q306 76 310.5 83" />
        </g>
      </g>
    </svg>
  )
}

/** The switcher logo: a ball with speed lines. */
export function HandleMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="mark">
      <rect width="40" height="40" rx="10" fill="#0d1830" />
      <g stroke="#ee6730" strokeWidth="2" strokeLinecap="round" opacity="0.9">
        <path d="M4 15h7M2.5 21h8M4 27h7" />
      </g>
      <circle cx="24" cy="21" r="11" fill="#ee6730" />
      <g fill="none" stroke="#1a0b03" strokeWidth="1.3">
        <path d="M13 21h22M24 10v22" />
        <path d="M16.3 13.2Q21 21 16.3 28.8M31.7 13.2Q27 21 31.7 28.8" />
      </g>
      <rect x="2" y="34" width="36" height="2.4" rx="1.2" fill="#17408b" />
      <rect x="20" y="34" width="18" height="2.4" rx="1.2" fill="#c9082a" />
    </svg>
  )
}

/** A team's logo (ESPN), with its colors and abbreviation underneath while it loads or if it can't. */
export function Logo({ id, abbr, size = 22 }: { id?: string; abbr?: string; size?: number }) {
  const t = nbaTeam(id) ?? NBA_TEAMS.find((x) => x.abbr === abbr)
  const [bad, setBad] = useState(false)
  const ab = t?.abbr ?? abbr ?? ''
  return (
    <span className="tlogo" style={{ width: size, height: size, background: bad || !t ? (t?.color ?? '#444') : undefined, fontSize: size * 0.34 }}>
      {t && !bad ? <img src={teamLogo(t.abbr, size)} alt="" width={size} height={size} loading="lazy" onError={() => setBad(true)} /> : <b>{ab}</b>}
    </span>
  )
}

/** Is a team (or any of a game's teams) among the reader's picks? No picks = everything. */
export function usePick() {
  const { nbaPicked } = useApp()
  return useMemo(() => {
    const set = new Set(nbaPicked)
    return { all: set.size === 0, set, has: (...ids: (string | undefined)[]) => set.size === 0 || ids.some((i) => !!i && set.has(i)), ids: nbaPicked }
  }, [nbaPicked])
}

/** The bar along the top of every screen: All teams, or the picked teams; tap to change. */
export function TeamBar({ note }: { note?: ReactNode }) {
  const { nbaPicked, setNbaPicked } = useApp()
  const [open, setOpen] = useState(false)
  return (
    <>
      <div className="teambar">
        <button className={nbaPicked.length ? 'tb-chip' : 'tb-chip on'} onClick={() => { tap(); setNbaPicked([]) }} aria-pressed={!nbaPicked.length}>
          All 30 teams
        </button>
        {nbaPicked.map((id) => {
          const t = nbaTeam(id)
          return t ? (
            <button key={id} className="tb-chip on team" style={{ ['--tc' as string]: t.color }} onClick={() => setOpen(true)}>
              <Logo id={id} size={18} /> {t.short}
            </button>
          ) : null
        })}
        <button className="tb-chip pick" onClick={() => { tap(); setOpen(true) }} aria-haspopup="dialog">
          {nbaPicked.length ? 'Edit' : 'Pick teams'}
        </button>
        {note && <span className="tb-note">{note}</span>}
      </div>
      {open && <TeamPicker onClose={() => setOpen(false)} />}
    </>
  )
}

export function TeamPicker({ onClose }: { onClose: () => void }) {
  const { nbaPicked, toggleNbaTeam, setNbaPicked } = useApp()
  const byDiv = (conf: 'East' | 'West') => DIVISIONS[conf].map((d) => ({ d, teams: NBA_TEAMS.filter((t) => t.div === d).sort((a, b) => a.name.localeCompare(b.name)) }))
  const row = (t: NbaTeam) => {
    const on = nbaPicked.includes(t.id)
    return (
      <button key={t.id} className={on ? 'tp-team on' : 'tp-team'} style={{ ['--tc' as string]: t.color }} aria-pressed={on} onClick={() => { tap(); toggleNbaTeam(t.id) }}>
        <Logo id={t.id} size={26} />
        <span>
          <b>{t.short}</b>
          <small>{t.city}</small>
        </span>
        <i aria-hidden="true">{on ? '✓' : '+'}</i>
      </button>
    )
  }
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet tpick" role="dialog" aria-label="Pick teams">
        <header>
          <h2>Your teams</h2>
          <p>Pick one or more and every screen narrows to them. None picked shows the whole league.</p>
          <div className="tp-act">
            <button className="chip" onClick={() => setNbaPicked([])}>
              Clear (all teams)
            </button>
            <button className="chip on" onClick={onClose}>
              Done{nbaPicked.length ? ` · ${nbaPicked.length} picked` : ''}
            </button>
          </div>
        </header>
        {(['East', 'West'] as const).map((conf) => (
          <section key={conf}>
            <h3>{conf}ern Conference</h3>
            {byDiv(conf).map(({ d, teams }) => (
              <div key={d} className="tp-div">
                <h4>{d}</h4>
                <div className="tp-grid">{teams.map(row)}</div>
              </div>
            ))}
          </section>
        ))}
      </div>
    </>
  )
}

/** "7:30 PM" in the reader's own time. */
export const tipTime = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
export const dayName = (iso: string) => new Date(iso).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
/** YYYYMMDD -> a Date at noon that day. */
export const ymd = (d: string) => new Date(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8), 12)

/** Open a game's gamecast. */
export function openGame(id: string, setId: (id: string) => void) {
  tap()
  setId(id)
  location.hash = 'nba-game'
}
