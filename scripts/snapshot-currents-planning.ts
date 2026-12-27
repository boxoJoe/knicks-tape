// Currents' planning desk. Writes src/data/currents-planning.json (each region's
// planning process: newest study documents and Order No. 1920 filings) and
// src/data/currents-projects.json (every planned or under construction transmission
// project the operators publish, placed at the substations it names) and
// src/data/currents-built.json (the finished ones, for the live map's line and substation cards).
// Run by the scheduled GitHub build; no keys needed.
//   node scripts/snapshot-currents-planning.ts
//
// The project lists change monthly at most and are read twice a day; the document
// pages every three hours. A source that fails keeps what was read from it last time.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { unpackAtlas, lineBetween, milesApart, placeName, type Atlas, type Sub } from '../src/data/currents-atlas.ts'
import { localDay, RTO_APPLICANT, type IsoId } from '../src/data/currents.ts'
import { dayAdd, librarySearch } from '../src/data/currents-hot.ts'
import { caseStatus, rateTitle, RATE_STATUS, regionOf, utilityOf, type RateEvent } from '../src/data/currents-rates.ts'
import { type BuiltFile, packProjects, parseCaisoProjects, parseErcotProjects, parseIsoneProjects, parseNorthernGridProjects, parseNyisoProjects, parsePjmProjects, parseScrtpProjects, parseSppProjects, unpackProjects, type PlacedProject, type PlanDoc, type PlanningData, type ProjectsFile, type Pt, type TxProject, type TxRead, type TxSource } from '../src/data/planning.ts'
import { ask, parallel, UA, type Hit } from './elibrary.ts'
import { pdfLines } from './pdf.ts'
import { readXlsx, unzip } from './xlsx.ts'

const OUT = new URL('../src/data/currents-planning.json', import.meta.url).pathname
const OUT_PROJECTS = new URL('../src/data/currents-projects.json', import.meta.url).pathname
const OUT_BUILT = new URL('../src/data/currents-built.json', import.meta.url).pathname
const CACHE = new URL('../.cache/', import.meta.url).pathname
mkdirSync(CACHE, { recursive: true })
const read = <T,>(path: string, fallback: T): T => {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch {
    return fallback
  }
}
const now = new Date().toISOString()
const today = localDay('America/New_York').ymd.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')
const year = +today.slice(0, 4)
const log: string[] = []
/** When each source last answered. */
const seen = read<Record<string, string>>(`${CACHE}currents-planning-seen.json`, {})
const due = (key: string, hours: number) => !seen[key] || Date.now() - Date.parse(seen[key]) > hours * 3600e3
async function from<T>(key: string, job: () => Promise<T>): Promise<T | null> {
  try {
    const r = await job()
    seen[key] = now
    return r
  } catch (e) {
    const why = (e as Error & { cause?: { code?: string } }).cause?.code
    log.push(`FAIL ${key}: ${(e as Error).message.slice(0, 160)}${why ? ` (${why})` : ''}`)
    return null
  }
}
async function get(url: string, ms = 60000) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: AbortSignal.timeout(ms) })
  if (!r.ok) throw new Error(`HTTP ${r.status} from ${new URL(url).host}`)
  return r
}
const page = async (url: string) => (await get(url, 30000)).text()
const file = async (url: string) => Buffer.from(await (await get(url, 90000)).arrayBuffer())
const text = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(+n)).replace(/&quot;/g, '"').replace(/&ndash;/g, '–').replace(/&rsquo;/g, '’').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const abs = (href: string, base: string) => new URL(href.replace(/&amp;/g, '&').replace(/ /g, '%20'), base).href
/** "December 17 2026", "Dec. 16, 2026, 7:28 a.m.", "12.21.2026" → 2026-12-17 */
const day = (s: string) => {
  const n = s.match(/\b(\d{1,2})[./](\d{1,2})[./](20\d\d)\b/)
  if (n) return `${n[3]}-${n[1].padStart(2, '0')}-${n[2].padStart(2, '0')}`
  const m = s.match(/\b([A-Z][a-z]{2})[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?,? (20\d\d)/)
  const mo = m ? 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m[1]) / 3 : -1
  return m && Number.isInteger(mo) && mo >= 0 ? `${m[3]}-${String(mo + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}` : ''
}

/** The first of these addresses that holds a PDF, for a yearly file whose newest edition may not be out. Says why when none does. */
async function firstPdf(urls: string[]) {
  const why: string[] = []
  for (const url of urls) {
    try {
      const r = await get(url, 60000)
      const buf = Buffer.from(await r.arrayBuffer())
      if (buf.subarray(0, 4).toString('latin1') === '%PDF') return { url, r, buf }
      why.push(`${r.headers.get('content-type')}, not a PDF`)
    } catch (e) {
      why.push((e as Error & { cause?: { code?: string } }).cause?.code ?? (e as Error).message)
    }
  }
  throw new Error(why.join('; '))
}

// ---------- the project lists ----------
/** `hours` between reads, 12 unless the list changes less often than that. */
interface List { hours?: number; region: string; key: string; title: string; read: () => Promise<{ url: string; published: string; read: TxRead }> }
/** The date a file was last changed on the operator's server. */
const changed = (r: Response) => {
  const m = r.headers.get('last-modified')
  return m ? new Date(m).toISOString().slice(0, 10) : ''
}
async function isone(kind: 'RSP' | 'ACL') {
  const j = (await (await get('https://www.iso-ne.com/api/1/services/documents.json?query=&pre_document_type_value=RSP%20Project%20Lists%20and%20Asset%20Condition%20Lists&start=0&rows=14&sort=publish_date_dt%20desc')).json()) as { documents: { document_title_s?: string; path: string; publish_date_dt: string; file_type?: string }[] }
  const re = kind === 'RSP' ? /rsp.*project.*list/i : /asset.*condition.*list/i
  const d = j.documents.find((x) => /xls/i.test(x.file_type ?? x.path) && re.test(`${x.path}`))
  if (!d) throw new Error(`no ${kind} workbook listed`)
  const url = `https://www.iso-ne.com${d.path}`
  return { url, published: d.publish_date_dt.slice(0, 10), read: parseIsoneProjects(readXlsx(await file(url))[0].rows, kind) }
}
const LISTS: List[] = [
  {
    region: 'PJM', key: 'PJM', title: 'PJM transmission cost and construction status',
    read: async () => {
      const url = 'https://www.pjm.com/pjmfiles/media/planning/projectConstruction-data/projectCostUpgrades.xml'
      const r = await get(url, 120000)
      return { url: 'https://www.pjm.com/planning/m/project-construction', published: changed(r) || today, read: parsePjmProjects(await r.text()) }
    },
  },
  {
    region: 'ERCOT', key: 'ERCOT', title: 'ERCOT Transmission Project and Information Tracking',
    read: async () => {
      const h = await page('https://www.ercot.com/gridinfo/planning')
      const m = h.match(/href="([^"]+\.xlsx)" title="Transmission Project and Information Tracking"[\s\S]{0,900}?<span class="">([^<]+)</)
      if (!m) throw new Error('no TPIT workbook listed')
      return { url: m[1], published: day(m[2]), read: parseErcotProjects(readXlsx(await file(m[1]))) }
    },
  },
  {
    region: 'SPP', key: 'SPP', title: 'SPP quarterly project tracking report',
    read: async () => {
      const list = sppDocs(await page('https://www.spp.org/spp-documents-filings/?id=18641'))
      const d = list.find((x) => /project tracking report appendix/i.test(x.t) && /\.zip$/i.test(x.u))
      if (!d) throw new Error('no project tracking appendix listed')
      const zip = unzip(await file(d.u))
      const sheet = (n: number) => {
        const f = [...zip].find(([k]) => new RegExp(`appendix ${n}[^/]*\\.xlsx$`, 'i').test(k))?.[1]
        return f ? (readXlsx(f).find((s) => s.rows.some((r) => /^NTC ID/i.test(r[0] ?? '')))?.rows ?? []) : []
      }
      return { url: d.u, published: d.d, read: parseSppProjects(sheet(1), sheet(2)) }
    },
  },
  {
    region: 'CAISO', key: 'CAISO', title: 'California ISO approved transmission projects',
    read: async () => {
      // issued for the Transmission Development Forum each January and July
      const issues = [[year + 1, 'january'], [year, 'july'], [year, 'january'], [year - 1, 'july']]
      const { url, r, buf } = await firstPdf(issues.map(([y, m]) => `https://www.caiso.com/documents/attachment-1-approved-projects-transmission-planning-process-${m}-${y}.pdf`))
      return { url, published: changed(r), read: parseCaisoProjects(await pdfLines(buf)) }
    },
  },
  {
    // comes out once a year, and often fails to open from GitHub's machines
    region: 'NYISO', key: 'NYISO', hours: 24 * 7, title: 'NYISO Gold Book, proposed transmission facilities',
    read: async () => {
      const { url, r, buf } = await firstPdf([year, year - 1].map((y) => `https://www.nyiso.com/documents/20142/2226333/${y}-Gold-Book-Public.pdf`))
      return { url, published: changed(r) || `${url.match(/(\d{4})-Gold/)![1]}-04`, read: parseNyisoProjects(await pdfLines(buf, { from: 130 })) }
    },
  },
  { region: 'ISONE', key: 'ISO-NE projects', title: 'ISO New England RSP project list', read: () => isone('RSP') },
  { region: 'ISONE', key: 'ISO-NE asset condition', title: 'New England asset condition list', read: () => isone('ACL') },
  {
    region: 'SCRTP', key: 'SCRTP', title: 'Dominion Energy South Carolina projects of $2 million and up',
    read: async () => {
      const m = (await page('https://www.scrtp.com/')).match(/href="([^"]*2million[^"]*\.pdf)"/i)
      if (!m) throw new Error('no project descriptions listed')
      const url = abs(m[1], 'https://www.scrtp.com/')
      const r = await get(url)
      return { url, published: changed(r), read: parseScrtpProjects(await pdfLines(Buffer.from(await r.arrayBuffer()))) }
    },
  },
  {
    region: 'NorthernGrid', key: 'NorthernGrid', title: 'NorthernGrid study scope, member and developer projects',
    read: async () => {
      const d = ngDocs(await page('https://www.northerngrid.net/resources/')).find((x) => /study scope/i.test(x.t) && !/draft|comment/i.test(x.t))
      if (!d) throw new Error('no approved study scope listed')
      return { url: d.u, published: d.d, read: parseNorthernGridProjects(await pdfLines(await file(d.u))) }
    },
  },
]

// ---------- the planning documents ----------
function sppDocs(h: string): PlanDoc[] {
  return [...h.matchAll(/<div class="doc[^>]*>\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<small>([^<]+)<\/small>/g)].map((m) => ({ d: day(m[3]), t: text(m[2]), u: `https://www.spp.org${m[1].toLowerCase().replace(/&amp;/g, '&').replace(/ /g, '%20')}` })).filter((x) => x.d)
}
function ngDocs(h: string): PlanDoc[] {
  return h.split(/class="content-card__title">/).slice(1).map((c) => {
    const f = c.match(/content-card__attachment"\s*href="([^"]+)"/)?.[1]
    return { d: day(c.match(/meta-item">\s*([^<]*20\d\d,[^<]*)</)?.[1] ?? ''), t: text(c.split('</h5>')[0]), u: f ? abs(f, 'https://www.northerngrid.net/') : '' }
  }).filter((x) => x.d && x.u)
}
interface Desk { title: string; url: string; read: () => Promise<PlanDoc[]>; cycle?: RegExp }
const DESKS: Record<string, Desk> = {
  PJM: {
    title: 'Transmission Expansion Advisory Committee', url: 'https://www.pjm.com/committees-and-groups/committees/teac', cycle: /\b20\d\d(?:\/\d\d)? RTEP(?: Window \d)?/i,
    read: async () => {
      const h = await page('https://www.pjm.com/committees-and-groups/committees/teac')
      return h.split('btn-slide-MeetingMaterials">').slice(1).flatMap((m) => {
        const d = day(m.slice(0, 14))
        const g = text(m.slice(m.indexOf('</a>'), m.indexOf('</h4>')).replace('</a>', '')).replace(/^- /, '').replace('Transmission Expansion Advisory Committee', 'TEAC meeting')
        return [...m.matchAll(/material\d+_date">([\d.]+)<[\s\S]*?<a href="([^"]+\.pdf)"[^>]*>([\s\S]*?)<\/a>/g)].filter((x) => !/^(agenda|minutes)/i.test(text(x[3]))).slice(0, 12).map((x) => ({ d, t: text(x[3]).replace(/^Item \d+\w? - /i, ''), u: abs(x[2], 'https://www.pjm.com'), g }))
      })
    },
  },
  SPP: {
    title: 'Integrated and consolidated planning postings', url: 'https://www.spp.org/engineering/transmission-planning/', cycle: /\b20\d\d ITP|\b20\d\d (?:Consolidated Planning Process|CPP)/i,
    read: async () => [...sppDocs(await page('https://www.spp.org/spp-documents-filings/?id=31491')).map((x) => ({ ...x, g: 'Integrated Transmission Plan' })), ...sppDocs(await page('https://www.spp.org/spp-documents-filings/?id=635400')).map((x) => ({ ...x, g: 'Consolidated Planning Process' }))],
  },
  ISONE: {
    title: 'Planning Advisory Committee', url: 'https://www.iso-ne.com/committees/planning/planning-advisory', cycle: /\b20\d\d (?:Regional System Plan|RSP|Longer-Term Transmission|Boston|Economic Study)[A-Za-z ]{0,30}/i,
    read: async () => {
      const j = (await (await get('https://www.iso-ne.com/api/1/services/documents.json?query=&q=*&source=docLibraryWidget&pre_document_committee_value=Planning%20Advisory%20Committee&start=0&rows=60&sort=publish_date_dt%20desc')).json()) as { documents: { document_title_s?: string; path: string; publish_date_dt: string }[] }
      return j.documents.map((x) => ({ d: x.publish_date_dt.slice(0, 10), t: (x.document_title_s ?? '').replace(/^\d{4}-\d\d-\d\d /, '').replace(/^PAC [A-Z]\d+(\.\d+)*\.? /, ''), u: `https://www.iso-ne.com${x.path}`, g: (x.document_title_s ?? '').match(/^(\d{4}-\d\d-\d\d) PAC/) ? `PAC meeting ${(x.document_title_s ?? '').slice(0, 10)}` : undefined })).filter((x) => x.t && !/agenda|minutes/i.test(x.t))
    },
  },
  ERCOT: {
    title: 'Planning reports', url: 'https://www.ercot.com/gridinfo/planning', cycle: /\b20\d\d (?:Regional Transmission Plan|Long-Term System Assessment|Report on Existing and Potential)[^,(]{0,60}/i,
    read: async () => {
      const h = await page('https://www.ercot.com/gridinfo/planning')
      return [...h.matchAll(/<a download href="([^"]+)" title="([^"]+)"[\s\S]{0,900}?<span class="">([^<]+)</g)].map((m) => ({ d: day(m[3]), t: text(m[2]), u: m[1] })).filter((x) => x.d)
    },
  },
  CAISO: {
    title: 'Transmission planning process', url: 'https://www.caiso.com/generation-transmission/transmission/transmission-planning', cycle: /\b20\d\d-20\d\d Transmission Plan(?:ning Process)?/i,
    read: async () => {
      const h = await page('https://www.caiso.com/generation-transmission/transmission/transmission-planning')
      const list = [...h.matchAll(/<a\b[^>]*href="(\/documents\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ t: text(m[2]), u: abs(m[1], 'https://www.caiso.com') })).filter((x, i, a) => x.t && a.findIndex((y) => y.u === x.u) === i).slice(0, 14)
      // the page gives no dates; the server says when each file was last changed
      const out: PlanDoc[] = []
      for (const x of list) {
        const r = await fetch(x.u, { method: 'HEAD', headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) }).catch(() => null)
        if (r?.ok && changed(r)) out.push({ d: changed(r), ...x })
      }
      return out
    },
  },
  SERTP: {
    title: 'SERTP reference library', url: 'https://www.southeasternrtp.com/reference_library.cshtml', cycle: /\b20\d\d SERTP (?:Process|Regional Transmission Plan\w*)/i,
    read: async () => {
      const h = await page('https://www.southeasternrtp.com/reference_library.cshtml')
      return h.split(/<li class="sub">/).slice(1, 9).flatMap((s) => {
        // "2026 December 15th - 4th Quarter SERTP Meeting"
        const g = text(s.split('</li>')[0])
        const m = g.match(/^(20\d\d) ([A-Z][a-z]+ \d{1,2})/)
        const d = m ? day(`${m[2]}, ${m[1]}`) : ''
        // files whose pages are marked as critical infrastructure information are not linked from here
        return d ? [...s.matchAll(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((x) => ({ d, t: text(x[2]), u: abs(x[1], 'https://www.southeasternrtp.com/'), g: g.replace(/^20\d\d [A-Z][a-z]+ \d+\w* - /, '') })).filter((x) => !/agenda|CEII/i.test(x.t)) : []
      })
    },
  },
  NorthernGrid: { title: 'NorthernGrid resources', url: 'https://www.northerngrid.net/resources/', cycle: /\b20\d\d-20\d\d (?:Approved )?(?:Study Scope|Cycle|Regional Transmission Plan)/i, read: async () => ngDocs(await page('https://www.northerngrid.net/resources/')) },
  SCRTP: {
    title: 'SCRTP meetings', url: 'https://www.scrtp.com/',
    read: async () => {
      const h = await page('https://www.scrtp.com/')
      return [...h.matchAll(/<a\b[^>]*href="([^"]*meeting[^"]*?(20\d\d-\d\d-\d\d)[^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ d: m[2], t: `${text(m[3])}, ${m[2]}`, u: abs(m[1], 'https://www.scrtp.com/') }))
    },
  },
}

// ---------- where a project is ----------
const GRID: Record<string, IsoId | string> = { PJM: 'PJM', ERCOT: 'ERCOT', SPP: 'SPP', CAISO: 'CAISO', NYISO: 'NYISO', ISONE: 'ISONE', NorthernGrid: 'NorthernGrid', SCRTP: 'SERTP' }
let atlas: Atlas | null = null
/**
 * At the substations it names, or nowhere. A name shared by several substations, a match outside the
 * project's own states, or two ends too far apart for the voltage leave the project off the map.
 */
function place(p: Pick<TxProject, 'region' | 'ends' | 'name' | 'states' | 'kv' | 'miles'>): Pt[] | undefined {
  if (!atlas) return
  const grid = GRID[p.region] as IsoId
  const names = p.ends?.length ? p.ends : [p.name]
  const ok = (s: Sub[]) => !p.states.length || s.every((x) => !x.state || p.states.includes(x.state))
  const pt = (s: Sub): Pt => [Math.round(s.at[0] * 1e4) / 1e4, Math.round(s.at[1] * 1e4) / 1e4]
  const pair = names.length > 1 ? placeName(atlas, `${names[0]} - ${names[1]}`, grid, p.kv) : placeName(atlas, names[0], grid, p.kv)
  if (!pair || pair.guess || !ok(pair.subs)) return
  if (pair.subs.length === 2) {
    const far = milesApart(pair.subs[0].at, pair.subs[1].at)
    const joined = lineBetween(atlas, pair.subs[0], pair.subs[1])
    if (!joined && far > ((p.kv ?? 0) >= 345 ? 180 : 60)) return
    if (p.miles && far > p.miles * 2.5 + 15) return
  }
  return pair.subs.map(pt)
}

// ---------- run ----------
const last = read<PlanningData | null>(OUT, null)
const lastProjects = read<ProjectsFile | null>(OUT_PROJECTS, null)
let projects: PlacedProject[] = lastProjects?.rows?.length ? unpackProjects(lastProjects) : []
/** Finished work per list, only what could be placed: work nobody can be shown the site of is no use to the map. */
const built: Record<string, BuiltFile['lists'][string]> = { ...(read<BuiltFile | null>(OUT_BUILT, null)?.lists ?? {}) }
const HAS_BUILT = ['PJM', 'ERCOT', 'SPP', 'ISO-NE projects', 'ISO-NE asset condition']
const lists: TxSource[] = [...(last?.lists ?? [])]
const keyOf = (p: TxProject) => (p.region === 'ISONE' ? (p.id.startsWith('ACL') ? 'ISO-NE asset condition' : 'ISO-NE projects') : p.region)
const stale = LISTS.filter((l) => (due(`list ${l.key}`, l.hours ?? 12) || !lists.some((x) => x.title === l.title) || (HAS_BUILT.includes(l.key) && !built[l.key])) && due(`tried ${l.key}`, 1))
if (stale.length) {
  const raw = read<Parameters<typeof unpackAtlas>[0] | null>(new URL('../public/currents-atlas/index.json', import.meta.url).pathname, null)
  if (raw) atlas = unpackAtlas(raw)
}
let touched = 0
await Promise.all(
  stale.map(async (l) => {
    const r = await from(`list ${l.key}`, l.read)
    // a list that did not open keeps its last copy and is tried again in an hour, not every build
    if (!r) return void (seen[`tried ${l.key}`] = now)
    const had = projects.filter((p) => keyOf(p) === l.key).length
    if (r.read.projects.length < had * 0.5) return void log.push(`FAIL ${l.key}: only ${r.read.projects.length} projects (had ${had}); keeping the last list`)
    projects = [...projects.filter((p) => keyOf(p) !== l.key), ...r.read.projects.map((p) => ({ ...p, at: place(p) }))]
    if (r.read.built?.length) {
      const rows = r.read.built.flatMap((b): BuiltFile['lists'][string]['rows'] => {
        const at = place(b)
        return at ? [[b.id, b.name, b.owner ?? '', b.on, b.kv ?? 0, b.cost ?? 0, at.flat()]] : []
      })
      built[l.key] = { region: l.region, title: l.title, url: r.url, published: r.published, rows }
      log.push(`ok   ${l.key}: ${r.read.built.length} finished, ${rows.length} placed`)
    }
    const i = lists.findIndex((x) => x.title === l.title)
    const src: TxSource = { region: l.region, title: l.title, url: r.url, published: r.published, done: r.read.done, cancelled: r.read.cancelled }
    if (i < 0) lists.push(src)
    else lists[i] = src
    touched++
    log.push(`ok   ${l.key}: ${r.read.projects.length} projects, ${projects.filter((p) => keyOf(p) === l.key && p.at).length} placed (${r.published})`)
  }),
)

const regions: PlanningData['regions'] = { ...(last?.regions ?? {}) }
await Promise.all(
  Object.entries(DESKS).map(async ([id, d]) => {
    if (!due(`docs ${id}`, 3)) return
    const got = await from(`docs ${id}`, d.read)
    if (!got) return
    if (!got.length) return void log.push(`FAIL docs ${id}: the page listed nothing`)
    const docs = got.filter((x, i) => x.d > dayAdd(today, -900) && got.findIndex((y) => y.u === x.u) === i).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 24)
    // the studies the newest documents name, two at most: one cycle is often closing as the next opens
    const studies = docs.filter((x) => x.d > dayAdd(docs[0].d, -150)).flatMap((x) => {
      const t = d.cycle && `${x.t} ${x.g ?? ''}`.match(d.cycle)?.[0].trim()
      return t ? [{ t, d: x.d, u: x.u }] : []
    }).filter((x, i, a) => a.findIndex((y) => y.t.toLowerCase() === x.t.toLowerCase()) === i).slice(0, 2)
    regions[id] = { ...regions[id], cases: regions[id]?.cases ?? [], docs, studies, source: { title: d.title, url: d.url, checked: now } }
    log.push(`ok   docs ${id}: ${docs.length}, newest ${docs[0]?.d}`)
  }),
)

// ---------- Order No. 1920 at FERC, for every region ----------
const planRegion = (h: Hit, utility: string) => {
  // one Duke company files for all three; Florida's is its own region
  if (/\bDEF\b/.test(h.t)) return 'FRCC'
  const own = regionOf(utility, '')
  if (own) return own
  if (/matl|avista|black hills power|nv energy/i.test(utility)) return 'NorthernGrid'
  const t = `${h.t.split(' submits ')[0]} ${h.by.join(' ')}`
  return RTO_APPLICANT.find(([r]) => r.test(t))?.[1]
}
if (due('Order 1920', 6)) {
  const found = await from('Order 1920', async () => {
    const hits = new Map<string, Hit>()
    for (const t of ['"Order 1920"', '"Order Nos. 1920"', '"Order No. 1920"', '"long-term regional transmission planning"'])
      for (let p = 1; p < 4; p++) {
        const r = await ask({ ...librarySearch({ from: dayAdd(today, -480), to: today, page: p }), searchText: t, searchDescription: true })
        for (const h of r.hits) hits.set(h.id, h)
        if (r.hits.length < 200) break
      }
    return [...hits.values()]
  })
  if (found?.length) {
    const cases: Record<string, PlanningData['regions'][string]['cases']> = {}
    const firsts = found.filter((h) => h.k === 'filing' && /submits tariff filing/i.test(h.t) && /^ER/.test(h.dockets[0] ?? '')).sort((a, b) => a.d.localeCompare(b.d))
    await parallel([...new Set(firsts.map((h) => h.dockets[0]))], async (docket) => {
      const h = firsts.find((x) => x.dockets[0] === docket)!
      const id = planRegion(h, utilityOf(h.t, h.by))
      if (!id) return
      const all = await ask(librarySearch({ docket }))
      const events = all.hits.map((x): RateEvent => ({ d: x.d, id: x.id, t: x.t, k: x.k === 'issuance' ? 'order' : x.k === 'protest' ? 'protest' : x.k === 'comment' ? 'comment' : 'filing' }))
      const { status, by } = caseStatus(events, 'revision')
      const utility = utilityOf(h.t, h.by) || h.t.split(' submits ')[0]
      ;(cases[id] ??= []).push({ docket, utility, title: rateTitle(h.t).title, filed: h.d, id: h.id, status: RATE_STATUS[status], on: by?.d, by: by?.id })
    }, { fail: (m) => log.push(`FAIL Order 1920: ${m}`) })
    // a docket the library did not answer for keeps its last entry
    const got = new Set(Object.values(cases).flat().map((c) => c.docket))
    for (const [id, r] of Object.entries(regions)) for (const c of r.cases) if (!got.has(c.docket) && c.filed > dayAdd(today, -480)) (cases[id] ??= []).push(c)
    for (const [id, list] of Object.entries(cases)) regions[id] = { ...regions[id], docs: regions[id]?.docs ?? [], cases: list.sort((a, b) => b.filed.localeCompare(a.filed)) }
    log.push(`ok   Order 1920: ${Object.values(cases).flat().length} filings in ${Object.keys(cases).length} regions`)
  }
}

writeFileSync(OUT, JSON.stringify({ updatedAt: now, regions, lists } satisfies PlanningData))
if (touched) {
  const order = ['building', 'planned', 'proposed', 'concept']
  projects.sort((a, b) => a.region.localeCompare(b.region) || order.indexOf(a.status) - order.indexOf(b.status) || a.id.localeCompare(b.id))
  writeFileSync(OUT_PROJECTS, JSON.stringify(packProjects(projects, now)))
}
if (touched) writeFileSync(OUT_BUILT, JSON.stringify({ updatedAt: now, lists: built } satisfies BuiltFile))
writeFileSync(`${CACHE}currents-planning-seen.json`, JSON.stringify(seen))
console.log(log.join('\n') || 'nothing due')
console.log(`ok   Currents planning: ${projects.length} projects, ${projects.filter((p) => p.at).length} on the map`)
