// The Snap art: a night game seen from behind the end zone. The field runs away
// under four light towers, the stands are filled in all 32 teams' colors, and
// gold and white confetti drifts down. Pure SVG, no network.
import { useMemo } from 'react'
import { TEAMS } from '../data/snap-teams'

function rand(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}

export function SnapStadium({ height = 150, tape = 48 }: { height?: number; tape?: number }) {
  const pieces = useMemo(() => {
    const r = rand(41)
    return Array.from({ length: tape }, (_, i) => ({
      x: r() * 400,
      y: r() * 110 - 10,
      w: 1.6 + r() * 1.6,
      h: 1.6 + r() * 2.4,
      rot: r() * 180,
      c: ['#f5b301', '#ffffff', '#f5b301', '#9fe3b5'][i % 4],
      d: 9 + r() * 8,
      delay: -r() * 16,
    }))
  }, [tape])
  // The stands: two tiers of fans, each seat in one of the 32 teams' colors.
  const crowd = useMemo(() => {
    const r = rand(7)
    const out: { x: number; y: number; c: string }[] = []
    for (let i = 0; i < 260; i++) {
      const tier = r() > 0.5
      const y = tier ? 78 + r() * 12 : 94 + r() * 10
      const t = TEAMS[Math.floor(r() * TEAMS.length)]
      out.push({ x: r() * 400, y, c: r() > 0.35 ? t.color : t.alt })
    }
    return out
  }, [])
  // Yard lines in perspective: the vanishing point sits above the middle of the field.
  const lines = useMemo(() => {
    const out: { y: number; x1: number; x2: number; n?: number }[] = []
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      const y = 150 - Math.pow(t, 0.62) * 40
      const half = 210 - t * 120
      out.push({ y, x1: 200 - half, x2: 200 + half, n: i > 0 && i < 10 ? (i <= 5 ? i * 10 : (10 - i) * 10) : undefined })
    }
    return out
  }, [])
  return (
    <svg className="skyline snap-stadium" viewBox="0 0 400 150" preserveAspectRatio="xMidYMax slice" style={{ height }} aria-hidden="true">
      <defs>
        <linearGradient id="sn-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#05070d" />
          <stop offset="0.7" stopColor="#0d1a2b" />
          <stop offset="1" stopColor="#163a2a" />
        </linearGradient>
        <radialGradient id="sn-light" cx="0.5" cy="0" r="0.9">
          <stop offset="0" stopColor="#fff6d8" stopOpacity="0.6" />
          <stop offset="1" stopColor="#fff6d8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sn-turf" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1c6b37" />
          <stop offset="1" stopColor="#0d4421" />
        </linearGradient>
      </defs>
      <rect width="400" height="150" fill="url(#sn-sky)" />
      {pieces.slice(0, tape / 2).map((p, i) => (
        <rect key={`b${i}`} className="cf" x={p.x} y={p.y} width={p.w} height={p.h} rx="0.4" fill={p.c} opacity="0.35" transform={`rotate(${p.rot} ${p.x} ${p.y})`} style={{ animationDuration: `${p.d}s`, animationDelay: `${p.delay}s` }} />
      ))}
      {/* the bowl */}
      <path d="M0 74 Q200 58 400 74 L400 112 L0 112 z" fill="#0a111c" />
      {crowd.map((c, i) => (
        <rect key={`c${i}`} x={c.x} y={c.y} width="1.8" height="1.8" rx="0.5" fill={c.c} opacity="0.85" />
      ))}
      <path d="M0 92 Q200 80 400 92 L400 94 Q200 82 0 94 z" fill="#f5b301" opacity="0.7" />
      {/* the field */}
      <path d={`M${lines[10].x1} ${lines[10].y} L${lines[10].x2} ${lines[10].y} L410 150 L-10 150 z`} fill="url(#sn-turf)" />
      {lines.map((l, i) => (
        <line key={i} x1={l.x1} y1={l.y} x2={l.x2} y2={l.y} stroke="#ffffff" strokeOpacity={i === 5 ? 0.7 : 0.35} strokeWidth={i === 5 ? 0.9 : 0.6} />
      ))}
      <line x1={lines[10].x1} y1={lines[10].y} x2="-10" y2="150" stroke="#fff" strokeOpacity="0.5" strokeWidth="0.7" />
      <line x1={lines[10].x2} y1={lines[10].y} x2="410" y2="150" stroke="#fff" strokeOpacity="0.5" strokeWidth="0.7" />
      {/* the ball, spotted on the line of scrimmage */}
      <g transform={`translate(200 ${lines[4].y - 2})`}>
        <ellipse rx="6" ry="3.4" fill="#7a3b12" stroke="#f5b301" strokeWidth="0.5" />
        <path d="M-2.4 -0.2h4.8M-1.4 -1v1.6M0 -1v1.6M1.4 -1v1.6" stroke="#fff" strokeWidth="0.5" />
      </g>
      {/* light towers */}
      {[30, 130, 270, 370].map((x) => (
        <g key={`l${x}`}>
          <rect x={x - 0.8} y="30" width="1.6" height="44" fill="#05070d" />
          <rect x={x - 7} y="25" width="14" height="6" rx="1" fill="#fff6d8" />
          <path d={`M${x - 16} 30 L${x + 16} 30 L${x + 46} 150 L${x - 46} 150 z`} fill="url(#sn-light)" opacity="0.3" />
        </g>
      ))}
      {pieces.slice(tape / 2).map((p, i) => (
        <rect key={`f${i}`} className="cf" x={p.x} y={p.y} width={p.w} height={p.h} rx="0.4" fill={p.c} opacity="0.85" transform={`rotate(${p.rot} ${p.x} ${p.y})`} style={{ animationDuration: `${p.d}s`, animationDelay: `${p.delay}s` }} />
      ))}
    </svg>
  )
}

/** App mark: a black tile, a gold football coming off the snap, white motion lines. */
export function SnapMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="mark">
      <rect width="40" height="40" rx="10" fill="#0b0f17" />
      <rect x="0" y="29" width="40" height="11" rx="0" fill="#1c6b37" />
      <path d="M0 29h40" stroke="#fff" strokeWidth="1" strokeOpacity="0.8" />
      <g transform="rotate(-30 22 18)">
        <ellipse cx="22" cy="18" rx="9.5" ry="5.4" fill="#f5b301" />
        <path d="M17.5 18h9M19.2 16.5v3M21.4 16.5v3M23.6 16.5v3" stroke="#0b0f17" strokeWidth="1" strokeLinecap="round" />
      </g>
      <g stroke="#fff" strokeWidth="1.6" strokeLinecap="round">
        <path d="M5 23l5-2.6" />
        <path d="M4 17.5l5-0.8" />
        <path d="M6.5 12l4.4 1.4" />
      </g>
    </svg>
  )
}
