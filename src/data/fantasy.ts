// A temporary fantasy football matchup viewer (two-week playoff round). It scores the
// two lineups from ESPN's live NFL box scores, and switches itself off after FANTASY.until.
// To remove it for good: delete this file, screens/giants/GiantsFantasy.tsx and the
// 'nyg-fantasy' lines in App.tsx and GiantsHero.tsx.

const API = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl'

export type Slot = 'QB' | 'RB' | 'WR' | 'TE' | 'FLX' | 'D/ST' | 'K'
export interface FPlayer {
  slot: Slot
  name: string
  id: string // ESPN athlete id; for a D/ST, the team abbr
  team: string // NFL team abbr
  proj: number // the league's projection before kickoff
}
export interface FTeam {
  name: string
  record: string
  prev: number // first week of the two-week round
  players: FPlayer[]
}

export const FANTASY = {
  title: 'Fantasy playoffs, round 2',
  /** Shown through Tuesday; gone from 3 AM Eastern on Wednesday, December 23. */
  until: '2026-12-23T08:00:00Z',
  teams: [
    {
      name: 'Literally just a girl',
      record: '5-6',
      prev: 118.28,
      players: [
        { slot: 'QB', name: 'J. Love', id: '4036378', team: 'GB', proj: 20.28 },
        { slot: 'RB', name: 'K. Walker III', id: '4567048', team: 'KC', proj: 22.58 },
        { slot: 'RB', name: 'B. Corum', id: '4429096', team: 'LAR', proj: 19.46 },
        { slot: 'WR', name: 'G. Wilson', id: '4569618', team: 'NYJ', proj: 13.26 },
        { slot: 'WR', name: 'C. Watson', id: '4248528', team: 'GB', proj: 16.62 },
        { slot: 'TE', name: 'I. Likely', id: '4361050', team: 'NYG', proj: 12.46 },
        { slot: 'FLX', name: 'B. Robinson', id: '4430807', team: 'ATL', proj: 18.91 },
        { slot: 'D/ST', name: 'Chiefs D/ST', id: 'KC', team: 'KC', proj: 8.34 },
        { slot: 'K', name: 'J. Sanders', id: '3124679', team: 'NYJ', proj: 13.15 },
      ],
    },
    {
      name: 'Winston Aura Goodfellas',
      record: '8-3',
      prev: 145.16,
      players: [
        { slot: 'QB', name: 'C. Stroud', id: '4432577', team: 'HOU', proj: 15.24 },
        { slot: 'RB', name: 'J. Cook III', id: '4379399', team: 'BUF', proj: 17.85 },
        { slot: 'RB', name: 'C. Hubbard', id: '4241416', team: 'CAR', proj: 21.97 },
        { slot: 'WR', name: 'D. London', id: '4426502', team: 'ATL', proj: 15.06 },
        { slot: 'WR', name: 'M. Golden', id: '4701936', team: 'GB', proj: 18.02 },
        { slot: 'TE', name: 'P. Freiermuth', id: '4361411', team: 'PIT', proj: 7.64 },
        { slot: 'FLX', name: 'T. Higgins', id: '4239993', team: 'CIN', proj: 15.02 },
        { slot: 'D/ST', name: 'Steelers D/ST', id: 'PIT', team: 'PIT', proj: 7.42 },
        { slot: 'K', name: 'T. Bass', id: '3917232', team: 'BUF', proj: 9.4 },
      ],
    },
  ] as [FTeam, FTeam],
}

export const fantasyOn = (now = Date.now()) => now < new Date(FANTASY.until).getTime()

/** What one NFL game has given the fantasy lineups so far. */
export interface FGame {
  id: string
  state: 'pre' | 'in' | 'post'
  detail: string // "Sun 1:00 PM", "Q3 4:12", "Final"
  date: string
  left: number // share of the game still to play, 1 to 0
  teams: [string, string] // away, home abbr
  score: Record<string, number>
  /** athlete id -> stat name -> value */
  stats: Record<string, Record<string, number>>
  /** team abbr -> defense and special teams totals */
  dst: Record<string, Record<string, number>>
}

const n = (v: unknown) => {
  const x = Number(String(v ?? '').replace(/,/g, ''))
  return Number.isFinite(x) ? x : 0
}

export function parseFantasyGame(j: any): FGame {
  const c = j?.header?.competitions?.[0] ?? {}
  const st = c.status ?? {}
  const state = (st.type?.state ?? 'pre') as FGame['state']
  const away = c.competitors?.find((x: any) => x.homeAway === 'away')
  const home = c.competitors?.find((x: any) => x.homeAway === 'home')
  const a = away?.team?.abbreviation ?? ''
  const h = home?.team?.abbreviation ?? ''
  const period = n(st.period)
  const [mm, ss] = String(st.displayClock ?? '0:00').split(':')
  const left = state === 'post' ? 0 : state === 'pre' ? 1 : Math.max(0, Math.min(1, ((4 - Math.min(period, 4)) * 900 + (period > 4 ? 0 : n(mm) * 60 + n(ss))) / 3600))
  const stats: FGame['stats'] = {}
  const add = (id: string, k: string, v: number) => {
    if (!id || !v) return
    ;(stats[id] ??= {})[k] = (stats[id][k] ?? 0) + v
  }
  const dst: FGame['dst'] = { [a]: {}, [h]: {} }
  const bump = (t: string, k: string, v: number) => {
    if (dst[t] && v) dst[t][k] = (dst[t][k] ?? 0) + v
  }
  for (const t of j?.boxscore?.players ?? []) {
    const abbr = t.team?.abbreviation ?? ''
    for (const g of t.statistics ?? []) {
      const keys: string[] = g.keys ?? []
      for (const row of g.athletes ?? []) {
        const id = String(row.athlete?.id ?? '')
        keys.forEach((k, i) => {
          const raw = String(row.stats?.[i] ?? '')
          if (k.includes('/')) {
            const [k1, k2] = k.split('/')
            const [v1, v2] = raw.split('/')
            add(id, k1, n(v1))
            add(id, k2, n(v2))
          } else if (!k.includes('-')) add(id, g.name === 'receiving' || g.name === 'rushing' || g.name === 'passing' || g.name === 'fumbles' || g.name === 'kicking' ? k : `${g.name}.${k}`, n(raw))
        })
        // Team defense and special teams, from its own players' lines.
        const val = (k: string) => n(row.stats?.[keys.indexOf(k)])
        if (g.name === 'defensive') {
          bump(abbr, 'sacks', val('sacks'))
          bump(abbr, 'td', val('defensiveTouchdowns'))
        }
        if (g.name === 'interceptions') bump(abbr, 'int', val('interceptions'))
        if (g.name === 'kickReturns') bump(abbr, 'td', val('kickReturnTouchdowns'))
        if (g.name === 'puntReturns') bump(abbr, 'td', val('puntReturnTouchdowns'))
      }
    }
  }
  const teamStat = (abbr: string, name: string) => {
    const t = (j?.boxscore?.teams ?? []).find((x: any) => x.team?.abbreviation === abbr)
    return n((t?.statistics ?? []).find((s: any) => s.name === name)?.displayValue)
  }
  for (const [me, opp] of [[a, h], [h, a]] as const) {
    if (!me) continue
    dst[me].fr = teamStat(opp, 'fumblesLost')
    dst[me].ydsAllowed = teamStat(opp, 'totalYards')
    dst[me].ptsAllowed = n(me === a ? home?.score : away?.score)
    dst[me].played = state === 'pre' ? 0 : 1
  }
  // Safeties and two-point conversions only show up in the scoring summary.
  const byName = new Map<string, string>()
  for (const t of j?.boxscore?.players ?? []) for (const g of t.statistics ?? []) for (const row of g.athletes ?? []) byName.set(String(row.athlete?.displayName ?? ''), String(row.athlete?.id ?? ''))
  for (const p of j?.scoringPlays ?? []) {
    const text = String(p.text ?? '')
    const team = p.team?.abbreviation ?? ''
    if (/safety/i.test(p.type?.text ?? '') || /\bsafety\b/i.test(text)) bump(team, 'safety', 1)
    const two = text.match(/\(([^)]*Two-Point Conversion[^)]*)\)/i)?.[1]
    if (two && !/failed/i.test(two)) for (const [name, id] of byName) if (name && two.includes(name)) add(id, 'twoPt', 1)
  }
  const when = c.date ? new Date(c.date) : null
  return {
    id: String(j?.header?.id ?? c.id ?? ''),
    state,
    detail: state === 'pre' && when ? when.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : (st.type?.shortDetail ?? ''),
    date: c.date ?? '',
    left,
    teams: [a, h],
    score: { [a]: n(away?.score), [h]: n(home?.score) },
    stats,
    dst,
  }
}

export type Ppr = 0 | 0.5 | 1

const tier = (v: number, steps: [number, number][], last: number) => steps.find(([max]) => v <= max)?.[1] ?? last

/** Points and a short stat line for one lineup spot. null until the player's game has started. */
export function fantasyPoints(p: FPlayer, g: FGame | undefined, ppr: Ppr): { pts: number; line: string } | null {
  if (!g || g.state === 'pre') return null
  const round = (x: number) => Math.round(x * 100) / 100
  if (p.slot === 'D/ST') {
    const d = g.dst[p.team] ?? {}
    const pa = d.ptsAllowed ?? 0
    const ya = d.ydsAllowed ?? 0
    const pts =
      (d.sacks ?? 0) + 2 * (d.int ?? 0) + 2 * (d.fr ?? 0) + 6 * (d.td ?? 0) + 2 * (d.safety ?? 0) +
      tier(pa, [[0, 5], [6, 4], [13, 3], [17, 1], [27, 0], [34, -1], [45, -3]], -5) +
      // Yards allowed only settle at the end, so they count once the game is final.
      (g.state === 'post' ? tier(ya, [[99, 5], [199, 3], [299, 2], [349, 0], [399, -1], [449, -3], [499, -5], [549, -6]], -7) : 0)
    const line = [`${pa} PA`, d.sacks && `${d.sacks} SCK`, d.int && `${d.int} INT`, d.fr && `${d.fr} FR`, d.td && `${d.td} TD`].filter(Boolean).join(', ')
    return { pts: round(pts), line }
  }
  const s = g.stats[p.id] ?? {}
  const v = (k: string) => s[k] ?? 0
  if (p.slot === 'K') {
    const pts = 3 * v('fieldGoalsMade') + v('extraPointsMade')
    const line = [`${v('fieldGoalsMade')}/${v('fieldGoalAttempts')} FG`, `${v('extraPointsMade')}/${v('extraPointAttempts')} XP`].join(', ')
    return { pts: round(pts), line }
  }
  const pts =
    v('passingYards') * 0.04 + v('passingTouchdowns') * 4 - v('interceptions') * 2 +
    v('rushingYards') * 0.1 + v('rushingTouchdowns') * 6 +
    v('receivingYards') * 0.1 + v('receivingTouchdowns') * 6 + v('receptions') * ppr +
    v('twoPt') * 2 - v('fumblesLost') * 2
  const td = v('passingTouchdowns') + v('rushingTouchdowns') + v('receivingTouchdowns')
  const line = [
    v('passingAttempts') > 0 && `${v('completions')}/${v('passingAttempts')}, ${v('passingYards')} YDS`,
    (v('rushingAttempts') > 0 || v('rushingYards') !== 0) && `${v('rushingAttempts')} CAR, ${v('rushingYards')} YDS`,
    (v('receptions') > 0 || v('receivingTargets') > 0) && `${v('receptions')} REC, ${v('receivingYards')} YDS`,
    td > 0 && `${td} TD`,
    v('interceptions') > 0 && `${v('interceptions')} INT`,
    v('fumblesLost') > 0 && `${v('fumblesLost')} FUM`,
  ].filter(Boolean).join(' · ')
  return { pts: round(pts), line }
}

/** What a spot is on pace for: points so far plus the unplayed share of its projection. */
export const pace = (p: FPlayer, g: FGame | undefined, ppr: Ppr) => {
  const now = fantasyPoints(p, g, ppr)
  return now ? now.pts + p.proj * (g?.left ?? 0) : p.proj
}

export type Fetcher = (url: string) => Promise<string>
/** This week's games that have someone from either lineup: team abbr -> event id, state and kickoff. */
export async function fetchFantasySlate(get: Fetcher): Promise<Record<string, { id: string; state: FGame['state']; date: string; opp: string; home: boolean }>> {
  const j = JSON.parse(await get(`${API}/scoreboard`))
  const mine = new Set(FANTASY.teams.flatMap((t) => t.players.map((p) => p.team)))
  const out: Record<string, { id: string; state: FGame['state']; date: string; opp: string; home: boolean }> = {}
  for (const e of j?.events ?? []) {
    const c = e.competitions?.[0]
    const sides = c?.competitors ?? []
    for (const s of sides) {
      const abbr = s.team?.abbreviation
      if (!mine.has(abbr)) continue
      const opp = sides.find((x: any) => x !== s)?.team?.abbreviation ?? ''
      out[abbr] = { id: String(e.id), state: c?.status?.type?.state ?? 'pre', date: e.date, opp, home: s.homeAway === 'home' }
    }
  }
  return out
}
export const fetchFantasyGame = async (get: Fetcher, id: string) => parseFantasyGame(JSON.parse(await get(`${API}/summary?event=${id}`)))
