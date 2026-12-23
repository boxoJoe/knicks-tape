// Riptide's own settings, shown above the shared Settings screen.
import { Section } from '../../components/ui'
import { tap } from '../../lib/haptics'
import { useApp } from '../../state'
import type { Units } from '../../data/riptide-state'

export function RiptidePrefs() {
  const { rip } = useApp()
  return (
    <>
      <Section title="Units">
        <div className="seg" role="radiogroup" aria-label="Units">
          {(
            [
              ['ft', 'Feet and °F'],
              ['m', 'Meters and °C'],
            ] as [Units, string][]
          ).map(([v, label]) => (
            <button key={v} role="radio" aria-checked={rip.units === v} className={rip.units === v ? 'subchip on' : 'subchip'} onClick={() => (tap(), rip.setUnits(v))}>
              {label}
            </button>
          ))}
        </div>
      </Section>
      <Section title="Where it comes from">
        <p className="intro">Tides, currents and gauge readings come straight from NOAA’s Center for Operational Oceanographic Products and Services. Weather and alerts come from the National Weather Service. ZIP code locations are from GeoNames. The map is OpenStreetMap, served by OpenFreeMap.</p>
        <p className="intro">Predictions leave out wind, rain and storm surge. Don’t use Riptide to navigate.</p>
      </Section>
    </>
  )
}
