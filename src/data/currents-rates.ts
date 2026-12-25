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
/**
 * accepted: FERC let the return stand. settled: FERC approved a settlement that sets it. offered: a
 * settlement states it and FERC has yet to approve. hearing: FERC has not granted the return and sent it
 * to a hearing, even where the rate is charged meanwhile, subject to refund.
 */
export type RoeState = 'accepted' | 'settled' | 'offered' | 'hearing'
export interface RoeRuling {
  how: RoeState
  base?: string
  total?: string
  /** the sentence it was read from, and the document that sentence is in */
  q: string
  id: string
  d: string
  /** the order that approved the settlement */
  ok?: { id: string; d: string }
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
  /** what has come of the return on equity asked for; missing while FERC has said nothing on it */
  roe?: RoeRuling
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
  pjm?: { title: string; url: string; rows: { owner: string; atrr: number }[] }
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
  if (/formal challenge|complaint/i.test(d)) return 'challenge'
  return /annual (formula )?(transmission )?(rate )?(update|informational)|informational (filing|report|purposes)|true.?up|rate update$|rate update (of|under)/i.test(d) ? 'update' : 'revision'
}

const RTO = new RegExp(RTO_APPLICANT.map(([r]) => r.source).join('|'), 'i')
const tidy = (s: string) =>
  s.replace(/^(the|motion to|revised|supplemental) /i, '').replace(/['’]s$/, '').replace(/,? et al\.?.*$/i, '').replace(/ \((as agent|EPE|PNM)\).*$/i, '').replace(/ d\/b\/a .*$/i, '').replace(/ and \w+ operating companies$/i, '').replace(/^(.{10,}) and \1.*$/, '$1').replace(/,? (Inc|LLC|L\.L\.C|LP|Corp|Co)\.?$/i, '').replace(/,$/, '').trim()
const cased = (s: string) => (/[a-z]/.test(s) || !s.includes(' ') ? s : s.toLowerCase().replace(/(^|[\s(-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase()).replace(/ (Of|And|The) /g, (w) => w.toLowerCase()))

const COMPANY = /Company|Corporation|\bInc\b|LLC|Cooperative|Authority|Association|Utilit|Power|Electric|Energy|Transmission\b|Commission|Agency|District|City|Board|System|Services|Administration|Edison|Trans-|Enterprises|Municipal/
/** Short names an RTO uses for the owner it is filing for. */
const SHORT: [RegExp, string][] = [
  [/^OG&E\b/, 'Oklahoma Gas and Electric'], [/^(LIPA)\b/, 'Long Island Power Authority'], [/CHGE\b/, 'Central Hudson Gas & Electric'], [/^NEET SW\b/, 'NextEra Energy Transmission Southwest'], [/^NYPA\b/, 'New York Power Authority'], [/^Con ?Edison\b/, 'Consolidated Edison'],
  [/^(Western Area Power Administration|WAPA)/, 'Western Area Power Administration'], [/^NY Transco\b/, 'New York Transco'], [/^RG&E\b/, 'Rochester Gas and Electric'], [/^NYSEG\b/, 'New York State Electric & Gas'],
]
/** The utility behind a filing: named in the description, or for a filing an RTO files on its behalf, the company in its title or on the record. */
export function utilityOf(text: string, authors: string[]): string {
  const sub = text.match(/^(.+?),? (?:submits?|tenders|files?)\b/i)?.[1]
  if (sub && !RTO.test(sub) && sub.length < 90 && COMPANY.test(sub)) return cased(tidy(sub))
  const own = authors.find((a) => !RTO.test(a) && !/commission|secretary|office|counsel|\bLLP\b/i.test(a))
  if (sub && RTO.test(sub)) {
    const title = rateTitle(text).title.replace(/^(NYISO|SPP|MISO|PJM) (Compliance|205|Filing): |^Conform .* re: /g, '').replace(/^Conform .* re: /, '')
    const short = SHORT.find(([r]) => r.test(title))?.[1] ?? title.match(/^([A-Z][\w&.’' -]{3,60}?(?:Cooperative|Company|Corporation|Association|Authority|LLC|District))\b/)?.[1]
    return cased(tidy(short ?? own ?? sub))
  }
  // "Request for Approval of … by El Paso Electric Company"
  const by = text.match(/^(?:Request|Application|Petition)\b.{0,140}? by (?:the )?([A-Z][^:;]{3,70}?)(?:,? under (?:ER|EL)\d|$)/)?.[1]
  if (by && !RTO.test(by)) return cased(tidy(by))
  // the last "of" that a company follows: "… Annual Update of Public Service Company of Colorado under ER11-2853"
  const main = text.replace(/,? (?:under|in) (?:ER\d|EL\d|Docket).*$/, '')
  for (const m of [...main.matchAll(/\b(?:of|by|for) (?:the )?(?=([A-Z][^:;]{3,90}))/g)].reverse())
    if (COMPANY.test(m[1]) && !RTO.test(m[1]) && !/^(Transmission|Formula|Annual|Rate|Abandoned|Authorization|Order|Open Access|Period)\b/.test(m[1])) return cased(tidy(m[1].split(/ (?:for|to|of the|regarding|re|submitted|and its|in accordance|pursuant|with|containing) /)[0]))
  return cased(tidy(own ?? (sub && sub.length < 90 ? sub : '')))
}

/** Regions by utility, for the filings whose description does not say: each owner's planning region. */
const HOME: [RegExp, string][] = [
  [/pacific gas|southern california edison|san diego gas|citizens |morongo|ls power grid california|viridon california|gridliance west|desertlink|california grid|viridon path|trans bay|horizon west|valley electric|startrans/i, 'CAISO'],
  [/valley link|appalachian power|nextera energy transmission midatlantic|public service electric|ppl electric|potomac|atlantic city|delmarva|baltimore gas|peco|commonwealth edison|jersey central|firstenergy|american transmission systems|mid-atlantic|virginia electric|dayton|duquesne|duke energy (ohio|kentucky)|grid growth|kammer|old dominion|american municipal power|allegheny|trans-allegheny|ugi|aep (appalachian|ohio|west|kentucky)|monongahela|transource (pennsylvania|maryland|west)|keystone|silver run|rockland|neptune|metropolitan edison|pennsylvania electric/i, 'PJM'],
  [/niagara mohawk|power authority of the state|long island|consolidated edison|orange and rockland|central hudson|new york|ny (transco|empire)|rochester gas|nextera energy transmission new york|ls power grid new york/i, 'NYISO'],
  [/eversource|connecticut light|narragansett|new england power|central maine|versant|vermont|united illuminating|nstar|green mountain/i, 'ISONE'],
  [/ameren|allete|midland cogeneration|wolverine|system energy resources|wisconsin electric|midcontinent grid|wabash|gridliance heartland|heartland|madison gas|wisconsin public|minnesota power|dairyland|missouri river|aep indiana michigan|pioneer|wppi|southern indiana|international transmission|itc midwest|michigan electric|northern states|otter tail|entergy|indianapolis power|duke energy indiana|northern indiana|viridon (midcontinent|wisconsin)|invenergy grid midwest|consumers energy|cleco|midamerican|montana-dakota|great river|american transmission company|big rivers/i, 'MISO'],
  [/empire district|transource oklahoma|western farmers|nextera energy transmission southwest|upper missouri|central power electric|east river|corn belt|kansas|golden spread|west texas|lincoln|omaha|basin electric|oklahoma gas|evergy|itc great plains|sunflower|gridliance high plains|southwestern public service|platte river|colorado springs|prairie wind|public service company of oklahoma|nebraska|northwestern energy public service|western area power|transource missouri/i, 'SPP'],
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
  // an RTO's own tariff filing
  const rto = text.match(/^(.+?),? submits?\b/i)?.[1]
  const at = rto && RTO_APPLICANT.find(([r]) => r.test(rto))
  if (at) return at[1]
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
/** A quote short enough to read, always holding the figure it is there to back up. */
const clip = (s: string, v = '') => {
  if (s.length <= 330) return s
  const at = Math.max(0, s.replace('$ ', '$').indexOf(v))
  const from = at > 260 ? s.indexOf(' ', at - 160) + 1 : 0
  return `${from ? '…' : ''}${s.slice(from, from + 329).replace(/\s+\S*$/, '')}…`
}
const PCT = String.raw`(\d{1,2}(?:\.\d{1,3})?) ?(?:%|percent)`
const money = String.raw`(\$ ?\d+(?:,\d{3})*(?:\.\d+)?(?: (?:million|billion))?)`

const INCENTIVES: [RegExp, string][] = [
  [/\bCWIP\b|construction work in progress/i, 'construction costs in rates (CWIP)'],
  [/abandon(ed|ment)[ -](transmission )?(plant|cost|incentive)|\b(abandoned|cancell?ed)\b.{0,60}(beyond|outside)/i, 'abandoned plant recovery'],
  [/(RTO|ISO|RTO\/ISO)([ -](participation|membership))? (adder|incentive)|adder for (RTO|ISO|participation|its|membership)|basis[- ]points?.{0,60}(adder|incentive)|(adder|incentive).{0,40}basis[- ]point/i, 'ROE adder'],
  [/hypothetical capital structure/i, 'hypothetical capital structure'],
  [/regulatory asset/i, 'regulatory asset'],
]
/** The one sentence that lists the most incentives this applicant asks for. Only what that sentence names counts, so the quote shows all of it. */
function incentivesAsked(ss: string[]): { names: string[]; q: string } | undefined {
  // earlier orders, other utilities' cases, housekeeping on a template and requests made elsewhere are not this filing's ask
  const past = /\bgranted\b|granting (both|LS|the request for)|\bapproving\b|previously|already|¶|placeholder|recent cases|line-item|has authorized|have been|if approved|consistent with the|testimony|intends to|submitted a request|Docket No\. (ER|EL)\d\d-\d|\bOn [A-Z][a-z]+ \d+, 20\d\d|only changes|\bif any further\b|\bnot (request|seek|propos)|\bprior\b.{0,20}order|\bwaiver|\bassign|accounting/i
  const ask = /\b(requests?|seeks?|requesting|seeking|proposes|applies|ask(s|ing))\b/i
  let best: { names: string[]; q: string } | undefined
  ss.forEach((one, i) => {
    let s = one
    // a numbered list is cut at its semicolons: put it back together
    for (let n = i + 1; n < i + 6 && /[;:]( and| or)?$/.test(s) && ss[n] && /^(and )?\(?(\d|[ivx]+)[).]/.test(ss[n]); n++) s += ` ${ss[n]}`
    const at = s.search(ask)
    if (at < 0 || past.test(s)) return
    const names = INCENTIVES.filter(([re]) => re.test(s.slice(at))).map((x) => x[1])
    if (names.length <= (best?.names.length ?? 0)) return
    // open the quote at the applicant's own words, past the statutes it cites
    const lead = s.lastIndexOf(', ', at)
    best = { names, q: s.length > 330 && lead > 60 ? `…${s.slice(lead + 2)}` : s }
  })
  return best
}

/** Pull what the filing asks for out of its cover letter. Only sentences that state the number and say it is this filing's own count. */
export function readAsks(text: string, kind: RateKind): Ask[] {
  const out: Ask[] = []
  const has = (k: AskKind) => out.some((a) => a.k === k)
  const add = (k: AskKind, v: string, q: string) => !has(k) && out.push({ k, v, q: clip(q, v) })
  // the addressee and date atop each page land in the middle of a sentence
  const body = text.replace(/(The Honorable |Hon\. |Ms\. )?[A-Z][\w-]+ [A-Z]\. Reese,?( Secretary)? [A-Z][a-z]+ \d{1,2}, 20\d\d (Page \d+( of \d+)? )?/g, '')
  const ss = sentences(body).map((s) => s.replace(/^.*?\bDear [^:]{3,60}: ?/, '')).filter((s) => s.length < 900)
  const asking = /\b(request|propos|seek|revise|includ|amend|adopt|establish|requested|updat)/i
  // someone else's rate, an old one or a range is not a request
  const WIDER = /benefit|Tranche|\bLRTP\b|\bMVPs?\b|\bITP\b.*(identified|billion)|subregion|expected to receive|award|industry|total assets|without the CWIP|savings|other projects|incurred|written? off|to date|Order No|Commission (found|granted|approved)|¶/i
  const other = /\bpreviously|\bproposed a (base )?ROE|Commission (has )?(approved|accepted|granted|authorized|found|required)|other (transmission|utilit)|compar|median|midpoint|analysis (show|result)|currently (states|in)|vacat|FERC ¶|zone of reasonableness (is|of|ranges)|range of|current(ly)? (base )?ROE|existing ROE|\bv\. FERC/i
  for (const s of ss) {
    if (kind !== 'update' && /ROE|return on (common )?equity/i.test(s) && asking.test(s) && !other.test(s)) {
      const base = s.match(new RegExp(String.raw`base (?:ROE|return on (?:common )?equity)(?: \(“?ROE”?\))?(?: value)?(?: of| to| at| from [\d.]+ ?(?:%|percent) to)? ${PCT}`, 'i')) ?? s.match(new RegExp(String.raw`${PCT} base (?:ROE|return)`, 'i'))
      const all = s.match(new RegExp(String.raw`(?:total|overall|all-in)(?: stated)? (?:ROE|return on (?:common )?equity)(?: value)?(?: of| to| at) ${PCT}`, 'i'))
      const plain = s.match(new RegExp(String.raw`(?:request|propos|seek)\w* .{0,60}?(?<!base )(?:ROE|return on (?:common )?equity)(?: \(“?ROE”?\))?(?: of| to| at) ${PCT}`, 'i'))
      if (base && +base[1] >= 7 && +base[1] <= 14) add('base', `${base[1]}%`, s)
      if (all && +all[1] >= 7 && +all[1] <= 15) add('roe', `${all[1]}%`, s)
      else if (plain && !base && +plain[1] >= 7 && +plain[1] <= 15) add('roe', `${plain[1]}%`, s)
    }
    if (/(revenue requirements?|\b[AB]?TRR[A-Z]*\b)/i.test(s) && !has('revenue') && !/\b(Line|Page) \d+/.test(s)) {
      const name = String.raw`(?:revenue requirements?|\b[AB]?TRR[A-Z]*\b)`
      // "from $21.95 million to $22.22 million": the new figure is the second
      const m = s.match(new RegExp(String.raw`${name}[^$]{0,120}from [^$]{0,40}\$[\d.,]+(?: (?:million|billion))? to [^$]{0,30}${money}`)) ?? s.match(new RegExp(String.raw`${name}(?![^$]*\bfrom\b[^$\d])[^$]{0,170}?(?:\bis|\bof|equals|totals?|be|are|approximately|:)(?: approximately)? ${money}`))
      const value = m ? Number(m[1].replace(/[^\d.]/g, '')) * (/billion/.test(m[1]) ? 1e9 : /million/.test(m[1]) ? 1e6 : 1) : 0
      // what comes before the figure must not turn it into a change, a saving, or an old or shared amount
      const lead = m ? s.slice(0, m.index! + m[0].length) : ''
      if (m && value >= (kind === 'update' ? 5e6 : 1e6) && !/prior year|previous|FERC ¶|savings|refund|\blower|\bless\b|component|Adjustments?”|total zonal|currently.effective|-FC |\bincluded\b|not being revised|^In (19|20)\d\d|slight|\b(increase|decrease|reduction|difference|change) of|impact/i.test(lead) && !/(increase|decrease|reduction|difference|adjustment)[^$]{0,40}$/i.test(m[0].slice(0, m[0].lastIndexOf('$'))) && !/^\W*(compared|lower|higher|more than)/.test(s.slice(lead.length))) add('revenue', m[1].replace('$ ', '$'), s)
    }
    if (kind !== 'update' && !has('capital') && /projects?\b/i.test(s) && !WIDER.test(s)) {
      const amount = String.raw`(?:is |was |of |at |to be |be |to cost |cost )?(?:currently )?(?:estimated )?(?:to be |at |to cost )?(?:approximately |roughly |about |around )?${money}`
      const m =
        s.match(new RegExp(String.raw`\b(?:total|overall|estimated|projected|current)(?: [a-z]+){0,3} (?:costs?|investments?)(?: estimate)? (?:of|for|associated with) (?:the |its |this |these |both )?(?:[A-Z\d][\w&’'-]* ){0,7}(?:Projects?|project|projects|Portfolio)(?: \([^)]*\))? ${amount}`)) ??
        s.match(new RegExp(String.raw`Projects?,? (?:with an? |has an? |have an? |is |are )(?:total |current )*(?:estimated )?(?:project )?(?:costs?|investment)? ?${amount}`)) ??
        s.match(new RegExp(String.raw`estimates? (?:that )?(?:the |its )?(?:[A-Z][\w&’'-]* ){0,6}(?:Projects?|project|it) will (?:cost|require an investment of) (?:approximately |roughly |about )?${money}`))
      if (m && /million|billion/.test(m[1])) add('capital', m[1].replace('$ ', '$'), s)
    }
  }
  if (kind === 'incentive' || kind === 'revision') {
    const best = incentivesAsked(ss)
    if (best) add('incentive', best.names.join(', '), best.q)
  }
  const [t, b] = [out.find((x) => x.k === 'roe'), out.find((x) => x.k === 'base')]
  return t && t.v === b?.v ? out.filter((x) => x !== t) : out
}

/** What an order says it does: "In this order, we accept…" or the letter order's "is accepted for filing". */
export function readRuling(text: string): string | undefined {
  const ss = sentences(text).filter((x) => x.length < 900 && !/\banswers?\b|standard of review|precedent|protest/i.test(x))
  const s =
    ss.find((x) => /^(\d+\.\s*)?(In this order,|As discussed below, we|We (accept|grant|deny|reject|conditionally))/i.test(x) && /accept|grant|den(y|ied)|reject|approv|establish/i.test(x)) ??
    ss.find((x) => /(submittals?|settlement|tariff records?|filing|requests?)\b.{0,160}\b(is|are) (hereby )?(accepted|approved|granted|denied|rejected)/i.test(x))
  if (!s) return
  const own = s.replace(/^\d+\.\s*/, '').replace(/^Pursuant to (the )?authority delegated .*?375\.307,? /, '').replace(/^The Commission orders: /, '')
  return clip(own[0].toUpperCase() + own.slice(1))
}
// ---------- what became of the return asked for ----------
const ROE = String.raw`(?:ROE|(?:rate of )?return on (?:common )?equity)`
/** The return a settlement sets, from a certification, an order or a filing that describes the settlement. */
export function settledRoe(text: string): { base?: string; total?: string; q: string } | undefined {
  for (const s of sentences(text)) {
    if (s.length > 900 || !new RegExp(ROE, 'i').test(s)) continue
    // what was asked for, argued or in force before is not what was agreed
    if (/\b(initial(ly)?|filed|trial staff|requests?|requested|protest|contend|argue|previous|existing|zone of reasonableness)\b/i.test(s) || /proposed base/i.test(s)) continue
    const base = s.match(new RegExp(String.raw`base ${ROE}(?: \(“?ROE”?\))?[^%]{0,220}?${PCT}`, 'i'))
    if (!base || +base[1] < 7 || +base[1] > 14) continue
    const total = s.match(new RegExp(String.raw`${PCT},? (?:inclusive of|including) the`, 'i')) ?? s.match(new RegExp(String.raw`(?:total|overall) ${ROE} of ${PCT}`, 'i'))
    return { base: `${base[1]}%`, total: total && total[1] !== base[1] ? `${total[1]}%` : undefined, q: clip(s, base[1]) }
  }
}
/** What an order does with the return asked for: lets it stand, or sends it to a hearing. */
export function orderedRoe(text: string): { how: 'accepted' | 'hearing'; q: string } | undefined {
  const ss = sentences(text).filter((s) => s.length < 1200)
  const own = ss.filter((s) => /\bwe\b|the Commission orders/i.test(s) && !/\b(argues?|contends?|asserts?|requests?|states?) that|we should/i.test(s))
  const roe = new RegExp(ROE, 'i')
  const q =
    own.find((s) => roe.test(s) && /not (been shown|demonstrated|shown)/i.test(s)) ??
    own.find((s) => roe.test(s) && /suspend/i.test(s)) ??
    own.find((s) => /\bset for (a )?(paper )?hearing/i.test(s) && roe.test(s)) ??
    own.find((s) => /accept/i.test(s) && /suspend/i.test(s) && /hearing/i.test(s))
  if (q) return { how: 'hearing', q: clip(q.replace(/^\d+\.\s*/, '').replace(/^.+(?=In this order, we )/, '')) }
  const ok = own.find((s) => /\bwe (?:\w+ )?accept\b/i.test(s) && new RegExp(String.raw`base ${ROE}`, 'i').test(s) && !/suspend/i.test(s))
  return ok ? { how: 'accepted', q: clip(ok.replace(/^\d+\.\s*/, '')) } : undefined
}

/** An order that does not say in its title which way it went, or that also set the case for hearing: its own words decide. */
export function settledBy(status: RateStatus, ruling?: string): RateStatus {
  if (!ruling || !['ruled', 'accepted'].includes(status)) return status
  if (/hearing (and|or) settlement|establish\w* (a )?(paper )?hearing|settlement judge procedures/i.test(ruling)) return 'hearing'
  if (status === 'accepted') return status
  return /\b(grant|accept|approve)/i.test(ruling) ? 'accepted' : /\b(deny|denied|reject)/i.test(ruling) ? 'denied' : status
}

/** Where a case stands, from its documents in date order. */
export function caseStatus(events: RateEvent[], kind: RateKind): { status: RateStatus; by?: RateEvent } {
  let status = (kind === 'update' ? 'info' : 'pending') as RateStatus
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
    // the judge's own papers show the case is in settlement talks or at hearing; the order that sent it there stays the source
    if (/settlement judge re|settlement conference|chief judge|presiding|prehearing/i.test(t)) {
      if (status !== 'hearing' && status !== 'settled') set('hearing', e)
      continue
    }
    if (/deficien|requesting additional information/i.test(t)) set('deficient', e)
    else if (/approv\w*.{0,220}settlement|accept\w*.{0,160}settlement agreement/i.test(t)) set('settled', e)
    else if (/hearing|settlement judge/i.test(t)) set('hearing', e)
    else if (/reject|deny|denying/i.test(t)) set('denied', e)
    else if (/accept|grant|approv/i.test(t)) {
      // the compliance filing after a settlement does not undo it
      if (status !== 'settled') set('accepted', e)
    }
    else if (/^order\b/i.test(t)) set('ruled', e)
  }
  return { status, by }
}
