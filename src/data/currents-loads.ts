// The refreshing half of the Large Loads tab: every FERC docket about large loads, read from
// eLibrary by scripts/snapshot-currents-loads.ts and published as currents-loads.json. Nothing
// here is judged by hand: a docket's status is what FERC's newest order or letter says in
// the library's own description, and a deadline is a date printed in a FERC notice.
import type { DocKind } from './currents-hot.ts'
import type { LoadArea, LoadTopic } from './large-loads.ts'

export type LoadStatus = 'open' | 'pending' | 'deficient' | 'answered' | 'accepted' | 'partly' | 'ordered' | 'rejected' | 'withdrawn'
export const LOAD_STATUS: Record<LoadStatus, string> = {
  open: 'Open', pending: 'Waiting on FERC', deficient: 'FERC asked for more', answered: 'Questions answered', accepted: 'Accepted', partly: 'Accepted in part', ordered: 'Order issued', rejected: 'Rejected', withdrawn: 'Withdrawn',
}
/** Still to be decided, as far as the library shows. */
export const undecided = (s: LoadStatus) => s === 'open' || s === 'pending' || s === 'deficient' || s === 'answered'

export interface LoadDoc { id: string; d: string; k: DocKind; t: string }
export interface LoadDocket {
  docket: string
  area: LoadArea
  topic?: LoadTopic
  /** the applicant's or FERC's own words for the filing that opened it */
  title: string
  who?: string
  filed: string
  /** the filing that opened it */
  id: string
  /** the start date asked for in the newest version */
  eff?: string
  status: LoadStatus
  /** the document the status comes from */
  by?: { id: string; d: string; t: string }
  /** last day for comments, from FERC's newest notice, and that notice */
  due?: string
  dueBy?: string
  comments: number
  protests: number
  interventions: number
  recent: LoadDoc[]
  /** found by the description search, not named by hand */
  found?: boolean
}
export interface LoadsData { updatedAt: string; dockets: LoadDocket[] }
export const EMPTY_LOADS: LoadsData = { updatedAt: '', dockets: [] }

// ---------- reading the library's descriptions ----------
/** Notices and mailings that touch a docket without saying anything about it. */
export const isNoise = (t: string) => /^combined notice|staff attendance|service list|withdrawal of counsel|certificate of service|open letter|informational correspondence|\bresponse to U\.S\. (senator|rep)/i.test(t)

const iso = (m: string, d: string, y: string) => `${y.length === 2 ? `20${y}` : y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
/** "… to be effective 3/16/2027 under …"; 12/31/9998 is FERC's way of writing "not set". */
export function askedStart(t: string): string | undefined {
  const m = t.match(/to be effective (\d{1,2})\/(\d{1,2})\/(\d{4})/i)
  return m && +m[3] < 2100 ? iso(m[1], m[2], m[3]) : undefined
}
export const filingTitle = (t: string) => {
  const m = t.match(/^(.+?) submits tariff filing per [\d.]*(?:\([^:]*)?: ?(.+)$/i)
  const title = (m ? m[2] : t).replace(/_/g, ' ').replace(/,? to be effective .*$/i, '').replace(/ under [A-Z]{2}\d{2}-\d+.*$/, '').replace(/^\d{4}-\d{2}-\d{2} /, '').trim()
  return { who: m?.[1], title }
}

/** A library document with FERC's class for it. */
type Event = LoadDoc & { cls: string }
const isTariff = (h: Event) => h.k === 'filing' && /submits tariff filing/i.test(h.t)
/** Walks a docket's filings and orders in order; the last one that changes something decides. */
export function loadStatus(docket: string, hits: Event[]): { status: LoadStatus; by?: Event } {
  const er = docket.startsWith('ER')
  let status = (er || /^(RD|RR)/.test(docket) ? 'pending' : 'open') as LoadStatus
  let by: Event | undefined
  const set = (s: LoadStatus, h: Event) => {
    status = s
    by = h
  }
  for (const h of hits.filter((x) => !isNoise(x.t)).sort((a, b) => a.d.localeCompare(b.d) || a.id.localeCompare(b.id))) {
    if (isTariff(h)) {
      if (/35\.17\(a\)|withdraw entire/i.test(h.t) && /withdraw/i.test(h.t)) set('withdrawn', h)
      // an answer to FERC's questions; any other amendment leaves them standing
      else if (status === 'deficient' && /deficiency|35\.17\(b\)/i.test(h.t)) set('answered', h)
    } else if (h.k === 'issuance') {
      if (/is deficient|deficiency letter/i.test(`${h.t} ${h.cls}`)) set('deficient', h)
      else if (!/order\/opinion/i.test(h.cls) || /^errata|denial of rehearing by operation/i.test(h.t)) continue
      else if (/accepting .*\bin part\b.*rejecting|rejecting .*in part/i.test(h.t)) set('partly', h)
      else if (er && /order (conditionally )?(accepting|approving)|order .*, accepting/i.test(h.t)) {
        // a later letter order on a compliance filing does not undo a split decision
        if (status !== 'partly') set('accepted', h)
        else by = h
      } else if (er && /order rejecting|order denying/i.test(h.t)) set('rejected', h)
      else if (/^(RD|RR)/.test(docket) && /order approving/i.test(h.t)) set('accepted', h)
      else if (er || /^(RD|RR)/.test(docket)) set('ordered', h)
      // complaint and investigation dockets stay open; their newest order is worth naming
      else by = h
    }
  }
  return { status, by }
}

/** The comment deadline a FERC notice sets for one docket, if it sets one. */
export function noticeDue(text: string, docket: string): string | undefined {
  const t = text.replace(/\s+/g, ' ')
  const spelled = t.match(/comments[^.]{0,120}?extended to and including ([A-Z][a-z]+) (\d{1,2}), (\d{4})/)
  if (spelled) {
    const m = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].indexOf(spelled[1]) + 1
    if (m) return iso(String(m), spelled[2], spelled[3])
  }
  const fixed = t.match(/hereby corrects (?:and extends )?the comments? due dates? to 5 ?pm ET (\d{1,2})\/(\d{1,2})\/(\d{2})/i)
  if (fixed) return iso(fixed[1], fixed[2], fixed[3])
  // a combined notice lists many filings: take this docket's own entry
  const at = t.split(/(?=Docket Numbers?: )/).filter((p) => new RegExp(`^Docket Numbers?: [^:]*\\b${docket}-\\d{3}`).test(p))
  const m = at.map((p) => p.match(/Comment Date: 5 ?p\.?m\.? ET (\d{1,2})\/(\d{1,2})\/(\d{2})/i)).filter((x) => !!x).at(-1)
  return m ? iso(m[1], m[2], m[3]) : undefined
}
export const setsDeadline = (t: string) => /^combined notice of filings|extension of time|extending comment|^errata to the .*combined notice/i.test(t) && !/denying|motion/i.test(t)

/** The region a found docket belongs to: the operator that filed it, or the one its title names. */
export function areaOf(t: string): LoadArea {
  const has = (r: RegExp) => r.test(t)
  if (has(/PJM/)) return 'PJM'
  if (has(/Midcontinent Independent|\bMISO\b/)) return 'MISO'
  if (has(/Southwest Power Pool|\bSPP\b/)) return 'SPP'
  if (has(/California Independent System|CAISO|EL26-71/)) return 'CAISO'
  if (has(/New York Independent System|NYISO/)) return 'NYISO'
  if (has(/ISO New England|ISO-NE\b/)) return 'ISONE'
  if (has(/North American Electric Reliability/)) return 'US'
  return 'OUT'
}
