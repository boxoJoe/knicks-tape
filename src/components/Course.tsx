// GolfGrip art: a links course at golden hour – rolling fairways, a green with
// the flag snapping in the wind, a gallery on the hill and gentle confetti in
// fairway green, flag yellow and white. Pure SVG, no network.
import { useMemo } from 'react'

function rand(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}

export function Course({ height = 150, tape = 40 }: { height?: number; tape?: number }) {
  const pieces = useMemo(() => {
    const r = rand(23)
    return Array.from({ length: tape }, (_, i) => ({
      x: r() * 400,
      y: r() * 100 - 10,
      w: 1.6 + r() * 1.4,
      h: 1.6 + r() * 2.4,
      rot: r() * 180,
      c: ['#f2c230', '#ffffff', '#7cc46b', '#f2c230'][i % 4],
      d: 10 + r() * 9,
      delay: -r() * 18,
    }))
  }, [tape])
  const gallery = useMemo(() => {
    const r = rand(7)
    return Array.from({ length: 46 }, () => ({ x: 250 + r() * 150, y: 86 + r() * 10, s: 0.6 + r() * 0.7 }))
  }, [])
  const trees = useMemo(() => {
    const r = rand(3)
    return Array.from({ length: 16 }, (_, i) => ({ x: i < 8 ? r() * 120 : 300 + r() * 100, h: 14 + r() * 16 }))
  }, [])
  return (
    <svg className="skyline course" viewBox="0 0 400 150" preserveAspectRatio="xMidYMax slice" style={{ height }} aria-hidden="true">
      <defs>
        <linearGradient id="gg-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#06231a" />
          <stop offset="0.55" stopColor="#1d5c45" />
          <stop offset="1" stopColor="#e9b949" />
        </linearGradient>
        <radialGradient id="gg-sun" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff3c4" />
          <stop offset="1" stopColor="#f2c230" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="gg-fair" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3f9a4a" />
          <stop offset="1" stopColor="#1f5f2c" />
        </linearGradient>
      </defs>
      <rect width="400" height="150" fill="url(#gg-sky)" />
      <circle cx="300" cy="78" r="46" fill="url(#gg-sun)" opacity="0.8" />
      {pieces.slice(0, tape / 2).map((p, i) => (
        <rect key={`b${i}`} className="cf" x={p.x} y={p.y} width={p.w} height={p.h} rx="0.4" fill={p.c} opacity="0.35" transform={`rotate(${p.rot} ${p.x} ${p.y})`} style={{ animationDuration: `${p.d}s`, animationDelay: `${p.delay}s` }} />
      ))}
      {/* distant hills and trees */}
      <path d="M0 98 C60 82 120 92 180 86 S300 78 400 90 L400 150 L0 150 z" fill="#123d2b" />
      {trees.map((t, i) => (
        <path key={i} d={`M${t.x} ${98 - t.h} l6 ${t.h} h-12 z`} fill="#0b2b1e" />
      ))}
      {/* gallery on the hill */}
      {gallery.map((c, i) => (
        <circle key={i} cx={c.x} cy={c.y} r={2.4 * c.s} fill={i % 5 === 0 ? '#f2c230' : '#06231a'} />
      ))}
      {/* fairway sweeping to the green */}
      <path d="M0 116 C80 100 150 112 230 104 S350 98 400 108 L400 150 L0 150 z" fill="url(#gg-fair)" />
      <path d="M20 150 C90 122 170 118 240 112 C190 126 120 136 90 150 z" fill="#58b35f" opacity="0.55" />
      {/* bunker */}
      <ellipse cx="150" cy="122" rx="20" ry="4" fill="#e8d7a8" />
      {/* the green */}
      <ellipse cx="250" cy="114" rx="48" ry="8" fill="#6cc26f" />
      <ellipse cx="250" cy="114" rx="30" ry="5" fill="#7dd27f" />
      <ellipse cx="262" cy="115" rx="2.2" ry="1" fill="#06231a" />
      {/* flagstick and flag */}
      <line x1="262" y1="115" x2="262" y2="74" stroke="#fff" strokeWidth="1.4" />
      <path className="gg-flag" d="M262 74 L284 79 L262 85 z" fill="#f2c230" />
      {/* ball on the fringe */}
      <circle cx="228" cy="117" r="2" fill="#fff" />
      <text x="70" y="140" textAnchor="middle" fontSize="9" fontWeight="800" fill="#f2c230" letterSpacing="2" fontFamily="Barlow Condensed, system-ui">GOLFGRIP</text>
      {pieces.slice(tape / 2).map((p, i) => (
        <rect key={`f${i}`} className="cf" x={p.x} y={p.y} width={p.w} height={p.h} rx="0.4" fill={p.c} opacity="0.8" transform={`rotate(${p.rot} ${p.x} ${p.y})`} style={{ animationDuration: `${p.d}s`, animationDelay: `${p.delay}s` }} />
      ))}
    </svg>
  )
}

/** GolfGrip mark: a dimpled ball on a green tile, the yellow flag, a strip of grip wrap. */
export function GripMark({ size = 40 }: { size?: number }) {
  const dimples = [
    [15, 17], [20, 15], [25, 17], [13, 22], [18, 21], [23, 21], [27, 22], [15, 27], [20, 26], [25, 27], [20, 31],
  ]
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="mark">
      <rect width="40" height="40" rx="10" fill="#0b5d3b" />
      <g stroke="#06231a" strokeWidth="1.6" opacity="0.55">
        <path d="M-2 34 L10 42" />
        <path d="M4 34 L16 42" />
        <path d="M10 34 L22 42" />
        <path d="M16 34 L28 42" />
        <path d="M22 34 L34 42" />
        <path d="M28 34 L40 42" />
      </g>
      <circle cx="20" cy="22" r="11" fill="#fff" />
      {dimples.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="1.1" fill="#cfd8d3" />
      ))}
      <line x1="31" y1="4" x2="31" y2="19" stroke="#fff" strokeWidth="1.4" />
      <path d="M31 4 L38 6.5 L31 9 z" fill="#f2c230" />
    </svg>
  )
}
