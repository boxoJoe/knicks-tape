// The outlines behind "Weather straining the grid": which National Weather Service zones each
// warning covers, and their shapes, thinned to what a country-wide map can show. Published as
// currents-wx.json beside currents.json, so only a reader who opens the map downloads them.
export type Ring = [number, number][]
export interface WxZone { name: string; rings: Ring[] }
export interface WxShapes { updatedAt: string; zones: Record<string, WxZone> }

export type WxKind = 'winter' | 'cold' | 'heat' | 'wind' | 'fire' | 'tropical'
export const WX_KINDS: { id: WxKind; label: string; color: string; test: RegExp }[] = [
  { id: 'tropical', label: 'Tropical', color: '#db2777', test: /hurricane|tropical/i },
  { id: 'winter', label: 'Snow and ice', color: '#2563eb', test: /winter|blizzard|ice storm/i },
  { id: 'cold', label: 'Cold', color: '#7c3aed', test: /cold|chill/i },
  { id: 'heat', label: 'Heat', color: '#dc2626', test: /heat/i },
  { id: 'fire', label: 'Fire weather', color: '#ea580c', test: /red flag|fire/i },
  { id: 'wind', label: 'High wind', color: '#0d9488', test: /wind/i },
]
export const wxKind = (event: string) => WX_KINDS.find((k) => k.test.test(event)) ?? WX_KINDS[1]

/** "https://api.weather.gov/zones/forecast/MNZ012" -> "forecast/MNZ012" */
export const zoneKey = (url: string) => url.split('/zones/')[1] ?? ''
export const zoneUrl = (key: string) => `https://api.weather.gov/zones/${key}`

/** Drops points closer than `tol` degrees to the line between their neighbors (Douglas-Peucker). */
function thin(pts: Ring, tol: number): Ring {
  const keep = new Set([0, pts.length - 1])
  const todo: [number, number][] = [[0, pts.length - 1]]
  while (todo.length) {
    const [a, b] = todo.pop()!
    const [ax, ay] = pts[a]
    const dx = pts[b][0] - ax
    const dy = pts[b][1] - ay
    const len = Math.hypot(dx, dy)
    let far = 0
    let at = -1
    for (let i = a + 1; i < b; i++) {
      const px = pts[i][0] - ax
      const py = pts[i][1] - ay
      const d = len ? Math.abs(px * dy - py * dx) / len : Math.hypot(px, py)
      if (d > far) [far, at] = [d, i]
    }
    if (far > tol) {
      keep.add(at)
      todo.push([a, at], [at, b])
    }
  }
  return pts.filter((_, i) => keep.has(i))
}

type Geometry = { type: string; coordinates?: unknown; geometries?: Geometry[] } | null
/** One zone as the Weather Service serves it, thinned: outer edges only, without islets too small to see. */
export function parseZone(json: string): WxZone | null {
  const f = JSON.parse(json) as { properties: { name: string }; geometry: Geometry }
  const outers = (g: Geometry): Ring[] =>
    !g ? [] : g.type === 'Polygon' ? [(g.coordinates as Ring[])[0]] : g.type === 'MultiPolygon' ? (g.coordinates as Ring[][]).map((p) => p[0]) : (g.geometries ?? []).flatMap(outers)
  const size = (r: Ring) => {
    const [x, y] = [r.map((p) => p[0]), r.map((p) => p[1])]
    return Math.max(...x) - Math.min(...x) + Math.max(...y) - Math.min(...y)
  }
  const all = outers(f.geometry).sort((a, b) => size(b) - size(a))
  const rings = all
    .filter((r, i) => i === 0 || size(r) > 0.08)
    .map((r) => thin(r, 0.012).map(([x, y]): [number, number] => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]))
    .filter((r) => r.length >= 4)
  return rings.length ? { name: f.properties.name, rings } : null
}

const inside = ([x, y]: [number, number], ring: Ring) => {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}
export interface Footprint { id: string; polygons: Ring[][] }
type FootprintFile = { regions: { features: { properties: { id: string }; geometry: { type: string; coordinates: unknown } }[] } }
export const footprints = (geo: FootprintFile): Footprint[] =>
  geo.regions.features.map((f) => ({ id: f.properties.id, polygons: (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as Ring[][] }))

/** The footprints that hold a real share of a zone: a sixth or more, so a zone that only brushes a border is left out. */
export function zoneIn(z: WxZone, prints: Footprint[]): string[] {
  const pts: [number, number][] = []
  for (const r of z.rings) {
    const [x, y] = [r.map((p) => p[0]), r.map((p) => p[1])]
    const [x0, x1, y0, y1] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)]
    const n = r === z.rings[0] ? 9 : 4
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const p: [number, number] = [x0 + ((i + 0.5) * (x1 - x0)) / n, y0 + ((j + 0.5) * (y1 - y0)) / n]
        if (inside(p, r)) pts.push(p)
      }
  }
  // a sliver can slip between the sample points: use its corners
  const use = pts.length ? pts : z.rings.flat()
  return prints.filter((f) => use.filter((p) => f.polygons.some((poly) => inside(p, poly[0]) && !poly.slice(1).some((h) => inside(p, h)))).length >= use.length / 6).map((f) => f.id)
}
