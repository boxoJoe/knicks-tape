// Currents' formula rate desk: every transmission formula rate, annual update,
// return on equity and incentive filing of the past year, from FERC's eLibrary (no
// key needed). Writes src/data/currents-rates.json. Run by the scheduled GitHub build.
//   node scripts/snapshot-currents-rates.ts          (one run, about 100 seconds at most)
//   FILL=1 node scripts/snapshot-currents-rates.ts   (no time limit, for a first fill)
//
// The library is searched by the words its descriptions use for these filings. Each
// docket found is then looked up whole, for its protests and orders, and its cover
// letter and FERC's order are read once for the figures asked for and the ruling.
// What has been read stays in .cache, and a docket not reached this run keeps its
// last published entry.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { localDay } from '../src/data/currents.ts'
import { dayAdd, librarySearch } from '../src/data/currents-hot.ts'
import { caseStatus, openCase, RATE_TERMS, rateKind, rateSearch, orderedRoe, rateTitle, readAsks, readRuling, regionOf, settledBy, settledRoe, utilityOf, type Ask, type RateCase, type RateEvent, type RatesData, type RoeRuling } from '../src/data/currents-rates.ts'
import { ask, letterOf, parallel, readable, textOf, UA, type Hit } from './elibrary.ts'
import { lineText, pdfLines } from './pdf.ts'

const OUT = new URL('../src/data/currents-rates.json', import.meta.url).pathname
const CACHE = new URL('../.cache/', import.meta.url).pathname
mkdirSync(CACHE, { recursive: true })
const read = <T,>(path: string, fallback: T): T => {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch {
    return fallback
  }
}
const FILL = !!process.env.FILL
const RUN_MS = FILL ? 3600e3 : 100e3
const started = Date.now()
const spent = () => Date.now() - started > RUN_MS
let trouble = ''

// ---------- which dockets ----------
interface Store {
  /** when the whole year was last searched, and the last few days */
  year: string
  recent: string
  found: Record<string, Hit>
  dockets: Record<string, { at: string; docs: Hit[] }>
  letters: Record<string, Ask[]>
  rulings: Record<string, string>
  /** what each order or settlement paper says of the return on equity */
  returns: Record<string, { set?: ReturnType<typeof settledRoe>; did?: ReturnType<typeof orderedRoe> }>
}
const store: Store = { year: '', recent: '', found: {}, dockets: {}, letters: {}, rulings: {}, returns: {}, ...read<Partial<Store>>(`${CACHE}currents-rates.json`, {}) }
const save = () => writeFileSync(`${CACHE}currents-rates.json`, JSON.stringify(store))
const each = <T,>(list: T[], job: (x: T) => Promise<void>) =>
  // a run cut short keeps what it has read
  parallel(list, job, { stop: spent, tick: save, fail: (m) => (trouble ||= m) })
const hours = (at?: string) => (at ? (Date.now() - Date.parse(at)) / 3600e3 : 1e9)
const today = localDay('America/New_York').ymd.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')
const from = dayAdd(today, -395)
const whole = hours(store.year) > 24 * 7
if (whole || hours(store.recent) > 2) {
  let ok = 0
  let hits = 0
  await each(RATE_TERMS, async (term) => {
    for (let page = 1, seen = 0; page < 6; page++) {
      const r = await ask(rateSearch(term, whole ? from : dayAdd(today, -10), today, page))
      for (const h of r.hits) if (h.dockets.some((d) => rateKind(d, h.t))) store.found[h.id] = h
      seen += r.hits.length
      hits += r.hits.length
      if (!r.hits.length || seen >= r.total) break
    }
    ok++
  })
  // a changed search format answers "0 results" instead of an error
  if (ok === RATE_TERMS.length && hits) {
    store.recent = new Date().toISOString()
    if (whole) store.year = store.recent
  }
}
for (const [id, h] of Object.entries(store.found)) if (h.d < from) delete store.found[id]

// ---------- each docket whole ----------
const last = read<RatesData | null>(OUT, null)
const before = new Map((last?.cases ?? []).map((c) => [c.docket, c]))
const wanted = new Map<string, string>() // docket -> newest find
for (const h of Object.values(store.found))
  if (h.k === 'filing' || h.k === 'issuance') for (const d of h.dockets) if (rateKind(d, h.t) && (wanted.get(d) ?? '') < h.d) wanted.set(d, h.d)
const recentDocket = (d: string) => +d.slice(2, 4) >= +today.slice(2, 4) - 3
const due = [...wanted].filter(([d, newest]) => {
  const had = store.dockets[d]
  if (!had) return true
  const open = before.get(d) && openCase(before.get(d)!.status)
  return hours(had.at) > (open ? 8 : 24 * 6) || !had.docs.some((x) => x.d >= newest)
})
due.sort((a, b) => b[1].localeCompare(a[1]))
await each(due, async ([d]) => {
  const r = await ask(librarySearch({ docket: d, ...(recentDocket(d) ? {} : { from, to: today }) }))
  // keep what the case page needs: motions to intervene without a protest are only noise here
  if (r.hits.length) store.dockets[d] = { at: new Date().toISOString(), docs: r.hits.filter((h) => h.dockets.includes(d) && h.k !== 'intervention' && h.k !== 'answer').map((h) => ({ ...h, t: h.t.slice(0, 420), dockets: [d] })) }
})
for (const d of Object.keys(store.dockets)) if (!wanted.has(d)) delete store.dockets[d]

// ---------- the cases ----------
const isMain = (h: Hit) => h.k === 'filing' && /application|report\/form|tariff|petition|complaint/i.test(h.cls) && !/^(motion|request for (extension|rehearing)|errata|notice of|certificate|answer|status report)/i.test(h.t)
const plan: { c: RateCase; main: Hit }[] = []
for (const [docket] of wanted) {
  const docs = store.dockets[docket]?.docs
  if (!docs?.length) continue
  const mains = docs.filter(isMain).sort((a, b) => a.d.localeCompare(b.d) || a.id.localeCompare(b.id))
  const about = mains.filter((h) => rateKind(docket, h.t))
  const main = recentDocket(docket) ? (about.find((h) => h === mains[0]) ?? about[0]) : about.at(-1)
  if (!main) continue
  const kind = rateKind(docket, main.t)!
  const { title, effective } = rateTitle(main.t)
  const events: RateEvent[] = docs
    .filter((h) => h.d >= main.d || recentDocket(docket))
    .map((h): RateEvent => ({ d: h.d, id: h.id, t: h.t.replace(/ Filing Type ?: ?\d+$/, ''), k: h.k === 'issuance' ? 'order' : h.k === 'protest' ? 'protest' : h.k === 'comment' ? 'comment' : 'filing' }))
    .sort((a, b) => b.d.localeCompare(a.d) || b.id.localeCompare(a.id))
  const { status, by } = caseStatus(events, kind)
  const utility = utilityOf(main.t, main.by)
  if (!utility) continue
  const shown = events.filter((e) => e.k !== 'comment' && e.id !== by?.id && !/^combined notice/i.test(e.t)).slice(0, 7)
  plan.push({ main, c: { docket, utility, region: regionOf(utility, main.t), kind, title, filed: main.d, effective, id: main.id, status, by, asks: [], protests: events.filter((e) => e.k === 'protest').length, comments: events.filter((e) => e.k === 'comment').length, events: shown.map((e) => ({ ...e, t: e.t.length > 220 ? `${e.t.slice(0, 219)}…` : e.t })) } })
}
// newest and still open first; yearly updates after the contested cases
plan.sort((a, b) => Number(a.c.kind === 'update') - Number(b.c.kind === 'update') || b.c.filed.localeCompare(a.c.filed))
await each(plan.filter((p) => !store.letters[p.main.id]), async ({ main, c }) => {
  const f = letterOf(main)
  store.letters[main.id] = f ? readAsks(await textOf(f), c.kind) : []
})
await each(plan.filter((p) => p.c.by?.k === 'order' && p.c.status !== 'deficient' && store.rulings[p.c.by.id] === undefined), async ({ c }) => {
  const h = store.dockets[c.docket].docs.find((x) => x.id === c.by!.id)
  const f = h && readable(h)[0]
  store.rulings[c.by!.id] = (f && readRuling(await textOf(f))) ?? ''
})
for (const { c } of plan) {
  c.asks = store.letters[c.id] ?? (before.get(c.docket)?.id === c.id ? before.get(c.docket)!.asks : [])
  c.ruling = (c.by && store.rulings[c.by.id]) || (c.by && before.get(c.docket)?.by?.id === c.by.id ? before.get(c.docket)!.ruling : undefined) || undefined
  c.status = settledBy(c.status, c.ruling)
}

// ---------- what became of each return asked for ----------
// The newest order is often about a later compliance filing, so every order in the case is read.
const aboutRoe = plan.filter(({ c }) => c.kind !== 'update' && (c.status === 'settled' || c.asks.some((a) => a.k === 'base' || a.k === 'roe')))
const PAPER = /certification of .*settlement|settlement/i
const NOISE = /^(combined |errata |supplemental )?notice|^errata|delegat|tolling|chief judge|conference|status report|intervene|deficien|requesting additional information/i
const papers = (docket: string) =>
  (store.dockets[docket]?.docs ?? [])
    .filter((h) => !NOISE.test(h.t) && (h.k === 'issuance' || (PAPER.test(h.t) && h.k !== 'protest')))
    .sort((a, b) => a.d.localeCompare(b.d) || a.id.localeCompare(b.id))
await each(aboutRoe.flatMap(({ c }) => papers(c.docket)).filter((h) => !store.returns[h.id]), async (h) => {
  const f = readable(h)[0]
  const text = f ? await textOf(f) : ''
  store.returns[h.id] = { set: PAPER.test(h.t) && !/settlement judge procedures re/i.test(h.t) ? settledRoe(text) : undefined, did: h.k === 'issuance' ? orderedRoe(text) : undefined }
})
for (const { c } of aboutRoe) {
  const docs = papers(c.docket)
  // cut short before every paper was read: keep what the last run said
  if (docs.some((h) => !store.returns[h.id]) || !store.dockets[c.docket]) {
    c.roe = before.get(c.docket)?.roe
    continue
  }
  let roe: RoeRuling | undefined
  for (const h of docs) {
    const { did } = store.returns[h.id]
    if (did) roe = { ...did, id: h.id, d: h.d, ...(did.how === 'accepted' ? { base: c.asks.find((a) => a.k === 'base')?.v } : {}) }
  }
  // the judge's certification says it best, then FERC staff, then the filing that carries it out
  const said = [...docs].sort((a, b) => Number(/^certification/i.test(b.t)) - Number(/^certification/i.test(a.t)) || Number(b.k === 'comment') - Number(a.k === 'comment')).find((h) => store.returns[h.id].set)
  const yes = docs.filter((h) => h.k === 'issuance' && /approv\w*.{0,220}settlement/i.test(h.t)).at(0)
  if (said) roe = { how: yes ? 'settled' : 'offered', ...store.returns[said.id].set!, id: said.id, d: said.d, ...(yes ? { ok: { id: yes.id, d: yes.d } } : {}) }
  // a case settled on terms that give no figure is neither granted nor still at hearing
  if (c.status === 'settled' && roe?.how === 'hearing') roe = undefined
  // a letter order lets a new return stand without repeating the figure
  if (!roe && c.kind === 'roe' && c.status === 'accepted' && c.by && c.ruling) roe = { how: 'accepted', base: c.asks.find((a) => a.k === 'base')?.v, total: c.asks.find((a) => a.k === 'roe')?.v, q: c.ruling, id: c.by.id, d: c.by.d }
  c.roe = roe
  // accepting a later compliance filing does not end the hearing on the return
  if (roe?.how === 'hearing' && c.status === 'accepted') {
    c.status = 'hearing'
    c.ruling = roe.q
    c.by = { d: roe.d, id: roe.id, t: docs.find((h) => h.id === roe.id)!.t, k: 'order' }
  }
}
const live2 = new Set(aboutRoe.flatMap(({ c }) => papers(c.docket).map((h) => h.id)))
for (const k of Object.keys(store.returns)) if (!live2.has(k)) delete store.returns[k]
const have = new Set(plan.map((p) => p.c.docket))
const cases = [...plan.map((p) => p.c), ...[...before.values()].filter((c) => !have.has(c.docket) && c.filed >= from && !store.dockets[c.docket])].sort((a, b) => b.filed.localeCompare(a.filed) || a.docket.localeCompare(b.docket))
const live = new Set(plan.flatMap((p) => [p.c.id, p.c.by?.id]))
for (const k of Object.keys(store.letters)) if (!live.has(k)) delete store.letters[k]
for (const k of Object.keys(store.rulings)) if (!live.has(k)) delete store.rulings[k]

// ---------- PJM's yearly table of what each owner may collect ----------
let pjm = last?.pjm
if (hours(read<{ at?: string }>(`${CACHE}currents-nits.json`, {}).at) > 24) {
  try {
    pjm = (await nits()) ?? pjm
    writeFileSync(`${CACHE}currents-nits.json`, JSON.stringify({ at: new Date().toISOString() }))
  } catch (e) {
    trouble ||= (e as Error).message.slice(0, 160)
  }
}
/** PJM names the file by month, so the newest month that answers is the current one. */
async function nits(): Promise<RatesData['pjm']> {
  const now = new Date(`${today}T12:00:00Z`)
  for (let back = -1; back < 8; back++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1))
    const month = d.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' })
    const url = `https://www.pjm.com/-/media/DotCom/markets-ops/settlements/network-integration-trans-service-${month.toLowerCase()}-${d.getUTCFullYear()}.pdf`
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) }).catch(() => null)
    const buf = r?.ok ? Buffer.from(await r.arrayBuffer()) : null
    if (buf?.subarray(0, 4).toString('latin1') !== '%PDF') continue
    // one page per effective date, the newest last; the owner's own figure is the first dollar column
    const lines = await pdfLines(buf)
    const page = lines.at(-1)!.page
    const rows = lines.filter((l) => l.page === page).flatMap((l) => {
      const at = l.bits.findIndex((b) => b.s.trim() === '$' && b.x < 330)
      const owner = l.bits.filter((b) => b.x > 90 && b.x < 295).map((b) => b.s).join(' ').replace(/[*\s]+$/, '').replace(/\s+/g, ' ').trim()
      const atrr = at < 0 ? 0 : Math.round(Number(l.bits[at + 1]?.s.replace(/[,\s]/g, '')))
      return atrr > 0 && owner && !/^total/i.test(owner) ? [{ owner, atrr }] : []
    })
    if (rows.length > 10) return { title: `PJM network transmission rates, ${month} ${d.getUTCFullYear()}`, url, rows: rows.sort((a, b) => b.atrr - a.atrr) }
  }
}

save()
const fail = trouble ? `FAIL FERC formula rates: ${trouble}\n` : ''
if (cases.length < (last?.cases.length ?? 0) * 0.7 || !cases.length) console.log(`${fail}formula rates: only ${cases.length} cases (had ${last?.cases.length ?? 0}); keeping the last list`)
else {
  const data: RatesData = { updatedAt: store.recent || new Date().toISOString(), from, to: today, cases, pjm }
  const json = JSON.stringify(data)
  writeFileSync(OUT, json)
  console.log(`${fail}ok   FERC formula rates: ${cases.length} cases, ${cases.filter((c) => openCase(c.status)).length} open, ${cases.filter((c) => c.asks.length).length} with figures, ${due.length} dockets checked, PJM table ${pjm?.rows.length ?? 0} owners (${Math.round(json.length / 1024)} KB)`)
}
