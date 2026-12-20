// The Pinstripe art: Knicks Tape's night skyline and ticker-tape parade, moved
// to the Bronx. Navy sky with pinstripes, the stadium's white frieze across the
// top, light towers, the elevated 4 train, a lit diamond, and gentle ticker tape
// in white, silver and navy (Canyon of Heroes). Pure SVG, no network.
import { useMemo } from 'react'

function rand(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}

export function Bronx({ height = 150, tape = 36 }: { height?: number; tape?: number }) {
  const pieces = useMemo(() => {
    const r = rand(41)
    return Array.from({ length: tape }, (_, i) => ({
      x: r() * 400,
      y: r() * 100 - 10,
      w: 1.4 + r() * 1.6,
      h: 2 + r() * 2.6,
      rot: r() * 180,
      c: ['#ffffff', '#c4ced4', '#ffffff', '#8fa6c9'][i % 4],
      d: 11 + r() * 9,
      delay: -r() * 18,
    }))
  }, [tape])
  const towers = useMemo(() => {
    const r = rand(5)
    return Array.from({ length: 22 }, (_, i) => ({ x: i * 19 + r() * 6, h: 18 + r() * 34, w: 10 + r() * 8 }))
  }, [])
  const crowd = useMemo(() => {
    const r = rand(9)
    return Array.from({ length: 70 }, () => ({ x: r() * 400, y: 104 + r() * 10, c: r() }))
  }, [])
  // The frieze: a row of white arches hanging from the roof line.
  const arches = Array.from({ length: 21 }, (_, i) => i * 20)
  return (
    <svg className="skyline bronx" viewBox="0 0 400 150" preserveAspectRatio="xMidYMax slice" style={{ height }} aria-hidden="true">
      <defs>
        <linearGradient id="pn-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#030914" />
          <stop offset="0.6" stopColor="#0c2340" />
          <stop offset="1" stopColor="#1d3a63" />
        </linearGradient>
        <pattern id="pn-stripes" width="9" height="10" patternUnits="userSpaceOnUse">
          <rect width="0.7" height="10" fill="#ffffff" opacity="0.06" />
        </pattern>
        <radialGradient id="pn-light" cx="0.5" cy="0" r="0.8">
          <stop offset="0" stopColor="#fdf7e3" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fdf7e3" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="pn-grass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f7d3b" />
          <stop offset="1" stopColor="#174d22" />
        </linearGradient>
      </defs>
      <rect width="400" height="150" fill="url(#pn-sky)" />
      <rect width="400" height="150" fill="url(#pn-stripes)" />
      {pieces.slice(0, tape / 2).map((p, i) => (
        <rect key={`b${i}`} className="cf" x={p.x} y={p.y} width={p.w} height={p.h} rx="0.4" fill={p.c} opacity="0.3" transform={`rotate(${p.rot} ${p.x} ${p.y})`} style={{ animationDuration: `${p.d}s`, animationDelay: `${p.delay}s` }} />
      ))}
      {/* the Bronx beyond the outfield */}
      {towers.map((t, i) => (
        <g key={i}>
          <rect x={t.x} y={100 - t.h} width={t.w} height={t.h} fill="#081a31" />
          {i % 3 === 0 && <rect x={t.x + 3} y={100 - t.h + 6} width="2" height="2" fill="#f5d37a" opacity="0.7" />}
          {i % 4 === 1 && <rect x={t.x + 6} y={100 - t.h + 12} width="2" height="2" fill="#f5d37a" opacity="0.5" />}
        </g>
      ))}
      {/* the elevated 4 train */}
      <rect x="0" y="88" width="400" height="2" fill="#13294b" />
      {Array.from({ length: 14 }, (_, i) => (
        <rect key={i} x={i * 30 + 8} y="90" width="2" height="12" fill="#13294b" />
      ))}
      <g className="pn-train">
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <rect x={i * 21} y="81" width="19" height="7" rx="1.5" fill="#b8c3cf" />
            <rect x={i * 21 + 3} y="83" width="13" height="2" fill="#f5d37a" opacity="0.8" />
          </g>
        ))}
      </g>
      {/* light towers */}
      {[34, 366].map((x) => (
        <g key={x}>
          <path d={`M${x - 30} 30 L${x - 70} 150 L${x + 70} 150 L${x + 30} 30 z`} fill="url(#pn-light)" opacity="0.35" />
          <line x1={x} y1="26" x2={x} y2="104" stroke="#2a4670" strokeWidth="2" />
          <rect x={x - 14} y="20" width="28" height="8" rx="1" fill="#fdf7e3" />
        </g>
      ))}
      {/* the crowd and the frieze */}
      <path d="M0 100 L400 100 L400 116 L0 116 z" fill="#0a1d36" />
      {crowd.map((c, i) => (
        <circle key={i} cx={c.x} cy={c.y} r="1.3" fill={c.c > 0.8 ? '#ffffff' : c.c > 0.55 ? '#8fa6c9' : '#14305a'} />
      ))}
      <rect x="0" y="0" width="400" height="5" fill="#f4f6f8" />
      {arches.map((x) => (
        <path key={x} d={`M${x} 5 L${x} 13 Q${x + 10} 3 ${x + 20} 13 L${x + 20} 5 z`} fill="#f4f6f8" />
      ))}
      <rect x="0" y="12" width="400" height="1.2" fill="#f4f6f8" />
      {/* the field */}
      <path d="M0 116 L400 116 L400 150 L0 150 z" fill="url(#pn-grass)" />
      {Array.from({ length: 8 }, (_, i) => (
        <rect key={i} x={i * 50} y="116" width="25" height="34" fill="#ffffff" opacity="0.035" />
      ))}
      <path d="M200 150 L150 132 L200 120 L250 132 z" fill="#b5764a" />
      <path d="M200 147 L160 132 L200 124 L240 132 z" fill="#2f7d3b" />
      <circle cx="200" cy="133" r="3" fill="#c88757" />
      {[
        [150, 132],
        [200, 121],
        [250, 132],
      ].map(([x, y], i) => (
        <rect key={i} x={x - 1.6} y={y - 1.6} width="3.2" height="3.2" fill="#fff" transform={`rotate(45 ${x} ${y})`} />
      ))}
      <text x="200" y="111" textAnchor="middle" fontSize="7" fontWeight="800" fill="#c4ced4" letterSpacing="3" fontFamily="Barlow Condensed, system-ui">
        THE PINSTRIPE
      </text>
      {pieces.slice(tape / 2).map((p, i) => (
        <rect key={`f${i}`} className="cf" x={p.x} y={p.y} width={p.w} height={p.h} rx="0.4" fill={p.c} opacity="0.75" transform={`rotate(${p.rot} ${p.x} ${p.y})`} style={{ animationDuration: `${p.d}s`, animationDelay: `${p.delay}s` }} />
      ))}
    </svg>
  )
}

/** The Pinstripe mark: a navy pinstriped tile with a baseball, red stitches. */
export function PinstripeMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="mark">
      <defs>
        <clipPath id="pn-tile">
          <rect width="40" height="40" rx="10" />
        </clipPath>
      </defs>
      <g clipPath="url(#pn-tile)">
        <rect width="40" height="40" fill="#0c2340" />
        {[4, 9, 14, 19, 24, 29, 34].map((x) => (
          <rect key={x} x={x} y="0" width="0.9" height="40" fill="#c4ced4" opacity="0.55" />
        ))}
      </g>
      <circle cx="20" cy="21" r="11" fill="#fff" />
      <path d="M12.6 13.2c3 2.4 3.8 5.2 3.8 7.8s-.8 5.4-3.8 7.8M27.4 13.2c-3 2.4-3.8 5.2-3.8 7.8s.8 5.4 3.8 7.8" fill="none" stroke="#d50032" strokeWidth="1.1" />
      {[15.2, 17.4, 19.6, 21.8, 24, 26.2].map((y, i) => (
        <g key={i} stroke="#d50032" strokeWidth="0.8">
          <path d={`M${14.6 + Math.abs(i - 2.5) * 0.5} ${y} l1.8 -0.7`} />
          <path d={`M${25.4 - Math.abs(i - 2.5) * 0.5} ${y} l-1.8 -0.7`} />
        </g>
      ))}
    </svg>
  )
}
