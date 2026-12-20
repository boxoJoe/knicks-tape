// Royal Blue art: Knicks Tape's skyline and ticker-tape parade, moved across the
// river. The Manhattan towers glow behind the Meadowlands, a stadium bowl sits in
// front under the lights, and royal blue, red and white tape falls over it all.
// Pure SVG, no network.
import { useMemo } from 'react'

function rand(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}

// [x, width, height, top]  top: 0 flat, 1 spire (Empire State), 2 crown (Chrysler), 3 antenna, 4 One WTC
const TOWERS: [number, number, number, number][] = [
  [8, 16, 40, 0], [22, 12, 54, 3], [34, 20, 36, 0], [52, 14, 62, 0], [64, 12, 46, 3], [74, 18, 78, 1],
  [90, 14, 50, 0], [102, 16, 62, 2], [116, 22, 38, 0], [136, 12, 56, 3], [146, 18, 70, 0], [162, 16, 44, 0],
  [176, 20, 92, 4], [194, 14, 54, 0], [206, 16, 66, 2], [220, 12, 42, 0], [230, 18, 58, 3], [246, 20, 46, 0],
  [264, 14, 52, 0], [276, 16, 40, 3], [290, 20, 34, 0],
]

export function Meadowlands({ height = 150, tape = 60 }: { height?: number; tape?: number }) {
  const pieces = useMemo(() => {
    const r = rand(19)
    return Array.from({ length: tape }, (_, i) => ({
      x: r() * 400,
      y: r() * 120 - 10,
      w: 1.8 + r() * 1.6,
      h: 1.8 + r() * 2.6,
      rot: r() * 180,
      c: ['#2a5bd7', '#ffffff', '#d4213d', '#8fb1ff'][i % 4],
      d: 9 + r() * 8,
      delay: -r() * 16,
    }))
  }, [tape])
  const windows = useMemo(() => {
    const r = rand(5)
    const out: { x: number; y: number }[] = []
    for (const [x, w, h] of TOWERS)
      for (let yy = 112 - h + 8; yy < 110; yy += 6) for (let xx = x + 3; xx < x + w - 2; xx += 5) if (r() > 0.86) out.push({ x: xx, y: yy })
    return out
  }, [])
  const crowd = useMemo(() => {
    const r = rand(3)
    return Array.from({ length: 70 }, () => ({ x: 214 + r() * 180, y: 104 + r() * 16, c: r() > 0.25 ? '#2a5bd7' : r() > 0.5 ? '#d4213d' : '#e8eefc' }))
  }, [])
  return (
    <svg className="skyline meadowlands" viewBox="0 0 400 150" preserveAspectRatio="xMidYMax slice" style={{ height }} aria-hidden="true">
      <defs>
        <linearGradient id="rb-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#030a1f" />
          <stop offset="0.6" stopColor="#0b2265" />
          <stop offset="1" stopColor="#1d47b8" />
        </linearGradient>
        <radialGradient id="rb-light" cx="0.5" cy="0" r="0.8">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="rb-turf" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1e7a3c" />
          <stop offset="1" stopColor="#0f4d24" />
        </linearGradient>
      </defs>
      <rect width="400" height="150" fill="url(#rb-sky)" />
      {pieces.slice(0, tape / 2).map((p, i) => (
        <rect key={`b${i}`} className="cf" x={p.x} y={p.y} width={p.w} height={p.h} rx="0.4" fill={p.c} opacity="0.4" transform={`rotate(${p.rot} ${p.x} ${p.y})`} style={{ animationDuration: `${p.d}s`, animationDelay: `${p.delay}s` }} />
      ))}
      {/* Manhattan across the river */}
      <g fill="#050914">
        {TOWERS.map(([x, w, h, top], i) => (
          <g key={i}>
            <rect x={x} y={112 - h} width={w} height={h} />
            {top === 1 && <path d={`M${x + w / 2 - 5} ${112 - h} h10 l-2.5 -8 h-1.2 l-1.3 -13 l-1.3 13 h-1.2 z`} />}
            {top === 2 && <path d={`M${x} ${112 - h} L${x + w / 2} ${112 - h - 18} L${x + w} ${112 - h} z`} />}
            {top === 3 && <rect x={x + w / 2 - 0.6} y={112 - h - 11} width="1.2" height="11" />}
            {top === 4 && <path d={`M${x} ${112 - h} L${x + w / 2} ${112 - h - 10} L${x + w} ${112 - h} z M${x + w / 2 - 0.6} ${112 - h - 26} h1.2 v16 h-1.2 z`} />}
          </g>
        ))}
      </g>
      {windows.map((w, i) => (
        <rect key={`w${i}`} x={w.x} y={w.y} width="1.6" height="2" fill="#9db8ff" opacity="0.5" />
      ))}
      {/* the river and the marsh */}
      <rect x="0" y="110" width="400" height="6" fill="#0a1a44" />
      {/* the stadium bowl under the lights */}
      <path d="M200 150 L210 100 Q300 86 392 100 L400 150 z" fill="#0b1a3f" />
      <path d="M214 102 Q300 90 388 102 L384 108 Q300 97 218 108 z" fill="#2a5bd7" />
      {crowd.map((c, i) => (
        <circle key={`c${i}`} cx={c.x} cy={c.y} r="1.1" fill={c.c} opacity="0.85" />
      ))}
      <path d="M226 124 Q300 116 376 124 L382 150 L220 150 z" fill="url(#rb-turf)" />
      {[240, 260, 280, 300, 320, 340, 360].map((x) => (
        <line key={x} x1={x} y1="124" x2={x + (x - 300) * 0.25} y2="150" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="0.6" />
      ))}
      <ellipse cx="300" cy="138" rx="9" ry="3" fill="#a71930" opacity="0.9" />
      {[224, 300, 376].map((x) => (
        <g key={`l${x}`}>
          <rect x={x - 0.8} y="70" width="1.6" height="30" fill="#050914" />
          <rect x={x - 6} y="66" width="12" height="5" rx="1" fill="#eef3ff" />
          <path d={`M${x - 14} 70 L${x + 14} 70 L${x + 40} 150 L${x - 40} 150 z`} fill="url(#rb-light)" opacity="0.35" />
        </g>
      ))}
      {pieces.slice(tape / 2).map((p, i) => (
        <rect key={`f${i}`} className="cf" x={p.x} y={p.y} width={p.w} height={p.h} rx="0.4" fill={p.c} opacity="0.85" transform={`rotate(${p.rot} ${p.x} ${p.y})`} style={{ animationDuration: `${p.d}s`, animationDelay: `${p.delay}s` }} />
      ))}
    </svg>
  )
}

/** App mark: royal blue tile, skyline in silhouette, a football going up through the tape. */
export function RoyalMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="mark">
      <rect width="40" height="40" rx="10" fill="#1d47b8" />
      <g fill="#050914">
        <rect x="3" y="22" width="7" height="18" />
        <rect x="11" y="15" width="6" height="25" />
        <path d="M12.5 15h3l-1.5-6z" />
        <rect x="24" y="18" width="6" height="22" />
        <rect x="31" y="24" width="6" height="16" />
      </g>
      <g transform="rotate(-35 20 17)">
        <ellipse cx="20" cy="17" rx="8" ry="4.6" fill="#a71930" stroke="#fff" strokeWidth="0.8" />
        <path d="M16.5 17h7M18 15.8v2.4M20 15.8v2.4M22 15.8v2.4" stroke="#fff" strokeWidth="0.8" />
      </g>
      <g fill="#fff">
        <rect x="6" y="5" width="1.5" height="4.5" transform="rotate(25 6 5)" />
        <rect x="33" y="7" width="1.5" height="4.5" transform="rotate(40 33 7)" />
        <rect x="4" y="13" width="1.3" height="3.6" transform="rotate(-40 4 13)" />
      </g>
      <g fill="#d4213d">
        <rect x="28" y="3" width="1.4" height="4" transform="rotate(-15 28 3)" />
        <rect x="9" y="30" width="1.4" height="4" transform="rotate(30 9 30)" />
      </g>
    </svg>
  )
}
