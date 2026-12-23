// Pinstripes (the Yankees app) data: schedule, standings, roster with every
// player's stats, transactions, scoreboards and full game detail (line score,
// count, runners, pitch-by-pitch, box score, win probability).
// All of it comes from ESPN's public JSON API (site.api.espn.com), which any web
// page, the iOS app and the GitHub build can read. Framework-free: the same
// parsers run in the browser and in scripts/snapshot-nyy.ts under Node.

import { pickTv } from './tv.ts'

export const NYY_ID = '10'
/** The Yankees' own local channels (YES, and WPIX for its over-the-air games). */
const YES_RE = /^(YES|WPIX|PIX11)$/i
export const API = 'https://site.api.espn.com/apis/site/v2/sports/baseball/mlb'
const STANDINGS = 'https://site.api.espn.com/apis/v2/sports/baseball/mlb/standings'
const ATHLETE = 'https://site.api.espn.com/apis/common/v3/sports/baseball/mlb/athletes'
export type Get = (url: string) => Promise<string>

export interface Team {
  id: string
  abbr: string
  name: string // "Toronto Blue Jays"
  short: string // "Blue Jays"
  color?: string
}

export type GameKind = 'spring' | 'reg' | 'post'
export interface MGame {
  id: string
  date: string // ISO first pitch
  kind: GameKind
  note?: string // "ALDS - Game 3"
  home: boolean
  opp: Team
  state: 'pre' | 'in' | 'post'
  detail: string // "Final", "Final/10", "Bot 7th", "3/25 - 1:35 PM EDT"
  us?: number
  them?: number
  postponed?: boolean
  tv: string[]
  venue?: string
  wp?: string // "Y. Yamamoto (10-6)"
  lp?: string
  sv?: string
  record?: string // ours after the game
  timeTbd?: boolean
}

export interface StandRow {
  id: string
  abbr: string
  name: string
  w: number
  l: number
  pct: string
  gb: string
  l10: string
  strk: string
  diff: number
  rs: number
  ra: number
  home: string
  away: string
  div: string // record vs. division
  seed?: number
  clinch?: string // 'x' 'y' 'z' 'w' 'e'
}
export interface Division {
  league: 'AL' | 'NL'
  name: string // "AL East"
  rows: StandRow[]
}

export type Line = Record<string, string> // label -> value ("HR": "53")
export interface Player {
  id: string
  name: string
  short: string
  jersey: string
  pos: string // "RF", "SP", "C"
  group: 'P' | 'C' | 'IF' | 'OF' | 'DH'
  bats: string
  throws: string
  age?: number
  born?: string
  exp?: number
  status: string // Active, Injured List 60-Day…
  injury?: { status: string; detail: string; date?: string }
  bat?: Line // this season
  pit?: Line
  batCareer?: Line
  pitCareer?: Line
  adv?: Line // advanced batting (WAR, ISO…)
  xpit?: Line // expanded pitching (K/9, QS…)
}

export interface Move {
  date: string
  text: string
}

export interface Yanks {
  updatedAt: string
  /** Season the standings and stats belong to (the last one with games played). */
  statsSeason: number
  record?: string // "93-68"
  standing?: string // "2nd in AL East"
  games: MGame[]
  standings: Division[]
  roster: Player[]
  moves: Move[]
  last?: GameDetail // the most recent finished game, box score and all
  keyDates: { label: string; date: string }[]
}
export const EMPTY_NYY: Yanks = { updatedAt: '', statsSeason: 0, games: [], standings: [], roster: [], moves: [], keyDates: [] }

// ---------- small helpers ----------
/* eslint-disable @typescript-eslint/no-explicit-any */
type J = any
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0)
const teamOf = (t: J): Team => ({ id: String(t?.id ?? ''), abbr: t?.abbreviation ?? '', name: t?.displayName ?? '', short: t?.shortDisplayName ?? t?.name ?? '', color: t?.color })
const scoreOf = (c: J) => (c?.score === undefined ? undefined : typeof c.score === 'object' ? num(c.score.value ?? c.score.displayValue) : num(c.score))
const athleteLine = (f: J) => (f?.athlete ? `${f.athlete.shortName ?? f.athlete.displayName}${f.record ? ` (${f.record})` : ''}${f.saves && f.name === 'savingPitcher' ? ` (${f.saves})` : ''}` : undefined)
export const isUs = (id?: string) => id === NYY_ID

// ---------- schedule ----------
export function parseSchedule(raw: string, kind: GameKind): MGame[] {
  const d = JSON.parse(raw) as J
  const out: MGame[] = []
  for (const e of d.events ?? []) {
    const c = e.competitions?.[0]
    if (!c) continue
    const me = c.competitors?.find((x: J) => String(x.id ?? x.team?.id) === NYY_ID)
    const them = c.competitors?.find((x: J) => x !== me)
    if (!me || !them) continue
    const st = c.status?.type ?? {}
    const feat = (n: string) => athleteLine(c.status?.featuredAthletes?.find((f: J) => f.name === n))
    const g: MGame = {
      id: String(e.id),
      date: e.date,
      kind,
      note: c.notes?.[0]?.headline || undefined,
      home: me.homeAway === 'home',
      opp: teamOf(them.team),
      state: st.state === 'in' ? 'in' : st.state === 'post' ? 'post' : 'pre',
      detail: st.shortDetail ?? st.detail ?? '',
      tv: pickTv(c.broadcasts, { side: me.homeAway === 'home' ? 'home' : 'away', local: 'YES', ours: YES_RE }),
      venue: c.venue?.fullName,
      timeTbd: c.timeValid === false,
    }
    if (/postponed|canceled|cancelled|suspended/i.test(`${st.name} ${st.description}`)) {
      g.postponed = true
      g.state = 'post'
    }
    if (g.state !== 'pre' && !g.postponed) {
      g.us = scoreOf(me)
      g.them = scoreOf(them)
    }
    if (g.state === 'post') {
      g.wp = feat('winningPitcher')
      g.lp = feat('losingPitcher')
      g.sv = feat('savingPitcher')
      g.record = me.record?.find?.((r: J) => r.type === 'total')?.displayValue ?? me.record?.[0]?.displayValue
    }
    out.push(g)
  }
  return out
}

export async function fetchSchedule(get: Get, season: number, type: 1 | 2 | 3) {
  const kind: GameKind = type === 1 ? 'spring' : type === 3 ? 'post' : 'reg'
  const raw = await get(`${API}/teams/nyy/schedule?season=${season}&seasontype=${type}`)
  return { games: parseSchedule(raw, kind), team: (JSON.parse(raw) as J).team }
}

// ---------- standings ----------
export function parseStandings(raw: string): Division[] {
  const d = JSON.parse(raw) as J
  const out: Division[] = []
  for (const lg of d.children ?? []) {
    for (const dv of lg.children ?? []) {
      const rows: StandRow[] = (dv.standings?.entries ?? []).map((e: J) => {
        const s: Record<string, string> = {}
        for (const x of e.stats ?? []) s[x.abbreviation ?? x.name] = x.displayValue ?? String(x.value ?? '')
        return {
          id: String(e.team.id),
          abbr: e.team.abbreviation,
          name: e.team.displayName,
          w: num(s.W),
          l: num(s.L),
          pct: s.PCT ?? '',
          gb: s.GB ?? '-',
          l10: s['Last Ten'] ?? s.L10 ?? '',
          strk: s.STRK ?? '',
          diff: num(String(s.DIFF ?? '0').replace('+', '')),
          rs: num(s.RS),
          ra: num(s.RA),
          home: s.Home ?? '',
          away: s.AWAY ?? s.Road ?? '',
          div: s.Intradivision ?? '',
          seed: s.SEED ? num(s.SEED) : undefined,
          clinch: s.CLINCH || undefined,
        }
      })
      rows.sort((a, b) => b.w - b.l - (a.w - a.l) || b.w - a.w)
      const name = String(dv.name ?? '')
        .replace('American League', 'AL')
        .replace('National League', 'NL')
      out.push({ league: name.startsWith('AL') ? 'AL' : 'NL', name, rows })
    }
  }
  return out
}
export const fetchStandings = async (get: Get, season: number) => parseStandings(await get(`${STANDINGS}?season=${season}&level=3`))

/** Wild card race for one league: division leaders out, then by winning percentage. */
export function wildCard(divs: Division[], league: 'AL' | 'NL') {
  const ds = divs.filter((d) => d.league === league)
  const leaders = new Set(ds.map((d) => d.rows[0]?.id))
  const rest = ds
    .flatMap((d) => d.rows)
    .filter((r) => !leaders.has(r.id))
    .sort((a, b) => b.w / Math.max(1, b.w + b.l) - a.w / Math.max(1, a.w + a.l) || b.w - a.w)
  const cut = rest[2]
  return rest.map((r, i) => ({ ...r, wcgb: !cut || i < 3 ? (i < 2 && cut ? `+${((r.w - cut.w + cut.l - r.l) / 2).toFixed(1).replace('.0', '')}` : '-') : ((cut.w - r.w + r.l - cut.l) / 2).toFixed(1).replace('.0', '') }))
}

// ---------- roster and player stats ----------
const GROUP: Record<string, Player['group']> = { Pitchers: 'P', Catchers: 'C', Infielders: 'IF', Outfielders: 'OF', 'Designated Hitter': 'DH' }
export function parseRoster(raw: string): Player[] {
  const d = JSON.parse(raw) as J
  const out: Player[] = []
  for (const g of d.athletes ?? []) {
    for (const a of g.items ?? []) {
      const inj = a.injuries?.[0]
      out.push({
        id: String(a.id),
        name: a.fullName ?? a.displayName,
        short: a.shortName ?? a.displayName,
        jersey: a.jersey ?? '',
        pos: a.position?.abbreviation ?? '',
        group: GROUP[g.position] ?? 'IF',
        bats: a.bats?.abbreviation ?? '',
        throws: a.throws?.abbreviation ?? '',
        age: a.age,
        born: a.birthPlace?.displayText,
        exp: a.experience?.years,
        status: a.status?.name ?? 'Active',
        injury: inj ? { status: inj.status ?? inj.type?.description ?? 'Injured', detail: [inj.details?.type, inj.details?.detail, inj.details?.side].filter(Boolean).join(' ') || inj.longComment || inj.shortComment || '', date: inj.date } : undefined,
      })
    }
  }
  return out
}

/** One player's season and career lines from /athletes/{id}/stats. */
export function parsePlayerStats(raw: string, season: number) {
  const d = JSON.parse(raw) as J
  const res: Pick<Player, 'bat' | 'pit' | 'batCareer' | 'pitCareer' | 'adv' | 'xpit'> = {}
  const zip = (labels: string[], vals: string[]) => Object.fromEntries(labels.map((l, i) => [l, vals[i] ?? '']))
  for (const c of d.categories ?? []) {
    const rows = (c.statistics ?? []).filter((s: J) => (s.season?.year ?? s.season) === season)
    const row = rows.find((s: J) => String(s.teamId) === NYY_ID) ?? rows[rows.length - 1]
    const line = row ? zip(c.labels, row.stats) : undefined
    if (c.name === 'career-batting') {
      res.bat = line
      res.batCareer = c.totals ? zip(c.labels, c.totals) : undefined
    } else if (c.name === 'pitching') {
      res.pit = line
      res.pitCareer = c.totals ? zip(c.labels, c.totals) : undefined
    } else if (c.name === 'advanced-batting') res.adv = line
    else if (c.name === 'expanded-pitching') res.xpit = line
  }
  return res
}
export const fetchPlayerStats = async (get: Get, id: string, season: number) => parsePlayerStats(await get(`${ATHLETE}/${id}/stats`), season)

export interface PlayerExtra {
  news?: { headline: string; story: string; date?: string }
  log: { date: string; opp: string; result: string; line: Line }[]
}
/** Recent games and the latest player note, fetched when a player card opens. */
export async function fetchPlayerExtra(get: Get, id: string): Promise<PlayerExtra> {
  const d = JSON.parse(await get(`${ATHLETE}/${id}/overview`)) as J
  const gl = d.gameLog ?? {}
  const st = gl.statistics?.[0]
  const events = gl.events ?? {}
  const log = (st?.events ?? []).slice(0, 10).map((e: J) => {
    const ev = events[e.eventId] ?? {}
    return {
      date: ev.gameDate ?? '',
      opp: `${ev.atVs ?? ''} ${ev.opponent?.abbreviation ?? ''}`.trim(),
      result: `${ev.gameResult ?? ''} ${ev.score ?? ''}`.trim(),
      line: Object.fromEntries((st.labels ?? []).map((l: string, i: number) => [l, e.stats?.[i] ?? ''])),
    }
  })
  const rw = d.rotowire
  return { log, news: rw?.headline ? { headline: rw.headline, story: rw.story ?? '', date: rw.published } : undefined }
}

// ---------- transactions ----------
export function parseMoves(raw: string): Move[] {
  const d = JSON.parse(raw) as J
  return (d.transactions ?? []).map((t: J) => ({ date: t.date, text: t.description })).filter((m: Move) => m.text)
}
export const fetchMoves = async (get: Get) => parseMoves(await get(`${API}/transactions?team=nyy&limit=60`))

// ---------- scoreboard (every MLB game on a day) ----------
export interface ScoreSide {
  id: string
  abbr: string
  name: string
  score?: number
  hits?: number
  errors?: number
  record?: string
  probable?: string
}
export interface ScoreGame {
  id: string
  date: string
  state: 'pre' | 'in' | 'post'
  detail: string
  note?: string
  away: ScoreSide
  home: ScoreSide
  outs?: number
  balls?: number
  strikes?: number
  on?: [boolean, boolean, boolean]
  tv: string[]
  wp?: string
  lp?: string
  sv?: string
  batter?: string
  pitcher?: string
}
const side = (c: J): ScoreSide => ({
  id: String(c?.team?.id ?? c?.id ?? ''),
  abbr: c?.team?.abbreviation ?? '',
  name: c?.team?.shortDisplayName ?? c?.team?.displayName ?? '',
  score: scoreOf(c),
  hits: c?.hits,
  errors: c?.errors,
  record: c?.records?.[0]?.summary ?? c?.record?.[0]?.displayValue,
  probable: c?.probables?.[0]?.athlete ? `${c.probables[0].athlete.shortName ?? c.probables[0].athlete.displayName}${probStat(c.probables[0])}` : undefined,
})
const probStat = (p: J) => {
  const s: J[] = Array.isArray(p?.statistics) ? p.statistics : []
  const get = (n: string) => s.find((x: J) => x.name === n || x.abbreviation === n)?.displayValue
  const wl = p?.record ?? (get('wins') && `${get('wins')}-${get('losses')}`)
  const era = get('ERA') ?? get('earnedRunAverage')
  return wl || era ? ` (${[wl, era && `${era} ERA`].filter(Boolean).join(', ')})` : ''
}
export function parseScoreboard(raw: string): ScoreGame[] {
  const d = JSON.parse(raw) as J
  return (d.events ?? []).map((e: J) => {
    const c = e.competitions?.[0] ?? {}
    const st = c.status?.type ?? {}
    const away = c.competitors?.find((x: J) => x.homeAway === 'away')
    const home = c.competitors?.find((x: J) => x.homeAway === 'home')
    const sit = c.situation
    const feat = (n: string) => athleteLine(c.status?.featuredAthletes?.find((f: J) => f.name === n))
    return {
      id: String(e.id),
      date: e.date,
      state: st.state === 'in' ? 'in' : st.state === 'post' ? 'post' : 'pre',
      detail: st.shortDetail ?? st.detail ?? '',
      note: c.notes?.[0]?.headline,
      away: side(away),
      home: side(home),
      outs: sit?.outs,
      balls: sit?.balls,
      strikes: sit?.strikes,
      on: sit ? [!!sit.onFirst, !!sit.onSecond, !!sit.onThird] : undefined,
      tv: pickTv(c.broadcasts, { side: isUs(String(home?.team?.id)) ? 'home' : isUs(String(away?.team?.id)) ? 'away' : undefined, local: 'YES', ours: YES_RE }),
      wp: feat('winningPitcher'),
      lp: feat('losingPitcher'),
      sv: feat('savingPitcher'),
      batter: sit?.batter?.athlete?.shortName,
      pitcher: sit?.pitcher?.athlete?.shortName,
    } as ScoreGame
  })
}
export const ymd = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
export const fetchScoreboard = async (get: Get, day?: Date) => parseScoreboard(await get(`${API}/scoreboard${day ? `?dates=${ymd(day)}` : ''}`))

// ---------- one game, in full ----------
export interface LineTeam {
  id: string
  abbr: string
  name: string
  runs?: number
  hits?: number
  errors?: number
  innings: string[]
  record?: string
  probable?: { id: string; name: string; line?: string }
}
export interface BatLine {
  id: string
  name: string
  pos: string
  order: number
  sub: boolean
  stats: string[]
}
export interface PitLine {
  id: string
  name: string
  note?: string
  stats: string[]
}
export interface BoxTeam {
  abbr: string
  batLabels: string[]
  bat: BatLine[]
  batTotals: string[]
  pitLabels: string[]
  pit: PitLine[]
  pitTotals: string[]
}
export interface Pitch {
  n: number
  call: string // "Strike 1 Looking", "Ball 2", "In play"
  kind: 'ball' | 'strike' | 'foul' | 'play'
  type?: string // "Four-seam FB"
  mph?: number
  x?: number
  y?: number
  count: string // after the pitch "1-2"
}
export interface AtBat {
  id: string
  inning: number
  half: 'Top' | 'Bottom'
  batter: string
  pitcher: string
  result?: string
  scoring: boolean
  away: number
  home: number
  outs?: number
  pitches: Pitch[]
  subs?: string[] // pitching changes and substitutions during the at-bat
}
export interface Situation {
  balls: number
  strikes: number
  outs: number
  on: [boolean, boolean, boolean]
  batter?: string
  batterLine?: string
  pitcher?: string
  pitcherLine?: string
  pitchCount?: number
}
export interface GameDetail {
  id: string
  date: string
  state: 'pre' | 'in' | 'post'
  detail: string
  inning?: number
  half?: string // "Top" | "Bottom" | "Mid" | "End"
  away: LineTeam
  home: LineTeam
  box: BoxTeam[] // away, home
  atBats: AtBat[] // newest last
  sit?: Situation
  homeWin?: number // 0..1
  winTrend?: number[] // home win % after each at-bat, 0..100
  venue?: string
  attendance?: number
  series?: string
  note?: string
  tv: string[]
  wp?: string
  lp?: string
  sv?: string
}

export function parseSummary(raw: string): GameDetail {
  const s = JSON.parse(raw) as J
  const comp = s.header?.competitions?.[0] ?? {}
  const st = comp.status?.type ?? {}
  const names = new Map<string, string>()
  const lineup = new Map<string, string>() // id -> game line ("1-3, HR")
  const box: BoxTeam[] = []
  for (const p of s.boxscore?.players ?? []) {
    const bt: BoxTeam = { abbr: p.team?.abbreviation ?? '', batLabels: [], bat: [], batTotals: [], pitLabels: [], pit: [], pitTotals: [] }
    for (const g of p.statistics ?? []) {
      if (g.type === 'batting') {
        bt.batLabels = (g.labels ?? []).filter((l: string) => l !== 'H-AB')
        bt.batTotals = (g.totals ?? []).slice(1)
        for (const a of g.athletes ?? []) {
          names.set(String(a.athlete.id), a.athlete.shortName ?? a.athlete.displayName)
          if (!a.stats?.length) continue
          bt.bat.push({ id: String(a.athlete.id), name: a.athlete.shortName ?? a.athlete.displayName, pos: a.position?.abbreviation ?? '', order: num(a.batOrder), sub: !a.starter, stats: a.stats.slice(1) })
          lineup.set(String(a.athlete.id), `${a.stats[0]}`)
        }
      } else if (g.type === 'pitching') {
        bt.pitLabels = (g.labels ?? []).filter((l: string) => l !== 'PC')
        bt.pitTotals = (g.totals ?? []).slice(0, bt.pitLabels.length)
        for (const a of g.athletes ?? []) {
          names.set(String(a.athlete.id), a.athlete.shortName ?? a.athlete.displayName)
          if (!a.stats?.length) continue
          bt.pit.push({ id: String(a.athlete.id), name: a.athlete.shortName ?? a.athlete.displayName, note: a.notes?.find((n: J) => n.type === 'pitchingDecision')?.text, stats: a.stats.slice(0, bt.pitLabels.length) })
          lineup.set(`p${a.athlete.id}`, `${a.stats[0]} IP, ${a.stats[2]} R, ${a.stats[5]} K`)
        }
      }
    }
    box.push(bt)
  }
  // Rosters fill in names for players who have not batted yet.
  for (const r of s.rosters ?? []) for (const a of r.roster ?? []) if (a.athlete?.id) names.set(String(a.athlete.id), a.athlete.shortName ?? a.athlete.displayName)

  const lt = (c: J): LineTeam => ({
    id: String(c?.team?.id ?? c?.id ?? ''),
    abbr: c?.team?.abbreviation ?? '',
    name: c?.team?.shortDisplayName ?? c?.team?.displayName ?? c?.team?.name ?? '',
    runs: scoreOf(c),
    hits: c?.hits,
    errors: c?.errors,
    innings: (c?.linescores ?? []).map((l: J) => l.displayValue ?? String(l.value ?? '')),
    record: c?.record?.[0]?.displayValue ?? c?.record?.[0]?.summary,
    probable: c?.probables?.[0]?.athlete ? { id: String(c.probables[0].athlete.id), name: c.probables[0].athlete.displayName, line: probStat(c.probables[0]).replace(/^ \(|\)$/g, '') || undefined } : undefined,
  })
  const away = lt(comp.competitors?.find((x: J) => x.homeAway === 'away'))
  const home = lt(comp.competitors?.find((x: J) => x.homeAway === 'home'))

  // Plays -> at-bats with their pitches.
  const atBats: AtBat[] = []
  const byId = new Map<string, AtBat>()
  let lastPlay: J = null
  for (const p of s.plays ?? []) {
    lastPlay = p
    const id = p.atBatId
    if (!id) continue
    let ab = byId.get(id)
    if (!ab) {
      const part = (t: string) => String(p.participants?.find((x: J) => x.type === t)?.athlete?.id ?? '')
      ab = { id, inning: p.period?.number ?? 0, half: p.period?.type === 'Bottom' ? 'Bottom' : 'Top', batter: part('batter'), pitcher: part('pitcher'), scoring: false, away: p.awayScore ?? 0, home: p.homeScore ?? 0, pitches: [] }
      byId.set(id, ab)
      atBats.push(ab)
    }
    const kind = p.type?.type ?? ''
    if (kind === 'start-batterpitcher') {
      const part = (t: string) => String(p.participants?.find((x: J) => x.type === t)?.athlete?.id ?? '')
      ab.batter ||= part('batter')
      ab.pitcher ||= part('pitcher')
    } else if (p.summaryType === 'P' || (p.pitchCount && p.atBatPitchNumber && kind !== 'play-result' && kind !== 'start-batterpitcher' && kind !== 'end-batterpitcher')) {
      const rc = p.resultCount ?? p.pitchCount ?? {}
      const t = String(p.type?.text ?? p.text ?? '')
      const call = String(p.text ?? '').replace(/^Pitch \d+ : /, '')
      ab.pitches.push({
        n: p.atBatPitchNumber ?? ab.pitches.length + 1,
        call,
        kind: /in play/i.test(call) ? 'play' : /foul/i.test(t + call) ? 'foul' : /ball|hit by pitch/i.test(call) && !/in play/i.test(call) ? 'ball' : 'strike',
        type: p.pitchType?.text,
        mph: p.pitchVelocity,
        x: p.pitchCoordinate?.x,
        y: p.pitchCoordinate?.y,
        count: `${rc.balls ?? 0}-${rc.strikes ?? 0}`,
      })
    } else if (kind === 'play-result' && p.summaryType === 'C') {
      if (p.text) (ab.subs ??= []).push(p.text)
    } else if (kind === 'play-result') {
      if (p.text) ab.result = ab.result ? `${ab.result} ${p.text}` : p.text
      if (p.scoringPlay) ab.scoring = true
      ab.away = p.awayScore ?? ab.away
      ab.home = p.homeScore ?? ab.home
      ab.outs = p.outs
    } else if (p.text && !/^(Top|Bottom|Middle|End) of the/i.test(p.text) && kind !== 'end-batterpitcher' && kind !== 'start-inning' && kind !== 'end-inning') {
      // Steals, wild pitches, pickoffs and substitutions inside an at-bat.
      if (p.scoringPlay) {
        ab.result = ab.result ? `${ab.result} ${p.text}` : p.text
        ab.scoring = true
        ab.away = p.awayScore ?? ab.away
        ab.home = p.homeScore ?? ab.home
      }
    }
  }
  for (const ab of atBats) {
    ab.batter = names.get(ab.batter) ?? ab.batter
    ab.pitcher = names.get(ab.pitcher) ?? ab.pitcher
  }

  const state: GameDetail['state'] = st.state === 'in' ? 'in' : st.state === 'post' ? 'post' : 'pre'
  let sit: Situation | undefined
  if (state === 'in') {
    const x = s.situation
    const cur = atBats[atBats.length - 1]
    const lastP = cur?.pitches[cur.pitches.length - 1]
    const done = !cur || !!cur.result
    const [b, k] = (lastP?.count ?? '0-0').split('-').map(Number)
    const lp = lastPlay ?? {}
    const pid = String(x?.pitcher?.athlete?.id ?? x?.pitcher?.playerId ?? '')
    const bid = String(x?.batter?.athlete?.id ?? x?.batter?.playerId ?? '')
    sit = {
      balls: x?.balls ?? (done ? 0 : b),
      strikes: x?.strikes ?? (done ? 0 : k),
      outs: x?.outs ?? (lp.outs === 3 ? 0 : lp.outs ?? 0),
      on: x ? [!!x.onFirst, !!x.onSecond, !!x.onThird] : lp.outs === 3 ? [false, false, false] : [!!lp.onFirst, !!lp.onSecond, !!lp.onThird],
      batter: (bid && names.get(bid)) || (done ? undefined : cur?.batter),
      pitcher: (pid && names.get(pid)) || cur?.pitcher,
    }
    const bidOrName = bid || [...names.entries()].find(([, n]) => n === sit!.batter)?.[0]
    const pidOrName = pid || [...names.entries()].find(([, n]) => n === sit!.pitcher)?.[0]
    if (bidOrName) sit.batterLine = lineup.get(bidOrName)
    if (pidOrName) sit.pitcherLine = lineup.get(`p${pidOrName}`)
    sit.pitchCount = cur && !done ? cur.pitches.length : undefined
  }

  // Win probability: one value per at-bat.
  const wpList = (s.winprobability ?? []) as J[]
  const winTrend = wpList.length ? wpList.filter((_, i) => i % Math.max(1, Math.floor(wpList.length / 80)) === 0).map((w) => Math.round(num(w.homeWinPercentage) * 100)) : undefined
  const feat = (n: string) => athleteLine(comp.status?.featuredAthletes?.find((f: J) => f.name === n))
  const ss: J[] = Array.isArray(s.seasonseries) ? s.seasonseries : []
  const series = ss.find((x: J) => x.type === 'current') ?? ss[0]
  return {
    id: String(s.header?.id ?? comp.id ?? ''),
    date: comp.date ?? '',
    state,
    detail: st.shortDetail ?? st.detail ?? '',
    inning: comp.status?.period,
    half: comp.status?.periodPrefix,
    away,
    home,
    box,
    atBats,
    sit,
    homeWin: wpList.length ? num(wpList[wpList.length - 1].homeWinPercentage) : undefined,
    winTrend,
    venue: s.gameInfo?.venue?.fullName,
    attendance: s.gameInfo?.attendance,
    series: series?.summary,
    note: s.header?.gameNote ?? comp.notes?.[0]?.headline,
    tv: pickTv(s.broadcasts ?? comp.broadcasts, { max: 3 }),
    wp: feat('winningPitcher'),
    lp: feat('losingPitcher'),
    sv: feat('savingPitcher'),
  }
}
export const fetchSummary = async (get: Get, id: string) => parseSummary(await get(`${API}/summary?event=${id}`))

/** Keep a finished game small for the bundled file: no pitches, only at-bats that changed the score. */
export const compactDetail = (d: GameDetail): GameDetail => ({ ...d, atBats: d.atBats.filter((a) => a.scoring).map((a) => ({ ...a, pitches: [] })), sit: undefined })

// ---------- derived views ----------
export const byDate = (a: MGame, b: MGame) => a.date.localeCompare(b.date)
export function currentGame(y: Yanks, now = Date.now()): MGame | undefined {
  return y.games.find((g) => g.state === 'in') ?? y.games.find((g) => g.state === 'pre' && !g.postponed && new Date(g.date).getTime() - 30 * 60e3 < now && now < new Date(g.date).getTime() + 5 * 3600e3)
}
export const nextGame = (y: Yanks, now = Date.now()) => y.games.find((g) => g.state === 'in') ?? y.games.filter((g) => g.state !== 'post' && !g.postponed && new Date(g.date).getTime() > now - 5 * 3600e3).sort(byDate)[0]
export const lastGame = (y: Yanks) =>
  y.games
    .filter((g) => g.state === 'post' && !g.postponed && g.us !== undefined)
    .sort(byDate)
    .at(-1)
export const ourRow = (y: Yanks) => {
  for (const d of y.standings) {
    const i = d.rows.findIndex((r) => r.id === NYY_ID)
    if (i >= 0) return { row: d.rows[i], place: i + 1, div: d.name }
  }
  return null
}
export const teamRowOf = (y: Yanks, id: string) => y.standings.flatMap((d) => d.rows).find((r) => r.id === id)
export const ordinal = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')

/** "Since the last game, then the full stats" helpers for leaderboards. */
export const statNum = (v?: string) => (v === undefined || v === '' || v === '--' ? NaN : Number(v.replace(/^\./, '0.')))
export const ip = (v?: string) => {
  // Innings: 112.2 means 112 and 2/3.
  const n = statNum(v)
  if (!Number.isFinite(n)) return 0
  const whole = Math.trunc(n)
  return whole + Math.round((n - whole) * 10) / 3
}
