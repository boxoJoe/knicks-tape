// The Handle: art, logo, team crests and the team picker every screen shares.
import { useMemo, useState, type ReactNode } from 'react'
import { DIVISIONS, NBA_TEAMS, nbaTeam, teamLogo, type NbaTeam } from '../../data/nba-teams'
import { useApp } from '../../state'
import { tap } from '../../lib/haptics'
import './nba.css'

function rand(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}

/**
 * Masthead: courtside at night. A big ball on the bounce, the hoop behind it, a
 * full house and a light ribbon in all 30 teams' colors. Drawn wide and anchored
 * right, so a phone shows the ball and hoop and the unfolded screen the whole bowl.
 */
export function HandleArt({ height = 150 }: { height?: number }) {
  const crowd = useMemo(() => {
    const r = rand(23)
    const tint = ['#8fa6d6', '#c9d5f0', '#5f78b0', '#ee6730', '#d8b48c', '#c9082a']
    // Rows of fans follow the bowl: higher at the sides, dimmer toward the top.
    return Array.from({ length: 11 }, (_, row) =>
      Array.from({ length: 96 }, (_, i) => {
        const x = i * 8.4 + r() * 5
        const dip = ((x - 600) / 600) ** 2 * (26 - row * 1.4)
        return { x, y: 12 + row * 4.7 - dip + r() * 1.6, r: 1 + row * 0.07, c: tint[Math.floor(r() ** 1.6 * tint.length)], o: (0.12 + row * 0.05) * (0.5 + r() * 0.8) }
      }),
    ).flat()
  }, [])
  const flashes = useMemo(() => {
    const r = rand(5)
    return Array.from({ length: 14 }, () => ({ x: 20 + r() * 760, y: 14 + r() * 40, d: 2.5 + r() * 4, at: -r() * 6 }))
  }, [])
  return (
    <svg className="skyline handle-art" viewBox="0 0 800 110" preserveAspectRatio="xMaxYMax slice" style={{ height }} aria-hidden="true">
      <defs>
        <linearGradient id="hd-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#03050b" />
          <stop offset="1" stopColor="#142650" />
        </linearGradient>
        <linearGradient id="hd-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6d3d18" />
          <stop offset="1" stopColor="#d9964f" />
        </linearGradient>
        <linearGradient id="hd-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#dfe9ff" stopOpacity="0.34" />
          <stop offset="1" stopColor="#dfe9ff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="hd-dark" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#03050b" stopOpacity="0.85" />
          <stop offset="0.72" stopColor="#03050b" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="hd-glow">
          <stop offset="0" stopColor="#ffe2b8" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ffe2b8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="hd-ball" cx="0.36" cy="0.26" r="0.82">
          <stop offset="0" stopColor="#ffc48a" />
          <stop offset="0.35" stopColor="#f47a34" />
          <stop offset="0.8" stopColor="#b9410f" />
          <stop offset="1" stopColor="#5e1d05" />
        </radialGradient>
        <clipPath id="hd-round">
          <circle r="23" />
        </clipPath>
      </defs>
      <rect width="800" height="110" fill="url(#hd-sky)" />
      {crowd.map((c, i) => (
        <circle key={i} cx={c.x} cy={c.y} r={c.r} fill={c.c} opacity={c.o} />
      ))}
      {flashes.map((f, i) => (
        <circle key={i} className="hd-flash" cx={f.x} cy={f.y} r="1.5" fill="#fff" style={{ animationDuration: `${f.d}s`, animationDelay: `${f.at}s` }} />
      ))}
      {[90, 270, 450, 560, 680].map((x, i) => (
        <path key={x} d={`M${x - 3} 0 h6 L${x + 46 + i * 4} 82 h-90 z`} fill="url(#hd-beam)" />
      ))}
      {/* the light ribbon: every team's color */}
      <rect y="64" width="800" height="12" fill="#060a14" />
      {NBA_TEAMS.map((t, i) => (
        <g key={t.id}>
          <rect x={(i * 800) / 30} y="67" width={800 / 30 - 1.5} height="4" fill={t.color} />
          <rect x={(i * 800) / 30} y="67" width={800 / 30 - 1.5} height="1.1" fill="#fff" opacity="0.4" />
        </g>
      ))}
      {/* hardwood, polished enough to hold the lights */}
      <rect y="76" width="800" height="34" fill="url(#hd-wood)" />
      <g stroke="#4a260c" strokeOpacity="0.4" strokeWidth="0.6">
        {Array.from({ length: 41 }, (_, i) => (
          <line key={i} x1={600 + (i - 20) * 26} y1="76" x2={600 + (i - 20) * 62} y2="110" />
        ))}
      </g>
      <path d="M572 76 H628 L664 110 H536 Z" fill="#17408b" opacity="0.88" />
      <g fill="none" stroke="#fff" strokeOpacity="0.9" strokeWidth="1.3">
        <path d="M0 76.7 H800" />
        <path d="M572 76 L536 110 M628 76 L664 110" />
        <path d="M478 76 Q452 98 410 110 M722 76 Q748 98 790 110" />
      </g>
      <ellipse cx="600" cy="84" rx="60" ry="7" fill="url(#hd-glow)" opacity="0.5" />
      {/* the hoop */}
      <path d="M594 48 h12 l3 28 h-18 z" fill="#0a1020" />
      <rect x="569" y="16" width="62" height="37" rx="1.5" fill="#cfe0ff" fillOpacity="0.2" stroke="#fff" strokeWidth="1.8" />
      <rect x="588" y="31" width="24" height="16" fill="none" stroke="#fff" strokeWidth="1.4" />
      <rect x="569" y="52" width="62" height="2.6" rx="1" fill="#c9082a" />
      <g fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth="0.8">
        <path d="M588 49 L593 67 M593.5 50.5 L589.8 58 M593.5 50.5 L598 67 M600 51 L592 63 M600 51 L608 63 M606.5 50.5 L602 67 M606.5 50.5 L610.2 58 M612 49 L607 67" />
        <path d="M591 58 Q600 61.5 609 58 M592.6 65 Q600 68 607.4 65" />
      </g>
      <ellipse cx="600" cy="48.5" rx="12.5" ry="2.7" fill="none" stroke="#ff6a2a" strokeWidth="2.2" />
      <rect width="800" height="110" fill="url(#hd-dark)" />
      {/* the handle: one hard dribble */}
      <path d="M640 60 Q664 66 676 98 Q684 70 702 62" fill="none" stroke="#ffb27a" strokeWidth="2" strokeLinecap="round" strokeDasharray="1 5" opacity="0.85" />
      <ellipse className="hd-shadow" cx="716" cy="103" rx="21" ry="3.6" fill="#1c0a02" opacity="0.6" />
      <g transform="translate(716 74)">
        <g className="hd-ball">
          <circle r="23" fill="url(#hd-ball)" />
          <g clipPath="url(#hd-round)" fill="none" stroke="#2a0d02" strokeWidth="1.5" transform="rotate(-24)">
            <path d="M-23 0 Q0 7 23 0 M0 -23 Q7 0 0 23" />
            <path d="M-17 -20 Q-3 0 -15 21 M17 -20 Q12 0 18 18" />
          </g>
          <path d="M-20.5 -7 A21.7 21.7 0 0 1 3 -21.5" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.4" strokeLinecap="round" />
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
