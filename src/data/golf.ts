// GolfGrip's tour data: schedules, live leaderboards, results, TGL/WTGL
// matches and player profiles from ESPN's public data API
// (site.api.espn.com, readable from any web page), plus the Official World
// Golf Ranking read at build time. Pure functions, no DOM, so the same code
// runs in the browser, in the iOS app and in Node (the GitHub Action that
// prebuilds golf.json).
import type { Fetcher } from './adapters.ts'

const SITE = 'https://site.api.espn.com/apis/site/v2/sports/golf'
const ATHLETE = 'https://site.api.espn.com/apis/common/v3/sports/golf'

// ---------- tours ----------
export type TourId = 'pga' | 'ntw' | 'eur' | 'liv' | 'lpga' | 'champions-tour' | 'tgl' | 'wtgl' | 'mens-olympics-golf' | 'womens-olympics-golf' | 'more' | 'world'
export interface Tour {
  id: TourId
  name: string
  short: string
  color: string
  team?: boolean // TGL / WTGL: team matches, not a 72-hole leaderboard
  points?: string // what the season race is called
}
export const TOURS: Tour[] = [
  { id: 'pga', name: 'PGA Tour', short: 'PGA', color: '#0a3a7a', points: 'FedExCup' },
  { id: 'ntw', name: 'Korn Ferry Tour', short: 'KFT', color: '#00838f', points: 'Korn Ferry points' },
  { id: 'eur', name: 'DP World Tour', short: 'DPW', color: '#0b2545', points: 'Race to Dubai' },
  { id: 'liv', name: 'LIV Golf', short: 'LIV', color: '#111111', points: 'LIV points' },
  { id: 'lpga', name: 'LPGA', short: 'LPGA', color: '#1d4e89', points: 'Race to CME' },
  { id: 'champions-tour', name: 'PGA Tour Champions', short: 'CHMP', color: '#6b4226', points: 'Schwab Cup' },
  { id: 'tgl', name: 'TGL', short: 'TGL', color: '#222', team: true },
  { id: 'wtgl', name: 'WTGL', short: 'WTGL', color: '#4b2a7b', team: true },
  { id: 'mens-olympics-golf', name: 'Olympics (men)', short: 'OLY', color: '#0085c7' },
  { id: 'womens-olympics-golf', name: 'Olympics (women)', short: 'OLYW', color: '#0085c7' },
  // Events ESPN doesn't carry (PNC Championship, Grant Thornton and other specials), read from pgatour.com at build time.
  { id: 'more', name: 'Specials', short: 'Specials', color: '#b8860b' },
  // Every other world-ranking tour (Asian, Sunshine, Australasia, Japan, HotelPlanner, India, China…), from owgr.com at build time.
  { id: 'world', name: 'World tours', short: 'World', color: '#3d6b8a' },
]
export const tourById = (id: string) => TOURS.find((t) => t.id === id) ?? TOURS[0]
/** Tours with a regular stroke-play schedule (team leagues and the Olympics handled separately). */
export const STROKE_TOURS: TourId[] = ['pga', 'ntw', 'eur', 'liv', 'lpga', 'champions-tour']
/** Leaderboard tours: the stroke-play tours plus specials (from pgatour.com, refreshed with each site build). */
export const BOARD_TOURS: TourId[] = [...STROKE_TOURS, 'more', 'world']

// ---------- types ----------
export type GState = 'pre' | 'in' | 'post'
export interface GolfPlayer {
  id: string
  name: string
  flag?: string
  country?: string
  pos: string // "1", "T12", "CUT", "WD"
  sort: number // leaderboard order
  toPar: string // "-8", "E", "+2"
  today?: string // this round, to par
  thru?: string // "F", "12", "1:35 PM" (tee time)
  rounds: (number | null)[] // strokes per round
  earnings?: number
  points?: number
  move?: number // places gained this round
  out?: boolean // missed cut / withdrew / DQ
  amateur?: boolean
}
export interface GolfEvent {
  id: string
  tour: TourId
  name: string
  start: string // ISO
  end: string // ISO
  state: GState
  canceled?: boolean
  detail?: string // "Round 2 - In Progress"
  round?: number
  rounds?: number
  major?: boolean
  purse?: string
  tv?: string
  link: string
  cut?: string // "-4 (68 players)"
  defending?: string
  winner?: { id: string; name: string; toPar: string; flag?: string }
  /** Team events (Ryder, Presidents, Solheim Cups): "USA beats INTL 17-13". */
  teamResult?: string
  /** World tours: which tour(s) run it, e.g. "Sunshine Tour". */
  circuit?: string
}
export interface TeamSide {
  id: string
  name: string
  abbr: string
  color?: string
  logo?: string
  score?: number
  winner?: boolean
}
export interface TeamMatch {
  id: string
  tour: 'tgl' | 'wtgl'
  name: string
  date: string
  state: GState
  detail: string
  tv?: string
  link: string
  playoffs?: boolean
  home: TeamSide
  away: TeamSide
  triples?: [number, number] // [home, away] holes won
  singles?: [number, number]
  overtime?: boolean
}
export interface SeasonRow {
  id: string
  name: string
  flag?: string
  events: number
  wins: number
  top10: number
  cuts: number
  points: number
  earnings: number
}
export interface OwgrRow {
  rank: number
  last?: number
  name: string
  country?: string
  avg: number
  total?: number
  events?: number
}
export interface PlayerProfile {
  id: string
  name: string
  headshot?: string
  flag?: string
  country?: string
  age?: number
  height?: string
  hand?: string
  college?: string
  turnedPro?: number
  birthplace?: string
  link: string
  season: { label: string; value: string; rank?: string }[]
  stats: { label: string; value: string; rank?: string }[]
  splits: { label: string; events: string; cuts: string; top10: string; wins: string; avg: string; money: string }[]
  recent: { id: string; name: string; date: string; pos: string; toPar: string }[]
}
export interface Golf {
  updatedAt: string
  events: GolfEvent[] // every tour's schedule, by start date
  boards: Record<string, GolfPlayer[]> // leaderboards for the current, next and last event on each tour
  matches: TeamMatch[] // TGL and WTGL
  season: Partial<Record<TourId, SeasonRow[]>>
  seasonYear?: Partial<Record<TourId, string>>
  owgr: OwgrRow[] // men: Official World Golf Ranking
  owgrAt?: string
  wwgr: OwgrRow[] // women: Rolex Women's World Golf Rankings
  wwgrAt?: string
  /** Recent full events: full rounds, broadcasts, matches and extended coverage from the channels' newest uploads. */
  fullEvents?: FullEvent[]
}
export interface FullEvent {
  id: string // YouTube video id
  title: string
  sourceId: string // the channel's source (yt-…)
  secs: number // running time
  publishedAt: string // estimated from "3d ago"
}
export const EMPTY_GOLF: Golf = { updatedAt: '', events: [], boards: {}, matches: [], season: {}, owgr: [], wwgr: [] }

// ---------- ESPN shapes (only what we read) ----------
interface EStatus { period?: number; type: { state: GState; name?: string; completed?: boolean; detail?: string; shortDetail?: string; description?: string } }
interface ECompetitor {
  id: string
  sortOrder?: number
  order?: number
  movement?: number
  earnings?: number
  amateur?: boolean
  athlete?: { id?: string; displayName: string; flag?: { href?: string; alt?: string } }
  team?: { id: string; displayName: string; shortDisplayName?: string; abbreviation: string; color?: string; logo?: string }
  homeAway?: 'home' | 'away'
  winner?: boolean
  score?: { value?: number; displayValue?: string } | string
  status?: { displayValue?: string; thru?: number; teeTime?: string; period?: number; detail?: string; position?: { displayName: string }; type?: { state?: GState; name?: string } }
  linescores?: { value?: number; displayValue?: string; period: number; teeTime?: string }[]
  statistics?: { name?: string; value?: number; displayValue?: string }[]
}
interface ECompetition { id: string; date: string; score?: string; notes?: { text?: string }[]; type?: { id: string }; competitors?: ECompetitor[]; status: EStatus; broadcast?: string; broadcasts?: { names: string[] }[] }
interface EEvent {
  id: string
  name: string
  date: string
  endDate?: string
  status?: EStatus
  links?: { href: string }[]
  tournament?: { major?: boolean; numberOfRounds?: number; cutRound?: number; cutScore?: number; cutCount?: number }
  displayPurse?: string
  defendingChampion?: { athlete?: { displayName?: string } }
  season?: { slug?: string }
  competitions: ECompetition[]
}
interface ECal { id?: string; label: string; startDate: string; endDate?: string }

const espnLink = (id: string, tour: TourId) => (tour === 'tgl' || tour === 'wtgl' ? `https://www.espn.com/golf/${tour}/` : `https://www.espn.com/golf/leaderboard/_/tournamentId/${id}`)
const scoreText = (s: ECompetitor['score']) => (typeof s === 'string' ? s : s?.displayValue ?? '')
const parToNum = (s?: string) => (!s || s === 'E' ? 0 : Number(s.replace('+', '')))
const isOut = (pos: string, status?: string) => /cut|wd|dq|mdf|dns/i.test(pos) || /cut|withdr|disq/i.test(status ?? '')

function player(c: ECompetitor, round: number): GolfPlayer {
  const pos = c.status?.position?.displayName ?? ''
  const statusName = c.status?.type?.name ?? ''
  const out = isOut(pos, statusName)
  const ls = c.linescores ?? []
  const rounds = Array.from({ length: Math.max(4, ls.length) }, (_, i) => ls.find((l) => l.period === i + 1)?.value ?? null).map((v) => (v ? v : null))
  const cur = ls.find((l) => l.period === round)
  const thru = c.status?.thru
  const tee = c.status?.teeTime && (!thru || thru === 0) ? new Date(c.status.teeTime).toISOString() : undefined
  const stat = (n: string) => c.statistics?.find((s) => s.name === n)
  return {
    id: c.athlete?.id ?? c.id,
    name: c.athlete?.displayName ?? '',
    flag: c.athlete?.flag?.href,
    country: c.athlete?.flag?.alt,
    pos: out ? (/withdr/i.test(statusName) ? 'WD' : /disq/i.test(statusName) ? 'DQ' : pos || 'CUT') : pos,
    sort: c.sortOrder ?? c.order ?? 999,
    toPar: scoreText(c.score) || 'E',
    today: cur?.displayValue && cur.displayValue !== '-' ? cur.displayValue : undefined,
    thru: thru === 18 ? 'F' : thru ? String(thru) : tee ? `tee:${tee}` : c.status?.displayValue || undefined,
    rounds,
    earnings: c.earnings || undefined,
    points: stat('cupPoints')?.value || undefined,
    move: c.movement || undefined,
    out: out || undefined,
    amateur: c.amateur || undefined,
  }
}

/** A tour event from ESPN's leaderboard endpoint, with its leaderboard. */
export function parseLeaderboard(raw: string, tour: TourId): { event: GolfEvent; board: GolfPlayer[] } | null {
  const j = JSON.parse(raw) as { events?: EEvent[] }
  const e = j.events?.[0]
  if (!e) return null
  // Team cups nest their sessions one level deeper.
  const comp = ((e.competitions ?? []) as (ECompetition | ECompetition[])[]).flat()[0]
  const st = comp?.status ?? e.status
  const round = st?.period ?? 0
  const board = (comp?.competitors ?? [])
    .filter((c) => c.athlete)
    .map((c) => player(c, round))
    .sort((a, b) => a.sort - b.sort)
  const t = e.tournament
  const canceled = /cancel|postpon/i.test(st?.type.name ?? '') || /cancel/i.test(st?.type.description ?? '')
  const lead = board[0]
  const done = st?.type.state === 'post' && !canceled
  const event: GolfEvent = {
    id: e.id,
    tour,
    name: e.name,
    start: new Date(e.date).toISOString(),
    end: new Date(e.endDate ?? e.date).toISOString(),
    state: st?.type.state ?? 'pre',
    canceled: canceled || undefined,
    detail: st?.type.detail,
    round,
    rounds: t?.numberOfRounds,
    major: t?.major || undefined,
    purse: e.displayPurse,
    tv: comp?.broadcasts?.[0]?.names?.join(', ') || comp?.broadcast || undefined,
    link: espnLink(e.id, tour),
    cut: t?.cutRound && t.cutCount ? `${t.cutScore === 0 ? 'E' : (t.cutScore ?? 0) > 0 ? `+${t.cutScore}` : t.cutScore} (${t.cutCount} made it)` : undefined,
    defending: e.defendingChampion?.athlete?.displayName || undefined,
    winner: done && lead && /^1$|^T1$/.test(lead.pos) ? { id: lead.id, name: lead.name, toPar: lead.toPar, flag: lead.flag } : undefined,
    teamResult: comp?.competitors?.some((c) => c.team) ? [comp.score, comp.notes?.[0]?.text].find((x) => x && /\d/.test(x) && x !== e.name) : undefined,
  }
  return { event, board }
}

/** A tour's season schedule from ESPN's scoreboard calendar (names and dates only). */
export function parseCalendar(raw: string, tour: TourId): GolfEvent[] {
  const j = JSON.parse(raw) as { leagues?: { calendar?: ECal[] }[] }
  const now = Date.now()
  return (j.leagues?.[0]?.calendar ?? [])
    .filter((c) => c.id)
    .map((c) => {
      const start = new Date(c.startDate).toISOString()
      const end = new Date(c.endDate ?? c.startDate).toISOString()
      const state: GState = new Date(end).getTime() + 86400e3 < now ? 'post' : new Date(start).getTime() > now ? 'pre' : 'in'
      return { id: c.id!, tour, name: c.label, start, end, state, link: espnLink(c.id!, tour) }
    })
}

/** TGL / WTGL matches from ESPN's scoreboard (competition type 1 = match, 2 = triples, 3 = singles, 6 = overtime). */
export function parseTeamMatches(raw: string, tour: 'tgl' | 'wtgl'): TeamMatch[] {
  const j = JSON.parse(raw) as { events?: EEvent[] }
  return (j.events ?? []).map((e) => {
    const comps = e.competitions ?? []
    const main = comps.find((c) => c.type?.id === '1') ?? comps[0]
    const side = (h: 'home' | 'away'): TeamSide => {
      const c = main.competitors?.find((x) => x.homeAway === h) ?? main.competitors?.[h === 'home' ? 0 : 1]
      const s = Number(scoreText(c?.score))
      return {
        id: c?.team?.id ?? '',
        name: c?.team?.shortDisplayName ?? c?.team?.displayName ?? '',
        abbr: c?.team?.abbreviation ?? '',
        color: c?.team?.color ? `#${c.team.color}` : undefined,
        logo: c?.team?.logo || undefined,
        score: Number.isFinite(s) ? s : undefined,
        winner: c?.winner || undefined,
      }
    }
    const home = side('home')
    const away = side('away')
    const sum = (type: string): [number, number] | undefined => {
      const list = comps.filter((c) => c.type?.id === type)
      if (!list.length) return undefined
      const pts = (c: ECompetition, id: string) => Number(scoreText(c.competitors?.find((x) => x.team?.id === id)?.score)) || 0
      return [list.reduce((n, c) => n + pts(c, home.id), 0), list.reduce((n, c) => n + pts(c, away.id), 0)]
    }
    const st = main.status
    return {
      id: e.id,
      tour,
      name: e.name,
      date: new Date(e.date).toISOString(),
      state: st.type.state,
      detail: st.type.state === 'pre' ? '' : st.type.shortDetail ?? st.type.detail ?? '',
      tv: main.broadcasts?.[0]?.names?.join(', ') || main.broadcast || undefined,
      link: espnLink(e.id, tour),
      playoffs: e.season?.slug === 'post-season' || undefined,
      home,
      away,
      triples: sum('2'),
      singles: sum('3'),
      overtime: comps.some((c) => c.type?.id === '6') || undefined,
    }
  })
}

/** Win/loss table for a team league. A regulation win = 2 points, an overtime loss = 1. */
export function teamTable(matches: TeamMatch[], tour: 'tgl' | 'wtgl') {
  const t = new Map<string, { abbr: string; name: string; color?: string; logo?: string; w: number; l: number; otl: number; pts: number; holes: number }>()
  for (const m of matches.filter((x) => x.tour === tour && x.state === 'post' && !x.playoffs)) {
    for (const [me, them] of [
      [m.home, m.away],
      [m.away, m.home],
    ]) {
      const r = t.get(me.id) ?? { abbr: me.abbr, name: me.name, color: me.color, logo: me.logo, w: 0, l: 0, otl: 0, pts: 0, holes: 0 }
      if (me.winner) {
        r.w++
        r.pts += 2
      } else if (them.winner) {
        if (m.overtime) {
          r.otl++
          r.pts += 1
        } else r.l++
      }
      r.holes += (me.score ?? 0) - (them.score ?? 0)
      t.set(me.id, r)
    }
  }
  return [...t.values()].sort((a, b) => b.pts - a.pts || b.holes - a.holes)
}

// ---------- fetchers ----------
export async function fetchCalendar(get: Fetcher, tour: TourId, year?: number) {
  return parseCalendar(await get(`${SITE}/${tour}/scoreboard${year ? `?dates=${year}` : ''}`), tour)
}
export async function fetchLeaderboard(get: Fetcher, tour: TourId, eventId?: string) {
  return parseLeaderboard(await get(`${SITE}/leaderboard?league=${tour}${eventId ? `&event=${eventId}` : ''}`), tour)
}
export async function fetchMatches(get: Fetcher, tour: 'tgl' | 'wtgl', from: string, to: string) {
  return parseTeamMatches(await get(`${SITE}/${tour}/scoreboard?dates=${from}-${to}&limit=200`), tour)
}
export async function fetchCurrentMatches(get: Fetcher, tour: 'tgl' | 'wtgl') {
  return parseTeamMatches(await get(`${SITE}/${tour}/scoreboard`), tour)
}

interface EStat { displayName?: string; shortDisplayName?: string; displayValue?: string; rankDisplayValue?: string }
/** Player card: bio, season ranks, splits (majors / tour) and recent finishes. */
export async function fetchPlayer(get: Fetcher, id: string, tour: TourId = 'pga'): Promise<PlayerProfile> {
  const league = tour === 'tgl' || tour === 'wtgl' || tour.includes('olympics') ? 'pga' : tour
  const [bio, ov] = await Promise.all([get(`${ATHLETE}/${league}/athletes/${id}`), get(`${ATHLETE}/${league}/athletes/${id}/overview`).catch(() => '{}')])
  const a = (JSON.parse(bio) as { athlete: Record<string, unknown> }).athlete as {
    id: string
    displayName: string
    headshot?: { href?: string }
    flag?: { href?: string; alt?: string }
    citizenship?: string
    age?: number
    displayHeight?: string
    hand?: { displayValue?: string }
    college?: { name?: string }
    turnedPro?: number
    displayBirthPlace?: string
    links?: { href: string; rel: string[] }[]
    statsSummary?: { statistics?: EStat[] }
  }
  const o = JSON.parse(ov) as {
    statistics?: { labels?: string[]; splits?: { displayName: string; stats: string[] }[] }
    seasonRankings?: { categories?: EStat[] }
    recentTournaments?: { eventsStats?: { id: string; name: string; date: string; competitions?: { competitors?: { score?: { displayValue?: string }; status?: { position?: { displayName?: string } } }[] }[] }[] }[]
  }
  const st = (s: EStat) => ({ label: s.shortDisplayName ?? s.displayName ?? '', value: s.displayValue ?? '', rank: s.rankDisplayValue })
  return {
    id: a.id,
    name: a.displayName,
    headshot: a.headshot?.href,
    flag: a.flag?.href,
    country: a.flag?.alt ?? a.citizenship,
    age: a.age,
    height: a.displayHeight,
    hand: a.hand?.displayValue,
    college: a.college?.name,
    turnedPro: a.turnedPro,
    birthplace: a.displayBirthPlace?.trim() || undefined,
    link: a.links?.find((l) => l.rel.includes('playercard'))?.href ?? `https://www.espn.com/golf/player/_/id/${id}`,
    season: (a.statsSummary?.statistics ?? []).map(st),
    stats: (o.seasonRankings?.categories ?? []).map(st),
    splits: (o.statistics?.splits ?? []).map((s) => ({ label: s.displayName, events: s.stats[0], cuts: s.stats[1], top10: s.stats[2], wins: s.stats[3], avg: s.stats[4], money: s.stats[5] })),
    recent: (o.recentTournaments ?? []).flatMap((t) =>
      (t.eventsStats ?? []).map((e) => {
        const c = e.competitions?.[0]?.competitors?.[0]
        return { id: e.id, name: e.name, date: e.date, pos: c?.status?.position?.displayName ?? '', toPar: c?.score?.displayValue ?? '' }
      }),
    ),
  }
}

/** Any list of { rank, player name, points } inside a JSON blob (owgr.com's API or its page data). */
function findRankList(o: unknown, depth = 0): OwgrRow[] {
  if (!o || typeof o !== 'object' || depth > 8) return []
  if (Array.isArray(o)) {
    const rows = o
      .map((r) => {
        if (!r || typeof r !== 'object') return null
        const x = r as Record<string, unknown>
        const pl = (x.player ?? x.Player ?? {}) as Record<string, unknown>
        const name = String(pl.fullName ?? x.fullName ?? x.playerName ?? x.name ?? [pl.firstName, pl.lastName].filter(Boolean).join(' ') ?? '').trim()
        const rank = Number(x.rank ?? x.Rank ?? x.thisWeekRank)
        const country = (pl.country as { name?: string } | undefined)?.name ?? (x.country as { name?: string } | undefined)?.name ?? (typeof x.country === 'string' ? x.country : undefined)
        const avg = Number(x.pointsAverage ?? x.averagePoints ?? x.avgPoints ?? x.average ?? 0)
        return name && rank ? { rank, last: Number(x.lastWeekRank ?? x.previousRank) || undefined, name, country, avg, total: Number(x.pointsTotal ?? x.totalPoints) || undefined, events: Number(x.eventsPlayedActual ?? x.eventsPlayed ?? x.events) || undefined } : null
      })
      .filter(Boolean) as OwgrRow[]
    if (rows.length >= 20) return rows
    for (const v of o) {
      const r = findRankList(v, depth + 1)
      if (r.length) return r
    }
    return []
  }
  for (const v of Object.values(o)) {
    const r = findRankList(v, depth + 1)
    if (r.length) return r
  }
  return []
}

/** Men's Official World Golf Ranking: owgr.com's data API, else the data inside its ranking page. Build time only. */
export async function fetchOwgr(get: Fetcher, size = 200): Promise<OwgrRow[]> {
  try {
    const r = findRankList(JSON.parse(await get(`https://apiweb.owgr.com/api/owgr/rankings/getRankings?regionId=0&pageSize=${size}&pageNumber=1&countryId=0&sortString=Rank+ASC`)))
    if (r.length >= 50) return r.slice(0, size)
  } catch {
    /* try the page */
  }
  const html = await get('https://www.owgr.com/current-world-ranking')
  const data = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1]
  return data ? findRankList(JSON.parse(data)).slice(0, size) : parseRankTable(html, /\/playerprofile\/|\/player\//).slice(0, size)
}

const cellText = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, ' ').trim()
/** A ranking HTML table: rank, (move), country, player link, average, total, events. */
export function parseRankTable(html: string, playerLink: RegExp): OwgrRow[] {
  const rows: OwgrRow[] = []
  for (const tr of html.match(/<tr[\s\S]*?<\/tr>/gi) ?? []) {
    const link = tr.match(new RegExp(`<a[^>]+href="[^"]*(?:${playerLink.source})[^"]*"[^>]*>([\\s\\S]*?)<\\/a>`, 'i'))
    if (!link) continue
    const name = cellText(link[1])
    const cells = (tr.match(/<td[\s\S]*?<\/td>/gi) ?? []).map(cellText)
    const rank = Number(cells.find((c) => /^T?\d+$/.test(c))?.replace('T', ''))
    const dec = cells.filter((c) => /^\d+\.\d+$/.test(c)).map(Number)
    const ints = cells.filter((c) => /^\d+$/.test(c)).map(Number)
    const country = cells.find((c) => /^[A-Z]{3}$/.test(c)) ?? tr.match(/alt="([A-Z]{3})"/)?.[1]
    if (name && rank && dec.length) rows.push({ rank, name, country, avg: dec[0], total: dec[1], events: ints.length > 1 ? ints.at(-1) : undefined })
  }
  return rows.sort((a, b) => a.rank - b.rank)
}

/** Women's world ranking (Rolex Rankings), parsed from rolexrankings.com. Build time only. */
export async function fetchWomensRanking(get: Fetcher): Promise<OwgrRow[]> {
  const html = await get('https://www.rolexrankings.com/rankings')
  const rows = parseRankTable(html, /\/players\/\d+/)
  if (rows.length) return rows
  const data = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1]
  return data ? findRankList(JSON.parse(data)) : []
}

// ---------- season race from finished leaderboards ----------
export interface ResultRow { id: string; name: string; flag?: string; pos: string; points?: number; earnings?: number; out?: boolean }
export function seasonTable(results: ResultRow[][]): SeasonRow[] {
  const m = new Map<string, SeasonRow>()
  for (const ev of results)
    for (const r of ev) {
      const row = m.get(r.id) ?? { id: r.id, name: r.name, flag: r.flag, events: 0, wins: 0, top10: 0, cuts: 0, points: 0, earnings: 0 }
      const n = Number(r.pos.replace('T', ''))
      row.events++
      if (!r.out) row.cuts++
      if (n === 1) row.wins++
      if (n && n <= 10) row.top10++
      row.points += r.points ?? 0
      row.earnings += r.earnings ?? 0
      m.set(r.id, row)
    }
  return [...m.values()].sort((a, b) => b.points - a.points || b.earnings - a.earnings || b.wins - a.wins || b.top10 - a.top10 || b.cuts - a.cuts).slice(0, 150)
}

// ---------- helpers for the screens ----------
const byStart = (a: GolfEvent, b: GolfEvent) => a.start.localeCompare(b.start)
export const tourEvents = (g: Golf, tour: TourId) => g.events.filter((e) => e.tour === tour).sort(byStart)
/** The event on now, else this week's, else the last result (off-season), else the next one. */
export function featured(g: Golf, tour: TourId): GolfEvent | undefined {
  const list = tourEvents(g, tour).filter((e) => !e.canceled)
  const next = list.find((e) => e.state === 'pre')
  const soon = next && new Date(next.start).getTime() - Date.now() < 6 * 864e5 ? next : undefined
  return list.find((e) => e.state === 'in') ?? soon ?? list.filter((e) => e.state === 'post').at(-1) ?? next
}
export const lastResult = (g: Golf, tour: TourId) => tourEvents(g, tour).filter((e) => e.state === 'post' && !e.canceled && !/q-school|qualifying/i.test(e.name)).at(-1)
export const liveEvents = (g: Golf) => g.events.filter((e) => e.state === 'in')
export const isLive = (e?: GolfEvent) => e?.state === 'in'

const MAJOR = /^(masters tournament|pga championship|u\.?s\.? open|the open|the open championship|chevron championship|kpmg women'?s pga|u\.?s\.? women'?s open|amundi evian|the evian|aig women'?s open|women'?s british open)/i
const TEAM_CUP = /ryder cup|presidents cup|solheim cup|international crown|team cup|zurich classic/i
const FLAGSHIP = /players championship|tour championship|dp world tour championship|hero world challenge|cme group tour championship|genesis|memorial|arnold palmer|scottish open|bmw pga championship|dubai desert classic|abu dhabi|australian open|irish open|nedbank|wm phoenix|grant thornton|olymp/i
export type BigKind = 'major' | 'team' | 'olympics' | 'flagship' | 'elite'
/** Majors, the team cups, the Olympics, flagship events and fields with 10+ of the world's top 50. */
export function bigKind(e: GolfEvent, g?: Golf, top50?: Set<string>): BigKind | null {
  if (e.tour.includes('olympics')) return 'olympics'
  if (e.major || MAJOR.test(e.name)) return 'major'
  if (TEAM_CUP.test(e.name) && !/zurich/i.test(e.name)) return 'team'
  if (FLAGSHIP.test(e.name) && e.tour !== 'champions-tour') return 'flagship'
  if (g && top50?.size) {
    const field = g.boards[e.id]
    if (field && field.filter((p) => top50.has(norm(p.name))).length >= 10) return 'elite'
  }
  return null
}
/** Name key that matches "Scottie Scheffler", "SCHEFFLER, Scottie" and accents alike. */
export const norm = (n: string) =>
  n
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean)
    .sort()
    .join('')
/** Names of the top 50: the world ranking when it loaded, else the PGA Tour points list. */
export function top50(g: Golf): Set<string> {
  const men = g.owgr.length ? g.owgr.slice(0, 50).map((r) => r.name) : (g.season.pga ?? []).slice(0, 50).map((r) => r.name)
  const women = g.wwgr?.length ? g.wwgr.slice(0, 50).map((r) => r.name) : (g.season.lpga ?? []).slice(0, 50).map((r) => r.name)
  return new Set([...men, ...women].map(norm))
}
export const worldRank = (g: Golf, name: string) => {
  const k = norm(name)
  return g.owgr.find((r) => norm(r.name) === k)?.rank ?? g.wwgr?.find((r) => norm(r.name) === k)?.rank
}
export const parValue = parToNum
export const money = (n?: number) => (n ? `$${n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 1 : 2) + 'M' : Math.round(n / 1e3) + 'K'}` : '')

// ---------- pgatour.com: specials ESPN leaves out (PNC Championship, Grant Thornton…) ----------
interface PtPlayer { id: string; player?: { displayName?: string; country?: string; amateur?: boolean }; scoringData?: { position?: string; total?: string; score?: string; thru?: string; rounds?: { value?: number }[]; playerState?: string; movementAmount?: string; movementDirection?: string } }
interface PtTournament { tournamentId?: string; id?: string; tournamentName?: string; tournamentStatus?: string; displayDate?: string; roundDisplay?: string; roundStatusDisplay?: string; currentRound?: number; tournamentLocation?: string }
const PT_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
/** "Dec 19 - 20, 2026" or "Dec 31 - Jan 2, 2027" → start and end dates (noon UTC). */
export function ptDates(text: string): { start: string; end: string } | null {
  const m = text.match(/([A-Za-z]{3})\w* (\d+)\s*-\s*(?:([A-Za-z]{3})\w* )?(\d+),?\s*(\d{4})/)
  if (!m) return null
  const mo = (x: string) => PT_MONTHS.indexOf(x.toLowerCase())
  const y = Number(m[5])
  const m1 = mo(m[1])
  const m2 = m[3] ? mo(m[3]) : m1
  const end = new Date(Date.UTC(y, m2, Number(m[4]), 12))
  const start = new Date(Date.UTC(m2 < m1 ? y - 1 : y, m1, Number(m[2]), 12))
  return { start: start.toISOString(), end: end.toISOString() }
}
/** The event pgatour.com's leaderboard page shows right now, with its board. */
export function parsePgatourLeaderboard(html: string): { event: GolfEvent; board: GolfPlayer[] } | null {
  const raw = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/)?.[1]
  if (!raw) return null
  const queries = (JSON.parse(raw) as { props?: { pageProps?: { dehydratedState?: { queries?: { queryKey: unknown[]; state: { data: unknown } }[] } } } }).props?.pageProps?.dehydratedState?.queries ?? []
  const data = (key: string) => queries.filter((q) => q.queryKey[0] === key).map((q) => q.state.data)
  const lb = data('leaderboard')[0] as { tournamentId: string; tournamentStatus?: string; players?: PtPlayer[]; rounds?: unknown[] } | undefined
  if (!lb?.players?.length) return null
  const t = (data('tournament') as PtTournament[]).find((x) => x.tournamentId === lb.tournamentId)
  const listed = ((data('tournaments')[0] as PtTournament[] | undefined) ?? []).find((x) => x.tournamentName === t?.tournamentName)
  const dates = ptDates(listed?.displayDate ?? '')
  if (!t?.tournamentName || !dates) return null
  const status = t.tournamentStatus ?? lb.tournamentStatus
  const state: GState = status === 'COMPLETED' ? 'post' : status === 'IN_PROGRESS' ? 'in' : 'pre'
  const rounds = lb.rounds?.length ?? 4
  const board: GolfPlayer[] = lb.players
    .filter((p) => p.player?.displayName)
    .map((p, i) => {
      const sd = p.scoringData ?? {}
      const pos = sd.position && sd.position !== '-' ? sd.position : ''
      const move = Number(sd.movementAmount)
      return {
        id: `pt${p.id}`,
        name: p.player!.displayName!,
        country: p.player?.country,
        pos,
        sort: i,
        toPar: sd.total && sd.total !== '-' ? sd.total : 'E',
        today: sd.score && sd.score !== '-' ? sd.score : undefined,
        thru: sd.thru || undefined,
        rounds: Array.from({ length: rounds }, (_, r) => sd.rounds?.[r]?.value || null),
        move: Number.isFinite(move) && move ? (sd.movementDirection === 'DOWN' ? -move : move) : undefined,
        out: /CUT|WD|DQ|MDF/i.test(pos) || undefined,
        amateur: p.player?.amateur || undefined,
      }
    })
  const winner = state === 'post' && board[0] ? { id: board[0].id, name: board[0].name, toPar: board[0].toPar } : undefined
  return {
    event: {
      id: `pt-${lb.tournamentId}`,
      tour: 'more',
      name: t.tournamentName,
      ...dates,
      state,
      detail: state === 'in' ? `${t.roundDisplay ?? ''} · updates every 20 min`.replace(/^ · /, '') : undefined,
      round: t.currentRound,
      rounds,
      link: `https://www.pgatour.com/leaderboard`,
      winner,
    },
    board,
  }
}

// ---------- owgr.com: every other world-ranking tour ----------
interface OwTour { code: string; name: string }
interface OwResult { player?: { id?: number; fullName?: string; country?: { code2?: string; name?: string }; isAmateur?: boolean }; finishPosition?: number | null; nonFinishingState?: string; resultScores?: { roundNumber: number; score: number }[] }
interface OwEvent { id: number; name?: string; eventName?: string; startDate: string; endDate: string; tours?: OwTour[]; winners?: OwResult[]; results?: OwResult[]; scheduledRoundsCount?: number }
/** Tours whose events GolfGrip already has from ESPN (PGA Tour, DP World, Korn Ferry, LIV, the majors). */
const OW_ON_ESPN = new Set(['PGAT', 'DPWT', 'KFT', 'LIV', 'Maj', 'Open', 'USO', 'PGAC', 'Mast'])
const owDay = (d: string) => `${d.slice(0, 10)}T12:00:00.000Z`
const owName = (r?: OwResult) => r?.player?.fullName?.trim() ?? ''
export function parseOwgrEvents(list: OwEvent[], now = Date.now()): GolfEvent[] {
  return list
    .map((e) => ({ ...e, name: (e.name ?? e.eventName ?? '').trim() }))
    .filter((e) => e.id && e.name && e.startDate && !(e.tours ?? []).some((t) => OW_ON_ESPN.has(t.code)))
    .map((e) => {
      const start = owDay(e.startDate)
      const end = owDay(e.endDate ?? e.startDate)
      const state: GState = new Date(end).getTime() + 30 * 3600e3 < now ? 'post' : new Date(start).getTime() - 12 * 3600e3 > now ? 'pre' : 'in'
      const w = e.winners?.[0]
      return {
        id: `ow-${e.id}`,
        tour: 'world' as TourId,
        name: e.name,
        start,
        end,
        state: w ? 'post' : state,
        rounds: e.scheduledRoundsCount || undefined,
        circuit: (e.tours ?? []).map((t) => t.name).join(' / ') || undefined,
        link: `https://www.owgr.com/events/${e.id}`,
        winner: w && owName(w) ? { id: `ow${w.player?.id ?? ''}`, name: owName(w), toPar: '', flag: undefined } : undefined,
      }
    })
}
/** Final results for a world-tour event (owgr.com publishes them once the event is ranked). */
export function parseOwgrResults(ev: OwEvent): GolfPlayer[] {
  const rows = (ev.results ?? []).filter((r) => owName(r))
  const tot = (r: OwResult) => (r.resultScores ?? []).reduce((n, x) => n + (x.score || 0), 0)
  const fin = rows.filter((r) => r.finishPosition).sort((a, b) => (a.finishPosition ?? 0) - (b.finishPosition ?? 0))
  const out = rows.filter((r) => !r.finishPosition)
  const n = Math.max(ev.scheduledRoundsCount ?? 4, ...rows.map((r) => r.resultScores?.length ?? 0))
  const lead = fin[0] ? tot(fin[0]) : 0
  return [...fin, ...out].map((r, i) => {
    const p = r.finishPosition
    const tied = p != null && fin.filter((x) => x.finishPosition === p).length > 1
    const t = tot(r)
    return {
      id: `ow${r.player?.id ?? i}`,
      name: owName(r),
      country: r.player?.country?.name,
      pos: p != null ? `${tied ? 'T' : ''}${p}` : r.nonFinishingState || 'CUT',
      sort: i,
      // owgr.com gives strokes, not par: show shots behind the winner.
      toPar: p != null && lead ? (t === lead ? 'Won' : `+${t - lead}`) : '',
      thru: 'F',
      rounds: Array.from({ length: n }, (_, k) => r.resultScores?.find((x) => x.roundNumber === k + 1)?.score || null),
      out: p == null || undefined,
      amateur: r.player?.isAmateur || undefined,
    }
  })
}
