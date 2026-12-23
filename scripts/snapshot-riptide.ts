// Riptide's station lists, from NOAA CO-OPS' metadata API: every tide prediction
// station (public/riptide/stations.json) and every tidal current prediction
// station (public/riptide/currents.json), trimmed from about 7 MB to what the map
// and the finder need. The lists change a few times a year, so a copy less than
// a week old is kept as is. Tides and readings are not here: the app asks NOAA
// for those directly.
//   node scripts/snapshot-riptide.ts   (FORCE=1 to rebuild now)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const root = new URL('../', import.meta.url).pathname
const DIR = `${root}public/riptide/`
const API = 'https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json'
const WEEK = 7 * 864e5

interface Raw { id: string; name: string; state?: string; lat: number; lng: number; type?: string; timezonecorr?: number; reference_id?: string; tidal?: boolean; greatlakes?: boolean; sensors?: { sensors?: { name: string; status: number }[] | null } }
type Zip = [number, number, string, string]

const age = (f: string) => {
  try {
    return Date.now() - Date.parse(JSON.parse(readFileSync(DIR + f, 'utf8')).updatedAt)
  } catch {
    return Infinity
  }
}
if (!process.env.FORCE && age('stations.json') < WEEK && age('currents.json') < WEEK) {
  console.log('riptide: station lists are less than a week old, keeping them')
  process.exit(0)
}

async function list(query: string): Promise<Raw[]> {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(`${API}?${query}`, { signal: AbortSignal.timeout(60000) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return ((await r.json()) as { stations: Raw[] }).stations
    } catch (e) {
      if (i >= 2) throw e
      await new Promise((ok) => setTimeout(ok, 3000 * (i + 1)))
    }
  }
}

const [tide, water, flow] = [await list('type=tidepredictions'), await list('type=waterlevels&expand=sensors'), await list('type=currentpredictions')]
// A short answer means something is wrong at NOAA's end; keep the last list instead.
if (tide.length < 3000 || flow.length < 3000 || water.length < 150) throw new Error(`short lists: ${tide.length} tide, ${water.length} water level, ${flow.length} current`)

// NOAA leaves the state blank on a few hundred stations; borrow it from the nearest ZIP code.
const zips: Zip[] = '0123456789'.split('').flatMap((d) => Object.values(JSON.parse(readFileSync(`${DIR}zips-${d}.json`, 'utf8')) as Record<string, Zip>))
const nearState = (lat: number, lng: number) => {
  let best = Infinity
  let st = ''
  const k = Math.cos((lat * Math.PI) / 180)
  for (const z of zips) {
    const d = (z[0] - lat) ** 2 + ((z[1] - lng) * k) ** 2
    if (d < best) [best, st] = [d, z[3]]
  }
  return Math.sqrt(best) * 69 < 35 ? st : ''
}

/** NOAA gives only a standard-time offset. Turn it into a real time zone, so daylight saving is right. */
function zone(st: string, corr: number, lat: number, lng: number): string {
  if (st === 'AK') return corr === -10 && (lng < -169.5 || lng > 0) ? 'America/Adak' : 'America/Anchorage'
  if (st === 'HI') return 'Pacific/Honolulu'
  if (st === 'PR' || st === 'VI') return 'America/Puerto_Rico'
  if (st === 'GU' || st === 'MP') return 'Pacific/Guam'
  if (st === 'AS') return 'Pacific/Pago_Pago'
  if (st === 'TX') return 'America/Chicago'
  if (st) return corr === -5 ? 'America/New_York' : corr === -6 ? 'America/Chicago' : corr === -8 ? 'America/Los_Angeles' : etc(corr)
  // outside the US
  if (corr === -5 && lat > 40) return 'America/New_York'
  if (corr === -8 && lat > 45) return 'America/Los_Angeles'
  if (corr === -8 && lat > 28) return 'America/Tijuana'
  if (corr === -9 && lat > 50) return 'America/Anchorage'
  if (corr === -10 && lat > 50) return 'America/Adak'
  if (corr === -4 && lat > 31 && lat < 33.5) return 'Atlantic/Bermuda'
  if (corr === -5 && lat > 20.8 && lat < 27.6 && lng > -79.6 && lng < -72.4 && !(lat < 23.3 && lng < -77.2) && !(lat < 21.8 && lng < -75.5)) return 'America/Nassau'
  if (corr === -5 && lat > 19.7 && lat < 23.4 && lng < -74.1 && lng > -85) return 'America/Havana'
  return etc(corr)
}
const etc = (c: number) => (c === 0 ? 'Etc/GMT' : `Etc/GMT${c > 0 ? '-' : '+'}${Math.abs(c)}`)

const tidy = (s: string) => {
  const t = s.replace(/\s+/g, ' ').replace(/\.$/, '').trim()
  return /[a-z]/.test(t.replace(/\(.*?\)/g, '')) ? t : t.toLowerCase().replace(/(^|[\s(,.-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase())
}
const r4 = (n: number) => Math.round(n * 1e4) / 1e4
const has = (s: Raw, re: RegExp) => (s.sensors?.sensors ?? []).some((x) => re.test(x.name) && x.status === 1)

const live = new Map(water.filter((s) => !s.greatlakes).map((s) => [s.id, s]))
const zones: string[] = []
const zi = (z: string) => (zones.includes(z) ? zones.indexOf(z) : zones.push(z) - 1)
const seen = new Set<string>()
const stations = tide
  .filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng) && !seen.has(s.id) && seen.add(s.id))
  .map((s) => {
    const st = s.state || nearState(s.lat, s.lng)
    const w = live.get(s.id)
    // bits: 1 harmonic (minute-by-minute predictions), 2 live water level, 4 wind, 8 water temperature, 16 pressure
    const bits = (s.type === 'R' ? 1 : 0) | (w ? 2 : 0) | (w && has(w, /wind/i) ? 4 : 0) | (w && has(w, /water temp/i) ? 8 : 0) | (w && has(w, /pressure/i) ? 16 : 0)
    return [s.id, tidy(s.name), st, r4(s.lat), r4(s.lng), zi(zone(st, s.timezonecorr ?? 0, s.lat, s.lng)), bits, s.type === 'S' ? (s.reference_id ?? '') : '']
  })
const seenC = new Set<string>()
// "W" stations are where the current is too weak and variable to predict.
const currents = flow.filter((s) => s.type !== 'W' && !seenC.has(s.id) && seenC.add(s.id)).map((s) => [s.id, tidy(s.name), r4(s.lat), r4(s.lng), s.type === 'H' ? 1 : 0])

const updatedAt = new Date().toISOString()
mkdirSync(DIR, { recursive: true })
writeFileSync(`${DIR}stations.json`, JSON.stringify({ updatedAt, zones, stations }))
writeFileSync(`${DIR}currents.json`, JSON.stringify({ updatedAt, stations: currents }))
console.log(`riptide: ${stations.length} tide stations (${stations.filter((s) => (s[6] as number) & 2).length} live), ${currents.length} current stations, zones ${zones.join(' ')}`)
