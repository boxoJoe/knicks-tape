// The Register's intelligence layer: Congress votes and hearings, presidential
// documents, election calendars, prediction markets, conflict coverage,
// earthquakes, severe weather, disasters and travel advisories.
//
// Pure parsing (no DOM), so the same code runs in the browser, the iOS app and
// Node (scripts/snapshot-register.ts). The scheduled GitHub build fetches all
// of it every 5 minutes into register.json; sources that let any web page
// read them (USGS, NWS, Federal Register, Polymarket) are also refreshed
// straight from the device while the app is open.
import { decode, type Fetcher } from './adapters.ts'
import type { Story } from './types'

export interface Vote {
  id: string
  chamber: 'House' | 'Senate'
  num: number
  date: string // ISO
  question: string
  title: string
  bill?: string
  result: string
  yea: number
  nay: number
  present?: number
  nv?: number
  parties?: { party: string; yea: number; nay: number }[]
  url: string
}
export interface Bill {
  id: string
  number: string // "H.R. 1234"
  title: string
  latest: string
  date: string
  url: string
  api?: string // api.congress.gov address of the bill, for the detail calls
  updated?: string // Congress.gov's own "last changed" stamp
  detail?: BillDetail
}
/** What the unfolded bill shows: who is behind it, what it does, where it stands. */
export interface BillDetail {
  sponsor?: string // "Rep. Smith, Jason [R-MO-8]"
  cosponsors?: number
  cosponsorNames?: string[] // the first few
  parties?: string // "12 R, 3 D" among cosponsors listed
  introduced?: string // YYYY-MM-DD
  area?: string // policy area
  committees?: string[]
  summary?: string // Congressional Research Service summary, plain text
  summaryAs?: string // "Introduced in House", "Passed Senate"...
  steps?: { date: string; text: string }[] // newest first
  cbo?: { title: string; url: string }
  law?: string // "Public Law 119-12"
}
/** How far a bill has travelled, read from its latest action. */
export const BILL_STAGES = ['Introduced', 'Out of committee', 'Passed one chamber', 'Passed both', 'To the President', 'Law'] as const
export function billStage(latest: string): number {
  const t = latest.toLowerCase()
  if (/became public law|signed by (the )?president|became private law/.test(t)) return 5
  if (/presented to (the )?president|vetoed|pocket veto/.test(t)) return 4
  if (/cleared for (the )?white house|conference report agreed to in (the )?(house|senate).*(house|senate)|resolving differences|agreed to (the )?(house|senate) amendment|concurred in the (house|senate) amendment|passed (the )?(house|senate) (without amendment|with an amendment).*(message|received)/.test(t)) return 3
  if (/passed (the )?(house|senate)|passed\/agreed to in (the )?(house|senate)|on passage passed|agreed to in (the )?(house|senate)|suspend the rules and (pass|agree)[^.]*agreed to|motion to reconsider laid on the table|received in the (house|senate)|message on (house|senate) action|held at the desk|resolution agreed to|submitted in the senate, considered, and agreed to/.test(t)) return 2
  if (/reported|ordered to be reported|placed on (the )?[a-z ]*calendar|discharged|mark-?up|rule h\.? ?res|considered (under|as)|motion to proceed|cloture/.test(t)) return 1
  return 0
}
/** "H.R. 1234", "H R 1234" and "HR1234" all become "HR1234". */
export const billKey = (n: string) => n.toUpperCase().replace(/[^A-Z0-9]/g, '')
/** A bill's popular name ("Laken Riley Act"), when its title starts with one. */
export const billName = (title: string) => title.match(/^((?:[A-Z][\w’'.&-]*|of|and|the|for|to|in) ?){2,9}Act\b/)?.[0]?.trim() ?? null
export interface Hearing {
  id: string
  chamber: 'House' | 'Senate' | 'Joint'
  committee: string
  title: string
  date: string // ISO, or '' when unknown
  room?: string
  url?: string
  witnesses?: string[]
  docs?: { label: string; url: string }[]
}
export interface Doc {
  id: string
  kind: string // "Executive Order", "Proclamation", "Memorandum", "Rule", "Proposed Rule", "Public Law", "Hearing transcript"
  title: string
  date: string
  url: string
  agency?: string
  abstract?: string
  number?: string
}
export interface Quake {
  id: string
  mag: number
  place: string
  time: string
  lat: number
  lon: number
  url: string
  tsunami?: boolean
  alert?: string
}
export interface WxAlert {
  id: string
  event: string
  area: string
  severity: string
  headline: string
  onset: string
  ends: string
  url: string
}
export interface Disaster {
  id: string
  title: string
  kind: string
  level: 'Green' | 'Orange' | 'Red'
  country: string
  date: string
  url: string
  lat?: number
  lon?: number
}
export interface Advisory {
  country: string // as the State Department writes it
  map?: string // name on the world map
  level: 1 | 2 | 3 | 4
  date: string
  url: string
}
export interface Market {
  id: string
  title: string
  url: string
  volume24h: number
  ends?: string
  outcomes: { label: string; p: number; change?: number }[]
  tags: string[]
}
export interface Election {
  date: string // YYYY-MM-DD, or YYYY-MM when the day isn't set
  text: string
  country?: string
  us?: boolean // United States calendar (federal, state and primary dates)
}
/** A market or economic reading for the economy strip. */
export interface Quote {
  id: string
  label: string
  value: number
  unit?: '%' | '$' | ''
  change?: number // against the previous close or reading
  pct?: number
  asOf: string
  spark?: number[]
  group: 'markets' | 'rates' | 'commodities' | 'economy'
}
export interface EconEvent {
  date: string // ISO
  label: string
}
export interface LedgerItem {
  date: string // YYYY-MM-DD
  category: string
  topic?: string
  text: string
}
export interface RegisterData {
  updatedAt: string
  votes: Vote[]
  floor: { chamber: string; text: string; date: string; url: string }[]
  bills: Bill[]
  hearings: Hearing[]
  docs: Doc[]
  laws: Doc[]
  transcripts: Doc[]
  quakes: Quake[]
  alerts: WxAlert[]
  disasters: Disaster[]
  advisories: Advisory[]
  markets: Market[]
  elections: Election[]
  ledger: LedgerItem[]
  /** Share of The Register's own stories on each conflict, 7 days in 6-hour steps. */
  pulse: Record<string, number[]>
  pulseFrom?: string // when the first step of the lines starts
  quotes?: Quote[]
  econCalendar?: EconEvent[]
  report?: string[]
}
export const EMPTY_REGISTER: RegisterData = { updatedAt: '', votes: [], floor: [], bills: [], hearings: [], docs: [], laws: [], transcripts: [], quakes: [], alerts: [], disasters: [], advisories: [], markets: [], elections: [], ledger: [], pulse: {} }

// ---------- tiny XML helpers ----------
const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'))
  return m ? decode(m[1]).replace(/<[^>]+>/g, '').trim() : ''
}
const tags = (xml: string, name: string) => xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>[\\s\\S]*?</${name}>`, 'gi')) ?? []
const num = (s: string) => Number(s.replace(/[^\d.-]/g, '')) || 0
const iso = (s: string) => {
  const d = new Date(s)
  return isNaN(d.getTime()) ? '' : d.toISOString()
}

// ---------- Conflicts and regions ----------
export interface Conflict {
  id: string
  name: string
  short: string
  re: RegExp
  gdelt: string // GDELT query
  countries: string[] // names on the world map
  links: { label: string; url: string }[]
}
export const CONFLICTS: Conflict[] = [
  { id: 'ukraine', name: 'Russia–Ukraine war', short: 'Ukraine', re: /ukrain|kyiv|zelensk|donbas|donetsk|kharkiv|zaporizh|kursk|crimea|russian (forces|troops|strike|drone|missile)/i, gdelt: '(ukraine OR kyiv OR zelensky)', countries: ['Ukraine', 'Russia'], links: [{ label: 'ISW daily assessment', url: 'https://understandingwar.org/research/russia-ukraine/' }, { label: 'Kyiv Independent', url: 'https://kyivindependent.com' }] },
  { id: 'mideast', name: 'Israel, Gaza and Lebanon', short: 'Gaza', re: /gaza|hamas|israel|idf\b|west bank|hezbollah|lebanon|netanyahu|rafah|hostage/i, gdelt: '(gaza OR hamas OR hezbollah OR "west bank")', countries: ['Israel', 'Palestine', 'Lebanon'], links: [{ label: 'Times of Israel', url: 'https://www.timesofisrael.com' }, { label: 'UN OCHA: occupied Palestinian territory', url: 'https://www.ochaopt.org' }] },
  { id: 'iran', name: 'Iran and the Gulf', short: 'Iran', re: /\biran|tehran|houthi|yemen|red sea|strait of hormuz|irgc|khamenei/i, gdelt: '(iran OR tehran OR houthi)', countries: ['Iran', 'Yemen'], links: [{ label: 'ISW Iran update', url: 'https://understandingwar.org/research/middle-east/' }] },
  { id: 'sudan', name: 'Sudan civil war', short: 'Sudan', re: /sudan|darfur|khartoum|rapid support forces|\brsf\b|el.fasher/i, gdelt: '(sudan OR darfur OR khartoum)', countries: ['Sudan', 'S. Sudan'], links: [{ label: 'UN News: Africa', url: 'https://news.un.org/en/news/region/africa' }] },
  { id: 'congo', name: 'Eastern Congo', short: 'DR Congo', re: /\bcongo|\bdrc\b|goma|\bm23\b|kinshasa|rwanda/i, gdelt: '(congo OR goma OR M23)', countries: ['Dem. Rep. Congo', 'Rwanda'], links: [{ label: 'UN News: Africa', url: 'https://news.un.org/en/news/region/africa' }] },
  { id: 'taiwan', name: 'China, Taiwan and the South China Sea', short: 'Taiwan', re: /taiwan|taipei|south china sea|pla\b|people's liberation army|beijing.*(military|drills)|philippine.*(coast guard|vessel)/i, gdelt: '(taiwan OR "south china sea")', countries: ['Taiwan', 'China', 'Philippines'], links: [{ label: 'CSIS AMTI', url: 'https://amti.csis.org' }] },
  { id: 'americas', name: 'Venezuela and the Caribbean', short: 'Venezuela', re: /venezuela|maduro|caracas|caribbean (strike|boat|military)|cartel|haiti|port-au-prince/i, gdelt: '(venezuela OR maduro OR haiti)', countries: ['Venezuela', 'Haiti', 'Colombia'], links: [{ label: 'Americas Quarterly', url: 'https://americasquarterly.org' }] },
  { id: 'sahel', name: 'Sahel and West Africa', short: 'Sahel', re: /sahel|\bmali\b|burkina|niger\b|jihadist|wagner|africa corps|boko haram|nigeria/i, gdelt: '(sahel OR mali OR "burkina faso" OR niger)', countries: ['Mali', 'Burkina Faso', 'Niger', 'Nigeria'], links: [{ label: 'Crisis Group: Africa', url: 'https://www.crisisgroup.org/africa' }] },
]

export const REGIONS: { id: string; label: string; re: RegExp }[] = [
  { id: 'europe', label: 'Europe', re: /ukrain|russia|kremlin|putin|kyiv|moscow|europe|\beu\b|brussels|britain|\buk\b|london|starmer|france|paris|macron|germany|berlin|italy|spain|poland|hungary|nato|greece|sweden|finland|norway|denmark|greenland|netherlands|belgium|ireland|scotland|romania|serbia|balkan|baltic|belarus|moldova|tbilisi/i },
  { id: 'mideast', label: 'Middle East', re: /israel|gaza|west bank|palestin|iran|tehran|iraq|syria|lebanon|hezbollah|yemen|houthi|saudi|qatar|\buae\b|emirates|egypt|amman|t[uü]rkiye|erdogan|ankara|istanbul|netanyahu|hamas|kurd|\boman\b|kuwait|bahrain/i },
  { id: 'asia', label: 'Asia-Pacific', re: /china|beijing|xi jinping|taiwan|japan|tokyo|korea|pyongyang|seoul|india\b|new delhi|\bmodi\b|pakistan|afghan|taliban|bangladesh|myanmar|thailand|philippines|vietnam|indonesia|malaysia|australia|new zealand|south china sea|hong kong|cambodia|nepal|sri lanka/i },
  { id: 'africa', label: 'Africa', re: /africa|sudan|congo|ethiopia|somalia|nigeria|sahel|\bmali\b|\bniger\b|burkina|kenya|south africa|libya|tunisia|algeria|morocco|ghana|senegal|uganda|rwanda|tanzania|mozambique|zimbabwe|cameroon|eritrea/i },
  { id: 'americas', label: 'Americas', re: /mexico\b|mexican|canada|venezuela|colombia|brazil|argentina|\bcuba|haiti|panama|chile|peru|ecuador|bolivia|guatemala|honduras|el salvador|nicaragua|caribbean|latin america|ottawa|carney/i },
]

/** Words that point at a country on the world map. Key = map name. */
export const COUNTRY_WORDS: Record<string, RegExp> = {
  Ukraine: /ukrain|kyiv|zelensk|kharkiv|odesa|donetsk/i,
  Russia: /russia|kremlin|putin|moscow/i,
  Israel: /israel|netanyahu|jerusalem|tel aviv|\bidf\b/i,
  Palestine: /gaza|west bank|palestin|hamas/i,
  Lebanon: /lebanon|hezbollah|beirut/i,
  Syria: /syria|damascus/i,
  Iran: /\biran|tehran|khamenei/i,
  Iraq: /\biraq|baghdad/i,
  Yemen: /yemen|houthi/i,
  'Saudi Arabia': /saudi|riyadh/i,
  Egypt: /egypt|cairo/i,
  Turkey: /t[uü]rkiye|erdogan|ankara|istanbul|turkish/i,
  China: /china|chinese|beijing|xi jinping/i,
  Taiwan: /taiwan|taipei/i,
  Japan: /japan|tokyo/i,
  'South Korea': /south korea|seoul/i,
  'North Korea': /north korea|pyongyang|kim jong/i,
  India: /\bindia\b|\bmodi\b|new delhi/i,
  Pakistan: /pakistan|islamabad/i,
  Afghanistan: /afghan|taliban|kabul/i,
  Myanmar: /myanmar|burma/i,
  Philippines: /philippine|manila/i,
  Indonesia: /indonesia|jakarta/i,
  Australia: /australia|canberra|albanese/i,
  'United Kingdom': /britain|british|\buk\b|london|starmer/i,
  France: /france|french|paris|macron/i,
  Germany: /germany|german|berlin|merz/i,
  Italy: /\bital(y|ian)|meloni|rome\b/i,
  Spain: /\bspain|spanish|madrid/i,
  Poland: /poland|polish|warsaw/i,
  Hungary: /hungary|orb[aá]n/i,
  Greenland: /greenland/i,
  Denmark: /denmark|danish|copenhagen/i,
  Sudan: /\bsudan|darfur|khartoum/i,
  'Dem. Rep. Congo': /\bcongo|goma|kinshasa/i,
  Ethiopia: /ethiopia|addis/i,
  Somalia: /somalia|mogadishu|al-shabaab/i,
  Nigeria: /nigeria|abuja|lagos/i,
  Mali: /\bmali\b|bamako/i,
  Libya: /libya|tripoli/i,
  'South Africa': /south africa|pretoria|johannesburg|ramaphosa/i,
  Kenya: /kenya|nairobi/i,
  Mexico: /mexico\b|mexican/i,
  Canada: /canada|canadian|ottawa|carney/i,
  Venezuela: /venezuela|maduro|caracas/i,
  Colombia: /colombia|bogot/i,
  Brazil: /brazil|lula|bras[ií]lia/i,
  Argentina: /argentin|milei|buenos aires/i,
  Cuba: /\bcuba|havana/i,
  Haiti: /haiti/i,
  Panama: /panama/i,
}

// State Department spellings -> world map names
const MAP_ALIAS: Record<string, string> = {
  'Burma (Myanmar)': 'Myanmar', Burma: 'Myanmar', 'Democratic Republic of the Congo': 'Dem. Rep. Congo', 'Republic of the Congo': 'Congo', "Cote d'Ivoire": "Côte d'Ivoire", "Côte d’Ivoire": "Côte d'Ivoire",
  'Central African Republic': 'Central African Rep.', 'South Sudan': 'S. Sudan', 'Bosnia and Herzegovina': 'Bosnia and Herz.', 'Dominican Republic': 'Dominican Rep.', 'Equatorial Guinea': 'Eq. Guinea',
  'North Macedonia': 'Macedonia', 'Czech Republic': 'Czechia', 'The Bahamas': 'Bahamas', 'The Gambia': 'Gambia', 'Gambia, The': 'Gambia', 'Bahamas, The': 'Bahamas', 'Eswatini': 'eSwatini',
  'North Korea (Democratic People\'s Republic of Korea)': 'North Korea', 'Korea, North': 'North Korea', 'South Korea (Republic of Korea)': 'South Korea', 'Korea, South': 'South Korea',
  'Israel, the West Bank and Gaza': 'Israel', 'Mainland China, Hong Kong & Macau': 'China', 'China': 'China', 'Timor-Leste': 'Timor-Leste', 'Solomon Islands': 'Solomon Is.', 'Western Sahara': 'W. Sahara',
  'Russian Federation': 'Russia', 'Türkiye': 'Turkey', 'Turkey (Türkiye)': 'Turkey', 'United Kingdom': 'United Kingdom', 'Laos': 'Laos', 'Brunei': 'Brunei',
}
export const mapName = (country: string) => MAP_ALIAS[country] ?? MAP_ALIAS[country.replace(/\s*\(.*\)$/, '')] ?? country.replace(/\s*\(.*\)$/, '')

// ---------- Congress: roll-call votes ----------
/** Congress number and session for a calendar year (sessions start Jan 3). */
export const congressFor = (year: number) => ({ congress: Math.floor((year - 1789) / 2) + 1, session: year % 2 === 1 ? 1 : 2 })

/** One House roll call (clerk.house.gov/evs/YYYY/rollNNN.xml). */
export function parseHouseRoll(xml: string, year: number): Vote | null {
  if (!/<rollcall-vote/i.test(xml)) return null
  const n = num(tag(xml, 'rollcall-num'))
  const date = tag(xml, 'action-date') // "18-Dec-2026"
  const time = xml.match(/<action-time[^>]*time-etz="([^"]+)"/i)?.[1] ?? '12:00'
  const d = new Date(`${date} ${time} GMT-0500`)
  const totals = tags(xml, 'totals-by-vote')[0] ?? ''
  const parties = tags(xml, 'totals-by-party').map((p) => ({ party: tag(p, 'party'), yea: num(tag(p, 'yea-total')), nay: num(tag(p, 'nay-total')) })).filter((p) => p.party)
  const bill = tag(xml, 'legis-num')
  return {
    id: `h-${year}-${n}`,
    chamber: 'House',
    num: n,
    date: isNaN(d.getTime()) ? new Date(`${year}-01-01`).toISOString() : d.toISOString(),
    question: tag(xml, 'vote-question'),
    title: tag(xml, 'vote-desc') || bill,
    bill: bill && bill !== '0' ? bill.replace(/^H R /, 'H.R. ').replace(/^H RES /, 'H.Res. ').replace(/^S /, 'S. ') : undefined,
    result: tag(xml, 'vote-result'),
    yea: num(tag(totals, 'yea-total')),
    nay: num(tag(totals, 'nay-total')),
    present: num(tag(totals, 'present-total')),
    nv: num(tag(totals, 'not-voting-total')),
    parties,
    url: `https://clerk.house.gov/Votes/${year}${n}`,
  }
}

/** The Senate's vote list for one session (senate.gov vote_menu_CCC_S.xml). */
export function parseSenateVotes(xml: string, congress: number, session: number, year: number): Vote[] {
  return tags(xml, 'vote').map((v) => {
    const n = num(tag(v, 'vote_number'))
    const d = new Date(`${tag(v, 'vote_date')}-${year} 12:00 GMT-0500`)
    const pad = String(n).padStart(5, '0')
    return {
      id: `s-${congress}-${session}-${n}`,
      chamber: 'Senate' as const,
      num: n,
      date: isNaN(d.getTime()) ? '' : d.toISOString(),
      question: tag(v, 'question'),
      title: tag(v, 'title'),
      bill: tag(v, 'issue') || undefined,
      result: tag(v, 'result'),
      yea: num(tag(v, 'yeas')),
      nay: num(tag(v, 'nays')),
      url: `https://www.senate.gov/legislative/LIS/roll_call_votes/vote${congress}${session}/vote_${congress}_${session}_${pad}.htm`,
    }
  })
}

// ---------- Congress: bills (api.congress.gov) and hearings ----------
const BILL_PATH: Record<string, string> = { HR: 'house-bill', S: 'senate-bill', HRES: 'house-resolution', SRES: 'senate-resolution', HJRES: 'house-joint-resolution', SJRES: 'senate-joint-resolution', HCONRES: 'house-concurrent-resolution', SCONRES: 'senate-concurrent-resolution' }
const BILL_LABEL: Record<string, string> = { HR: 'H.R.', S: 'S.', HRES: 'H.Res.', SRES: 'S.Res.', HJRES: 'H.J.Res.', SJRES: 'S.J.Res.', HCONRES: 'H.Con.Res.', SCONRES: 'S.Con.Res.' }
const ordinalSuffix = (n: number) => (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
export function parseCongressBills(raw: string): Bill[] {
  const { bills = [] } = JSON.parse(raw) as { bills?: { congress: number; number: string; type: string; title: string; latestAction?: { actionDate: string; text: string }; updateDate: string }[] }
  return bills.map((b) => ({
    id: `${b.congress}-${b.type}-${b.number}`,
    number: `${BILL_LABEL[b.type] ?? b.type} ${b.number}`,
    title: b.title,
    latest: b.latestAction?.text ?? '',
    date: iso(b.latestAction?.actionDate ? `${b.latestAction.actionDate}T12:00:00-05:00` : b.updateDate),
    url: `https://www.congress.gov/bill/${b.congress}${ordinalSuffix(b.congress)}-congress/${BILL_PATH[b.type] ?? 'house-bill'}/${b.number}`,
    api: `https://api.congress.gov/v3/bill/${b.congress}/${b.type.toLowerCase()}/${b.number}`,
    updated: b.updateDate,
  }))
}

const plain = (html: string) => html.replace(/<\/(p|li|div|h\d)>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;|&rsquo;/g, "'").replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim()
const clip = (t: string, n: number) => {
  if (t.length <= n) return t
  const cut = t.slice(0, n)
  const stop = cut.lastIndexOf('. ')
  return stop > n * 0.5 ? cut.slice(0, stop + 1) : cut.replace(/\s+\S*$/, '') + '…'
}
/** One bill's detail from api.congress.gov: the bill itself, then (when read) its summaries, actions and cosponsors. */
export function parseBillDetail(billRaw: string, summariesRaw = '', actionsRaw = '', cosponsorsRaw = '', committeesRaw = ''): BillDetail {
  const safe = <T,>(raw: string): T | Record<string, never> => {
    try {
      return raw ? (JSON.parse(raw) as T) : {}
    } catch {
      return {}
    }
  }
  const { bill: b } = safe<{ bill?: { introducedDate?: string; policyArea?: { name?: string }; sponsors?: { fullName?: string }[]; cosponsors?: { count?: number }; laws?: { type?: string; number?: string }[]; cboCostEstimates?: { title?: string; url?: string }[] } }>(billRaw) as { bill?: { introducedDate?: string; policyArea?: { name?: string }; sponsors?: { fullName?: string }[]; cosponsors?: { count?: number }; laws?: { type?: string; number?: string }[]; cboCostEstimates?: { title?: string; url?: string }[] } }
  const { summaries = [] } = safe<{ summaries?: { text?: string; actionDesc?: string; actionDate?: string; updateDate?: string }[] }>(summariesRaw) as { summaries?: { text?: string; actionDesc?: string; actionDate?: string; updateDate?: string }[] }
  const { actions = [] } = safe<{ actions?: { actionDate?: string; text?: string }[] }>(actionsRaw) as { actions?: { actionDate?: string; text?: string }[] }
  const { cosponsors = [] } = safe<{ cosponsors?: { fullName?: string; party?: string }[] }>(cosponsorsRaw) as { cosponsors?: { fullName?: string; party?: string }[] }
  const { committees = [] } = safe<{ committees?: { name?: string }[] }>(committeesRaw) as { committees?: { name?: string }[] }
  const latest = [...summaries].sort((x, y) => (y.actionDate ?? '').localeCompare(x.actionDate ?? ''))[0]
  const count = new Map<string, number>()
  for (const c of cosponsors) if (c.party) count.set(c.party, (count.get(c.party) ?? 0) + 1)
  // one line per day and step, without the procedural echoes
  const seen = new Set<string>()
  const steps = actions
    .filter((a) => a.actionDate && a.text)
    .sort((x, y) => y.actionDate!.localeCompare(x.actionDate!))
    .map((a) => ({ date: a.actionDate!, text: a.text!.replace(/\s+/g, ' ').trim() }))
    .filter((a) => !seen.has(a.date + a.text.slice(0, 40)) && seen.add(a.date + a.text.slice(0, 40)))
    .slice(0, 6)
  const cbo = b?.cboCostEstimates?.[0]
  const law = b?.laws?.[0]
  return {
    sponsor: b?.sponsors?.[0]?.fullName,
    cosponsors: b?.cosponsors?.count ?? (cosponsors.length || undefined),
    cosponsorNames: cosponsors.slice(0, 5).map((c) => c.fullName ?? '').filter(Boolean),
    parties: [...count.entries()].sort((x, y) => y[1] - x[1]).map(([k, v]) => `${v} ${k}`).join(', ') || undefined,
    introduced: b?.introducedDate,
    area: b?.policyArea?.name,
    committees: committees.map((c) => (c.name ?? '').replace(/ Committee$/, '')).filter(Boolean).slice(0, 4),
    summary: latest?.text ? clip(plain(latest.text), 700) : undefined,
    summaryAs: latest?.actionDesc,
    steps,
    cbo: cbo?.url && cbo.title ? { title: plain(cbo.title), url: cbo.url } : undefined,
    law: law?.number ? `${law.type ?? 'Public Law'} ${law.number}` : undefined,
  }
}

/** One committee meeting from api.congress.gov (/committee-meeting/{congress}/{chamber}/{eventId}). */
export function parseMeeting(raw: string): Hearing | null {
  const { committeeMeeting: m } = JSON.parse(raw) as {
    committeeMeeting?: {
      eventId: string
      chamber: string
      title?: string
      date?: string
      meetingStatus?: string
      location?: { room?: string; building?: string }
      committees?: { name: string }[]
      witnesses?: { name: string; position?: string; organization?: string }[]
      witnessDocuments?: { documentType?: string; url: string }[]
      meetingDocuments?: { name?: string; documentType?: string; url: string }[]
    }
  }
  if (!m || /cancel|postpon/i.test(m.meetingStatus ?? '')) return null
  return {
    id: `cm-${m.eventId}`,
    chamber: m.chamber === 'Senate' ? 'Senate' : m.chamber === 'House' ? 'House' : 'Joint',
    committee: (m.committees ?? []).map((c) => c.name.replace(/^(House|Senate) /, '')).join(', '),
    title: (m.title ?? 'Committee meeting').replace(/\s+/g, ' ').trim(),
    date: iso(m.date ?? ''),
    room: [m.location?.room, m.location?.building].filter(Boolean).join(', ') || undefined,
    url: `https://www.congress.gov/event/${m.eventId}`,
    witnesses: (m.witnesses ?? []).map((w) => [w.name, w.position, w.organization].filter(Boolean).join(', ')).slice(0, 12),
    docs: (m.witnessDocuments ?? []).slice(0, 8).map((d) => ({ label: d.documentType ?? 'Testimony', url: d.url })),
  }
}

/** The Senate's committee hearing schedule (senate.gov/general/committee_schedules/hearings.xml). */
export function parseSenateHearings(xml: string): Hearing[] {
  return tags(xml, 'meeting')
    .map((m, i) => {
      const committee = tag(m, 'committee')
      const sub = tag(m, 'sub_cmte')
      const raw = tag(m, 'date').replace(/-/g, ' ')
      const date = iso(`${raw} GMT-0500`) || iso(raw) // Capitol time
      return {
        id: `sh-${tag(m, 'identifier') || i}`,
        chamber: 'Senate' as const,
        committee: sub ? `${committee}: ${sub}` : committee,
        title: tag(m, 'matter').replace(/\s+/g, ' ') || 'Hearing',
        date,
        room: tag(m, 'room') || undefined,
        url: 'https://www.senate.gov/committees/hearings_meetings.htm',
      }
    })
    .filter((h) => h.committee)
}

// ---------- Federal Register (presidential documents, major rules) ----------
interface FrDoc { document_number: string; title: string; type: string; subtype?: string; abstract?: string; html_url: string; publication_date: string; signing_date?: string; executive_order_number?: number | string; agencies?: { name?: string }[] }
export const FR_PRESIDENTIAL = 'https://www.federalregister.gov/api/v1/documents.json?per_page=25&order=newest&conditions%5Btype%5D%5B%5D=PRESDOCU'
export const FR_RULES = 'https://www.federalregister.gov/api/v1/documents.json?per_page=20&order=newest&conditions%5Bsignificant%5D=1&conditions%5Btype%5D%5B%5D=RULE&conditions%5Btype%5D%5B%5D=PRORULE'
export function parseFederalRegister(raw: string): Doc[] {
  const { results = [] } = JSON.parse(raw) as { results?: FrDoc[] }
  return results.map((d) => ({
    id: `fr-${d.document_number}`,
    kind: d.subtype || (d.type === 'Proposed Rule' ? 'Proposed rule' : d.type === 'Rule' ? 'Final rule' : d.type),
    title: d.title,
    date: iso(`${d.signing_date || d.publication_date}T12:00:00-05:00`),
    url: d.html_url,
    agency: d.agencies?.map((a) => a.name).filter(Boolean).slice(0, 2).join(', ') || undefined,
    abstract: d.abstract ?? undefined,
    number: d.executive_order_number ? `EO ${d.executive_order_number}` : undefined,
  }))
}

/** GovInfo RSS (public laws, hearing transcripts). */
export function parseGovInfo(xml: string, kind: string): Doc[] {
  return tags(xml, 'item').map((it) => ({
    id: `gi-${tag(it, 'guid') || tag(it, 'link')}`,
    kind,
    title: tag(it, 'title'),
    date: iso(tag(it, 'pubDate')),
    url: tag(it, 'link'),
    abstract: tag(it, 'description').slice(0, 300) || undefined,
  }))
}

/** Congress.gov floor RSS (what the House / Senate is doing today). */
export function parseFloor(xml: string, chamber: string) {
  return tags(xml, 'item').map((it) => ({ chamber, text: tag(it, 'title') || tag(it, 'description'), date: iso(tag(it, 'pubDate')), url: tag(it, 'link') })).filter((f) => f.text)
}

// ---------- Real-time signals ----------
export const USGS_URL = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson'
export function parseQuakes(raw: string): Quake[] {
  const { features = [] } = JSON.parse(raw) as { features?: { id: string; properties: { mag: number; place: string; time: number; url: string; tsunami?: number; alert?: string | null }; geometry: { coordinates: number[] } }[] }
  return features
    .map((f) => ({ id: f.id, mag: f.properties.mag, place: f.properties.place ?? '', time: new Date(f.properties.time).toISOString(), lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], url: f.properties.url, tsunami: !!f.properties.tsunami, alert: f.properties.alert ?? undefined }))
    .sort((a, b) => b.time.localeCompare(a.time))
}

export const NWS_URL = 'https://api.weather.gov/alerts/active?status=actual&message_type=alert,update&severity=Extreme,Severe'
export function parseNws(raw: string): WxAlert[] {
  const { features = [] } = JSON.parse(raw) as { features?: { id: string; properties: { event: string; areaDesc: string; severity: string; headline?: string; onset?: string; effective?: string; ends?: string; expires?: string; '@id'?: string } }[] }
  const rank = (severity: string) => (severity === 'Extreme' ? 0 : 1)
  // worst first, so the build's cut to 80 alerts never drops an extreme one
  return [...features].sort((a, b) => rank(a.properties.severity) - rank(b.properties.severity)).map((f) => ({
    id: f.id,
    event: f.properties.event,
    area: f.properties.areaDesc,
    severity: f.properties.severity,
    headline: f.properties.headline ?? f.properties.event,
    onset: f.properties.onset ?? f.properties.effective ?? '',
    ends: f.properties.ends ?? f.properties.expires ?? '',
    url: `https://alerts.weather.gov/search?id=${encodeURIComponent(f.properties['@id'] ?? f.id)}`,
  }))
}

export const GDACS_URL = 'https://www.gdacs.org/xml/rss.xml'
const GDACS_KIND: Record<string, string> = { EQ: 'Earthquake', TC: 'Tropical cyclone', FL: 'Flood', VO: 'Volcano', DR: 'Drought', WF: 'Wildfire', TS: 'Tsunami' }
export function parseGdacs(xml: string): Disaster[] {
  return tags(xml, 'item')
    .map((it) => {
      const lvl = tag(it, 'gdacs:alertlevel')
      return {
        id: `gd-${tag(it, 'guid') || tag(it, 'link')}`,
        title: tag(it, 'title'),
        kind: GDACS_KIND[tag(it, 'gdacs:eventtype')] ?? tag(it, 'gdacs:eventtype'),
        level: (lvl === 'Red' || lvl === 'Orange' ? lvl : 'Green') as Disaster['level'],
        country: tag(it, 'gdacs:country'),
        date: iso(tag(it, 'pubDate')),
        url: tag(it, 'link'),
        lat: Number(tag(it, 'geo:lat')) || undefined,
        lon: Number(tag(it, 'geo:long')) || undefined,
      }
    })
    .filter((d) => d.title)
}

export const ADVISORY_URL = 'https://travel.state.gov/_res/rss/TAsTWs.xml'
export function parseAdvisories(xml: string): Advisory[] {
  return tags(xml, 'item')
    .map((it): Advisory | null => {
      const title = tag(it, 'title')
      const m = title.match(/^(.*?)\s*[-–]\s*Level\s*(\d)/i) ?? `${title} ${tag(it, 'description')}`.match(/^(.*?)\s+Travel Advisory.*?Level\s*(\d)/i)
      if (!m) return null
      const country = m[1].replace(/\s+Travel Advisory$/i, '').trim()
      return { country, map: mapName(country), level: Math.min(4, Math.max(1, Number(m[2]))) as Advisory['level'], date: iso(tag(it, 'pubDate')), url: tag(it, 'link') }
    })
    .filter((a): a is Advisory => !!a)
}

// Polymarket (prediction markets): live odds on elections, policy and world events.
export const POLYMARKET = (tag: string) => `https://gamma-api.polymarket.com/events?closed=false&active=true&archived=false&tag_slug=${tag}&order=volume24hr&ascending=false&limit=20`
interface PmMarket { id: string; question: string; groupItemTitle?: string; outcomes?: string; outcomePrices?: string; oneDayPriceChange?: number; active?: boolean; closed?: boolean; volume24hr?: number }
interface PmEvent { id: string; slug: string; title: string; volume24hr?: number; endDate?: string; markets?: PmMarket[]; tags?: { slug: string }[] }
const parseList = (s?: string): string[] => {
  try {
    return s ? (JSON.parse(s) as string[]) : []
  } catch {
    return []
  }
}
export function parsePolymarket(raw: string): Market[] {
  const events = JSON.parse(raw) as PmEvent[]
  return events
    .filter((e) => e.markets?.length)
    .map((e) => {
      const live = e.markets!.filter((m) => m.active !== false && !m.closed)
      let outcomes: Market['outcomes']
      if (live.length > 1) {
        outcomes = live
          .map((m) => ({ label: m.groupItemTitle || m.question, p: Number(parseList(m.outcomePrices)[0] ?? 0), change: m.oneDayPriceChange }))
          .filter((o) => o.p > 0.005)
          .sort((a, b) => b.p - a.p)
          .slice(0, 4)
      } else {
        const m = live[0] ?? e.markets![0]
        const names = parseList(m.outcomes)
        const prices = parseList(m.outcomePrices).map(Number)
        outcomes = names.map((label, i) => ({ label, p: prices[i] ?? 0, change: i === 0 ? m.oneDayPriceChange : undefined })).slice(0, 2)
      }
      return { id: `pm-${e.id}`, title: e.title, url: `https://polymarket.com/event/${e.slug}`, volume24h: e.volume24hr ?? 0, ends: e.endDate, outcomes, tags: (e.tags ?? []).map((t) => t.slug) }
    })
    .filter((m) => m.outcomes.length && m.volume24h > 0)
}

// GDELT: share of all monitored news coverage that mentions a conflict.
export const GDELT = (q: string) => `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(q)}&mode=timelinevol&timespan=7d&format=json`
export function parseGdelt(raw: string): number[] {
  const j = JSON.parse(raw) as { timeline?: { data?: { date: string; value: number }[] }[] }
  const data = j.timeline?.[0]?.data ?? []
  if (!data.length) return []
  // 6-hour buckets, oldest first
  const buckets = new Map<string, number[]>()
  for (const p of data) {
    const k = `${p.date.slice(0, 9)}${String(Math.floor(Number(p.date.slice(9, 11)) / 6) * 6).padStart(2, '0')}`
    buckets.set(k, [...(buckets.get(k) ?? []), p.value])
  }
  return [...buckets.values()].map((v) => Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 1000) / 1000)
}

// ---------- Wikipedia: daily current events and the election calendar ----------
/** Wikipedia's markup -> plain text. */
export function wikiText(s: string) {
  return decode(
    s
      .replace(/<ref[^>]*\/>/g, '')
      .replace(/<ref[\s\S]*?<\/ref>/g, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\{\{(?:nowrap|nobr|small)\|([^{}]*)\}\}/gi, '$1')
      .replace(/\{\{(?:flag|flagcountry|flagu|flagdeco)\|([^|{}]*)[^{}]*\}\}/gi, '$1')
      .replace(/\{\{[^{}]*\}\}/g, '')
      .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1')
      .replace(/\[https?:\/\/\S+ ([^\]]*)\]/g, '$1')
      .replace(/\[https?:\/\/\S+\]/g, '')
      .replace(/'{2,}/g, '')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/\s+/g, ' ')
    .trim()
}

/** Portal:Current events/YYYY Month D — the day's events, by category. */
export function parseCurrentEvents(wikitext: string, date: string): LedgerItem[] {
  const out: LedgerItem[] = []
  let category = ''
  let topic: string | undefined
  for (const line of wikitext.split('\n')) {
    const cat = line.match(/^'''([^']+)'''\s*$/) ?? line.match(/^;\s*(.+)$/)
    if (cat) {
      category = wikiText(cat[1])
      topic = undefined
      continue
    }
    if (!category) continue
    const m = line.match(/^(\*+)\s*(.*)$/)
    if (!m) continue
    const depth = m[1].length
    const text = wikiText(m[2])
    if (!text) continue
    const pureLink = /^\[\[[^\]]+\]\]\s*$/.test(m[2].trim())
    if (pureLink && depth <= 2) {
      topic = depth === 1 ? text : `${topic ?? ''}${topic ? ' › ' : ''}${text}`
      continue
    }
    if (depth === 1) topic = undefined
    out.push({ date, category, topic, text })
  }
  return out
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
/** "YYYY national electoral calendar" — elections by month and day. */
export function parseElectionCalendar(wikitext: string, year: number): Election[] {
  const out: Election[] = []
  let month = -1
  let day: number | null = null
  let named = -1 // the month a parent line gave, for the lines nested under it
  for (const line of wikitext.split('\n')) {
    // "== Unknown date ==" ends the months: those elections have no date to show.
    const h = line.match(/^==+\s*([A-Za-z]+)[^=]*==+/)
    if (h) {
      month = MONTHS.indexOf(h[1])
      day = null
      named = -1
      continue
    }
    const m = line.match(/^(\*+)\s*(.*)$/)
    if (!m) continue
    let text = wikiText(m[2])
    // "22 March: ..." or "March 22: ..." or "July: ...". The month named on the line wins over the section
    // it is in: indirect elections are listed after December with their own dates.
    const name = MONTHS.join('|')
    const dm = text.match(new RegExp(`^(\\d{1,2})(?:[–-]\\d{1,2})?\\s+(${name})\\b\\s*[:–-]?\\s*`)) ?? text.match(new RegExp(`^(${name})\\s+(\\d{1,2})\\b(?:[–-]\\d{1,2})?\\s*[:–-]?\\s*`))
    const only = dm ? null : text.match(new RegExp(`^(${name})\\s*:\\s*`))
    let at = month
    if (dm) {
      const first = /^\d/.test(dm[1])
      at = MONTHS.indexOf(first ? dm[2] : dm[1])
      day = Number(first ? dm[1] : dm[2])
      text = text.slice(dm[0].length)
      named = at
    } else if (only) {
      at = MONTHS.indexOf(only[1])
      day = null
      text = text.slice(only[0].length)
      named = at
    } else if (m[1].length === 1) {
      day = null
      named = -1
    } else if (named >= 0) at = named
    if (at < 0) continue
    // "and 16 October: India" left over from a line with several dates.
    text = text.replace(/^[\s,]*(?:and\s+)?\d[^:]*:\s*/, '')
    if (text.length < 4 || /electoral calendar$|^list of elections/i.test(text)) continue
    const date = `${year}-${String(at + 1).padStart(2, '0')}${day ? `-${String(day).padStart(2, '0')}` : ''}`
    out.push({ date, text, country: text.split(/[,:]/)[0].trim() })
  }
  return out
}

// ---------- Story clustering: what every outlet is covering right now ----------
const STOP = new Set('the a an and or of to in on for with at by from as is are was were be been after over into about amid says said will would could new more than that this its his her their they he she it not but who what when where why how vs us u.s. live updates news latest video watch report reports first last week day year years after before during under against between'.split(' '))
// "December 22, 2026" ties together everything published that day. The few dates that name an event stay.
const DATE_RE = /\b(?!(?:oct(?:ober)?\.? 7|jan(?:uary)?\.? 6|sept?(?:ember)?\.? 11)\b)(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.? (?:\d{1,2}(?:st|nd|rd|th)?\b(?:,? 20\d\d\b)?|20\d\d\b)/g
const words = (t: string) => new Set(t.toLowerCase().replace(DATE_RE, ' ').replace(/['’]s\b/g, '').split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)))
const stemmed = new Map<string, string[]>()
/** Headline words with their endings trimmed, so "passes", "passed" and "exports" match "pass" and "export". */
export function stems(title: string): string[] {
  let w = stemmed.get(title)
  if (!w) {
    w = [...new Set([...words(title)].map((x) => (x.length > 3 ? x.replace(/(?:ing|ed|es|e|(?<!s)s)$/, '') : x)))]
    if (stemmed.size > 8000) stemmed.clear()
    stemmed.set(title, w)
  }
  return w
}
// Words that turn up in any day's news. Sharing them says little about two headlines being one story, so they count for less.
export const EVERYDAY = new Set(stems('congress congressional house senate senator bill pass vote law trump president white administration democrat democratic republican court judge government state sends heads headed desk set take make get key time today night monday tuesday wednesday thursday friday saturday sunday game games season team win return returns practice start play'))
export interface Cluster {
  lead: Story
  stories: Story[]
  outlets: string[]
}
const length = (m: Map<string, number>) => Math.sqrt([...m.values()].reduce((a, x) => a + x * x, 0))
/** Turns text into weighted words of total length 1. A word weighs more the fewer headlines in the list use it. */
function vectors(list: Story[]) {
  const titles = new Set(list.map((s) => s.title))
  const df = new Map<string, number>()
  for (const t of titles) for (const w of stems(t)) df.set(w, (df.get(w) ?? 0) + 1)
  return (text: string): [string, number][] => {
    const v = stems(text).flatMap((w): [string, number][] => (df.has(w) ? [[w, (EVERYDAY.has(w) ? 0.4 : 1) * Math.log(1 + titles.size / df.get(w)!)]] : []))
    const len = Math.hypot(...v.map(([, x]) => x)) || 1
    return v.map(([w, x]) => [w, x / len])
  }
}
/**
 * Finds the story a stray headline belongs to when its wording alone is not enough: its summary has to match the
 * group closely, and its headline has to be on the subject. Or its headline closely matches one already in the group.
 */
export function strayFinder(list: Story[], groups: Cluster[]) {
  const vector = vectors(list)
  const sums = groups.map((g) => {
    const sum = new Map<string, number>()
    for (const t of new Set(g.stories.map((s) => s.title))) for (const [w, x] of vector(t)) sum.set(w, (sum.get(w) ?? 0) + x)
    return { g, sum, len: length(sum) }
  })
  // The headlines each group had to begin with: a joined stray must not pull in others after it.
  const byWord = new Map<string, { g: Cluster; title: string; x: number }[]>()
  for (const g of groups)
    for (const title of new Set(g.stories.map((s) => s.title)))
      for (const [w, x] of vector(title)) byWord.set(w, [...(byWord.get(w) ?? []), { g, title, x }])
  const twin = (head: [string, number][]) => {
    const near = new Map<string, number>()
    for (const [w, x] of head)
      for (const o of byWord.get(w) ?? []) {
        const n = (near.get(o.title) ?? 0) + x * o.x
        if (n >= 0.42) return o.g
        near.set(o.title, n)
      }
    return undefined
  }
  return (s: Story): Cluster | undefined => {
    const [head, full] = [vector(s.title), vector(`${s.title} ${(s.dek ?? '').slice(0, 240)}`)]
    let best: Cluster | undefined
    let score = 0.26
    for (const { g, sum, len } of sums) {
      const near = (v: [string, number][]) => v.reduce((a, [w, x]) => a + x * (sum.get(w) ?? 0), 0) / len
      const n = near(full)
      if (n >= score && near(head) >= 0.15) [best, score] = [g, n]
    }
    return best ?? twin(head)
  }
}

interface Group {
  stories: Story[]
  /** Summed headline vectors (one per different headline) and their length. */
  sum: Map<string, number>
  len: number
  titles: Set<string>
}
/** How close a headline must be to a group, and two groups to each other, to be the same story (0 to 1). */
const JOIN = 0.24
const MERGE = 0.3
/**
 * Groups headlines that tell the same story. Words count by how rare they are across the list, so "chip" and "export"
 * tie headlines together where "House", "bill" and "Trump" do not. The result does not depend on the list's order.
 */
export function clusterStories(list: Story[], hours = 12, outletOf: (s: Story) => string, minOutlets = 3): Cluster[] {
  const cutoff = Date.now() - hours * 3600e3
  const vector = vectors(list)
  const groups = new Set<Group>()
  const byWord = new Map<string, Set<Group>>()
  /** The closest group to a set of weighted words, and how close. */
  const nearest = (v: Iterable<[string, number]>, len: number, not?: Group) => {
    const dot = new Map<Group, number>()
    for (const [w, x] of v) for (const g of byWord.get(w) ?? []) if (g !== not) dot.set(g, (dot.get(g) ?? 0) + x * g.sum.get(w)!)
    let best: Group | null = null
    let score = 0
    for (const [g, d] of dot) if (d / (g.len * len) > score) [best, score] = [g, d / (g.len * len)]
    return { best, score }
  }
  const add = (g: Group, v: Iterable<[string, number]>) => {
    for (const [w, x] of v) {
      g.sum.set(w, (g.sum.get(w) ?? 0) + x)
      if (!byWord.has(w)) byWord.set(w, new Set())
      byWord.get(w)!.add(g)
    }
    g.len = length(g.sum)
  }

  const recent = list.filter((s) => new Date(s.publishedAt).getTime() > cutoff && stems(s.title).length >= 3).sort((a, b) => a.publishedAt.localeCompare(b.publishedAt) || a.id.localeCompare(b.id))
  const home = new Map<string, Group>()
  for (const s of recent) {
    const same = home.get(s.title)
    if (same) {
      same.stories.push(s)
      continue
    }
    const v = vector(s.title)
    const { best, score } = nearest(v, 1)
    const g: Group = best && score >= JOIN ? best : { stories: [], sum: new Map(), len: 0, titles: new Set<string>() }
    groups.add(g)
    g.stories.push(s)
    g.titles.add(s.title)
    home.set(s.title, g)
    add(g, v)
  }
  // Early headlines can start two groups for one story; bring those together, smallest first.
  for (let check = groups; check.size; ) {
    const changed = new Set<Group>()
    for (const g of [...check].sort((a, b) => a.titles.size - b.titles.size)) {
      if (!groups.has(g)) continue
      const { best, score } = nearest(g.sum, g.len, g)
      if (!best || score < (Math.min(g.titles.size, best.titles.size) === 1 ? JOIN : MERGE)) continue
      for (const w of g.sum.keys()) byWord.get(w)!.delete(g)
      groups.delete(g)
      best.stories.push(...g.stories)
      for (const t of g.titles) best.titles.add(t)
      add(best, g.sum)
      changed.delete(g)
      changed.add(best)
    }
    check = changed
  }
  return [...groups]
    .map((g) => {
      const outlets = [...new Set(g.stories.map(outletOf))]
      const lead = [...g.stories].sort((a, b) => (b.hot ?? 50) - (a.hot ?? 50) || b.publishedAt.localeCompare(a.publishedAt))[0]
      return { lead, stories: g.stories, outlets }
    })
    .filter((c) => c.outlets.length >= minOutlets)
    .sort((a, b) => b.outlets.length - a.outlets.length)
}

// ---------- Live pulls the device can make itself ----------
export async function fetchLive(get: Fetcher) {
  const soft = <T,>(p: Promise<T>) => p.catch(() => null)
  const [quakes, alerts, pres, rules, pol, geo, el] = await Promise.all([
    soft(get(USGS_URL).then(parseQuakes)),
    soft(get(NWS_URL).then(parseNws)),
    soft(get(FR_PRESIDENTIAL).then(parseFederalRegister)),
    soft(get(FR_RULES).then(parseFederalRegister)),
    soft(get(POLYMARKET('politics')).then(parsePolymarket)),
    soft(get(POLYMARKET('geopolitics')).then(parsePolymarket)),
    soft(get(POLYMARKET('elections')).then(parsePolymarket)),
  ])
  const markets = pol || geo || el ? mergeMarkets([...(pol ?? []), ...(geo ?? []), ...(el ?? [])]) : null
  const docs = pres || rules ? [...(pres ?? []), ...(rules ?? [])].sort((a, b) => b.date.localeCompare(a.date)) : null
  return { quakes, alerts, docs, markets }
}
export function mergeMarkets(list: Market[]) {
  const m = new Map<string, Market>()
  for (const x of list) m.set(x.id, x)
  return [...m.values()].sort((a, b) => b.volume24h - a.volume24h)
}

// ---------- Economy: official sources only (St. Louis Fed, Treasury, BEA, the Federal Reserve, BLS) ----------
/** FRED's public chart CSV: one date column, one column per series, blanks where a series has no reading. */
export const FRED: { id: string; series: string; label: string; unit: Quote['unit']; group: Quote['group'] }[] = [
  { id: 'spx', series: 'SP500', label: 'S&P 500', unit: '', group: 'markets' },
  { id: 'dow', series: 'DJIA', label: 'Dow', unit: '', group: 'markets' },
  { id: 'ndq', series: 'NASDAQCOM', label: 'Nasdaq', unit: '', group: 'markets' },
  { id: 'us2', series: 'DGS2', label: '2-yr Treasury', unit: '%', group: 'rates' },
  { id: 'us10', series: 'DGS10', label: '10-yr Treasury', unit: '%', group: 'rates' },
  { id: 'fed', series: 'DFEDTARU', label: 'Fed funds (upper)', unit: '%', group: 'rates' },
  { id: 'wti', series: 'DCOILWTICO', label: 'Oil (WTI)', unit: '$', group: 'commodities' },
  { id: 'brent', series: 'DCOILBRENTEU', label: 'Oil (Brent)', unit: '$', group: 'commodities' },
  { id: 'vix', series: 'VIXCLS', label: 'VIX (fear gauge)', unit: '', group: 'markets' },
  { id: 'dxy', series: 'DTWEXBGS', label: 'Dollar (broad index)', unit: '', group: 'markets' },
  { id: 'unrate', series: 'UNRATE', label: 'Unemployment', unit: '%', group: 'economy' },
  { id: 'cpi', series: 'CPIAUCSL', label: 'Inflation (CPI, yr/yr)', unit: '%', group: 'economy' },
]
export const FRED_URL = (series: string, from: string) => `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${series}&cosd=${from}`
/** The St. Louis Fed's API (free key, repo secret FRED_API_KEY): the supported way to read the same series. */
export const FRED_API = (series: string, from: string, key: string) => `https://api.stlouisfed.org/fred/series/observations?series_id=${series}&observation_start=${from}&file_type=json&api_key=${key}`
export function parseFredJson(raw: string, def: (typeof FRED)[number]): Quote | null {
  const { observations = [] } = JSON.parse(raw) as { observations?: { date: string; value: string }[] }
  return parseFred(['date,value', ...observations.map((o) => `${o.date},${o.value}`)].join('\n'), def)
}
/** Scheduled release days from the same API: jobs report (release 50), CPI (10), GDP (53). */
export const FRED_RELEASES: { id: number; label: string }[] = [{ id: 50, label: 'Jobs report' }, { id: 10, label: 'Inflation report (CPI)' }, { id: 53, label: 'GDP report' }]
export const FRED_RELEASE_API = (id: number, key: string) => `https://api.stlouisfed.org/fred/release/dates?release_id=${id}&include_release_dates_with_no_data=true&sort_order=desc&limit=8&file_type=json&api_key=${key}`
export function parseFredReleases(raw: string, label: string, now = Date.now()): EconEvent[] {
  const { release_dates = [] } = JSON.parse(raw) as { release_dates?: { date: string }[] }
  return release_dates
    .map((r) => new Date(`${r.date}T08:30:00-05:00`))
    .filter((d) => !Number.isNaN(d.getTime()) && d.getTime() > now - 6 * 3600e3 && d.getTime() < now + 120 * 864e5)
    .map((d) => ({ date: d.toISOString(), label }))
    .sort((a, b) => a.date.localeCompare(b.date))
}
export function parseFred(csv: string, def: (typeof FRED)[number]): Quote | null {
  const rows = csv.trim().split(/\r?\n/).slice(1).map((l) => l.split(',')).filter((c) => c.length >= 2 && c[1] !== '' && c[1] !== '.' && Number.isFinite(Number(c[1])))
  if (rows.length < 2) return null
  let vals = rows.map((c) => Number(c[1]))
  if (def.id === 'cpi') {
    // the index itself means little: show the change from a year earlier
    if (vals.length < 13) return null
    vals = vals.slice(12).map((v, i) => (v / vals[i] - 1) * 100)
    if (vals.length < 1) return null
  }
  const value = vals.at(-1)!
  const prev = vals.at(-2)
  return { id: def.id, label: def.label, unit: def.unit, group: def.group, value, change: prev !== undefined ? value - prev : undefined, pct: prev && def.unit !== '%' ? ((value - prev) / prev) * 100 : undefined, asOf: iso(`${rows.at(-1)![0]}T21:00:00Z`) || new Date().toISOString(), spark: vals.slice(-22) }
}

/** Treasury's own daily yield curve (XML): 2, 10 and 30-year, with the month's closes. */
export const TREASURY_URL = (yyyymm: string) => `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value_month=${yyyymm}`
export function parseTreasury(xmls: string[]): Quote[] {
  const days: { date: string; v: Record<string, number> }[] = []
  for (const xml of xmls)
    for (const e of xml.split('<entry>').slice(1)) {
      const date = e.match(/<d:NEW_DATE[^>]*>([^<]+)</)?.[1]
      if (!date) continue
      const v: Record<string, number> = {}
      for (const [k, tagName] of [['us2', 'BC_2YEAR'], ['us10', 'BC_10YEAR'], ['us30', 'BC_30YEAR']] as const) {
        const x = Number(e.match(new RegExp(`<d:${tagName}[^>]*>([^<]+)<`))?.[1])
        if (Number.isFinite(x)) v[k] = x
      }
      days.push({ date: date.slice(0, 10), v })
    }
  days.sort((a, b) => a.date.localeCompare(b.date))
  const out: Quote[] = []
  for (const [id, label] of [['us2', '2-yr Treasury'], ['us10', '10-yr Treasury'], ['us30', '30-yr Treasury']] as const) {
    const vals = days.filter((d) => d.v[id] !== undefined)
    if (!vals.length) continue
    const value = vals.at(-1)!.v[id]
    const prev = vals.at(-2)?.v[id]
    out.push({ id, label, unit: '%', group: 'rates', value, change: prev !== undefined ? value - prev : undefined, asOf: iso(`${vals.at(-1)!.date}T20:30:00Z`) || new Date().toISOString(), spark: vals.slice(-22).map((d) => d.v[id]) })
  }
  return out
}

/** BEA's published release calendar (JSON): GDP and the PCE inflation report. */
export function parseBea(raw: string, now = Date.now()): EconEvent[] {
  const j = JSON.parse(raw.replace(/^\uFEFF/, '')) as Record<string, { release_dates?: string[] }>
  const out: EconEvent[] = []
  for (const [name, v] of Object.entries(j)) {
    const label = /^gross domestic product$/i.test(name) ? 'GDP report' : /personal income and outlays/i.test(name) ? 'Spending and inflation report (PCE)' : null
    if (!label) continue
    for (const d of v?.release_dates ?? []) {
      const t = new Date(d).getTime()
      if (!Number.isNaN(t) && t > now - 6 * 3600e3) out.push({ date: new Date(t).toISOString(), label })
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** An .ics calendar (BLS release schedule): the events whose name matches, from today on. */
export function parseIcs(ics: string, want: RegExp, now = Date.now()): EconEvent[] {
  const out: EconEvent[] = []
  for (const ev of ics.replace(/\r?\n[ \t]/g, '').split('BEGIN:VEVENT').slice(1)) {
    const summary = ev.match(/^SUMMARY[^:]*:(.*)$/m)?.[1]?.trim().replace(/\\,/g, ',') ?? ''
    const dt = ev.match(/^DTSTART[^:]*:(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/m)
    if (!summary || !dt || !want.test(summary)) continue
    // BLS times are Eastern; 8:30 a.m. is the usual release
    const date = new Date(`${dt[1]}-${dt[2]}-${dt[3]}T${dt[4] ?? '08'}:${dt[5] ?? '30'}:00-05:00`)
    if (date.getTime() > now - 6 * 3600e3) out.push({ date: date.toISOString(), label: summary })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}
/** Federal Reserve calendar JSON: FOMC meetings and the chair's press conferences. */
export function parseFedCalendar(raw: string, now = Date.now()): EconEvent[] {
  const j = JSON.parse(raw.replace(/^\uFEFF/, '')) as { events?: Record<string, unknown>[] }
  const out: EconEvent[] = []
  for (const e of j.events ?? []) {
    const str = (k: string) => (typeof e[k] === 'string' || typeof e[k] === 'number' ? String(e[k]) : '')
    const all = Object.values(e).filter((v) => typeof v === 'string').join(' ')
    if (!/FOMC|Federal Open Market Committee/i.test(all) || /minutes|discount rate/i.test(str('title'))) continue
    // month as "2027-01", or a full date in any field
    const full = all.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/)
    const month = str('month').match(/^(20\d{2})-(\d{1,2})$/) ?? all.match(/\b(20\d{2})-(\d{2})\b/)
    const day = str('days').match(/\d{1,2}/g)?.at(-1) ?? full?.[3]
    if (!month || !day) continue
    const date = new Date(`${month[1]}-${month[2].padStart(2, '0')}-${day.padStart(2, '0')}T14:00:00-05:00`)
    if (!Number.isNaN(date.getTime()) && date.getTime() > now - 6 * 3600e3) out.push({ date: date.toISOString(), label: 'Fed rate decision (FOMC)' })
  }
  const seen = new Set<string>()
  return out.sort((a, b) => a.date.localeCompare(b.date)).filter((e) => !seen.has(e.date.slice(0, 10)) && seen.add(e.date.slice(0, 10)))
}
/** What the Fed calendar holds, for the build log when no meeting is found. */
export function fedCalendarShape(raw: string) {
  try {
    const ev = (JSON.parse(raw.replace(/^\uFEFF/, '')) as { events?: Record<string, unknown>[] }).events ?? []
    const fomc = ev.filter((e) => /FOMC|Open Market/i.test(JSON.stringify(e)))
    const months = [...new Set(ev.map((e) => String(e.month ?? '')))].sort()
    return `${ev.length} events, months ${months[0]} to ${months.at(-1)}, keys ${Object.keys(ev[0] ?? {}).join('/')}, ${fomc.length} mention FOMC, latest: ${JSON.stringify(fomc.sort((a, b) => String(b.month ?? '').localeCompare(String(a.month ?? '')))[0] ?? {}).slice(0, 260)}`
  } catch (e) {
    return `unreadable (${(e as Error).message})`
  }
}

// ---------- U.S. election calendar ----------
/** Election Day: the Tuesday after the first Monday in November. What's on the ballot follows the four-year cycle. */
export function usElectionDays(fromYear: number, years = 2): Election[] {
  const out: Election[] = []
  for (let y = fromYear; y < fromYear + years; y++) {
    const nov1 = new Date(Date.UTC(y, 10, 1)).getUTCDay()
    const day = 1 + ((8 - nov1) % 7) + 1 // first Monday, plus one
    const what = y % 4 === 0 ? 'President, all 435 House seats, a third of the Senate and 11 governors' : y % 4 === 2 ? 'Midterms: all 435 House seats, a third of the Senate and 36 governors' : y % 4 === 3 ? 'Governors in Kentucky, Louisiana and Mississippi, plus state legislatures and mayors' : 'Governors in New Jersey and Virginia, plus state legislatures and mayors'
    out.push({ date: `${y}-11-${String(day).padStart(2, '0')}`, text: `Election Day. ${what}`, country: 'United States', us: true })
  }
  return out
}
/** Dated election sentences from a Wikipedia page's wikitext (primaries, specials, runoffs). */
export function parseUsElectionDates(wikitext: string, page: string, now = Date.now()): Election[] {
  const out: Election[] = []
  const KEY = /primar|caucus|special election|runoff|general election|election (will|is scheduled|is to|was|were)|elections? (will|are scheduled)|filing deadline|convention|debate|inaugurat/i
  const DATE = new RegExp(`\\b(${MONTHS.join('|')}) (\\d{1,2}), (\\d{4})\\b`)
  const seen = new Set<string>()
  for (const line of wikitext.split('\n')) {
    if (/^\s*(\{\{|\}\}|<ref|\[\[(File|Category):)/.test(line)) continue
    const text = wikiText(line.replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/g, '').replace(/^[|!*:#;\s]+/, '').replace(/\|\|/g, '. '))
    for (const sent of text.split(/(?<=[.;])\s+(?=[A-Z])/)) {
      const d = sent.match(DATE)
      if (!d || !KEY.test(sent) || sent.length < 25) continue
      const date = `${d[3]}-${String(MONTHS.indexOf(d[1]) + 1).padStart(2, '0')}-${d[2].padStart(2, '0')}`
      const t = new Date(`${date}T12:00:00Z`).getTime()
      if (t < now - 864e5 || t > now + 800 * 864e5) continue
      const clean = sent.replace(/\s+/g, ' ').trim()
      const k = `${date}|${clean.slice(0, 40)}`
      if (seen.has(k) || [...seen].filter((x) => x.startsWith(date)).length >= 3) continue
      seen.add(k)
      out.push({ date, text: clean.length > 200 ? clean.slice(0, 197) + '…' : clean, country: page, us: true })
    }
  }
  return out
}
