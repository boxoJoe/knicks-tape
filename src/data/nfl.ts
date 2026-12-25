// The New York Giants and the rest of the NFL from ESPN's public data API
// (site.api.espn.com: JSON, readable from any web page). Pure functions, no DOM,
// so the same code runs in the browser, in the iOS app and in Node (the GitHub
// Action that prebuilds giants.json every 20 minutes).
import type { Fetcher } from './adapters.ts'

export const NYG = { id: '19', abbr: 'NYG' }
const API = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl'
const STAND = 'https://site.api.espn.com/apis/v2/sports/football/nfl/standings?level=3'
const ESPN = 'https://www.espn.com/nfl'

// ---------- types ----------
export type GameState = 'pre' | 'in' | 'post'
export interface NflTeam {
  id: string
  abbr: string
  name: string // "Cleveland Browns"
  short: string // "Browns"
}
export interface NflGame {
  id: string
  week: number
  weekText: string // "Week 15", "Wild Card"
  seasonType: number // 1 pre, 2 regular, 3 post
  date: string // ISO kickoff
  opp: NflTeam
  home: boolean
  tv: string
  state: GameState
  detail: string
  us?: number
  them?: number
  record?: string // Giants record after the game
  link: string
}
export interface StandTeam {
  team: NflTeam
  conf: 'AFC' | 'NFC'
  div: string // "NFC East"
  w: number
  l: number
  t: number
  pct: string
  seed: number
  clinch?: string // z, y, x, e (eliminated) …
  pf: number
  pa: number
  diff: string
  strk: string
  home: string
  road: string
  divRec: string
  confRec: string
  gb: string
}
export interface Injury {
  id: string
  name: string
  pos: string
  jersey?: string
  status: string // Out, Questionable, Doubtful, Injured Reserve…
  body?: string // Knee, Hamstring…
  detail?: string
  side?: string
  ret?: string // expected return date (ESPN's estimate)
  date?: string
  note?: string // ESPN's one-line report
}
export interface DepthSlot {
  pos: string // QB, WR1, LDE…
  label: string
  players: { id: string; name: string; inj?: string }[]
}
export interface DepthUnit {
  unit: 'Offense' | 'Defense' | 'Special teams'
  formation: string
  slots: DepthSlot[]
}
export interface RosterPlayer {
  id: string
  name: string
  jersey: string
  pos: string
  group: 'offense' | 'defense' | 'special' | 'ir' | 'ps' | 'suspended'
  age?: number
  height?: string
  weight?: string
  college?: string
  exp?: number
  headshot?: string
  status?: string // injury status, if any
  salary?: number // this season's salary (ESPN), not the cap hit
  through?: number // last season under contract
}
export interface Move {
  date: string
  text: string
}
export interface DraftPick {
  round: number
  pick: number // within the round
  overall: number
  note?: string // "from DAL" …
}
export interface CapSpace {
  space: number // this season, dollars (negative = over)
  next?: number // next season
  at: string
}
export interface Episode {
  title: string
  date: string
  audio: string
  mins?: number
  link?: string
}
export interface Podcast {
  id: string
  show: string
  link?: string
  feed?: string
  episodes: Episode[]
}
export interface Leader {
  id: string
  name: string
  short: string
  pos: string
  value: string // the headline number
  line: string // "133/228, 1,760 yds, 7 TD, 6 INT"
  headshot?: string
}
export interface LeaderCat {
  key: string
  label: string
  players: Leader[]
}
export interface LeagueTeam {
  team: NflTeam
  s: Record<string, number> // "scoring.totalPointsPerGame", "opp.rushing.rushingYardsPerGame", …
}
export interface Situation {
  possession?: string // team id with the ball
  down?: number
  distance?: number
  yardLine?: number // 0-100 from the away team's goal line (left of the field drawing)
  downDistance?: string // "3rd & 4 at NYG 35"
  shortDownDistance?: string
  redZone?: boolean
  homeTimeouts?: number
  awayTimeouts?: number
  lastPlay?: string
}
export interface Side {
  id: string
  abbr: string
  name: string
  short: string
  score?: number
  record?: string
  lines?: number[]
  winner?: boolean
}
export interface ScoreGame {
  id: string
  date: string
  state: GameState
  detail: string // "Final", "Q3 4:12", "Sun 1:00 PM"
  tv: string
  away: Side
  home: Side
  odds?: string
  situation?: Situation
  link: string
}
export interface ScoreWeek {
  label: string // "Week 15"
  number: number
  seasonType: number
  games: ScoreGame[]
}
export interface Drive {
  id: string
  team: string // abbr
  result: string // "Touchdown", "Punt"…
  desc: string // "8 plays, 75 yards, 4:12"
  start: string // "NYG 25"
  end: string
  score: boolean
  plays: { text: string; dd?: string; clock: string; period: number; scoring?: boolean }[]
}
export interface ScorePlay {
  period: number
  clock: string
  team: string // abbr
  type: string // TD, FG, SF…
  text: string
  away: number
  home: number
}
export interface BoxGroup {
  name: string // passing, rushing…
  labels: string[]
  rows: { id: string; name: string; stats: string[] }[]
}
export interface GameDetail {
  id: string
  state: GameState
  detail: string
  period: number
  clock: string
  away: Side
  home: Side
  situation?: Situation
  current?: Drive
  drives: Drive[]
  scoring: ScorePlay[]
  winProb: number[] // home team's win %, sampled through the game
  teamStats: { label: string; away: string; home: string }[]
  box: { away: BoxGroup[]; home: BoxGroup[] }
  injuries: Record<string, Injury[]> // by team abbr
  predictor?: { home: number; away: number }
  odds?: { line: string; ou?: number }
  venue?: string
  weather?: string
  tv?: string
  link: string
}
export interface Giants {
  updatedAt: string
  season: number
  schedule: NflGame[]
  bye?: number
  standings: StandTeam[]
  week: ScoreWeek | null
  depth: DepthUnit[]
  roster: RosterPlayer[]
  coach?: string
  injuries: Injury[]
  /** The league injury report for the teams the Giants play now and next, by team abbr. */
  report?: Record<string, Injury[]>
  leaders: LeaderCat[]
  league: LeagueTeam[]
  leagueAt?: string
  games: Record<string, GameDetail>
  moves?: Move[]
  picks?: DraftPick[] // the Giants' picks in the next draft, once ESPN lists the order
  draftYear?: number
  cap?: CapSpace
  podcasts?: Podcast[]
}

export const EMPTY_GIANTS: Giants = { updatedAt: '', season: 0, schedule: [], standings: [], week: null, depth: [], roster: [], injuries: [], leaders: [], league: [], games: {} }

// ---------- helpers ----------
/* eslint-disable @typescript-eslint/no-explicit-any */
const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/,/g, ''))
  return Number.isFinite(n) ? n : 0
}
const team = (t: any): NflTeam => ({
  id: String(t?.id ?? ''),
  abbr: t?.abbreviation ?? '',
  name: t?.displayName ?? '',
  short: t?.shortDisplayName ?? t?.nickname ?? t?.name ?? String(t?.displayName ?? '').split(' ').pop() ?? '',
})
const score = (s: any) => (s === undefined || s === null ? undefined : typeof s === 'object' ? num(s.value ?? s.displayValue) : num(s))
const tvOf = (b: any[] | undefined) => {
  const names = (b ?? []).flatMap((x: any) => x?.media?.shortName ?? x?.names ?? x?.media?.name ?? []).filter(Boolean)
  return [...new Set(names as string[])].join(' / ')
}
const gameLink = (id: string) => `${ESPN}/game/_/gameId/${id}`
const stateOf = (st: any): GameState => (st?.type?.state === 'in' ? 'in' : st?.type?.state === 'post' ? 'post' : 'pre')

/** "NYG 35" -> 0-100 from the away goal line. */
function fieldX(text: string | undefined, awayAbbr: string): number | undefined {
  if (!text) return undefined
  const m = text.match(/([A-Z]{2,3})?\s*(\d{1,2})/)
  if (!m) return undefined
  const n = Number(m[2])
  if (n === 50 || !m[1]) return n
  return m[1] === awayAbbr ? n : 100 - n
}

function parseSituation(s: any, awayAbbr: string): Situation | undefined {
  if (!s) return undefined
  const spot = s.possessionText ?? s.downDistanceText?.split(' at ')[1]
  return {
    possession: s.possession ? String(s.possession) : undefined,
    down: s.down > 0 ? s.down : undefined,
    distance: s.distance > 0 ? s.distance : undefined,
    yardLine: fieldX(spot, awayAbbr),
    downDistance: s.downDistanceText || undefined,
    shortDownDistance: s.shortDownDistanceText || undefined,
    redZone: !!s.isRedZone,
    homeTimeouts: s.homeTimeouts,
    awayTimeouts: s.awayTimeouts,
    lastPlay: s.lastPlay?.text || undefined,
  }
}

// ---------- parsers ----------
export function parseSchedule(j: any): NflGame[] {
  return (j?.events ?? []).map((e: any) => {
    const c = e.competitions?.[0] ?? {}
    const me = c.competitors?.find((x: any) => String(x.team?.id) === NYG.id) ?? c.competitors?.[0]
    const op = c.competitors?.find((x: any) => x !== me) ?? {}
    const state = stateOf(c.status)
    const us = score(me?.score)
    const them = score(op?.score)
    return {
      id: String(e.id),
      week: e.week?.number ?? 0,
      weekText: e.week?.text ?? '',
      seasonType: Number(e.seasonType?.type ?? 2),
      date: e.date,
      opp: team(op.team),
      home: me?.homeAway === 'home',
      tv: tvOf(c.broadcasts),
      state,
      detail: c.status?.type?.shortDetail ?? c.status?.type?.detail ?? '',
      us: state === 'pre' ? undefined : us,
      them: state === 'pre' ? undefined : them,
      record: state === 'post' ? me?.record?.find?.((r: any) => r.type === 'total')?.displayValue : undefined,
      link: e.links?.[0]?.href ?? gameLink(String(e.id)),
    } satisfies NflGame
  })
}

export function parseStandings(j: any): StandTeam[] {
  const out: StandTeam[] = []
  for (const conf of j?.children ?? []) {
    const cAbbr = /national/i.test(conf.name) ? 'NFC' : 'AFC'
    for (const div of conf.children ?? []) {
      for (const e of div.standings?.entries ?? []) {
        const st: Record<string, any> = {}
        for (const s of e.stats ?? []) st[s.name ?? s.type ?? s.displayName] = s.displayValue ?? s.summary ?? s.value
        out.push({
          team: team(e.team),
          conf: cAbbr,
          div: div.name,
          w: num(st.wins),
          l: num(st.losses),
          t: num(st.ties),
          pct: st.winPercent ?? '',
          seed: num(st.playoffSeed),
          clinch: st.clincher && st.clincher !== '-' ? st.clincher : undefined,
          pf: num(st.pointsFor),
          pa: num(st.pointsAgainst),
          diff: String(st.differential ?? st.pointDifferential ?? ''),
          strk: st.streak ?? '',
          home: st.Home ?? '',
          road: st.Road ?? '',
          divRec: st['vs. Div.'] ?? st.divisionRecord ?? '',
          confRec: st['vs. Conf.'] ?? '',
          gb: st.gamesBehind ?? '',
        })
      }
    }
  }
  return out
}

const pctOf = (r: StandTeam) => (r.w + r.t / 2) / Math.max(1, r.w + r.l + r.t)
/** Division table, best first. */
export const divisionTable = (rows: StandTeam[], div: string) => rows.filter((r) => r.div === div).sort((a, b) => pctOf(b) - pctOf(a) || a.seed - b.seed)
/** Conference by playoff seed (1-7 are in). */
export const confTable = (rows: StandTeam[], conf: 'AFC' | 'NFC') => rows.filter((r) => r.conf === conf).sort((a, b) => (a.seed || 99) - (b.seed || 99))
/**
 * Draft order if the season ended today: non-playoff teams worst first, then
 * playoff teams. Ties broken by point differential (the NFL uses strength of
 * schedule, which ESPN's free API doesn't give).
 */
export function draftOrder(rows: StandTeam[]) {
  const out = rows.filter((r) => !r.seed || r.seed > 7)
  const inn = rows.filter((r) => r.seed && r.seed <= 7)
  const by = (a: StandTeam, b: StandTeam) => pctOf(a) - pctOf(b) || num(a.diff) - num(b.diff)
  return [...out.sort(by), ...inn.sort(by)]
}

export function parseInjuries(list: any[]): Injury[] {
  return (list ?? []).map((i: any) => {
    const clean = (v?: string) => (v && v !== 'Not Specified' ? v : undefined)
    // A healthy scratch on game day comes through as "Out" with "Coach's Decision".
    const scratch = /coach/i.test(i.details?.type ?? '')
    const note = String(i.shortComment ?? '').trim()
    return {
      id: String(i.athlete?.id ?? i.athlete?.links?.[0]?.href?.match(/\/id\/(\d+)/)?.[1] ?? i.id ?? ''),
      name: i.athlete?.displayName ?? '',
      pos: i.athlete?.position?.abbreviation ?? '',
      jersey: i.athlete?.jersey,
      status: scratch ? 'Inactive' : (i.status ?? i.type?.description ?? ''),
      body: scratch ? undefined : clean(i.details?.type),
      detail: scratch ? undefined : clean(i.details?.detail),
      side: scratch ? undefined : clean(i.details?.side),
      ret: i.details?.returnDate,
      date: i.date,
      note: note && !/^inactive$/i.test(note) ? note.slice(0, 220) : undefined,
    }
  })
}
/** The league-wide report (every team, not capped like the game summary's five a side), by team abbr. */
export function parseLeagueInjuries(j: any): Record<string, Injury[]> {
  const out: Record<string, Injury[]> = {}
  for (const t of j?.injuries ?? []) {
    const abbr = t.injuries?.find((i: any) => i.athlete?.team?.abbreviation)?.athlete?.team?.abbreviation
    if (!abbr) continue
    out[abbr] = parseInjuries(t.injuries)
      .filter((i) => i.name && i.status && !/^active$/i.test(i.status))
      .sort((a, b) => injuryRank(a.status) - injuryRank(b.status))
  }
  return out
}
/** One list from the league report, the game report and the roster's long-term list, without repeats. */
export function mergeInjuries(...lists: (Injury[] | undefined)[]): Injury[] {
  const seen = new Map<string, Injury>()
  for (const l of lists)
    for (const i of l ?? []) {
      const k = i.name.toLowerCase()
      const had = seen.get(k)
      if (!had) seen.set(k, i)
      else seen.set(k, { ...i, ...Object.fromEntries(Object.entries(had).filter(([, v]) => v !== undefined && v !== '')) } as Injury)
    }
  return [...seen.values()].sort((a, b) => injuryRank(a.status) - injuryRank(b.status))
}
const INJ_ORDER = ['Out', 'Doubtful', 'Questionable', 'Day-To-Day', 'Probable', 'Inactive', 'Injured Reserve', 'Physically Unable to Perform', 'Suspension']
export const injuryRank = (s: string) => {
  const i = INJ_ORDER.findIndex((x) => s.toLowerCase().startsWith(x.toLowerCase()))
  return i < 0 ? 50 : i
}

export function parseDepth(j: any): DepthUnit[] {
  return (j?.depthchart ?? []).map((d: any) => {
    const keys = Object.keys(d.positions ?? {})
    const unit: DepthUnit['unit'] = keys.includes('qb') ? 'Offense' : keys.includes('pk') || keys.includes('p') ? 'Special teams' : 'Defense'
    return {
      unit,
      formation: d.name ?? '',
      slots: keys.map((k) => {
        const p = d.positions[k]
        return {
          pos: k.toUpperCase(),
          label: p.position?.displayName ?? k,
          players: (p.athletes ?? []).slice(0, 4).map((a: any) => ({ id: String(a.id), name: a.displayName, inj: a.injuries?.[0]?.status })),
        }
      }),
    }
  })
}

export function parseRoster(j: any): { roster: RosterPlayer[]; coach?: string } {
  const GROUP: Record<string, RosterPlayer['group']> = { offense: 'offense', defense: 'defense', specialTeam: 'special', injuredReserveOrOut: 'ir', practiceSquad: 'ps', suspended: 'suspended' }
  const roster: RosterPlayer[] = []
  for (const g of j?.athletes ?? []) {
    for (const a of g.items ?? []) {
      roster.push({
        id: String(a.id),
        name: a.displayName,
        jersey: a.jersey ?? '',
        pos: a.position?.abbreviation ?? '',
        group: GROUP[g.position] ?? 'offense',
        age: a.age,
        height: a.displayHeight,
        weight: a.displayWeight,
        college: a.college?.name,
        exp: a.experience?.years,
        headshot: a.headshot?.href,
        status: a.injuries?.[0]?.status,
        salary: a.contract?.salary || undefined,
        through: a.contract?.signedThrough || undefined,
      })
    }
  }
  const c = j?.coach?.[0]
  return { roster, coach: c ? `${c.firstName} ${c.lastName}` : undefined }
}

// Player leaders: which stats make up each category's one-line summary.
const LINE: Record<string, [string, string][]> = {
  passing: [['completions', '/'], ['passingAttempts', ', '], ['passingYards', ' yds, '], ['passingTouchdowns', ' TD, '], ['interceptions', ' INT, '], ['QBRating', ' rtg']],
  rushing: [['rushingAttempts', ' car, '], ['rushingYards', ' yds, '], ['yardsPerRushAttempt', ' avg, '], ['rushingTouchdowns', ' TD']],
  receiving: [['receptions', ' rec ('], ['receivingTargets', ' tgt), '], ['receivingYards', ' yds, '], ['receivingTouchdowns', ' TD']],
  defensive: [['totalTackles', ' tkl, '], ['sacks', ' sacks, '], ['tacklesForLoss', ' TFL, '], ['passesDefended', ' PD, '], ['interceptions', ' INT']],
  kicking: [['fieldGoalsMade', '/'], ['fieldGoalAttempts', ' FG, '], ['longFieldGoalMade', ' long, '], ['extraPointsMade', '/'], ['extraPointAttempts', ' XP']],
  punting: [['punts', ' punts, '], ['grossAvgPuntYards', ' avg, '], ['netAvgPuntYards', ' net, '], ['puntsInside20', ' inside 20']],
  returning: [['kickReturns', ' KR, '], ['yardsPerKickReturn', ' avg, '], ['puntReturns', ' PR, '], ['yardsPerPuntReturn', ' avg']],
  scoring: [['totalTouchdowns', ' TD, '], ['totalPoints', ' pts']],
}
const LABEL: Record<string, string> = { passing: 'Passing yards', rushing: 'Rushing yards', receiving: 'Receiving yards', defensive: 'Tackles', kicking: 'Field goals', punting: 'Punting yards', returning: 'Return yards', scoring: 'Points' }

export function parseLeaders(j: any): LeaderCat[] {
  return (j?.results ?? []).map((cat: any) => ({
    key: cat.name,
    label: LABEL[cat.name] ?? cat.displayName,
    players: (cat.leaders ?? []).slice(0, 6).map((l: any) => {
      const s: Record<string, string> = {}
      for (const c of l.statistics ?? []) for (const x of c.stats ?? []) s[x.name] ??= x.displayValue
      const line = (LINE[cat.name] ?? [])
        .map(([k, sep]) => (s[k] !== undefined ? `${s[k]}${sep}` : ''))
        .join('')
        .replace(/[,(/ ]+$/, '')
      return { id: String(l.athlete?.id ?? ''), name: l.athlete?.displayName ?? '', short: l.athlete?.shortName ?? '', pos: l.athlete?.position?.abbreviation ?? '', value: l.displayValue ?? '', line, headshot: l.athlete?.headshot?.href }
    }),
  }))
}

/** The season stats the app compares and ranks: [key, label, lower is better]. */
export const TAPE: { off: [string, string, boolean?][]; def: [string, string, boolean?][] } = {
  off: [
    ['scoring.totalPointsPerGame', 'Points / game'],
    ['passing.yardsPerGame', 'Yards / game'],
    ['passing.netPassingYardsPerGame', 'Pass yards / game'],
    ['rushing.rushingYardsPerGame', 'Rush yards / game'],
    ['rushing.yardsPerRushAttempt', 'Yards / carry'],
    ['passing.yardsPerPassAttempt', 'Yards / attempt'],
    ['miscellaneous.thirdDownConvPct', '3rd down %'],
    ['miscellaneous.redzoneTouchdownPct', 'Red zone TD %'],
    ['passing.sacks', 'Sacks allowed', true],
    ['miscellaneous.totalGiveaways', 'Giveaways', true],
  ],
  def: [
    ['opp.scoring.totalPointsPerGame', 'Points allowed', true],
    ['opp.passing.yardsPerGame', 'Yards allowed', true],
    ['opp.passing.netPassingYardsPerGame', 'Pass yards allowed', true],
    ['opp.rushing.rushingYardsPerGame', 'Rush yards allowed', true],
    ['opp.miscellaneous.thirdDownConvPct', 'Opp. 3rd down %', true],
    ['defensive.sacks', 'Sacks'],
    ['miscellaneous.totalTakeaways', 'Takeaways'],
    ['miscellaneous.turnOverDifferential', 'Turnover margin'],
    ['miscellaneous.totalPenaltyYards', 'Penalty yards', true],
  ],
}
const TAPE_KEYS = new Set([...TAPE.off, ...TAPE.def].map(([k]) => k))

/** League rank of a value (1 = best). */
export const leagueRank = (league: LeagueTeam[], key: string, v: number, low?: boolean) => 1 + league.filter((t) => (low ? t.s[key] < v : t.s[key] > v)).length

/** Team stats: "category.name" for the team, "opp.category.name" for what it allowed. */
export function flattenTeamStats(j: any): Record<string, number> {
  const out: Record<string, number> = {}
  const put = (cats: any[], pre: string) => {
    for (const c of cats ?? []) for (const s of c.stats ?? []) if (TAPE_KEYS.has(`${pre}${c.name}.${s.name}`)) out[`${pre}${c.name}.${s.name}`] ??= num(s.value ?? s.displayValue)
  }
  put(j?.results?.stats?.categories, '')
  put(j?.results?.opponent, 'opp.')
  return out
}

const side = (c: any): Side => ({
  id: String(c?.team?.id ?? c?.id ?? ''),
  abbr: c?.team?.abbreviation ?? '',
  name: c?.team?.displayName ?? '',
  short: c?.team?.shortDisplayName ?? c?.team?.name ?? '',
  score: score(c?.score),
  record: (c?.records ?? c?.record)?.find?.((r: any) => r.type === 'total')?.summary ?? (c?.records ?? c?.record)?.[0]?.summary ?? (c?.records ?? c?.record)?.[0]?.displayValue,
  lines: (c?.linescores ?? []).map((l: any) => num(l.value ?? l.displayValue)),
  winner: c?.winner,
})

export function parseScoreboard(j: any): ScoreWeek {
  const games: ScoreGame[] = (j?.events ?? []).map((e: any) => {
    const c = e.competitions?.[0] ?? {}
    const home = side(c.competitors?.find((x: any) => x.homeAway === 'home'))
    const away = side(c.competitors?.find((x: any) => x.homeAway === 'away'))
    const state = stateOf(c.status)
    if (state === 'pre') {
      home.score = undefined
      away.score = undefined
    }
    return {
      id: String(e.id),
      date: e.date,
      state,
      detail: c.status?.type?.shortDetail ?? '',
      tv: tvOf(c.broadcasts),
      away,
      home,
      odds: c.odds?.[0]?.details,
      situation: state === 'in' ? parseSituation(c.situation, away.abbr) : undefined,
      link: gameLink(String(e.id)),
    }
  })
  games.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  const seasonType = Number(j?.season?.type ?? 2)
  const number = j?.week?.number ?? 0
  const cal = j?.leagues?.[0]?.calendar?.find?.((c: any) => Number(c.value) === seasonType)?.entries?.find?.((x: any) => Number(x.value) === number)
  return { label: cal?.label ?? (seasonType === 3 ? 'Playoffs' : `Week ${number}`), number, seasonType, games }
}

const drive = (d: any): Drive => ({
  id: String(d.id),
  team: d.team?.abbreviation ?? '',
  result: d.displayResult ?? d.result ?? '',
  desc: d.description ?? '',
  start: d.start?.text ?? '',
  end: d.end?.text ?? '',
  score: !!d.isScore,
  plays: (d.plays ?? []).map((p: any) => ({ text: p.text ?? '', dd: p.start?.downDistanceText || undefined, clock: p.clock?.displayValue ?? '', period: p.period?.number ?? 0, scoring: p.scoringPlay || undefined })),
})

export function parseGame(j: any): GameDetail {
  const c = j?.header?.competitions?.[0] ?? {}
  const home = side(c.competitors?.find((x: any) => x.homeAway === 'home'))
  const away = side(c.competitors?.find((x: any) => x.homeAway === 'away'))
  const state = stateOf(c.status)
  const poss = c.competitors?.find((x: any) => x.possession)
  const sit = parseSituation(j?.situation, away.abbr)
  if (sit && !sit.possession && poss) sit.possession = String(poss.team?.id ?? poss.id)
  const wp: number[] = (j?.winprobability ?? []).map((w: any) => Math.round(num(w.homeWinPercentage) * 1000) / 10)
  const step = Math.max(1, Math.ceil(wp.length / 80))
  const box = (abbr: string): BoxGroup[] =>
    (j?.boxscore?.players?.find((p: any) => p.team?.abbreviation === abbr)?.statistics ?? [])
      .filter((g: any) => g.athletes?.length)
      .map((g: any) => ({ name: g.name, labels: g.labels ?? [], rows: g.athletes.map((a: any) => ({ id: String(a.athlete?.id ?? ''), name: a.athlete?.displayName ?? '', stats: a.stats ?? [] })) }))
  const tAway = j?.boxscore?.teams?.find((t: any) => t.team?.abbreviation === away.abbr)?.statistics ?? []
  const tHome = j?.boxscore?.teams?.find((t: any) => t.team?.abbreviation === home.abbr)?.statistics ?? []
  const injuries: Record<string, Injury[]> = {}
  for (const t of j?.injuries ?? []) injuries[t.team?.abbreviation ?? ''] = parseInjuries(t.injuries).sort((a, b) => injuryRank(a.status) - injuryRank(b.status))
  const pred = j?.predictor
  const pick = j?.pickcenter?.[0]
  const gi = j?.gameInfo ?? {}
  return {
    id: String(j?.header?.id ?? c.id ?? ''),
    state,
    detail: c.status?.type?.shortDetail ?? c.status?.type?.detail ?? '',
    period: c.status?.period ?? 0,
    clock: c.status?.displayClock ?? '',
    away,
    home,
    situation: state === 'in' ? sit : undefined,
    current: j?.drives?.current ? drive(j.drives.current) : undefined,
    drives: (j?.drives?.previous ?? []).map(drive),
    scoring: (j?.scoringPlays ?? []).map((p: any) => ({ period: p.period?.number ?? 0, clock: p.clock?.displayValue ?? '', team: p.team?.abbreviation ?? '', type: p.type?.abbreviation ?? '', text: p.text ?? '', away: num(p.awayScore), home: num(p.homeScore) })),
    winProb: wp.filter((_, i) => i % step === 0 || i === wp.length - 1),
    teamStats: tAway.map((s: any, i: number) => ({ label: s.label, away: s.displayValue, home: tHome[i]?.displayValue ?? '' })),
    box: { away: box(away.abbr), home: box(home.abbr) },
    injuries,
    predictor: pred?.homeTeam?.gameProjection ? { home: num(pred.homeTeam.gameProjection), away: num(pred.awayTeam?.gameProjection) } : undefined,
    odds: pick?.details ? { line: pick.details, ou: pick.overUnder } : undefined,
    venue: [gi.venue?.fullName, gi.venue?.address?.city].filter(Boolean).join(', ') || undefined,
    weather: gi.weather ? [gi.weather.temperature !== undefined && `${gi.weather.temperature}°`, gi.weather.displayValue].filter(Boolean).join(' ') : undefined,
    tv: tvOf(c.broadcasts) || undefined,
    link: gameLink(String(j?.header?.id ?? '')),
  }
}

export function parseMoves(j: any): Move[] {
  return (j?.transactions ?? []).map((t: any) => ({ date: t.date, text: t.description ?? '' })).filter((m: Move) => m.text)
}

export function parseDraft(j: any): { year: number; picks: DraftPick[] } {
  const picks: DraftPick[] = (j?.picks ?? [])
    .filter((p: any) => String(p.teamId ?? p.team?.id ?? '') === NYG.id)
    .map((p: any) => ({ round: num(p.round), pick: num(p.pick), overall: num(p.overall), note: p.tradeNote || (p.traded ? 'via trade' : undefined) }))
    .filter((p: DraftPick) => p.overall > 0)
  return { year: num(j?.year), picks }
}

/** Over The Cap's cap-space table: the Giants' row in this season's table and next season's. */
export function parseCapSpace(html: string): CapSpace | null {
  const money = (m: string) => {
    const n = Number(m.replace(/[^0-9.]/g, ''))
    return m.includes('-') || m.includes('(') ? -n : n
  }
  // Each table (this season, then next) has one row per team: take the first dollar figure in the Giants' row.
  const rows = (html.match(/<tr[\s>][\s\S]*?<\/tr>/gi) ?? []).filter((r) => /new-york-giants|>\s*(New York )?Giants\s*</i.test(r))
  const hits = rows.map((r) => r.replace(/<[^>]+>/g, ' ').match(/[-(]?\s?\$[\d,]{5,}\)?/)?.[0]).filter(Boolean).map((m) => money(m!))
  const ok = hits.filter((n) => Number.isFinite(n) && Math.abs(n) < 200e6)
  return ok.length ? { space: ok[0], next: ok[1], at: new Date().toISOString() } : null
}

const xmlText = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;|&#8217;/g, "'")
    .replace(/&quot;/g, '"')
    .trim()
/** A podcast RSS feed -> its newest episodes with a playable audio address. */
export function parsePodcast(xml: string, max = 5): Episode[] {
  const tagOf = (it: string, n: string) => xmlText(it.match(new RegExp('<' + n + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + n + '>', 'i'))?.[1] ?? '')
  const out: Episode[] = []
  for (const it of xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? []) {
    const audio = it.match(/<enclosure[^>]*\surl="([^"]+)"/i)?.[1]?.replace(/&amp;/g, '&')
    const title = tagOf(it, 'title')
    if (!audio || !title) continue
    const dur = tagOf(it, 'itunes:duration')
    const parts = dur.split(':').map(Number)
    const secs = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts.length === 2 ? parts[0] * 60 + parts[1] : Number(dur) || 0
    const d = new Date(tagOf(it, 'pubDate'))
    out.push({ title, date: Number.isNaN(d.getTime()) ? '' : d.toISOString(), audio, mins: secs ? Math.round(secs / 60) : undefined, link: tagOf(it, 'link') || undefined })
    if (out.length >= max) break
  }
  return out
}

// ---------- fetching ----------
const json = async (get: Fetcher, url: string) => JSON.parse(await get(url))
export const fetchGame = async (get: Fetcher, id: string) => parseGame(await json(get, `${API}/summary?event=${id}`))
export const fetchWeek = async (get: Fetcher, q = '') => parseScoreboard(await json(get, `${API}/scoreboard${q}`))
export const fetchInjuries = async (get: Fetcher) => parseLeagueInjuries(await json(get, `${API}/injuries`))
export const fetchStandings = async (get: Fetcher) => parseStandings(await json(get, STAND))
export async function fetchSchedule(get: Fetcher): Promise<{ games: NflGame[]; season: number; bye?: number }> {
  const reg = await json(get, `${API}/teams/${NYG.id}/schedule`)
  const post = await json(get, `${API}/teams/${NYG.id}/schedule?seasontype=3`).catch(() => null)
  const games = [...parseSchedule(reg), ...(post && post.requestedSeason?.year === reg.requestedSeason?.year ? parseSchedule(post) : [])]
  const byId = new Map(games.map((g) => [g.id, g]))
  return { games: [...byId.values()].sort((a, b) => a.date.localeCompare(b.date)), season: reg.requestedSeason?.year ?? reg.season?.year ?? 0, bye: reg.byeWeek || undefined }
}

const LIVE_BEFORE = 45 * 60e3
const LIVE_AFTER = 4.5 * 3600e3
/** The Giants game that's on now (or kicks off within 45 minutes). */
export const currentGame = (g: Giants, now = Date.now()) =>
  g.schedule.find((x) => x.state === 'in') ?? g.schedule.find((x) => x.state !== 'post' && new Date(x.date).getTime() - LIVE_BEFORE < now && now < new Date(x.date).getTime() + LIVE_AFTER)
export const nextGame = (g: Giants, now = Date.now()) => g.schedule.find((x) => x.state === 'in') ?? g.schedule.find((x) => x.state !== 'post' && new Date(x.date).getTime() + LIVE_AFTER > now)
export const lastGame = (g: Giants) => g.schedule.filter((x) => x.state === 'post' && x.us !== undefined).at(-1)
export const myStanding = (g: Giants) => g.standings.find((r) => r.team.id === NYG.id)
export const recordText = (r: { w: number; l: number; t: number }) => `${r.w}-${r.l}${r.t ? `-${r.t}` : ''}`
export const result = (us?: number, them?: number) => (us === undefined || them === undefined ? undefined : us > them ? 'W' : us < them ? 'L' : 'T')

/**
 * Everything the app shows. Heavy, slow-changing parts (all 32 teams' stats,
 * player leaders, roster, depth chart) are only fetched when `full` is set
 * (the GitHub build); the app refreshes the live parts.
 */
export async function fetchGiants(get: Fetcher, prev: Giants, log: (s: string) => void = () => {}, full = false): Promise<Giants> {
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
  const [sched, standings, week, league] = await Promise.all([
    soft('schedule', fetchSchedule(get), { games: prev.schedule, season: prev.season, bye: prev.bye }),
    soft('standings', fetchStandings(get), prev.standings),
    soft('scoreboard', fetchWeek(get), prev.week),
    soft('injuries', fetchInjuries(get), null as Record<string, Injury[]> | null),
  ])
  const out: Giants = { ...prev, updatedAt: new Date().toISOString(), season: sched.season, schedule: sched.games, bye: sched.bye, standings: standings.length ? standings : prev.standings, week }

  // Game details: the next game (injury report, odds, predictor) and the last one (box score, drives).
  const g = { ...out, schedule: out.schedule }
  const wanted = [currentGame(g), nextGame(g), lastGame(g)].filter(Boolean).map((x) => x!.id)
  const games: Record<string, GameDetail> = {}
  for (const id of new Set(wanted)) {
    const d = await soft(`game ${id}`, fetchGame(get, id), prev.games[id] ?? null)
    if (d) games[id] = d
  }
  out.games = games
  // ESPN's schedule leaves the score out until a game is final, so a live one takes it from the game itself.
  out.schedule = out.schedule.map((x) => {
    const d = x.state === 'in' ? games[x.id] : undefined
    return d && d.state !== 'pre' ? { ...x, state: d.state, detail: d.detail, us: x.home ? d.home.score : d.away.score, them: x.home ? d.away.score : d.home.score } : x
  })

  if (full) {
    const [roster, depth, stats] = await Promise.all([
      soft('roster', json(get, `${API}/teams/${NYG.id}/roster`).then(parseRoster), { roster: prev.roster, coach: prev.coach }),
      soft('depth chart', json(get, `${API}/teams/${NYG.id}/depthcharts`).then(parseDepth), prev.depth),
      soft('player stats', json(get, `${API}/teams/${NYG.id}/athletes/statistics`).then(parseLeaders), prev.leaders),
    ])
    out.roster = roster.roster
    out.coach = roster.coach
    const [moves, draft] = await Promise.all([
      soft('transactions', json(get, `${API}/transactions?team=${NYG.id}&limit=60`).then(parseMoves), prev.moves ?? []),
      soft('draft', json(get, `${API}/draft`).then(parseDraft), { year: prev.draftYear ?? 0, picks: prev.picks ?? [] }),
    ])
    out.moves = moves.length ? moves.slice(0, 60) : prev.moves
    out.draftYear = draft.year || prev.draftYear
    out.picks = draft.picks
    out.depth = depth
    out.leaders = stats
    // All 32 teams' season stats, for league ranks on the tale of the tape. Every 6 hours is plenty.
    const stale = !prev.leagueAt || Date.now() - new Date(prev.leagueAt).getTime() > 6 * 3600e3 || prev.league.length < 32
    if (stale && out.standings.length >= 32) {
      const got: LeagueTeam[] = []
      for (let i = 0; i < out.standings.length; i += 8) {
        const part = await Promise.all(
          out.standings.slice(i, i + 8).map((r) =>
            json(get, `${API}/teams/${r.team.id}/statistics`)
              .then((j) => ({ team: r.team, s: flattenTeamStats(j) }))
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
  }
  // The injury report: the league report (complete, with notes), the game report, and the roster's
  // long-term list (injured reserve, PUP, suspensions), so nobody drops off when one source is thin.
  const now = currentGame(out) ?? nextGame(out)
  const longTerm = out.roster
    .filter((p) => p.status && p.group !== 'ps' && injuryRank(p.status) >= injuryRank('Injured Reserve') && injuryRank(p.status) < 50)
    .map((p) => ({ id: p.id, name: p.name, pos: p.pos, jersey: p.jersey, status: p.status! }))
  const fresh = mergeInjuries(league?.[NYG.abbr], now ? out.games[now.id]?.injuries?.[NYG.abbr] : undefined, longTerm)
  // If neither live source answered, keep the last list rather than only the roster's.
  out.injuries = league || fresh.length > longTerm.length || !prev.injuries.length ? fresh : prev.injuries
  if (league) {
    const opps = [currentGame(out), nextGame(out)].filter(Boolean).map((x) => x!.opp.abbr)
    out.report = Object.fromEntries(opps.filter((a) => league[a]).map((a) => [a, league[a]]))
  }
  return out
}
