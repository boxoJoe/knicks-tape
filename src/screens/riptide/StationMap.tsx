// The map of every tide station. OpenStreetMap underneath (OpenFreeMap's tiles);
// if those don't load, the stations themselves still draw the coast.
import { useEffect, useRef, useState } from 'react'
import type { GeoJSONSource, Map as MlMap, Marker, StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Place, Station } from '../../data/riptide'

const dark = () => matchMedia('(prefers-color-scheme: dark)').matches && document.documentElement.dataset.theme !== 'light'
const BARE = (d: boolean): StyleSpecification => ({ version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': d ? '#06222c' : '#d5e8ea' } }] })
type Data = Parameters<GeoJSONSource['setData']>[0]
const points = (list: Station[]) =>
  ({ type: 'FeatureCollection', features: list.map((s) => ({ type: 'Feature', properties: { id: s.id, name: s.name, live: s.live ? 1 : 0 }, geometry: { type: 'Point', coordinates: [s.lng, s.lat] } })) }) as unknown as Data

function layers(map: MlMap, d: boolean, names: boolean, all: Station[], hits: Station[]) {
  if (!map.getSource('all')) map.addSource('all', { type: 'geojson', data: points(all) })
  if (!map.getSource('hits')) map.addSource('hits', { type: 'geojson', data: points(hits) })
  const add = (l: Parameters<MlMap['addLayer']>[0]) => {
    if (!map.getLayer(l.id)) map.addLayer(l)
  }
  const edge = d ? '#04141b' : '#ffffff'
  add({ id: 'st', type: 'circle', source: 'all', filter: ['==', ['get', 'live'], 0], paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 1.6, 7, 3.6, 11, 7], 'circle-color': d ? '#4fc9b8' : '#078a83', 'circle-stroke-color': edge, 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 4, 0, 7, 1.2] } })
  add({ id: 'live', type: 'circle', source: 'all', filter: ['==', ['get', 'live'], 1], paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 2.6, 7, 5.5, 11, 9], 'circle-color': '#ff6a45', 'circle-stroke-color': edge, 'circle-stroke-width': 1.2 } })
  add({ id: 'hits', type: 'circle', source: 'hits', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 5, 7, 9, 11, 14], 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': d ? '#eafff9' : '#04303a', 'circle-stroke-width': 1.6 } })
  // Station names need the base map's lettering, so they come only with it.
  if (names) add({ id: 'names', type: 'symbol', source: 'all', minzoom: 9.2, layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11.5, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-max-width': 9 }, paint: { 'text-color': d ? '#d7f3ee' : '#04303a', 'text-halo-color': edge, 'text-halo-width': 1.4 } })
}

export default function StationMap({ stations, place, hits, fitHits, sel, onSel }: { stations: Station[]; place: Place | null; hits: Station[]; fitHits: boolean; sel: Station | null; onSel: (s: Station | null) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const lib = useRef<typeof import('maplibre-gl') | null>(null)
  const marks = useRef<Marker[]>([])
  const [ready, setReady] = useState(0)
  const [failed, setFailed] = useState(false)
  const cur = useRef({ hits, onSel, stations })
  cur.current = { hits, onSel, stations }

  useEffect(() => {
    let dead = false
    let map: MlMap | null = null
    ;(async () => {
      const ml = await import('maplibre-gl')
      if (dead || !box.current) return
      lib.current = ml
      const d = dark()
      map = new ml.Map({ container: box.current, style: BARE(d), bounds: [[-125, 24], [-66, 49.5]], fitBoundsOptions: { padding: 12 }, minZoom: 1.5, maxZoom: 15, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false })
      map.touchZoomRotate.disableRotation()
      map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right')
      mapRef.current = map
      map.on('load', () => {
        layers(map!, d, false, cur.current.stations, cur.current.hits)
        setReady((n) => n + 1)
      })
      // A finger is wider than a dot: take the closest station within reach of the tap.
      map.on('click', (e) => {
        const have = ['st', 'live'].filter((l) => map!.getLayer(l))
        const near = map!.queryRenderedFeatures([[e.point.x - 16, e.point.y - 16], [e.point.x + 16, e.point.y + 16]], { layers: have })
        let best: { id: string; d: number } | null = null
        for (const f of near) {
          if (f.geometry.type !== 'Point') continue
          const p = map!.project(f.geometry.coordinates as [number, number])
          const dist = Math.hypot(p.x - e.point.x, p.y - e.point.y)
          if (!best || dist < best.d) best = { id: String(f.properties?.id), d: dist }
        }
        cur.current.onSel(best ? (cur.current.stations.find((s) => s.id === best!.id) ?? null) : null)
      })
      try {
        const r = await fetch(`https://tiles.openfreemap.org/styles/${d ? 'dark' : 'positron'}`, { signal: AbortSignal.timeout(9000) })
        if (!r.ok) throw new Error(String(r.status))
        const style = (await r.json()) as StyleSpecification
        if (dead) return
        map.once('styledata', () => {
          layers(map!, d, true, cur.current.stations, cur.current.hits)
          setReady((n) => n + 1)
        })
        map.setStyle(style)
      } catch {
        if (!dead) setFailed(true)
      }
    })()
    return () => {
      dead = true
      map?.remove()
      mapRef.current = null
    }
  }, [])

  const hitKey = hits.map((h) => h.id).join()
  useEffect(() => {
    ;(mapRef.current?.getSource('hits') as GeoJSONSource | undefined)?.setData(points(hits))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hitKey, ready])

  // Fly to the ZIP code (or the name matches) and pin it.
  useEffect(() => {
    const map = mapRef.current
    const ml = lib.current
    if (!map || !ml || !ready) return
    const list = fitHits ? hits : hits.slice(0, 6)
    if (!list.length || (!place && !fitHits)) return
    const b = new ml.LngLatBounds()
    for (const s of list) b.extend([s.lng, s.lat])
    if (place) b.extend([place.lng, place.lat])
    // stations either side of the date line would fit the whole world
    if (b.getEast() - b.getWest() > 180) return
    map.fitBounds(b, { padding: 56, maxZoom: 11.5, duration: 900 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place, fitHits ? hitKey : '', ready > 0])

  useEffect(() => {
    const map = mapRef.current
    const ml = lib.current
    marks.current.forEach((m) => m.remove())
    marks.current = []
    if (!map || !ml || !ready) return
    const pin = (at: [number, number], cls: string) => {
      const el = document.createElement('div')
      el.className = cls
      marks.current.push(new ml.Marker({ element: el }).setLngLat(at).addTo(map))
    }
    if (place) pin([place.lng, place.lat], 'rt-pin')
    if (sel) pin([sel.lng, sel.lat], 'rt-pinsel')
  }, [place, sel, ready])

  return (
    <>
      <div ref={box} className="rt-map" />
      {failed && <span className="rt-mapnote">Street map didn’t load. Every dot is a tide station.</span>}
    </>
  )
}
