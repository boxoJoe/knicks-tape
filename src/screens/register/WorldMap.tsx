// World map (Natural Earth projection, drawn once at build time into
// register-world.json, loaded only when The Register opens a map).
import { useEffect, useState } from 'react'

type World = { w: number; h: number; top: number; paths: Record<string, string> }
let cached: World | null = null

const R = Math.PI / 180
const S = 1000 / (2 * 0.8707 * Math.PI)
/** Same projection the paths were drawn with (scripts: Natural Earth I). */
export function project(lon: number, lat: number, top: number): [number, number] {
  const l = lon * R
  const p = lat * R
  const p2 = p * p
  const p4 = p2 * p2
  const x = l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)))
  const y = p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)))
  return [x * S + 500, -y * S - top]
}

export interface MapDot {
  id: string
  lat: number
  lon: number
  r: number
  color: string
  title: string
}

export function WorldMap({ fills, dots = [], onPick, picked, label }: { fills: Record<string, string>; dots?: MapDot[]; onPick?: (country: string) => void; picked?: string | null; label: string }) {
  const [world, setWorld] = useState<World | null>(cached)
  useEffect(() => {
    if (cached) return
    import('../../data/register-world.json').then((m) => {
      cached = m.default as unknown as World
      setWorld(cached)
    })
  }, [])
  if (!world) return <div className="reg-map loading" aria-label={label} />
  return (
    <svg className="reg-map" viewBox={`0 0 ${world.w} ${world.h}`} role="img" aria-label={label}>
      <rect width={world.w} height={world.h} className="sea" />
      {Object.entries(world.paths).map(([name, d]) => (
        <path key={name} d={d} className={picked === name ? 'land on' : 'land'} style={fills[name] ? { fill: fills[name] } : undefined} onClick={onPick ? () => onPick(name) : undefined}>
          <title>{name}</title>
        </path>
      ))}
      {dots.map((d) => {
        const [x, y] = project(d.lon, d.lat, world.top)
        return (
          <circle key={d.id} cx={x} cy={y} r={d.r} fill={d.color} className="dot">
            <title>{d.title}</title>
          </circle>
        )
      })}
    </svg>
  )
}
