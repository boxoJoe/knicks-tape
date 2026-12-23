// Currents' hot filings: counts the comments, protests and interventions filed in
// every FERC docket, from eLibrary (FERC's document library, no key needed).
// Writes src/data/currents-hot.json. Run by the scheduled GitHub build.
//   node scripts/snapshot-currents-hot.ts
//
// The library is read one filing day at a time and kept in .cache, so a normal run
// asks for a handful of pages: today and yesterday every half hour, the rest of the
// week once a day (late postings), older days never again. The first runs fill in
// the past month a few days at a time, newest first; only the unbroken stretch of
// days on file is counted, and the app says how far back that goes.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { baseDocket, localDay, type CurrentsData, type IsoId } from '../src/data/currents.ts'
import { countDockets, dayAdd, describeDocket, ELIBRARY_SEARCH, hotCount, librarySearch, parseLibrary, type HotData, type HotDocket, type LibDoc } from '../src/data/currents-hot.ts'

const OUT = new URL('../src/data/currents-hot.json', import.meta.url).pathname
const CUR = new URL('../src/data/currents.json', import.meta.url).pathname
const CACHE = new URL('../.cache/', import.meta.url).pathname
mkdirSync(CACHE, { recursive: true })
const read = <T,>(path: string, fallback: T): T => {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch {
    return fallback
  }
}
const DAYS = 30
const PAGE = 200
const PAGES_PER_RUN = 40
const RUN_MS = 110e3
const started = Date.now()
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

let pages = 0
const spent = () => pages >= PAGES_PER_RUN || Date.now() - started > RUN_MS
async function search(o: Parameters<typeof librarySearch>[0]) {
  if (pages++) await sleep(400)
  for (let tries = 0; ; tries++) {
    const r = await fetch(ELIBRARY_SEARCH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'Currents/0.1 (grid monitor; https://github.com/boxoJoe/knicks-tape)' },
      body: JSON.stringify(librarySearch({ size: PAGE, ...o })),
      signal: AbortSignal.timeout(25000),
    })
    if (r.ok) return parseLibrary(await r.json())
    if (r.status < 500 || tries >= 2) throw new Error(`eLibrary HTTP ${r.status}`)
    await sleep(1500 * (tries + 1))
  }
}

// ---------- the library, a day at a time ----------
type Store = Record<string, { at: string; docs: LibDoc[] }>
const store = read<Store>(`${CACHE}currents-library.json`, {})
const today = localDay('America/New_York').ymd.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')
const days = Array.from({ length: DAYS }, (_, i) => dayAdd(today, -i))
const due = days.filter((d, age) => {
  const had = store[d]
  if (!had) return true
  const hours = (Date.now() - Date.parse(had.at)) / 3600e3
  return age <= 1 ? hours > 0.5 : age <= 7 ? hours > 24 : false
})
let trouble = ''
let readDays = 0
for (const d of due) {
  if (spent()) break
  try {
    const docs = new Map<string, LibDoc>()
    let seen = 0
    for (let page = 1; ; page++) {
      const r = await search({ from: d, to: d, page })
      seen += r.hits
      for (const x of r.docs) if (x.date === d) docs.set(x.id, x)
      if (!r.hits || seen >= r.total) break
      // a day is kept only when read to the end: half a day would undercount
      if (Date.now() - started > RUN_MS + 20e3) throw new Error('ran out of time mid-day')
    }
    const old = store[d]?.docs.length ?? 0
    if (docs.size < old * 0.8) throw new Error(`${d} came back short (${docs.size}, had ${old})`)
    store[d] = { at: new Date().toISOString(), docs: [...docs.values()] }
    readDays++
  } catch (e) {
    trouble = (e as Error).message
    break
  }
}
for (const d of Object.keys(store)) if (!days.includes(d)) delete store[d]
writeFileSync(`${CACHE}currents-library.json`, JSON.stringify(store))

// ---------- count the unbroken stretch ending at the newest day on file ----------
const last = read<HotData | null>(OUT, null)
const to = days.find((d) => store[d])
let from = to
while (from && store[dayAdd(from, -1)]) from = dayAdd(from, -1)
const span = to && from ? Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1 : 0
const lastSpan = last?.from ? Math.round((Date.parse(last.to) - Date.parse(last.from)) / 864e5) + 1 : 0
// A changed search format answers "0 results" instead of an error; a real month always has filings.
const any = days.some((d) => store[d]?.docs.length)
const log = (s: string) => console.log(`${trouble ? `FAIL FERC library: ${trouble}\n` : ''}${s}`)

if (!to || !from || !any || span < 7 || (span < lastSpan && dayAdd(last!.to, 2) >= today)) {
  log(`FERC library: ${span} days on file, ${readDays} read this run (${pages} pages); keeping the last count`)
} else {
  const all = days.filter((d) => d >= from && d <= to).flatMap((d) => store[d].docs)
  const counted = countDockets(all, from, to).filter((h) => hotCount(h, DAYS).said >= 2 || hotCount(h, DAYS).interventions >= 5)
  // the busiest in each group over each window the app offers
  const pick = new Set<HotDocket>()
  for (const g of ['electric', 'gas', 'hydro'] as const)
    for (const w of [7, 14, 30]) counted.filter((h) => h.group === g && hotCount(h, w).said + hotCount(h, w).interventions > 0).sort((a, b) => hotCount(b, w).said - hotCount(a, w).said || hotCount(b, w).interventions - hotCount(a, w).interventions).slice(0, g === 'electric' ? 40 : 12).forEach((h) => pick.add(h))

  // What each docket is: the library's description of the filing that opened it, else FERC's notice of the filing.
  type Name = { title: string; who?: string; iso?: IsoId } | { none: string }
  const names = read<Record<string, Name>>(`${CACHE}currents-docket-names.json`, {})
  const filings = existsSync(CUR) ? read<Partial<CurrentsData>>(CUR, {}).filings ?? [] : []
  for (const h of pick) {
    const f = filings.filter((x) => baseDocket(x.docket) === h.docket).sort((a, b) => (a.filed ?? '').localeCompare(b.filed ?? ''))[0]
    const known = names[h.docket]
    if ((!known || ('none' in known && Date.now() - Date.parse(known.none) > 7 * 864e5)) && !spent()) {
      try {
        // newest first, so the filing that opened the docket is on the last page
        const first = await search({ docket: h.docket })
        const lastPage = Math.ceil(first.total / PAGE)
        const docs = lastPage > 1 ? (await search({ docket: h.docket, page: lastPage })).docs : first.docs
        names[h.docket] = describeDocket(docs, h.docket) ?? { none: new Date().toISOString() }
      } catch (e) {
        trouble ||= (e as Error).message
      }
    }
    const n = names[h.docket]
    if (n && 'title' in n) Object.assign(h, n)
    else if (f) Object.assign(h, { title: f.description, who: f.applicant, iso: f.iso })
  }
  writeFileSync(`${CACHE}currents-docket-names.json`, JSON.stringify(names))
  const data: HotData = { updatedAt: new Date().toISOString(), from, to, dockets: [...pick] }
  const json = JSON.stringify(data)
  writeFileSync(OUT, json)
  log(`ok   FERC library: ${all.length} documents ${from} to ${to}, ${readDays} days read this run (${pages} pages); ${data.dockets.length} dockets, ${data.dockets.filter((h) => h.title).length} named (${Math.round(json.length / 1024)} KB)`)
}
