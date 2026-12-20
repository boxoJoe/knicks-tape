// The Register's intelligence layer: Congress votes and hearings, presidential
// documents, election calendars, prediction markets, conflict coverage,
// earthquakes, severe weather, disasters and travel advisories.
//
// Pure parsing (no DOM), so the same code runs in the browser, the iOS app and
// Node (scripts/snapshot-register.ts). The scheduled GitHub build fetches all
// of it every 10 minutes into register.json; sources that let any web page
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
}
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
  /** Share of worldwide news coverage per conflict, 7 days in 6-hour steps (GDELT). */
  pulse: Record<string, number[]>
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
  { id: 'europe', label: 'Europe', re: /ukrain|russia|kremlin|putin|kyiv|moscow|europe|\beu\b|brussels|britain|\buk\b|london|starmer|france|paris|macron|germany|berlin|italy|spain|poland|hungary|nato|greece|sweden|finland|norway|denmark|greenland|netherlands|belgium|ireland|scotland|romania|serbia|balkan|baltic|belarus|moldova|georgia/i },
  { id: 'mideast', label: 'Middle East', re: /israel|gaza|west bank|palestin|iran|tehran|iraq|syria|lebanon|hezbollah|yemen|houthi|saudi|qatar|uae|emirates|egypt|jordan|turkey|t[uü]rkiye|erdogan|netanyahu|hamas|kurd|oman|kuwait|bahrain/i },
  { id: 'asia', label: 'Asia-Pacific', re: /china|beijing|xi jinping|taiwan|japan|tokyo|korea|pyongyang|seoul|india|modi|pakistan|afghan|taliban|bangladesh|myanmar|thailand|philippines|vietnam|indonesia|malaysia|australia|new zealand|south china sea|hong kong|cambodia|nepal|sri lanka/i },
  { id: 'africa', label: 'Africa', re: /africa|sudan|congo|ethiopia|somalia|nigeria|sahel|mali|niger\b|burkina|kenya|south africa|libya|tunisia|algeria|morocco|ghana|senegal|uganda|rwanda|tanzania|mozambique|zimbabwe|cameroon|chad|eritrea/i },
  { id: 'americas', label: 'Americas', re: /mexico|canada|venezuela|colombia|brazil|argentina|cuba|haiti|panama|chile|peru|ecuador|bolivia|guatemala|honduras|el salvador|nicaragua|caribbean|latin america|ottawa|carney/i },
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
  Turkey: /turkey|t[uü]rkiye|erdogan|ankara/i,
  China: /china|chinese|beijing|xi jinping/i,
  Taiwan: /taiwan|taipei/i,
  Japan: /japan|tokyo/i,
  'South Korea': /south korea|seoul/i,
  'North Korea': /north korea|pyongyang|kim jong/i,
  India: /\bindia|modi|new delhi/i,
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
  Mexico: /mexic/i,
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
  }))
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
  return features.map((f) => ({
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
  for (const line of wikitext.split('\n')) {
    const h = line.match(/^==+\s*([A-Za-z]+)\s*==+/)
    if (h) {
      month = MONTHS.indexOf(h[1])
      day = null
      continue
    }
    if (month < 0) continue
    const m = line.match(/^(\*+)\s*(.*)$/)
    if (!m) continue
    let text = wikiText(m[2])
    const dm = text.match(new RegExp(`^(\\d{1,2})(?:[–-]\\d{1,2})?\\s+(${MONTHS.join('|')})\\s*[:–-]?\\s*`)) ?? text.match(new RegExp(`^(?:${MONTHS.join('|')})\\s+(\\d{1,2})\\s*[:–-]?\\s*`))
    if (dm) {
      day = Number(dm[1])
      text = text.slice(dm[0].length)
    } else if (m[1].length === 1) day = null
    if (!text || text.length < 4) continue
    const date = `${year}-${String(month + 1).padStart(2, '0')}${day ? `-${String(day).padStart(2, '0')}` : ''}`
    out.push({ date, text, country: text.split(/[,:]/)[0].trim() })
  }
  return out
}

// ---------- Story clustering: what every outlet is covering right now ----------
const STOP = new Set('the a an and or of to in on for with at by from as is are was were be been after over into about amid says said will would could new more than that this its his her their they he she it not but who what when where why how vs us u.s. live updates news latest video watch report reports first last week day year years after before during under against between'.split(' '))
const words = (t: string) => new Set(t.toLowerCase().replace(/['’]s\b/g, '').split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)))
export interface Cluster {
  lead: Story
  stories: Story[]
  outlets: string[]
}
export function clusterStories(list: Story[], hours = 12, outletOf: (s: Story) => string): Cluster[] {
  const cutoff = Date.now() - hours * 3600e3
  const recent = list.filter((s) => new Date(s.publishedAt).getTime() > cutoff)
  const groups: { w: Set<string>; stories: Story[] }[] = []
  for (const s of recent) {
    const w = words(s.title)
    if (w.size < 3) continue
    let best: (typeof groups)[number] | null = null
    let bestScore = 0
    for (const g of groups) {
      let shared = 0
      for (const x of w) if (g.w.has(x)) shared++
      const score = shared / Math.min(w.size, g.w.size)
      if (shared >= 3 && score >= 0.34 && score > bestScore) {
        best = g
        bestScore = score
      }
    }
    if (best) {
      best.stories.push(s)
      for (const x of w) best.w.add(x)
    } else groups.push({ w, stories: [s] })
  }
  return groups
    .map((g) => {
      const outlets = [...new Set(g.stories.map(outletOf))]
      const lead = [...g.stories].sort((a, b) => (b.hot ?? 50) - (a.hot ?? 50) || b.publishedAt.localeCompare(a.publishedAt))[0]
      return { lead, stories: g.stories, outlets }
    })
    .filter((c) => c.outlets.length >= 3)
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
