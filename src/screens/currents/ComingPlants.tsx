// Generation on its way, on the live map: every plant in EIA's monthly inventory with units planned or being
// built, sized by megawatts and ringed in its fuel's color. EIA gives each one's coordinates. Its layer id starts
// with "limits-" and carries a ready-made card, so the map's own tap handler opens it.
import { useEffect, useMemo, useState, type RefObject } from 'react'
import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl'
import type { FleetPlant, Unit } from '../../data/currents-units'
import { useFleet } from '../../data/planning-state'
import { FUEL_COLOR } from './Facility'
import { dayText } from './planning-parts'

export const fuelOfTech = (t: string) => (/nuclear/i.test(t) ? 'nuclear' : /solar/i.test(t) ? 'solar' : /wind/i.test(t) ? 'wind' : /batter|storage|flywheel/i.test(t) ? 'battery' : /hydro/i.test(t) ? 'hydro' : /coal/i.test(t) ? 'coal' : /gas|petroleum/i.test(t) ? 'gas' : 'other')
export const mwOf = (l: Unit[]) => l.reduce((n, u) => n + u.nameplate, 0)
const when = (s: string) => (s.length === 7 ? dayText(s) : s)

export function comingCard(p: FleetPlant, month: string) {
  const byTech = new Map<string, Unit[]>()
  for (const u of p.planned) byTech.set(u.tech, [...(byTech.get(u.tech) ?? []), u])
  const due = [...new Set(p.planned.map((u) => u.on).filter(Boolean))].sort()
  const mwh = p.planned.reduce((n, u) => n + (u.mwh ?? 0), 0)
  return {
    title: p.name,
    sub: `${p.running.length ? 'Adding' : 'New plant,'} ${Math.round(mwOf(p.planned)).toLocaleString()} MW`,
    rows: [
      ...[...byTech].map(([t, l]): [string, string] => [t, `${mwOf(l).toLocaleString(undefined, { maximumFractionDigits: 1 })} MW${l.length > 1 ? `, ${l.length} units` : ''}`]),
      ...(mwh ? [['Storage', `${Math.round(mwh).toLocaleString()} MWh`]] : []),
      ['Status', [...new Set(p.planned.map((u) => u.status).filter(Boolean))].slice(0, 3).join('; ')],
      ['Due', due.length ? (due.length > 1 ? `${when(due[0])} to ${when(due.at(-1)!)}` : when(due[0])) : ''],
      ['Owner', p.owner],
      ['County', p.county ? `${p.county}, ${p.state}` : p.state],
      ['Balancing authority', p.ba],
      ...(p.running.length ? [['Running there now', `${Math.round(mwOf(p.running)).toLocaleString()} MW`]] : []),
      ['Source', `EIA generator inventory, ${when(month)}`],
    ].filter((r) => r[1]) as [string, string][],
  }
}

export function ComingPlants({ map, ready }: { map: RefObject<MlMap | null>; ready: number }) {
  const [on, setOn] = useState(false)
  const { data, failed } = useFleet(on)
  const list = useMemo(() => (data?.plants ?? []).filter((p) => p.planned.length && p.at[0] && p.at[1]), [data])
  const features = useMemo(
    () =>
      list.map((p) => {
        const big = [...p.planned].sort((a, b) => b.nameplate - a.nameplate)[0]
        return { type: 'Feature', properties: { mw: mwOf(p.planned), color: FUEL_COLOR[fuelOfTech(big.tech)] ?? '#84cc16', hit: JSON.stringify(comingCard(p, data!.month)) }, geometry: { type: 'Point', coordinates: p.at } }
      }),
    [list, data],
  )
  useEffect(() => {
    const m = map.current
    if (!m || !ready || (!on && !m.getSource('coming'))) return
    const draw = () => {
      if (!m.getSource('coming')) m.addSource('coming', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      const size = ['interpolate', ['linear'], ['get', 'mw'], 0, 2, 200, 4, 1000, 8, 3000, 12]
      if (!m.getLayer('limits-coming')) m.addLayer({ id: 'limits-coming', type: 'circle', source: 'coming', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, ['*', 0.7, size], 9, ['*', 1.6, size]] as never, 'circle-color': ['get', 'color'], 'circle-opacity': 0.28, 'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': 1.8 } })
      m.moveLayer('limits-coming')
      m.setLayoutProperty('limits-coming', 'visibility', on ? 'visible' : 'none')
      ;(m.getSource('coming') as GeoJSONSource).setData({ type: 'FeatureCollection', features } as unknown as Parameters<GeoJSONSource['setData']>[0])
    }
    if (m.isStyleLoaded()) draw()
    else m.once('idle', draw)
    return () => void m.off('idle', draw)
  }, [map, ready, features, on])
  const total = list.reduce((n, p) => n + mwOf(p.planned), 0)
  return (
    <div className="cur-planned">
      <button className={on ? 'chip on' : 'chip'} aria-pressed={on} onClick={() => setOn(!on)}>Planned plants</button>
      {on && failed && <small>EIA’s plant list has not arrived yet.</small>}
      {on && list.length > 0 && <small>{list.length.toLocaleString()} plants with {Math.round(total / 1000).toLocaleString()} GW planned or being built, from EIA’s inventory for {when(data!.month)}. Colored by fuel, sized by megawatts.</small>}
    </div>
  )
}
