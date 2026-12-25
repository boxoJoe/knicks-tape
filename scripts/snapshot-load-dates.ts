// Keeps the Large loads tab's timelines current. Reads the places its dates come from and writes
// src/data/currents-load-dates.json: dates that a newer document states, new documents, and
// ERCOT's coming meetings and rule changes. No key needed. Run by the scheduled GitHub build.
//   node scripts/snapshot-load-dates.ts            (CHECK=1 reads everything again and reports)
//
// ERCOT is asked every three hours, FERC's library and Bonneville every six, SPP's portal every twelve; a document is read once.
// What counts as a date is decided in src/data/load-dates.ts.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { documentUrl, librarySearch } from '../src/data/currents-hot.ts'
import { LOAD_ITEMS, LOADS_READ } from '../src/data/large-loads.ts'
import { EMPTY_LOAD_DATES, readDate, readDoc, RULES, settle, type DateRead, type LoadDates, type SourceDoc } from '../src/data/load-dates.ts'
import { ask, fileOf, letterOf, parallel } from './elibrary.ts'
import { columnText, lineText, pdfLines, prose } from './pdf.ts'
import { readXlsx, unzip } from './xlsx.ts'
import { SPP_PORTAL, type SppMonth, type SppReport } from '../src/data/load-studies.ts'

const OUT = new URL('../src/data/currents-load-dates.json', import.meta.url).pathname
const CACHE = new URL('../.cache/', import.meta.url).pathname
mkdirSync(CACHE, { recursive: true })
const read = <T,>(path: string, fallback: T): T => {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch {
    return fallback
  }
}
const CHECK = !!process.env.CHECK
interface Store {
  /** the wording these readings were made with; new wording reads every document again */
  rules: string
  /** document address → what it said */
  seen: Record<string, DateRead[]>
  /** ERCOT rule changes about large loads: number → title and day posted */
  issues: Record<string, SourceDoc>
}
const rules = createHash('sha1').update(JSON.stringify(RULES)).digest('hex').slice(0, 12)
const had = read<Partial<Store>>(`${CACHE}currents-load-dates.json`, {})
const store: Store = { rules, seen: !CHECK && had.rules === rules ? (had.seen ?? {}) : {}, issues: had.issues ?? {} }
const last: LoadDates = { ...EMPTY_LOAD_DATES, ...read<Partial<LoadDates>>(OUT, {}) }

const started = Date.now()
const stop = () => Date.now() - started > 100e3
const hours = (at?: string) => (at && !CHECK ? (Date.now() - Date.parse(at)) / 3600e3 : Infinity)
const dayFrom = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
const problems: string[] = []
const reads: DateRead[] = [...last.reads]
const docs = new Map<string, SourceDoc[]>(Object.entries(last.docs))
let read1 = 0

// ---------- ERCOT ----------
const SITE = 'https://www.ercot.com'
async function get(url: string): Promise<Buffer> {
  for (let tries = 0; ; tries++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Currents grid monitor)' }, signal: AbortSignal.timeout(30000) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return Buffer.from(await r.arrayBuffer())
    } catch (e) {
      if (tries >= 1) throw new Error(`${url.replace(SITE, '')}: ${(e as Error).message}`)
      await new Promise((go) => setTimeout(go, 2000))
    }
  }
}
const plain = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&ndash;|&#8211;/g, '–').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|&#8217;/g, '’').replace(/&quot;/g, '"').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ').trim()
/** Links on a page to ERCOT's own files, whose addresses carry the day they were posted. */
function files(html: string): SourceDoc[] {
  const out: SourceDoc[] = []
  for (const m of html.matchAll(/<a\s([^>]*href="(https:\/\/www\.ercot\.com\/files\/docs\/(20\d\d)\/(\d\d)\/(\d\d)\/([^"]+\.(?:pdf|pptx|docx)))"[^>]*)>([\s\S]{0,400}?)<\/a>/gi)) {
    const t = plain(m[1].match(/title="([^"]+)"/)?.[1] ?? '') || plain(m[7]) || decodeURIComponent(m[6])
    out.push({ t: t.replace(/_/g, ' '), u: m[2], d: `${m[3]}-${m[4]}-${m[5]}` })
  }
  return out
}
/** Links to calendar pages, whose addresses begin with the day. */
function events(html: string): SourceDoc[] {
  const out = new Map<string, SourceDoc>()
  for (const m of html.matchAll(/<a\s[^>]*href="(?:https:\/\/www\.ercot\.com)?(\/calendar\/(\d\d)(\d\d)(20\d\d)-[^"]+)"[^>]*>([\s\S]{0,300}?)<\/a>/g)) {
    const said = plain(m[5])
    // some lists link the date alone; the address has the name
    const dated = !said || /^[A-Z][a-z]+ \d+, \d{4}$/.test(said)
    if (dated && out.has(m[1])) continue
    out.set(m[1], { t: dated ? decodeURIComponent(m[1].slice(19)).replace(/[-_]+/g, ' ') : said, u: SITE + m[1], d: `${m[4]}-${m[2]}-${m[3]}` })
  }
  return [...out.values()]
}
/** Which timeline a document, meeting or rule belongs to, by its title and file name. */
const ABOUT: [string, RegExp][] = [
  ['batch-zero', /batch[ _-]?(?:zero|0\b)/i],
  ['batch-one', /batch[ _-]?1\b|batch[ _-]?1\+|\bbatch\b(?![ _-]?(?:zero|0\b))|comprehensive transmission|\bCTP\b|large load working group|\bLLWG\b/i],
  ['ercot-sb6', /\bSB[ _-]?6\b|curtailment (?:workshop|of large)|large (?:electronic )?load.*(?:curtail|ride-through|definition)|\bCLO-001/i],
]
const about = (d: SourceDoc) => ABOUT.filter(([, r]) => r.test(`${d.t} ${decodeURIComponent(d.u.split('/').at(-1)!)}`)).map(([id]) => id)
/** ERCOT's own words only: its workshops also post what market participants propose. */
const theirs = (d: SourceDoc) => !/[/_-]mkt[_-]|comments|vistra|proposal from|redline|attestation|\bform\b|exhibit|user.guide/i.test(`${d.u} ${d.t}`)
/** Board and commission decks carry these dates under titles that do not say so. */
const DECK = /interconnection|large load|system planning|high-impact policy|CEO update|open meeting/i

async function texts(url: string): Promise<string[]> {
  const buf = await get(url)
  if (buf.subarray(0, 4).toString('latin1') === '%PDF') {
    const lines = (await pdfLines(buf, { from: 1, to: 60 })).filter((l) => lineText(l))
    return [lines.map(lineText).join(' '), columnText(lines)]
  }
  if (buf.subarray(0, 2).toString('latin1') !== 'PK') return []
  const parts = [...unzip(buf)].filter(([n]) => /^ppt\/slides\/slide\d+\.xml$|^word\/document\.xml$/.test(n))
  return [parts.map(([, b]) => b.toString('utf8').replace(/<\/a:p>|<\/w:p>|<w:tab\/>|<w:br\/>|<a:br\/>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#8217;|&apos;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim()).join(' ¶ ')]
}

async function ercot() {
  const html = async (path: string) => (await get(SITE + path)).toString('utf8')
  const [talks, page, board, shops, cal, puct] = await Promise.all(['/news/presentations', '/services/rq/large-load-integration', '/committees/board', '/committees/workshops', '/calendar', '/committees/puct'].map(html))
  const all = [...new Map([board, shops, cal, puct].flatMap(events).map((e) => [e.u, e])).values()]
  if (!all.length || !files(talks).length) throw new Error('ERCOT’s pages have changed: no meetings or no presentations found')
  // slides go up from a week before a meeting to a few days after
  const near = all.filter((e) => e.d > dayFrom(-40) && e.d < dayFrom(10) && (about(e).length || /board[ -]of[ -]directors|PUCT/i.test(e.t + e.u)))
  const found = [...files(talks), ...files(page)].filter((d) => about(d).length || DECK.test(d.t))
  let whole = true
  await parallel(near, async (e) => {
    const its = about(e)
    // a workshop's slides belong to its subject even when their names do not say so
    for (const d of files((await get(e.u)).toString('utf8'))) if (its.length || about(d).length || DECK.test(d.t)) found.push(d)
  }, { n: 4, stop, fail: (m) => { whole = false; problems.push(m) } })

  const fresh = [...new Map(found.filter((d) => d.d > dayFrom(-45) && theirs(d)).map((d) => [d.u, d])).values()]
  await parallel(fresh.filter((d) => !(d.u in store.seen)), async (d) => {
    const t = await texts(d.u)
    store.seen[d.u] = ABOUT.flatMap(([id]) => readDoc(id, t, d))
    read1++
  }, { n: 3, stop, fail: (m) => { whole = false; problems.push(m) } })
  for (const d of fresh) reads.push(...(store.seen[d.u] ?? []))
  for (const [id] of ABOUT) {
    const mine = fresh.filter((d) => d.d > LOADS_READ && (about(d).includes(id) || store.seen[d.u]?.some((r) => r.item === id)))
    docs.set(id, [...new Map([...mine, ...(docs.get(id) ?? [])].map((d) => [d.u, d])).values()].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 6))
  }
  const meets = all.filter((e) => e.d >= dayFrom(-1)).flatMap((e) => about(e).slice(0, 1).map((item) => ({ ...e, item }))).sort((a, b) => a.d.localeCompare(b.d)).slice(0, 8)

  // rule changes: three lists of open requests, each row a number and a title
  const rows: SourceDoc[] = []
  for (const kind of ['pgrr', 'nprr', 'nogrr']) {
    const list = await html(`/mktrules/issues/${kind}`)
    for (const m of list.matchAll(/<a href="(\/mktrules\/issues\/([A-Z]+\d+))">[^<]*<\/a>\s*<\/td>\s*<td>([\s\S]*?)<\/td>/g)) rows.push({ t: `${m[2]}: ${plain(m[3])}`, u: SITE + m[1], d: '' })
  }
  if (!rows.length) throw new Error('ERCOT’s rule lists have changed: no requests found')
  await parallel(rows.filter((r) => about(r).length && !(r.u in store.issues)), async (r) => {
    const posted = files((await get(r.u)).toString('utf8')).map((f) => f.d).sort()[0]
    if (posted) store.issues[r.u] = { ...r, d: posted }
  }, { n: 2, stop, fail: (m) => { whole = false; problems.push(m) } })
  const changes = Object.values(store.issues).filter((r) => r.d > LOADS_READ).flatMap((r) => about(r).slice(0, 1).map((item) => ({ ...r, item })))
  last.meets = [...last.meets.filter((m) => m.item === 'bpa'), ...meets]
  last.rules = changes.sort((a, b) => a.d.localeCompare(b.d))
  if (whole && !stop()) last.checked.ercot = new Date().toISOString()
  console.log(`     ERCOT: ${fresh.length} documents, ${meets.length} meetings, ${rows.length} open rule changes, ${changes.length} new about large loads`)
}

// ---------- the operators' own filings at FERC ----------
async function ferc() {
  const items = LOAD_ITEMS.filter((i) => RULES[i.id] && i.dockets?.length)
  let whole = true
  await parallel([...new Set(items.flatMap((i) => i.dockets!))], async (docket) => {
    const r = await ask(librarySearch({ docket, size: 200 }))
    if (!r.hits.length) throw new Error(`${docket} came back empty`)
    const mine = items.filter((i) => i.dockets!.includes(docket))
    // the operator's tariff filings and its later corrections, and FERC notices that move a deadline
    const say = r.hits.filter((h) => (h.k === 'filing' && /submits tariff filing/i.test(h.t)) || (h.k === 'issuance' && /^(?:errata )?notice/i.test(h.t) && !/combined notice/i.test(h.t)))
    for (const h of say) {
      const key = `${h.id} ${mine.map((i) => i.id)}`
      const doc: SourceDoc = { t: h.k === 'filing' ? `Filing in ${docket}` : `FERC notice in ${docket}`, u: documentUrl(h.id), d: h.d }
      if (!(key in store.seen)) {
        if (stop()) return void (whole = false)
        const f = h.files.find((x) => /transmittal letter/i.test(x.name) && /PDF/.test(x.type)) ?? letterOf(h)
        const buf = f && (await fileOf(f))
        const text = buf && buf.subarray(0, 4).toString('latin1') === '%PDF' ? prose((await pdfLines(buf, { from: 1, to: 150 })).filter((l) => lineText(l))) : buf ? (unzip(buf).get('word/document.xml')?.toString('utf8') ?? '').replace(/<\/w:p>|<w:tab\/>|<w:br\/>/g, ' ').replace(/<[^>]+>/g, '') : ''
        store.seen[key] = text ? mine.flatMap((i) => readDoc(i.id, [text], doc)) : []
        read1++
      }
      reads.push(...store.seen[key])
      if (h.d > LOADS_READ && h.k === 'filing') for (const i of mine) docs.set(i.id, [...new Map([{ ...doc, t: h.t.replace(/^.*?submits tariff filing per [^:]*: ?/i, '').replace(/ to be effective .*/i, '').slice(0, 140) }, ...(docs.get(i.id) ?? [])].map((d) => [d.u, d])).values()].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 6))
    }
  }, { n: 2, stop, fail: (m) => { whole = false; problems.push(m) } })
  if (whole && !stop()) last.checked.ferc = new Date().toISOString()
}

// ---------- Bonneville's workshops ----------
async function bpa() {
  const site = 'https://www.bpa.gov'
  const html = (await get(`${site}/energy-and-services/transmission/grid-access-transformation-project`)).toString('utf8')
  // the workshops, newest first, each a dated heading and its files; customers' comments follow
  const part = html.slice(html.search(/Public Workshops/), html.search(/Customer comments in response/i))
  const shops = [...part.matchAll(/<strong>\s*([A-Z][a-z]+\.? \d{1,2}(?:-\d{1,2})?, 20\d\d)([\s\S]*?)(?=<strong>\s*[A-Z][a-z]+\.? \d{1,2}|$)/g)].map((m) => ({ at: readDate(m[1]), t: plain(m[2].split('</strong>')[0]), body: m[2] })).filter((s) => s.at)
  if (!shops.length) throw new Error('Bonneville’s page has changed: no workshops found')
  let whole = true
  const mine: SourceDoc[] = []
  for (const s of shops.filter((x) => x.at!.from > dayFrom(-75)).reverse())
    for (const f of s.body.matchAll(/href="(\/-\/media\/[^"]+\.pdf)"[^>]*>([\s\S]*?)<\/a>/g)) {
      if (!/presentation/i.test(plain(f[2]))) continue
      const d: SourceDoc = { t: `Bonneville workshop slides, ${s.t || 'transmission'}`.slice(0, 140), u: site + f[1], d: s.at!.from }
      if (!(d.u in store.seen))
        try {
          store.seen[d.u] = readDoc('bpa', await texts(d.u), d)
          read1++
        } catch (e) {
          whole = false
          problems.push((e as Error).message)
          continue
        }
      reads.push(...store.seen[d.u])
      if (d.d > LOADS_READ) mine.push(d)
    }
  if (mine.length) docs.set('bpa', [...new Map([...mine, ...(docs.get('bpa') ?? [])].map((d) => [d.u, d])).values()].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 6))
  last.meets = [...last.meets.filter((m) => m.item !== 'bpa'), ...shops.filter((s) => s.at!.from >= dayFrom(-1)).map((s) => ({ item: 'bpa', t: `Workshop: ${s.t || 'transmission'}`.slice(0, 90), u: `${site}/energy-and-services/transmission/grid-access-transformation-project`, d: s.at!.from }))]
  if (whole) last.checked.bpa = new Date().toISOString()
}

// ---------- SPP's study portal ----------
/** Requests by month, and the reports finished: two lists for each year, linked from one page. */
async function spp() {
  const site = 'https://opsportal.spp.org'
  const page = async (u: string) => (await get(u)).toString('utf8')
  const links = (html: string) => [...html.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ u: plain(m[1]), t: plain(m[2]) }))
  const file = (u: string) => encodeURI(new URL(u, site).href.replace(/%20/g, ' '))
  const front = links(await page(SPP_PORTAL))
  const lists = front.filter((l) => /^20\d\d Delivery Point Assessment/.test(l.t) && +l.t.slice(0, 4) >= 2026)
  const done = front.filter((l) => /^20\d\d DPNS$/.test(l.t) && +l.t.slice(0, 4) >= 2026)
  if (!lists.length || !done.length) throw new Error('SPP’s study portal has changed: no lists found')
  const had = new Map((last.spp?.months ?? []).map((m) => [m.m, m]))
  const months: SppMonth[] = []
  for (const l of lists)
    for (const f of links(await page(site + l.u))) {
      const at = decodeURIComponent(f.u).match(/Posting ([A-Z][a-z]+) (20\d\d)\.xlsx$/)
      if (!at) continue
      const m = new Date(`${at[1]} 1, ${at[2]} UTC`).toISOString().slice(0, 7)
      // a month's list is posted once, after it ends; the newest two are read again in case it was corrected
      const old = had.get(m)
      if (old && m < dayFrom(-75).slice(0, 7) && !CHECK) {
        months.push(old)
        continue
      }
      const rows = readXlsx(await get(file(f.u))).flatMap((s) => s.rows).filter((r) => /^(?:DPA|PLP)-20\d\d-/.test(r[0] ?? ''))
      const high = rows.filter((r) => /-H$/.test(r[0].trim()))
      if (rows.length) months.push({ m, asked: rows.length, high: high.length, study: high.filter((r) => /^yes/i.test(r[2] ?? '')).length, u: file(f.u) })
      read1++
    }
  if (!months.length) throw new Error('SPP’s study portal has changed: no monthly lists read')
  const reports: SppReport[] = []
  for (const l of done) for (const f of links(await page(site + l.u))) if (/^(?:DPA|PLP)-20\d\d-.*-H$/.test(f.t)) reports.push({ id: f.t, name: decodeURIComponent(f.u).split('/').at(-1)!.replace(/\.\w+$/, ''), u: file(f.u) })
  last.spp = { months: months.sort((a, b) => a.m.localeCompare(b.m)), reports }
  last.checked.spp = new Date().toISOString()
}

const jobs: Promise<void>[] = []
if (hours(last.checked.ercot) > 3) jobs.push(ercot())
if (hours(last.checked.ferc) > 6) jobs.push(ferc())
if (hours(last.checked.bpa) > 6) jobs.push(bpa())
if (hours(last.checked.spp) > 12) jobs.push(spp())
for (const r of await Promise.allSettled(jobs)) if (r.status === 'rejected') problems.push((r.reason as Error).message)
writeFileSync(`${CACHE}currents-load-dates.json`, JSON.stringify(store))

// a reading of a step that is gone from the hand-read file is dropped with it
const { reads: kept, refused } = settle([...new Map(reads.filter((r) => RULES[r.item]?.[r.step]).map((r) => [`${r.item}|${r.step}|${r.doc.u}`, r])).values()])
for (const p of [...new Set(problems)].slice(0, 5)) console.log(`FAIL load dates: ${p}`)
for (const p of refused) console.log(`WARN load dates left out: ${p}`)
writeFileSync(OUT, JSON.stringify({ checked: last.checked, reads: kept, docs: Object.fromEntries([...docs].filter(([, l]) => l.length)), meets: last.meets, rules: last.rules, spp: last.spp } satisfies LoadDates))
const moved = kept.filter((r) => {
  const s = LOAD_ITEMS.find((i) => i.id === r.item)?.steps.find((x) => x.t === r.step)
  return s && (s.from !== r.from || s.to !== r.to)
})
console.log(`ok   load dates: ${kept.length} of ${Object.values(RULES).reduce((n, r) => n + Object.keys(r).length, 0)} steps read, ${moved.length} moved, ${read1} documents read this run`)
for (const r of moved) console.log(`     ${r.item}, ${r.step}: ${r.from}${r.to ? ` to ${r.to}` : ''} (${r.doc.d})`)
if (CHECK) for (const [item, steps] of Object.entries(RULES)) for (const step of Object.keys(steps)) if (!kept.some((r) => r.item === item && r.step === step)) console.log(`     not found: ${item}, ${step}`)
