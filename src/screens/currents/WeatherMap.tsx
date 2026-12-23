// The weather map on the Grid tab: every zone under a grid-straining warning, colored by kind, with the
// seven market footprints outlined over it. Tap a zone for its warnings; opening a row in the list
// beside it goes to that warning here. Two fingers move the map, so one finger still scrolls the page.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { GeoJSONSource, Map as MlMap, Marker, StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { isoById, ISOS, type WeatherAlert } from '../../data/currents'
import geo from '../../data/currents-geo.json'
import { wxKind, type WxShapes } from '../../data/currents-wx'
import { fmtDay } from './parts'

type Data = Parameters<GeoJSONSource['setData']>[0]
const FOOTPRINTS = (geo as unknown as { regions: { features: { properties: { id: string; c: [number, number] } }[] } }).regions.features.filter((f) => isoById(f.properties.id))
const USA: [[number, number], [number, number]] = [[-124.8, 24.5], [-66.9, 49.4]]
const isDark = () => document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)
const BARE = (dark: boolean): StyleSpecification => ({ version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': dark ? '#0b1220' : '#e6ecf2' } }] })
const EMPTY = { type: 'FeatureCollection', features: [] } as unknown as Data

function addLayers(map: MlMap, dark: boolean) {
  if (!map.getSource('wx')) map.addSource('wx', { type: 'geojson', data: EMPTY })
  if (!map.getSource('iso')) map.addSource('iso', { type: 'geojson', data: { type: 'FeatureCollection', features: FOOTPRINTS } as unknown as Data })
  const add = (l: Parameters<MlMap['addLayer']>[0]) => {
    if (!map.getLayer(l.id)) map.addLayer(l)
  }
  add({ id: 'wx-fill', type: 'fill', source: 'wx', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['case', ['get', 'dim'], 0.14, ['get', 'warn'], 0.58, 0.32] } })
  add({ id: 'wx-line', type: 'line', source: 'wx', paint: { 'line-color': ['get', 'color'], 'line-width': 0.7, 'line-opacity': ['case', ['get', 'dim'], 0.3, 0.9] } })
  add({ id: 'iso-line', type: 'line', source: 'iso', paint: { 'line-color': dark ? '#e2e8f0' : '#0b1220', 'line-width': 1.3, 'line-opacity': 0.75 } })
  add({ id: 'wx-on', type: 'line', source: 'wx', filter: ['get', 'on'], paint: { 'line-color': dark ? '#ffffff' : '#0b1220', 'line-width': 1.8 } })
}

export default function WeatherMap({ alerts, shapes, open, onOpen }: { alerts: WeatherAlert[]; shapes: WxShapes | null | false; open: string | null; onOpen: (id: string | null) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const [ready, setReady] = useState(0)
  const [bare, setBare] = useState(false)
  // the tapped zone, shown until another warning is opened in the list
  const openRef = useRef(open)
  useEffect(() => {
    openRef.current = open
  }, [open])
  const [tap, setTap] = useState<{ zone: string; open: string | null } | null>(null)
  const zone = tap && tap.open === open ? tap.zone : null
  const zones = shapes ? shapes.zones : null

  useEffect(() => {
    let dead = false
    let map: MlMap | null = null
    const labels: Marker[] = []
    ;(async () => {
      const ml = await import('maplibre-gl')
      if (dead || !box.current) return
      const dark = isDark()
      map = new ml.Map({ container: box.current, style: BARE(dark), bounds: USA, fitBoundsOptions: { padding: 10 }, minZoom: 1.5, maxZoom: 10, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, cooperativeGestures: true })
      map.touchZoomRotate.disableRotation()
      map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right')
      mapRef.current = map
      for (const f of FOOTPRINTS) {
        const el = document.createElement('div')
        el.className = 'cur-wxiso'
        el.textContent = isoById(f.properties.id)!.short
        labels.push(new ml.Marker({ element: el }).setLngLat(f.properties.c).addTo(map))
      }
      map.on('load', () => {
        addLayers(map!, dark)
        setReady((n) => n + 1)
      })
      map.on('click', (e) => {
        const f = map!.getLayer('wx-fill') && map!.queryRenderedFeatures(e.point, { layers: ['wx-fill'] })[0]
        setTap(f ? { zone: String(f.properties.zone), open: openRef.current } : null)
      })
      try {
        const r = await fetch(`https://tiles.openfreemap.org/styles/${dark ? 'dark' : 'positron'}`, { signal: AbortSignal.timeout(9000) })
        if (!r.ok) throw new Error(String(r.status))
        const style = (await r.json()) as StyleSpecification
        if (dead) return
        map.once('styledata', () => {
          addLayers(map!, dark)
          setReady((n) => n + 1)
        })
        // country names would sit under the markets' own
        map.setStyle({ ...style, layers: style.layers.filter((l) => !/country/.test(l.id) || l.type !== 'symbol') })
      } catch {
        if (!dead) setBare(true)
      }
    })()
    return () => {
      dead = true
      labels.forEach((m) => m.remove())
      map?.remove()
      mapRef.current = null
    }
  }, [])

  // One shape per warning and zone; advisories underneath, warnings on top.
  const features = useMemo(() => {
    const warn = (a: WeatherAlert) => /warning/i.test(a.event)
    return [...alerts]
      .sort((a, b) => Number(warn(a)) - Number(warn(b)))
      .flatMap((a) =>
        (a.zones ?? []).flatMap((z) => {
          const s = zones?.[z]
          return s ? [{ type: 'Feature', properties: { zone: z, color: wxKind(a.event).color, warn: warn(a), on: a.id === open, dim: !!open && a.id !== open }, geometry: { type: 'MultiPolygon', coordinates: s.rings.map((r) => [r]) } }] : []
        }),
      )
  }, [alerts, zones, open])
  useEffect(() => {
    ;(mapRef.current?.getSource('wx') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features } as unknown as Data)
  }, [features, ready])

  // the warning being read in the list: bring it into the frame, and let go of it when it is closed
  const wasOpen = useRef(false)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const pts = alerts.find((a) => a.id === open)?.zones?.flatMap((z) => zones?.[z]?.rings.flat() ?? []) ?? []
    if (pts.length) {
      const [x, y] = [pts.map((p) => p[0]), pts.map((p) => p[1])]
      const b: [[number, number], [number, number]] = [[Math.min(...x), Math.min(...y)], [Math.max(...x), Math.max(...y)]]
      map.fitBounds(b, { padding: 50, maxZoom: 6, duration: 800 })
      wasOpen.current = true
    } else if (!open && wasOpen.current) {
      map.fitBounds(USA, { padding: 10, duration: 800 })
      wasOpen.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, zones, ready > 0])

  const here = zone ? alerts.filter((a) => a.zones?.includes(zone)) : []
  const all = [...new Set(alerts.flatMap((a) => a.zones ?? []))]
  const missing = zones ? all.filter((z) => !zones[z]).length : 0
  const far = [...new Set(alerts.flatMap((a) => a.states))].filter((s) => s === 'AK' || s === 'HI')
  return (
    <>
      <div className="cur-wxmap">
        <div ref={box} className="cur-maplibre" />
        {zone && here.length > 0 && (
          <div className="cur-maphit" role="dialog" aria-label={zones?.[zone]?.name}>
            <button className="cur-maphit-x" onClick={() => setTap(null)} aria-label="Close">×</button>
            <strong>{zones?.[zone]?.name}</strong>
            {here.map((a) => {
              const ends = a.parts?.find((p) => p.zones.includes(zone))?.ends ?? a.ends
              return (
                <button key={a.id} className="cur-wxhit" style={{ ['--k' as string]: wxKind(a.event).color }} onClick={() => { setTap(null); onOpen(a.id) }}>
                  <b>{a.event}</b>
                  <small>{[a.states.join(', '), ends && `until ${fmtDay(ends, { weekday: 'short', hour: 'numeric' })}`].filter(Boolean).join(' · ')}</small>
                </button>
              )
            })}
          </div>
        )}
      </div>
      <p className="cur-note">
        {shapes === false ? 'The warning outlines did not load; the list still has every warning. ' : shapes === null ? 'Loading the warning outlines. ' : ''}
        {bare ? 'The street map did not load here, so only the grids and warnings are drawn. ' : ''}
        Shaded: areas under a warning (darker) or advisory (lighter). Outlined: the {ISOS.length} markets, approximately. Tap an area for its warnings.
        {missing ? ` ${missing} of ${all.length} areas are still being drawn in.` : ''}
        {far.length ? ` Zoom out for ${far.map((s) => (s === 'AK' ? 'Alaska' : 'Hawaii')).join(' and ')}.` : ''}
      </p>
    </>
  )
}
