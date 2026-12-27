// The live grid map. A real map underneath (OpenFreeMap's OpenStreetMap tiles),
// the transmission network from Open Infrastructure Map on top of it, and over
// both the state of each grid: footprints colored by stress, price or demand,
// priced hubs and zones, derated nuclear units, weather warnings. Zooming into
// a footprint opens its diagnosis: what is straining it and where.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { GeoJSONSource, Map as MlMap, Marker, StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { ISOS, isoById, PLANNING_REGIONS, type IsoId } from '../../data/currents'
import geo from '../../data/currents-geo.json'
import { lineBetween, lineNear, nearest, plain, placeName, routeOf, sameStart, shortName, type Atlas, type Facility, type LngLat } from '../../data/currents-atlas'
import { priceColor, pricePoint, reactorSite, STATE_CENTER, STRESS_COLOR, STRESS_WORD } from '../../data/currents-grid'
import { useApp } from '../../state'
import { handoff, loadFullAtlas } from '../../data/planning-state'
import { ExtLink } from '../register/parts'
import { Diagnosis, StressBadge, useDiagnosis } from './Diagnosis'
import { FacilityCard, FUEL_COLOR, kindOf, MapSearch, titleOf, type LiveItem } from './Facility'
import { ComingPlants } from './ComingPlants'
import { InView, useInView, viewOf, type View } from './InView'
import { PlannedLayer } from './PlannedLayer'
import { fmtClock, fmtDay, fmtGW, fmtPrice, fmtShadow, nowValue, valueAt } from './parts'

type Mode = 'stress' | 'price' | 'load'
const MODES: { id: Mode; label: string }[] = [
  { id: 'stress', label: 'Stress' },
  { id: 'price', label: 'Price' },
  { id: 'load', label: 'Load vs forecast' },
]
type Feature = { type: 'Feature'; properties: { id: string; c: [number, number]; bbox?: [number, number, number, number]; region?: string }; geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: number[][][] | number[][][][] } }
const REGIONS = (geo as unknown as { regions: { features: Feature[] } }).regions.features
/** Small footprints packed together in the Northeast: move their labels apart. */
const LABEL_NUDGE: Record<string, [number, number]> = { ISONE: [34, 4], NYISO: [-26, -20] }
const isIso = (id: string): id is IsoId => ISOS.some((i) => i.id === id)

const missColor = (m?: number) => (m === undefined ? '#64748b' : m >= 8 ? '#dc2626' : m >= 4 ? '#ea580c' : m >= 1.5 ? '#ca8a04' : m > -1.5 ? '#16a34a' : m > -4 ? '#0891b2' : '#1d4ed8')

function inRing(pt: [number, number], ring: number[][]) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
/** Which footprint a point is in. */
function regionAt(pt: [number, number]): string | null {
  for (const f of REGIONS) {
    const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as number[][][][]
    if (polys.some((p) => inRing(pt, p[0]) && !p.slice(1).some((h) => inRing(pt, h)))) return f.properties.id
  }
  return null
}

const VOLT: [number, string][] = [[0, '#7A7A85'], [10, '#6E97B8'], [25, '#55B555'], [52, '#B59F10'], [132, '#B55D00'], [220, '#C73030'], [310, '#B54EB2'], [550, '#00C1CF']]
const voltColor = ['step', ['to-number', ['coalesce', ['get', 'voltage'], 0]], VOLT[0][1], ...VOLT.slice(1).flatMap(([v, c]) => [v, c])] as unknown as string
const PLANT_COLOR = ['match', ['coalesce', ['get', 'source'], ''], 'nuclear', '#a78bfa', 'coal', '#78716c', 'gas', '#f97316', 'oil', '#f97316', 'hydro', '#3b82f6', 'wind', '#22d3ee', 'solar', '#facc15', 'battery', '#ec4899', '#84cc16'] as unknown as string

/** What a tap on the map found: a title, the facts on file for it, and where they come from. */
interface Hit {
  title: string
  sub?: string
  rows?: [string, string][]
  link?: { href: string; label: string }
  /** Substations of the atlas it was placed at, so its card can be opened. */
  at?: number[]
}
type Props = Record<string, string | number | boolean | null | undefined>
const kv = (v: unknown) => {
  // OpenStreetMap gives volts, the tiles may already give kilovolts
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? `${(n >= 1000 ? n / 1000 : n).toLocaleString(undefined, { maximumFractionDigits: 1 })} kV` : String(v)
}
const PROP_LABEL: Record<string, string> = { operator: 'Operator', owner: 'Owner', voltage: 'Voltage', voltage_2: 'Second voltage', voltage_3: 'Third voltage', circuits: 'Circuits', cables: 'Conductors', wires: 'Bundle', frequency: 'Frequency', location: 'Runs', line: 'Line type', construction: 'Under construction', ref: 'Reference', name_en: 'English name', start_date: 'In service since', output: 'Capacity', source: 'Fuel', method: 'Technology', substation: 'Substation type', dc: 'Direct current', length: 'Length', wikidata: 'Wikidata', wikipedia: 'Wikipedia', repd_id: 'REPD id', gem_id: 'Global Energy Monitor id' }
const PROP_SKIP = /^(name|osm_id|id|gid|tunnel|layer|url|area|label_|is_node|class|type$|z_order|way_area)/
/** Every fact the map tiles carry for a line, substation or plant, in plain words. */
function describe(kind: 'line' | 'sub' | 'plant', p: Props): Hit {
  const rows: [string, string][] = []
  for (const [k, raw] of Object.entries(p)) {
    if (raw === null || raw === undefined || raw === '' || raw === false || PROP_SKIP.test(k)) continue
    const v = /^voltage/.test(k) ? kv(raw) : k === 'output' ? `${Math.round(Number(raw)).toLocaleString()} MW` : k === 'frequency' ? `${raw} Hz` : k === 'location' ? (String(raw) === 'underground' || String(raw) === 'underwater' ? String(raw) : 'overhead') : k === 'length' && Number(raw) > 0 ? `${(Number(raw) / 1000).toFixed(1)} km` : raw === true ? 'yes' : String(raw)
    rows.push([PROP_LABEL[k] ?? k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()), v])
  }
  const order = Object.keys(PROP_LABEL)
  const rank = (label: string) => {
    const i = order.findIndex((k) => PROP_LABEL[k] === label)
    return i < 0 ? 99 : i
  }
  rows.sort((a, b) => rank(a[0]) - rank(b[0]))
  const id = Number(p.osm_id ?? p.id)
  const link = Number.isFinite(id) && id !== 0 ? { href: `https://www.openstreetmap.org/${id < 0 ? 'relation' : kind === 'line' ? 'way' : 'node'}/${Math.abs(id)}`, label: 'Open in OpenStreetMap' } : undefined
  const fallback = kind === 'line' ? (p.location === 'underground' ? 'Underground cable' : 'Transmission line') : kind === 'sub' ? 'Substation' : 'Power plant'
  return { title: String(p.name ?? p.ref ?? fallback), sub: kind === 'line' ? `Transmission line${p.voltage ? `, ${kv(p.voltage)}` : ''}` : kind === 'sub' ? 'Substation' : `Power plant${p.source ? `, ${p.source}` : ''}`, rows: rows.length ? rows : [['On file', 'Only its route is mapped: no voltage, owner or name has been recorded.']], link: kind === 'line' ? link : undefined }
}

/** Our own layers, added over whichever base style loaded. */
function addGridLayers(map: MlMap, dark: boolean, lines: boolean) {
  if (!map.getSource('regions')) map.addSource('regions', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
  if (!map.getSource('oim'))
    map.addSource('oim', { type: 'vector', tiles: ['https://openinframap.org/map/power/{z}/{x}/{y}.pbf'], maxzoom: 17, attribution: '<a href="https://openinframap.org/copyright">Open Infrastructure Map</a>' })
  const vis = lines ? 'visible' : 'none'
  const add = (l: Parameters<MlMap['addLayer']>[0]) => {
    if (!map.getLayer(l.id)) map.addLayer(l)
  }
  // footprints fade as you zoom in, so the map and the network underneath take over
  add({ id: 'region-fill', type: 'fill', source: 'regions', paint: { 'fill-color': ['get', 'fill'], 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 3, ['get', 'opacity'], 6, ['*', ['get', 'opacity'], 0.45], 8, ['*', ['get', 'opacity'], 0.18]] } })
  add({ id: 'region-line', type: 'line', source: 'regions', paint: { 'line-color': ['case', ['get', 'on'], dark ? '#ffffff' : '#0b1220', ['get', 'stroke']], 'line-width': ['case', ['get', 'on'], 2.6, 1.1], 'line-opacity': 0.9 } })
  add({ id: 'oim-line', type: 'line', source: 'oim', 'source-layer': 'power_line', minzoom: 4, layout: { visibility: vis, 'line-cap': 'round' }, paint: { 'line-color': voltColor, 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.5, 7, ['case', ['>', ['to-number', ['coalesce', ['get', 'voltage'], 0]], 300], 1.8, 1], 11, ['case', ['>', ['to-number', ['coalesce', ['get', 'voltage'], 0]], 300], 3.5, 2]], 'line-opacity': 0.85 } })
  add({ id: 'oim-sub', type: 'circle', source: 'oim', 'source-layer': 'power_substation_point', minzoom: 6, layout: { visibility: vis }, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 1.5, 11, 5], 'circle-color': dark ? '#e2e8f0' : '#1e293b', 'circle-stroke-color': dark ? '#0b1220' : '#ffffff', 'circle-stroke-width': 1 } })
  if (!map.getSource('limits')) map.addSource('limits', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
  add({ id: 'limits-halo', type: 'line', source: 'limits', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-cap': 'round' }, paint: { 'line-color': ['match', ['get', 'kind'], 'c', '#ef4444', '#f59e0b'], 'line-width': 11, 'line-opacity': 0.28 } })
  add({ id: 'limits-line', type: 'line', source: 'limits', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-cap': 'round' }, paint: { 'line-color': ['match', ['get', 'kind'], 'c', '#ef4444', '#f59e0b'], 'line-width': 3.2, 'line-dasharray': ['match', ['get', 'kind'], 'c', ['literal', [1, 0]], ['literal', [1.2, 1.6]]] } })
  add({ id: 'limits-pt', type: 'circle', source: 'limits', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 6, 'circle-color': ['match', ['get', 'kind'], 'c', '#ef4444', '#f59e0b'], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.6 } })
  // the facility picked from search or a tap: a glow under its route, a ring round its ends
  if (!map.getSource('picked')) map.addSource('picked', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
  add({ id: 'picked-glow', type: 'line', source: 'picked', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#22d3ee', 'line-width': 13, 'line-opacity': 0.42, 'line-blur': 3 } })
  add({ id: 'picked-line', type: 'line', source: 'picked', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': dark ? '#ecfeff' : '#0e7490', 'line-width': 3.4 } })
  add({ id: 'picked-pt', type: 'circle', source: 'picked', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': ['case', ['get', 'main'], 11, 7], 'circle-color': '#22d3ee', 'circle-opacity': ['case', ['get', 'main'], 0.3, 0.9], 'circle-stroke-color': dark ? '#ecfeff' : '#0e7490', 'circle-stroke-width': 2.6 } })
  add({ id: 'oim-plant', type: 'circle', source: 'oim', 'source-layer': 'power_plant_point', minzoom: 5, layout: { visibility: vis }, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, ['interpolate', ['linear'], ['to-number', ['coalesce', ['get', 'output'], 0]], 0, 1, 500, 2.5, 3000, 5], 10, ['interpolate', ['linear'], ['to-number', ['coalesce', ['get', 'output'], 0]], 0, 3, 500, 7, 3000, 13]], 'circle-color': PLANT_COLOR, 'circle-opacity': 0.85, 'circle-stroke-color': dark ? '#0b1220' : '#ffffff', 'circle-stroke-width': 0.8 } })
}

const BARE = (dark: boolean): StyleSpecification => ({ version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': dark ? '#0b1220' : '#e6ecf2' } }] })
const isDark = () => document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)

export default function GridMapScreen({ go }: { go: (r: string) => void }) {
  const { cur, setIsoPick } = useApp()
  const diag = useDiagnosis()
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const lib = useRef<typeof import('maplibre-gl') | null>(null)
  const markers = useRef<Marker[]>([])
  const [ready, setReady] = useState(0)
  const [mode, setMode] = useState<Mode>('stress')
  const [lines, setLines] = useState(true)
  const [focus, setFocus] = useState<string | null>(null)
  const [base, setBase] = useState<'loading' | 'map' | 'bare'>('loading')
  const [hit, setHit] = useState<Hit | null>(null)
  const say = (title: string) => setHit({ title })
  const [atlas, setAtlas] = useState<Atlas | null>(null)
  const [atlasFailed, setAtlasFailed] = useState(false)
  const atlasRef = useRef(atlas)
  atlasRef.current = atlas
  const [facility, setFacility] = useState<Facility | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const col = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let alive = true
    loadFullAtlas().then((a) => alive && setAtlas(a), () => alive && setAtlasFailed(true))
    return () => {
      alive = false
    }
  }, [])
  const [limitsOn, setLimitsOn] = useState(true)
  // widescreen: the map takes the whole window, its controls float on it, and a card opens beside it (or beneath, upright)
  const [wide, setWide] = useState(false)
  const [side, setSide] = useState(false)
  const [keyOn, setKeyOn] = useState(false)
  // what's in my view: the stretch of map on screen, once it is close enough to list
  const [view, setView] = useState<View | null>(null)
  const [listing, setListing] = useState(false)
  const found = useInView(atlas, view)
  useEffect(() => {
    if (!wide) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !(e.target instanceof HTMLInputElement) && setWide(false)
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [wide])
  const picked = useRef<Facility | null>(null)
  const listTop = useRef(0)
  const drawn = useRef<unknown[]>([])
  const focusRef = useRef(focus)
  focusRef.current = focus

  // ----- what each footprint shows in each mode -----
  const facts = useMemo(() => {
    const out: Record<string, { fill: string; value: string; sub: string }> = {}
    for (const i of ISOS) {
      const s = cur.isos[i.id]
      const load = nowValue(s?.load?.actual)
      const t = s?.load?.actual.at(-1)?.t
      const fc = t ? valueAt(s?.load?.dayAhead?.length ? s.load.dayAhead : s?.load?.latest, t) : undefined
      const miss = load && fc ? ((load - fc) / fc) * 100 : undefined
      const price = s?.prices[0]?.rt
      const d = diag[i.id]
      const none = !s || (!s.prices.length && !s.load?.actual.length && !s.mix?.rows.length)
      out[i.id] =
        mode === 'stress'
          ? { fill: none ? '#64748b' : STRESS_COLOR[d.score], value: none ? '' : d.lead ? d.lead.label : 'Normal', sub: none ? 'no data yet' : d.lead ? d.lead.value : fmtGW(load) }
          : mode === 'price'
            ? { fill: priceColor(price), value: fmtPrice(price), sub: s?.prices[0]?.label ?? '' }
            : { fill: missColor(miss), value: miss !== undefined ? `${miss >= 0 ? '+' : '−'}${Math.abs(miss).toFixed(1)}%` : '—', sub: fmtGW(load) }
    }
    return out
  }, [cur, diag, mode])

  // ----- the map itself, once -----
  useEffect(() => {
    let dead = false
    let map: MlMap | null = null
    ;(async () => {
      const ml = await import('maplibre-gl')
      if (dead || !box.current) return
      lib.current = ml
      const dark = isDark()
      map = new ml.Map({ container: box.current, style: BARE(dark), center: [-96, 38.5], zoom: 3.1, minZoom: 1.5, maxZoom: 14, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, cooperativeGestures: false })
      map.touchZoomRotate.disableRotation()
      map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right')
      mapRef.current = map
      const fit = () => map!.fitBounds([[-124.8, 24.5], [-66.9, 49.4]], { padding: 14, duration: 0 })
      map.on('load', () => {
        addGridLayers(map!, dark, true)
        fit()
        setReady((n) => n + 1)
      })
      map.on('click', 'region-fill', (e) => {
        const id = e.features?.[0]?.properties?.id as string | undefined
        // close in, a tap is for what is under the finger, not for the whole footprint
        if (id && map!.getZoom() < 4.6) pick(id, true)
      })
      // one tap handler with a finger-sized target: limits first, then plants, substations and lines
      map.on('click', (e) => {
        const layers = ['limits-pt', 'limits-line', 'limits-coming', 'limits-planned-pt', 'limits-planned-line', 'oim-plant', 'oim-sub', 'oim-line'].filter((id) => map!.getLayer(id))
        if (!layers.length) return
        const box: [[number, number], [number, number]] = [[e.point.x - 9, e.point.y - 9], [e.point.x + 9, e.point.y + 9]]
        const found = map!.queryRenderedFeatures(box, { layers })
        const f = layers.map((id) => found.find((x) => x.layer.id === id)).find(Boolean)
        if (!f) return
        const p = (f.properties ?? {}) as Props
        if (f.layer.id.startsWith('limits')) return setHit(JSON.parse(String(p.hit)) as Hit)
        // the atlas knows more than the map tile does: open its card when it has this facility
        const kind = f.layer.id === 'oim-line' ? 'line' : f.layer.id === 'oim-sub' ? 'sub' : 'plant'
        const fallback = () => setHit(describe(kind, p))
        const a = atlasRef.current
        if (!a) return fallback()
        const at: LngLat = [e.lngLat.lng, e.lngLat.lat]
        // how far a fingertip reaches at this zoom, in miles
        const reach = Math.max(0.15, (69.17 * 360 * 14) / (512 * 2 ** map!.getZoom()))
        if (kind === 'line') {
          const v = Number(p.voltage) || 0
          setHit({ title: 'Finding this line…' })
          lineNear(a, at, reach, v >= 1000 ? v / 1000 : v || undefined).then((l) => (l ? open(l, false) : fallback()), fallback)
          return
        }
        const near = nearest<Facility>(kind === 'sub' ? a.subs : a.plants, at, reach + 1.5, 6)
        const same = near.find((x) => p.name && plain(x.x.name) === plain(String(p.name))) ?? (p.name ? near.find((x) => x.x.osm.startsWith('eia:') && sameStart(x.x.name, String(p.name))) : near.find((x) => x.d < reach))
        if (same) open(same.x, false)
        else fallback()
      })
      const z = () => {
        const el = box.current?.parentElement
        if (!el || !map) return
        el.dataset.z = map.getZoom() >= 4.6 ? 'near' : 'far'
      }
      map.on('zoom', z)
      z()
      // zooming into a footprint opens it; zooming back out to the country closes it
      map.on('moveend', () => {
        if (!map) return
        const zoom = map.getZoom()
        const b = map.getBounds()
        setView(viewOf([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]))
        if (zoom >= 4.8) {
          const c = map.getCenter()
          const id = regionAt([c.lng, c.lat])
          if (id && id !== focusRef.current) setFocus(id)
        } else if (zoom < 3.6 && focusRef.current) setFocus(null)
      })
      // the real map underneath: OpenStreetMap vector tiles from OpenFreeMap
      try {
        const r = await fetch(`https://tiles.openfreemap.org/styles/${dark ? 'dark' : 'positron'}`, { signal: AbortSignal.timeout(9000) })
        if (!r.ok) throw new Error(String(r.status))
        const style = (await r.json()) as StyleSpecification
        if (dead) return
        map.once('styledata', () => {
          addGridLayers(map!, dark, true)
          setReady((n) => n + 1)
          setBase('map')
        })
        map.setStyle(style)
      } catch {
        if (!dead) setBase('bare')
      }
    })()
    return () => {
      dead = true
      markers.current.forEach((m) => m.remove())
      markers.current = []
      map?.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Moves the map once the page has laid itself out: in widescreen a card opening beside it changes its size. */
  const settled = (move: (m: MlMap) => void) =>
    setTimeout(() => {
      mapRef.current?.resize()
      if (mapRef.current) move(mapRef.current)
    }, 60)
  /** Show a facility: draw it, open its card and, when it came from a list, go to it. */
  function open(f: Facility, fly = true) {
    setHit(null)
    setFacility(f)
    mark(f, fly)
    // side by side, the card starts from its top; stacked, the search box and map stay in view with the card beneath
    if (card.current) {
      if (!facility) listTop.current = card.current.scrollTop
      card.current.scrollTop = 0
    }
    if (fly) requestAnimationFrame(() => col.current?.scrollIntoView({ block: 'start' }))
  }
  /** Light a facility up on the map. */
  function mark(f: Facility, fly: boolean) {
    const map = mapRef.current
    const point = (at: LngLat, main: boolean) => ({ type: 'Feature', properties: { main }, geometry: { type: 'Point', coordinates: at } })
    const draw = (features: unknown[]) => (map?.getSource('picked') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features } as unknown as Parameters<GeoJSONSource['setData']>[0])
    const ends = f.kind === 'line' ? f.ends.flatMap((e) => (atlasRef.current ? [point(atlasRef.current.subs[e].at, false)] : [])) : []
    drawn.current = f.kind === 'line' ? ends : [point(f.at, true)]
    draw(drawn.current)
    if (f.kind !== 'line') {
      if (fly) settled((m) => m.flyTo({ center: f.at, zoom: Math.max(m.getZoom(), 11), duration: 900 }))
    } else
      routeOf(f).then((parts) => {
        if (picked.current !== f) return
        drawn.current = [...parts.map((c) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c } })), ...ends]
        draw(drawn.current)
        const all = parts.flat()
        if (!fly || !all.length) return
        const [x, y] = [all.map((c) => c[0]), all.map((c) => c[1])]
        settled((m) => m.fitBounds([[Math.min(...x), Math.min(...y)], [Math.max(...x), Math.max(...y)]], { padding: 46, duration: 900, maxZoom: 12 }))
      }, () => {})
    picked.current = f
  }
  const close = () => {
    setFacility(null)
    unmark()
    // back to the list where it was left
    if (listing) requestAnimationFrame(() => card.current && (card.current.scrollTop = listTop.current))
  }
  const unmark = () => {
    picked.current = null
    drawn.current = []
    ;(mapRef.current?.getSource('picked') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: [] })
  }
  // arriving from search: open the facility asked for, and go to it again once the street map has loaded and reset the view
  const [asked] = useState(() => {
    const { facility: f, reactor } = handoff
    delete handoff.facility
    delete handoff.reactor
    return { f, reactor }
  })
  useEffect(() => {
    if (!atlas || !ready || (!asked.f && !asked.reactor)) return
    const site = asked.reactor ? reactorSite(asked.reactor) : undefined
    const list: Facility[] = asked.f?.kind === 'sub' ? atlas.subs : asked.f?.kind === 'line' ? atlas.lines : atlas.plants
    const f = asked.f ? list.find((x) => x.osm === asked.f!.osm && x.name === asked.f!.name) : site && nearest(atlas.plants.filter((p) => p.fuel === 'nuclear'), site, 8)[0]?.x
    if (!f) return say(`${asked.f?.name ?? asked.reactor} is not on the map`)
    const t = setTimeout(() => {
      // unless something else has been picked meanwhile
      if (!picked.current || picked.current === f) open(f)
    }, base === 'loading' ? 0 : 700)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atlas, ready > 0, base])
  // a new base style drops every layer's data, so put the picked facility back
  useEffect(() => {
    if (drawn.current.length) (mapRef.current?.getSource('picked') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: drawn.current } as unknown as Parameters<GeoJSONSource['setData']>[0])
  }, [ready])

  function pick(id: string, fly: boolean) {
    setFocus(id)
    if (isIso(id)) setIsoPick(id)
    const f = REGIONS.find((x) => x.properties.id === id)
    const b = f?.properties.bbox
    if (fly && b && mapRef.current) mapRef.current.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 28, duration: 700, maxZoom: 7 })
  }
  const home = () => {
    setFocus(null)
    mapRef.current?.fitBounds([[-124.8, 24.5], [-66.9, 49.4]], { padding: 14, duration: 600 })
  }

  /** Goes in to about 20 miles across, where nearly everywhere reads as a list. */
  const closer = () => {
    const m = mapRef.current
    if (m) m.easeTo({ zoom: view ? m.getZoom() + Math.max(0.6, Math.log2(view.miles / 20)) : Math.max(m.getZoom() + 1, 10), duration: 700 })
  }
  const list = () => {
    setHit(null)
    if (facility) close()
    if (listing && !facility) {
      unmark()
      return setListing(false)
    }
    // too much on screen to read as a list: go in closer first
    if (found.crowded) closer()
    setListing(true)
    if (!wide) requestAnimationFrame(() => col.current?.scrollIntoView({ block: 'start' }))
  }
  const widen = () => {
    setWide(!wide)
    setSide(false)
    // showing the whole country: show it at the new size; closer in, stay on the same spot
    if (mapRef.current && mapRef.current.getZoom() < 4.6 && !focus) settled((m) => m.fitBounds([[-124.8, 24.5], [-66.9, 49.4]], { padding: 14, duration: 500 }))
  }

  // ----- footprints -----
  useEffect(() => {
    const map = mapRef.current
    const src = map?.getSource('regions') as GeoJSONSource | undefined
    if (!src) return
    src.setData({
      type: 'FeatureCollection',
      features: REGIONS.map((f) => {
        const market = isIso(f.properties.id)
        return { ...f, properties: { id: f.properties.id, fill: market ? facts[f.properties.id].fill : '#94a3b8', opacity: market ? 0.62 : 0.16, stroke: market ? isoById(f.properties.id)!.color : '#94a3b8', on: focus === f.properties.id } }
      }),
    } as unknown as Parameters<GeoJSONSource['setData']>[0])
  }, [facts, focus, ready])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    for (const id of ['oim-line', 'oim-sub', 'oim-plant']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', lines ? 'visible' : 'none')
  }, [lines, ready])

  // ----- markers: footprint labels far out; hubs, zones, reactors and weather close in -----
  useEffect(() => {
    const map = mapRef.current
    const ml = lib.current
    if (!map || !ml) return
    markers.current.forEach((m) => m.remove())
    markers.current = []
    const put = (lngLat: [number, number], cls: string, html: string, onClick?: () => void, offset?: [number, number]) => {
      const el = document.createElement(onClick ? 'button' : 'div')
      el.className = `cur-mk ${cls}`
      el.innerHTML = html
      if (onClick) el.addEventListener('click', (e) => (e.stopPropagation(), onClick()))
      markers.current.push(new ml.Marker({ element: el, offset }).setLngLat(lngLat).addTo(map))
    }
    const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)
    for (const f of REGIONS) {
      const id = f.properties.id
      if (isIso(id)) put(f.properties.c, 'far region', `<b>${isoById(id)!.short}</b>${facts[id].value ? `<span>${esc(facts[id].value)}</span>` : ''}<small>${esc(facts[id].sub)}</small>`, () => pick(id, true), LABEL_NUDGE[id])
      else put(f.properties.c, 'far region nm', `<b>${id}</b><small>non-market</small>`, () => pick(id, true))
    }
    for (const i of ISOS) {
      const s = cur.isos[i.id]
      if (!s) continue
      const ref = s.prices[0]?.rt
      for (const p of s.prices) {
        const at = pricePoint(i.id, p)
        if (!at || !Number.isFinite(p.rt)) continue
        const d = ref !== undefined ? p.rt! - ref : 0
const daTxt = p.da !== undefined && Number.isFinite(p.da) ? `<em>DA ${fmtPrice(p.da).replace(/\.\d\d$/, '')}</em>` : ''
        put(at, `near price${daTxt ? ' da' : ''}`, `<i style="background:${priceColor(p.rt)}"></i><b>${fmtPrice(p.rt)}</b>${daTxt}<small>${esc(p.label.replace(/ (hub|zone)$/i, ''))}</small>`, () =>
          setHit({
            title: `${i.short} ${p.label}`,
            sub: p.at ? `Prices as of ${fmtClock(p.at)}` : undefined,
            rows: [
              ['Real-time', `${fmtPrice(p.rt)} per MWh`],
              ...(p.da !== undefined && Number.isFinite(p.da) ? ([['Day-ahead, this hour', `${fmtPrice(p.da)} per MWh`], ['Real time against day-ahead', `${p.rt! - p.da >= 0 ? '+' : '−'}$${Math.abs(p.rt! - p.da).toFixed(2)}`]] as [string, string][]) : []),
              ...(Math.abs(d) >= 0.5 ? ([[`Against ${s.prices[0].label}`, `${d > 0 ? '+' : '−'}$${Math.abs(d).toFixed(2)}`]] as [string, string][]) : []),
              ...(p.congestion !== undefined && Number.isFinite(p.congestion) ? ([['Congestion part', fmtPrice(p.congestion)]] as [string, string][]) : []),
            ],
          }),
        )
      }
    }
    for (const r of cur.reactors) {
      if (r.power >= 90) continue
      const at = reactorSite(r.unit)
      if (at) put(at, `near nuke ${r.power === 0 ? 'off' : ''}`, `☢<b>${r.power}%</b>`, () => say(`${r.unit}: ${r.power}% power${r.prior !== undefined && r.prior !== r.power ? ` (was ${r.prior}%)` : ''}, NRC ${cur.reactorDate ?? ''}`))
    }
    const wx = new Map<string, string[]>()
    for (const a of cur.alerts) for (const st of a.states) wx.set(st, [...(wx.get(st) ?? []), a.event])
    for (const [st, events] of wx) {
      const at = STATE_CENTER[st]
      const uniq = [...new Set(events)]
      if (at) put([at[0], at[1] + 0.5], `near wx ${uniq.some((e) => /warning/i.test(e)) ? 'warn' : ''}`, `⚠<small>${esc(uniq[0])}${uniq.length > 1 ? ` +${uniq.length - 1}` : ''}</small>`, () => say(`${st}: ${uniq.join(', ')} (National Weather Service)`))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur, facts, ready])

  // ----- constraints and transmission outages, placed by the substations their names mention -----
  const placed = useMemo(() => {
    const out: { kind: 'c' | 'o'; pts: LngLat[]; hit: Hit; live: LiveItem }[] = []
    if (!atlas) return out
    const nowIso = new Date().toISOString()
    for (const i of ISOS) {
      const s = cur.isos[i.id]
      if (!s) continue
      const where = (at: NonNullable<ReturnType<typeof placeName>>): [string, string][] => [['Placed at', `${at.subs.map((x) => shortName(x.name)).join(' and ')}${at.guess ? ' (read from a shortened station code)' : ''}`]]
      const when = (t: string) => fmtDay(t, { month: 'short', day: 'numeric', hour: 'numeric' })
      for (const c of [...s.constraints].filter((x) => Math.abs(x.shadow) >= 0.01).sort((a, z) => Math.abs(z.shadow) - Math.abs(a.shadow)).slice(0, 60)) {
        const at = placeName(atlas, c.name, i.id)
        if (!at) continue
        const sub = `${i.short} binding constraint, ${c.market === 'RT' ? 'real-time' : 'day-ahead'}`
        out.push({
          kind: 'c', pts: at.pts,
          live: { kind: 'c', iso: i.id, name: c.name, value: fmtShadow(Math.abs(c.shadow)), note: [sub, c.contingency ? `for loss of ${c.contingency}` : '', c.at ? `as of ${fmtClock(c.at)}` : ''].filter(Boolean).join(' · '), subs: at.subs.map((x) => x.i), guess: at.guess },
          hit: { title: c.name, sub, rows: [['Shadow price', `${fmtShadow(c.shadow)} per MWh`], ...(c.contingency ? ([['For loss of', c.contingency]] as [string, string][]) : []), ...(c.at ? ([['As of', fmtClock(c.at)]] as [string, string][]) : []), ...(c.hours ? ([['Hours binding today', String(c.hours)]] as [string, string][]) : []), ...where(at), ['Source', s.constraintSource ?? i.short]], at: at.subs.map((x) => x.i) },
        })
      }
      for (const o of s.outages.filter((x) => (!x.start || x.start <= nowIso) && (!x.end || x.end >= nowIso)).slice(0, 400)) {
        const at = placeName(atlas, o.name, i.id, o.kv)
        if (!at) continue
        out.push({
          kind: 'o', pts: at.pts,
          live: { kind: 'o', iso: i.id, name: o.name, value: o.kind, note: [o.start ? `out since ${when(o.start)}` : '', o.end ? `due back ${when(o.end)}` : ''].filter(Boolean).join(' · '), subs: at.subs.map((x) => x.i), guess: at.guess },
          hit: { title: o.name, sub: `${i.short} transmission outage`, rows: [['Equipment', o.kind || '—'], ...(o.kv ? ([['Voltage', `${o.kv} kV`]] as [string, string][]) : []), ...(o.start ? ([['Out since', when(o.start)]] as [string, string][]) : []), ...(o.end ? ([['Due back', when(o.end)]] as [string, string][]) : []), ...(o.owner ? ([['Owner', o.owner]] as [string, string][]) : []), ...where(at)], at: at.subs.map((x) => x.i) },
        })
      }
    }
    return out
  }, [cur, atlas])
  const live = useMemo(() => placed.map((x) => x.live), [placed])
  useEffect(() => {
    const map = mapRef.current
    const src = map?.getSource('limits') as GeoJSONSource | undefined
    if (!src) return
    src.setData({
      type: 'FeatureCollection',
      features: (limitsOn ? placed : []).map((x) => ({ type: 'Feature', properties: { kind: x.kind, hit: JSON.stringify(x.hit) }, geometry: x.pts.length === 2 ? { type: 'LineString', coordinates: x.pts } : { type: 'Point', coordinates: x.pts[0] } })),
    } as unknown as Parameters<GeoJSONSource['setData']>[0])
  }, [placed, limitsOn, ready])

  const iso = focus && isIso(focus) ? focus : null
  const region = focus && !iso ? PLANNING_REGIONS.find((r) => r.id === focus) : undefined
  const has = (id: IsoId) => {
    const s = cur.isos[id]
    return !!s && (s.prices.length > 0 || !!s.load?.actual.length || !!s.mix?.rows.length)
  }
  const ranked = [...ISOS].sort((a, b) => Number(has(b.id)) - Number(has(a.id)) || diag[b.id].score - diag[a.id].score)
  const legend =
    mode === 'stress'
      ? STRESS_WORD.map((l, i) => ({ l, c: STRESS_COLOR[i] }))
      : mode === 'price'
        ? [0, 25, 40, 60, 100, 250].map((p) => ({ l: `$${p}+`, c: priceColor(p + 1) }))
        : [{ l: 'under', c: missColor(-5) }, { l: 'on forecast', c: missColor(0) }, { l: '+2%', c: missColor(2) }, { l: '+4%', c: missColor(5) }, { l: '+8%', c: missColor(9) }]

  return (
    <div className={`screen cur-mapscreen${atlas && (facility || listing) ? ' reading' : ''}${wide ? ' wide' : ''}${wide && (side || (atlas && (facility || listing))) ? ' beside' : ''}`}>
      <div className="cur-mapcol" ref={col}>
        <MapSearch atlas={atlas} failed={atlasFailed} near={() => { const m = mapRef.current; return m && m.getZoom() > 5 ? [m.getCenter().lng, m.getCenter().lat] : undefined }} onPick={(f) => open(f)} />
        <div className="cur-maptools">
          <div className="chips sm" role="tablist" aria-label="Color the grids by">
            {MODES.map((m) => (
              <button key={m.id} role="tab" aria-selected={mode === m.id} className={mode === m.id ? 'chip on' : 'chip'} onClick={() => setMode(m.id)}>
                {m.label}
              </button>
            ))}
            <button className={lines ? 'chip on' : 'chip'} aria-pressed={lines} onClick={() => setLines(!lines)}>
              Lines &amp; plants
            </button>
            <button className={limitsOn ? 'chip on' : 'chip'} aria-pressed={limitsOn} onClick={() => setLimitsOn(!limitsOn)}>
              Constraints &amp; outages
            </button>
            {wide && !facility && !listing && (
              <button className={side ? 'chip on' : 'chip'} aria-pressed={side} onClick={() => setSide(!side)}>
                {iso ? `${isoById(iso)!.short} now` : region ? region.id : 'Where the stress is'}
              </button>
            )}
            {focus && (
              <button className="chip" onClick={home}>
                ← Whole country
              </button>
            )}
          </div>
        </div>
        <div className="cur-mapbox" data-z="far">
          <div ref={box} className="cur-maplibre" />
          <div className="cur-mapbtns">
            <button onClick={widen} aria-pressed={wide} aria-label={wide ? 'Leave widescreen' : 'Widescreen'} title={wide ? 'Leave widescreen' : 'Widescreen'}>
              <svg viewBox="0 0 24 24" aria-hidden="true">{wide ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}</svg>
            </button>
            <button onClick={() => setKeyOn(!keyOn)} aria-pressed={keyOn} className="txt">Key</button>
          </div>
          {keyOn && (
            <div className="cur-mapkey">
              <b>Lines, kV</b>
              {VOLT.slice(3).reverse().map(([v, c], n, a) => (
                <span key={v}><i className="ln" style={{ background: c }} />{n ? `${v} to ${a[n - 1][0]}` : `${v} and up`}</span>
              ))}
              <b>Plants</b>
              {Object.entries(FUEL_COLOR).filter(([k]) => k !== 'oil').map(([k, c]) => (
                <span key={k}><i style={{ background: c }} />{k === 'gas' ? 'Gas and oil' : k[0].toUpperCase() + k.slice(1)}</span>
              ))}
              <span><i style={{ background: '#84cc16' }} />Other</span>
              <b>Now</b>
              <span><i className="ln" style={{ background: '#ef4444' }} />Constraint</span>
              <span><i className="ln" style={{ background: '#f59e0b' }} />Outage</span>
            </div>
          )}
          <div className="cur-maplegend">
            {legend.map((x) => (
              <span key={x.l}>
                <i style={{ background: x.c }} />
                {x.l}
              </span>
            ))}
          </div>
          {atlas && (view || listing) && (
            <button className="cur-inview-go" aria-pressed={listing} onClick={list}>
              {listing && !facility ? 'Close the list' : <>What’s in view{found.crowded ? '' : found.total ? <b>{found.total}</b> : null}</>}
            </button>
          )}
          {hit && (
            <div className="cur-maphit" role="dialog" aria-label={hit.title}>
              <button className="cur-maphit-x" onClick={() => setHit(null)} aria-label="Close">×</button>
              <strong>{hit.title}</strong>
              {hit.sub && <small>{hit.sub}</small>}
              {hit.rows && (
                <dl>
                  {hit.rows.map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {hit.at && atlas && (
                <p className="cur-hit-go">
                  {[...(hit.at.length > 1 ? [lineBetween(atlas, atlas.subs[hit.at[0]], atlas.subs[hit.at[1]])] : []), ...hit.at.map((n) => atlas.subs[n])].map((f) => f && <button key={`${f.kind}${f.i}`} onClick={() => open(f)}>{f.kind === 'line' ? `The ${kindOf(f).toLowerCase()}` : titleOf(f)}</button>)}
                </p>
              )}
              {hit.link && <ExtLink href={hit.link.href}>{hit.link.label}</ExtLink>}
            </div>
          )}
        </div>
        <div className="cur-coming">
          <PlannedLayer map={mapRef} ready={ready} onHit={setHit} go={go} />
          <ComingPlants map={mapRef} ready={ready} />
        </div>
        <p className="cur-note">
          {base === 'bare' ? 'The street map did not load here, so only the grid layers are drawn. ' : ''}
          Search any substation, line or plant by name, or zoom in for prices (real-time and day-ahead), lines, substations and plants, and tap any of them for what is on file. Constraints (red) and transmission outages (amber) are drawn at the substations in their names{limitsOn && atlas ? `: ${placed.filter((x) => x.kind === 'c').length} constraints, ${placed.filter((x) => x.kind === 'o').length} outages placed now` : ''}. Footprints are approximate. Base map: OpenFreeMap and OpenStreetMap. Network: Open Infrastructure Map. Updated {cur.updatedAt ? fmtClock(cur.updatedAt) : '—'}.
        </p>
      </div>

      <aside className="cur-mapside" ref={card}>
        {facility && atlas ? (
          <FacilityCard atlas={atlas} f={facility} live={live} onPick={(f) => open(f)} onClose={close} go={go} />
        ) : listing && atlas ? (
          <InView atlas={atlas} view={view} found={found} live={live} onOpen={(f) => open(f, false)} onMark={(f) => (f ? mark(f, false) : unmark())} onCloser={closer} onClose={list} />
        ) : iso ? (
          <>
            <header className="cur-side-h" style={{ ['--iso' as string]: isoById(iso)!.color }}>
              <h2>{isoById(iso)!.name}</h2>
              {has(iso) && <StressBadge score={diag[iso].score} />}
              <p>{diag[iso].lead ? diag[iso].lead!.why : cur.isos[iso] ? 'Reserves, prices, congestion and weather show no strain.' : 'No data yet.'}</p>
              {cur.isos[iso]?.status && cur.isos[iso]!.status!.level !== 'normal' && <p className="cur-declared">Operator: {cur.isos[iso]!.status!.title}</p>}
            </header>
            <Diagnosis id={iso} drivers={diag[iso].drivers} />
            <button className="reg-more" onClick={() => go('cur-grid')}>
              All of {isoById(iso)!.short}’s data
            </button>
          </>
        ) : region ? (
          <>
            <header className="cur-side-h">
              <h2>{region.name}</h2>
              <span className="cur-tag">Non-market</span>
              <p>{region.area}. No organized wholesale market here: utilities balance their own systems and trade bilaterally, so there are no market prices to map.</p>
            </header>
            <p className="cur-sub">
              Planning runs through <ExtLink href={region.site}>{region.site.replace(/^https?:\/\/(www\.)?/, '')}</ExtLink>.
            </p>
            <button className="reg-more" onClick={() => go('cur-planning')}>
              Order 1920 timeline and filings
            </button>
          </>
        ) : (
          <>
            <header className="cur-side-h">
              <h2>Where the stress is</h2>
              <p>Every grid asked the same six questions: declared conditions, reserves, prices, congestion, weather and demand. Tap one, or zoom into it on the map.</p>
            </header>
            <ul className="cur-rank">
              {ranked.map((i) => {
                const d = diag[i.id]
                const s = cur.isos[i.id]
                return (
                  <li key={i.id}>
                    <button onClick={() => pick(i.id, true)}>
                      <span className="cur-rank-h">
                        <i className="dot" style={{ background: i.color }} />
                        <strong>{i.short}</strong>
                        {has(i.id) ? <StressBadge score={d.score} /> : <span className="cur-pill none">No data</span>}
                        <b>{fmtPrice(s?.prices[0]?.rt)}</b>
                      </span>
                      <small>{!has(i.id) ? 'Waiting for this operator’s first update.' : d.lead ? `${d.lead.label}: ${d.lead.why}` : 'All signals clear.'}</small>
                      {has(i.id) && (
                        <span className="cur-rank-pips">
                          {d.drivers.filter((x) => x.group === 'signal').map((x) => (
                            <i key={x.id} title={`${x.label}: ${x.value}`} style={{ background: STRESS_COLOR[x.score] }} />
                          ))}
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </aside>
    </div>
  )
}
