// Riptide's art: the logo (a wave curling back on itself, over a chart buoy's
// coral) and the live harbor scene on the front page. In the scene the water
// stands at the tide's real height against a marked piling, and the sky follows
// the sun and moon at the station.
import { useId, useLayoutEffect, useRef, useState } from 'react'

export function RiptideMark({ size = 40 }: { size?: number }) {
  return (
    <svg className="rt-mark" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="rt-m1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0c4a55" />
          <stop offset="1" stopColor="#04202a" />
        </linearGradient>
        <linearGradient id="rt-m2" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8ff0dc" />
          <stop offset="1" stopColor="#12a094" />
        </linearGradient>
        <clipPath id="rt-mc">
          <rect x="1" y="1" width="46" height="46" rx="11" />
        </clipPath>
      </defs>
      <g clipPath="url(#rt-mc)">
        <rect width="48" height="48" fill="url(#rt-m1)" />
        <circle cx="35.5" cy="13" r="5" fill="#ff7350" />
        <path d="M0 34C6 33 9 28 12 22 15.5 14.5 22 10.5 28.5 13.500c5.5 2.6 6.2 9 2.6 11.8-2.9 2.2-6.8.6-6.8-2.5 0-2 1.7-3.3 3.4-2.900C24.2 17.5 19.5 21 20 27.5 20.6 34.5 29 37.5 48 34V48H0Z" fill="url(#rt-m2)" />
        <path d="M0 40c6-3.5 11-3.5 17 0s12 3.5 18 0 9-2.8 13-1.200V48H0Z" fill="#063a44" opacity="0.85" />
        <path d="M0 40c6-3.5 11-3.5 17 0s12 3.5 18 0 9-2.8 13-1.2" fill="none" stroke="#d9fff6" strokeWidth="1.3" opacity="0.9" />
      </g>
    </svg>
  )
}

/** The moon as it looks tonight. phase: 0 new, 0.5 full. */
export function Moon({ phase, size = 28 }: { phase: number; size?: number }) {
  const r = 10
  const wax = phase < 0.5
  // the lit limb is a half circle; the terminator is half an ellipse that narrows toward the quarters
  const k = Math.cos(2 * Math.PI * phase)
  const rx = Math.abs(k) * r
  const lit = `M12 2A${r} ${r} 0 0 ${wax ? 1 : 0} 12 22A${rx.toFixed(2)} ${r} 0 0 ${wax === k > 0 ? 0 : 1} 12 2Z`
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="rt-moon">
      <circle cx="12" cy="12" r={r} fill="#1b3540" />
      <path d={lit} fill="#f3ecd2" />
      <circle cx="12" cy="12" r={r} fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="0.8" />
    </svg>
  )
}

const SKY: [number, string, string, string][] = [
  // sun altitude, top, middle, horizon
  [-18, '#020b18', '#06202f', '#0d3340'],
  [-8, '#08203c', '#274a66', '#8a6a72'],
  [-1, '#1c4a72', '#d98a6a', '#ffc37a'],
  [6, '#3f8fc0', '#a9d3dd', '#ffe2b0'],
  [20, '#2f86c4', '#7dbfe0', '#d6eef2'],
]
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
const mix = (a: string, b: string, k: number) => {
  const [x, y] = [hex(a), hex(b)]
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(' ')})`
}
function skyAt(alt: number): [string, string, string] {
  if (alt <= SKY[0][0]) return [SKY[0][1], SKY[0][2], SKY[0][3]]
  for (let i = 1; i < SKY.length; i++)
    if (alt <= SKY[i][0]) {
      const k = (alt - SKY[i - 1][0]) / (SKY[i][0] - SKY[i - 1][0])
      return [mix(SKY[i - 1][1], SKY[i][1], k), mix(SKY[i - 1][2], SKY[i][2], k), mix(SKY[i - 1][3], SKY[i][3], k)]
    }
  const l = SKY[SKY.length - 1]
  return [l[1], l[2], l[3]]
}

const STARS = Array.from({ length: 80 }, (_, i) => ({ x: ((i * 137.5) % 1400) - 600, y: 6 + ((i * 61.8) % 118), r: 0.5 + ((i * 7) % 5) / 5, d: (i % 7) * 0.6 }))
const wave = (y: number, amp: number, len: number) => {
  const from = Math.ceil(800 / len) + 2
  let d = `M-${len * from} ${y}`
  for (let x = -len * from; x < 800 + len * 2; x += len) d += `q${len / 4} ${-amp} ${len / 2} 0t${len / 2} 0`
  return `${d}V420H-${len * from}Z`
}

export interface SceneProps {
  /** Water height, and the lowest and highest of the month for scale (feet). */
  level: number
  lo: number
  hi: number
  /** Last high: the piling is still wet up to here. */
  wet: number
  nextV: number
  nextLabel: string
  rising: boolean
  sunAlt: number
  sunX: number
  moon: { up: boolean; x: number; alt: number; phase: number }
  ticks: { v: number; label: string }[]
  /** Forecast wave height (feet), to set how choppy the water looks. */
  chop: number
}
const TOP = 118
const BOTTOM = 268

export function HarborScene(p: SceneProps) {
  const id = useId().replace(/[^\w]/g, '')
  // The drawing keeps its full height and shows as much shoreline as the screen is wide.
  const ref = useRef<SVGSVGElement>(null)
  const [wide, setWide] = useState(480)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => el.clientHeight && setWide(Math.min(1500, Math.max(400, (330 * el.clientWidth) / el.clientHeight)))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const Y = (v: number) => BOTTOM - ((v - p.lo) / (p.hi - p.lo || 1)) * (BOTTOM - TOP)
  const [a, b, c] = skyAt(p.sunAlt)
  const night = Math.max(0, Math.min(1, (-p.sunAlt - 4) / 8))
  const y = Y(p.level)
  const amp = 3.5 + Math.min(7, p.chop * 1.4)
  const deep = night > 0.5
  return (
    <svg ref={ref} className="rt-scene" viewBox={`${800 - wide} 0 ${wide} 330`} preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="0.45" stopColor={b} />
          <stop offset="0.72" stopColor={c} />
        </linearGradient>
        <linearGradient id={`${id}w`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={deep ? '#0f6a72' : '#19a79c'} />
          <stop offset="0.4" stopColor={deep ? '#073f4c' : '#0b6f78'} />
          <stop offset="1" stopColor="#042430" />
        </linearGradient>
        <radialGradient id={`${id}g`}>
          <stop offset="0" stopColor="#fff3cf" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ffd98a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}p`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5a4331" />
          <stop offset="0.35" stopColor="#a07c5b" />
          <stop offset="1" stopColor="#3b2b20" />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#fff2c2" stopOpacity="0.7" />
          <stop offset="1" stopColor="#fff2c2" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="-800" width="1600" height="330" fill={`url(#${id}s)`} />
      {night > 0 && (
        <g opacity={night}>
          {STARS.map((s, i) => (
            <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" className="rt-star" style={{ animationDelay: `${s.d}s` }} />
          ))}
        </g>
      )}
      {p.sunAlt > -4 && (
        <g transform={`translate(${p.sunX} ${Math.max(26, 118 - p.sunAlt * 2.2)})`}>
          <circle r="62" fill={`url(#${id}g)`} />
          <circle r="15" fill="#fff4d2" />
        </g>
      )}
      {p.moon.up && p.sunAlt < 4 && (
        <g transform={`translate(${p.moon.x + 10} ${Math.max(wide < 900 ? 58 : 14, 98 - p.moon.alt * 1.5)})`} opacity={0.4 + 0.6 * night}>
          <Moon phase={p.moon.phase} size={34} />
        </g>
      )}
      {/* far shore and its light */}
      {['', 'scale(-1 1)'].map((t) => (
        <path key={t} transform={t || undefined} d="M0 128c60-10 108-6 150-12s78-14 130-9 70 14 130 12 96-13 150-10 60 11 120 9 80-5 120-3v40H0Z" fill={deep ? '#061c26' : '#2c5f6b'} opacity={deep ? 0.95 : 0.55} />
      ))}
      {/* clear of the station name and reading: farther out on the open Duo, left out on a phone */}
      {wide >= 570 && <g transform={`translate(${wide < 900 ? 500 : 292} 0)`}>
        {night > 0.3 && <path className="rt-beam" d="M0 82 260 58V106Z" fill={`url(#${id}b)`} />}
        <path d="M-6 118-4 86H4L6 118Z" fill={deep ? '#c9d3d3' : '#f7f3ea'} />
        <path d="M-5.2 106-4.6 97H4.600L5.2 106Z" fill="#e2573a" />
        <rect x="-4" y="78" width="8" height="8" rx="1" fill={night > 0.3 ? '#fff2c2' : '#33505a'} />
        <path d="M-5.5 78 0 72 5.5 78Z" fill="#e2573a" />
      </g>}
      {/* back swell */}
      <g className="rt-w3" opacity="0.55">
        <path d={wave(y - 7, amp * 0.8, 170)} fill={`url(#${id}w)`} />
      </g>
      {/* the piling, with its tide staff */}
      <g transform="translate(646 0)">
        <rect x="0" y="66" width="46" height="270" rx="5" fill={`url(#${id}p)`} />
        <rect x="-3" y="60" width="52" height="11" rx="4" fill="#cfd8d5" />
        <rect x="0" y={Math.min(Y(p.wet), y)} width="46" height={Math.max(0, 336 - Math.min(Y(p.wet), y))} fill="#10221f" opacity="0.5" />
        <rect x="10" y="80" width="26" height="250" fill="#f6f3e8" />
        {p.ticks.map((t) => (
          <g key={t.v}>
            <rect x="10" y={Y(t.v) - 0.9} width={12} height="1.8" fill="#12313a" />
            <text x="34" y={Y(t.v) + 4.2} textAnchor="end" fontSize="12" fontWeight="800" fill="#12313a">
              {t.label}
            </text>
          </g>
        ))}
      </g>
      {/* a bell buoy riding the water */}
      <g transform={`translate(562 ${y})`}>
        <g className="rt-buoy">
          <path d="M-13 4h26l-4-8H-9Z" fill="#c43d22" />
          <path d="M-7-4-3-26H3L7-4Z" fill="none" stroke="#ff7350" strokeWidth="2.4" />
          <circle cy="-29" r="3.2" fill={night > 0.3 ? '#ffe9a8' : '#ff7350'} className={night > 0.3 ? 'rt-blink' : undefined} />
        </g>
      </g>
      {/* water in front */}
      <g className="rt-w2" opacity="0.82">
        <path d={wave(y, amp, 130)} fill={`url(#${id}w)`} />
      </g>
      <g className="rt-w1" opacity="0.6">
        <path d={wave(y + 12, amp * 1.15, 210)} fill={deep ? '#052d38' : '#07525c'} />
      </g>
      {/* where the next turn will leave the water */}
      <g transform={`translate(646 ${Y(p.nextV)})`}>
        <path d="M-52 0H46" stroke="#ff7350" strokeWidth="2.2" strokeDasharray="5 4" />
        <text x="-56" y="4.5" textAnchor="end" fontSize="13" fontWeight="800" fill="#fff" className="rt-shadow">
          {p.nextLabel}
        </text>
      </g>
      {/* which way it's going */}
      <g transform={`translate(669 ${y + 34})`} className={p.rising ? 'rt-dir up' : 'rt-dir down'}>
        <path d={p.rising ? 'M-9 6 0-4 9 6M-9 16 0 6 9 16' : 'M-9-4 0 6 9-4M-9 6 0 16 9 6'} fill="none" stroke="#eafff9" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  )
}
