// GolfGrip's live data: starts from the bundled golf.json (schedules, winners,
// leaderboards, season races, TGL/WTGL), then keeps it fresh straight from
// ESPN's API. While any tour is on the course, its leaderboard refreshes every
// 30 seconds; TGL and WTGL match nights refresh every 20 seconds.
import { Capacitor } from '@capacitor/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { EMPTY_GOLF, fetchCurrentMatches, fetchLeaderboard, fetchPlayer, STROKE_TOURS, type Golf, type GolfEvent, type PlayerProfile, type TeamMatch, type TourId } from './golf'
import { load, save, usePersistent } from '../lib/storage'

const offline = import.meta.env.MODE === 'preview'
const apiGet = async (url: string) => {
  const r = await fetch(url, { cache: 'no-store' })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.text()
}

function mergeEvent(g: Golf, ev: GolfEvent, board: Golf['boards'][string]): Golf {
  const events = g.events.some((e) => e.id === ev.id && e.tour === ev.tour) ? g.events.map((e) => (e.id === ev.id && e.tour === ev.tour ? { ...e, ...ev, tv: ev.tv || e.tv, start: e.start, end: e.end } : e)) : [...g.events, ev].sort((a, b) => a.start.localeCompare(b.start))
  return { ...g, events, boards: board.length ? { ...g.boards, [ev.id]: board } : g.boards }
}
function mergeMatches(base: TeamMatch[], fresh: TeamMatch[]) {
  const m = new Map(base.map((x) => [x.id, x]))
  for (const x of fresh) m.set(x.id, x)
  return [...m.values()].sort((a, b) => a.date.localeCompare(b.date))
}

export interface Fav {
  id: string
  name: string
}

export function useGolfState(active: boolean) {
  const [golf, setGolf] = useState<Golf>(EMPTY_GOLF)
  const latest = useRef(golf)
  latest.current = golf
  const busy = useRef(false)
  const [favs, setFavs] = usePersistent<Fav[]>('golf.favs', [])
  const [players, setPlayers] = useState<Record<string, PlayerProfile>>({})
  // The event the Leaderboard should show (set from Schedule / Today).
  const [focus, setFocus] = useState<{ tour: TourId; id: string } | null>(null)

  // Each tour's current leaderboard, straight from ESPN (it lets any web page read it).
  const pullBoards = useCallback(async (tours: TourId[]) => {
    const got = await Promise.all(tours.map((t) => fetchLeaderboard(apiGet, t).catch(() => null)))
    setGolf((g) => {
      let n = g
      for (const r of got) if (r) n = mergeEvent(n, r.event, r.board)
      return n
    })
    return got.filter(Boolean).length
  }, [])

  const refresh = useCallback(async () => {
    if (busy.current || offline) return
    busy.current = true
    try {
      // The website's scheduled rebuild has the whole season (results, season races, world ranking).
      if (!Capacitor.isNativePlatform() && !import.meta.env.DEV) {
        const r = await fetch(`${new URL('./', location.href)}golf.json?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null)
        const built = r?.ok ? ((await r.json()) as Golf) : null
        if (built?.events?.length && built.updatedAt > latest.current.updatedAt) setGolf(built)
      }
      const n = await pullBoards(STROKE_TOURS)
      const m = (await Promise.all((['tgl', 'wtgl'] as const).map((t) => fetchCurrentMatches(apiGet, t).catch(() => [])))).flat()
      setGolf((g) => {
        const next = { ...g, matches: mergeMatches(g.matches, m), updatedAt: n || m.length ? new Date().toISOString() : g.updatedAt }
        save('golfCache', next)
        return next
      })
    } finally {
      busy.current = false
    }
  }, [pullBoards])

  // First paint from the bundled copy (loaded only when GolfGrip is opened), then the device cache, then the network.
  useEffect(() => {
    if (!active) return
    let alive = true
    ;(async () => {
      const bundled = ((await import('./golf.json')).default as unknown) as Golf
      const cached = await load<Golf | null>('golfCache', null)
      if (!alive) return
      const best = cached && cached.updatedAt > bundled.updatedAt ? { ...bundled, ...cached, season: Object.keys(cached.season ?? {}).length ? cached.season : bundled.season, owgr: cached.owgr?.length ? cached.owgr : bundled.owgr, wwgr: cached.wwgr?.length ? cached.wwgr : bundled.wwgr ?? [] } : bundled
      setGolf((cur) => (cur.updatedAt > best.updatedAt ? cur : best))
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

  // On the course: poll the live tours every 30 seconds.
  const liveTours = active ? [...new Set(golf.events.filter((e) => e.state === 'in' && STROKE_TOURS.includes(e.tour)).map((e) => e.tour))].sort().join(',') : ''
  const [liveTick, setLiveTick] = useState(0)
  useEffect(() => {
    if (!liveTours || offline) return
    let stop = false
    const poll = async () => {
      if (stop || document.visibilityState === 'hidden') return
      await pullBoards(liveTours.split(',') as TourId[])
      if (!stop) setLiveTick((n) => n + 1)
    }
    const id = setInterval(poll, 30e3)
    return () => {
      stop = true
      clearInterval(id)
    }
  }, [liveTours, pullBoards])

  // TGL / WTGL match in progress: every 20 seconds.
  const liveMatch = active && golf.matches.some((m) => m.state === 'in')
  useEffect(() => {
    if (!liveMatch || offline) return
    const id = setInterval(async () => {
      if (document.visibilityState === 'hidden') return
      const m = (await Promise.all((['tgl', 'wtgl'] as const).map((t) => fetchCurrentMatches(apiGet, t).catch(() => [])))).flat()
      if (m.length) setGolf((g) => ({ ...g, matches: mergeMatches(g.matches, m) }))
    }, 20e3)
    return () => clearInterval(id)
  }, [liveMatch])

  // Player cards, fetched when opened.
  const asked = useRef(new Set<string>())
  const wantPlayer = useCallback((id: string, tour: TourId = 'pga') => {
    if (offline || asked.current.has(id)) return
    asked.current.add(id)
    fetchPlayer(apiGet, id, tour)
      .then((p) => setPlayers((m) => ({ ...m, [id]: p })))
      .catch(() => asked.current.delete(id))
  }, [])

  const toggleFav = (f: Fav) => setFavs((list) => (list.some((x) => x.id === f.id) ? list.filter((x) => x.id !== f.id) : [...list, f]))

  return { golf, refreshGolf: refresh, golfLiveTick: liveTick, favs, toggleFav, players, wantPlayer, focus, setFocus }
}
