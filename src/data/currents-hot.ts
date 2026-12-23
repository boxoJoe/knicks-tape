// Hot filings: which FERC dockets are drawing comments right now, counted from
// eLibrary, FERC's own document library. scripts/snapshot-currents-hot.ts reads
// the library's daily list of filings; everything here is a plain count of those
// documents, with no estimate. Published as currents-hot.json.
import { baseDocket, RTO_APPLICANT, type IsoId } from './currents.ts'

/** What a library document is, for counting. */
export type DocKind = 'comment' | 'protest' | 'intervention' | 'answer' | 'filing' | 'issuance'
export interface LibDoc {
  id: string // accession number
  date: string // YYYY-MM-DD
  kind: DocKind
  dockets: string[] // base dockets, e.g. ER27-531
  text: string
  /** eLibrary's shelf: Gas, Electric, Hydro, Rulemaking… */
  libs?: string
}
export type HotGroup = 'electric' | 'gas' | 'hydro'
export interface HotDocket {
  docket: string
  group: HotGroup
  /** The filing that opened the docket, or the newest notice of it, in FERC's words. */
  title?: string
  who?: string
  iso?: IsoId
  /** Documents a day, oldest first; the last entry is HotData.to. */
  comments: number[]
  protests: number[]
  interventions: number[]
  recent: Omit<LibDoc, 'dockets' | 'libs'>[]
}
export interface HotData {
  updatedAt: string
  /** First and last filing dates counted (YYYY-MM-DD). */
  from: string
  to: string
  dockets: HotDocket[]
}
export const EMPTY_HOT: HotData = { updatedAt: '', from: '', to: '', dockets: [] }

// ---------- reading the library ----------
export const ELIBRARY_SEARCH = 'https://elibrary.ferc.gov/eLibraryWebAPI/api/Search/AdvancedSearch'
export const documentUrl = (accession: string) => `https://elibrary.ferc.gov/eLibrary/filelist?accession_number=${encodeURIComponent(accession)}`

/** The body eLibrary's own search page sends. A wrong dateType comes back as a clean "0 results", so it stays fixed here. */
export const librarySearch = (o: { from?: string; to?: string; docket?: string; page?: number; size?: number }) => ({
  searchText: '*', searchFullText: false, searchDescription: false,
  dateSearches: [{ dateType: 'filed_date', startDate: o.from ?? null, endDate: o.to ?? null }],
  availability: null, affiliations: [], categories: [], libraries: [], accessionNumber: null, eFiling: null,
  docketSearches: o.docket ? [{ docketNumber: o.docket, subDocketNumbers: [] }] : [],
  resultsPerPage: o.size ?? 200, curPage: o.page ?? 1, classTypes: [], sortBy: null, groupBy: 'NONE', idolResultID: null,
  allDates: !o.from && !o.to, opinion: null, fedRegisterCite: null, fedCourtCaseNumber: null, fercCite: null, parentAccessionNumber: null, orderNumber: null,
})

interface RawHit {
  acesssionNumber?: string // the library's own spelling
  accessionNumber?: string
  description?: string
  category?: string
  classTypes?: { documentClass?: string; documentType?: string }[]
  filedDate?: string
  issuedDate?: string
  docketNumbers?: string[]
  libraries?: string[]
}

/**
 * FERC files each document under a class ("Comments/Protest", "Intervention", "Pleading/Motion"…). The class
 * decides what counts; the start of the description ("Protest of…", "Motion to Intervene and Comments of…")
 * tells a protest from a comment, which FERC files under one class.
 */
export function docKind(category: string, classes: string, text: string): DocKind {
  if (/issuance/i.test(category)) return 'issuance'
  // what the document calls itself, before "of <company>": an answer to a protest is not a protest
  const head = text.split(/ (?:of|re|on|under|to the|in response|submits?) /i)[0]
  if (/^(motion .*)?answer|motion for leave to answer|reply to|response to/i.test(head)) return 'answer'
  if (/comments\/protest/i.test(classes)) return /protest/i.test(head) ? 'protest' : 'comment'
  if (/intervention/i.test(classes)) return /protest/i.test(head) ? 'protest' : /comment/i.test(head) ? 'comment' : 'intervention'
  if (/answer|response to/i.test(classes)) return 'answer'
  return 'filing'
}

const plain = (s: string) => s.replace(/&#39;|&apos;/g, '’').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const isoDate = (s?: string) => {
  const us = s?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  return us ? `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}` : (s?.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? '')
}

export function parseLibrary(json: unknown): { total: number; hits: number; docs: LibDoc[] } {
  const j = json as { searchHits?: RawHit[]; totalHits?: number; success?: boolean; errorMessage?: string }
  if (j.success === false || !Array.isArray(j.searchHits)) throw new Error(j.errorMessage || 'eLibrary sent no result list')
  const docs: LibDoc[] = []
  for (const h of j.searchHits) {
    const id = h.acesssionNumber ?? h.accessionNumber
    const date = isoDate(h.filedDate) || isoDate(h.issuedDate)
    // CP21-470-000 and P-2100-185 both reduce to the docket people follow
    const dockets = [...new Set((h.docketNumbers ?? []).map((d) => d.trim().toUpperCase().match(/^(?:[A-Z]{2}\d{2}-\d+|P-\d+)/)?.[0]).filter((d): d is string => !!d))]
    if (!id || !date || !dockets.length || /^report\/form$/i.test(h.classTypes?.[0]?.documentClass ?? '')) continue
    const text = plain(h.description ?? '').replace(/ in Docket\(s\)\/Project\(s\) .*$/, '').trim()
    const classes = (h.classTypes ?? []).map((c) => `${c.documentClass ?? ''}: ${c.documentType ?? ''}`).join('; ')
    docs.push({ id, date, kind: docKind(h.category ?? '', classes, text), dockets, text: text.length > 260 ? `${text.slice(0, 259).replace(/\s+\S*$/, '')}…` : text, libs: (h.libraries ?? []).join() || undefined })
  }
  return { total: j.totalHits ?? 0, hits: j.searchHits.length, docs }
}

// ---------- counting ----------
/** Electric, gas (with oil) or hydro: from the docket's prefix, or for rules and policy dockets, the shelf most of its documents sit on. */
export function groupOf(docket: string, docs: LibDoc[]): HotGroup {
  if (/^P-/.test(docket)) return 'hydro'
  if (/^(CP|RP|PR|OR|IS|PF|CI)\d/.test(docket)) return 'gas'
  if (!/^(RM|AD|PL)\d/.test(docket)) return 'electric'
  const n = (w: RegExp) => docs.filter((d) => w.test(d.libs ?? '')).length
  const [e, g, h] = [n(/electric/i), n(/gas|oil/i), n(/hydro/i)]
  return g > e && g >= h ? 'gas' : h > e ? 'hydro' : 'electric'
}

/**
 * What a docket is about, from the library's description of the filing that opened it. Tariff filings read
 * "PJM Interconnection, L.L.C. submits tariff filing per 35.13(a)(2)(iii: Reserve Market Reforms to be effective
 * 2/1/2027 under ER27-9": that gives the company and the subject. Any other description is kept as written.
 */
export function describeDocket(docs: LibDoc[], docket: string): { title: string; who?: string; iso?: IsoId } | null {
  const o = docs
    .filter((d) => d.dockets.includes(docket) && (d.kind === 'filing' || d.kind === 'issuance') && !/^(combined |errata |supplemental )?notice (?!of (inquiry|proposed|technical))/i.test(d.text))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))[0]
  if (!o) return null
  const m = o.text.match(/^(.+?) submits tariff filing per [\d.]+(?:\([^:]*)?: ?(.+)$/i)
  const title = (m ? m[2] : o.text).replace(/_/g, ' ').replace(/,? to be effective .*$/i, '').replace(/ under [A-Z]{1,2}\d{0,2}-\d+.*$/, '').replace(/^\d{4}-\d{2}-\d{2} /, '').trim()
  const rtos = RTO_APPLICANT.filter(([r]) => r.test(m ? m[1] : o.text))
  return { title: title || o.text, who: m?.[1], iso: rtos.length === 1 ? rtos[0][1] : undefined }
}
export const dayAdd = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10)

export function countDockets(docs: LibDoc[], from: string, to: string): HotDocket[] {
  const n = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1
  const by = new Map<string, HotDocket & { all: LibDoc[] }>()
  // the same comment entered more than once in a day (one person's repeat uploads, or public and restricted copies) counts once
  const said = new Set<string>()
  for (const d of docs) {
    const i = Math.round((Date.parse(d.date) - Date.parse(from)) / 864e5)
    if (i < 0 || i >= n) continue
    const key = `${d.date}|${d.text}|${d.dockets.join()}`
    if ((d.kind === 'comment' || d.kind === 'protest') && said.has(key)) continue
    said.add(key)
    for (const docket of d.dockets) {
      let h = by.get(docket)
      if (!h) by.set(docket, (h = { docket, group: 'electric', comments: Array(n).fill(0), protests: Array(n).fill(0), interventions: Array(n).fill(0), recent: [], all: [] }))
      h.all.push(d)
      if (d.kind === 'comment') h.comments[i]++
      else if (d.kind === 'protest') h.protests[i]++
      else if (d.kind === 'intervention') h.interventions[i]++
    }
  }
  return [...by.values()].map(({ all, ...h }) => ({
    ...h,
    group: groupOf(h.docket, all),
    recent: all
      .filter((d) => d.kind !== 'intervention')
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
      .slice(0, 6)
      .map(({ id, date, kind, text }) => ({ id, date, kind, text })),
  }))
}

export interface HotCount { comments: number; protests: number; interventions: number; said: number; before?: number }
/** Totals for the last `days` days; `before` is the same count for the stretch just before, when it is on file. */
export function hotCount(h: HotDocket, days: number): HotCount {
  const sum = (a: number[], end = a.length) => a.slice(Math.max(0, end - days), end).reduce((x, y) => x + y, 0)
  const n = h.comments.length
  const comments = sum(h.comments)
  const protests = sum(h.protests)
  return { comments, protests, interventions: sum(h.interventions), said: comments + protests, before: n >= days * 2 ? sum(h.comments, n - days) + sum(h.protests, n - days) : undefined }
}
/** A docket is marked Hot across the tab when this many comments and protests landed in the last week. */
export const HOT_MIN = 5
export const hotOf = (data: HotData, docket: string) => {
  const h = data.dockets.find((x) => x.docket === baseDocket(docket))
  const said = h ? hotCount(h, 7).said : 0
  return said >= HOT_MIN ? said : 0
}
