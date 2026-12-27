// The grid atlas: every named US substation, transmission line (60 kV and up) and power plant, from
// files published with the app (public/currents-atlas, built by scripts/geo/build-currents-atlas.py
// from OpenStreetMap by way of Overture Maps). It is what makes the map searchable by name, and what
// places a constraint or an outage that is known only by the stations in its name.
import { placeKey } from './currents-grid.ts'
import type { IsoId } from './currents.ts'

export type LngLat = [number, number]
interface Base {
  /** Its place in the atlas list of its kind. */
  i: number
  name: string
  owner: string
  state: string
  /** The grid footprint it sits in: an operator's id or a planning region's; '' when unknown. */
  grid: string
  at: LngLat
  /** OpenStreetMap id, e.g. "w123". */
  osm: string
}
export interface Sub extends Base { kind: 'sub'; kv: number[]; type: string }
export interface Line extends Base {
  kind: 'line'
  kv: number[]
  /** True when the name is the line's own; otherwise it is made from the substations at its ends. */
  named: boolean
  ref: string[]
  /** Named substations it ends in (places in Atlas.subs). */
  ends: number[]
  miles: number
  circuits: number
  underground: boolean
}
export interface Plant extends Base { kind: 'plant'; mw: number; fuel: string; since: string; eia: string }
export type Facility = Sub | Line | Plant
export interface Atlas {
  release: string
  subs: Sub[]
  lines: Line[]
  plants: Plant[]
  /** Lines ending at each substation. */
  linesAt: Map<number, Line[]>
}

type RawSub = [string, number[], number, string, string, number, number, string, string]
type RawLine = [string[], string[], number[], number[], number, string, string, number, number, number, number, number, string]
type RawPlant = [string, number, string, number, string, string, number, number, string, string, string]
interface Raw { release: string; ops: string[]; subs: RawSub[]; lines: RawLine[]; plants: RawPlant[] }

/** "Marcy Substation" is Marcy to everyone who would look for it. */
export const shortName = (s: string) => s.replace(/\s*\b(electrical |electric |transmission |distribution )?(sub-?station|switch(ing)? ?(yard|station)|sub)\b\.?/gi, '').replace(/\s+/g, ' ').trim() || s
export const kvText = (kv: number[]) => (kv.length ? `${kv.join('/')} kV` : 'voltage not recorded')

/** A plant EIA lists and the map's index does not: EIA number, name, MW, fuel, owner, state, grid, longitude, latitude, first year. */
export type MorePlant = [string, string, number, string, string, string, string, number, number, string]
/** The index with EIA's missing plants added, and EIA's number put on the ones that had none (by map id). */
export function withPlants(a: Atlas, more: MorePlant[] = [], numbers: Record<string, string> = {}): Atlas {
  const own = a.plants.map((p) => (!p.eia && numbers[p.osm] ? { ...p, eia: numbers[p.osm] } : p))
  return { ...a, plants: [...own, ...more.map((r, n): Plant => ({ kind: 'plant', i: own.length + n, eia: r[0], name: r[1], mw: r[2], fuel: r[3], owner: r[4], state: r[5], grid: r[6], at: [r[7], r[8]], since: r[9], osm: `eia:${r[0]}` }))] }
}
/** Whether two names open with the same telling word: "Millstone" and "Millstone Nuclear Power Station". */
export function sameStart(x: string, y: string) {
  const w = (s: string) => plain(s).split(' ').find((q) => q.length > 3 && !SKIP.has(q))
  return !!w(x) && w(x) === w(y)
}

export function unpackAtlas(raw: Raw): Atlas {
  const op = (n: number) => raw.ops[n] ?? ''
  const subs = raw.subs.map((r, i): Sub => ({ kind: 'sub', i, name: r[0], kv: r[1], owner: op(r[2]), state: r[3], grid: r[4], at: [r[5], r[6]], type: r[7], osm: r[8] }))
  const linesAt = new Map<number, Line[]>()
  const lines = raw.lines.map((r, i): Line => {
    const ends = r[2]
    const names = ends.map((e) => shortName(subs[e].name))
    const name = r[0][0] ?? (names.length > 1 ? names.join(' – ') : names.length ? `Line at ${names[0]}` : `Line ${r[1][0]}`)
    const l: Line = { kind: 'line', i, name, named: r[0].length > 0, ref: r[1], ends, kv: r[3], owner: op(r[4]), state: r[5], grid: r[6], miles: r[7], at: [r[8], r[9]], circuits: r[10], underground: r[11] === 1, osm: r[12] }
    for (const e of ends) linesAt.set(e, [...(linesAt.get(e) ?? []), l])
    return l
  })
  const plants = raw.plants.map((r, i): Plant => ({ kind: 'plant', i, name: r[0], mw: r[1], fuel: r[2], owner: op(r[3]), state: r[4], grid: r[5], at: [r[6], r[7]], since: r[8], eia: r[9], osm: r[10] }))
  return { release: raw.release, subs, lines, plants, linesAt }
}

const file = async <T,>(name: string): Promise<T> => {
  const r = await fetch(new URL(`./currents-atlas/${name}`, document.baseURI), { signal: AbortSignal.timeout(45000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return (await r.json()) as T
}
let atlas: Promise<Atlas> | null = null
/** The whole index, read once per visit (about 1.8 MB over the wire). */
export function loadAtlas(): Promise<Atlas> {
  atlas ??= file<Raw>('index.json').then(unpackAtlas)
  atlas.catch(() => (atlas = null))
  return atlas
}

const routeFiles = new Map<string, Promise<Record<string, string[]>>>()
const routesOf = (state: string) => {
  let p = routeFiles.get(state)
  if (!p) {
    routeFiles.set(state, (p = file<Record<string, string[]>>(`lines-${state}.json`)))
    p.catch(() => routeFiles.delete(state))
  }
  return p
}
/** Google's encoded polyline, at 4 decimals. */
export function decodeLine(s: string): LngLat[] {
  const out: LngLat[] = []
  let x = 0
  let y = 0
  let i = 0
  const next = () => {
    let shift = 0
    let v = 0
    let b: number
    do {
      b = s.charCodeAt(i++) - 63
      v |= (b & 0x1f) << shift
      shift += 5
    } while (b >= 0x20)
    return v & 1 ? ~(v >> 1) : v >> 1
  }
  while (i < s.length) {
    y += next()
    x += next()
    out.push([x / 1e4, y / 1e4])
  }
  return out
}
/** The rarer facts recorded on a line or substation, by its map id. */
export interface LineDetail {
  /** year in service, or first to last where its stretches differ */
  since?: string
  /** the share of its length, in percent, that carries a date, when not all of it does */
  part?: number
  /** wires per phase: "single", "double" */
  bundle?: string
  conductor?: string
  cables?: string
  dc?: 1
  /** percent underground, when only some of it is */
  under?: number
  owner?: string
  operators?: string[]
  alt?: string
  system?: string
  checked?: string
}
export interface SubDetail { since?: string; rating?: string; ref?: string; place?: string; indoor?: 1; gas?: 1; checked?: string }
export interface Details { lines: Record<string, LineDetail>; subs: Record<string, SubDetail> }
let details: Promise<Details> | null = null
/** Read when the first card opens (about 260 KB over the wire). */
export function loadDetails(): Promise<Details> {
  details ??= file<Details>('details.json')
  details.catch(() => (details = null))
  return details
}

/** Where a line runs. */
export const routeOf = async (l: Line): Promise<LngLat[][]> => ((await routesOf(l.state))[l.i] ?? []).map(decodeLine)

// ---------- distance ----------
const MI = 69.17
export function milesApart(a: LngLat, b: LngLat) {
  return Math.hypot((a[0] - b[0]) * MI * Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180)), (a[1] - b[1]) * MI)
}
function milesToSegment(p: LngLat, a: LngLat, b: LngLat) {
  const k = Math.cos(p[1] * (Math.PI / 180))
  const [ax, ay, bx, by] = [(a[0] - p[0]) * k, a[1] - p[1], (b[0] - p[0]) * k, b[1] - p[1]]
  const [dx, dy] = [bx - ax, by - ay]
  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(ax + t * dx, ay + t * dy) * MI
}
// ---------- what a stretch of map holds ----------
/** west, south, east, north */
export type Box = [number, number, number, number]
export const inBox = (p: LngLat, b: Box) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3]
/** Whether a path passes through a box, even where none of its points fall inside. */
export function crosses(path: LngLat[], b: Box): boolean {
  if (path.some((p) => inBox(p, b))) return true
  for (let i = 1; i < path.length; i++) {
    const [p, q] = [path[i - 1], path[i]]
    let [from, to] = [0, 1]
    for (const k of [0, 1] as const) {
      const d = q[k] - p[k]
      const [t1, t2] = [(b[k] - p[k]) / d, (b[k + 2] - p[k]) / d]
      if (!d) {
        if (p[k] < b[k] || p[k] > b[k + 2]) to = -1
      } else {
        from = Math.max(from, Math.min(t1, t2))
        to = Math.min(to, Math.max(t1, t2))
      }
    }
    if (from <= to) return true
  }
  return false
}
/** The lines that run through a box; `missing` when a state's routes did not load. */
export async function linesIn(a: Atlas, b: Box): Promise<{ lines: Line[]; missing: boolean }> {
  const mid: LngLat = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]
  const reach = milesApart([b[0], b[1]], [b[2], b[3]]) / 2
  const near = a.lines.filter((l) => milesApart(l.at, mid) <= l.miles + reach)
  let missing = false
  const hit = await Promise.all(near.map((l) => routeOf(l).then((parts) => parts.some((p) => crosses(p, b)), () => ((missing = true), false))))
  return { lines: near.filter((_, i) => hit[i]), missing }
}

/** The atlas line running past a point: of the right voltage where that is known, and within reach miles. */
export async function lineNear(a: Atlas, p: LngLat, reach: number, kv?: number): Promise<Line | null> {
  const near = a.lines.filter((l) => (!kv || !l.kv.length || l.kv.includes(kv)) && milesApart(l.at, p) <= l.miles + reach)
  let best: { l: Line; d: number } | null = null
  for (const l of near) {
    const parts = await routeOf(l).catch(() => [])
    for (const part of parts) for (let i = 1; i < part.length; i++) {
      const d = milesToSegment(p, part[i - 1], part[i])
      // side by side on one tower: a line with a name of its own beats one without
      if (d <= reach && (!best || d < best.d - 0.02 || (d < best.d + 0.02 && l.named && !best.l.named))) best = { l, d }
    }
  }
  return best?.l ?? null
}
/** The nearest of a list to a point, within some miles, nearest first. */
export function nearest<T extends { at: LngLat }>(list: T[], p: LngLat, reach: number, limit = 1): { x: T; d: number }[] {
  const lat = reach / MI
  return list
    .filter((x) => Math.abs(x.at[1] - p[1]) <= lat)
    .map((x) => ({ x, d: milesApart(x.at, p) }))
    .filter((x) => x.d <= reach)
    .sort((a, b) => a.d - b.d)
    .slice(0, limit)
}

// ---------- search ----------
export const STATES: Record<string, string> = Object.fromEntries('Alabama:AL,Arizona:AZ,Arkansas:AR,California:CA,Colorado:CO,Connecticut:CT,Delaware:DE,Florida:FL,Georgia:GA,Idaho:ID,Illinois:IL,Indiana:IN,Iowa:IA,Kansas:KS,Kentucky:KY,Louisiana:LA,Maine:ME,Maryland:MD,Massachusetts:MA,Michigan:MI,Minnesota:MN,Mississippi:MS,Missouri:MO,Montana:MT,Nebraska:NE,Nevada:NV,Ohio:OH,Oklahoma:OK,Oregon:OR,Pennsylvania:PA,Tennessee:TN,Texas:TX,Utah:UT,Vermont:VT,Virginia:VA,Washington:WA,Wisconsin:WI,Wyoming:WY'.split(',').map((x) => [x.split(':')[0].toLowerCase(), x.split(':')[1]]))
export const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const SKIP = new Set(['substation', 'sub', 'station', 'line', 'transmission', 'kv', 'to', 'the', 'and', 'power', 'plant', 'switchyard'])

const hayOf = new WeakMap<Atlas, { f: Facility; name: string; hay: string }[]>()
function haystack(a: Atlas) {
  let h = hayOf.get(a)
  if (!h) {
    h = [
      ...a.subs.map((f) => ({ f: f as Facility, name: plain(shortName(f.name)), hay: ` ${plain(f.name)} ` })),
      ...a.lines.map((f) => ({ f: f as Facility, name: plain(f.name), hay: ` ${plain(`${f.name} ${f.ref.join(' ')} ${f.ends.map((e) => a.subs[e].name).join(' ')}`)} ` })),
      ...a.plants.map((f) => ({ f: f as Facility, name: plain(f.name), hay: ` ${plain(f.name)} ` })),
    ]
    hayOf.set(a, h)
  }
  return h
}
export type Kind = Facility['kind']
/**
 * Facilities whose name holds every word typed, best first. A voltage ("345", "345kv"), a state ("NY",
 * "Ohio") or an owner narrows the list; "marcy - new scotland" finds the line between the two.
 */
export function searchAtlas(a: Atlas, q: string, opts: { kind?: Kind; limit?: number; near?: LngLat } = {}): { hits: Facility[]; total: number } {
  const words = plain(q.replace(/(\d)\s*kv\b/gi, '$1')).split(' ').filter(Boolean)
  const named = words.filter((w) => !SKIP.has(w))
  const terms = named.length ? named : words
  if (!terms.length || terms.join('').length < 2) return { hits: [], total: 0 }
  const whole = terms.join(' ')
  const found: { f: Facility; s: number }[] = []
  for (const { f, name, hay } of haystack(a)) {
    if (opts.kind && f.kind !== opts.kind) continue
    let inName = 0
    let ok = true
    for (const w of terms) {
      if (hay.includes(` ${w}`)) {
        inName += hay.includes(` ${w} `) ? 2 : 1
        continue
      }
      const kv = Number(w)
      if (kv >= 10 && 'kv' in f && f.kv.some((v) => Math.round(v) === kv)) continue
      if (inName || terms.length > 1) {
        if (w.length === 2 && f.state.toLowerCase() === w) continue
        if (STATES[w] === f.state) continue
        if (w.length > 2 && ` ${plain(f.owner)} `.includes(` ${w}`)) continue
      }
      ok = false
      break
    }
    if (!ok || !inName) continue
    const top = 'kv' in f ? (f.kv[0] ?? 0) : f.mw / 4
    const s = (name === whole ? 60 : name.startsWith(whole) ? 25 : 0) + (inName / terms.length) * 10 + Math.min(12, top / 45) + (f.kind === 'sub' ? 6 : f.kind === 'line' && f.ends.length > 1 ? 3 : 0) + (opts.near ? Math.max(0, 8 - milesApart(f.at, opts.near) / 60) : 0)
    found.push({ f, s })
  }
  found.sort((x, y) => y.s - x.s || x.f.name.localeCompare(y.f.name))
  return { hits: found.slice(0, opts.limit ?? 30).map((x) => x.f), total: found.length }
}

// ---------- placing a facility by name ----------
interface PlaceIndex { exact: Map<string, Sub[]>; byLetter: Map<string, { key: string; s: Sub }[]> }
const places = new WeakMap<Atlas, Map<string, PlaceIndex>>()
function placeIndex(a: Atlas, grid: string): PlaceIndex {
  let m = places.get(a)
  if (!m) places.set(a, (m = new Map()))
  let ix = m.get(grid)
  if (!ix) {
    ix = { exact: new Map(), byLetter: new Map() }
    for (const s of a.subs) {
      if (grid && s.grid !== grid) continue
      const key = placeKey(s.name)
      if (key.length < 3) continue
      ix.exact.set(key, [...(ix.exact.get(key) ?? []), s])
      ix.byLetter.set(key[0], [...(ix.byLetter.get(key[0]) ?? []), { key, s }])
    }
    m.set(grid, ix)
  }
  return ix
}
/** Whether an operator's eight-letter station code ("MILL_PD", "DEERFLD", "W_KNGSTN") can stand for a name. */
export function codeFits(code: string, key: string): boolean {
  const c = code.toUpperCase().replace(/[^A-Z]+/g, ' ').trim().split(' ')
  const k = key.replace(/[^A-Z ]/g, '').trim().split(' ')
  if (c.join('').length < 5 || c.length !== k.length) return false
  return c.every((x, n) => {
    if (x[0] !== k[n][0] || x.length > k[n].length) return false
    let i = 0
    for (const ch of k[n]) if (ch === x[i]) i++
    // the letters in order, and enough of them: a lone initial only stands for a compass word
    return i === x.length && (x.length >= Math.min(4, k[n].length - 1) || (x.length === 1 && /^(NORTH|SOUTH|EAST|WEST)$/.test(k[n])) || (k.length > 1 && x.length >= 2 && k[n].length <= 5))
  })
}
const VAGUE = new Set(['CENTRAL', 'NORTH', 'SOUTH', 'EAST', 'WEST', 'MAIN', 'EXPORT', 'IMPORT', 'TOTAL', 'INTERFACE', 'ZONE', 'AREA'])
export interface Placed { subs: Sub[]; pts: LngLat[]; /** Read from a shortened station code rather than a full name. */ guess: boolean }
/**
 * Where a named facility is: both ends when two substations are named, one point when one is. A name shared
 * by several substations counts only when the voltage or the other end settles which is meant.
 */
export function placeName(a: Atlas, whole: string, grid: IsoId | '' = '', kv?: number): Placed | null {
  // "A - B FLO C": the limit is on A - B; what follows is the outage it guards against
  const facility = whole.split(/[\s_]+(?:FLO|FTLO|L\/O|FOR LOSS OF)[\s_]+/i)[0]
  const ix = placeIndex(a, grid)
  const volts = kv ?? Number(facility.match(/\b(765|500|345|230|161|138|115|69)(\.0)?\b/)?.[1] ?? 0)
  const words = placeKey(facility).split(' ').filter(Boolean)
  const got: { list: Sub[]; key: string; from: number; guess: boolean }[] = []
  const used = new Set<number>()
  const right = (l: Sub[]) => {
    const v = volts ? l.filter((s) => s.kv.includes(volts)) : []
    return v.length ? v : l
  }
  for (let n = Math.min(4, words.length); n >= 1 && got.length < 2; n--)
    for (let i = 0; i + n <= words.length && got.length < 2; i++) {
      if (words.slice(i, i + n).some((_, k) => used.has(i + k))) continue
      const key = words.slice(i, i + n).join(' ')
      const list = key.length >= 4 ? ix.exact.get(key) : undefined
      if (!list || got.some((g) => g.key === key)) continue
      got.push({ list: right(list), key, from: i, guess: false })
      for (let k = i; k < i + n; k++) used.add(k)
    }
  if (got.length < 2)
    // station codes: words joined by an underscore stay together ("SANDY_PD")
    for (const m of facility.toUpperCase().matchAll(/[A-Z][A-Z]*(?:_[A-Z]+)*/g)) {
      if (got.length >= 2) break
      const key = placeKey(m[0])
      const from = words.indexOf(key.split(' ')[0])
      if (key.length < 5 || from < 0 || used.has(from)) continue
      const fits = (ix.byLetter.get(key[0]) ?? []).filter((x) => codeFits(m[0].replace(/_/g, ' '), x.key)).map((x) => x.s)
      const list = right(fits)
      if (list.length !== 1) continue
      got.push({ list, key, from, guess: true })
      used.add(from)
    }
  got.sort((x, y) => x.from - y.from)
  if (got.length === 2) {
    let best: { d: number; subs: Sub[] } | null = null
    for (const x of got[0].list) for (const y of got[1].list) {
      const d = x === y ? Infinity : milesApart(x.at, y.at)
      if (!best || d < best.d) best = { d, subs: [x, y] }
    }
    if (best && best.d <= 250) return { subs: best.subs, pts: best.subs.map((s) => s.at), guess: got.some((g) => g.guess) }
    return null
  }
  // "CENTRAL EAST" is an interface, not the substation called Central
  if (got.length === 1 && got[0].list.length === 1 && !VAGUE.has(got[0].key)) return { subs: got[0].list, pts: [got[0].list[0].at], guess: got[0].guess }
  return null
}
/** The atlas line joining two substations, of the voltage asked for when there is one. */
export function lineBetween(a: Atlas, x: Sub, y: Sub, kv?: number): Line | undefined {
  const l = (a.linesAt.get(x.i) ?? []).filter((q) => q.ends.includes(y.i))
  return l.find((q) => kv && q.kv.includes(kv)) ?? l.sort((p, q) => p.ends.length - q.ends.length)[0]
}
