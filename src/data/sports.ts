// Scores, schedule, standings and stats for the UI, kept fresh by where the app runs:
//   iOS app (Capacitor)  -> reads ESPN's pages directly (CapacitorHttp, no CORS)
//   npm run dev          -> same, through the dev /feed-proxy
//   web (GitHub Pages)   -> ./sports.json, rebuilt by the scheduled GitHub Action,
//                           plus ESPN's public scoreboard API for live scores
// During a Knicks game the live box score refreshes every 20 seconds.
import { Capacitor } from '@capacitor/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import snapshot from './sports.json'
import { etDate, fetchGame, fetchScoreDay, fetchSports, parseScoreApi, TEAM, type GameDetail, type SchedGame, type ScoreDay, type Sports, type StandRow } from './espn'
import { fetcher } from './feeds'
import { load, save } from '../lib/storage'

export type { Sports, SchedGame, StandRow, GameDetail, ScoreDay }
const SNAP = snapshot as unknown as Sports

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
export const nextGame = (s: Sports, now = Date.now()) => s.schedule.find((g) => g.state !== 'post' && new Date(g.tipoff).getTime() + WINDOW_AFTER > now)
export const lastGame = (s: Sports) => s.schedule.filter((g) => g.state === 'post' && g.us !== undefined).at(-1)
export const ordinal = (n: number) => n + (['th', 'st', 'nd', 'rd'][(n % 100 >> 3) ^ 1 && n % 10] || 'th')
export const teamRow = (s: Sports, id: string) => [...s.standings.east, ...s.standings.west].find((r) => r.team.id === id)
export const leagueTeam = (s: Sports, id: string) => s.league.find((t) => t.team.id === id)

// ---------- loading ----------
const webBase = () => new URL('./', location.href).toString()

async function loadRemote(prev: Sports): Promise<Sports | null> {
  const get = fetcher()
  if (get) return fetchSports(get, undefined, prev)
  if (Capacitor.isNativePlatform() || import.meta.env.DEV) return null
  const r = await fetch(`${webBase()}sports.json?t=${Date.now()}`, { cache: 'no-store' })
  return r.ok ? r.json() : null
}

// ESPN's public scoreboard API, for the web build during a game. Gives score,
// clock and quarter lines; the full box score comes from sports.json.
async function webLive(game: SchedGame, prev?: GameDetail): Promise<Partial<GameDetail> | null> {
  const r = await fetch('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard', { cache: 'no-store' })
  if (!r.ok) return null
  const j = await r.json()
  const ev = (j.events ?? []).find((e: any) => e.id === game.id)
  if (!ev) return null
  const comp = ev.competitions[0]
  const side = (c: any, base?: GameDetail['us']) => ({ ...(base ?? { record: undefined }), abbr: c.team.abbreviation, name: c.team.shortDisplayName, score: Number(c.score ?? 0), lines: (c.linescores ?? []).map((l: any) => Number(l.value ?? 0)), home: c.homeAway === 'home' })
  const us = comp.competitors.find((c: any) => c.team.id === TEAM.id)
  const them = comp.competitors.find((c: any) => c.team.id !== TEAM.id)
  return {
    id: game.id,
    state: ev.status.type.state,
    detail: ev.status.type.shortDetail ?? ev.status.type.detail,
    period: ev.status.period,
    clock: ev.status.displayClock,
    us: side(us, prev?.us),
    them: side(them, prev?.them),
  }
}

export function useSportsState() {
  const [sports, setSports] = useState<Sports>(SNAP)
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
    load<Sports | null>('sportsCache', null).then((c) => c && setSports((cur) => (c.updatedAt > cur.updatedAt ? c : cur)))
    refresh()
    const id = setInterval(refresh, 10 * 60e3)
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  // Live game: poll every 20 seconds while a Knicks game is on.
  const game = currentGame(sports)
  const gameId = game?.id
  useEffect(() => {
    if (!gameId) return
    let stop = false
    const poll = async () => {
      const g = sports.schedule.find((x) => x.id === gameId)!
      try {
        const get = fetcher()
        let detail: Partial<GameDetail> | null = null
        if (get) detail = await fetchGame(get, gameId)
        else detail = await webLive(g, sports.games[gameId])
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
    return () => {
      stop = true
      clearInterval(id)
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
const SCORE_API = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard'

async function loadDay(date: string): Promise<ScoreDay | null> {
  const get = fetcher()
  if (get) return fetchScoreDay(get, date)
  if (import.meta.env.MODE === 'preview') return null
  const r = await fetch(`${SCORE_API}?dates=${date}`, { cache: 'no-store' })
  return r.ok ? { date, games: parseScoreApi(await r.json()) } : null
}

/**
 * Starts from the bundled/rebuilt week, then keeps it fresh while the Scores
 * page is open: today's games every 20 seconds, the other days every 10 minutes.
 */
export function useScores(base: ScoreDay[]) {
  const today = etDate(0)
  const dates = Array.from({ length: 8 }, (_, i) => etDate(i))
  const [days, setDays] = useState<Record<string, ScoreDay>>({})
  const [updated, setUpdated] = useState<number | null>(null)
  const [live, setLive] = useState(false)

  useEffect(() => {
    let stop = false
    const put = (d: ScoreDay | null) => {
      if (stop || !d) return false
      setDays((cur) => ({ ...cur, [d.date]: d }))
      return true
    }
    const tick = async () => {
      if (document.visibilityState !== 'visible') return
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
  return { days: dates.map((d) => days[d] ?? fromBase[d] ?? { date: d, games: [] }), updated, live }
}
