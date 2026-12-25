// How the hand-read large load timelines keep themselves current without anyone rereading them.
//
// scripts/snapshot-load-dates.ts watches the places these dates come from (ERCOT's slide decks,
// calendar and rule list; the operators' own filings at FERC) and looks in each new document for
// the sentence or table row that gave a date before. RULES holds those sentences, with {D} where the
// date stands. A date only changes when the source's own words give a new one, and the words
// are kept and shown. Whatever a rule cannot read is listed as a new document, never guessed at.
import type { LoadsData, LoadStatus } from './currents-loads.ts'
import type { SppStudies } from './load-studies.ts'
import { LOAD_ITEMS, LOADS_READ, type LoadItem, type LoadStep } from './large-loads.ts'
import { endOf, startOf, type Cycle, type LooseDay, type Step } from './planning-cycles.ts'

// ---------- reading a date as documents write it ----------
export interface Span { from: LooseDay; to?: LooseDay }
const MONTH = '(?:Jan(?:uary|\\.)?|Feb(?:ruary|\\.)?|Mar(?:ch|\\.)?|Apr(?:il|\\.)?|May|June?\\.?|July?\\.?|Aug(?:ust|\\.)?|Sept?(?:ember|\\.)?|Oct(?:ober|\\.)?|Nov(?:ember|\\.)?|Dec(?:ember|\\.)?)'
const YEAR = '20[2-4]\\d'
const TO = '(?:-| - | to | through )'
/** Every way of writing a date that the reader understands, longest first. */
export const DATE = [
  `${MONTH} \\d{1,2}, ${YEAR}${TO}${MONTH} \\d{1,2}, ${YEAR}`,
  `${MONTH} \\d{1,2}${TO}${MONTH} \\d{1,2}, ${YEAR}`,
  `${MONTH} \\d{1,2}(?:${TO}\\d{1,2})?, ${YEAR}`,
  `${MONTH}(?: ${YEAR})?${TO}${MONTH} ${YEAR}`,
  `(?:(?:early|mid|late)[ -])?${MONTH},? ${YEAR}`,
  `(?:first|second|third|fourth) quarter(?: of)? ${YEAR}`,
  `Q[1-4](?: of)? ${YEAR}`,
  `(?:early|mid|late|spring|summer|fall)[ -](?:of )?${YEAR}`,
  YEAR,
].join('|')

const pad = (n: number) => String(n).padStart(2, '0')
const month = (s: string) => ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(s.slice(0, 3).toLowerCase()) + 1
const PART: Record<string, [number, number]> = { first: [1, 3], second: [4, 6], third: [7, 9], fourth: [10, 12], q1: [1, 3], q2: [4, 6], q3: [7, 9], q4: [10, 12], early: [1, 3], mid: [5, 8], late: [10, 12], spring: [3, 5], summer: [6, 9], fall: [9, 11] }
/** "Jan. 15-22, 2027", "second quarter of 2028", "early 2027" → days or months, as precise as the words. */
export function readDate(text: string): Span | undefined {
  const s = text.replace(/\s+/g, ' ').trim()
  const years = [...s.matchAll(new RegExp(YEAR, 'g'))].map((m) => +m[0])
  if (!years.length) return
  const y2 = years.at(-1)!
  const y1 = years[0]
  const named = [...s.matchAll(new RegExp(`${MONTH}(?: (\\d{1,2})(?!\\d)(?:-(\\d{1,2})(?!\\d))?)?`, 'gi'))]
  if (named.length) {
    const [a, b] = named
    const day = (m: RegExpMatchArray, y: number, d = m[1]) => `${y}-${pad(month(m[0]))}${d ? `-${pad(+d)}` : ''}`
    if (named.some((m) => +(m[1] ?? 1) > 31 || +(m[2] ?? 1) > 31)) return
    const from = day(a, y1)
    if (b) return { from, to: day(b, y2) }
    const end = a[2] ?? (a[1] && s.match(/\d (?:to|through|-) (\d{1,2}),/)?.[1])
    return end ? { from, to: day(a, y2, end) } : { from }
  }
  const part = s.toLowerCase().match(/first|second|third|fourth|q[1-4]|early|mid|late|spring|summer|fall/)?.[0]
  const [m1, m2] = part ? PART[part] : [1, 12]
  return { from: `${y1}-${pad(m1)}`, to: `${y1}-${pad(m2)}` }
}
const first = (s: Span) => startOf(s.from)
const last = (s: Span & { open?: boolean }) => (s.open ? Date.now() + DAY : endOf(s.to ?? s.from))
/** a says the same as b, only less exactly */
export const covers = (a: Span, b: Span) => first(a) <= first(b) && last(a) >= last(b)

// ---------- where each date is said ----------
interface Say {
  /** the source's words, as patterns with {D} for the date; for a span, where it begins */
  from: string[]
  /** where a span ends, when another sentence says so */
  to?: string[]
  /** an end the source gives as a length: so long after the start */
  lasts?: { months?: number; days?: number }
  /** for a posting: the title of a rule change that means it has happened */
  done?: string
  /** gives way to the first dated meeting the source lists */
  meets?: boolean
}
/** item id → step title → the words. A step with no rule here stays as it was read by hand. */
export const RULES: Record<string, Record<string, Say>> = {
  'batch-zero': {
    'Starting cases posted': { from: ['{D} Batch Zero (?:study )?(?:start(?:ing)?|base) cases? (?:are |to be )?posted'] },
    'Last day to shrink or withdraw': { from: ['TSP/DSP Deadline: {D}', '{D} Deadline for TSP/DSP to inform ERCOT'] },
    'PUC asked to move an April 9 deadline': { from: ['{D} Good cause exception: allocation posting'] },
    'PUC rulings on disputed projects': { from: ['{D} Anticipated PUC decisions on contested cases', 'contested cases resolve by {D}'] },
    'Transmission projects due': { from: ['{D} TSP projects due'] },
    'Batch study': { from: ['{D} TSP projects due'], to: ['{D} Batch Zero (?:interconnection )?study (?:report|results) posted'] },
    'Study results': { from: ['{D} Batch Zero (?:interconnection )?study (?:report|results) posted'] },
    'Commit or leave': { from: ['{D} Batch Zero (?:interconnection )?study (?:report|results) posted'], to: ['{D} Large Load commitment deadline'] },
    'Refinement study': { from: ['{D} Large Load commitment deadline'], to: ['{D} Refinement done', 'final transmission plan publishe[sd] {D}'] },
    'Planning group comments': { from: ['{D} RPG comment period and response'], to: ['{D} Transmission projects recommended for approval'] },
    'ERCOT board votes on the plan': { from: ['ERCOT Board action at (?:the )?{D}'] },
  },
  'batch-one': {
    'Rules for Batch 1 posted': { from: ['{D} (?:Batch 1\\+? intake and study|process \\(NPRR, PGRR\\) process integrates)', 'Batch 1\\+? (?:PGRRs?|NPRRs?|revision requests?) (?:will be |to be |are )?(?:posted|filed)(?: in| by| on)? {D}'], done: 'batch (?:1|study)|comprehensive transmission' },
    'Board considers the rules': { from: ['Batch Study revision requests and CTP expected in {D}', 'Board (?:consideration|approval|vote) (?:of|on) (?:the )?Batch 1\\+?[^.]{0,60} (?:in|on|by) {D}'] },
    'Applications open': { from: ['Batch 1,? will be accepted beginning in {D}', 'Batch 1\\+? (?:application|submission|intake) window (?:will )?opens?(?: in| on)? {D}', '{D} Batch 1\\+? (?:application|submission|intake) window opens'] },
  },
  'ercot-sb6': {
    'First curtailment rule posted': { from: ['targeting posting the first revision request in {D}'], done: 'curtail' },
    'New large load definition posted': { from: [], done: 'large (?:electronic )?load.*definition|definition.*large (?:electronic )?load|CLO-001' },
  },
  'pjm-fast': {
    'First window open': { from: ['Decision Point II of Cycle 01 ends\\. This is expected to be {D}', 'Decision Point II of Cycle 01, which PJM anticipates will occur in {D}'], to: ['Soft Close Date in {D}'] },
    'Early engagement': { from: ['Soft Close Date in {D}'], to: ['Application Deadline for the (?:new )?Cycle 02 in {D}'] },
    '12-month study': { from: ['Application Deadline for the (?:new )?Cycle 02 in {D}'], lasts: { months: 12 } },
  },
  'pjm-service': { 'Interim rights begin': { from: ['begin provisioning these rights as proposed in {D}'] } },
  'pjm-backstop': {
    'Opening briefs due': { from: ['submission of initial briefs [\\s\\S]{0,120}? to (?:5 ?p\\.?m\\.? on )?{D}'] },
    'Reply briefs due': { from: ['deadline for reply briefs is extended from [A-Z][a-z]+ \\d+, \\d{4} to (?:5 ?p\\.?m\\.? on )?{D}'] },
    'Offer window': { from: ['(?:commenc(?:e|ing) (?:the RBP )?on|begin(?:ning)? the RBP on) {D}'], lasts: { days: 27 } },
    'Winners committed': { from: ['final commitments awarded in {D}'] },
  },
  'miso-review': { 'First application deadline': { from: ['first application deadline and LLPR cycle targeted for implementation date of {D}', 'first (?:LLPR )?application deadline (?:is|of|will be|on) {D}'] } },
  'miso-pair': { 'First period planned': { from: ['commence the first LARS Study Period (?:in|on) {D}'] } },
  'miso-grits': { 'Earliest start': { from: ['earliest MISO will be able to implement GRITS is {D}'] } },
  'spp-pals': { 'Launch target': { from: ['implementation is targeted for (?:the )?{D}'] } },
  'caiso-load': {
    'Scheduling rules start': { from: ['\\(scheduling coordinator requirements\\) effective {D}'] },
    'Settlement rules start': { from: ['\\(settlements\\) effective {D}'] },
  },
  'caiso-flex': { 'Permanent version: policy work begins': { from: ['begin policy development in {D}', 'explore this framework through a stakeholder process beginning in {D}'] } },
  'nyiso-load': {
    'Transition window': { from: ['application window that commences on {D}'], to: ['application window that commences on [^.]{0,30}? and concludes on {D}'] },
    'New requests accepted': { from: ['begin accepting Large Load Integration Requests on {D}'] },
    'Transition study starts': { from: ['participants in Transition Group B, on {D}'] },
    'First regular cycle': { from: ['commence the first regular Large Load Integration Study Process on {D}'], lasts: { months: 24 } },
  },
  'nyiso-market': {
    'Market rules start': { from: ['{D} for the Large Load market participation'] },
    'Old behind-the-meter program ends': { from: ['{D} for the sunsetting'] },
  },
  bpa: {
    'Next workshop': { from: [], meets: true },
    'Tariff case argued': { from: ['{D}: (?:FRN|Federal Register Notice) and Initial Proposal', 'start of the proceedings to {D}'], to: ['{D}: Hearing Officer.s Recommended'] },
    'Final decision': { from: ['{D}: Final ROD', 'Final ROD: {D}'] },
  },
  'isone-load': { 'Applications start': { from: ['start accepting Large Load Transmission Service Applications on {D}'] } },
  'isone-service': { 'New services start': { from: ['terms and conditions of the OATT starting on {D}'] } },
}
/** ERCOT's planning cycle tells some of the same dates under its own names. */
const SAME: Record<string, [item: string, step: string, end?: 'to']> = {
  'Batch Zero cases posted': ['batch-zero', 'Starting cases posted'], 'Load changes due': ['batch-zero', 'Last day to shrink or withdraw'], 'Request to move the April 9 deadline': ['batch-zero', 'PUC asked to move an April 9 deadline'],
  'Rulings on disputed loads expected': ['batch-zero', 'PUC rulings on disputed projects'], 'Utilities’ projects due': ['batch-zero', 'Transmission projects due'], 'Batch Zero study': ['batch-zero', 'Batch study'], 'Batch Zero results': ['batch-zero', 'Study results'],
  'Loads must commit': ['batch-zero', 'Commit or leave', 'to'], 'Batch Zero transmission plan': ['batch-zero', 'Refinement study', 'to'],
  'Rules for later batches posted': ['batch-one', 'Rules for Batch 1 posted'], 'ERCOT board vote on the lines': ['batch-zero', 'ERCOT board votes on the plan'],
}

// ---------- what the reader publishes ----------
export interface SourceDoc { t: string; u: string; d: string }
/** One date found in one document, with the words around it. */
export interface DateRead extends Span { item: string; step: string; quote: string; doc: SourceDoc }
export interface LoadDates {
  /** when each kind of source last answered in full */
  checked: { ercot?: string; ferc?: string; bpa?: string; spp?: string }
  /** the newest reading of each step, whether or not it changes anything */
  reads: DateRead[]
  /** documents posted since the hand reading, newest first */
  docs: Record<string, SourceDoc[]>
  /** meetings on ERCOT's calendar and Bonneville's page */
  meets: (SourceDoc & { item: string })[]
  /** rule changes ERCOT has posted since the hand reading */
  rules: (SourceDoc & { item: string })[]
  /** requests and finished reports on SPP's study portal */
  spp?: SppStudies
}
export const EMPTY_LOAD_DATES: LoadDates = { checked: {}, reads: [], docs: {}, meets: [], rules: [] }

export const tidy = (s: string) => s
  // a letter's running head lands in the middle of its sentences
  .replace(/(?:The )?Hon(?:orable|\.) Debbie[ -]Anne(?: A\.)? Reese,?(?: Secretary)? [A-Z][a-z]+ \d{1,2}, \d{4}(?: Page \d+)?/g, ' ')
  .replace(/[‐‑‒–—]/g, '-').replace(/\s+/g, ' ')

/** Finds one phrase's date. Two different dates for the same words mean the reader cannot tell. */
function say(texts: string[], patterns: string[]): (Span & { quote: string }) | undefined {
  for (const p of patterns) {
    const found: (Span & { quote: string })[] = []
    for (const text of texts)
      for (const m of text.matchAll(new RegExp(p.replace('{D}', `(?<d>(?<![\\w-])(?:${DATE}))(?!\\d)`), 'gi'))) {
        const d = readDate(m.groups!.d)
        if (d) found.push({ ...d, quote: m[0] })
      }
    if (!found.length) continue
    const best = found.reduce((a, b) => (covers(a, b) ? b : a))
    if (found.every((f) => covers(f, best))) return best
  }
}
const DAY = 864e5
const addTo = (d: LooseDay, by: { months?: number; days?: number }): LooseDay => {
  const [y, m, n = 1] = d.split('-').map(Number)
  if (d.length === 7) return new Date(Date.UTC(y, m - 1 + (by.months ?? 0), 1)).toISOString().slice(0, 7)
  return new Date(Date.UTC(y, m - 1 + (by.months ?? 0), n + (by.days ?? -1))).toISOString().slice(0, 10)
}
const handStep = (item: string, step: string) => LOAD_ITEMS.find((i) => i.id === item)?.steps.find((s) => s.t === step)
/** Everything one document says about one item's dates. */
export function readDoc(item: string, texts: string[], doc: SourceDoc): DateRead[] {
  const clean = texts.map(tidy)
  const out: DateRead[] = []
  for (const [step, r] of Object.entries(RULES[item] ?? {})) {
    const a = say(clean, r.from)
    if (!a) continue
    const b = r.to && say(clean, r.to)
    // half a span is no reading
    if (r.to && !b) continue
    const one = handStep(item, step)
    // where a span starts at an event given as a window, it starts when the window shuts
    const from = b && a.to && a.from.length > 7 ? a.to : a.from
    const to = r.lasts ? addTo(from, r.lasts) : b ? (b.to ?? b.from) : a.to
    const month = one?.to?.length === 7 && r.lasts?.months
    out.push({ item, step, from, to: month && to ? addTo(to.slice(0, 7), { months: 0 }) : to, quote: [...new Set([a.quote, b?.quote])].filter(Boolean).join(' … ').slice(0, 260), doc })
  }
  return out
}

// ---------- deciding whether to believe it ----------
/** "April 2028" from a newer document leaves "April 10, 2028" standing. */
const keep = (now: LooseDay, had: LooseDay) => (now.length < had.length && had.startsWith(now) ? had : now)
/** Turns readings from many documents into one per step. A document whose dates make no sense together is left out whole. */
export function settle(reads: DateRead[]): { reads: DateRead[]; refused: string[] } {
  const now = new Map<string, DateRead>()
  const refused: string[] = []
  const byDoc = new Map<string, DateRead[]>()
  for (const r of reads) byDoc.set(`${r.doc.d} ${r.doc.u} ${r.item}`, [...(byDoc.get(`${r.doc.d} ${r.doc.u} ${r.item}`) ?? []), r])
  for (const [key, list] of [...byDoc].sort(([a], [b]) => a.localeCompare(b))) {
    const item = LOAD_ITEMS.find((i) => i.id === list[0].item)
    if (!item) continue
    const take: DateRead[] = []
    let why = ''
    for (const r of list) {
      const hand = handStep(r.item, r.step)
      if (!hand) continue
      const had: Span = now.get(`${r.item}|${r.step}`) ?? hand
      // a document from before the hand reading can confirm it, not overrule it
      if (r.doc.d <= LOADS_READ && !covers(r, hand)) continue
      const said = startOf(r.doc.d)
      if (last(r) < first(r) || (r.from !== had.from && (first(r) < said - 60 * DAY || first(r) > said + 5 * 366 * DAY || Math.abs(first(r) - first(had)) > 730 * DAY))) why = `${r.step} reads ${r.from}`
      // "early 2027" from a newer document does not undo "March 1, 2027"
      if (RULES[r.item][r.step].to) take.push({ ...r, from: keep(r.from, had.from), to: r.to && had.to ? keep(r.to, had.to) : r.to })
      else take.push(covers(r, had) && r.from.length <= had.from.length ? { ...r, from: had.from, to: had.to } : r)
    }
    // steps keep their order: results before commitments, commitments before the plan
    const at = (s: LoadStep) => take.find((r) => r.step === s.t) ?? now.get(`${item.id}|${s.t}`) ?? s
    const ruled = item.steps.filter((s) => RULES[item.id]?.[s.t])
    ruled.forEach((s, n) => {
      const p = ruled[n - 1]
      if (p && first(at(s)) < first(at(p)) && first(s) >= first(p)) why ||= `${s.t} would come before ${p.t}`
    })
    if (why) refused.push(`${key}: ${why}`)
    else for (const r of take) now.set(`${r.item}|${r.step}`, r)
  }
  return { reads: [...now.values()], refused }
}

// ---------- the timelines as they stand ----------
export type LiveStep = LoadStep & { /** re-read from the source's newest document */ auto?: SourceDoc & { quote: string }; /** the date it replaced */ was?: Span; /** added by the reader, not by hand */ added?: boolean }
export type Ruling = 'accepted' | 'partly' | 'rejected' | 'withdrawn' | 'answered' | 'deficient'
export type LiveItem = Omit<LoadItem, 'steps'> & { steps: LiveStep[]; /** what FERC or the applicant did since the text was written */ news?: { status: Ruling; d: string; u: string }; docs: SourceDoc[] }
const SAID: Partial<Record<LoadStatus, string>> = { accepted: 'FERC accepts it', partly: 'FERC accepts part of it', rejected: 'FERC rejects it', withdrawn: 'The filing is withdrawn', answered: 'FERC’s questions answered', deficient: 'FERC asks for more' }
export const dead = (i: { news?: { status: Ruling } }) => i.news?.status === 'rejected' || i.news?.status === 'withdrawn'

export function liveItems(dates: LoadDates, loads: LoadsData, docUrl: (id: string) => string): LiveItem[] {
  const read = new Map(dates.reads.map((r) => [`${r.item}|${r.step}`, r]))
  return LOAD_ITEMS.map((i) => {
    // the first docket named is the item's own; the rest are neighbors
    const own = loads.dockets.find((x) => x.docket === i.dockets?.[0])
    const news = i.state === 'asked' && own?.by && own.by.d > LOADS_READ && own.status in SAID ? { status: own.status as Ruling, d: own.by.d, u: docUrl(own.by.id) } : undefined
    const gone = dead({ news })
    // a target for posting a rule gives way to the rule
    const posted = (s: LoadStep) => {
      const { done, meets } = RULES[i.id]?.[s.t] ?? {}
      if (meets && dates.meets.some((m) => m.item === i.id)) return true
      return !!done && dates.rules.some((x) => x.item === i.id && new RegExp(done, 'i').test(x.t))
    }
    const steps: LiveStep[] = i.steps.filter((s) => !(s.until && own && own.status !== s.until) && !posted(s)).map((s) => {
      const r = read.get(`${i.id}|${s.t}`)
      const live: LiveStep = !r ? s : { ...s, from: r.from, to: r.to, auto: { ...r.doc, quote: r.quote }, ...((r.from !== s.from || r.to !== s.to) && { was: { from: s.from, to: s.to }, u: r.doc.u, note: undefined }) }
      return gone && last(live) > startOf(news!.d) ? { ...live, soft: true, key: false } : live
    })
    if (news) steps.push({ from: news.d, t: SAID[news.status]!, reg: true, k: news.status === 'answered' ? 'input' : 'decide', u: news.u, added: true })
    for (const m of dates.meets) if (m.item === i.id) steps.push({ from: m.d, t: m.t, k: 'input', u: m.u, key: true, added: true })
    for (const r of dates.rules) if (r.item === i.id) steps.push({ from: r.d, t: r.t, k: 'input', u: r.u, added: true })
    return { ...i, state: news?.status === 'accepted' || news?.status === 'partly' ? 'force' : i.state, news, steps: steps.sort((a, b) => first(a) - first(b)), docs: dates.docs[i.id] ?? [] }
  })
}
/** Where a step stands: the regulator's own step, proposed and waiting, approved, or not filed yet. */
export type Standing = 'reg' | 'asked' | 'force' | 'ahead' | 'done' | 'dead'
export function standing(i: LiveItem, s: LiveStep, now: number): Standing {
  if (s.reg) return 'reg'
  if (last(s) <= now && !s.soft) return 'done'
  if (s.state) return s.state
  if (dead(i)) return 'dead'
  // accepted in part does not say that this date was
  return i.news?.status === 'partly' ? 'asked' : i.state
}
/** ERCOT's planning cycle, with the dates it shares with the large load timelines. */
export function liveCycles(cycles: Cycle[], dates: LoadDates): Cycle[] {
  return cycles.map((c) => (c.region !== 'ERCOT' ? c : {
    ...c,
    steps: c.steps.map((s): Step => {
      const at = SAME[s.t]
      const r = at && dates.reads.find((x) => x.item === at[0] && x.step === at[1])
      const hand = at && handStep(at[0], at[1])
      if (!r || !hand) return s
      const [is, was] = at[2] ? [{ from: r.to!, to: undefined }, { from: hand.to!, to: undefined }] : [r, hand]
      return is.from !== was.from || is.to !== was.to ? { ...s, from: is.from, to: is.to, note: undefined, u: r.doc.u } : s
    }),
  }))
}
/** Everything that has happened since the hand reading, newest first. */
export interface Change { item: string; d: string; t: string; u: string; was?: Span; now?: Span }
export function changes(items: LiveItem[], dates: LoadDates): Change[] {
  const out: Change[] = []
  for (const i of items) {
    // one document that moves several dates is one change, told by the first
    for (const u of new Set(i.steps.filter((s) => s.was).map((s) => s.auto!.u))) {
      const mine = i.steps.filter((s) => s.was && s.auto!.u === u)
      const s = mine.find((x) => x.key) ?? mine[0]
      out.push({ item: i.id, d: s.auto!.d, t: mine.length > 1 ? `${s.t}, and ${mine.length - 1} more` : s.t, u, was: s.was, now: { from: s.from, to: s.to } })
    }
    if (i.news) out.push({ item: i.id, d: i.news.d, t: SAID[i.news.status]!, u: i.news.u })
    for (const r of dates.rules) if (r.item === i.id) out.push({ item: i.id, d: r.d, t: `Rule posted: ${r.t}`, u: r.u })
    for (const d of i.docs.filter((x) => !out.some((c) => c.u === x.u)).slice(0, 2)) out.push({ item: i.id, d: d.d, t: `New document: ${d.t}`, u: d.u })
  }
  return out.sort((a, b) => b.d.localeCompare(a.d))
}
/** How many of an item's coming dates the reader looks after. */
export const watched = (i: LiveItem, now: number) => {
  const ahead = i.steps.filter((s) => last(s) > now && !s.added)
  return { ahead: ahead.length, auto: ahead.filter((s) => RULES[i.id]?.[s.t]).length }
}
