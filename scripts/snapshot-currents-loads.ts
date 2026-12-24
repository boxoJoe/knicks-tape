// Currents' Large Loads tab: what is filed, due and decided in every FERC docket about large
// loads, from eLibrary (FERC's document library, no key needed). Writes
// src/data/currents-loads.json. Run by the scheduled GitHub build.
//   node scripts/snapshot-currents-loads.ts
//
// The dockets named in src/data/large-loads.ts are always read. Twice a day a search of the
// library's descriptions adds tariff filings and petitions that name large or computing loads.
// Undecided dockets are read again every two hours, settled ones once a day; notices are read
// once and kept in .cache, so a normal run asks for little.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { areaOf, askedStart, EMPTY_LOADS, filingTitle, isNoise, loadStatus, noticeDue, setsDeadline, undecided, type LoadDocket, type LoadsData } from '../src/data/currents-loads.ts'
import { dayAdd, librarySearch } from '../src/data/currents-hot.ts'
import { LOAD_DOCKETS } from '../src/data/large-loads.ts'
import { ask, parallel, textOf, type Hit } from './elibrary.ts'

const OUT = new URL('../src/data/currents-loads.json', import.meta.url).pathname
const CACHE = new URL('../.cache/', import.meta.url).pathname
mkdirSync(CACHE, { recursive: true })
const read = <T,>(path: string, fallback: T): T => {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch {
    return fallback
  }
}
interface Store {
  /** when each docket was last read */
  read: Record<string, string>
  dockets: Record<string, LoadDocket>
  /** "accession docket" → the deadline printed there, '' when it prints none */
  notices: Record<string, string>
  searched: string
  found: string[]
}
const last = read<LoadsData>(OUT, EMPTY_LOADS)
const store: Store = { read: {}, dockets: Object.fromEntries(last.dockets.map((d) => [d.docket, d])), notices: {}, searched: '', found: last.dockets.filter((d) => d.found).map((d) => d.docket), ...read<Partial<Store>>(`${CACHE}currents-loads.json`, {}) }

const started = Date.now()
const stop = () => Date.now() - started > (process.env.FILL ? 1200e3 : 120e3)
const hours = (at?: string) => (at ? (Date.now() - Date.parse(at)) / 3600e3 : Infinity)
const problems: string[] = []
const today = new Date().toISOString().slice(0, 10)

// ---------- new dockets, by what the library says they are about ----------
const TERMS = ['"large load"', '"large loads"', '"computational load"', '"data center"', '"data centers"', '"high impact load"', '"co-located load"', '"co-located loads"']
if (hours(store.searched) > 12) {
  const found = new Set(store.found)
  let read = 0
  await parallel(TERMS, async (term) => {
    const r = await ask({ ...librarySearch({ from: dayAdd(today, -150), to: today }), searchText: term, searchDescription: true })
    read++
    // a filing or petition that opens a case, not a comment that mentions one
    for (const h of r.hits) if (h.k === 'filing' && /submits tariff filing|^petition of|^complaint/i.test(h.t)) for (const d of h.dockets.slice(0, 1)) if (/^(ER|EL|RD|RR|RM|AD)/.test(d) && !(d in LOAD_DOCKETS)) found.add(d)
  }, { n: 2, stop, fail: (m) => problems.push(m) })
  if (read === TERMS.length) store.searched = new Date().toISOString()
  store.found = [...found]
}

// ---------- each docket ----------
const PAGE = 200
async function readDocket(docket: string) {
  const first = await ask(librarySearch({ docket, size: PAGE }))
  const hits: Hit[] = [...first.hits]
  // the library answers "0 results" cleanly when it is unwell; a docket never empties
  if (!hits.length) throw new Error(`${docket} came back empty`)
  for (let page = 2; page <= Math.min(6, Math.ceil(first.total / PAGE)); page++) hits.push(...(await ask(librarySearch({ docket, size: PAGE, page }))).hits)
  const own = [...new Map(hits.map((h) => [h.id, h])).values()].sort((a, b) => b.d.localeCompare(a.d) || b.id.localeCompare(a.id))
  const real = own.filter((h) => !isNoise(h.t))
  const tariff = real.filter((h) => h.k === 'filing' && /submits tariff filing/i.test(h.t))
  // the first tariff filing, petition or complaint; else the first thing FERC or anyone else put there
  const mine = real.filter((h) => (h.k === 'filing' || h.k === 'issuance') && !/court of appeals|^notice/i.test(h.t))
  const opener = tariff.at(-1) ?? mine.filter((h) => /^petition|^complaint/i.test(h.t)).at(-1) ?? mine.filter((h) => /order\/opinion/i.test(h.cls) && !docket.startsWith('RM')).at(-1) ?? mine.at(-1) ?? own.at(-1)!
  const { status, by } = loadStatus(docket, own)

  // the newest notice that prints a deadline for this docket
  let due: string | undefined
  let dueBy: string | undefined
  for (const h of own.filter((x) => x.k === 'issuance' && setsDeadline(x.t))) {
    const key = `${h.id} ${docket}`
    if (!(key in store.notices)) {
      const file = h.files.find((f) => /DOCX/.test(f.type)) ?? h.files.find((f) => /PDF/.test(f.type))
      store.notices[key] = (file && noticeDue(await textOf(file), docket)) ?? ''
    }
    if (store.notices[key]) {
      due = store.notices[key]
      dueBy = h.id
      break
    }
  }
  const said = new Set<string>()
  const count = (k: Hit['k']) => own.filter((h) => h.k === k && !said.has(`${h.d}${h.t}`) && said.add(`${h.d}${h.t}`)).length
  const name = LOAD_DOCKETS[docket]
  const { who, title } = filingTitle(opener.t)
  // a rulemaking's first document may be anyone's; FERC's own order names it, and the date is the docket's first
  const rule = docket.startsWith('RM') ? mine.filter((h) => /order\/opinion/i.test(h.cls)).at(-1) : undefined
  const cut = (t: string) => (t.length > 220 ? `${t.slice(0, 219).replace(/\s+\S*$/, '')}…` : t)
  const d: LoadDocket = {
    docket, area: name?.area ?? areaOf(opener.t), topic: name?.topic, title: cut(rule?.t ?? title), who, filed: opener.d, id: (rule ?? opener).id,
    eff: tariff.map((h) => askedStart(h.t)).find(Boolean),
    status, by: by && { id: by.id, d: by.d, t: cut(by.t) }, due, dueBy,
    comments: count('comment'), protests: count('protest'), interventions: count('intervention'),
    recent: real.filter((h) => h.k !== 'intervention').slice(0, 5).map((h) => ({ id: h.id, d: h.d, k: h.k, t: cut(h.t) })),
    found: name ? undefined : true,
  }
  store.dockets[docket] = d
  store.read[docket] = new Date().toISOString()
}
const all = [...Object.keys(LOAD_DOCKETS), ...store.found.filter((d) => !(d in LOAD_DOCKETS))]
const due = all.filter((d) => hours(store.read[d]) > (!store.dockets[d] || undecided(store.dockets[d].status) ? 2 : 24)).sort((a, b) => (store.read[a] ?? '').localeCompare(store.read[b] ?? ''))
let done = 0
await parallel(due, async (d) => {
  await readDocket(d)
  done++
}, { n: 2, stop, fail: (m) => problems.push(m) })
writeFileSync(`${CACHE}currents-loads.json`, JSON.stringify(store))

const dockets = all.map((d) => store.dockets[d]).filter(Boolean).sort((a, b) => b.filed.localeCompare(a.filed))
for (const p of [...new Set(problems)].slice(0, 4)) console.log(`FAIL large loads: ${p}`)
// the first run may stop short; the named dockets are the least worth publishing
if (dockets.length < Object.keys(LOAD_DOCKETS).length * 0.8) console.log(`large loads: only ${dockets.length} of ${all.length} dockets on file, keeping the last copy`)
else {
  // the file says when the library last answered, not when this ran
  const at = Object.values(store.read).sort().at(-1) ?? last.updatedAt
  writeFileSync(OUT, JSON.stringify({ updatedAt: at, dockets } satisfies LoadsData))
  console.log(`ok   large loads: ${dockets.length} dockets (${done} read this run, ${store.found.length} found by search), ${dockets.filter((d) => undecided(d.status)).length} undecided`)
}
