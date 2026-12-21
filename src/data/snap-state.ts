// The Snap's live data. The league file starts from the bundled snap.json
// (loaded only when The Snap is opened), then the device cache, then the
// website's rebuild (every few minutes), then ESPN's API directly. While any
// game is on (or about to start), the scoreboard refreshes every 30 seconds.
// Gamecasts, other weeks and team pages are fetched when they're opened
// (useGamecast, useWeek, useTeamPage), straight from ESPN.
import { Capacitor } from '@capacitor/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { EMPTY_SNAP, fetchGamecast, fetchScoreboard, fetchSnap, fetchTeamPage, isLiveish, type SnapData, type TeamPage } from './snap'
import type { GameDetail, ScoreWeek } from './nfl'
import { load, save } from '../lib/storage'
import { usePersistent } from '../lib/storage'

const offline = import.meta.env.MODE === 'preview'
const apiGet = async (url: string) => {
  const r = await fetch(url, { cache: 'no-store' })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.text()
}
const CACHE = 'snap.cache'

export function useSnapState(active: boolean) {
  const [snap, setSnap] = useState<SnapData>(EMPTY_SNAP)
  const latest = useRef(snap)
  latest.current = snap
  const busy = useRef(false)
  // The teams this fan follows (team abbrs). Empty = the whole league.
  const [snapTeams, setSnapTeams] = usePersistent<string[]>('snap.teams', [])
  // The game the Gamecast tab shows (picked on Scores, Schedule or Today).
  const [snapGameId, setSnapGameId] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (busy.current || offline) return
    busy.current = true
    try {
      let base = latest.current
      if (!Capacitor.isNativePlatform() && !import.meta.env.DEV) {
        const r = await fetch(`${new URL('./', location.href)}snap.json?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null)
        const built = r?.ok ? ((await r.json().catch(() => null)) as SnapData | null) : null
        if (built?.standings?.length && built.updatedAt > base.updatedAt) base = { ...EMPTY_SNAP, ...built }
      }
      // The iOS app and dev server fetch the slow parts themselves every 6 hours; the website only the live parts.
      const full = (Capacitor.isNativePlatform() || import.meta.env.DEV) && (!base.leagueAt || Date.now() - new Date(base.leagueAt).getTime() > 6 * 3600e3)
      const next = await fetchSnap(apiGet, base, undefined, full).catch(() => base)
      setSnap(next)
      save(CACHE, next)
    } finally {
      busy.current = false
    }
  }, [])

  useEffect(() => {
    if (!active) return
    let alive = true
    ;(async () => {
      const bundled = { ...EMPTY_SNAP, ...(((await import('./snap.json')).default as unknown) as SnapData) }
      const cached = await load<SnapData | null>(CACHE, null)
      if (!alive) return
      const best = cached && cached.updatedAt > bundled.updatedAt ? { ...bundled, ...cached } : bundled
      setSnap((cur) => (cur.updatedAt > best.updatedAt ? cur : best))
      latest.current = best
      refresh()
    })()
    const id = setInterval(refresh, 10 * 60e3)
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [active, refresh])

  // Game time: the week's scoreboard every 30 seconds.
  const weekLive = active && !!snap.week?.games.some((g) => isLiveish(g))
  useEffect(() => {
    if (!weekLive || offline) return
    let stop = false
    const poll = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const w = await fetchScoreboard(apiGet)
        if (!stop && w.games.length) setSnap((cur) => ({ ...cur, week: w }))
      } catch {
        /* next tick */
      }
    }
    poll()
    const id = setInterval(poll, 30e3)
    return () => {
      stop = true
      clearInterval(id)
    }
  }, [weekLive])

  return { snap, refreshSnap: refresh, snapTeams, setSnapTeams, snapGameId, setSnapGameId }
}

// ---------- on demand ----------
const games = new Map<string, { at: number; d: GameDetail & { date?: string } }>()

/** One game's gamecast: every 15 seconds while it's on, every 2 minutes before kickoff, once when it's over. */
export function useGamecast(id: string | null | undefined) {
  const [d, setD] = useState<(GameDetail & { date?: string }) | null>(() => (id ? games.get(id)?.d ?? null : null))
  const [failed, setFailed] = useState(false)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!id) return
    setD(games.get(id)?.d ?? null)
    setFailed(false)
    if (offline) return
    let stop = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const poll = async () => {
      if (document.visibilityState === 'visible') {
        try {
          const g = await fetchGamecast(apiGet, id)
          if (stop) return
          games.set(id, { at: Date.now(), d: g })
          setD(g)
          setFailed(false)
          setTick((n) => n + 1)
          if (g.state === 'post') return // final: nothing more to fetch
        } catch {
          if (!stop) setFailed(true)
        }
      }
      if (stop) return
      const cur = games.get(id)?.d
      timer = setTimeout(poll, cur?.state === 'in' ? 15e3 : 120e3)
    }
    const c = games.get(id)
    if (c && c.d.state === 'post') return
    poll()
    return () => {
      stop = true
      if (timer) clearTimeout(timer)
    }
  }, [id])
  return { d, failed, tick }
}

const weeks = new Map<string, { at: number; w: ScoreWeek }>()
/** Any week's scoreboard (null = the current week from the league file). */
export function useWeek(ref: { seasonType: number; week: number } | null) {
  const key = ref ? `${ref.seasonType}:${ref.week}` : ''
  const [w, setW] = useState<ScoreWeek | null>(() => (key ? weeks.get(key)?.w ?? null : null))
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!ref || offline) return
    const c = weeks.get(key)
    setW(c?.w ?? null)
    setFailed(false)
    if (c && Date.now() - c.at < 5 * 60e3) return
    let stop = false
    fetchScoreboard(apiGet, ref)
      .then((x) => {
        if (stop) return
        weeks.set(key, { at: Date.now(), w: x })
        setW(x)
      })
      .catch(() => !stop && setFailed(true))
    return () => {
      stop = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return { w, failed }
}

const pages = new Map<string, TeamPage>()
/** A team's schedule, roster, depth chart and player stats (kept on the device for 30 minutes). */
export function useTeamPage(abbr: string | null) {
  const [p, setP] = useState<TeamPage | null>(() => (abbr ? pages.get(abbr) ?? null : null))
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!abbr || offline) return
    let stop = false
    setFailed(false)
    ;(async () => {
      const mem = pages.get(abbr) ?? (await load<TeamPage | null>(`snap.team.${abbr}`, null))
      if (stop) return
      setP(mem && mem.abbr === abbr ? mem : null)
      if (mem && Date.now() - new Date(mem.at).getTime() < 30 * 60e3) return
      try {
        const fresh = await fetchTeamPage(apiGet, abbr)
        if (stop) return
        pages.set(abbr, fresh)
        save(`snap.team.${abbr}`, fresh)
        setP(fresh)
      } catch {
        if (!stop) setFailed(true)
      }
    })()
    return () => {
      stop = true
    }
  }, [abbr])
  return { p, failed }
}
