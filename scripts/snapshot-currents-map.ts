// Currents' live map: what is on file for each plant and line beyond the map itself.
// Run by the scheduled GitHub build; no keys needed.
//   node scripts/snapshot-currents-map.ts
// Writes src/data/currents-fleet.json (EIA's monthly list of every generating unit: running, planned and
// retired, with each plant's last twelve reported months of output) and src/data/currents-mapfacts.json
// (capacity credited by PJM, ISO New England and California ISO, and New England's line and transformer list).
//
// These sources change monthly or less. Each is looked at once a day, and downloaded only when a newer
// edition is posted. A source that fails keeps what was read from it last time.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { nearest, placeName, plain, sameStart, unpackAtlas, type MorePlant } from '../src/data/currents-atlas.ts'
import { matchCredits, packFleet, parseEia860m, parseEia923, parseElcc, parseNqc, parsePtf, parseScc, unpackFleet, type ClassRatings, type Credit, type CreditRow, type FleetFile, type FleetPlant, type LineAsset, type GearAsset, type MapFacts, type PlantName } from '../src/data/currents-units.ts'
import { UA } from './elibrary.ts'
import { pdfLines } from './pdf.ts'
import { readXlsx, unzip } from './xlsx.ts'

const path = (p: string) => new URL(p, import.meta.url).pathname
const OUT = path('../src/data/currents-mapfacts.json')
const OUT_FLEET = path('../src/data/currents-fleet.json')
const CACHE = path('../.cache/')
mkdirSync(CACHE, { recursive: true })
const read = <T,>(file: string, fallback: T): T => {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T
  } catch {
    return fallback
  }
}
const now = new Date().toISOString()
const log: string[] = []
interface State {
  /** when each source was last looked at */
  seen: Record<string, string>
  /** the edition last read from it */
  had: Record<string, string>
  scc?: CreditRow[]
  nqc?: CreditRow[]
  /** by EIA plant number: month, MWh */
  output?: Record<string, Record<string, number>>
}
const STATE = `${CACHE}currents-map.json`
const state: State = { seen: {}, had: {}, ...read<Partial<State>>(STATE, {}) }
const last = read<Partial<MapFacts>>(OUT, {})
const facts: MapFacts = { updatedAt: now, sources: last.sources ?? {}, elcc: last.elcc ?? [], credits: last.credits ?? {}, lines: last.lines ?? {}, transformers: last.transformers ?? {} }
const lastFleet = read<FleetFile | null>(OUT_FLEET, null)
let fleet: FleetPlant[] = lastFleet?.plants?.length ? unpackFleet(lastFleet) : []
let fleetMeta = { month: lastFleet?.month ?? '', url: lastFleet?.url ?? '' }
let changed = false

async function get(url: string, ms = 90000) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: AbortSignal.timeout(ms) })
  if (!r.ok) throw new Error(`HTTP ${r.status} from ${new URL(url).host}`)
  return r
}
const page = async (url: string) => (await get(url, 30000)).text()
const file = async (url: string) => Buffer.from(await (await get(url)).arrayBuffer())
/** Looks at a source once in `hours` (hourly after a failure); `job` returns whether it had anything new. */
async function source(key: string, hours: number, missing: boolean, job: () => Promise<boolean>) {
  const age = state.seen[key] ? Date.now() - Date.parse(state.seen[key]) : Infinity
  const failed = state.seen[`${key} failed`] ? Date.now() - Date.parse(state.seen[`${key} failed`]) : Infinity
  if ((!missing && age < hours * 3600e3) || failed < 3600e3) return
  // the edition on record is worth nothing if what was read from it is gone
  if (missing) delete state.had[key]
  try {
    if (await job()) changed = true
    state.seen[key] = now
    delete state.seen[`${key} failed`]
  } catch (e) {
    state.seen[`${key} failed`] = now
    log.push(`FAIL ${key}: ${(e as Error).message.slice(0, 180)}`)
  }
}

const raw = read<Parameters<typeof unpackAtlas>[0] | null>(path('../public/currents-atlas/index.json'), null)
if (!raw) throw new Error('no atlas')
const atlas = unpackAtlas(raw)

// ---------- EIA: every generating unit, and what each plant made ----------
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const EIA = 'https://www.eia.gov/electricity/data'
await source('EIA-860M', 24, !fleet.length, async () => {
  const h = await page(`${EIA}/eia860m/`)
  const editions = [...h.matchAll(/href="([^"]*?\/?([a-z]+)_generator(20\d\d)\.xlsx)"/gi)].flatMap((m) => {
    const mo = MONTHS.indexOf(m[2].toLowerCase()) + 1
    return mo ? [{ url: new URL(m[1], `${EIA}/eia860m/`).href, month: `${m[3]}-${String(mo).padStart(2, '0')}` }] : []
  }).sort((a, b) => b.month.localeCompare(a.month))
  if (!editions.length) throw new Error('no monthly workbook listed')
  // EIA links the coming month before its workbook is there, and the address then answers with a web page
  let e = editions[0]
  let book: Buffer | null = null
  for (e of editions.slice(0, 3)) {
    if (state.had['EIA-860M'] === e.month) return false
    const b = await file(e.url).catch(() => null)
    if (b?.subarray(0, 2).toString('latin1') === 'PK') {
      book = b
      break
    }
  }
  if (!book) throw new Error('none of the newest workbooks opened')
  const list = parseEia860m(readXlsx(book, /^(Operating|Planned|Retired)$/i))
  const units = list.reduce((n, p) => n + p.running.length, 0)
  if (units < 15000) throw new Error(`only ${units} running units in ${e.month}`)
  fleet = list
  fleetMeta = { month: e.month, url: e.url }
  state.had['EIA-860M'] = e.month
  log.push(`ok   EIA-860M ${e.month}: ${list.length} plants, ${units} running units, ${list.reduce((n, p) => n + p.planned.length, 0)} planned`)
  return true
})
await source('EIA-923', 24, !state.output, async () => {
  const h = await page(`${EIA}/eia923/`)
  const zips = [...h.matchAll(/href="([^"]*f923_(20\d\d)\w*\.zip)"[^>]*?(?:title="([^"]*)")?/gi)].map((m) => ({ url: new URL(m[1], `${EIA}/eia923/`).href, year: m[2] })).sort((a, b) => b.year.localeCompare(a.year)).filter((x, i, a) => a.findIndex((y) => y.year === x.year) === i).slice(0, 2)
  if (!zips.length) throw new Error('no yearly file listed')
  const sizes: string[] = []
  for (const z of zips) {
    const r = await fetch(z.url, { method: 'HEAD', headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) })
    sizes.push(`${z.year}:${r.headers.get('last-modified') ?? r.headers.get('content-length') ?? ''}`)
  }
  const edition = sizes.join(' ')
  if (state.had['EIA-923'] === edition) return false
  const all: Record<string, Record<string, number>> = {}
  for (const z of zips) {
    const book = [...unzip(await file(z.url))].find(([n]) => /Schedules_2_3_4_5.*\.xlsx$/i.test(n))?.[1]
    if (!book) throw new Error(`no generation workbook in ${z.year}`)
    const sheet = readXlsx(book, /^Page 1 Gen/i)[0]
    if (!sheet) throw new Error(`no Page 1 in ${z.year}`)
    for (const [id, months] of parseEia923(sheet.rows)) all[id] = { ...(all[id] ?? {}), ...Object.fromEntries(months) }
  }
  if (Object.keys(all).length < 5000) throw new Error(`only ${Object.keys(all).length} plants`)
  // the year's file lists the months to come with no figures: the newest month with real output is the last one reported
  const total = new Map<string, number>()
  for (const p of Object.values(all)) for (const [m, v] of Object.entries(p)) total.set(m, (total.get(m) ?? 0) + v)
  const real = [...total].filter(([, v]) => v > 1e8).map(([m]) => m).sort().slice(-12)
  state.output = Object.fromEntries(Object.entries(all).map(([id, p]) => [id, Object.fromEntries(real.flatMap((m) => (p[m] === undefined ? [] : [[m, Math.round(p[m])]])))]))
  state.had['EIA-923'] = edition
  facts.sources.eia923 = { title: 'EIA Form 923, monthly output by plant', url: `${EIA}/eia923/`, asOf: real.at(-1) ?? '' }
  log.push(`ok   EIA-923: ${Object.keys(all).length} plants, ${real[0]} to ${real.at(-1)}`)
  return true
})

// ---------- capacity credit ----------
await source('PJM class ratings', 24, !facts.elcc.length, async () => {
  const at = 'https://www.pjm.com/planning/resource-adequacy-planning/effective-load-carrying-capability'
  const h = await page(at)
  const urls = [...new Set([...h.matchAll(/["'(]([^"'()]*(?:bra|3ia|2ia|1ia)-elcc-class-ratings[^"'()]*\.pdf)/gi)].map((m) => new URL(m[1], at).href))].sort()
  if (!urls.length) throw new Error('no class ratings listed')
  const edition = urls.join(' ')
  if (state.had['PJM class ratings'] === edition) return false
  const got: ClassRatings[] = []
  for (const url of urls) {
    const lines = (await pdfLines(await file(url), { to: 1 })).map((l) => l.bits.map((b) => b.s).join(' '))
    const r = parseElcc(lines, url)
    if (r) got.push(r)
  }
  if (!got.length) throw new Error('no class ratings read')
  // for a delivery year PJM has finished, its final ratings stand in place of the auction's
  facts.elcc = got.filter((r) => !(r.auction && got.some((x) => !x.auction && x.year === r.year))).sort((a, b) => a.year.localeCompare(b.year))
  state.had['PJM class ratings'] = edition
  facts.sources.pjm = { title: 'PJM ELCC class ratings', url: at, asOf: now.slice(0, 10) }
  log.push(`ok   PJM class ratings: ${facts.elcc.map((r) => `${r.year}${r.auction ? ' auction' : ''} (${Object.keys(r.rates).length})`).join(', ')}`)
  return true
})
/** The newest document on ISO New England's site whose address matches. */
async function isoneDoc(query: string, re: RegExp) {
  const j = (await (await get(`https://www.iso-ne.com/api/1/services/documents.json?query=${encodeURIComponent(query)}&start=0&rows=60&sort=publish_date_dt%20desc&file_type=XLSX`)).json()) as { documents: { path: string; publish_date_dt: string }[] }
  // the owners also post a restricted twin of their list; only the public one is wanted
  const d = j.documents.find((x) => re.test(x.path ?? '') && !/ceii/i.test(x.path))
  return d ? { url: `https://www.iso-ne.com${d.path}`, on: d.publish_date_dt.slice(0, 10) } : null
}
await source('ISO-NE claimed capability', 24, !state.scc, async () => {
  const d = await isoneDoc('seasonal claimed capability', /\/scc_[a-z]+_20\d\d\.xlsx$/i)
  if (!d) throw new Error('no monthly report listed')
  if (state.had['ISO-NE claimed capability'] === d.url) return false
  const r = parseScc(readXlsx(await file(d.url), /^SCC_Report_Current$/i))
  if (r.rows.length < 300) throw new Error(`only ${r.rows.length} generators`)
  state.scc = r.rows
  state.had['ISO-NE claimed capability'] = d.url
  facts.sources.scc = { title: 'ISO New England Seasonal Claimed Capability', url: d.url, asOf: r.asOf || d.on }
  log.push(`ok   ISO-NE claimed capability: ${r.rows.length} generators, ${r.asOf}`)
  return true
})
await source('CAISO qualifying capacity', 24, !state.nqc, async () => {
  const at = 'https://www.caiso.com/generation-transmission/resource-adequacy'
  const h = await page(at)
  const list = [...h.matchAll(/href="([^"]*final-net-qualifying-capacity-report-for-compliance-year-(20\d\d)[^"]*\.xlsx)"/gi)].map((m) => ({ url: new URL(m[1], at).href, year: m[2] }))
  // the year now running, not the one coming
  const d = list.find((x) => x.year === now.slice(0, 4))
  if (!d) throw new Error(`no list for ${now.slice(0, 4)}`)
  const mod = (await fetch(d.url, { method: 'HEAD', headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) })).headers.get('last-modified') ?? ''
  if (state.had['CAISO qualifying capacity'] === `${d.url} ${mod}`) return false
  const r = parseNqc(readXlsx(await file(d.url), /NQC List$/i))
  if (r.rows.length < 700) throw new Error(`only ${r.rows.length} resources`)
  state.nqc = r.rows
  state.had['CAISO qualifying capacity'] = `${d.url} ${mod}`
  facts.sources.nqc = { title: `California ISO Net Qualifying Capacity, ${r.year}`, url: d.url, asOf: mod ? new Date(mod).toISOString().slice(0, 10) : r.year }
  log.push(`ok   CAISO qualifying capacity ${r.year}: ${r.rows.length} resources`)
  return true
})

// ---------- New England's lines and transformers, with their ages ----------
await source('ISO-NE owners’ asset list', 24, !Object.keys(facts.lines).length, async () => {
  const d = await isoneDoc('ptf asset database', /neto_ptf_asset_database\.xlsx$/i)
  if (!d) {
    // posted once a year: the list of recent documents has moved past it, and what was read stands
    if (Object.keys(facts.lines).length) return false
    throw new Error('not listed')
  }
  if (state.had['ISO-NE owners’ asset list'] === d.url) return false
  const r = parsePtf(readXlsx(await file(d.url), /^Legend|Transmission Lines|Transformers/i))
  const lines: Record<string, LineAsset[]> = {}
  // "1355" on the map, "310" or "345-310" in the list: compared without spaces, dashes or case
  const no = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const NE = new Set(['CT', 'MA', 'ME', 'NH', 'RI', 'VT'])
  const mine = atlas.lines.filter((l) => NE.has(l.state))
  let placed = 0
  for (const a of r.lines) {
    const [from, to] = [a.from, a.to].map((x) => plain(x).split(' ')[0])
    const byNo = mine.filter((l) => l.ref.some((x) => x.split(';').some((y) => no(y) === no(a.no))) && l.kv.includes(a.kv))
    // a line number repeats between owners: it takes the state, or a station at one end, to settle whose it is
    const near = byNo.filter((l) => l.state === a.state || l.ends.some((e) => [from, to].includes(plain(atlas.subs[e].name).split(' ')[0])))
    let hits = near.length ? near : []
    if (hits.length > 1) {
      const ends = hits.filter((l) => l.ends.some((e) => [from, to].includes(plain(atlas.subs[e].name).split(' ')[0])))
      hits = ends
    }
    if (!hits.length) {
      const at = placeName(atlas, `${a.from.replace(/\b\d+[A-Z]?\b/g, '')} - ${a.to.replace(/\b\d+[A-Z]?\b/g, '')}`, 'ISONE', a.kv)
      if (at && !at.guess && at.subs.length === 2) hits = (atlas.linesAt.get(at.subs[0].i) ?? []).filter((l) => l.ends.includes(at.subs[1].i) && l.kv.includes(a.kv) && l.ends.length === 2 && !l.ref.length)
      if (hits.length > 1) hits = []
    }
    if (hits.length) placed++
    for (const l of hits) lines[l.osm] = [...(lines[l.osm] ?? []), a]
  }
  const transformers: Record<string, GearAsset[]> = {}
  let set = 0
  for (const t of r.transformers) {
    const at = placeName(atlas, t.sub.replace(/\b\d+[A-Z]?\b/g, ''), 'ISONE', Number(t.kv.split('/')[0]))
    if (!at || at.guess || at.subs.length !== 1 || at.subs[0].state !== t.state) continue
    set++
    transformers[at.subs[0].osm] = [...(transformers[at.subs[0].osm] ?? []), t]
  }
  if (placed < r.lines.length * 0.2) throw new Error(`only ${placed} of ${r.lines.length} lines found on the map`)
  facts.lines = lines
  facts.transformers = transformers
  state.had['ISO-NE owners’ asset list'] = d.url
  facts.sources.ptf = { title: 'New England transmission owners’ PTF asset list', url: d.url, asOf: d.on }
  log.push(`ok   ISO-NE owners’ asset list: ${placed} of ${r.lines.length} lines and ${set} of ${r.transformers.length} transformers placed`)
  return true
})

// ---------- put together ----------
if (changed) {
  const units = new Map(fleet.map((p) => [p.id, p]))
  const FUEL: [RegExp, string][] = [[/nuclear/i, 'nuclear'], [/solar/i, 'solar'], [/wind/i, 'wind'], [/batter/i, 'battery'], [/hydro/i, 'hydro'], [/coal/i, 'coal'], [/gas|petroleum/i, 'gas']]
  const kind = (p: FleetPlant) => FUEL.find(([re]) => p.running.some((u) => re.test(u.tech)))?.[1] ?? ''
  const mapped = new Set(atlas.plants.map((p) => p.eia))
  // EIA's plants that the index lacks: numbered where the index has the plant without a number, added where it has no plant
  const size = (p: FleetPlant) => p.running.reduce((n, u) => n + u.nameplate, 0)
  const bare = atlas.plants.filter((p) => !p.eia)
  // the index covers the lower 48
  const states = new Set([...atlas.subs, ...atlas.plants].map((x) => x.state).filter(Boolean))
  const MARKET: Record<string, string> = { ISNE: 'ISONE', NYIS: 'NYISO', PJM: 'PJM', MISO: 'MISO', SWPP: 'SPP', ERCO: 'ERCOT', CISO: 'CAISO' }
  const claims = new Map<string, FleetPlant[]>()
  const lost = fleet.filter((p) => !mapped.has(p.id) && states.has(p.state) && p.at[0] && size(p) > 0)
  const fits = new Map(lost.map((p) => [p.id, nearest(bare, p.at, 2.5, 20).map((x) => x.x).filter((x) => sameStart(x.name, p.name) && (!x.fuel || !kind(p) || x.fuel === kind(p) || (x.fuel === 'oil' && kind(p) === 'gas')))]))
  for (const p of lost) for (const x of fits.get(p.id)!) claims.set(x.osm, [...(claims.get(x.osm) ?? []), p])
  const numbers: Record<string, string> = {}
  for (const [osm, list] of claims) {
    const mw = bare.find((x) => x.osm === osm)!.mw
    // phases of one project share a name and a fence: only an equal size tells which is meant
    const same = mw ? list.filter((p) => Math.abs(size(p) - mw) < Math.max(1, mw * 0.03)) : []
    const one = same.length === 1 ? same[0] : list.length === 1 && fits.get(list[0].id)!.length === 1 ? list[0] : null
    if (one && !Object.values(numbers).includes(one.id)) numbers[osm] = one.id
  }
  const numbered = new Set(Object.values(numbers))
  facts.numbers = numbers
  facts.more = lost.filter((p) => !numbered.has(p.id) && size(p) >= 5).map((p): MorePlant => [p.id, p.name, Math.round(size(p) * 10) / 10, kind(p), p.owner, p.state, MARKET[p.ba] ?? nearest(atlas.subs, p.at, 30)[0]?.x.grid ?? '', p.at[0], p.at[1], p.running.map((u) => u.on.slice(0, 4)).filter(Boolean).sort()[0] ?? ''])
  log.push(`ok   plants the map index lacked: ${facts.more.length} added, ${numbered.size} given their EIA number`)
  const names: PlantName[] = atlas.plants.map((p) => {
    const id = p.eia || numbers[p.osm]
    const e = id ? units.get(id) : undefined
    return { key: id || `osm:${p.osm}`, state: p.state, names: [...new Set([p.name, ...(e ? [e.name] : [])])], mw: e ? Math.max(p.mw, e.running.reduce((n, u) => n + u.nameplate, 0)) : p.mw, fuel: p.fuel }
  })
  for (const p of fleet) if (!mapped.has(p.id) && !numbered.has(p.id) && p.running.length) names.push({ key: p.id, state: p.state, names: [p.name], mw: p.running.reduce((n, u) => n + u.nameplate, 0), fuel: kind(p) })
  const credits: Record<string, Credit> = {}
  for (const [iso, rows] of [['ISONE', state.scc], ['CAISO', state.nqc]] as const) {
    if (!rows) continue
    const got = matchCredits(rows, names, iso)
    Object.assign(credits, got)
    const n = Object.values(got).reduce((a, c) => a + c.names.length, 0)
    log.push(`ok   ${iso} credits: ${n} of ${rows.length} entries on ${Object.keys(got).length} plants, ${Math.round(Object.values(got).reduce((a, c) => a + (c.summer ?? c.months?.[7] ?? 0), 0)).toLocaleString()} of ${Math.round(rows.reduce((a, r) => a + (r.summer ?? r.months?.[7] ?? 0), 0)).toLocaleString()} MW`)
  }
  facts.credits = credits
  writeFileSync(OUT, JSON.stringify(facts))
  if (fleet.length) writeFileSync(OUT_FLEET, JSON.stringify({ ...packFleet(fleet, { updatedAt: now, ...fleetMeta }), output: state.output ?? {} }))
}
writeFileSync(STATE, JSON.stringify(state))
console.log(log.join('\n') || 'nothing due')
