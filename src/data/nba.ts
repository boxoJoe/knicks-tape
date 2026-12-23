// The Handle: the whole NBA from ESPN's public data API (site.api.espn.com,
// open to any web page, no key). Pure functions, so the same code runs in the
// browser, the iOS app and the GitHub Action that prebuilds nba.json and
// nba-teams.json. Knicks Tape's parsers (espn.ts) are reused where they are
// not Knicks-specific; the gamecast parser here works for any two teams.
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Fetcher } from './adapters'
import { etDate, lateGames, lateNight, parseLeaders, parsePlayers, parseScoreApi, parseStandings, type BoxPlayer, type LeagueLeader, type LeagueTeam, type PlayerLine, type ScoreDay, type ScoreGame, type StandRow } from './espn.ts'
import { pickTv } from './tv.ts'
import { NBA_TEAMS, nbaTeam } from './nba-teams.ts'

export { etDate, lateGames, lateNight }
export type { BoxPlayer, LeagueLeader, LeagueTeam, PlayerLine, ScoreDay, ScoreGame, StandRow }

const API = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba'
const API_V3 = 'https://site.api.espn.com/apis/site/v3/sports/basketball/nba'
const API_STAND = 'https://site.api.espn.com/apis/v2/sports/basketball/nba/standings'
export const gameLink = (id: string) => `https://www.espn.com/nba/game/_/gameId/${id}`

// ---------- types ----------
export interface NbaInjury {
  team: string // ESPN team id
  id: string // athlete id
  name: string
  status: string // Out, Day-To-Day, Questionable…
  note: string // short comment
  date: string
}
/** The league file (nba.json): standings, leaders, every team's numbers, a week and a half of scores, injuries. */
export interface Nba {
  updatedAt: string
  season: string
  standings: { east: StandRow[]; west: StandRow[] }
  leaders: Record<string, LeagueLeader[]>
  league: LeagueTeam[]
  leagueAt?: string
  days: ScoreDay[] // three days back, today (Eastern) and seven ahead
  injuries: NbaInjury[]
}
/** One game of the season, short. */
export interface SlimGame {
  id: string
  t: string // tip-off ISO
  a: string // away team id
  h: string // home team id
  as?: number
  hs?: number
  st: 'pre' | 'in' | 'post'
  d: string // "Final", "Final/OT", "Postponed", "7:30 PM ET"
  tv: string
  ty: 'pre' | 'reg' | 'post' | 'cup'
}
export interface NbaPlayer extends PlayerLine {
  team: string
}
/** The teams file (nba-teams.json): every team's full schedule, roster and season stats. */
export interface NbaTeams {
  updatedAt: string
  schedAt?: string
  rosterAt?: string
  games: SlimGame[]
  players: NbaPlayer[]
  coaches: Record<string, string>
}
export interface Side {
  id: string
  abbr: string
  name: string // "Celtics"
  full: string // "Boston Celtics"
  score: number
  lines: number[]
  record?: string
  color: string
}
export interface Play {
  id: string
  p: number
  c: string
  text: string
  team?: string
  scoring: boolean
  a: number
  h: number
  type: string
}
export interface Shot {
  x: number // 0-50 feet across the court
  y: number // feet from the baseline the team attacks
  made: boolean
  team: string
  three: boolean
  text: string
  p: number
}
export interface GameCast {
  id: string
  state: 'pre' | 'in' | 'post'
  detail: string
  period: number
  clock: string
  tipoff: string
  away: Side
  home: Side
  box: { away: BoxPlayer[]; home: BoxPlayer[] }
  teamStats: { label: string; away: string; home: string }[]
  plays: Play[] // newest first
  shots: Shot[]
  wp: number[] // home win %, 0-100, sampled through the game
  venue?: string
  attendance?: number
  tv: string
  series?: string
  odds?: string
  leaders: { team: string; cat: string; name: string; value: string }[]
  injuries: Record<string, { name: string; status: string; note: string }[]>
  link: string
}

// ---------- helpers ----------
const num = (v: unknown) => {
  const n = parseFloat(String(v ?? '').replace(/[^\d.+-]/g, ''))
  return Number.isFinite(n) ? n : 0
}
const flat = (categories: any[] | undefined): Record<string, number> => Object.fromEntries((categories ?? []).flatMap((c: any) => (c.stats ?? []).map((s: any) => [s.name, num(s.value)])))
const tvOf = (b: any[] | undefined) => pickTv(b, {}).join(' · ')
const json = async (get: Fetcher, url: string) => JSON.parse(await get(url))

/** At most `max` requests at a time, one retry each. */
export function polite(get: Fetcher, max = 4): Fetcher {
  let active = 0
  const queue: (() => void)[] = []
  const slot = () => (active < max ? (active++, Promise.resolve()) : new Promise<void>((r) => queue.push(r)))
  const done = () => {
    const next = queue.shift()
    if (next) next()
    else active--
  }
  return async (url) => {
    await slot()
    try {
      try {
        return await get(url)
      } catch {
        await new Promise((r) => setTimeout(r, 1200))
        return await get(url)
      }
    } finally {
      done()
    }
  }
}

// ---------- parsers ----------
export function parseInjuries(j: any): NbaInjury[] {
  return ((j.injuries ?? []) as any[]).flatMap((t) =>
    ((t.injuries ?? []) as any[])
      .filter((i) => i.status && i.status !== 'Active')
      .map((i) => ({
        team: String(t.id ?? ''),
        id: String(i.athlete?.links?.[0]?.href?.match(/id\/(\d+)/)?.[1] ?? i.id ?? ''),
        name: i.athlete?.displayName ?? '',
        status: i.status ?? '',
        note: String(i.shortComment ?? '').replace(/,? [A-Z][\w.'-]+ [A-Z][\w.'-]+ of (the )?[\w .'-]+ reports\.?$/, '.').slice(0, 260),
        date: i.date ?? '',
      })),
  )
}

export function parseTeamSchedule(j: any): SlimGame[] {
  return ((j.events ?? []) as any[]).map((e) => {
    const c = e.competitions?.[0] ?? {}
    const st = c.status?.type ?? {}
    const state = (st.state ?? 'pre') as SlimGame['st']
    const away = (c.competitors ?? []).find((x: any) => x.homeAway === 'away') ?? {}
    const home = (c.competitors ?? []).find((x: any) => x.homeAway === 'home') ?? {}
    const scored = state !== 'pre'
    return {
      id: String(e.id),
      t: e.date,
      a: String(away.team?.id ?? ''),
      h: String(home.team?.id ?? ''),
      as: scored ? num(away.score?.value ?? away.score) : undefined,
      hs: scored ? num(home.score?.value ?? home.score) : undefined,
      st: state,
      d: state === 'in' ? (st.shortDetail ?? '') : (st.shortDetail ?? st.detail ?? ''),
      tv: tvOf(c.broadcasts),
      ty: c.type?.abbreviation && c.type.abbreviation !== 'STD' ? 'cup' : e.seasonType?.abbreviation === 'post' ? 'post' : e.seasonType?.abbreviation === 'pre' ? 'pre' : 'reg',
    }
  })
}

/** A scoreboard game in the short form (to keep the season schedule current from the scores). */
export const slimFromScore = (g: ScoreGame): SlimGame => ({ id: g.id, t: g.tipoff, a: g.away.id, h: g.home.id, as: g.away.score, hs: g.home.score, st: g.state, d: g.detail, tv: g.tv, ty: 'reg' })

const BOX_COLS = ['min', 'pts', 'fg', 'tp', 'ft', 'reb', 'ast', 'to', 'stl', 'blk', 'oreb', 'dreb', 'pf', 'pm'] as const
const TEAM_STATS: [string, string][] = [
  ['fieldGoalsMade-fieldGoalsAttempted', 'FG'],
  ['fieldGoalPct', 'FG%'],
  ['threePointFieldGoalsMade-threePointFieldGoalsAttempted', '3PT'],
  ['threePointFieldGoalPct', '3P%'],
  ['freeThrowsMade-freeThrowsAttempted', 'FT'],
  ['freeThrowPct', 'FT%'],
  ['totalRebounds', 'Rebounds'],
  ['offensiveRebounds', 'Offensive reb'],
  ['assists', 'Assists'],
  ['steals', 'Steals'],
  ['blocks', 'Blocks'],
  ['totalTurnovers', 'Turnovers'],
  ['turnoverPoints', 'Points off TO'],
  ['fastBreakPoints', 'Fast break pts'],
  ['pointsInPaint', 'Points in paint'],
  ['fouls', 'Fouls'],
  ['largestLead', 'Largest lead'],
  ['leadChanges', 'Lead changes'],
]

/** ESPN's game summary -> a gamecast for any two teams. */
export function parseGameCast(j: any): GameCast {
  const comp = j.header?.competitions?.[0] ?? {}
  const st = comp.status ?? {}
  const teams = (comp.competitors ?? []) as any[]
  const awayT = teams.find((t) => t.homeAway === 'away') ?? teams[1] ?? {}
  const homeT = teams.find((t) => t.homeAway === 'home') ?? teams[0] ?? {}
  const side = (t: any): Side => {
    const id = String(t.team?.id ?? '')
    return { id, abbr: t.team?.abbreviation ?? '', name: t.team?.name ?? '', full: t.team?.displayName ?? '', score: num(t.score), lines: (t.linescores ?? []).map((l: any) => num(l.displayValue)), record: t.record?.[0]?.displayValue ?? t.record?.[0]?.summary, color: nbaTeam(id)?.color ?? `#${t.team?.color ?? '555'}` }
  }
  const away = side(awayT)
  const home = side(homeT)
  const box = (teamId: string): BoxPlayer[] =>
    ((((j.boxscore?.players ?? []) as any[]).find((p) => String(p.team?.id) === teamId)?.statistics?.[0]?.athletes ?? []) as any[]).map((a) => {
      const row = Object.fromEntries(BOX_COLS.map((k, i) => [k, a.stats?.[i] ?? ''])) as Record<(typeof BOX_COLS)[number], string>
      const dnp = a.didNotPlay || !a.stats?.length
      return { name: a.athlete?.displayName ?? '', short: a.athlete?.shortName ?? '', pos: a.athlete?.position?.abbreviation ?? '', starter: !!a.starter, dnp: dnp ? String(a.reason || 'Did not play').toLowerCase().replace(/^\w/, (m: string) => m.toUpperCase()) : undefined, ...row }
    })
  const tstat = (teamId: string) => Object.fromEntries(((((j.boxscore?.teams ?? []) as any[]).find((t) => String(t.team?.id) === teamId)?.statistics ?? []) as any[]).map((s) => [s.name, s.displayValue ?? '']))
  const ta = tstat(away.id)
  const th = tstat(home.id)
  const raw = (j.plays ?? []) as any[]
  const plays: Play[] = raw
    .map((p) => ({ id: String(p.id), p: p.period?.number ?? 0, c: p.clock?.displayValue ?? '', text: p.text ?? '', team: p.team?.id ? String(p.team.id) : undefined, scoring: !!p.scoringPlay, a: num(p.awayScore), h: num(p.homeScore), type: p.type?.text ?? '' }))
    .reverse()
  const shots: Shot[] = raw
    .filter((p) => p.shootingPlay && p.coordinate && p.coordinate.x >= 0 && p.coordinate.x <= 50 && p.coordinate.y >= 0 && p.coordinate.y <= 47 && !/free throw/i.test(p.type?.text ?? p.text ?? ''))
    .map((p) => ({ x: p.coordinate.x, y: p.coordinate.y, made: !!p.scoringPlay, team: String(p.team?.id ?? ''), three: (p.scoreValue ?? 0) === 3 || /three point|3-pt/i.test(p.text ?? ''), text: p.text ?? '', p: p.period?.number ?? 0 }))
  const wpRaw = ((j.winprobability ?? []) as any[]).map((w) => Math.round(num(w.homeWinPercentage) * 100))
  const step = Math.max(1, Math.ceil(wpRaw.length / 160))
  const wp = wpRaw.filter((_, i) => i % step === 0 || i === wpRaw.length - 1)
  const series = ((j.seasonseries ?? []) as any[])[0]
  const odds = ((j.pickcenter ?? []) as any[])[0]
  const leaders = ((j.leaders ?? []) as any[]).flatMap((t) =>
    ((t.leaders ?? []) as any[])
      .filter((c) => ['points', 'rebounds', 'assists'].includes(c.name))
      .map((c) => ({ team: String(t.team?.id ?? ''), cat: c.name, name: c.leaders?.[0]?.athlete?.shortName ?? '', value: c.leaders?.[0]?.displayValue ?? '' }))
      .filter((l) => l.name),
  )
  const injuries: GameCast['injuries'] = {}
  for (const t of (j.injuries ?? []) as any[])
    injuries[String(t.team?.id ?? '')] = ((t.injuries ?? []) as any[]).map((i) => ({ name: i.athlete?.displayName ?? '', status: i.status ?? '', note: [i.details?.side && i.details.side !== 'Not Specified' ? i.details.side : '', i.details?.type ?? ''].filter(Boolean).join(' ') }))
  const last = raw.at(-1)
  return {
    id: String(j.header?.id ?? ''),
    state: st.type?.state ?? 'pre',
    detail: st.type?.shortDetail ?? st.type?.detail ?? '',
    period: st.period ?? last?.period?.number ?? 0,
    clock: st.displayClock ?? last?.clock?.displayValue ?? '',
    tipoff: comp.date ?? '',
    away,
    home,
    box: { away: box(away.id), home: box(home.id) },
    teamStats: TEAM_STATS.filter(([k]) => ta[k] !== undefined || th[k] !== undefined).map(([k, label]) => ({ label, away: ta[k] ?? '', home: th[k] ?? '' })),
    plays,
    shots,
    wp,
    venue: j.gameInfo?.venue?.fullName,
    attendance: j.gameInfo?.attendance || undefined,
    tv: tvOf(comp.broadcasts ?? j.broadcasts),
    series: series?.summary,
    odds: odds?.details ? `${odds.details}${odds.overUnder ? ` · O/U ${odds.overUnder}` : ''}` : undefined,
    leaders,
    injuries,
    link: gameLink(String(j.header?.id ?? '')),
  }
}

// ---------- fetching ----------
export const fetchGameCast = async (get: Fetcher, id: string) => parseGameCast(await json(get, `${API}/summary?event=${id}`))
export const fetchDay = async (get: Fetcher, date: string): Promise<ScoreDay> => ({ date, games: parseScoreApi(await json(get, `${API}/scoreboard?dates=${date}`)) })
export const fetchTeamSchedule = async (get: Fetcher, teamId: string) => {
  const reg = parseTeamSchedule(await json(get, `${API}/teams/${teamId}/schedule`))
  return reg
}
export async function fetchTeamPlayers(get: Fetcher, teamId: string): Promise<{ players: NbaPlayer[]; coach: string }> {
  const [stats, roster] = await Promise.all([json(get, `${API}/teams/${teamId}/athletes/statistics`).catch(() => null), json(get, `${API}/teams/${teamId}/roster`)])
  const { players, coach } = parsePlayers(stats, roster)
  return { players: players.map((p) => ({ ...p, team: teamId })), coach }
}

/** The days the scores cover: three back, today, seven ahead (US Eastern). */
export const scoreDates = (now = Date.now()) => Array.from({ length: 11 }, (_, i) => etDate(i - 3, now))

const LEAGUE_TTL = 3 * 3600e3

/** The league file. Each part is optional: a failed request keeps the last good copy of that part. */
export async function fetchNba(rawGet: Fetcher, log: (s: string) => void = () => {}, prev?: Nba | null): Promise<Nba> {
  const get = polite(rawGet)
  const soft = async <T,>(label: string, p: Promise<T>, fallback: T) => {
    try {
      return await p
    } catch (e) {
      log(`FAIL espn ${label}: ${(e as Error).message}`)
      return fallback
    }
  }
  const dates = scoreDates()
  const [stand, lead, inj, days] = await Promise.all([
    soft('standings', json(get, API_STAND), null),
    soft('leaders', json(get, `${API_V3}/leaders`), null),
    soft('injuries', json(get, `${API}/injuries`), null),
    Promise.all(dates.map((d) => soft<ScoreDay | null>(`scores ${d}`, fetchDay(get, d), null))),
  ])
  if (!prev && !stand && !days.some(Boolean)) throw new Error('ESPN unavailable and no earlier copy')
  const standings = stand ? parseStandings(stand) : (prev?.standings ?? { east: [], west: [] })
  let league = prev?.league ?? []
  let leagueAt = prev?.leagueAt
  if (!league.length || !leagueAt || Date.now() - new Date(leagueAt).getTime() > LEAGUE_TTL) {
    const rows = [...standings.east, ...standings.west]
    const got = await Promise.all(rows.map((r) => soft(`team stats ${r.team.abbr}`, json(get, `${API}/teams/${r.team.id}/statistics`).then((j) => ({ team: r.team, stats: { ...flat(j.results?.stats?.categories), opp_avgPoints: num(r.opp) } }) as LeagueTeam), null)))
    const ok = got.filter(Boolean) as LeagueTeam[]
    if (ok.length >= 28) {
      for (const t of ok) t.stats.diff = Math.round(((t.stats.avgPoints ?? 0) - (t.stats.opp_avgPoints ?? 0)) * 10) / 10
      league = ok
      leagueAt = new Date().toISOString()
    }
  }
  return {
    updatedAt: new Date().toISOString(),
    season: prev?.season ?? '',
    standings,
    leaders: lead ? parseLeaders(lead) : (prev?.leaders ?? {}),
    league,
    leagueAt,
    days: dates.map((d, i) => days[i] ?? prev?.days?.find((x) => x.date === d) ?? { date: d, games: [] }),
    injuries: inj ? parseInjuries(inj) : (prev?.injuries ?? []),
  }
}

const SCHED_TTL = 50 * 60e3
const ROSTER_TTL = 3 * 3600e3

/** The teams file: all 30 schedules (hourly) and rosters with season stats (every 3 hours). */
export async function fetchNbaTeams(rawGet: Fetcher, log: (s: string) => void = () => {}, prev?: NbaTeams | null): Promise<NbaTeams> {
  const get = polite(rawGet, 5)
  const now = Date.now()
  const stale = (at: string | undefined, ttl: number) => !at || now - new Date(at).getTime() > ttl
  let games = prev?.games ?? []
  let schedAt = prev?.schedAt
  let season = ''
  if (stale(schedAt, SCHED_TTL) || !games.length) {
    const lists = await Promise.all(
      NBA_TEAMS.map((t) =>
        json(get, `${API}/teams/${t.id}/schedule`)
          .then((j) => {
            season ||= j.season?.displayName ?? ''
            return parseTeamSchedule(j)
          })
          .catch((e) => {
            log(`FAIL schedule ${t.abbr}: ${(e as Error).message}`)
            return null
          }),
      ),
    )
    const ok = lists.filter(Boolean) as SlimGame[][]
    if (ok.length >= 25) {
      const byId = new Map<string, SlimGame>()
      // teams that failed this time keep their games from the last copy
      for (const g of prev?.games ?? []) byId.set(g.id, g)
      for (const g of ok.flat()) byId.set(g.id, g)
      games = [...byId.values()].sort((a, b) => a.t.localeCompare(b.t))
      schedAt = new Date().toISOString()
    }
    log(`schedules: ${ok.length}/30 teams, ${games.length} games${season ? ` (${season})` : ''}`)
  }
  let players = prev?.players ?? []
  let coaches = prev?.coaches ?? {}
  let rosterAt = prev?.rosterAt
  if (stale(rosterAt, ROSTER_TTL) || !players.length) {
    const got = await Promise.all(
      NBA_TEAMS.map((t) =>
        fetchTeamPlayers(get, t.id).catch((e) => {
          log(`FAIL roster ${t.abbr}: ${(e as Error).message}`)
          return null
        }),
      ),
    )
    const ok = got.filter(Boolean).length
    if (ok >= 25) {
      const fresh = new Map<string, NbaPlayer[]>()
      const c: Record<string, string> = { ...coaches }
      got.forEach((r, i) => {
        if (!r) return
        fresh.set(NBA_TEAMS[i].id, r.players)
        if (r.coach) c[NBA_TEAMS[i].id] = r.coach
      })
      players = NBA_TEAMS.flatMap((t) => fresh.get(t.id) ?? (prev?.players ?? []).filter((p) => p.team === t.id))
      coaches = c
      rosterAt = new Date().toISOString()
    }
    log(`rosters: ${ok}/30 teams, ${players.length} players`)
  }
  return { updatedAt: new Date().toISOString(), schedAt, rosterAt, games, players, coaches }
}
