// Night skyline in black on deep blue with a light fall of parade confetti.
// Pure SVG so it scales to every screen and costs no network.
import { useMemo } from 'react'

// [x, width, height, top]  top: 0 flat, 1 spire (Empire State), 2 crown (Chrysler), 3 antenna
const TOWERS: [number, number, number, number][] = [
  [0, 26, 52, 0], [24, 18, 70, 3], [40, 30, 44, 0], [68, 22, 88, 0], [88, 16, 60, 3], [102, 28, 104, 1],
  [128, 20, 66, 0], [146, 24, 82, 2], [168, 34, 48, 0], [200, 18, 76, 3], [216, 26, 96, 0], [240, 22, 58, 0],
  [260, 30, 118, 1], [288, 20, 72, 0], [306, 26, 90, 2], [330, 18, 54, 0], [346, 28, 80, 3], [372, 30, 62, 0],
]

function rand(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}

export function Skyline({ height = 150, tape = 56 }: { height?: number; tape?: number }) {
  const pieces = useMemo(() => {
    const r = rand(42)
    return Array.from({ length: tape }, (_, i) => ({
      x: r() * 400,
      y: r() * 120 - 10,
      w: 1.8 + r() * 1.6,
      h: 1.8 + r() * 2.6,
      rot: r() * 180,
      c: ['#F58426', '#e9eef5', '#f7a55c', '#5aa9e6'][i % 4],
      d: 9 + r() * 8,
      delay: -r() * 16,
    }))
  }, [tape])
  const windows = useMemo(() => {
    const r = rand(7)
    const out: { x: number; y: number }[] = []
    for (const [x, w, h] of TOWERS)
      for (let yy = 150 - h + 10; yy < 146; yy += 7) for (let xx = x + 4; xx < x + w - 3; xx += 6) if (r() > 0.88) out.push({ x: xx, y: yy })
    return out
  }, [])
  return (
    <svg className="skyline" viewBox="0 0 400 150" preserveAspectRatio="xMidYMax slice" style={{ height }} aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#04101f" />
          <stop offset="0.65" stopColor="#0a2c52" />
          <stop offset="1" stopColor="#12508c" />
        </linearGradient>
      </defs>
      <rect width="400" height="150" fill="url(#sky)" />
      {pieces.slice(0, tape / 2).map((p, i) => (
        <rect key={`b${i}`} className="cf" x={p.x} y={p.y} width={p.w} height={p.h} rx="0.4" fill={p.c} opacity="0.4" transform={`rotate(${p.rot} ${p.x} ${p.y})`} style={{ animationDuration: `${p.d}s`, animationDelay: `${p.delay}s` }} />
      ))}
      <g fill="#050505">
        {TOWERS.map(([x, w, h, top], i) => (
          <g key={i}>
            <rect x={x} y={150 - h} width={w} height={h} />
            {top === 1 && <path d={`M${x + w / 2 - 6} ${150 - h} h12 l-3 -10 h-1.5 l-1.5 -16 l-1.5 16 h-1.5 z`} />}
            {top === 2 && <path d={`M${x} ${150 - h} L${x + w / 2} ${150 - h - 22} L${x + w} ${150 - h} z`} />}
            {top === 3 && <rect x={x + w / 2 - 0.75} y={150 - h - 14} width="1.5" height="14" />}
          </g>
        ))}
      </g>
      {windows.map((w, i) => (
        <rect key={`w${i}`} x={w.x} y={w.y} width="2" height="2.5" fill="#f7b267" opacity="0.5" />
      ))}
      {pieces.slice(tape / 2).map((p, i) => (
        <rect key={`f${i}`} className="cf" x={p.x} y={p.y} width={p.w} height={p.h} rx="0.4" fill={p.c} opacity="0.85" transform={`rotate(${p.rot} ${p.x} ${p.y})`} style={{ animationDuration: `${p.d}s`, animationDelay: `${p.delay}s` }} />
      ))}
    </svg>
  )
}

/** App mark: a ticker-tape parade in silhouette – towers, streamers, trophy. */
export function ParadeMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="mark">
      <rect width="40" height="40" rx="10" fill="#F58426" />
      <g fill="#050505">
        <rect x="3" y="18" width="7" height="22" />
        <rect x="11" y="10" width="6" height="30" />
        <path d="M12.5 10h3l-1.5-6z" />
        <rect x="24" y="14" width="6" height="26" />
        <rect x="31" y="20" width="6" height="20" />
        <path d="M17.5 24h5v3a2.5 2.5 0 0 1-5 0z M19.4 29h1.2v4h-1.2z M18 33h4v1.5h-4z" />
      </g>
      <g fill="#006BB6">
        <rect x="6" y="5" width="1.6" height="5" transform="rotate(25 6 5)" />
        <rect x="21" y="6" width="1.6" height="5" transform="rotate(-30 21 6)" />
        <rect x="33" y="7" width="1.6" height="5" transform="rotate(40 33 7)" />
      </g>
      <g fill="#fff">
        <rect x="27" y="4" width="1.4" height="4" transform="rotate(-15 27 4)" />
        <rect x="19" y="14" width="1.4" height="4" transform="rotate(35 19 14)" />
        <rect x="4" y="12" width="1.4" height="4" transform="rotate(-40 4 12)" />
      </g>
    </svg>
  )
}
