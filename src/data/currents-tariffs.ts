// What it costs to use each utility's transmission lines, and how that has moved: the
// published yearly rate and the revenue it is set to collect, by region. Every figure is
// read from the operator's own rate posting or the utility's filing at FERC, and each
// point names the document it came from. scripts/snapshot-currents-tariffs.ts gathers it.
export type RateUnit = 'kw' | 'mwh'
export const UNIT_LABEL: Record<RateUnit, string> = { kw: 'per kW a year', mwh: 'per MWh' }

export interface RatePoint {
  /** the month the rate took effect, or the year the figure covers */
  d: string
  /** the rate, in the region's unit */
  v?: number
  /** what the rate is set to collect in a year, in dollars */
  r?: number
  /** place of its document in the region's list of sources */
  s: number
  /** a projection the utility will later true up to its real costs */
  p?: true
}
export interface RateOwner {
  id: string
  name: string
  pts: RatePoint[]
}
export interface RegionTariffs {
  id: string
  unit: RateUnit
  /** one plain sentence on what the figure is */
  what: string
  /** anything a reader could get wrong */
  note?: string
  /** the documents; `k` tells the build which of two about one date is later */
  sources: { t: string; u: string; k?: string }[]
  owners: RateOwner[]
  /** a single rate everyone in the region pays */
  pool?: RateOwner
}
export interface TariffsData {
  updatedAt: string
  regions: RegionTariffs[]
}
export const EMPTY_TARIFFS: TariffsData = { updatedAt: '', regions: [] }

export type Measure = 'v' | 'r'
export const has = (o: RateOwner, m: Measure) => o.pts.some((p) => p[m] !== undefined)
export const points = (o: RateOwner, m: Measure) => o.pts.filter((p) => p[m] !== undefined)
/** The figure in force: the last one that has started, or the first to come when none has. `now` is YYYY-MM. */
export const newest = (o: RateOwner, m: Measure, now = '9999') => {
  const l = points(o, m)
  return l.filter((p) => p.d <= now).at(-1) ?? l[0]
}
/** A figure already set that starts later. */
export const coming = (o: RateOwner, m: Measure, now: string) => points(o, m).find((p) => p.d > now)
/** A date as a number of years, for a time axis. */
export const yearOf = (d: string) => +d.slice(0, 4) + (d.length > 4 ? (+d.slice(5, 7) - 1) / 12 : 0)
/** Longer than this between two figures and the ones between them are missing, rather than unchanged. */
export const GAP = 1.6
/** How far the figure in force has moved over about five years, or since the first one there is; nothing for spans under two years. */
export function change(o: RateOwner, m: Measure, now: string): { total: number; yearly: number; from: string } | undefined {
  const b = newest(o, m, now)
  const before = points(o, m).filter((p) => b && yearOf(b.d) - yearOf(p.d) >= 2)
  if (!b || !before.length) return
  const a = before.filter((p) => yearOf(b.d) - yearOf(p.d) >= 5).at(-1) ?? before[0]
  // a charge at or under zero has no meaningful percentage
  if (yearOf(b.d) - yearOf(a.d) > 7 || a[m]! <= 0 || b[m]! <= 0) return
  const times = b[m]! / a[m]!
  return { total: times - 1, yearly: times ** (1 / (yearOf(b.d) - yearOf(a.d))) - 1, from: a.d }
}
