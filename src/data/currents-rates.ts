// Transmission formula rates: which utilities have a rate, an annual update, a
// return on equity or an incentive in front of FERC, what they asked for and where
// the case stands. Everything comes from FERC's eLibrary: the filing's own
// description, sentences lifted from the utility's cover letter, and FERC's orders.
// Figures are only taken from a sentence that states them, and that sentence is
// kept beside the figure. scripts/snapshot-currents-rates.ts gathers it.
import { ELIBRARY_SEARCH, librarySearch } from './currents-hot.ts'
import { RTO_APPLICANT } from './currents.ts'

export type RateKind = 'update' | 'roe' | 'incentive' | 'revision' | 'challenge'
export const RATE_KIND: Record<RateKind, string> = { roe: 'Return on equity', incentive: 'Rate incentive', revision: 'New or changed formula', challenge: 'Challenge or complaint', update: 'Annual update' }
export type RateStatus = 'pending' | 'deficient' | 'answered' | 'hearing' | 'ruled' | 'accepted' | 'settled' | 'denied' | 'withdrawn' | 'info'
export const RATE_STATUS: Record<RateStatus, string> = {
  pending: 'Awaiting FERC', deficient: 'FERC asked for more', answered: 'Awaiting FERC, questions answered', hearing: 'Hearing and settlement talks',
  ruled: 'Order issued', accepted: 'Accepted', settled: 'Settlement approved', denied: 'Rejected or denied', withdrawn: 'Withdrawn', info: 'Filed for information',
}
export const openCase = (s: RateStatus) => s === 'pending' || s === 'deficient' || s === 'answered' || s === 'hearing'

export type AskKind = 'roe' | 'base' | 'revenue' | 'capital' | 'incentive'
export const ASK_LABEL: Record<AskKind, string> = { roe: 'Total ROE', base: 'Base ROE', revenue: 'Revenue requirement', capital: 'Project cost', incentive: 'Incentives' }
export interface Ask {
  k: AskKind
  v: string
  /** the sentence it was read from */
  q: string
}
export interface RateEvent {
  d: string
  id: string
  t: string
  k: 'filing' | 'order' | 'protest' | 'comment'
}
export interface RateCase {
  docket: string
  utility: string
  /** planning region id */
  region?: string
  kind: RateKind
  title: string
  filed: string
  /** the date the utility asked the rate to start */
  effective?: string
  /** accession number of the filing */
  id: string
  status: RateStatus
  /** the order or letter the status comes from */
  by?: RateEvent
  asks: Ask[]
  /** what FERC's order says it does, in its own words */
  ruling?: string
  protests: number
  comments: number
  events: RateEvent[]
}
export interface RatesData {
  updatedAt: string
  from: string
  to: string
  cases: RateCase[]
  /** PJM's published yearly transmission revenue requirement for each owner */
  pjm?: { title: string; url: string; rows: { owner: string; atrr: number; rate?: number }[] }
}
export const EMPTY_RATES: RatesData = { updatedAt: '', from: '', to: '', cases: [] }

// ---------- finding the filings ----------
/** The words eLibrary's document descriptions use for transmission formula rates and what goes into them. */
export const RATE_TERMS = ['"formula rate"', '"formula transmission"', '"annual update"', '"annual informational attachment"', '"transmission revenue requirement"', 'ATRR', '"return on equity"', 'ROE', '"abandoned plant"', 'CWIP', '"incentive rate"', '"rate incentives"', '"transmission incentive"', '"projected net revenue requirement"', '"revenue requirement" transmission']
export const RATE_SEARCH = ELIBRARY_SEARCH
export const rateSearch = (term: string, from: string, to: string, page = 1) => ({ ...librarySearch({ from, to, page }), searchText: term, searchDescription: true })

/** Is a FERC filing about a transmission formula rate, and which kind? Null when it is not. */
export function rateKind(docket: string, d: string): RateKind | null {
  if (!/^(ER|EL)\d/.test(docket)) return null
  if (/reactive|market.based rate|\bMBR\b|prepaid pension|penalt|cost of service of|wholesale (power|requirements)|production formula/i.test(d)) return null
  if (/return on equity|\bROE\b/i.test(d)) return 'roe'
  if (/abandon(ed|ment)( plant)?.{0,40}(incentive|recovery)|recovery of abandoned|\bCWIP\b|incentive rate|transmission.{0,40}incentive|request for incentives|rate incentive/i.test(d)) return 'incentive'
  const formula = /formula (transmission )?(rate|service|charge)|transmission formula|transmission revenue requirement|revenue requirements? for (transmission )?service|\b[AB]?TRR\b|informational attachment [oh]\b|annual update.{0,90}(transmission|rate|revenue|OATT)|transmission.{0,60}annual update|projected (net )?revenue requirement/i.test(d)
  if (!formula) return null
  if (/^EL/.test(docket) || /formal challenge|complaint/i.test(d)) return 'challenge'
  return /annual (update|informational)|informational (filing|report)|true.?up/i.test(d) ? 'update' : 'revision'
}

const RTO = new RegExp(RTO_APPLICANT.map(([r]) => r.source).join('|'), 'i')
const tidy = (s: string) =>
  s.replace(/^(the|motion to|revised|supplemental) /i, '').replace(/['’]s$/, '').replace(/,? et al\.?.*$/i, '').replace(/ \((as agent|EPE|PNM)\).*$/i, '').replace(/ d\/b\/a .*$/i, '').replace(/ and \w+ operating companies$/i, '').replace(/,? (Inc|LLC|L\.L\.C|LP|Corp|Co)\.?$/i, '').replace(/,$/, '').trim()
const cased = (s: string) => (/[a-z]/.test(s) ? s : s.toLowerCase().replace(/(^|[\s(-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase()).replace(/ (Of|And|The) /g, (w) => w.toLowerCase()))

/** The utility behind a filing: named in the description, or for a filing an RTO files on its behalf, the other company on the record. */
export function utilityOf(text: string, authors: string[]): string {
  const sub = text.match(/^(.+?),? (?:submits?|tenders|files?)\b/i)?.[1]
  if (sub && !RTO.test(sub) && sub.length < 90) return cased(tidy(sub))
  const of = text.match(/^.{0,160}\bof (?:the )?([A-Z][^:;]{3,90}?)(?:,? under (?:ER|EL)\d|,? et al| in (?:ER|EL)\d|$)/)?.[1]
  const own = authors.find((a) => !RTO.test(a) && !/commission|secretary|office|counsel|\bLLP\b/i.test(a))
  if (of && !RTO.test(of) && !sub) return cased(tidy(of))
  return cased(tidy(own ?? sub ?? of ?? ''))
}

/** Regions by utility, for the filings whose description does not say: each owner's planning region. */
const HOME: [RegExp, string][] = [
  [/pacific gas|southern california edison|san diego gas|citizens |morongo|gridliance west|desertlink|california grid|viridon path|trans bay|horizon west|valley electric|startrans/i, 'CAISO'],
  [/public service electric|ppl electric|potomac|atlantic city|delmarva|baltimore gas|peco|commonwealth edison|jersey central|firstenergy|american transmission systems|mid-atlantic|virginia electric|dayton|duquesne|duke energy (ohio|kentucky)|grid growth|kammer|trans-allegheny|ugi|aep (appalachian|ohio|west|kentucky)|monongahela|transource (pennsylvania|maryland|west)|keystone|silver run|rockland|neptune|metropolitan edison|pennsylvania electric/i, 'PJM'],
  [/niagara mohawk|power authority of the state|long island|consolidated edison|orange and rockland|central hudson|new york|ny (transco|empire)|rochester gas|nextera energy transmission new york|ls power grid new york/i, 'NYISO'],
  [/eversource|connecticut light|narragansett|new england power|central maine|versant|vermont|united illuminating|nstar|green mountain/i, 'ISONE'],
  [/ameren|allete|aep indiana michigan|pioneer|wppi|southern indiana|international transmission|itc midwest|michigan electric|northern states|otter tail|entergy|indianapolis power|duke energy indiana|northern indiana|viridon (midcontinent|wisconsin)|invenergy grid midwest|consumers energy|cleco|midamerican|montana-dakota|great river|american transmission company|big rivers/i, 'MISO'],
  [/empire district|basin electric|oklahoma gas|evergy|itc great plains|sunflower|gridliance high plains|southwestern public service|platte river|colorado springs|prairie wind|public service company of oklahoma|nebraska|northwestern energy public service|western area power|transource missouri|deseret/i, 'SPP'],
  [/tampa electric|florida power|duke energy florida|florida keys/i, 'FRCC'],
  [/idaho power|northwestern corporation|pacificorp|puget|portland general|avista|nevada power|sierra pacific|mountainwest|black hills power/i, 'NorthernGrid'],
  [/public service company of (colorado|new mexico)|el paso electric|arizona public|tucson|tri-state|black hills colorado|cheyenne|sunzia|unisource|uns electric/i, 'WestConnect'],
  [/duke energy (carolinas|progress)|southern compan|louisville gas|kentucky utilities|georgia transmission/i, 'SERTP'],
  [/dominion energy south carolina|south carolina electric/i, 'SCRTP'],
]
export function regionOf(utility: string, text: string): string | undefined {
  // MISO's formula template is Attachment O of its tariff and SPP's rates sit in Attachment H: their members' yearly filings carry those names
  const sheet = text.match(/informational attachment ([oh])\b/i)?.[1]?.toUpperCase()
  if (sheet) return sheet === 'O' ? 'MISO' : 'SPP'
  return HOME.find(([r]) => r.test(utility))?.[1]
}

/** What the filing is about, without the rule numbers and docket numbers around it. */
export function rateTitle(text: string): { title: string; effective?: string } {
  const eff = text.match(/to be effective (\d{1,2})\/(\d{1,2})\/(\d{4})/i)
  // 12/31/9998 is FERC's placeholder for "date to be set"
  const effective = eff && eff[3] !== '9998' ? `${eff[3]}-${eff[1].padStart(2, '0')}-${eff[2].padStart(2, '0')}` : undefined
  const m = text.match(/submits tariff filing per [\d.]+(?:\([^:]*)?: ?(.+)$/i)
  const title = (m ? m[1] : text).replace(/_/g, ' ').replace(/,? to be effective .*$/i, '').replace(/,? under (ER|EL)\d.*$/, '').replace(/^\d{4}-\d{2}-\d{2} (- )?/, '').replace(/\s+/g, ' ').trim()
  return { title: title.length > 170 ? `${title.slice(0, 169).replace(/\s+\S*$/, '')}…` : title, effective }
}

// ---------- reading the letters ----------
export const sentences = (t: string) =>
  t.replace(/\b(Mr|Mrs|Ms|Dr|No|Nos|Inc|Co|Corp|Art|Sec|Att|Ex|vs?|al|seq|U\.S|e\.g|i\.e|Id|St|So|approx)\. /g, '$1.\u00a0').split(/(?<=[a-z0-9)\]%”"’]{2}[.;])\s+(?=[A-Z“"(])/).map((s) => s.replace(/\u00a0/g, ' ').trim())
const clip = (s: string) => (s.length > 330 ? `${s.slice(0, 329).replace(/\s+\S*$/, '')}…` : s)
const PCT = String.raw`(\d{1,2}(?:\.\d{1,3})?) ?(?:%|percent)`
const money = String.raw`(\$ ?\d[\d,]*(?:\.\d+)?(?: (?:million|billion))?)`

/** Pull what the filing asks for out of its cover letter. Only sentences that state the number and say it is this filing's own count. */
export function readAsks(text: string, kind: RateKind): Ask[] {
  const out: Ask[] = []
  const has = (k: AskKind) => out.some((a) => a.k === k)
  const add = (k: AskKind, v: string, q: string) => !has(k) && out.push({ k, v, q: clip(q) })
  const ss = sentences(text).filter((s) => s.length < 900)
  const asking = /\b(request|propos|seek|revise|includ|amend|adopt|establish|requested|updat)/i
  // someone else's rate, an old one or a range is not a request
  const other = /\bpreviously|currently (states|in)|vacat|FERC ¶|zone of reasonableness (is|of|ranges)|range of|current(ly)? (base )?ROE|existing ROE|\bv\. FERC/i
  for (const s of ss) {
    if (/ROE|return on (common )?equity/i.test(s) && asking.test(s) && !other.test(s)) {
      const base = s.match(new RegExp(String.raw`base (?:ROE|return on (?:common )?equity)(?: \(“?ROE”?\))?(?: value)?(?: of| to| at| from [\d.]+ ?(?:%|percent) to)? ${PCT}`, 'i')) ?? s.match(new RegExp(String.raw`${PCT} base (?:ROE|return)`, 'i'))
      const all = s.match(new RegExp(String.raw`(?:total|overall|all-in)(?: stated)? (?:ROE|return on (?:common )?equity)(?: value)?(?: of| to| at) ${PCT}`, 'i'))
      const plain = s.match(new RegExp(String.raw`(?:request|propos|seek)\w* .{0,60}?(?<!base )(?:ROE|return on (?:common )?equity)(?: \(“?ROE”?\))?(?: of| to| at) ${PCT}`, 'i'))
      if (base && +base[1] >= 7 && +base[1] <= 14) add('base', `${base[1]}%`, s)
      if (all && +all[1] >= 7 && +all[1] <= 15) add('roe', `${all[1]}%`, s)
      else if (plain && !base && +plain[1] >= 7 && +plain[1] <= 15) add('roe', `${plain[1]}%`, s)
    }
    if (/(revenue requirements?|\b[AB]?TRR[A-Z]*\b)/i.test(s) && !/prior year|previous(ly)?|FERC ¶/i.test(s) && !has('revenue')) {
      const m = s.match(new RegExp(String.raw`(?:revenue requirements?|\b[AB]?TRR[A-Z]*\b)[^$]{0,170}?(?:\bis|\bof|equals|totals?|be|are|approximately|:)(?: approximately)? ${money}`))
      if (m && (/million|billion/.test(m[1]) || Number(m[1].replace(/[$,\s]/g, '')) >= 1e5) && !/(increase|decrease|reduction|difference|adjustment)[^$]{0,40}$/i.test(m[0].slice(0, m[0].lastIndexOf('$')))) add('revenue', m[1].replace('$ ', '$'), s)
    }
    if (kind !== 'update' && !has('capital') && !/benefit|portfolio (comprises|totals)|\bITP Assessment\b.*(identified|billion)|subregion|expected to receive|award|industry|total assets|without the CWIP/i.test(s)) {
      const m =
        s.match(new RegExp(String.raw`\b(?:total |estimated |overall |current )*(?:project )?costs?\b[^$]{0,110}?(?:is|of|to be|be|cost|at|was)(?: estimated (?:to be|at))?(?: approximately| roughly| about)? ${money}`, 'i')) ??
        s.match(new RegExp(String.raw`\b(?:estimates?d? (?:that it will |to )cost|is estimated to cost|investment of)(?: approximately| roughly| about)? ${money}`, 'i'))
      if (m && /million|billion/.test(m[1]) && /project|facilit|line|investment|transmission/i.test(s)) add('capital', m[1].replace('$ ', '$'), s)
    }
  }
  const want = ss.filter((s) => /\b(request|seek|propos|appl)/i.test(s) && !/\bnot (request|seek|propos)/i.test(s))
  const inc: string[] = []
  let q = ''
  for (const [re, label] of [
    [/\bCWIP\b|construction work in progress/i, 'construction costs in rates (CWIP)'],
    [/abandon(ed|ment)[ -](plant|cost|incentive)/i, 'abandoned plant recovery'],
    [/(RTO|ISO)([ -](participation|membership))? (adder|incentive)|adder for (RTO|ISO|participation)|basis[- ]point.{0,40}(adder|incentive)/i, 'ROE adder'],
    [/hypothetical capital structure/i, 'hypothetical capital structure'],
    [/regulatory asset/i, 'regulatory asset'],
  ] as [RegExp, string][]) {
    const s = want.find((x) => re.test(x) && /incentive|adder|recover|authoriz|approv/i.test(x))
    if (s) {
      inc.push(label)
      q ||= s
    }
  }
  if ((kind === 'incentive' || kind === 'revision') && inc.length) add('incentive', inc.join(', '), q)
  return out
}

/** What an order says it does: "In this order, we accept…" or the letter order's "is accepted for filing". */
export function readRuling(text: string): string | undefined {
  const ss = sentences(text)
  const s = ss.find((x) => /^(\d+\.\s*)?(In this order,|As discussed below, we|We (accept|grant|deny|reject|conditionally))/i.test(x) && /accept|grant|den(y|ied)|reject|approv|establish/i.test(x)) ?? ss.find((x) => /\b(is|are) (hereby )?(accepted|approved|granted|denied|rejected)|accept(ed)? for filing/i.test(x) && x.length < 700)
  return s ? clip(s.replace(/^\d+\.\s*/, '')) : undefined
}

/** Where a case stands, from its documents in date order. */
export function caseStatus(events: RateEvent[], kind: RateKind): { status: RateStatus; by?: RateEvent } {
  let status: RateStatus = kind === 'update' ? 'info' : 'pending'
  let by: RateEvent | undefined
  const set = (s: RateStatus, e: RateEvent) => {
    status = s
    by = e
  }
  for (const e of [...events].sort((a, b) => a.d.localeCompare(b.d) || a.id.localeCompare(b.id))) {
    const t = e.t
    if (e.k === 'filing') {
      if (/withdraw(al|ing|s)?\b/i.test(t.slice(0, 120)) && !/intervention|protest|comments/i.test(t)) set('withdrawn', e)
      else if (status === 'deficient' && !/extension|intervene/i.test(t)) set('answered', e)
      continue
    }
    if (e.k !== 'order' || /^(combined |errata |supplemental )?notice|rehearing|errata|delegat|tolling/i.test(t)) continue
    if (/deficien|requesting additional information/i.test(t)) set('deficient', e)
    else if (/approv\w*.{0,220}settlement|accept\w*.{0,160}settlement agreement/i.test(t)) set('settled', e)
    else if (/hearing|settlement judge/i.test(t)) set('hearing', e)
    else if (/reject|deny|denying/i.test(t)) set('denied', e)
    else if (/accept|grant|approv/i.test(t)) set('accepted', e)
    else if (/^order\b/i.test(t)) set('ruled', e)
  }
  return { status, by }
}
