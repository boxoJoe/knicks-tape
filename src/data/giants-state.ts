// Royal Blue's live data: starts from the bundled giants.json (loaded only when
// the Giants app is opened), then the device cache, then the website's 20-minute
// rebuild, then ESPN's API directly. On game day the Giants game refreshes every
// 15 seconds and the rest of the NFL scoreboard every 30 seconds.
import { Capacitor } from '@capacitor/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { currentGame, EMPTY_GIANTS, fetchGame, fetchGiants, fetchWeek, type GameDetail, type Giants } from './nfl'
import { firstCopy, published } from './published'
import { load, save } from '../lib/storage'

const offline = import.meta.env.MODE === 'preview'
const apiGet = async (url: string) => {
  const r = await fetch(url, { cache: 'no-store' })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.text()
}
const CACHE = 'nyg.cache'

export function useGiantsState(active: boolean) {
  const [giants, setGiants] = useState<Giants>(EMPTY_GIANTS)
  const latest = useRef(giants)
  latest.current = giants
  const busy = useRef(false)
  const [nygTick, setTick] = useState(0)

  const refresh = useCallback(async () => {
    if (busy.current || offline) return
    busy.current = true
    try {
      let base = latest.current
      // The website's scheduled rebuild has the roster, depth chart and league ranks.
      const built = await published<Giants>('giants.json')
      if (built?.schedule?.length && built.updatedAt > base.updatedAt) base = built
      // The iOS app and dev server fetch everything themselves; the website only the live parts.
      const full = Capacitor.isNativePlatform() && (!base.leagueAt || Date.now() - new Date(base.leagueAt).getTime() > 6 * 3600e3)
      const next = await fetchGiants(apiGet, base, undefined, full).catch(() => base)
      setGiants(next)
      save(CACHE, next)
    } finally {
      busy.current = false
    }
  }, [])

  useEffect(() => {
    if (!active) return
    let alive = true
    ;(async () => {
      const bundled = { ...EMPTY_GIANTS, ...(import.meta.env.MODE === 'web' ? await firstCopy<Giants>('giants.json') : ((await import('./giants.json')).default as unknown as Giants)) }
      const cached = await load<Giants | null>(CACHE, null)
      if (!alive) return
      const best = cached && cached.updatedAt > bundled.updatedAt ? { ...bundled, ...cached } : bundled
      setGiants((cur) => (cur.updatedAt > best.updatedAt ? cur : best))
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

  // Game day: the Giants game every 15 seconds.
  const game = currentGame(giants)
  const liveId = active ? game?.id : undefined
  useEffect(() => {
    if (!liveId || offline) return
    let stop = false
    const poll = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const d: GameDetail = await fetchGame(apiGet, liveId)
        if (stop) return
        setGiants((cur) => {
          const schedule = cur.schedule.map((x) => (x.id === liveId ? { ...x, state: d.state, detail: d.detail, us: x.home ? d.home.score : d.away.score, them: x.home ? d.away.score : d.home.score } : x))
          return { ...cur, schedule, games: { ...cur.games, [liveId]: { ...cur.games[liveId], ...d, injuries: Object.keys(d.injuries).length ? d.injuries : (cur.games[liveId]?.injuries ?? {}) } } }
        })
        setTick((n) => n + 1)
        if (d.state === 'post') refresh()
      } catch {
        /* next tick */
      }
    }
    poll()
    const id = setInterval(poll, 15e3)
    // Coming back to the app asks for the score at once, not at the next tick.
    document.addEventListener('visibilitychange', poll)
    return () => {
      stop = true
      clearInterval(id)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [liveId, refresh])

  // Around the league: while any game this week is on (or about to be), the scoreboard every 30 seconds.
  const weekLive = active && !!giants.week?.games.some((g) => g.state === 'in' || (g.state === 'pre' && Math.abs(new Date(g.date).getTime() - Date.now()) < 20 * 60e3))
  useEffect(() => {
    if (!weekLive || offline) return
    let stop = false
    const poll = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const w = await fetchWeek(apiGet)
        if (!stop && w.games.length) setGiants((cur) => ({ ...cur, week: w }))
      } catch {
        /* next tick */
      }
    }
    const id = setInterval(poll, 30e3)
    return () => {
      stop = true
      clearInterval(id)
    }
  }, [weekLive])

  return { giants, refreshGiants: refresh, nygTick }
}
