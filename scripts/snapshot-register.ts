// The Register's intelligence snapshot: Congress (votes, floor, bills, hearings,
// laws), presidential documents and major rules, election calendars,
// prediction markets, markets and economic readings, earthquakes, severe weather,
// global disasters, travel advisories and Wikipedia's daily current events.
// Writes src/data/register.json. Run by the scheduled GitHub build every 5 minutes.
//   node scripts/snapshot-register.ts
// Optional: FRED_API_KEY (free from fred.stlouisfed.org) fills the economy strip's markets,
// oil, jobs and inflation tiles and the report dates through the St. Louis Fed's API.
// Optional: CONGRESS_API_KEY (free from api.data.gov) adds committee hearings with
// witnesses and testimony, and the bill tracker. Without it a shared demo key is tried.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import {
  ADVISORY_URL, billStage, congressFor, EMPTY_REGISTER, fedCalendarShape, FR_PRESIDENTIAL, FR_RULES, FRED, FRED_API, FRED_RELEASE_API, FRED_RELEASES, FRED_URL, GDACS_URL, mergeMarkets, NWS_URL, parseAdvisories, parseBea, parseBillDetail, parseCongressBills, parseCurrentEvents,
  parseElectionCalendar, parseFederalRegister, parseFedCalendar, parseFloor, parseFred, parseFredJson, parseFredReleases, parseGdacs, parseGovInfo, parseHouseRoll, parseIcs, parseMeeting, parseNws, parsePolymarket, parseQuakes, parseSenateHearings,
  parseSenateVotes, parseTreasury, parseUsElectionDates, POLYMARKET, TREASURY_URL, USGS_URL, usElectionDays, type EconEvent, type Election, type Bill, type BillDetail, type Hearing, type Quote, type RegisterData, type Vote,
} from '../src/data/register.ts'

const OUT = new URL('../src/data/register.json', import.meta.url).pathname
const CACHE = new URL('../.cache/', import.meta.url).pathname
mkdirSync(CACHE, { recursive: true })
const cache = <T,>(name: string, fallback: T): T => {
  try {
    return JSON.parse(readFileSync(CACHE + name, 'utf8')) as T
  } catch {
    return fallback
  }
}
const keep = (name: string, v: unknown) => writeFileSync(CACHE + name, JSON.stringify(v))

const UA = 'TheRegister/0.1 (news monitor; https://github.com/boxoJoe/knicks-tape)'
const get = async (url: string, accept = 'application/json, application/rss+xml, application/xml, */*', ms = 20000) => {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: accept }, signal: AbortSignal.timeout(ms) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.text()
}
const report: string[] = []
const notes: string[] = []
// The last good copy lives in .cache/ (kept between GitHub runs); the committed file is only a seed.
const LAST = CACHE + 'register-last.json'
const prev: RegisterData = { ...EMPTY_REGISTER, ...cache<Partial<RegisterData>>('register-last.json', existsSync(OUT) ? (JSON.parse(readFileSync(OUT, 'utf8')) as RegisterData) : {}) }
async function step<T>(name: string, fn: () => Promise<T>, fallback: T, count = (v: T) => (Array.isArray(v) ? v.length : Object.keys(v as object).length)): Promise<T> {
  try {
    const v = await fn()
    // An empty answer usually means a blocked or changed page: keep the last good copy,
    // except where "nothing right now" is normal (no severe weather, Congress out).
    if (Array.isArray(v) && !v.length && !/weather|floor|hearings/.test(name)) throw new Error('empty')
    report.push(`ok   ${name.padEnd(22)} ${count(v)}`)
    return v
  } catch (e) {
    report.push(`FAIL ${name.padEnd(22)} ${(e as Error).message} (kept last copy)`)
    return fallback
  }
}

const now = new Date()
const year = now.getUTCFullYear()

// ---- House roll calls: find the newest roll number, then read the last 12 ----
async function houseVotes(): Promise<Vote[]> {
  const roll = async (y: number, n: number) => {
    try {
      return parseHouseRoll(await get(`https://clerk.house.gov/evs/${y}/roll${String(n).padStart(3, '0')}.xml`, 'application/xml'), y)
    } catch {
      return null
    }
  }
  let y = year
  const known = cache<{ year: number; max: number }>('register-house.json', { year: y, max: 0 })
  let lo = known.year === y ? known.max : 0
  if (lo === 0 && !(await roll(y, 1))) y = year - 1 // a new year with no votes yet
  if (y !== known.year) lo = 0
  // gallop up, then binary search for the last roll that exists
  let step = 8
  let hi = lo + step
  while (await roll(y, hi)) {
    lo = hi
    step *= 2
    hi = lo + step
    if (hi > 2000) break
  }
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (await roll(y, mid)) lo = mid
    else hi = mid
  }
  keep('register-house.json', { year: y, max: lo })
  const out: Vote[] = []
  for (let n = lo; n > Math.max(0, lo - 12); n--) {
    const v = await roll(y, n)
    if (v) out.push(v)
  }
  return out
}

async function senateVotes(): Promise<Vote[]> {
  for (const y of [year, year - 1]) {
    const { congress, session } = congressFor(y)
    try {
      const list = parseSenateVotes(await get(`https://www.senate.gov/legislative/LIS/roll_call_lists/vote_menu_${congress}_${session}.xml`, 'application/xml'), congress, session, y)
      if (list.length) return list.sort((a, b) => b.num - a.num).slice(0, 15)
    } catch {
      /* try last year's session */
    }
  }
  throw new Error('no Senate votes found')
}

// ---- Committee hearings with witnesses (api.congress.gov), cached by meeting ----
const KEY = process.env.CONGRESS_API_KEY?.trim() || 'DEMO_KEY'
async function committeeMeetings(): Promise<Hearing[]> {
  const { congress } = congressFor(year)
  const seen = cache<Record<string, Hearing | null>>('register-meetings.json', {})
  const out: Hearing[] = []
  let fetched = 0
  for (const chamber of ['house', 'senate']) {
    const raw = await get(`https://api.congress.gov/v3/committee-meeting/${congress}/${chamber}?format=json&limit=25&api_key=${KEY}`)
    const { committeeMeetings = [] } = JSON.parse(raw) as { committeeMeetings?: { eventId: string; url: string; updateDate?: string }[] }
    for (const m of committeeMeetings) {
      const ck = `${m.eventId}@${m.updateDate ?? ''}`
      if (!(ck in seen) && fetched < (KEY === 'DEMO_KEY' ? 6 : 30)) {
        try {
          seen[ck] = parseMeeting(await get(`${m.url.split('?')[0]}?format=json&api_key=${KEY}`))
          fetched++
        } catch {
          continue
        }
      }
      const h = seen[ck]
      if (h) out.push(h)
    }
  }
  // keep the cache small
  keep('register-meetings.json', Object.fromEntries(Object.entries(seen).slice(-300)))
  return out
}

const congressYear = congressFor(year).congress
const [votesH, votesS, floorH, floorS, bills, meetings, senateSched, laws, transcripts, pres, rules] = await Promise.all([
  step('house votes', houseVotes, prev.votes.filter((v) => v.chamber === 'House')),
  step('senate votes', senateVotes, prev.votes.filter((v) => v.chamber === 'Senate')),
  step('house floor', async () => parseFloor(await get('https://www.congress.gov/rss/house-floor-today.xml'), 'House'), prev.floor.filter((f) => f.chamber === 'House')),
  step('senate floor', async () => parseFloor(await get('https://www.congress.gov/rss/senate-floor-today.xml'), 'Senate'), prev.floor.filter((f) => f.chamber === 'Senate')),
  step('bills (congress.gov)', async () => parseCongressBills(await get(`https://api.congress.gov/v3/bill/${congressYear}?format=json&sort=updateDate+desc&limit=150&api_key=${KEY}`)), prev.bills),
  step('committee meetings', committeeMeetings, prev.hearings.filter((h) => h.id.startsWith('cm-'))),
  step('senate hearings', async () => {
    const raw = await get('https://www.senate.gov/general/committee_schedules/hearings.xml', 'application/xml')
    const list = parseSenateHearings(raw)
    // Nothing parsed: say what came back, so an empty schedule (recess) can be told from a changed page.
    if (!list.length) notes.push(`note senate hearings: ${raw.length} bytes, ${(raw.match(/<meeting>/g) ?? []).length} <meeting> tags, starts "${raw.replace(/\s+/g, ' ').slice(0, 160)}"`)
    return list
  }, prev.hearings.filter((h) => h.id.startsWith('sh-'))),
  step('public laws (govinfo)', async () => parseGovInfo(await get('https://www.govinfo.gov/rss/plaw.xml'), 'Public law').slice(0, 20), prev.laws),
  step('hearing transcripts', async () => parseGovInfo(await get('https://www.govinfo.gov/rss/chrg.xml'), 'Hearing transcript').slice(0, 25), prev.transcripts),
  step('presidential docs', async () => parseFederalRegister(await get(FR_PRESIDENTIAL)), prev.docs.filter((d) => !/rule/i.test(d.kind))),
  step('major rules', async () => parseFederalRegister(await get(FR_RULES)), prev.docs.filter((d) => /rule/i.test(d.kind))),
])

const [quakes, alerts, disasters, advisories, markets] = await Promise.all([
  step('earthquakes (USGS)', async () => parseQuakes(await get(USGS_URL)), prev.quakes),
  step('severe weather (NWS)', async () => parseNws(await get(NWS_URL, 'application/geo+json')).slice(0, 80), prev.alerts),
  step('disasters (GDACS)', async () => parseGdacs(await get(GDACS_URL)), prev.disasters),
  step('travel advisories', async () => parseAdvisories(await get(ADVISORY_URL)), prev.advisories),
  step('prediction markets', async () => {
    const lists = []
    for (const t of ['politics', 'geopolitics', 'elections', 'world']) lists.push(...parsePolymarket(await get(POLYMARKET(t)).catch(() => '[]')))
    if (!lists.length) throw new Error('no markets')
    return mergeMarkets(lists).slice(0, 40)
  }, prev.markets),
])

// Wikipedia: the day's current events (today and yesterday, UTC) and the election calendars.
const wiki = (page: string) => get(`https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(page)}&prop=wikitext&format=json&formatversion=2&redirects=1`).then((r) => (JSON.parse(r) as { parse?: { wikitext?: string } }).parse?.wikitext ?? '')
const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const ledger = await step('current events (wiki)', async () => {
  const out = []
  for (const back of [0, 1, 2]) {
    const d = new Date(now.getTime() - back * 864e5)
    const page = `Portal:Current events/${d.getUTCFullYear()} ${M[d.getUTCMonth()]} ${d.getUTCDate()}`
    const items = parseCurrentEvents(await wiki(page).catch(() => ''), d.toISOString().slice(0, 10))
    out.push(...items)
  }
  if (!out.length) throw new Error('no items')
  return out
}, prev.ledger)
const elections = await step('election calendar', async () => {
  const out = []
  for (const y of [year, year + 1]) out.push(...parseElectionCalendar(await wiki(`${y} national electoral calendar`).catch(() => ''), y))
  if (!out.length) throw new Error('no elections parsed')
  const from = new Date(now.getTime() - 14 * 864e5).toISOString().slice(0, 10)
  return out.filter((e) => e.date >= from.slice(0, e.date.length)).slice(0, 120)
}, prev.elections.filter((e) => !e.us))

// United States: Election Day by rule, then dated primaries, specials and runoffs from Wikipedia's election pages.
const usElections = await step('U.S. election dates', async () => {
  const out: Election[] = usElectionDays(year, 3).filter((e) => e.date >= now.toISOString().slice(0, 10)).slice(0, 2)
  const pres = Math.ceil(year / 4) * 4 // the next presidential year
  const pages = [
    ...[year, year + 1].flatMap((y) => [`${y} United States elections`, `${y} United States gubernatorial elections`, `${y} United States House of Representatives elections`, `${y} United States Senate elections`]),
    `${pres} Democratic Party presidential primaries`, `${pres} Republican Party presidential primaries`, `${pres} United States presidential election`,
  ]
  const got: string[] = []
  for (const page of pages) {
    const found = parseUsElectionDates(await wiki(page).catch(() => ''), page.replace(/^\d{4} (United States )?/, '').replace(/^./, (c) => c.toUpperCase()))
    got.push(`${found.length}`)
    out.push(...found)
  }
  notes.push(`note U.S. election pages: ${got.join('/')} dated lines`)
  const seen = new Set<string>()
  return out.sort((a, b) => a.date.localeCompare(b.date)).filter((e) => !seen.has(e.date + e.text.slice(0, 30)) && seen.add(e.date + e.text.slice(0, 30))).slice(0, 80)
}, prev.elections.filter((e) => e.us))

// Economy, from sources published for programs to read: Treasury's yield curve, the St. Louis
// Fed (its API when FRED_API_KEY is set, otherwise its public CSV download), BEA's and the
// Federal Reserve's calendars, and the BLS release calendar. A source that says no is left alone.
const FRED_KEY = process.env.FRED_API_KEY?.trim() ?? ''
// Without a key, the public CSV: asked for one series first, and the rest only if that is allowed.
let csvRefused = false
const fredCsv = async (d: (typeof FRED)[number]) => {
  if (csvRefused) throw new Error('skipped')
  return parseFred(await get(FRED_URL(d.series, from0), 'text/csv, */*', 25000).catch((e) => { csvRefused = true; throw e }), d)
}
const from0 = new Date(now.getTime() - 430 * 864e5).toISOString().slice(0, 10)
const quotes = await step('economy quotes', async () => {
  const errs: string[] = []
  const soft = async <T,>(name: string, p: Promise<T>, empty: T) => p.catch((e) => (errs.push(`${name} ${(e as Error).message}`), empty))
  const from = new Date(now.getTime() - 430 * 864e5).toISOString().slice(0, 10)
  const ym = (d: Date) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`
  const [treasury, f] = await Promise.all([
    soft('Treasury', Promise.all([get(TREASURY_URL(ym(new Date(now.getTime() - 25 * 864e5))), 'application/xml', 25000), get(TREASURY_URL(ym(now)), 'application/xml', 25000).catch(() => '')]).then(parseTreasury), [] as Quote[]),
    (async () => {
      const out: (Quote | null)[] = []
      for (const d of FRED) out.push(await soft(`FRED ${d.series}`, FRED_KEY ? get(FRED_API(d.series, from, FRED_KEY), 'application/json', 25000).then((raw) => parseFredJson(raw, d)) : fredCsv(d), null))
      return out
    })(),
  ])
  const m = new Map<string, Quote>()
  for (const q of f) if (q) m.set(q.id, q)
  for (const q of treasury) m.set(q.id, q) // Treasury's own figure for its own securities
  notes.push(`note economy: Treasury ${treasury.length}, FRED ${f.filter(Boolean).length}/${FRED.length} (${FRED_KEY ? 'API key' : 'no key, public CSV'})${errs.length ? ` (${errs.slice(0, 3).join(', ')})` : ''}`)
  const order = ['spx', 'dow', 'ndq', 'us2', 'us10', 'us30', 'fed', 'wti', 'brent', 'dxy', 'vix', 'unrate', 'cpi']
  return [...m.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
}, prev.quotes ?? [])
const econCalendar = await step('economic calendar', async () => {
  const out: EconEvent[] = []
  const errs: string[] = []
  const head = (raw: string) => `${raw.length} bytes, starts "${raw.replace(/\s+/g, ' ').slice(0, 180)}"`
  if (FRED_KEY) for (const r of FRED_RELEASES) await get(FRED_RELEASE_API(r.id, FRED_KEY)).then((raw) => out.push(...parseFredReleases(raw, r.label).slice(0, 2))).catch((e) => errs.push(`FRED release ${r.id} ${(e as Error).message}`))
  else
    await get('https://www.bls.gov/schedule/news_release/bls.ics', 'text/calendar, */*')
      .then((ics) => out.push(...parseIcs(ics, /employment situation|consumer price index/i).map((e) => ({ ...e, label: e.label.replace(/^Employment Situation.*/i, 'Jobs report').replace(/^Consumer Price Index.*/i, 'Inflation report (CPI)') })).slice(0, 4)))
      .catch((e) => errs.push(`BLS ${(e as Error).message}`))
  await get('https://www.federalreserve.gov/json/calendar.json')
    .then((raw) => {
      const found = parseFedCalendar(raw)
      if (!found.length) errs.push(`Fed 0 meetings: ${fedCalendarShape(raw)}`)
      out.push(...found.slice(0, 3))
    })
    .catch((e) => errs.push(`Fed ${(e as Error).message}`))
  await get('https://apps.bea.gov/API/signup/release_dates.json')
    .then((raw) => {
      const found = parseBea(raw)
      if (!found.length) errs.push(`BEA 0 dates from ${head(raw)}`)
      const seen = new Set(out.map((e) => e.label + e.date.slice(0, 10)))
      out.push(...found.filter((e) => !seen.has(e.label + e.date.slice(0, 10))).slice(0, 4))
    })
    .catch((e) => errs.push(`BEA ${(e as Error).message}`))
  if (errs.length) notes.push(`note economic calendar: ${errs.join(', ')}`)
  if (!out.length) throw new Error('no dates')
  return out.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 14)
}, (prev.econCalendar ?? []).filter((e) => e.date > new Date(now.getTime() - 6 * 3600e3).toISOString()))

// Bill details (summary, sponsors, steps) for the bills that are moving, furthest along first.
// Each is read once and again only when Congress.gov says the bill changed; the shared demo
// key allows few calls, so without CONGRESS_API_KEY only a handful are added per run.
const billCache = cache<Record<string, { updated: string; detail: BillDetail }>>('register-bills.json', {})
{
  const budget = KEY === 'DEMO_KEY' ? 3 : 25
  const want = bills
    .map((b: Bill) => ({ b, stage: billStage(b.latest) }))
    .filter((x) => x.stage >= 1 && x.b.api)
    .sort((x, y) => y.stage - x.stage || y.b.date.localeCompare(x.b.date))
  let read = 0
  let failed = ''
  for (const { b } of want) {
    const hit = billCache[b.id]
    if (hit && hit.updated === (b.updated ?? '')) continue
    if (read >= budget || failed) break
    const q = (path = '', extra = '') => get(`${b.api}${path}?format=json${extra}&api_key=${KEY}`)
    try {
      const main = await q()
      // the rest are extras: a bill with no summary yet is normal
      const [sum, act, cos, com] = await Promise.all([q('/summaries').catch(() => ''), q('/actions', '&limit=40').catch(() => ''), q('/cosponsors', '&limit=100').catch(() => ''), q('/committees').catch(() => '')])
      billCache[b.id] = { updated: b.updated ?? '', detail: parseBillDetail(main, sum, act, cos, com) }
      read++
    } catch (e) {
      failed = (e as Error).message
    }
  }
  for (const b of bills) if (billCache[b.id]) b.detail = billCache[b.id].detail
  // keep the cache to bills still on the list, plus a margin
  const live = new Set(bills.map((b) => b.id))
  keep('register-bills.json', Object.fromEntries(Object.entries(billCache).filter(([id]) => live.has(id)).concat(Object.entries(billCache).filter(([id]) => !live.has(id)).slice(-150))))
  notes.push(`note bill details: ${bills.filter((b) => b.detail).length} of ${want.length} moving bills have details, ${read} read this run (${KEY === 'DEMO_KEY' ? 'shared demo key' : 'own key'})${failed ? `, stopped on ${failed}` : ''}`)
}

const hearings = [...meetings, ...senateSched.filter((s) => !meetings.some((m) => m.chamber === 'Senate' && m.date === s.date && m.committee.includes(s.committee.split(':')[0].replace(/^Committee on (the )?/, ''))))].sort((a, b) => (a.date || '9').localeCompare(b.date || '9'))
const data: RegisterData = {
  updatedAt: new Date().toISOString(),
  votes: [...votesH, ...votesS].sort((a, b) => b.date.localeCompare(a.date)),
  floor: [...floorH, ...floorS],
  bills,
  hearings,
  docs: [...pres, ...rules].sort((a, b) => b.date.localeCompare(a.date)),
  laws,
  transcripts,
  quakes,
  alerts,
  disasters,
  advisories,
  markets,
  elections: [...elections, ...usElections],
  ledger,
  // the conflict lines are computed from the story archive by scripts/register-post.ts
  pulse: prev.pulse,
  quotes,
  econCalendar,
  report: [...report, ...notes],
}
writeFileSync(OUT, JSON.stringify(data))
writeFileSync(LAST, JSON.stringify(data))
console.log([...report, ...notes].join('\n'))
