// UFCTape art: an octagon cage under arena lights, with red, gold and white
// tape falling like a title-fight celebration. Pure SVG, no network.
import { useMemo } from 'react'

function rand(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}

// Regular octagon points around (cx, cy), flattened vertically for perspective.
const oct = (cx: number, cy: number, r: number, squash = 1) =>
  Array.from({ length: 8 }, (_, i) => {
    const a = Math.PI / 8 + (i * Math.PI) / 4
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a) * squash).toFixed(1)}`
  }).join(' ')

export function Arena({ height = 150, tape = 56 }: { height?: number; tape?: number }) {
  const pieces = useMemo(() => {
    const r = rand(11)
    return Array.from({ length: tape }, (_, i) => ({
      x: r() * 400,
      y: r() * 110 - 10,
      w: 1.8 + r() * 1.6,
      h: 1.8 + r() * 2.6,
      rot: r() * 180,
      c: ['#d20a0a', '#ffffff', '#e8b43a', '#d20a0a'][i % 4],
      d: 9 + r() * 8,
      delay: -r() * 16,
    }))
  }, [tape])
  const crowd = useMemo(() => {
    const r = rand(5)
    return Array.from({ length: 70 }, () => ({ x: r() * 400, y: 92 + r() * 22, s: 0.6 + r() * 0.9 }))
  }, [])
  return (
    <svg className="skyline arena" viewBox="0 0 400 150" preserveAspectRatio="xMidYMax slice" style={{ height }} aria-hidden="true">
      <defs>
        <linearGradient id="ufc-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#050505" />
          <stop offset="0.65" stopColor="#3a0505" />
          <stop offset="1" stopColor="#d20a0a" />
        </linearGradient>
        <radialGradient id="ufc-spot" cx="0.5" cy="0" r="0.9">
          <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="400" height="150" fill="url(#ufc-sky)" />
      <path d="M150 0 L110 150 L290 150 L250 0 z" fill="url(#ufc-spot)" />
      <path d="M60 0 L20 150 L120 150 z" fill="url(#ufc-spot)" opacity="0.4" />
      <path d="M340 0 L280 150 L380 150 z" fill="url(#ufc-spot)" opacity="0.4" />
      {pieces.slice(0, tape / 2).map((p, i) => (
        <rect key={`b${i}`} className="cf" x={p.x} y={p.y} width={p.w} height={p.h} rx="0.4" fill={p.c} opacity="0.4" transform={`rotate(${p.rot} ${p.x} ${p.y})`} style={{ animationDuration: `${p.d}s`, animationDelay: `${p.delay}s` }} />
      ))}
      {crowd.map((c, i) => (
        <circle key={i} cx={c.x} cy={c.y} r={3.2 * c.s} fill="#050505" />
      ))}
      <rect x="0" y="112" width="400" height="38" fill="#050505" />
      {/* the cage */}
      <polygon points={oct(200, 128, 120, 0.22)} fill="#151515" stroke="#3a3a3a" strokeWidth="1" />
      <polygon points={oct(200, 128, 92, 0.22)} fill="#1d1d1d" />
      <polygon points={oct(200, 104, 120, 0.22)} fill="none" stroke="#9a9a9a" strokeWidth="1.2" />
      {Array.from({ length: 8 }, (_, i) => {
        const a = Math.PI / 8 + (i * Math.PI) / 4
        const x = 200 + 120 * Math.cos(a)
        const y = 128 + 120 * Math.sin(a) * 0.22
        return <line key={i} x1={x} y1={y} x2={x} y2={y - 24} stroke="#bdbdbd" strokeWidth="1.6" />
      })}
      <polygon points={oct(200, 116, 120, 0.22)} fill="none" stroke="#6a6a6a" strokeWidth="0.6" strokeDasharray="2 2" />
      <text x="200" y="133" textAnchor="middle" fontSize="9" fontWeight="800" fill="#d20a0a" letterSpacing="2" fontFamily="Barlow Condensed, system-ui">UFC TAPE</text>
      {pieces.slice(tape / 2).map((p, i) => (
        <rect key={`f${i}`} className="cf" x={p.x} y={p.y} width={p.w} height={p.h} rx="0.4" fill={p.c} opacity="0.85" transform={`rotate(${p.rot} ${p.x} ${p.y})`} style={{ animationDuration: `${p.d}s`, animationDelay: `${p.delay}s` }} />
      ))}
    </svg>
  )
}

/** UFCTape mark: a red octagon with a gold belt plate and falling tape. */
export function OctagonMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="mark">
      <rect width="40" height="40" rx="10" fill="#d20a0a" />
      <polygon points={oct(20, 21, 15)} fill="#050505" />
      <polygon points={oct(20, 21, 11.5)} fill="none" stroke="#fff" strokeWidth="1" opacity="0.6" />
      <rect x="9" y="18" width="22" height="7" rx="2" fill="#e8b43a" />
      <circle cx="20" cy="21.5" r="4.6" fill="#e8b43a" stroke="#050505" strokeWidth="1" />
      <circle cx="20" cy="21.5" r="2" fill="#d20a0a" />
      <g fill="#fff">
        <rect x="6" y="4" width="1.5" height="4.5" transform="rotate(25 6 4)" />
        <rect x="31" y="5" width="1.5" height="4.5" transform="rotate(-30 31 5)" />
      </g>
      <g fill="#e8b43a">
        <rect x="20" y="2.5" width="1.4" height="4" transform="rotate(40 20 2.5)" />
        <rect x="34" y="30" width="1.4" height="4" transform="rotate(-20 34 30)" />
      </g>
    </svg>
  )
}
