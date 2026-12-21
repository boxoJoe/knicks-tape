// The Snap: the whole NFL from ESPN's public data API (site.api.espn.com, JSON,
// readable from any web page). Built on Royal Blue's parsers (nfl.ts), widened
// from one team to all 32. Pure functions, no DOM: the same code runs in the
// browser, the iOS app and Node (the GitHub build that writes snap.json).
//
// What the build prebuilds (snap.json): standings, this week's scoreboard, the
// season calendar, league leaders, all 32 teams' season stats (for ranks), the
// league injury report and the league's transactions. What the app fetches on
// its own when it's needed: any week's scoreboard, a game's full gamecast
// (refreshed every 15 seconds while it's on), and a team's schedule, roster,
// depth chart and player stats.
import type { Fetcher } from './adapters.ts'
import { flattenTeamStats, parseDepth, parseGame, parseInjuries, parseLeaders, parseRoster, parseScoreboard, parseStandings, injuryRank, type DepthUnit, type GameDetail, type Injury, type LeaderCat, type LeagueTeam, type RosterPlayer, type ScoreWeek, type StandTeam } from './nfl.ts'
import { TEAMS } from './snap-teams.ts'

const API = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl'
const STAND = 'https://site.api.espn.com/apis/v2/sports/football/nfl/standings?level=3'
const LEADERS = 'https://site.api.espn.com/apis/site/v3/sports/football/nfl/leaders'

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface WeekRef {
  seasonType: number // 1 pre, 2 regular, 3 post
  week: number
  label: string // "Week 16", "Wild Card"
  detail?: string // "Dec 23-29"
  start: string
  end: string
}
export interface LeagueLeader {
  id: string
  name: string
  team: string // abbr
  pos: string
  value: string
  headshot?: string
}
export interface LeagueLeaderCat {
  key: string
  label: string
  players: LeagueLeader[]
}
export interface SnapMove {
  date: string
  team: string // abbr
  text: string
}
export interface SnapData {
  updatedAt: string
  season: number
  standings: StandTeam[]
  week: ScoreWeek | null
  calendar: WeekRef[]
  leaders: LeagueLeaderCat[]
  league: LeagueTeam[]
  leagueAt?: string
  injuries: Record<string, Injury[]> // by team abbr
  moves: SnapMove[]
}
export const EMPTY_SNAP: SnapData = { updatedAt: '', season: 0, standings: [], week: null, calendar: [], leaders: [], league: [], injuries: {}, moves: [] }

/** One team, fetched when its page is opened. */
export interface TeamGame {
  id: string
  week: number
  weekText: string
  seasonType: number
  date: string
  opp: string // abbr
  home: boolean
  tv: string
  state: 'pre' | 'in' | 'post'
  detail: string
  us?: number
  them?: number
}
export interface TeamPage {
  at: string
  abbr: string
  schedule: TeamGame[]
  bye?: number
  roster: RosterPlayer[]
  coach?: string
  depth: DepthUnit[]
  leaders: LeaderCat[]
}

const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/,/g, ''))
  return Number.isFinite(n) ? n : 0
}
const json = async (get: Fetcher, url: string) => JSON.parse(await get(url))

export function parseCalendar(j: any): WeekRef[] {
  const out: WeekRef[] = []
  for (const s of j?.leagues?.[0]?.calendar ?? []) {
    const st = Number(s.value)
    if (st !== 2 && st !== 3) continue // regular season and playoffs
    for (const e of s.entries ?? []) out.push({ seasonType: st, week: Number(e.value), label: e.label, detail: e.detail, start: e.startDate, end: e.endDate })
  }
  return out
}

export function parseLeagueLeaders(j: any): LeagueLeaderCat[] {
  const KEEP: Record<string, string> = {
    passingYards: 'Passing yards',
    passingTouchdowns: 'Passing TDs',
    quarterbackRating: 'Passer rating',
    rushingYards: 'Rushing yards',
    rushingTouchdowns: 'Rushing TDs',
    receivingYards: 'Receiving yards',
    receptions: 'Receptions',
    receivingTouchdowns: 'Receiving TDs',
    totalTouchdowns: 'Total TDs',
    sacks: 'Sacks',
    totalTackles: 'Tackles',
    interceptions: 'Interceptions',
    passesDefended: 'Passes defended',
    totalPoints: 'Points',
  }
  const cats = j?.leaders?.categories ?? []
  return Object.keys(KEEP)
    .map((k) => cats.find((c: any) => c.name === k))
    .filter(Boolean)
    .map((c: any) => ({
      key: c.name,
      label: KEEP[c.name],
      players: (c.leaders ?? []).slice(0, 10).map((l: any) => ({
        id: String(l.athlete?.id ?? ''),
        name: l.athlete?.displayName ?? '',
        team: l.team?.abbreviation ?? '',
        pos: l.athlete?.position?.abbreviation ?? '',
        value: l.displayValue ?? '',
        headshot: l.athlete?.headshot?.href,
      })),
    }))
}

/** The league injury report, slimmed down: by team abbr, worst status first. */
export function parseLeagueReport(j: any): Record<string, Injury[]> {
  const out: Record<string, Injury[]> = {}
  for (const t of j?.injuries ?? []) {
    const abbr = t.injuries?.find((i: any) => i.athlete?.team?.abbreviation)?.athlete?.team?.abbreviation ?? TEAMS.find((x) => x.id === String(t.id))?.abbr
    if (!abbr) continue
    out[abbr] = parseInjuries(t.injuries)
      .filter((i) => i.name && i.status && !/^active$/i.test(i.status))
      .map((i) => ({ ...i, date: undefined, note: i.note?.slice(0, 160) }))
      .sort((a, b) => injuryRank(a.status) - injuryRank(b.status))
  }
  return out
}

export function parseLeagueMoves(j: any): SnapMove[] {
  return (j?.transactions ?? []).map((t: any) => ({ date: t.date, team: t.team?.abbreviation ?? '', text: t.description ?? '' })).filter((m: SnapMove) => m.text)
}

export function parseTeamSchedule(j: any, teamId: string): TeamGame[] {
  return (j?.events ?? []).map((e: any) => {
    const c = e.competitions?.[0] ?? {}
    const me = c.competitors?.find((x: any) => String(x.team?.id) === teamId) ?? c.competitors?.[0]
    const op = c.competitors?.find((x: any) => x !== me) ?? {}
    const state = c.status?.type?.state === 'in' ? 'in' : c.status?.type?.state === 'post' ? 'post' : 'pre'
    const sc = (s: any) => (s === undefined || s === null ? undefined : typeof s === 'object' ? num(s.value ?? s.displayValue) : num(s))
    return {
      id: String(e.id),
      week: e.week?.number ?? 0,
      weekText: e.week?.text ?? '',
      seasonType: Number(e.seasonType?.type ?? 2),
      date: e.date,
      opp: op.team?.abbreviation ?? '',
      home: me?.homeAway === 'home',
      tv: [...new Set((c.broadcasts ?? []).flatMap((b: any) => b?.media?.shortName ?? b?.names ?? []).filter(Boolean))].join(' / '),
      state,
      detail: c.status?.type?.shortDetail ?? '',
      us: state === 'pre' ? undefined : sc(me?.score),
      them: state === 'pre' ? undefined : sc(op?.score),
    } satisfies TeamGame
  })
}

// ---------- fetching ----------
export const fetchScoreboard = async (get: Fetcher, w?: { seasonType: number; week: number }) => parseScoreboard(await json(get, `${API}/scoreboard${w ? `?seasontype=${w.seasonType}&week=${w.week}` : ''}`))
/** A game's full gamecast (ESPN's game summary), with its kickoff time. */
export async function fetchGamecast(get: Fetcher, id: string): Promise<GameDetail & { date?: string }> {
  const j = await json(get, `${API}/summary?event=${id}`)
  return { ...parseGame(j), date: j?.header?.competitions?.[0]?.date }
}

export async function fetchTeamPage(get: Fetcher, abbr: string): Promise<TeamPage> {
  const t = TEAMS.find((x) => x.abbr === abbr)
  if (!t) throw new Error(`no team ${abbr}`)
  const soft = <T,>(p: Promise<T>, keep: T) => p.catch(() => keep)
  const [reg, post, roster, depth, leaders] = await Promise.all([
    json(get, `${API}/teams/${t.id}/schedule`),
    soft(json(get, `${API}/teams/${t.id}/schedule?seasontype=3`), null),
    soft(json(get, `${API}/teams/${t.id}/roster`).then(parseRoster), { roster: [] as RosterPlayer[], coach: undefined as string | undefined }),
    soft(json(get, `${API}/teams/${t.id}/depthcharts`).then(parseDepth), [] as DepthUnit[]),
    soft(json(get, `${API}/teams/${t.id}/athletes/statistics`).then(parseLeaders), [] as LeaderCat[]),
  ])
  const games = [...parseTeamSchedule(reg, t.id), ...(post && post.requestedSeason?.year === reg.requestedSeason?.year ? parseTeamSchedule(post, t.id) : [])]
  const byId = new Map(games.map((g) => [g.id, g]))
  return { at: new Date().toISOString(), abbr, schedule: [...byId.values()].sort((a, b) => a.date.localeCompare(b.date)), bye: reg.byeWeek || undefined, roster: roster.roster, coach: roster.coach, depth, leaders }
}

/**
 * The league file. `full` (the GitHub build) also fetches the slow parts:
 * leaders, the injury report, transactions and (every 6 hours) all 32 teams' stats.
 */
export async function fetchSnap(get: Fetcher, prev: SnapData, log: (s: string) => void = () => {}, full = false): Promise<SnapData> {
  const soft = async <T,>(label: string, p: Promise<T>, keep: T): Promise<T> => {
    try {
      const v = await p
      log(`ok   ${label}`)
      return v
    } catch (e) {
      log(`FAIL ${label}: ${(e as Error).message} (kept last copy)`)
      return keep
    }
  }
  const [board, standings] = await Promise.all([
    soft('scoreboard', json(get, `${API}/scoreboard`), null as any),
    soft('standings', json(get, STAND).then(parseStandings), prev.standings),
  ])
  const week = board ? parseScoreboard(board) : prev.week
  const calendar = board ? parseCalendar(board) : prev.calendar
  const out: SnapData = { ...prev, updatedAt: new Date().toISOString(), season: Number(board?.season?.year ?? prev.season), standings: standings.length >= 32 ? standings : prev.standings, week, calendar: calendar.length ? calendar : prev.calendar }
  if (!full) return out
  const [leaders, injuries, moves] = await Promise.all([
    soft('leaders', json(get, LEADERS).then(parseLeagueLeaders), prev.leaders),
    soft('injury report', json(get, `${API}/injuries`).then(parseLeagueReport), prev.injuries),
    soft('transactions', json(get, `${API}/transactions?limit=150`).then(parseLeagueMoves), prev.moves),
  ])
  out.leaders = leaders.length ? leaders : prev.leaders
  out.injuries = Object.keys(injuries).length >= 20 ? injuries : prev.injuries
  out.moves = moves.length ? moves : prev.moves
  const stale = !prev.leagueAt || Date.now() - new Date(prev.leagueAt).getTime() > 6 * 3600e3 || prev.league.length < 32
  if (stale) {
    const got: LeagueTeam[] = []
    for (let i = 0; i < TEAMS.length; i += 8) {
      const part = await Promise.all(
        TEAMS.slice(i, i + 8).map((t) =>
          json(get, `${API}/teams/${t.id}/statistics`)
            .then((j) => ({ team: { id: t.id, abbr: t.abbr, name: t.name, short: t.short }, s: flattenTeamStats(j) }))
            .catch(() => null),
        ),
      )
      got.push(...(part.filter(Boolean) as LeagueTeam[]))
    }
    if (got.length >= 30) {
      out.league = got
      out.leagueAt = new Date().toISOString()
      log(`ok   league stats (${got.length} teams)`)
    } else log(`FAIL league stats (${got.length} teams); kept last copy`)
  }
  return out
}

// ---------- helpers for the screens ----------
const LIVE_BEFORE = 30 * 60e3
/** A game is worth watching live: on now, or about to start. */
export const isLiveish = (g: { state: string; date: string }, now = Date.now()) => g.state === 'in' || (g.state === 'pre' && new Date(g.date).getTime() - LIVE_BEFORE < now && now < new Date(g.date).getTime() + 4 * 3600e3)
export const standingOf = (d: SnapData, abbr: string) => d.standings.find((r) => r.team.abbr === abbr)
export const recOf = (d: SnapData, abbr: string) => {
  const r = standingOf(d, abbr)
  return r ? `${r.w}-${r.l}${r.t ? `-${r.t}` : ''}` : ''
}
