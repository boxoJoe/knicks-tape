// Currents' transmission rates: what each utility's lines cost to use, by region, and
// how that has moved. Read from the operators' own rate postings (PJM, SPP, CAISO, NYISO)
// and from the yearly filings at FERC (MISO's owners, New England, and the utilities
// outside the markets). No key needed. Writes src/data/currents-tariffs.json. Run by the
// scheduled GitHub build.
//   node scripts/snapshot-currents-tariffs.ts          (new documents only, about 100 seconds at most)
//   FILL=1 node scripts/snapshot-currents-tariffs.ts   (every year there is, no time limit)
//
// The published file is the history: a run adds what new documents say to it. Each figure
// remembers its document, and a later document replaces an earlier one for the same date.
// Figures an old rule got wrong stay until a FILL=1 run, which starts from nothing.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dayAdd, documentUrl } from '../src/data/currents-hot.ts'
import { rateSearch, utilityOf } from '../src/data/currents-rates.ts'
import type { RateOwner, RatePoint, RateUnit, RegionTariffs, TariffsData } from '../src/data/currents-tariffs.ts'
import { ask, fileOf, parallel, UA, type File, type Hit } from './elibrary.ts'
import { attachmentO, CAISO_OWNERS, caisoTable, isoneBook, isoneDeck, ISONE_OWNERS, MISO_OWNERS, NYISO_OWNERS, nyisoMonth, OUTSIDE, outsideRate, PJM_ZONES, pjmTables, SPP_ZONES, sppTable, type Table } from './tariffs.ts'
import { readXlsx, unzip } from './xlsx.ts'

const OUT = new URL('../src/data/currents-tariffs.json', import.meta.url).pathname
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
/** With FILL, a folder that keeps every download, so a second run does not ask again. */
const KEEP = process.env.KEEP
const RUN_MS = FILL ? 7200e3 : 100e3
const started = Date.now()
const spent = () => Date.now() - started > RUN_MS
const now = new Date()
const today = now.toISOString().slice(0, 10)
const thisYear = +today.slice(0, 4)
const FROM = 2013
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONTH = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const two = (n: number) => String(n).padStart(2, '0')
const trouble: string[] = []
const fail = (m: string) => void trouble.push(m)

// ---------- what is known so far ----------
/** One figure with the document it came from; `k` orders the documents about one date. */
interface Known extends Omit<RatePoint, 's'> { k: string; t: string; u: string }
type Region = Map<string, Map<string, Known>>
const known = new Map<string, Region>()
const last = read<TariffsData | null>(OUT, null)
if (!FILL)
  for (const r of last?.regions ?? [])
    for (const o of [...r.owners, ...(r.pool ? [r.pool] : [])])
      for (const { s, ...p } of o.pts) put(r.id, o.id, { ...p, k: r.sources[s].k ?? '', t: r.sources[s].t, u: r.sources[s].u })
function put(region: string, owner: string, p: Known) {
  if (p.v !== undefined) p.v = Math.round(p.v * 1000) / 1000
  if (!known.has(region)) known.set(region, new Map())
  const owners = known.get(region)!
  if (!owners.has(owner)) owners.set(owner, new Map())
  const had = owners.get(owner)!.get(p.d)
  if (!had || p.k >= had.k) owners.get(owner)!.set(p.d, p)
}
const POOL = 'pool'
function putTable(region: string, t: Table, doc: { k: string; t: string; u: string }, p?: true) {
  for (const { id, v, r } of t.rows) if (v !== undefined || r !== undefined) put(region, id, { d: t.d, v, r, ...doc, ...(p ? { p } : {}) })
  if (t.pool) put(region, POOL, { d: t.d, v: Math.round(t.pool * 100) / 100, ...doc })
}

// ---------- what has been read ----------
interface Store {
  /** documents read, and when; those that change under one name are read again after a while */
  read: Record<string, string>
  /** New York's monthly charges, for the average of the year under way */
  ny: Record<string, Record<string, number>>
  library?: string
}
const store: Store = { read: {}, ny: {}, ...(FILL ? {} : read<Partial<Store>>(`${CACHE}currents-tariffs.json`, {})) }
const save = () => writeFileSync(`${CACHE}currents-tariffs.json`, JSON.stringify(store))
const hours = (at?: string) => (at ? (Date.now() - Date.parse(at)) / 3600e3 : 1e9)
/** True when this has not been looked at for so many days. */
const due = (key: string, days = 1e6) => hours(store.read[key]) > days * 24
const mark = (key: string) => void (store.read[key] = new Date().toISOString())

async function kept(key: string, get: () => Promise<Buffer | null>): Promise<Buffer | null> {
  const path = KEEP && `${KEEP}/${createHash('sha1').update(key).digest('hex')}`
  if (path && existsSync(path)) {
    const had = readFileSync(path)
    return had.length ? had : null
  }
  const buf = await get()
  if (path) writeFileSync(path, buf ?? '')
  return buf
}
/** A page or file by address; null when the site has no such file. */
const get = (u: string) =>
  kept(u, async () => {
    for (let tries = 0; ; tries++) {
      const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) })
      if (r.ok) return Buffer.from(await r.arrayBuffer())
      if (r.status === 404 || r.status === 403) return null
      if (r.status < 500 || tries >= 2) throw new Error(`${new URL(u).host} HTTP ${r.status}`)
      await new Promise((ok) => setTimeout(ok, 2000 * (tries + 1)))
    }
  })
const isPdf = (b: Buffer | null): b is Buffer => b?.subarray(0, 4).toString('latin1') === '%PDF'
const isZip = (b: Buffer | null): b is Buffer => b?.subarray(0, 2).toString('latin1') === 'PK'
/** One region's source failing must not cost the others. */
const part = async (name: string, job: () => Promise<void>) => {
  try {
    await job()
  } catch (e) {
    fail(`${name}: ${(e as Error).message.slice(0, 160)}`)
  }
  save()
}

// ---------- PJM: one PDF for each closed year, one for each month of the year under way ----------
async function pjm() {
  const base = 'https://www.pjm.com/-/media/DotCom/markets-ops/settlements/network-integration-trans-service-'
  const jobs: { u: string; t: string; k: string; month?: string }[] = []
  if (FILL) for (let y = 2021; y < thisYear; y++) jobs.push({ u: `${base}${y}.pdf`, t: `PJM network service rates, ${y}`, k: String(y) })
  // the sheet for next month is posted ahead of time
  for (let m = -3; m <= 1; m++) {
    const d = new Date(Date.UTC(thisYear, now.getUTCMonth() + m, 1))
    jobs.push(monthly(d.getUTCFullYear(), d.getUTCMonth()))
  }
  if (FILL) for (let m = 0; m <= now.getUTCMonth(); m++) jobs.push(monthly(thisYear, m))
  function monthly(y: number, m: number) {
    return { u: `${base}${MONTH[m]}-${y}.pdf`, t: `PJM network service rates, ${MONTH[m][0].toUpperCase()}${MONTH[m].slice(1)} ${y}`, k: `${y}-${two(m + 1)}`, month: `${y}-${two(m + 1)}` }
  }
  await parallel(jobs.filter((j) => due(j.u, 6)), async (j) => {
    const buf = await get(j.u)
    if (isPdf(buf)) for (const t of await pjmTables(new Uint8Array(buf), j.month)) putTable('PJM', t, j)
    mark(j.u)
  }, { n: 3, stop: spent, fail })
}

// ---------- SPP: a workbook a month, revised for a year or more after ----------
async function spp() {
  if (!due('spp', 1)) return
  const site = 'https://www.spp.org'
  /** The first month a file's name gives, as "January 2021", "2020-01-01", "20200101" or "01012016". */
  const month = (name: string) => {
    const word = name.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december)\b[^0-9]*?(20\d\d)\b/i)
    if (word) return { y: +word[2], m: MONTH.indexOf(word[1].toLowerCase()) + 1 }
    const n = name.match(/\b(20\d\d)[- ]?(\d\d)[- ]?01\b/) ?? name.match(/\b(\d\d)01(20\d\d)\b/)
    if (n) return n[1].length === 4 ? { y: +n[1], m: +n[2] } : { y: +n[2], m: +n[1] }
  }
  const html = (await get(`${site}/spp-documents-filings/?id=18251`))?.toString('utf8') ?? ''
  const files = [...html.matchAll(/href="(\/Documents\/(\d+)\/([^"]+\.(xlsx|zip)))"/gi)].flatMap((m) => {
    const name = m[3].replace(/%20|_/g, ' ')
    const at = month(name)
    return at ? [{ path: m[1], id: +m[2], zip: /zip$/i.test(m[4]), ...at }] : []
  })
  if (files.length < 50) throw new Error('its list of rate workbooks has changed')
  const best = (l: typeof files) => l.sort((a, b) => Number(a.zip) - Number(b.zip) || b.id - a.id)
  const want = [] as typeof files[]
  const newest = files.reduce((a, b) => (b.y * 12 + b.m > a.y * 12 + a.m ? b : a))
  for (let y = FILL ? FROM : thisYear - 1; y <= thisYear + 1; y++) want.push(best(files.filter((f) => f.y === y && f.m === 1)))
  want.push(best(files.filter((f) => f.y === newest.y && f.m === newest.m)))
  for (const list of want)
    for (const f of list.slice(0, 4)) {
      const u = `${site}${encodeURI(decodeURI(f.path)).toLowerCase()}`
      if (!due(u)) break
      let buf = await get(u)
      if (f.zip && isZip(buf)) {
        const inside = [...unzip(buf)].map(([n, b]) => ({ b, n: n.replace(/^.*\//, '').replace(/_/g, ' ') })).filter((x) => /xlsx$/i.test(x.n) && !/formulas|output/i.test(x.n) && month(x.n)?.y === f.y && month(x.n)?.m === f.m)
        buf = inside.at(-1)?.b ?? null
      }
      if (!isZip(buf)) continue
      const d = `${f.y}-${two(f.m)}`
      const t = sppTable(buf, d)
      mark(u)
      if (t.rows.filter((r) => r.v !== undefined).length < 12) continue
      // a workbook posted later corrects one posted earlier
      putTable('SPP', t, { k: String(f.id).padStart(7, '0'), t: `SPP revenue requirements and rates, ${MONTH[f.m - 1][0].toUpperCase()}${MONTH[f.m - 1].slice(1)} ${f.y}`, u })
      break
    }
  mark('spp')
}

// ---------- California: a sheet for each date the rates change ----------
async function caiso() {
  if (!due('caiso', 1)) return
  const site = 'https://www.caiso.com'
  const at = (s: string) => {
    const m = s.match(/([a-z]{3})[a-z]*[-_ ]?(\d\d?)[-_ ]?(20\d\d)/)
    const i = m ? MON.indexOf(m[1]) : -1
    return m && i >= 0 ? `${m[3]}-${two(i + 1)}-${m[2].padStart(2, '0')}` : ''
  }
  const ofPage = async (name: string) => {
    const html = (await get(`${site}/library/high-voltage-access-charge-rates-effective-${name}`))?.toString('utf8') ?? ''
    return [...new Set([...html.matchAll(/\/documents\/[^"\\]*access-?charge-?rates[^"\\]*\.pdf/gi)].map((m) => m[0]))].flatMap((path) => {
      const [, eff, rev] = path.toLowerCase().match(/effective-?(.*?)(?:[-_]?(?:revised|updated?|new)[-_]?(.*))?\.pdf$/) ?? []
      const d = at(eff ?? '')
      const digits = rev?.match(/^(\d\d)(\d\d)(20\d\d)$/)
      const redo = digits ? `${digits[3]}-${digits[1]}-${digits[2]}` : at(rev ?? '') || (eff?.match(/r(\d)$/) ? `0-${eff.match(/r(\d)$/)![1]}` : '')
      return d ? [{ path, d, redo }] : []
    })
  }
  type Sheet = Awaited<ReturnType<typeof ofPage>>[number]
  const pages = FILL ? ['2012-2014', '2017-2018', ...Array.from({ length: thisYear - 2018 }, (_, i) => String(2019 + i))] : [String(thisYear), String(thisYear + 1)]
  const all: Sheet[] = []
  for (const p of pages) all.push(...(await ofPage(p)))
  // the newest sheets are posted before the library lists them
  for (let m = now.getUTCMonth() + 1; m >= -6; m--) {
    const d = new Date(Date.UTC(thisYear, m, 1))
    const path = `/documents/high-voltage-access-charge-rates-effective-${MON[d.getUTCMonth()]}-01-${d.getUTCFullYear()}.pdf`
    if (all.some((x) => x.path === path) || !due(path, 6)) continue
    if (isPdf(await get(site + path))) all.push({ path, d: d.toISOString().slice(0, 10), redo: '' })
    else mark(path)
  }
  const byDate = new Map<string, Sheet>()
  for (const s of all.sort((a, b) => a.redo.localeCompare(b.redo))) byDate.set(s.d, s)
  const dates = [...byDate.keys()].sort()
  // the first sheet of each year, and every one of the year under way
  const want = dates.filter((d, i) => dates[i - 1]?.slice(0, 4) !== d.slice(0, 4) || +d.slice(0, 4) >= thisYear)
  for (const d of want) {
    const { path, redo } = byDate.get(d)!
    if (!due(path)) continue
    const buf = await get(site + path)
    const t = isPdf(buf) && (await caisoTable(new Uint8Array(buf)))
    if (t) putTable('CAISO', t, { k: redo || '0', t: `CAISO high voltage access charge, effective ${d}`, u: site + path })
    else fail(`caiso: nothing read in ${path}`)
    mark(path)
  }
  mark('caiso')
}

// ---------- New York: one sheet a month, averaged over the year ----------
async function nyiso() {
  const months: string[] = []
  for (let y = FILL ? 2007 : thisYear - 1; y <= thisYear; y++) for (let m = 1; m <= 12; m++) if (`${y}-${two(m)}` <= today.slice(0, 7)) months.push(`${y}-${two(m)}`)
  const u = (d: string) => `http://mis.nyiso.com/public/TSCCalc/tsc_ntac_${d.slice(5)}_${d.slice(0, 4)}.pdf`
  await parallel(months.filter((d) => !store.ny[d] && due(`ny ${d}`, 1)), async (d) => {
    const buf = await get(u(d))
    const rows = isPdf(buf) ? await nyisoMonth(new Uint8Array(buf)) : []
    if (rows.length > 5) store.ny[d] = Object.fromEntries(rows.map((r) => [r.id, r.v!]))
    mark(`ny ${d}`)
  }, { n: 4, stop: spent, fail })
  for (const y of new Set(months.map((d) => d.slice(0, 4)))) {
    const had = Object.keys(store.ny).filter((d) => d.startsWith(y)).sort()
    // a year with months missing would be an average of something else
    if (y === String(thisYear) ? !had.length || had.length !== +had.at(-1)!.slice(5) : had.length < 12) continue
    for (const id of new Set(had.flatMap((d) => Object.keys(store.ny[d])))) {
      const l = had.map((d) => store.ny[d][id]).filter((v) => v !== undefined)
      // January 2024's sheet prints Orange and Rockland's 5.71 as 571: a charge no month comes near is a slip
      const mid = [...l].sort((a, b) => a - b)[l.length >> 1]
      const ok = l.filter((v) => v < 60 || v < mid * 20)
      if (l.length === had.length) put('NYISO', id, { d: y, v: Math.round((ok.reduce((a, b) => a + b, 0) / ok.length) * 100) / 100, k: had.at(-1)!, t: `NYISO transmission service charges, ${y} (average of ${l.length} months)`, u: u(had.at(-1)!) })
    }
  }
}

// ---------- the yearly filings at FERC ----------
/** Files beside the rate itself: support, true-ups of other charges, and anything marked non-public. */
const JUNK = /wkpr|workpaper|work paper|\bwp\b|adit|eia|412|sch(edule)?[ _]?1\b|sch1|variance|pbop|depreciation|refund|support|protocol|form ?1|form ?12|service list|gross ?plant|_GG|_MM|attgg|attmm|CUI|PRIV|CEII|presentation|reconcil|redline/i
const junk = (f: File) => JUNK.test(f.name.replace(/Att ?O.*|Attach.?O.*|Attachment O.*|Attachments I and II.*/i, 'AttO')) || /\b(CUI|PRIV|CEII)\b/.test(f.name)
const book = async (f: File) => {
  const buf = await kept(f.id, () => fileOf(f))
  return isZip(buf) ? readXlsx(buf) : []
}
async function library() {
  if (!FILL && hours(store.library) < 8) return
  // a yearly run of filings at first, then only the last weeks
  const spans: [string, string][] = []
  if (FILL) for (let y = FROM + 1; y <= thisYear; y++) spans.push([`${y}-01-01`, `${y}-04-30`], [`${y}-05-01`, `${y}-08-31`], [`${y}-09-01`, `${y}-12-31`])
  else spans.push([dayAdd(today, -45), today])
  const found = new Map<string, Hit>()
  let asked = 0
  const terms = ['"informational attachment"', '"annual update"', '"formula rate" informational', '"transmission rate" annual', '"annual informational"', '"true-up" formula', '"Participating Transmission Owners" informational', '"Supplement to Annual Update"']
  await parallel(spans.flatMap(([a, b]) => terms.map((t) => [t, a, b])), async ([t, a, b]) => {
    for (let page = 1, seen = 0; page < 4; page++) {
      const r = await ask(rateSearch(t, a, b, page), 60)
      for (const h of r.hits) if (h.k === 'filing') found.set(h.id, h)
      seen += r.hits.length
      if (!r.hits.length || seen >= r.total) break
    }
    asked++
  }, { stop: spent, fail })
  const list = [...found.values()].filter((h) => h.dockets.some((d) => /^(ER|EL)/.test(d)) && !/service list|intervene/i.test(h.t)).map((h) => ({ h, by: utilityOf(h.t, h.by) })).sort((a, b) => a.h.id.localeCompare(b.h.id))
  await parallel(list.filter(({ h }) => due(h.id)), async ({ h, by }) => {
    const books = h.files.filter((f) => /^XLSX/.test(f.type) && f.size < 9e6)
    const doc = { k: h.id, u: documentUrl(h.id) }
    const filed = +h.d.slice(0, 4)
    // MISO's owners
    const owners = MISO_OWNERS.filter((o) => o.by.test(by))
    const got = new Map<string, { year: number; v?: number; r?: number }>()
    // New England's owners file together
    if (/Participating Transmission Owners/i.test(`${by} ${h.t}`) && !/erroneously/i.test(h.t))
      for (const f of books.filter((x) => /sch(edule)?[ ._-]*9/i.test(x.name))) {
        const t = isoneBook(await book(f))
        if (t) putTable('ISONE', t, { ...doc, t: `New England owners’ yearly rate filing, ${h.d}` })
      }
    const outside = OUTSIDE.filter((o) => o.by.test(by))
    if (!owners.length && !outside.length) return mark(h.id)
    for (const f of books) {
      const mine = owners.filter((o) => (!o.file || o.file.test(f.name)) && !junk(f))
      const out = outside.filter((o) => o.file.test(f.name.replace(/_/g, ' ')) && !/\b(CUI|PRIV|CEII)\b/.test(f.name))
      if (!mine.length && !out.length) continue
      const sheets = await book(f).catch((e: Error) => {
        // a file held back from the public answers 401
        if (/HTTP 40[13]/.test(e.message)) return []
        throw e
      })
      for (const o of out) {
        const p = outsideRate(o, sheets, h.d, f.name)
        if (p) put(o.region, o.id, { ...p, ...doc, t: `${o.name}, filed ${h.d}` })
      }
      for (const o of mine)
        for (const e of attachmentO(sheets, f.name)) {
          if (o.ahead ? e.year < filed : e.year < filed - 3) continue
          if (!got.has(o.id) || got.get(o.id)!.year < e.year) got.set(o.id, e)
        }
    }
    for (const [id, e] of got) {
      const o = MISO_OWNERS.find((x) => x.id === id)!
      // costs for a year not over yet are a budget
      const plan = e.year >= filed
      put('MISO', id, { d: plan ? `${e.year}-01` : `${e.year + 1}-06`, v: e.v, r: e.r, ...(plan ? { p: true } : {}), ...doc, t: `${o.name}, filed ${h.d}` })
    }
    mark(h.id)
  }, { n: 3, stop: spent, tick: save, fail })
  if (asked === spans.length * terms.length && found.size && !spent()) store.library = new Date().toISOString()
}

/** New England's rates before its owners' filings listed them in a workbook. */
async function isone() {
  const site = 'https://www.iso-ne.com/static-assets/documents/'
  for (const [path, year] of [['2021/07/a03_tc_2021_07_14_rns_rates_presentation.pdf', 2021], ['2023/07/a03_1_pto_ac_notification_of_rns_rates.pdf', 2023], ['100025/a05.1_tc_ptoac_rns_rate_presentation.pdf', 2025]] as const) {
    const u = site + path
    const buf = await get(u)
    if (!isPdf(buf)) throw new Error(`no deck at ${path}`)
    const { tables, pool } = await isoneDeck(new Uint8Array(buf))
    // the deck comes after the filing of the same summer
    const doc = { k: `${year}0899-0000`, t: `New England owners’ regional rate deck, ${year}`, u }
    for (const t of tables) putTable('ISONE', t, doc)
    for (const [d, v] of pool) put('ISONE', POOL, { d, v, ...doc })
  }
}

await part('PJM', pjm)
await part('SPP', spp)
await part('CAISO', caiso)
await part('NYISO', nyiso)
await part('FERC filings', library)
if (FILL) await part('ISO-NE', isone)

// ---------- the file ----------
const zones = (l: [string, string, RegExp][]) => l.map(([id, name]) => ({ id, name }))
const outside = (id: string) => OUTSIDE.filter((o) => o.region === id)
const REGIONS: { id: string; unit: RateUnit; what: string; note?: string; names: { id: string; name: string }[]; pool?: string }[] = [
  { id: 'PJM', unit: 'kw', what: 'What PJM charges for network service in each zone.', names: PJM_ZONES },
  { id: 'MISO', unit: 'kw', what: 'Each owner’s own rate from Attachment O of its yearly filing at FERC.', note: 'Costs of lines shared across MISO are billed separately and are not in these rates. The smaller municipal and cooperative owners are left out. Ameren Transmission Company of Illinois and Wolverine have revenue but no rate of their own.', names: MISO_OWNERS },
  { id: 'SPP', unit: 'kw', what: 'The yearly firm rate in each SPP pricing zone.', note: 'Costs shared across SPP are billed separately. Sunflower’s zone took in Mid-Kansas Electric’s, which is why its revenue jumps in 2020.', names: SPP_ZONES },
  { id: 'CAISO', unit: 'mwh', what: 'Each owner’s high voltage revenue divided by its own load. Customers pay the statewide rate, which pools them all.', note: 'Owners with lines but no load of their own have revenue and no rate. Low voltage rates are not in this file.', names: zones(CAISO_OWNERS), pool: 'California statewide rate' },
  { id: 'NYISO', unit: 'mwh', what: 'What each owner charges to deliver power inside New York, averaged over the months of the year.', note: 'The charge moves every month because congestion revenue is credited against it. Niagara Mohawk’s was below zero for months of 2023.', names: [...zones(NYISO_OWNERS), { id: 'NTAC', name: 'New York Power Authority (statewide adder)' }] },
  { id: 'ISONE', unit: 'kw', what: 'New England pools its regional lines: everyone pays one rate. The owners differ in what they collect through it.', note: 'Each owner also has a local rate, which is not in this file.', names: zones(ISONE_OWNERS), pool: 'New England regional rate' },
  { id: 'SERTP', unit: 'kw', what: 'Each utility’s yearly firm rate from its filing at FERC.', note: 'Southern Company, TVA and Associated Electric publish no workbook with a yearly rate that this page can read.', names: outside('SERTP') },
  { id: 'SCRTP', unit: 'kw', what: 'The utility’s yearly firm rate from its filing at FERC.', note: 'Santee Cooper sets its own rate outside FERC and is not in this file.', names: outside('SCRTP') },
  { id: 'FRCC', unit: 'kw', what: 'Each utility’s yearly firm rate from its filing at FERC.', note: 'For Florida Power & Light only the former Gulf Power system states a yearly rate in its workbook.', names: outside('FRCC') },
  { id: 'NorthernGrid', unit: 'kw', what: 'Each utility’s yearly firm rate from its filing at FERC.', note: 'Bonneville sets its own rates outside FERC’s formula process and is not in this file. Puget’s rate swings as filed, because each year settles the one before.', names: outside('NorthernGrid') },
  { id: 'WestConnect', unit: 'kw', what: 'Each utility’s yearly firm rate from its filing at FERC.', note: 'Tucson Electric’s figures are trued up to real costs. Tri-State’s 2026 figure covers a smaller system, after most of it moved to SPP. Arizona Public Service, El Paso Electric and Nevada Power publish no workbook with a yearly rate that this page can read.', names: outside('WestConnect') },
]
const regions = REGIONS.flatMap((R): RegionTariffs[] => {
  const got = known.get(R.id)
  if (!got) return []
  const sources: RegionTariffs['sources'] = []
  const place = new Map<string, number>()
  const build = (id: string, name: string): RateOwner | undefined => {
    const all = [...(got.get(id)?.values() ?? [])].sort((a, b) => a.d.localeCompare(b.d))
    // a repeat within the year says nothing new, except the latest; one a year stays, to tell an unchanged rate from a missing one
    const l = all.filter((p, i) => !i || i === all.length - 1 || p.d.slice(0, 4) !== all[i - 1].d.slice(0, 4) || p.v !== all[i - 1].v || p.r !== all[i - 1].r)
    if (!l.length) return
    return {
      id, name,
      pts: l.map(({ d, v, r, p, k, t, u }) => {
        const key = `${u} ${k} ${t}`
        if (!place.has(key)) place.set(key, sources.push({ t, u, k }) - 1)
        return { d, v, r, s: place.get(key)!, p }
      }),
    }
  }
  const owners = R.names.map((n) => build(n.id, n.name)).filter((o): o is RateOwner => !!o)
  return owners.length ? [{ id: R.id, unit: R.unit, what: R.what, note: R.note, sources, owners, pool: R.pool ? build(POOL, R.pool) : undefined }] : []
})
if (!regions.length) {
  console.error('No transmission rates at all:', trouble.join('; '))
  process.exit(1)
}
const body = JSON.stringify(regions)
// the date is when the figures last changed, so an idle run leaves the file as it was
const same = last && JSON.stringify(last.regions) === body
if (!same) writeFileSync(OUT, JSON.stringify({ updatedAt: new Date().toISOString(), regions } satisfies TariffsData))
console.log(`Transmission rates${same ? ' (no change)' : ''}: ${regions.map((r) => `${r.id} ${r.owners.length} owners, ${r.owners.reduce((n, o) => n + o.pts.length, 0)} figures, to ${r.owners.map((o) => o.pts.at(-1)!.d).sort().at(-1)}`).join('; ')}${trouble.length ? `. Trouble: ${[...new Set(trouble)].slice(0, 12).join('; ')}` : ''}`)
