// The BAAJA pane's news and FERC papers, filed under the part of the law each one names.
// Writes src/data/currents-baaja.json. Run by the scheduled GitHub build.
//   node scripts/snapshot-currents-baaja.ts        (FILL=1: no time limit, every search)
//
//  1. FERC's eLibrary is searched once an hour for documents whose text names the law. Each new one
//     is opened and read once; the sentence that cites a part of the law files it there and is shown
//     as the reason. Nothing is filed on a guess: a document that names no part is left out.
//  2. The Federal Register is searched for the agencies' notices and rules under the law.
//  3. News search is asked about three parts of the law per build, each part every six hours, and
//     Currents' own stories are added. A headline files a story; the rest are kept as "near".
import { readFileSync, writeFileSync } from 'node:fs'
import { fetchSource } from '../src/data/adapters.ts'
import { EMPTY_BAAJA, fercHeadline, headlineParts, lawSentence, namesLaw, PROVISION_IDS, PROVISIONS, saysOf, type BaajaData, type LawDoc, type LawStory, type ProvisionId } from '../src/data/baaja.ts'
import { lowPriority } from '../src/data/currents-quality.ts'
import { dayAdd, librarySearch } from '../src/data/currents-hot.ts'
import { sourceById } from '../src/data/sources.ts'
import type { Story } from '../src/data/types.ts'
import { ask, fileOf, parallel, readable, UA, type Hit } from './elibrary.ts'
import { lineText, pdfLines, prose } from './pdf.ts'
import { unzip } from './xlsx.ts'

/** Raise when the matching rules change: every document is then read again. */
const VERSION = 1
/** Congress passed the law on December 1, 2026. Earlier news is about bills whose wording changed. */
const SINCE = '2026-12-01'
const OUT = new URL('../src/data/currents-baaja.json', import.meta.url).pathname
const read = <T,>(path: string, fallback: T): T => {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch {
    return fallback
  }
}
const data: BaajaData = { ...EMPTY_BAAJA, ...read<Partial<BaajaData>>(OUT, {}) }
const started = Date.now()
const stop = () => !process.env.FILL && Date.now() - started > 130e3
const hours = (at?: string) => (at ? (Date.now() - Date.parse(at)) / 3600e3 : Infinity)
const now = new Date().toISOString()
const today = now.slice(0, 10)
const problems: string[] = []
const cut = (t: string, n = 240) => (t.length > n ? `${t.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : t)
const docs = new Map(data.docs.map((d) => [d.id, d]))
// a change of rules rereads everything, and each old entry stands until its document is read again
const seen = new Set(data.v === VERSION ? data.seen : data.docs.filter((d) => d.u).map((d) => d.id))
let again = data.v !== VERSION

// ---------- FERC's library ----------
/** A document's body text and its small print, where footnotes cite the sections. */
async function wordsOf(h: Hit): Promise<{ body: string; notes: string }[]> {
  const out: { body: string; notes: string }[] = []
  for (const f of readable(h).slice(0, 3)) {
    const buf = await fileOf(f)
    if (buf.subarray(0, 4).toString('latin1') === '%PDF') {
      const lines = await pdfLines(buf, { from: 1, to: 120 })
      const all = lines.map(lineText).join(' ')
      out.push({ body: prose(lines), notes: all })
    } else if (buf.subarray(0, 2).toString('latin1') === 'PK') {
      const zip = unzip(buf)
      const plain = (name: string) => (zip.get(name)?.toString('utf8') ?? '').replace(/<\/w:p>|<w:tab\/>|<w:br\/>/g, ' ').replace(/<w:instrText[^>]*>.*?<\/w:instrText>/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&apos;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim()
      out.push({ body: plain('word/document.xml'), notes: plain('word/footnotes.xml') })
    }
  }
  return out
}
let readNow = 0
let waiting = 0
if (process.env.FILL || again || hours(data.ferc) > 1) {
  // the library lists a document a day or more after its filing date, so the search looks back
  const from = again || !data.ferc ? SINCE : dayAdd(data.ferc.slice(0, 10), -6)
  const hits = new Map<string, Hit>()
  let whole = true
  for (const term of ['BAAJA', '"Affordability and Jobs Act"'])
    try {
      for (let page = 1; page <= 10; page++) {
        const r = await ask({ ...librarySearch({ from, to: today, page }), searchText: term, searchFullText: true })
        for (const h of r.hits) hits.set(h.id, h)
        if (page * 200 >= r.total || !r.hits.length) break
      }
    } catch (e) {
      whole = false
      problems.push((e as Error).message)
    }
  // FERC's own papers first, then the newest
  const todo = [...hits.values()].filter((h) => !seen.has(h.id) && h.k !== 'intervention').sort((a, b) => Number(b.k === 'issuance') - Number(a.k === 'issuance') || b.d.localeCompare(a.d))
  await parallel(todo, async (h) => {
    const says: LawDoc['says'] = {}
    let any: string | undefined
    for (const w of await wordsOf(h)) {
      for (const [k, v] of Object.entries(saysOf(w.body, w.notes))) says[k as ProvisionId] ??= v
      any ??= lawSentence(w.body)
    }
    // what FERC itself says about the law is worth having even when it is about another part
    if (h.k === 'issuance' && !Object.keys(says).length && any) says.ferc = any
    seen.add(h.id)
    readNow++
    if (Object.keys(says).length) docs.set(h.id, { id: h.id, d: h.d, k: h.k, t: cut(h.t), by: h.by[0], dockets: h.dockets.slice(0, 4), says })
    else docs.delete(h.id)
  }, { n: 2, stop, fail: (m) => problems.push(m) })
  waiting = todo.filter((h) => !seen.has(h.id)).length
  // a file that will not open is left after a week rather than asked for forever
  for (const h of todo) if (!seen.has(h.id) && h.d < dayAdd(today, -7) && !stop()) seen.add(h.id)
  if (whole && !stop()) {
    data.ferc = now
    again = false
  }
}

// ---------- the Federal Register ----------
interface FrDoc { document_number: string; title: string; type: string; publication_date: string; html_url: string; excerpts?: string; docket_ids?: string[]; agency_names?: string[] }
try {
  const q = new URLSearchParams({ per_page: '100', order: 'newest', 'conditions[term]': '"Affordability and Jobs Act"', 'conditions[publication_date][gte]': SINCE })
  for (const f of ['document_number', 'title', 'type', 'publication_date', 'html_url', 'excerpts', 'docket_ids', 'agency_names']) q.append('fields[]', f)
  const r = await fetch(`https://www.federalregister.gov/api/v1/documents.json?${q}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw new Error(`Federal Register HTTP ${r.status}`)
  for (const d of ((await r.json()) as { results?: FrDoc[] }).results ?? []) {
    if (seen.has(d.document_number)) continue
    // the passages the search matched: the Register asks automatic readers to stay off its full pages
    const body = (d.excerpts ?? '').replace(/<[^>]+>/g, '').replace(/&#39;|&apos;/g, '’').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ')
    const says: LawDoc['says'] = saysOf(body)
    const any = lawSentence(body)
    const agency = d.agency_names?.at(-1) ?? 'Federal Register'
    if (!Object.keys(says).length && any && /Federal Energy Regulatory/.test(agency)) says.ferc = any
    seen.add(d.document_number)
    if (Object.keys(says).length) docs.set(d.document_number, { id: d.document_number, d: d.publication_date, k: 'issuance', t: cut(`${d.type}: ${d.title}`), by: agency, dockets: (d.docket_ids ?? []).flatMap((x) => x.match(/[A-Z]{2}\d{2}-\d+/g) ?? []).slice(0, 4), u: d.html_url, says })
  }
} catch (e) {
  problems.push((e as Error).message)
}

// ---------- news ----------
const key = (s: { t: string }) => s.t.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 70)
const news = new Map(data.news.map((s) => [key(s), s]))
const outlet = (s: Story) => (s.outlet ?? sourceById(s.sourceId).name).replace(/ - Breaking News.*$|: FERC client alerts$/, '').replace(/^steptoe$/, 'Steptoe')
/** A headline about the law as a whole, or its place in the news. */
const OVERVIEW = /\b(laws?|act|reforms?|overhaul|what|understanding|key|overview|tracker|explain\w*|changes?|implement\w*|analysis|rewrit\w*|reshap\w*|powers?|means?)\b/i
function keep(s: Story, asked?: ProvisionId, own?: boolean) {
  if (s.publishedAt < SINCE || lowPriority(s) || /explainx|tech times|startup|stock|motley|benzinga/i.test(outlet(s))) return
  const on = headlineParts(s.title)
  if (fercHeadline(s.title)) on.push('ferc')
  // Currents' own feeds carry every kind of power news: only what names the law comes from them
  if (own && !namesLaw(`${s.title} ${s.dek ?? ''}`)) return
  if (!on.length && !asked) return
  const t: LawStory = { t: s.title, u: s.url, o: outlet(s), d: s.publishedAt, s: own ? s.sourceId : undefined, on }
  const had = news.get(key(t))
  const near = new Set(had?.near)
  if (asked && !on.includes(asked) && OVERVIEW.test(s.title)) near.add(asked)
  if (!on.length && !near.size) return
  news.set(key(t), { ...(had && !own ? { ...had, on } : t), near: near.size ? [...near] : undefined })
}
for (const f of ['currents-snapshot.json', 'currents-more.json']) for (const s of read<{ stories?: Story[] }>(new URL(`../src/data/${f}`, import.meta.url).pathname, {}).stories ?? []) keep(s, undefined, true)
const get = async (url: string) => {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; KnicksTape/0.1; RSS reader)' }, signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`news search HTTP ${r.status}`)
  return r.text()
}
const base = sourceById('c-g-baaja')
const due = PROVISION_IDS.filter((id) => hours(data.asked[id]) > 6).sort((a, b) => (data.asked[a] ?? '').localeCompare(data.asked[b] ?? '')).slice(0, process.env.FILL ? 99 : 3)
const search = (q: string) => fetchSource({ ...base, feed: { type: 'rss', url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} after:${SINCE}`)}&hl=en-US&gl=US&ceid=US:en` } }, get)
for (const id of due) {
  try {
    const list = await search(`BAAJA ${PROVISIONS[id].ask}`)
    // Steptoe took the law's grid sections one a day, under headlines that name each subject
    if (id === 'ferc') for (const s of await search('Gridmas BAAJA')) keep(s)
    // the first dozen are the ones search thinks closest
    for (const s of list.slice(0, 12)) keep(s, id)
    data.asked[id] = now
  } catch (e) {
    problems.push(`${id}: ${(e as Error).message}`)
    break // asked too often: the rest wait for the next build
  }
}
// no part keeps more than its newest 40 stories
const count: Partial<Record<ProvisionId, number>> = {}
const kept = [...news.values()].sort((a, b) => b.d.localeCompare(a.d)).filter((s) => {
  const parts = [...s.on, ...(s.near ?? [])]
  const room = parts.some((p) => (count[p] ?? 0) < 40)
  for (const p of parts) count[p] = (count[p] ?? 0) + 1
  return room
})

for (const p of [...new Set(problems)].slice(0, 4)) console.log(`FAIL BAAJA: ${p}`)
const list = [...docs.values()].sort((a, b) => b.d.localeCompare(a.d) || b.id.localeCompare(a.id)).slice(0, 600)
writeFileSync(OUT, JSON.stringify({ updatedAt: data.ferc || now, ferc: data.ferc, asked: data.asked, v: again ? data.v : VERSION, seen: [...seen], docs: list, news: kept } satisfies BaajaData))
console.log(`ok   BAAJA: ${list.length} papers name a part of the law (${list.filter((d) => d.k === 'issuance').length} from agencies), ${readNow} read this run${waiting ? `, ${waiting} waiting` : ''}; ${kept.length} stories, ${due.length} parts asked`)
