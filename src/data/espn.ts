// Real scores, schedule, standings and stats from ESPN's public data API
// (site.api.espn.com). It answers with JSON and allows any web page to read it,
// so the same code runs in the browser (website), in the iOS app and in Node
// (the GitHub Action that prebuilds sports.json). Pure functions, no DOM.
import type { Fetcher } from './adapters'
import { pickTv } from './tv.ts'
import { zoneDay, zoneFormat } from '../lib/dates.ts'

export const TEAM = { id: '18', abbr: 'NY', slug: 'ny' }
const ESPN = 'https://www.espn.com'
const API = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba'
const API_V3 = 'https://site.api.espn.com/apis/site/v3/sports/basketball/nba'
const API_STAND = 'https://site.api.espn.com/apis/v2/sports/basketball/nba/standings'

// ---------- types ----------
export interface TeamRef {
  id: string
  abbr: string // ESPN abbreviation (NY, GS, SA, ...)
  name: string // "Cleveland Cavaliers"
  short: string // "Cavaliers"
}
export interface Leader {
  name: string
  value: number
}
export interface SchedGame {
  id: string
  tipoff: string // ISO
  opp: TeamRef
  home: boolean
  tv: string
  state: 'pre' | 'in' | 'post'
  detail: string // "Final", "Final/OT", "Q3 4:12", "Postponed"
  us?: number
  them?: number
  record?: string // Knicks record after this game
  pts?: Leader
  reb?: Leader
  ast?: Leader
  link: string
  type: 'pre' | 'reg' | 'post' | 'cup'
}
export interface StandRow {
  team: TeamRef
  seed: number
  w: number
  l: number
  pct: string
  gb: string
  home: string
  away: string
  div: string
  conf: string
  l10: string
  strk: string
  ppg: string
  opp: string
  diff: string
  clinch?: string
}
export interface PlayerLine {
  id: string // espn athlete id
  key: string // last-name slug, matches the app's player tags (brunson, towns, ...)
  name: string
  short: string
  pos: string
  jersey: string
  age?: number
  height?: string
  weight?: string
  college?: string
  exp?: number
  headshot?: string
  gp: number
  gs: number
  min: number
  pts: number
  oreb: number
  dreb: number
  reb: number
  ast: number
  stl: number
  blk: number
  to: number
  pf: number
  astTo: number
  fgm: number
  fga: number
  fgPct: number
  tpm: number
  tpa: number
  tpPct: number
  ftm: number
  fta: number
  ftPct: number
  efg: number // effective FG%
  ts: number // true shooting %
  injury?: { status: string; note: string; ret?: string }
}
export interface TeamStat {
  key: string
  label: string
  value: number
  rank: number // 1-30 across the league (1 = best)
  lowIsGood?: boolean
}
export interface LeagueTeam {
  team: TeamRef
  stats: Record<string, number> // offense per-game; opp_* = allowed
}
export interface LeagueLeader {
  name: string
  team: string
  value: number
}
export interface ScoreGame {
  id: string
  tipoff: string
  state: 'pre' | 'in' | 'post'
  detail: string
  tv: string
  away: ScoreSide
  home: ScoreSide
  link: string
  leaders?: { name: string; team: string; line: string }[]
}
export interface ScoreSide {
  id: string
  abbr: string
  name: string
  score?: number
  record?: string
  lines?: number[]
}
export interface ScoreDay {
  date: string // YYYYMMDD, US Eastern
  games: ScoreGame[]
}
export interface BoxPlayer {
  name: string
  short: string
  pos: string
  starter: boolean
  dnp?: string
  min: string
  pts: string
  fg: string
  tp: string
  ft: string
  reb: string
  ast: string
  to: string
  stl: string
  blk: string
  oreb: string
  dreb: string
  pf: string
  pm: string
}
export interface GameDetail {
  id: string
  state: 'pre' | 'in' | 'post'
  detail: string
  period: number
  clock: string
  us: { abbr: string; name: string; score: number; lines: number[]; record?: string; home: boolean }
  them: { abbr: string; name: string; score: number; lines: number[]; record?: string; home: boolean }
  box: { us: BoxPlayer[]; them: BoxPlayer[] }
  plays: { t: string; text: string; us: boolean; scoring: boolean; score: string }[]
  winProb?: number // Knicks, 0-100
  venue?: string
  attendance?: number
  link: string
}
export interface Sports {
  updatedAt: string
  season: string // "2026-27"
  coach: string
  schedule: SchedGame[]
  standings: { east: StandRow[]; west: StandRow[] }
  players: PlayerLine[]
  team: TeamStat[]
  league: LeagueTeam[]
  leagueAt?: string // when the 30-team stats were last read
  leaders: Record<string, LeagueLeader[]> // pts, reb, ast, stl, blk, tpm
  scoreboard: ScoreGame[]
  week: ScoreDay[] // today (Eastern) and the next 7 days
  games: Record<string, GameDetail> // last game + live game box scores
  injuries: Record<string, { name: string; status: string; note: string; ret?: string }[]> // by ESPN team abbr
}

// ---------- helpers ----------
const num = (v: unknown) => {
  const n = parseFloat(String(v ?? '').replace(/[^\d.+-]/g, ''))
  return Number.isFinite(n) ? n : 0
}
const r1 = (n: number) => Math.round(n * 10) / 10
const ref = (t: any): TeamRef => ({ id: String(t?.id ?? ''), abbr: t?.abbreviation ?? '', name: t?.displayName ?? '', short: t?.shortDisplayName ?? t?.name ?? (t?.displayName ?? '').split(' ').pop() })
const slug = (name: string) =>
  name
    .split(' ')
    .filter((w: string) => !/^(jr\.?|sr\.?|ii|iii|iv)$/i.test(w))
    .pop()!
    .toLowerCase()
    .replace(/[^a-z]/g, '')
const gameLink = (id: string) => `${ESPN}/nba/game/_/gameId/${id}`
/** Channel for a game; the Knicks' local games are on MSG, which ESPN often leaves out. */
const tvOf = (b: any[] | undefined, side?: 'home' | 'away') => pickTv(b, { side, local: side ? 'MSG' : undefined, ours: /\bMSG\b/i }).join(' · ')

/** YYYYMMDD in US Eastern time (the NBA's calendar day), offset by `plus` days. */
export function etDate(plus = 0, now = Date.now()) {
  return zoneDay('America/New_York', now + plus * 864e5).replace(/-/g, '')
}

/** Hour of the day (0-23) in US Eastern time. */
export const etHour = (now = Date.now()) => Number(zoneFormat('en-US', 'America/New_York', { hour: 'numeric', hourCycle: 'h23' }).format(now))
/** Before 6 AM Eastern, last night's late games are still tonight's games to a fan. */
export const lateNight = (now = Date.now()) => etHour(now) < 6

/** Is this game being played (or due to have tipped)? The time limits stop an old saved copy from looking live. */
export const stillOn = (g: { state: string; tipoff: string }, now = Date.now()) => {
  const since = now - new Date(g.tipoff).getTime()
  return (g.state === 'in' && since < 8 * 3600e3) || (g.state === 'pre' && since > 0 && since < 4 * 3600e3)
}
/** Games filed under yesterday's date that haven't finished: West Coast games after midnight Eastern. */
export const lateGames = (days: ScoreDay[], now = Date.now()) => (days.find((d) => d.date === etDate(-1, now))?.games ?? []).filter((g) => stillOn(g, now))

// ---------- parsers ----------
export function parseSchedule(j: any): SchedGame[] {
  return ((j.events ?? []) as any[])
    .map((e) => {
      const c = e.competitions?.[0] ?? {}
      const us = (c.competitors ?? []).find((x: any) => String(x.team?.id) === TEAM.id) ?? {}
      const them = (c.competitors ?? []).find((x: any) => x !== us) ?? {}
      const st = c.status?.type ?? {}
      const state = (st.state ?? 'pre') as SchedGame['state']
      const lead = (name: string): Leader | undefined => {
        const l = (us.leaders ?? []).find((x: any) => x.name === name)?.leaders?.[0]
        return l?.athlete ? { name: l.athlete.shortName ?? l.athlete.displayName, value: num(l.value) } : undefined
      }
      const scored = state !== 'pre' && us.score !== undefined
      return {
        id: String(e.id),
        tipoff: e.date,
        opp: ref(them.team),
        home: us.homeAway === 'home',
        tv: tvOf(c.broadcasts, us.homeAway === 'home' ? 'home' : 'away'),
        state,
        detail: state === 'in' ? (st.shortDetail ?? st.detail ?? '') : (st.detail ?? ''),
        us: scored ? num(us.score?.value ?? us.score) : undefined,
        them: scored ? num(them.score?.value ?? them.score) : undefined,
        record: state === 'post' ? us.record?.[0]?.displayValue : undefined,
        pts: lead('points'),
        reb: lead('rebounds'),
        ast: lead('assists'),
        link: gameLink(String(e.id)),
        type: c.type?.abbreviation && c.type.abbreviation !== 'STD' ? 'cup' : e.seasonType?.abbreviation === 'post' ? 'post' : e.seasonType?.abbreviation === 'pre' ? 'pre' : 'reg',
      } satisfies SchedGame
    })
    .sort((a, b) => a.tipoff.localeCompare(b.tipoff))
}

export function parseStandings(j: any): { east: StandRow[]; west: StandRow[] } {
  const conf = (grp: any): StandRow[] =>
    ((grp?.standings?.entries ?? []) as any[])
      .map((e) => {
        const by: Record<string, string> = Object.fromEntries((e.stats ?? []).map((s: any) => [String(s.type ?? s.name).toLowerCase(), s.displayValue ?? String(s.value ?? '')]))
        return {
          team: ref(e.team),
          seed: num(by.playoffseed),
          w: num(by.wins),
          l: num(by.losses),
          pct: by.winpercent ?? '',
          gb: by.gamesbehind ?? '',
          home: by.home ?? '',
          away: by.road ?? '',
          div: by.vsdiv ?? '',
          conf: by.vsconf ?? '',
          l10: by.lasttengames ?? '',
          strk: by.streak ?? '',
          ppg: by.avgpointsfor ?? '',
          opp: by.avgpointsagainst ?? '',
          diff: by.differential ?? '',
        }
      })
      .sort((a, b) => a.seed - b.seed || b.w - b.l - (a.w - a.l))
  const groups = (j.children ?? []) as any[]
  return { east: conf(groups.find((x) => /east/i.test(x.name)) ?? groups[0]), west: conf(groups.find((x) => /west/i.test(x.name)) ?? groups[1]) }
}

const flat = (categories: any[] | undefined): Record<string, number> => Object.fromEntries((categories ?? []).flatMap((c: any) => (c.stats ?? []).map((s: any) => [s.name, num(s.value)])))

export function parsePlayers(stats: any, roster: any): { players: PlayerLine[]; coach: string } {
  const bio = new Map<string, any>(((roster?.athletes ?? []) as any[]).map((a) => [String(a.id), a]))
  const lines = new Map<string, Record<string, number>>()
  const names = new Map<string, any>()
  for (const row of (stats?.results?.[0]?.leaders ?? []) as any[]) {
    lines.set(String(row.athlete.id), flat(row.statistics))
    names.set(String(row.athlete.id), row.athlete)
  }
  const ids = [...new Set([...lines.keys(), ...bio.keys()])]
  const players = ids.map((id) => {
    const x = lines.get(id) ?? {}
    const b = bio.get(id) ?? {}
    const a = names.get(id) ?? b
    const g = (k: string) => x[k] ?? 0
    const fga = g('avgFieldGoalsAttempted')
    const fta = g('avgFreeThrowsAttempted')
    const inj = b.injuries?.[0]
    return {
      id,
      key: slug(a.displayName ?? ''),
      name: a.displayName ?? '',
      short: a.shortName ?? a.displayName ?? '',
      pos: b.position?.abbreviation ?? '',
      jersey: b.jersey ?? '',
      age: b.age,
      height: b.displayHeight,
      weight: b.displayWeight,
      college: b.college?.name,
      exp: b.experience?.years,
      headshot: b.headshot?.href,
      gp: g('gamesPlayed'),
      gs: g('gamesStarted'),
      min: r1(g('avgMinutes')),
      pts: r1(g('avgPoints')),
      oreb: r1(g('avgOffensiveRebounds')),
      dreb: r1(g('avgDefensiveRebounds')),
      reb: r1(g('avgRebounds')),
      ast: r1(g('avgAssists')),
      stl: r1(g('avgSteals')),
      blk: r1(g('avgBlocks')),
      to: r1(g('avgTurnovers')),
      pf: r1(g('avgFouls')),
      astTo: r1(g('assistTurnoverRatio')),
      fgm: r1(g('avgFieldGoalsMade')),
      fga: r1(fga),
      fgPct: r1(g('fieldGoalPct')),
      tpm: r1(g('avgThreePointFieldGoalsMade')),
      tpa: r1(g('avgThreePointFieldGoalsAttempted')),
      tpPct: r1(x.threePointPct ?? x.threePointFieldGoalPct ?? 0),
      ftm: r1(g('avgFreeThrowsMade')),
      fta: r1(fta),
      ftPct: r1(g('freeThrowPct')),
      efg: fga ? r1(((g('avgFieldGoalsMade') + 0.5 * g('avgThreePointFieldGoalsMade')) / fga) * 100) : 0,
      ts: fga + fta ? r1((g('avgPoints') / (2 * (fga + 0.44 * fta))) * 100) : 0,
      injury: inj ? { status: inj.status ?? 'Out', note: '' } : undefined,
    } satisfies PlayerLine
  })
  players.sort((a, b) => b.pts - a.pts || b.min - a.min)
  const c = roster?.coach?.[0]
  return { players, coach: c ? `${c.firstName} ${c.lastName}` : '' }
}

// The Knicks' numbers with where they rank among all 30 teams.
const TEAM_KEYS: [string, string, boolean?][] = [
  ['avgPoints', 'Points'],
  ['opp_avgPoints', 'Points allowed', true],
  ['diff', 'Point differential'],
  ['fieldGoalPct', 'Field goal %'],
  ['threePointPct', '3-point %'],
  ['avgThreePointFieldGoalsMade', '3s made'],
  ['avgThreePointFieldGoalsAttempted', '3s attempted'],
  ['twoPointFieldGoalPct', '2-point %'],
  ['freeThrowPct', 'Free throw %'],
  ['avgFreeThrowsAttempted', 'Free throws attempted'],
  ['avgRebounds', 'Rebounds'],
  ['avgOffensiveRebounds', 'Offensive rebounds'],
  ['avgDefensiveRebounds', 'Defensive rebounds'],
  ['avgAssists', 'Assists'],
  ['assistTurnoverRatio', 'Assist/turnover ratio'],
  ['avgSteals', 'Steals'],
  ['avgBlocks', 'Blocks'],
  ['avgTurnovers', 'Turnovers', true],
  ['avgFouls', 'Fouls', true],
]
export function teamRanks(league: LeagueTeam[], teamId = TEAM.id): TeamStat[] {
  for (const t of league) t.stats.diff = Math.round(((t.stats.avgPoints ?? 0) - (t.stats.opp_avgPoints ?? 0)) * 10) / 10
  const me = league.find((t) => t.team.id === teamId)
  if (!me) return []
  return TEAM_KEYS.filter(([k]) => me.stats[k] !== undefined).map(([key, label, low]) => {
    const v = me.stats[key]
    const rank = 1 + league.filter((t) => (low ? t.stats[key] < v : t.stats[key] > v)).length
    return { key, label, value: v, rank, lowIsGood: low }
  })
}

const LEADER_CATS: [string, string][] = [
  ['pts', 'pointsPerGame'],
  ['reb', 'reboundsPerGame'],
  ['ast', 'assistsPerGame'],
  ['stl', 'stealsPerGame'],
  ['blk', 'blocksPerGame'],
  ['tpm', '3PointsMadePerGame'],
]
export function parseLeaders(j: any): Sports['leaders'] {
  const out: Sports['leaders'] = {}
  for (const [k, cat] of LEADER_CATS) {
    const c = ((j.leaders?.categories ?? []) as any[]).find((x) => x.name === cat)
    out[k] = ((c?.leaders ?? []) as any[]).slice(0, 10).map((l) => ({ name: l.athlete?.displayName ?? '', team: l.team?.abbreviation ?? '', value: num(l.value) }))
  }
  return out
}

const knicksSide = (comp: any): 'home' | 'away' | undefined => {
  const k = (comp.competitors ?? []).find((x: any) => String(x.team?.id) === TEAM.id)
  return k ? (k.homeAway === 'home' ? 'home' : 'away') : undefined
}

/** ESPN scoreboard JSON -> games. */
export function parseScoreApi(j: any): ScoreGame[] {
  return ((j.events ?? []) as any[]).map((e) => {
    const comp = e.competitions?.[0] ?? {}
    const st = e.status?.type ?? {}
    const pre = st.state === 'pre'
    const side = (ha: string): ScoreSide => {
      const t = (comp.competitors ?? []).find((x: any) => x.homeAway === ha) ?? {}
      return { id: String(t.team?.id ?? ''), abbr: t.team?.abbreviation ?? '', name: t.team?.shortDisplayName ?? t.team?.displayName ?? '', score: pre ? undefined : num(t.score), record: t.records?.[0]?.summary, lines: pre ? undefined : (t.linescores ?? []).map((l: any) => num(l.value ?? l.displayValue)) }
    }
    const leaders = ((comp.competitors ?? []) as any[])
      .map((t) => {
        const cats = (t.leaders ?? []) as any[]
        const l = (cats.find((x) => x.name === 'points') ?? cats.find((x) => x.name === 'pointsPerGame') ?? cats[0])?.leaders?.[0]
        return l ? { name: l.athlete?.shortName ?? '', team: t.team?.abbreviation ?? '', line: `${l.displayValue} ${pre ? 'PPG' : 'PTS'}` } : null
      })
      .filter(Boolean) as ScoreGame['leaders']
    return {
      id: String(e.id),
      tipoff: e.date,
      state: st.state ?? 'pre',
      detail: st.shortDetail ?? st.detail ?? '',
      tv: tvOf(comp.broadcasts, knicksSide(comp)),
      away: side('away'),
      home: side('home'),
      link: gameLink(String(e.id)),
      leaders: leaders?.length ? leaders : undefined,
    }
  })
}

const BOX_COLS = ['min', 'pts', 'fg', 'tp', 'ft', 'reb', 'ast', 'to', 'stl', 'blk', 'oreb', 'dreb', 'pf', 'pm'] as const
export function parseGame(j: any): GameDetail {
  const comp = j.header?.competitions?.[0] ?? {}
  const st = comp.status ?? {}
  const teams = (comp.competitors ?? []) as any[]
  const usT = teams.find((t) => String(t.team?.id) === TEAM.id) ?? teams[0] ?? {}
  const themT = teams.find((t) => t !== usT) ?? {}
  const side = (t: any) => ({ abbr: t.team?.abbreviation ?? '', name: t.team?.name ?? t.team?.displayName ?? '', score: num(t.score), lines: (t.linescores ?? []).map((l: any) => num(l.displayValue)), record: t.record?.[0]?.displayValue, home: t.homeAway === 'home' })
  const box = (teamId: string): BoxPlayer[] =>
    ((((j.boxscore?.players ?? []) as any[]).find((p) => String(p.team?.id) === teamId)?.statistics?.[0]?.athletes ?? []) as any[]).map((a) => {
      const row = Object.fromEntries(BOX_COLS.map((k, i) => [k, a.stats?.[i] ?? ''])) as Record<(typeof BOX_COLS)[number], string>
      const dnp = a.didNotPlay || !a.stats?.length
      return { name: a.athlete.displayName, short: a.athlete.shortName, pos: a.athlete.position?.abbreviation ?? '', starter: !!a.starter, dnp: dnp ? String(a.reason || 'Did not play').toLowerCase().replace(/^\w/, (m: string) => m.toUpperCase()) : undefined, ...row }
    })
  const usHome = usT.homeAway === 'home'
  const plays = ((j.plays ?? []) as any[]).slice(-25).reverse()
  const wp = ((j.winprobability ?? []) as any[]).at(-1)?.homeWinPercentage
  const last = plays[0]
  return {
    id: String(j.header?.id ?? ''),
    state: st.type?.state ?? 'pre',
    detail: st.type?.shortDetail ?? st.type?.detail ?? '',
    period: st.period ?? last?.period?.number ?? 0,
    clock: st.displayClock ?? last?.clock?.displayValue ?? '',
    us: side(usT),
    them: side(themT),
    box: { us: box(TEAM.id), them: box(String(themT.team?.id ?? '')) },
    plays: plays.map((p) => {
      const n = p.period?.number ?? 0
      return { t: `${n <= 4 ? 'Q' + n : 'OT' + (n - 4)} ${p.clock?.displayValue ?? ''}`, text: p.text ?? '', us: String(p.team?.id) === TEAM.id, scoring: !!p.scoringPlay, score: usHome ? `${p.homeScore}-${p.awayScore}` : `${p.awayScore}-${p.homeScore}` }
    }),
    winProb: wp === undefined ? undefined : Math.round((usHome ? wp : 1 - wp) * 100),
    venue: j.gameInfo?.venue?.fullName,
    attendance: j.gameInfo?.attendance,
    link: gameLink(String(j.header?.id ?? '')),
  }
}

/** Injury lists for both teams in a game, keyed by team abbreviation. */
export function parseGameInjuries(j: any): Sports['injuries'] {
  const out: Sports['injuries'] = {}
  for (const t of (j.injuries ?? []) as any[]) {
    out[t.team?.abbreviation ?? ''] = ((t.injuries ?? []) as any[]).map((i) => ({
      name: i.athlete?.displayName ?? '',
      status: i.details?.fantasyStatus?.displayDescription ?? i.status ?? '',
      note: [i.details?.side && i.details.side !== 'Not Specified' ? i.details.side : '', i.details?.type ?? ''].filter(Boolean).join(' ').trim(),
      ret: i.details?.returnDate ? new Date(i.details.returnDate + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : undefined,
    }))
  }
  return out
}

// ---------- fetching ----------
// At most 4 requests at a time, one retry each.
function polite(get: Fetcher, max = 4): Fetcher {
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
const json = async (get: Fetcher, url: string) => JSON.parse(await get(url))

export const fetchGameRaw = (get: Fetcher, id: string) => json(get, `${API}/summary?event=${id}`)
export const fetchGame = async (get: Fetcher, id: string) => parseGame(await fetchGameRaw(get, id))
export const fetchScoreDay = async (get: Fetcher, date: string): Promise<ScoreDay> => ({ date, games: parseScoreApi(await json(get, `${API}/scoreboard?dates=${date}`)) })

const LEAGUE_TTL = 6 * 3600e3

/**
 * Everything for the app in one call. Each section is optional: when one
 * request fails, the last good copy (`prev`) fills in for that section.
 */
export async function fetchSports(rawGet: Fetcher, log: (s: string) => void = () => {}, prev?: Sports | null): Promise<Sports> {
  const get = polite(rawGet)
  const soft = async <T,>(label: string, p: Promise<T>, fallback: T) => {
    try {
      return await p
    } catch (e) {
      log(`FAIL espn ${label}: ${(e as Error).message}`)
      return fallback
    }
  }
  const days = Array.from({ length: 8 }, (_, i) => etDate(i))
  const [sched, stand, pstats, roster, lead, week] = await Promise.all([
    soft('schedule', json(get, `${API}/teams/${TEAM.id}/schedule`), null),
    soft('standings', json(get, API_STAND), null),
    soft('player stats', json(get, `${API}/teams/${TEAM.id}/athletes/statistics`), null),
    soft('roster', json(get, `${API}/teams/${TEAM.id}/roster`), null),
    soft('leaders', json(get, `${API_V3}/leaders`), null),
    Promise.all(days.map((d) => soft<ScoreDay | null>(`scores ${d}`, fetchScoreDay(get, d), null))),
  ])
  if (!prev && (!sched || !stand)) throw new Error('ESPN unavailable and no earlier copy')
  if (prev && !sched && !stand) return prev // nothing reachable: keep the earlier copy and its timestamp
  const schedule = sched ? parseSchedule(sched) : prev!.schedule
  const standings = stand ? parseStandings(stand) : prev!.standings
  const ps = pstats || roster ? parsePlayers(pstats, roster) : null
  const players = ps && pstats ? ps.players : (prev?.players ?? ps?.players ?? [])

  // Team stats for all 30 teams (for NBA ranks): slow-moving, so reuse a recent copy.
  let league = prev?.league ?? []
  let leagueAt = prev?.leagueAt
  if (!league.length || !leagueAt || Date.now() - new Date(leagueAt).getTime() > LEAGUE_TTL) {
    const rows = [...standings.east, ...standings.west]
    const got = await Promise.all(rows.map((r) => soft(`team stats ${r.team.abbr}`, json(get, `${API}/teams/${r.team.id}/statistics`).then((j) => ({ team: r.team, stats: { ...flat(j.results?.stats?.categories), opp_avgPoints: num(r.opp) } }) as LeagueTeam), null)))
    const ok = got.filter(Boolean) as LeagueTeam[]
    if (ok.length >= 28) {
      league = ok
      leagueAt = new Date().toISOString()
    }
  }

  // Box scores: the latest final and any game in progress. The next game's summary carries both teams' injuries.
  const games: Sports['games'] = {}
  const lastFinal = schedule.filter((g) => g.state === 'post').at(-1)
  const liveGame = schedule.find((g) => g.state === 'in')
  const upcoming = schedule.find((g) => g.state === 'pre' && new Date(g.tipoff).getTime() > Date.now() - 4 * 3600e3)
  let injuries = prev?.injuries ?? {}
  await Promise.all([
    ...([lastFinal, liveGame].filter(Boolean) as SchedGame[]).map(async (g) => {
      const d = await soft(`game ${g.id}`, fetchGame(get, g.id), prev?.games?.[g.id] ?? null)
      if (d) games[g.id] = d
    }),
    (async () => {
      const g = liveGame ?? upcoming
      if (!g) return
      const raw = await soft(`injuries ${g.id}`, fetchGameRaw(get, g.id), null)
      if (raw) injuries = parseGameInjuries(raw)
    })(),
  ])
  // ESPN's schedule leaves the score out until a game is final, so a live one takes it from the box score.
  const live = liveGame && games[liveGame.id]
  if (liveGame && live && live.state !== 'pre') Object.assign(liveGame, { state: live.state, detail: live.detail, us: live.us.score, them: live.them.score })
  for (const p of players) {
    const i = injuries[TEAM.abbr]?.find((x) => x.name === p.name)
    if (i) p.injury = { status: i.status, note: i.note, ret: i.ret }
  }
  const wk = days.map((d, i) => week[i] ?? prev?.week?.find((x) => x.date === d) ?? { date: d, games: [] })
  return {
    updatedAt: new Date().toISOString(),
    season: sched?.season?.displayName ?? prev?.season ?? '',
    coach: ps?.coach || prev?.coach || '',
    schedule,
    standings,
    players,
    team: league.length ? teamRanks(league) : (prev?.team ?? []),
    league,
    leagueAt,
    leaders: lead ? parseLeaders(lead) : (prev?.leaders ?? {}),
    scoreboard: wk[0].games,
    week: wk,
    games,
    injuries,
  }
}
