// Planned transmission on the live map: every project from the operators' lists that
// names a substation the atlas knows, drawn there, or as a dashed line between the two
// it names. Straight lines: no operator publishes the route in its list. Its layer ids start with
// "limits-" and carry a ready-made card, so the map's own tap handler opens them.
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl'
import type { PlacedProject, Pt, TxStatus } from '../../data/planning'
import { TX_STATUS } from '../../data/planning'
import { handoff, useProjects } from '../../data/planning-state'
import { facts, regionName, TX_COLOR, TX_ORDER } from './planning-parts'

interface Hit { title: string; sub?: string; rows?: [string, string][]; link?: { href: string; label: string } }
const isDark = () => document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)
const paint = (s: TxStatus) => TX_COLOR[s].match(/#\w{6}/g)![isDark() ? 1 : 0]

export function cardOf(list: PlacedProject[]): Hit {
  const p = list[0]
  if (list.length === 1)
    return {
      title: p.name,
      sub: `${TX_STATUS[p.status]} · ${regionName(p.region)}${p.owner ? ` · ${p.owner}` : ''}`,
      rows: ([['Facts', facts(p)], ['Part of', p.group], ['Why', p.driver], ['Progress', p.progress], ['Between', p.ends?.join(' and ')], ['Number', p.id]] as [string, string | undefined][]).filter((r): r is [string, string] => !!r[1]),
    }
  return {
    title: `${list.length} planned projects ${p.at!.length > 1 ? 'on this path' : 'here'}`,
    sub: `${regionName(p.region)}${p.ends?.length ? ` · ${p.ends.join(' and ')}` : ''}`,
    rows: [...list.slice(0, 8).map((x): [string, string] => [TX_STATUS[x.status], [x.name, facts(x)].filter(Boolean).join(' · ')]), ...(list.length > 8 ? [['And', `${list.length - 8} more; search the planning tab for the substation`] as [string, string]] : [])],
  }
}

export function PlannedLayer({ map, ready, onHit, go }: { map: RefObject<MlMap | null>; ready: number; onHit: (h: Hit) => void; go: (r: string) => void }) {
  const [on, setOn] = useState(true)
  const [only, setOnly] = useState<TxStatus | ''>('')
  const { data } = useProjects(on)
  const asked = useRef({ project: handoff.project, region: handoff.region })
  useEffect(() => {
    delete handoff.project
    delete handoff.region
  }, [])

  const features = useMemo(() => {
    const at = new Map<string, PlacedProject[]>()
    for (const p of data?.list ?? []) {
      if (!p.at || (only && p.status !== only)) continue
      const k = p.at.map((x) => x.join()).sort().join('|')
      at.set(k, [...(at.get(k) ?? []), p])
    }
    return [...at.values()].map((l) => {
      l.sort((a, b) => TX_ORDER.indexOf(a.status) - TX_ORDER.indexOf(b.status) || (b.cost ?? 0) - (a.cost ?? 0))
      const kv = Math.max(...l.map((p) => p.kv ?? 0))
      return { type: 'Feature', properties: { color: paint(l[0].status), kv, n: l.length, building: l[0].status === 'building', hit: JSON.stringify(cardOf(l)) }, geometry: l[0].at!.length > 1 ? { type: 'LineString', coordinates: l[0].at! } : { type: 'Point', coordinates: l[0].at![0] } }
    })
  }, [data, only])

  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const draw = () => {
      if (!m.getSource('planned')) m.addSource('planned', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      const add = (l: Parameters<MlMap['addLayer']>[0]) => {
        if (!m.getLayer(l.id)) m.addLayer(l)
      }
      // across the country only the backbone lines are drawn; close in, everything
      const far = ['any', ['>=', ['zoom'], 5], ['>=', ['get', 'kv'], 345]] as never
      add({ id: 'planned-halo', type: 'line', source: 'planned', filter: ['all', ['==', ['geometry-type'], 'LineString'], far] as never, layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 4, 8, 12], 'line-opacity': 0.22 } })
      add({ id: 'limits-planned-line', type: 'line', source: 'planned', filter: ['all', ['==', ['geometry-type'], 'LineString'], far] as never, paint: { 'line-color': ['get', 'color'], 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 1.4, 8, 3.4], 'line-dasharray': [2.4, 1.4] } })
      add({ id: 'limits-planned-pt', type: 'circle', source: 'planned', minzoom: 5, filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 2.6, 9, 7], 'circle-color': ['get', 'color'], 'circle-stroke-color': isDark() ? '#0b1220' : '#ffffff', 'circle-stroke-width': 1.4 } })
      for (const id of ['planned-halo', 'limits-planned-line', 'limits-planned-pt']) {
        m.moveLayer(id)
        m.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
      }
      ;(m.getSource('planned') as GeoJSONSource).setData({ type: 'FeatureCollection', features } as unknown as Parameters<GeoJSONSource['setData']>[0])
    }
    if (m.isStyleLoaded()) draw()
    else m.once('idle', draw)
    return () => void m.off('idle', draw)
  }, [map, ready, features, on])

  // arriving from the planning tab: go to the project or region asked for
  useEffect(() => {
    const m = map.current
    if (!m || !ready || !data) return
    const { project: p, region } = asked.current
    const pts: Pt[] = p ? p.at ?? [] : region ? data.list.filter((x) => x.region === region).flatMap((x) => x.at ?? []) : []
    if (!pts.length) return
    const [x, y] = [pts.map((q) => q[0]), pts.map((q) => q[1])]
    const go = () => m.fitBounds([[Math.min(...x), Math.min(...y)], [Math.max(...x), Math.max(...y)]], { padding: { top: 45, left: 45, right: 55, bottom: p ? m.getContainer().clientHeight * 0.62 : 45 }, duration: 900, maxZoom: 9 })
    // the base map resets the view as it loads, so move once it has settled
    const t = setTimeout(go, 700)
    if (p) onHit(cardOf([p]))
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, data])

  return (
    <div className="cur-planned">
      <button className={on ? 'chip on' : 'chip'} aria-pressed={on} onClick={() => setOn(!on)}>Planned lines</button>
      {on && (
        <>
          <span className="key" role="group" aria-label="Show only">
            {TX_ORDER.map((s) => (
              <button key={s} aria-pressed={only === s} className={only && only !== s ? 'off' : undefined} onClick={() => setOnly(only === s ? '' : s)}>
                <i style={{ background: TX_COLOR[s] }} />
                {TX_STATUS[s]}
              </button>
            ))}
          </span>
          {features.length > 0 && <button className="reg-more" onClick={() => { handoff.view = 'projects'; go('cur-planning') }}>Full list</button>}
          {data && <small>{data.list.filter((p) => p.at).length.toLocaleString()} of {data.list.length.toLocaleString()} listed projects name a substation the map knows. Each sits at that substation, or on a straight line between two, not its route.</small>}
        </>
      )}
    </div>
  )
}
