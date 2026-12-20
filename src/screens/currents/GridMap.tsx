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
import { priceColor, pricePoint, reactorSite, STATE_CENTER, STRESS_COLOR } from '../../data/currents-grid'
import { useApp } from '../../state'
import { ExtLink } from '../register/parts'
import { Diagnosis, StressBadge, useDiagnosis } from './Diagnosis'
import { fmtClock, fmtGW, fmtPrice, nowValue, valueAt } from './parts'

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
  const [hit, setHit] = useState<string | null>(null)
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
          ? { fill: none ? '#64748b' : STRESS_COLOR[d.score], value: none ? '' : d.lead ? d.lead.label : 'Calm', sub: none ? 'no data yet' : d.lead ? d.lead.value : fmtGW(load) }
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
        if (id) pick(id, true)
      })
      map.on('click', 'oim-plant', (e) => {
        const p = e.features?.[0]?.properties as { name?: string; source?: string; output?: number } | undefined
        if (p) setHit(`${p.name ?? 'Power plant'}${p.source ? ` · ${p.source}` : ''}${p.output ? ` · ${Math.round(Number(p.output)).toLocaleString()} MW` : ''}`)
      })
      map.on('click', 'oim-line', (e) => {
        const p = e.features?.[0]?.properties as { name?: string; voltage?: number; circuits?: number } | undefined
        if (p) setHit(`${p.name ?? 'Transmission line'}${p.voltage ? ` · ${p.voltage} kV` : ''}${p.circuits ? ` · ${p.circuits} circuits` : ''}`)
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
        put(at, 'near price', `<i style="background:${priceColor(p.rt)}"></i><b>${fmtPrice(p.rt)}</b><small>${esc(p.label.replace(/ (hub|zone)$/i, ''))}</small>`, () => setHit(`${i.short} ${p.label}: ${fmtPrice(p.rt)} real-time${p.da !== undefined ? `, ${fmtPrice(p.da)} day-ahead` : ''}${Math.abs(d) >= 1 ? `, ${d > 0 ? '+' : '−'}${fmtPrice(Math.abs(d)).replace('−', '')} vs ${s.prices[0].label}` : ''}${p.congestion ? `, congestion ${fmtPrice(p.congestion)}` : ''}`))
      }
    }
    for (const r of cur.reactors) {
      if (r.power >= 90) continue
      const at = reactorSite(r.unit)
      if (at) put(at, `near nuke ${r.power === 0 ? 'off' : ''}`, `☢<b>${r.power}%</b>`, () => setHit(`${r.unit}: ${r.power}% power${r.prior !== undefined && r.prior !== r.power ? ` (was ${r.prior}%)` : ''}, NRC ${cur.reactorDate ?? ''}`))
    }
    const wx = new Map<string, string[]>()
    for (const a of cur.alerts) for (const st of a.states) wx.set(st, [...(wx.get(st) ?? []), a.event])
    for (const [st, events] of wx) {
      const at = STATE_CENTER[st]
      const uniq = [...new Set(events)]
      if (at) put([at[0], at[1] + 0.5], `near wx ${uniq.some((e) => /warning/i.test(e)) ? 'warn' : ''}`, `⚠<small>${esc(uniq[0])}${uniq.length > 1 ? ` +${uniq.length - 1}` : ''}</small>`, () => setHit(`${st}: ${uniq.join(', ')} (National Weather Service)`))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur, facts, ready])

  const iso = focus && isIso(focus) ? focus : null
  const region = focus && !iso ? PLANNING_REGIONS.find((r) => r.id === focus) : undefined
  const has = (id: IsoId) => {
    const s = cur.isos[id]
    return !!s && (s.prices.length > 0 || !!s.load?.actual.length || !!s.mix?.rows.length)
  }
  const ranked = [...ISOS].sort((a, b) => Number(has(b.id)) - Number(has(a.id)) || diag[b.id].score - diag[a.id].score)
  const legend =
    mode === 'stress'
      ? (['Calm', 'Watch', 'Strained', 'Severe'] as const).map((l, i) => ({ l, c: STRESS_COLOR[i] }))
      : mode === 'price'
        ? [0, 25, 40, 60, 100, 250].map((p) => ({ l: `$${p}+`, c: priceColor(p + 1) }))
        : [{ l: 'under', c: missColor(-5) }, { l: 'on forecast', c: missColor(0) }, { l: '+2%', c: missColor(2) }, { l: '+4%', c: missColor(5) }, { l: '+8%', c: missColor(9) }]

  return (
    <div className="screen cur-mapscreen">
      <div className="cur-mapcol">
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
            {focus && (
              <button className="chip" onClick={home}>
                ← Whole country
              </button>
            )}
          </div>
        </div>
        <div className="cur-mapbox" data-z="far">
          <div ref={box} className="cur-maplibre" />
          <div className="cur-maplegend">
            {legend.map((x) => (
              <span key={x.l}>
                <i style={{ background: x.c }} />
                {x.l}
              </span>
            ))}
          </div>
          {hit && (
            <button className="cur-maphit" onClick={() => setHit(null)}>
              {hit} <span aria-hidden="true">×</span>
            </button>
          )}
        </div>
        <p className="cur-note">
          {base === 'bare' ? 'The street map did not load here, so only the grid layers are drawn. ' : ''}
          Zoom in for hubs, zones, lines (colored by voltage), substations and plants. Footprints are approximate (county-level, from NREL’s ReEDS zones). Base map: OpenFreeMap and OpenStreetMap. Network: Open Infrastructure Map. Updated {cur.updatedAt ? fmtClock(cur.updatedAt) : '—'}.
        </p>
      </div>

      <aside className="cur-mapside">
        {iso ? (
          <>
            <header className="cur-side-h" style={{ ['--iso' as string]: isoById(iso)!.color }}>
              <h2>{isoById(iso)!.name}</h2>
              {has(iso) && <StressBadge score={diag[iso].score} />}
              <p>{diag[iso].lead ? diag[iso].lead!.why : cur.isos[iso] ? 'Nothing is straining this grid right now.' : 'No data yet.'}</p>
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
              <p>Every grid scored on the same questions. Tap one, or zoom into it on the map.</p>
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
                      <small>{!has(i.id) ? 'Waiting for this operator’s first update.' : d.lead ? `${d.lead.label}: ${d.lead.why}` : 'Nothing straining it right now.'}</small>
                      {has(i.id) && (
                        <span className="cur-rank-pips">
                          {d.drivers.map((x) => (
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
