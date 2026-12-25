// Scores, schedule, standings and stats for the UI, kept fresh by where the app runs:
// Every platform reads ESPN's public data API directly (it allows any web page),
// starting from the last published sports.json so the first paint is instant.
// During a Knicks game the live box score refreshes every 20 seconds.
import { useCallback, useEffect, useRef, useState } from 'react'
import { etDate, lateGames, lateNight, fetchGame, fetchScoreDay, fetchSports, TEAM, type GameDetail, type SchedGame, type ScoreDay, type Sports, type StandRow } from './espn'
import { firstCopy, published } from './published'
import { load, save } from '../lib/storage'

export type { Sports, SchedGame, StandRow, GameDetail, ScoreDay }
const EMPTY_SPORTS: Sports = { updatedAt: '', season: '', coach: '', schedule: [], standings: { east: [], west: [] }, players: [], team: [], league: [], leaders: {}, scoreboard: [], week: [], games: {}, injuries: {} }

// What Knicks Tape opens with, read before it is drawn (see apps.ts).
let first: Sports | null = null
export async function loadFirstSports(): Promise<void> {
  first ??= import.meta.env.MODE === 'web' ? await firstCopy<Sports>('sports.json') : ((await import('./sports.json')).default as unknown as Sports)
}

// ---------- derived helpers ----------
export const isUs = (id: string) => id === TEAM.id
export const myRow = (s: Sports) => {
  const east = s.standings.east.find((r) => isUs(r.team.id))
  if (east) return { row: east, conf: 'East' as const }
  const west = s.standings.west.find((r) => isUs(r.team.id))
  return west ? { row: west, conf: 'West' as const } : null
}
export const record = (s: Sports) => {
  const m = myRow(s)
  return m ? { w: m.row.w, l: m.row.l, seed: m.row.seed, conf: m.conf, streak: m.row.strk } : null
}
const WINDOW_BEFORE = 30 * 60e3
const WINDOW_AFTER = 3.5 * 3600e3
/** The game that's on now, or about to tip within 30 minutes. */
export const currentGame = (s: Sports, now = Date.now()) =>
  s.schedule.find((g) => g.state === 'in') ??
  s.schedule.find((g) => g.state !== 'post' && new Date(g.tipoff).getTime() - WINDOW_BEFORE < now && now < new Date(g.tipoff).getTime() + WINDOW_AFTER)
export const nextGame = (s: Sports, now = Date.now()) => s.schedule.find((g) => g.state === 'in') ?? s.schedule.find((g) => g.state !== 'post' && new Date(g.tipoff).getTime() + WINDOW_AFTER > now)
export const lastGame = (s: Sports) => s.schedule.filter((g) => g.state === 'post' && g.us !== undefined).at(-1)
export const ordinal = (n: number) => n + (['th', 'st', 'nd', 'rd'][(n % 100 >> 3) ^ 1 && n % 10] || 'th')
export const teamRow = (s: Sports, id: string) => [...s.standings.east, ...s.standings.west].find((r) => r.team.id === id)
export const leagueTeam = (s: Sports, id: string) => s.league.find((t) => t.team.id === id)

// ---------- loading ----------
// ESPN's data API allows any page to read it, so every platform fetches it directly.
const apiGet = async (url: string) => {
  const r = await fetch(url, { cache: 'no-store' })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.text()
}
const offline = import.meta.env.MODE === 'preview' // the claude.ai preview can't reach the network

async function loadRemote(prev: Sports): Promise<Sports | null> {
  if (offline) return null
  // On the website, the scheduled rebuild's copy is a second source if ESPN can't be reached from this browser.
  const built = await published<Sports>('sports.json')
  if (built?.schedule?.length && built.updatedAt > prev.updatedAt) prev = built
  return fetchSports(apiGet, undefined, prev)
}

export function useSportsState(active = true) {
  const [sports, setSports] = useState<Sports>(first ?? EMPTY_SPORTS)
  const latest = useRef(sports)
  latest.current = sports
  const [liveTick, setLiveTick] = useState(0)
  const busy = useRef(false)

  const refresh = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    try {
      const s = await loadRemote(latest.current)
      if (s?.schedule?.length) {
        setSports((cur) => (s.updatedAt >= cur.updatedAt ? s : cur))
        save('sportsCache', s)
      }
    } catch {
      /* keep what we have */
    } finally {
      busy.current = false
    }
  }, [])

  useEffect(() => {
    if (!active) return
    load<Sports | null>('sportsCache', null).then((c) => c && setSports((cur) => (c.updatedAt > cur.updatedAt ? c : cur)))
    refresh()
    const id = setInterval(refresh, 10 * 60e3)
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh, active])

  // Live game: poll every 20 seconds while a Knicks game is on.
  const game = currentGame(sports)
  const gameId = active ? game?.id : undefined
  useEffect(() => {
    if (!gameId) return
    let stop = false
    const poll = async () => {
      const g = sports.schedule.find((x) => x.id === gameId)!
      try {
        const detail: GameDetail | null = offline ? null : await fetchGame(apiGet, gameId)
        if (stop || !detail) return
        setSports((cur) => {
          const prev = cur.games[gameId]
          const merged = { ...(prev ?? emptyDetail(g)), ...detail } as GameDetail
          const schedule = cur.schedule.map((x) => (x.id === gameId ? { ...x, state: merged.state, detail: merged.detail, us: merged.us.score, them: merged.them.score } : x))
          return { ...cur, schedule, games: { ...cur.games, [gameId]: merged } }
        })
        setLiveTick((n) => n + 1)
        if (detail.state === 'post') refresh()
      } catch {
        /* try again next tick */
      }
    }
    poll()
    const id = setInterval(poll, 20e3)
    // Coming back to the app asks for the score at once, not at the next tick.
    const onVisible = () => document.visibilityState === 'visible' && poll()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stop = true
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId])

  return { sports, refreshSports: refresh, liveTick }
}

function emptyDetail(g: SchedGame): GameDetail {
  return {
    id: g.id,
    state: 'pre',
    detail: '',
    period: 0,
    clock: '',
    us: { abbr: 'NY', name: 'Knicks', score: 0, lines: [], home: g.home },
    them: { abbr: g.opp.abbr, name: g.opp.short, score: 0, lines: [], home: !g.home },
    box: { us: [], them: [] },
    plays: [],
    link: g.link,
  }
}

/** Is this the sample snapshot (no network yet)? Used only for honest labels. */
export const ageText = (s: Sports) => {
  const m = Math.round((Date.now() - new Date(s.updatedAt).getTime()) / 60000)
  return m < 2 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : `${Math.round(m / 1440)} days ago`
}

// ---------- NBA scores: tonight + the next 7 days, refreshed every 20 seconds ----------
async function loadDay(date: string): Promise<ScoreDay | null> {
  return offline ? null : fetchScoreDay(apiGet, date)
}

/**
 * Starts from the bundled/rebuilt week, then keeps it fresh while the Scores
 * page is open: today's games every 20 seconds, the other days every 10 minutes.
 * Until 6 AM Eastern last night's games come first, so late West Coast games stay live.
 */
export function useScores(base: ScoreDay[]) {
  const today = etDate(0)
  const dates = Array.from({ length: 8 }, (_, i) => etDate(i))
  const [days, setDays] = useState<Record<string, ScoreDay>>({})
  const [updated, setUpdated] = useState<number | null>(null)
  const [live, setLive] = useState(false)
  const lastNight = days[etDate(-1)]
  const showLast = !!lastNight?.games.length && (lateNight() || lateGames([lastNight]).length > 0)
  const pollLast = useRef(false)
  pollLast.current = lateNight() || showLast

  useEffect(() => {
    let stop = false
    const put = (d: ScoreDay | null) => {
      if (stop || !d) return false
      setDays((cur) => ({ ...cur, [d.date]: d }))
      return true
    }
    const tick = async () => {
      if (document.visibilityState !== 'visible') return
      if (pollLast.current) loadDay(etDate(-1)).then(put).catch(() => {})
      try {
        if (put(await loadDay(etDate(0)))) {
          setUpdated(Date.now())
          setLive(true)
        }
      } catch {
        setLive(false)
      }
    }
    const rest = () => dates.slice(1).forEach((d) => loadDay(d).then(put).catch(() => {}))
    tick()
    rest()
    const a = setInterval(tick, 20e3)
    const b = setInterval(rest, 10 * 60e3)
    document.addEventListener('visibilitychange', tick)
    return () => {
      stop = true
      clearInterval(a)
      clearInterval(b)
      document.removeEventListener('visibilitychange', tick)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today])

  const fromBase = Object.fromEntries(base.map((d) => [d.date, d]))
  const ahead = dates.map((d) => days[d] ?? fromBase[d] ?? { date: d, games: [] })
  return { days: showLast ? [lastNight, ...ahead] : ahead, updated, live }
}
