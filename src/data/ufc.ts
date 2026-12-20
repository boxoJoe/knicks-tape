// UFC events, fight cards, results and fighter profiles from ESPN's public data
// API (site.api.espn.com, readable from any web page), plus the official UFC
// rankings parsed from ufc.com at build time. Pure functions, no DOM, so the
// same code runs in the browser, in the iOS app and in Node (the GitHub Action
// that prebuilds ufc.json).
import type { Fetcher } from './adapters.ts'

const API = 'https://site.api.espn.com/apis/site/v2/sports/mma/ufc'
const ATHLETE = 'https://site.api.espn.com/apis/common/v3/sports/mma/ufc/athletes'

// ---------- types ----------
export type FightState = 'pre' | 'in' | 'post'
export interface Corner {
  id: string
  name: string
  short: string
  record: string // "29-8-0" going in
  country?: string
  flag?: string
  winner?: boolean
  scores?: number[] // judges' cards, when it went the distance
}
export interface BoutResult {
  winner: 'a' | 'b' | 'none' // none = draw / no contest / not yet known
  method: string // "KO/TKO", "Submission", "Unanimous decision", ...
  round: number
  time: string
}
export interface Bout {
  id: string
  weight: string // "Lightweight", "W Strawweight", "Catch Weight"
  rounds: number
  start: string // ISO start of this bout's segment
  segment: 'Main card' | 'Prelims' | 'Early prelims' | 'Fight card'
  order: number // 0 = first fight of the night
  main?: boolean // the main event
  coMain?: boolean
  title?: boolean // championship fight (a champion is in it, or a non-main 5-rounder)
  state: FightState
  detail: string // "Scheduled", "R2 3:12", "Final"
  a: Corner
  b: Corner
  result?: BoutResult
}
export interface UfcEvent {
  id: string
  name: string // "UFC 335: Oliveira vs. Lopes"
  short: string // "UFC 335"
  date: string // ISO, first bout
  venue: string
  city: string
  tv: string
  state: FightState
  link: string
  bouts: Bout[] // in running order: early prelims first, main event last
}
export interface Fighter {
  id: string
  name: string
  nickname?: string
  record: string
  ko?: string // "13-2" (KO wins - KO losses)
  sub?: string
  height?: string
  weight?: string
  reach?: string
  stance?: string
  style?: string
  age?: number
  team?: string
  country?: string
  flag?: string
  headshot?: string
  division?: string
  link: string
}
export interface RankEntry {
  rank: number
  name: string
  slug?: string // ufc.com/athlete/<slug>
  move?: string // "+2", "-1", "NEW"
}
export interface RankDivision {
  name: string // "Lightweight", "Men's Pound-for-Pound"
  p4p: boolean
  champion?: RankEntry
  ranks: RankEntry[]
}
export interface Ufc {
  updatedAt: string
  events: UfcEvent[] // recent results and every upcoming event, by date
  fighters: Record<string, Fighter>
  rankings: RankDivision[]
  rankingsAt?: string
}

// ---------- ESPN scoreboard ----------
interface ECompetitor {
  id: string
  order: number
  winner?: boolean
  athlete: { displayName: string; shortName?: string; flag?: { href?: string; alt?: string } }
  records?: { summary: string }[]
  linescores?: { value: number; linescores?: { value: number }[] }[]
}
interface ECompetition {
  id: string
  date: string
  type?: { abbreviation?: string }
  competitors: ECompetitor[]
  status: { period: number; displayClock: string; type: { state: FightState; completed: boolean; detail: string; shortDetail?: string } }
  format?: { regulation?: { periods?: number } }
  broadcast?: string
  broadcasts?: { names: string[] }[]
  details?: { type: { text: string } }[]
}
interface EEvent {
  id: string
  name: string
  shortName: string
  date: string
  status?: { type: { state: FightState } }
  venues?: { fullName: string; address?: { city?: string; state?: string; country?: string } }[]
  links?: { href: string }[]
  competitions: ECompetition[]
}

const corner = (c: ECompetitor): Corner => ({
  id: c.id,
  name: c.athlete.displayName,
  short: c.athlete.shortName ?? c.athlete.displayName,
  record: c.records?.[0]?.summary ?? '',
  country: c.athlete.flag?.alt,
  flag: c.athlete.flag?.href,
  winner: c.winner || undefined,
  scores: c.linescores?.[0]?.linescores?.map((x) => x.value),
})

function decisionType(a?: number[], b?: number[]) {
  if (!a?.length || !b?.length) return 'Decision'
  let wa = 0
  let wb = 0
  a.forEach((x, i) => (x > b[i] ? wa++ : x < b[i] ? wb++ : 0))
  const draws = a.length - wa - wb
  if (wa === a.length || wb === a.length) return 'Unanimous decision'
  if (draws && (wa === 2 || wb === 2)) return 'Majority decision'
  if (wa === wb) return 'Draw'
  return 'Split decision'
}

function resultOf(c: ECompetition, a: Corner, b: Corner): BoutResult | undefined {
  if (!c.status.type.completed) return undefined
  const notes = (c.details ?? []).map((d) => d.type.text).join(' | ')
  let method = ''
  if (/winner kotko|\bko\b|tko/i.test(notes)) method = 'KO/TKO'
  else if (/submission/i.test(notes)) method = 'Submission'
  else if (/decision/i.test(notes)) method = decisionType(a.scores, b.scores)
  else if (/disqualif|\bdq\b/i.test(notes)) method = 'DQ'
  else if (/no contest/i.test(notes)) method = 'No contest'
  else if (/draw/i.test(notes)) method = 'Draw'
  else if (a.scores?.length) method = decisionType(a.scores, b.scores)
  const winner = a.winner ? 'a' : b.winner ? 'b' : 'none'
  if (winner === 'none' && !method) method = 'No winner listed'
  return { winner, method: method || 'Win', round: c.status.period, time: c.status.displayClock }
}

const SEGMENTS: Bout['segment'][] = ['Main card', 'Prelims', 'Early prelims']

export function parseEvent(e: EEvent): UfcEvent {
  const comps = [...e.competitions].sort((x, y) => x.date.localeCompare(y.date))
  const starts = [...new Set(comps.map((c) => c.date))].sort().reverse()
  const bouts: Bout[] = comps.map((c, i) => {
    const [ca, cb] = [...c.competitors].sort((x, y) => x.order - y.order)
    const a = corner(ca)
    const b = corner(cb)
    const seg = starts.length === 1 ? 'Fight card' : SEGMENTS[Math.min(starts.indexOf(c.date), 2)]
    const st = c.status.type
    return {
      id: c.id,
      weight: c.type?.abbreviation ?? '',
      rounds: c.format?.regulation?.periods ?? 3,
      start: c.date,
      segment: seg,
      order: i,
      state: st.state,
      detail: st.state === 'in' ? `R${c.status.period} ${c.status.displayClock}` : st.shortDetail ?? st.detail,
      a,
      b,
      result: resultOf(c, a, b),
    }
  })
  const last = bouts.at(-1)
  if (last) last.main = true
  const co = bouts.at(-2)
  if (co && bouts.length > 2) co.coMain = true
  // A five-rounder that isn't the main event is a title fight.
  for (const bt of bouts) if (bt.rounds === 5 && !bt.main) bt.title = true
  const v = e.venues?.[0] ?? (e.competitions[0] as unknown as { venue?: EEvent['venues'] extends (infer V)[] | undefined ? V : never }).venue
  const where = [v?.address?.city, v?.address?.state ?? v?.address?.country].filter(Boolean).join(', ')
  const tv = [...new Set(e.competitions.flatMap((c) => c.broadcasts?.flatMap((b) => b.names) ?? (c.broadcast ? [c.broadcast] : [])))].join(' · ')
  const states = bouts.map((b) => b.state)
  const state: FightState = states.includes('in') || (states.includes('post') && states.includes('pre')) ? 'in' : states.every((s) => s === 'post') && states.length ? 'post' : e.status?.type.state ?? 'pre'
  return {
    id: e.id,
    name: e.name,
    short: e.shortName || e.name,
    date: bouts[0]?.start ?? e.date,
    venue: v?.fullName ?? '',
    city: where,
    tv,
    state,
    link: e.links?.[0]?.href ?? `https://www.espn.com/mma/fightcenter/_/id/${e.id}/league/ufc`,
    bouts,
  }
}

export const parseScoreboard = (raw: string): UfcEvent[] => ((JSON.parse(raw) as { events?: EEvent[] }).events ?? []).filter((e) => e.competitions?.length).map(parseEvent)

/** The event ESPN considers current: tonight's, or the next one. Small; safe to poll. */
export const fetchCurrent = async (get: Fetcher) => parseScoreboard(await get(`${API}/scoreboard`))
/** Every event in a calendar year (big: about 1.5 MB). */
export const fetchYear = async (get: Fetcher, year: number) => parseScoreboard(await get(`${API}/scoreboard?dates=${year}`))

// ---------- fighter profiles ----------
interface EAthlete {
  id: string
  displayName: string
  nickname?: string
  displayHeight?: string
  displayWeight?: string
  displayReach?: string
  stance?: { text: string }
  displayFightingStyle?: string
  age?: number
  association?: { name: string }
  citizenship?: string
  flag?: { href: string }
  headshot?: { href: string }
  weightClass?: { text: string }
  links?: { href: string }[]
  statsSummary?: { statistics?: { name: string; displayValue: string }[] }
}
export async function fetchFighter(get: Fetcher, id: string): Promise<Fighter> {
  const a = (JSON.parse(await get(`${ATHLETE}/${id}`)) as { athlete: EAthlete }).athlete
  const stat = (n: string) => a.statsSummary?.statistics?.find((s) => s.name === n)?.displayValue
  return {
    id: a.id,
    name: a.displayName,
    nickname: a.nickname || undefined,
    record: stat('wins-losses-draws') ?? '',
    ko: stat('tkos-tkoLosses'),
    sub: stat('submissions-submissionLosses'),
    height: a.displayHeight,
    weight: a.displayWeight,
    reach: a.displayReach,
    stance: a.stance?.text,
    style: a.displayFightingStyle,
    age: a.age,
    team: a.association?.name,
    country: a.citizenship,
    flag: a.flag?.href,
    headshot: a.headshot?.href,
    division: a.weightClass?.text,
    link: a.links?.[0]?.href ?? `https://www.espn.com/mma/fighter/_/id/${a.id}`,
  }
}

// ---------- official rankings (ufc.com/rankings, read at build time) ----------
const strip = (s: string) =>
  s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;|&rsquo;/g, '’')
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Parses ufc.com/rankings. Returns [] if the page layout changes. */
export function parseUfcRankings(html: string): RankDivision[] {
  const out: RankDivision[] = []
  const groups = html.split(/<div class="view-grouping">/).slice(1)
  for (const g of groups) {
    const header = strip(g.match(/<div class="view-grouping-header">([\s\S]*?)<\/div>/)?.[1] ?? '')
    if (!header) continue
    const p4p = /pound.for.pound/i.test(header)
    const name = header.replace(/\s*top rank\s*$/i, '').replace(/pound-for-pound/i, 'Pound-for-Pound')
    const cap = g.match(/<caption>([\s\S]*?)<\/caption>/)?.[1] ?? ''
    const champA = cap.match(/<h5>\s*<a href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/)
    const champion = champA ? { rank: p4p ? 1 : 0, name: strip(champA[2]), slug: champA[1].split('/').pop() } : undefined
    const ranks: RankEntry[] = []
    for (const row of g.match(/<tr[\s\S]*?<\/tr>/g) ?? []) {
      const rk = Number(strip(row.match(/views-field-weight-class-rank"[^>]*>([\s\S]*?)<\/td>/)?.[1] ?? ''))
      const a = row.match(/views-field-title[^>]*>[\s\S]*?<a href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/)
      if (!rk || !a) continue
      const change = strip(row.match(/views-field-weight-class-rank-change[^>]*>([\s\S]*?)<\/td>/)?.[1] ?? '')
      const n = change.match(/(increased|decreased) by (\d+)/i)
      const move = /new/i.test(change) ? 'NEW' : n ? `${n[1].toLowerCase() === 'increased' ? '+' : '-'}${n[2]}` : undefined
      ranks.push({ rank: rk, name: strip(a[2]), slug: a[1].split('/').pop(), move })
    }
    // On the pound-for-pound lists the caption holds #1, not a champion.
    if (p4p && champion && !ranks.some((r) => r.rank === 1)) ranks.unshift(champion)
    // The page can render the same list more than once (e.g. for different screen sizes): keep the first.
    if ((ranks.length || champion) && !out.some((d) => d.name === name)) out.push({ name, p4p, champion: p4p ? undefined : champion, ranks })
  }
  return out
}

// ---------- helpers for the UI ----------
const AFTER = 8 * 3600e3 // an event stays "tonight" for 8 hours after the first bout
export const upcoming = (u: Ufc, now = Date.now()) => u.events.filter((e) => e.state !== 'post' && new Date(e.date).getTime() + AFTER > now)
export const nextEvent = (u: Ufc, now = Date.now()) => u.events.find((e) => e.state === 'in') ?? upcoming(u, now)[0]
export const pastEvents = (u: Ufc) => u.events.filter((e) => e.state === 'post').reverse()
export const lastEvent = (u: Ufc) => pastEvents(u)[0]
export const mainEvent = (e: UfcEvent) => e.bouts.find((b) => b.main) ?? e.bouts.at(-1)
export const isNumbered = (e: UfcEvent) => /^UFC \d+/.test(e.name)
/** Is this event on now (first bout started, within the night)? */
export const isLive = (e: UfcEvent, now = Date.now()) =>
  e.state === 'in' || (e.state !== 'post' && new Date(e.date).getTime() - 15 * 60e3 < now && now < new Date(e.date).getTime() + AFTER)
export const winnerName = (b: Bout) => (b.result?.winner === 'a' ? b.a.name : b.result?.winner === 'b' ? b.b.name : null)
export const resultLine = (b: Bout) => {
  const r = b.result
  if (!r) return ''
  const how = r.method + (/decision|draw/i.test(r.method) ? '' : ` · R${r.round} ${r.time}`)
  return how
}
/** Champions by division name, from the rankings. */
export const champions = (u: Ufc) => u.rankings.filter((d) => !d.p4p && d.champion).map((d) => ({ division: d.name, ...d.champion! }))
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '')
/** Rank badge for a fighter name: "C", "#4", or null. */
export function rankOf(u: Ufc, name: string, weight?: string): string | null {
  const n = norm(name)
  const w = norm(weight ?? '').replace(/^w/, 'womens')
  for (const d of u.rankings) {
    if (d.p4p) continue
    if (w && !norm(d.name).includes(w.replace('womens', '')) ) continue
    if (d.champion && norm(d.champion.name) === n) return 'C'
    const r = d.ranks.find((x) => norm(x.name) === n)
    if (r) return `#${r.rank}`
  }
  return null
}
