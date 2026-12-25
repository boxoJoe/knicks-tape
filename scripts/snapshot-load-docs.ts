// Copies of the documents behind Currents' Large Loads tab, so that a link opens inside the app.
// FERC's library hands its files over as downloads and some ERCOT decks are PowerPoint files;
// neither opens on a phone's Home Screen app. A PDF deck is kept as it is, page for page; a
// letter, an order or a PowerPoint is kept as its text, which reads better on a phone.
//   node scripts/snapshot-load-docs.ts      (ONLY=batch-zero reads one timeline's documents)
//
// Writes src/data/currents-docs.json (address → file) and the files in .cache/currents-docs/,
// which build-web.ts puts on the website. Each document is read once. Only documents that may be
// copied: FERC's public record, federal agencies, ERCOT, whose terms allow it unmodified, and SPP,
// whose terms allow it with the source named, outside commercial publications.
// Everything else keeps its link. Files marked CUI, privileged or CEII are never asked for.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { documentUrl, librarySearch } from '../src/data/currents-hot.ts'
import { EMPTY_LOADS, type LoadsData } from '../src/data/currents-loads.ts'
import type { DocBlock, DocFile, DocIndex } from '../src/data/currents-docs.ts'
import { LOAD_ITEMS, STUDY_ROWS } from '../src/data/large-loads.ts'
import { EMPTY_LOAD_DATES, type LoadDates } from '../src/data/load-dates.ts'
import { ask, fileOf, letterOf, parallel, readable, type File, type Hit } from './elibrary.ts'
import { pdfBlocks, pdfPages } from './pdf.ts'
import { docxBlocks, slideBlocks } from './office.ts'

const root = new URL('../', import.meta.url).pathname
const OUT = `${root}src/data/currents-docs.json`
const DIR = `${root}.cache/currents-docs/`
mkdirSync(DIR, { recursive: true })
const read = <T,>(path: string, fallback: T): T => {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch {
    return fallback
  }
}
const MAY = /^https:\/\/(?:www\.(?:ercot\.com\/files\/docs|bpa\.gov\/-\/media|ferc\.gov\/sites\/default\/files|spp\.org\/documents)|opsportal\.spp\.org\/documents)\/.+\.(?:pdf|pptx|docx)$/i
const accession = (u: string) => u.match(/accession_number=(\d{8}-\d{4})$/)?.[1]

// ---------- which documents ----------
const loads = { ...EMPTY_LOADS, ...read<Partial<LoadsData>>(`${root}src/data/currents-loads.json`, {}) }
const dates = { ...EMPTY_LOAD_DATES, ...read<Partial<LoadDates>>(`${root}src/data/currents-load-dates.json`, {}) }
const only = process.env.ONLY
const items = LOAD_ITEMS.filter((i) => !only || i.id === only)
const want = [...new Set([
  ...items.flatMap((i) => [...i.steps, ...i.sources].map((s) => s.u)),
  ...(only ? [] : [
    ...STUDY_ROWS.map((r) => r.u),
    ...dates.reads.map((r) => r.doc.u), ...(dates.spp?.reports ?? []).map((r) => r.u), ...Object.values(dates.docs).flat().map((d) => d.u),
    ...loads.dockets.flatMap((x) => [x.id, x.by?.id, x.dueBy]).filter((x): x is string => !!x).map(documentUrl),
    ...loads.dockets.flatMap((x) => x.recent.map((d) => documentUrl(d.id))),
  ]),
])].filter((u) => MAY.test(u) || accession(u))

const index: DocIndex = { docs: {}, ...read<Partial<DocIndex>>(OUT, {}) }
/** Documents with nothing to show, and how often each has failed. */
const store = read<{ none: string[]; failed: Record<string, number> }>(`${DIR}state.json`, { none: [], failed: {} })
const started = Date.now()
const stop = () => Date.now() - started > (only ? 600e3 : 100e3)
const problems: string[] = []
let fresh = 0

const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? '').split('/')
const base = process.env.SITE_URL ?? (owner && repo ? `https://${owner.toLowerCase()}.github.io/${repo}/` : '')
async function get(u: string): Promise<Buffer> {
  const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Currents grid monitor)' }, signal: AbortSignal.timeout(60000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return Buffer.from(await r.arrayBuffer())
}

// ---------- one document ----------
/** The file a reader wants first: the letter or the order, not the tariff sheets behind it. */
function mainFile(h: Hit): File | undefined {
  // the agency marks a person writing in their own name; those letters carry home addresses
  if (h.by.some((b) => /^individual/i.test(b))) return undefined
  const letter = h.files.find((f) => /transmittal letter|filing letter/i.test(f.name) && /PDF|DOCX/.test(f.type) && !/\bCUI\b|\bPRIV|CEII|non-?public/i.test(f.name))
  return letter ?? letterOf(h) ?? (h.files.length === 1 && readable({ ...h, files: h.files.map((f) => ({ ...f, size: 0 })) }).length && h.files[0].size < 60e6 ? h.files[0] : undefined)
}
const words = (b: DocBlock[]) => b.reduce((n, x) => n + x[1].length, 0)
async function text(buf: Buffer): Promise<{ blocks: DocBlock[]; of: number; n: number }> {
  if (buf.subarray(0, 4).toString('latin1') === '%PDF') return pdfBlocks(buf, 80)
  if (buf.subarray(0, 2).toString('latin1') !== 'PK') throw new Error('neither a PDF nor an Office file')
  const slides = slideBlocks(buf)
  return slides.length ? { blocks: slides, n: slides.at(-1)![2], of: slides.at(-1)![2] } : { blocks: docxBlocks(buf), n: 0, of: 0 }
}
async function fetchOne(u: string) {
  const id = accession(u)
  let buf: Buffer
  if (id) {
    const h = (await ask({ ...librarySearch({}), accessionNumber: id })).hits.find((x) => x.id === id)
    if (!h) throw new Error('not found in the library')
    const f = mainFile(h)
    if (!f) return void store.none.push(u)
    buf = await fileOf(f)
  } else buf = await get(u)
  const name = id ?? u.split('/').at(-1)!.replace(/\.\w+$/, '').replace(/[^\w-]+/g, '-').slice(-70)
  // an agency's own PDF is shown as it is; the library's files as text
  if (!id && buf.subarray(0, 4).toString('latin1') === '%PDF' && buf.length < 12e6) {
    writeFileSync(`${DIR}${name}.pdf`, buf)
    index.docs[u] = { f: `${name}.pdf`, n: await pdfPages(buf) }
  } else {
    const { blocks, n, of } = await text(buf)
    // a scan has no words in it
    if (words(blocks) < 200) return void store.none.push(u)
    writeFileSync(`${DIR}${name}.json`, JSON.stringify({ blocks, n, of } satisfies DocFile))
    index.docs[u] = { f: `${name}.json`, n: of }
  }
  delete store.failed[u]
  fresh++
}

for (const u of Object.keys(index.docs)) if (!only && !want.includes(u)) delete index.docs[u]
await parallel(want.filter((u) => !store.none.includes(u) && (store.failed[u] ?? 0) < 6), async (u) => {
  const had = index.docs[u]
  if (had && existsSync(DIR + had.f)) return
  if (had && base)
    // the build's cache was lost: the website still has the copy
    try {
      return writeFileSync(DIR + had.f, await get(`${base}currents-docs/${had.f}`))
    } catch {
      /* read it again from the source */
    }
  delete index.docs[u]
  try {
    await fetchOne(u)
  } catch (e) {
    store.failed[u] = (store.failed[u] ?? 0) + 1
    problems.push(`${accession(u) ?? u.split('/').at(-1)}: ${(e as Error).message}`)
  }
}, { n: 3, stop })
// nothing is listed that the website would not have
for (const [u, d] of Object.entries(index.docs)) if (!existsSync(DIR + d.f)) delete index.docs[u]
if (!only) {
  const used = new Set(Object.values(index.docs).map((d) => d.f))
  for (const f of readdirSync(DIR)) if (f !== 'state.json' && !used.has(f)) rmSync(DIR + f)
}
writeFileSync(`${DIR}state.json`, JSON.stringify(store))
writeFileSync(OUT, JSON.stringify(index))
for (const p of problems.slice(0, 5)) console.log(`FAIL load documents: ${p}`)
const have = want.filter((u) => index.docs[u]).length
console.log(`ok   load documents: ${have} of ${want.length} open in the app, ${fresh} read this run, ${want.filter((u) => store.none.includes(u)).length} have nothing to show`)
