// Real scores, schedule, standings and stats from ESPN's public web pages.
// Each www.espn.com page embeds its data as JSON (window['__espnfitt__']); the
// parsers below turn that into the app's own types. They run in Node (the
// GitHub Action that builds the web app), in the iOS app via CapacitorHttp, and
// in `npm run dev` through the feed proxy. Pure functions, no DOM.
import type { Fetcher } from './adapters'

export const TEAM = { id: '18', abbr: 'NY', slug: 'ny' }
const ESPN = 'https://www.espn.com'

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
  leaders: Record<string, LeagueLeader[]> // pts, reb, ast, stl, blk, tpm
  scoreboard: ScoreGame[]
  week: ScoreDay[] // today (Eastern) and the next 7 days
  games: Record<string, GameDetail> // last game + live game box scores
  injuries: Record<string, { name: string; status: string; note: string; ret?: string }[]> // by ESPN team abbr
}

// ---------- helpers ----------
export function fitt<T = any>(html: string): T {
  const i = html.indexOf("window['__espnfitt__']=")
  if (i < 0) throw new Error('no page data')
  const start = i + "window['__espnfitt__']=".length
  const end = html.indexOf(';</script>', start)
  return JSON.parse(html.slice(start, end)).page.content
}
const num = (v: unknown) => {
  const n = parseFloat(String(v ?? '').replace(/[^\d.+-]/g, ''))
  return Number.isFinite(n) ? n : 0
}
const ref = (t: any): TeamRef => ({ id: String(t.id ?? ''), abbr: t.abbrev ?? t.abbreviation ?? '', name: t.displayName ?? '', short: t.shortDisplayName && t.shortDisplayName !== t.displayName ? t.shortDisplayName : (t.displayName ?? '').split(' ').pop() })
const slug = (name: string) =>
  name
    .split(' ')
    .filter((w: string) => !/^(jr\.?|sr\.?|ii|iii|iv)$/i.test(w))
    .pop()!
    .toLowerCase()
    .replace(/[^a-z]/g, '')
const leader = (x: any): Leader | undefined => (x?.athlete ? { name: x.athlete.shortName ?? x.athlete.name, value: num(x.value) } : undefined)
const absolute = (href: string) => (href?.startsWith('http') ? href : ESPN + (href ?? ''))

// ---------- parsers ----------
export function parseSchedule(c: any): SchedGame[] {
  const out: SchedGame[] = []
  for (const block of c.scheduleData.teamSchedule ?? []) {
    for (const e of [...(block.events?.post ?? []), ...(block.events?.pre ?? [])]) {
      const r = e.result ?? {}
      const state = (e.status?.state ?? e.time?.state ?? 'pre') as SchedGame['state']
      const link = e.time?.link ?? r.link ?? ''
      out.push({
        id: link.match(/gameId\/(\d+)/)?.[1] ?? e.date.date,
        tipoff: e.date.date,
        opp: ref(e.opponent),
        home: e.opponent.homeAwaySymbol !== '@',
        tv: (e.network ?? e.timeAndNetwork?.network ?? []).map((n: any) => n.name).filter(Boolean).join(' · '),
        state,
        detail: e.status?.detail ?? '',
        us: state !== 'pre' && r.currentTeamScore ? num(r.currentTeamScore) : undefined,
        them: state !== 'pre' && r.opponentTeamScore ? num(r.opponentTeamScore) : undefined,
        record: e.record || undefined,
        pts: leader(e.leaderPoints),
        reb: leader(e.leaderRebounds),
        ast: leader(e.leaderAssists),
        link,
        type: e.competitionKey && e.competitionKey !== 'STD' ? 'cup' : e.seasonType?.abbreviation === 'post' ? 'post' : e.seasonType?.abbreviation === 'pre' ? 'pre' : 'reg',
      })
    }
  }
  return out.sort((a, b) => a.tipoff.localeCompare(b.tipoff))
}

export function parseStandings(c: any): { east: StandRow[]; west: StandRow[] } {
  const g = c.standings.groups
  const idx: Record<string, number> = Object.fromEntries(Object.entries(g.headers).map(([k, v]: [string, any]) => [k, v.i]))
  const col = (s: string[], k: string) => (idx[k] === undefined ? '' : (s[idx[k]] ?? ''))
  const conf = (grp: any): StandRow[] =>
    grp.standings
      .map((r: any) => ({
        team: ref(r.team),
        seed: num(col(r.stats, 'playoffseed')),
        w: num(col(r.stats, 'wins')),
        l: num(col(r.stats, 'losses')),
        pct: col(r.stats, 'winpercent'),
        gb: col(r.stats, 'gamesbehind'),
        home: col(r.stats, 'home'),
        away: col(r.stats, 'road'),
        div: col(r.stats, 'vsdiv'),
        conf: col(r.stats, 'vsconf'),
        l10: col(r.stats, 'lasttengames'),
        strk: col(r.stats, 'streak'),
        ppg: col(r.stats, 'avgpointsfor'),
        opp: col(r.stats, 'avgpointsagainst'),
        diff: col(r.stats, 'differential'),
        clinch: r.team.clincher ?? undefined,
      }))
      .sort((a: StandRow, b: StandRow) => a.seed - b.seed || b.w - b.l - (a.w - a.l))
  const groups = g.groups as any[]
  return { east: conf(groups.find((x) => /east/i.test(x.name)) ?? groups[0]), west: conf(groups.find((x) => /west/i.test(x.name)) ?? groups[1]) }
}

export function parseTeamStats(c: any, roster: any): { players: PlayerLine[]; coach: string } {
  const s = c.stats
  const bio = new Map<string, any>((roster?.roster?.athletes ?? []).map((a: any) => [String(a.id), a]))
  const byId = new Map<string, any>()
  for (const group of s.playerStats as any[][]) {
    for (const row of group) {
      const id = row.athlete.uid?.split('a:')[1] ?? row.athlete.name
      const cur = byId.get(id) ?? { athlete: row.athlete, stats: {} as Record<string, number> }
      for (const st of row.statGroups.stats) cur.stats[st.abbreviation] = num(st.displayValue)
      byId.set(id, cur)
    }
  }
  const players = [...byId.entries()].map(([id, { athlete, stats: x }]) => {
    const b = bio.get(id) ?? {}
    const efg = x.FGA ? ((x.FGM + 0.5 * x['3PM']) / x.FGA) * 100 : 0
    const ts = x.FGA + x.FTA ? (x.PTS / (2 * (x.FGA + 0.44 * x.FTA))) * 100 : 0
    return {
      id,
      key: slug(athlete.name),
      name: athlete.name,
      short: athlete.shortName,
      pos: athlete.position ?? b.position ?? '',
      jersey: b.jersey ?? '',
      age: b.age,
      height: b.height,
      weight: b.weight,
      college: b.college,
      exp: b.experience,
      headshot: athlete.headshot ?? b.headshot,
      gp: x.GP,
      gs: x.GS,
      min: x.MIN,
      pts: x.PTS,
      oreb: x.OR,
      dreb: x.DR,
      reb: x.REB,
      ast: x.AST,
      stl: x.STL,
      blk: x.BLK,
      to: x.TO,
      pf: x.PF,
      astTo: x['AST/TO'],
      fgm: x.FGM,
      fga: x.FGA,
      fgPct: x['FG%'],
      tpm: x['3PM'],
      tpa: x['3PA'],
      tpPct: x['3P%'],
      ftm: x.FTM,
      fta: x.FTA,
      ftPct: x['FT%'],
      efg: Math.round(efg * 10) / 10,
      ts: Math.round(ts * 10) / 10,
    } satisfies PlayerLine
  })
  // Players on the roster with no games yet still belong on the roster list.
  for (const [id, b] of bio) {
    if (byId.has(id)) continue
    players.push({ id, key: slug(b.name), name: b.name, short: b.shortName, pos: b.position, jersey: b.jersey, age: b.age, height: b.height, weight: b.weight, college: b.college, exp: b.experience, headshot: b.headshot, gp: 0, gs: 0, min: 0, pts: 0, oreb: 0, dreb: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0, pf: 0, astTo: 0, fgm: 0, fga: 0, fgPct: 0, tpm: 0, tpa: 0, tpPct: 0, ftm: 0, fta: 0, ftPct: 0, efg: 0, ts: 0 })
  }
  players.sort((a, b) => b.pts - a.pts || b.min - a.min)
  return { players, coach: roster?.roster?.coach?.description ?? '' }
}

export function parseLeagueTeams(off: any, def: any): LeagueTeam[] {
  const map = new Map<string, LeagueTeam>()
  for (const row of off.teamStats) map.set(row.team.id, { team: ref(row.team), stats: Object.fromEntries(row.stats.map((s: any) => [s.name, num(s.value)])) })
  for (const row of def?.teamStats ?? []) {
    const t = map.get(row.team.id)
    if (t) for (const s of row.stats) t.stats['opp_' + s.name.replace('threePointFieldGoalPct', 'threePointPct')] = num(s.value)
  }
  return [...map.values()]
}

// The Knicks' numbers with where they rank among all 30 teams.
const TEAM_KEYS: [string, string, boolean?][] = [
  ['avgPoints', 'Points'],
  ['opp_avgPoints', 'Points allowed', true],
  ['diff', 'Point differential'],
  ['fieldGoalPct', 'Field goal %'],
  ['opp_fieldGoalPct', 'Opponent FG %', true],
  ['threePointPct', '3-point %'],
  ['avgThreePointFieldGoalsMade', '3s made'],
  ['avgThreePointFieldGoalsAttempted', '3s attempted'],
  ['opp_threePointPct', 'Opponent 3P %', true],
  ['freeThrowPct', 'Free throw %'],
  ['avgFreeThrowsAttempted', 'Free throws attempted'],
  ['avgRebounds', 'Rebounds'],
  ['avgOffensiveRebounds', 'Offensive rebounds'],
  ['avgDefensiveRebounds', 'Defensive rebounds'],
  ['opp_avgRebounds', 'Rebounds allowed', true],
  ['avgAssists', 'Assists'],
  ['avgSteals', 'Steals'],
  ['avgBlocks', 'Blocks'],
  ['avgTurnovers', 'Turnovers', true],
  ['opp_avgTurnovers', 'Turnovers forced'],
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

export function parseLeaders(c: any, stat: string, n = 10): LeagueLeader[] {
  return (c.statistics.playerStats as any[])
    .map((r) => ({ name: r.athlete.name, team: r.athlete.team, value: num(r.stats.find((s: any) => s.name === stat)?.value) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, n)
}

export function parseScoreboard(c: any): ScoreGame[] {
  return (c.scoreboard.evts ?? []).map((e: any) => {
    const pre = e.status?.state === 'pre'
    const side = (home: boolean): ScoreSide => {
      const t = e.competitors.find((x: any) => !!x.isHome === home) ?? {}
      return { id: String(t.id ?? ''), abbr: t.abbrev, name: t.shortDisplayName ?? t.displayName, score: pre ? undefined : num(t.score), record: t.records?.[0]?.summary, lines: pre ? undefined : (home ? e.lnescrs?.hme : e.lnescrs?.awy) }
    }
    const leaders = (e.ldrs ?? []).slice(0, 2).map((l: any) => ({ name: l.shortName ?? l.name, team: l.teamAbbrev ?? '', line: (l.stats ?? []).map((x: any) => `${x.value} ${x.label}`).join(', ') }))
    return { id: e.id, tipoff: e.date, state: e.status?.state ?? 'pre', detail: e.status?.detail ?? '', tv: (e.broadcasts ?? []).map((b: any) => b.name ?? b.shortName).filter(Boolean).slice(0, 2).join(' · '), away: side(false), home: side(true), link: absolute(e.link), leaders: leaders.length ? leaders : undefined }
  })
}

/** ESPN's public scoreboard API (JSON, CORS-enabled) -> the same shape. Used by the web app for live scores. */
export function parseScoreApi(j: any): ScoreGame[] {
  return (j.events ?? []).map((e: any) => {
    const comp = e.competitions?.[0] ?? {}
    const st = e.status?.type ?? {}
    const pre = st.state === 'pre'
    const side = (ha: string): ScoreSide => {
      const t = (comp.competitors ?? []).find((x: any) => x.homeAway === ha) ?? {}
      return { id: String(t.team?.id ?? ''), abbr: t.team?.abbreviation ?? '', name: t.team?.shortDisplayName ?? t.team?.displayName ?? '', score: pre ? undefined : num(t.score), record: t.records?.[0]?.summary, lines: pre ? undefined : (t.linescores ?? []).map((l: any) => num(l.value ?? l.displayValue)) }
    }
    const leaders = (comp.competitors ?? [])
      .map((t: any) => {
        const l = t.leaders?.find((x: any) => x.name === 'points' || x.name === 'pointsPerGame')?.leaders?.[0]
        return l ? { name: l.athlete?.shortName ?? '', team: t.team?.abbreviation ?? '', line: `${l.displayValue} ${pre ? 'PPG' : 'PTS'}` } : null
      })
      .filter(Boolean)
    return {
      id: String(e.id),
      tipoff: e.date,
      state: st.state ?? 'pre',
      detail: st.shortDetail ?? st.detail ?? '',
      tv: [...new Set((comp.broadcasts ?? []).flatMap((b: any) => b.names ?? []))].slice(0, 2).join(' · '),
      away: side('away'),
      home: side('home'),
      link: e.links?.[0]?.href ?? `${ESPN}/nba/game/_/gameId/${e.id}`,
      leaders: leaders.length ? leaders : undefined,
    }
  })
}

/** YYYYMMDD in US Eastern time (the NBA's calendar day), offset by `plus` days. */
export function etDate(plus = 0, now = Date.now()) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now + plus * 864e5))
  return p.replace(/-/g, '')
}
export async function fetchScoreDay(get: Fetcher, date: string): Promise<ScoreDay> {
  return { date, games: parseScoreboard(fitt(await get(`${ESPN}/nba/scoreboard/_/date/${date}`))) }
}

export function parseInjuries(c: any): Sports['injuries'] {
  const out: Sports['injuries'] = {}
  for (const t of c.injuries ?? []) {
    const abbr = (t.logo?.match(/500\/(\w+)\.png/)?.[1] ?? '').toUpperCase()
    out[abbr] = (t.items ?? []).map((i: any) => ({
      name: i.athlete?.name,
      status: i.statusDesc ?? i.type?.description ?? '',
      // Keep it to the injury itself: "Left ankle sprain", not the full report.
      note: shortNote(i.description ?? ''),
      ret: i.date || undefined,
    }))
  }
  return out
}
function shortNote(d: string) {
  const s = d.replace(/^\w{3} \d{1,2}: /, '')
  const m = s.match(/\(([^)]{3,40})\)/)
  if (m) return m[1][0].toUpperCase() + m[1].slice(1)
  return s.split(/(?<=\.)\s/)[0].slice(0, 110)
}

const BOX_COLS = ['min', 'pts', 'fg', 'tp', 'ft', 'reb', 'ast', 'to', 'stl', 'blk', 'oreb', 'dreb', 'pf', 'pm'] as const
export function parseGame(c: any, link = ''): GameDetail {
  const g = c.gamepackage
  const strip = g.gmStrp
  const teams = strip.tms as any[]
  const usT = teams.find((t) => String(t.id) === TEAM.id) ?? teams[0]
  const themT = teams.find((t) => t !== usT) ?? teams[1]
  const side = (t: any) => ({ abbr: t.abbrev, name: t.shortDisplayName, score: num(t.score), lines: (t.linescores ?? []).map((l: any) => num(l.displayValue)), record: t.records?.[0]?.summary, home: !!t.isHome })
  const box = (away: boolean): BoxPlayer[] =>
    (g.shtChrt?.athlts ?? [])
      .filter((a: any) => !!a.athlete.isAway === away)
      .map((a: any) => {
        const row = Object.fromEntries(BOX_COLS.map((k, i) => [k, a.stats?.[i] ?? ''])) as Record<(typeof BOX_COLS)[number], string>
        return { name: a.athlete.displayName, short: a.athlete.shortName, pos: a.athlete.position?.abbreviation ?? '', starter: !!a.starter, dnp: a.didNotPlay ? (a.reason ?? 'DNP').toLowerCase().replace(/^\w/, (m: string) => m.toUpperCase()) : undefined, ...row }
      })
  const usAway = !usT.isHome
  const plays = ((g.plys ?? []) as any[]).slice(-40).reverse()
  const st = strip.status ?? {}
  const last = plays[0]
  const wp = last?.wnPrb ?? Object.values<any>(g.wnPrb?.pts ?? {}).at(-1)?.a
  const usHomeProb = wp === undefined ? undefined : usT.isHome ? wp : 100 - wp
  return {
    id: strip.gid,
    state: strip.statusState ?? st.state,
    detail: st.det ?? st.desc ?? '',
    period: last?.prd ?? 0,
    clock: last?.clck ?? '',
    us: side(usT),
    them: side(themT),
    box: { us: box(usAway), them: box(!usAway) },
    plays: plays.slice(0, 25).map((p) => ({ t: `${p.prd <= 4 ? 'Q' + p.prd : 'OT' + (p.prd - 4)} ${p.clck}`, text: p.txt, us: String(p.tm) === TEAM.id, scoring: !!p.scrng, score: usT.isHome ? `${p.hmScr}-${p.awyScr}` : `${p.awyScr}-${p.hmScr}` })),
    // ESPN's win probability is for the home team.
    winProb: usHomeProb === undefined ? undefined : Math.round(usHomeProb),
    venue: g.gmInfo?.loc,
    attendance: g.gmInfo?.attnd,
    link: link || `${ESPN}/nba/game/_/gameId/${strip.gid}`,
  }
}

// ---------- fetch everything ----------
const LEADER_STATS: [string, string][] = [
  ['pts', 'avgPoints'],
  ['reb', 'avgRebounds'],
  ['ast', 'avgAssists'],
  ['stl', 'avgSteals'],
  ['blk', 'avgBlocks'],
  ['tpm', 'avgThreePointFieldGoalsMade'],
]
const LEADER_TABLE: Record<string, string> = { avgPoints: 'offensive', avgAssists: 'offensive', avgThreePointFieldGoalsMade: 'offensive', avgRebounds: 'general', avgSteals: 'defensive', avgBlocks: 'defensive' }

export async function fetchGame(get: Fetcher, id: string) {
  return parseGame(fitt(await get(`${ESPN}/nba/game/_/gameId/${id}`)))
}

// ESPN turns away bursts of requests: run at most 3 at a time and retry twice.
function polite(get: Fetcher, max = 3): Fetcher {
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
      for (let attempt = 0; ; attempt++) {
        try {
          const text = await get(url)
          if (url.startsWith(ESPN) && !text.includes("window['__espnfitt__']=")) throw new Error(`no page data (${text.length} bytes: ${text.slice(0, 80).replace(/\s+/g, ' ')})`)
          return text
        } catch (e) {
          if (attempt >= 2) throw e
          await new Promise((r) => setTimeout(r, 2500 * (attempt + 1)))
        }
      }
    } finally {
      done()
    }
  }
}

const SCORE_API = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard'
/** The week of scores in one request from ESPN's JSON API, falling back to one page per day. */
async function fetchWeek(get: Fetcher, days: string[], log: (s: string) => void): Promise<ScoreDay[]> {
  try {
    const all = parseScoreApi(JSON.parse(await get(`${SCORE_API}?dates=${days[0]}-${days[days.length - 1]}&limit=300`)))
    if (!all.length) throw new Error('empty')
    return days.map((d) => ({ date: d, games: all.filter((g) => etDate(0, new Date(g.tipoff).getTime()) === d) }))
  } catch (e) {
    log(`scores API unavailable (${(e as Error).message}), reading pages`)
    const out: ScoreDay[] = []
    for (const d of days) out.push(await fetchScoreDay(get, d).catch(() => ({ date: d, games: [] })))
    return out
  }
}

export async function fetchSports(rawGet: Fetcher, log: (s: string) => void = () => {}, prev?: Sports | null): Promise<Sports> {
  const get = polite(rawGet)
  const page = async (path: string) => fitt(await get(ESPN + path))
  const soft = async <T,>(label: string, p: Promise<T>, fallback: T) => {
    try {
      return await p
    } catch (e) {
      log(`FAIL espn ${label}: ${(e as Error).message}`)
      return fallback
    }
  }
  const days = Array.from({ length: 8 }, (_, i) => etDate(i))
  // Every section is optional: when ESPN turns one away, the last good copy (`prev`) fills in.
  const [sched, stand, tstats, roster, lteam, lopp, inj] = await Promise.all([
    soft('schedule', page(`/nba/team/schedule/_/name/${TEAM.slug}`), null),
    soft('standings', page('/nba/standings'), null),
    soft('knicks stats', page(`/nba/team/stats/_/name/${TEAM.slug}`), null),
    soft('roster', page(`/nba/team/roster/_/name/${TEAM.slug}`), null),
    soft('team stats', page('/nba/stats/team'), null),
    soft('opponent stats', page('/nba/stats/team/_/view/opponent'), null),
    soft('injuries', page('/nba/injuries'), null),
  ])
  if (!prev && (!sched || !stand || !tstats)) throw new Error('ESPN unavailable and no earlier copy')
  const schedule = sched ? parseSchedule(sched) : prev!.schedule
  const ps = tstats ? parseTeamStats(tstats, roster) : { players: prev!.players, coach: prev!.coach }
  const players = ps.players
  const league = lteam ? parseLeagueTeams(lteam, lopp) : (prev?.league ?? [])
  const injuries = inj ? parseInjuries(inj) : (prev?.injuries ?? {})
  if (tstats)
    for (const p of players) {
      const i = injuries[TEAM.abbr.toUpperCase()]?.find((x) => x.name === p.name)
      if (i) p.injury = { status: i.status, note: i.note, ret: i.ret }
    }
  const leaders: Sports['leaders'] = {}
  await Promise.all(
    LEADER_STATS.map(async ([k, stat]) => {
      leaders[k] = await soft(`leaders ${k}`, page(`/nba/stats/player/_/table/${LEADER_TABLE[stat]}/sort/${stat}/dir/desc`).then((c) => parseLeaders(c, stat)), prev?.leaders?.[k] ?? [])
    }),
  )
  // Box scores: the most recent final and any game in progress.
  const games: Sports['games'] = {}
  const want = [schedule.filter((g) => g.state === 'post').at(-1), schedule.find((g) => g.state === 'in')].filter(Boolean) as SchedGame[]
  await Promise.all(
    want.map(async (g) => {
      const d = await soft(`game ${g.id}`, fetchGame(get, g.id), prev?.games?.[g.id] ?? null)
      if (d) games[g.id] = d
    }),
  )
  const week = await fetchWeek(get, days, log)
  const season = String(sched?.scheduleData?.metadata?.pageHeading ?? '').match(/(\d{4}-\d{2})/)?.[1] ?? prev?.season ?? ''
  return {
    updatedAt: new Date().toISOString(),
    season,
    coach: ps.coach || prev?.coach || '',
    schedule,
    standings: stand ? parseStandings(stand) : prev!.standings,
    players,
    team: league.length ? teamRanks(league) : (prev?.team ?? []),
    league,
    leaders,
    scoreboard: week[0]?.games ?? [],
    week: week.some((d) => d.games.length) ? week : (prev?.week ?? week),
    games,
    injuries,
  }
}
