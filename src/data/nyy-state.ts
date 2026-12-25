// The Pinstripe's live data: starts from the bundled nyy.json (schedule,
// standings, roster stats, transactions, last box score), then keeps it fresh.
// On the website the scheduled GitHub build republishes nyy.json every 20
// minutes; the app also reads ESPN's API directly (it allows any web page), so
// a game in progress updates pitch by pitch: every 10 seconds while live,
// every minute in the half hour before first pitch.
import { useCallback, useEffect, useRef, useState } from 'react'
import { currentGame, EMPTY_NYY, fetchPlayerExtra, fetchSchedule, fetchSummary, type GameDetail, type MGame, type PlayerExtra, type Yanks } from './nyy'
import { firstCopy, onSite, published } from './published'
import { load, save } from '../lib/storage'

const offline = import.meta.env.MODE === 'preview'
const apiGet = async (url: string) => {
  const r = await fetch(url, { cache: 'no-store' })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.text()
}
const newer = (a?: string, b?: string) => (a ?? '') > (b ?? '')

/** A refreshed schedule knows less about a game being played than the live poll does: keep the live score. */
const keepLive = (next: MGame[], cur: MGame[]) => {
  const live = new Map(cur.filter((g) => g.state === 'in' && g.us !== undefined).map((g) => [g.id, g]))
  return next.map((g) => (g.state !== 'post' && live.get(g.id)) || g)
}

export function useNyyState(active: boolean) {
  const [nyy, setNyy] = useState<Yanks>(EMPTY_NYY)
  const latest = useRef(nyy)
  latest.current = nyy
  const busy = useRef(false)
  // Box scores by game id (the live game, the last game, anything opened from Schedule).
  const [details, setDetails] = useState<Record<string, GameDetail>>({})
  // The game Game Day should show; null = automatic (live, else next, else last).
  const [gameFocus, setGameFocus] = useState<string | null>(null)
  const [extras, setExtras] = useState<Record<string, PlayerExtra>>({})

  const refresh = useCallback(async () => {
    if (busy.current || offline) return
    busy.current = true
    try {
      if (onSite) {
        const built = await published<Yanks>('nyy.json')
        if (built?.games?.length && newer(built.updatedAt, latest.current.updatedAt)) setNyy((cur) => ({ ...built, games: keepLive(built.games, cur.games) }))
      } else {
        // Device and dev server: refresh this season's schedule straight from ESPN.
        const y = new Date().getFullYear()
        const got = (await Promise.all([1, 2, 3].map((t) => fetchSchedule(apiGet, y, t as 1 | 2 | 3).catch(() => null)))).flatMap((r) => r?.games ?? [])
        if (got.length)
          setNyy((cur) => {
            const m = new Map(cur.games.map((g) => [g.id, g]))
            for (const g of got) m.set(g.id, g)
            const next = { ...cur, games: keepLive([...m.values()], cur.games).sort((a, b) => a.date.localeCompare(b.date)), updatedAt: new Date().toISOString() }
            save('nyyCache', next)
            return next
          })
      }
    } finally {
      busy.current = false
    }
  }, [])

  useEffect(() => {
    if (!active) return
    let alive = true
    ;(async () => {
      const bundled = (import.meta.env.MODE === 'web' ? await firstCopy<Yanks>('nyy.json') : ((await import('./nyy.json')).default as unknown as Yanks)) ?? EMPTY_NYY
      const cached = await load<Yanks | null>('nyyCache', null)
      if (!alive) return
      const best = cached && newer(cached.updatedAt, bundled.updatedAt) && cached.games?.length ? { ...bundled, ...cached } : bundled
      setNyy((cur) => (newer(cur.updatedAt, best.updatedAt) ? cur : best))
      latest.current = best
      if (best.last) setDetails((d) => ({ [best.last!.id]: best.last!, ...d }))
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

  // Pull one game's full detail, and fold its score back into the schedule.
  const pullGame = useCallback(async (id: string) => {
    if (offline) return null
    const d = await fetchSummary(apiGet, id).catch(() => null)
    if (!d) return null
    setDetails((m) => ({ ...m, [id]: d }))
    setNyy((y) => {
      const g = y.games.find((x) => x.id === id)
      if (!g) return y
      const us = g.home ? d.home : d.away
      const them = g.home ? d.away : d.home
      const upd: MGame = { ...g, state: d.state, detail: d.detail || g.detail, us: d.state === 'pre' ? undefined : us.runs, them: d.state === 'pre' ? undefined : them.runs, wp: d.wp ?? g.wp, lp: d.lp ?? g.lp, sv: d.sv ?? g.sv }
      return { ...y, games: y.games.map((x) => (x.id === id ? upd : x)) }
    })
    return d
  }, [])

  // Live: the current game every 10 seconds; the half hour before first pitch, every minute.
  const [, setClock] = useState(0)
  useEffect(() => {
    if (!active) return
    const id = setInterval(() => setClock((n) => n + 1), 30e3)
    return () => clearInterval(id)
  }, [active])
  const cur = active ? currentGame(nyy) : undefined
  const curId = cur?.id
  const curLive = cur?.state === 'in'
  useEffect(() => {
    if (!curId || offline) return
    let stop = false
    const poll = async () => {
      if (stop || document.visibilityState === 'hidden') return
      await pullGame(curId)
    }
    poll()
    const id = setInterval(poll, curLive ? 10e3 : 60e3)
    // Coming back to the app asks for the score at once, not at the next tick.
    document.addEventListener('visibilitychange', poll)
    return () => {
      stop = true
      clearInterval(id)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [curId, curLive, pullGame])

  const asked = useRef(new Set<string>())
  const wantGame = useCallback(
    (id: string) => {
      if (asked.current.has(id)) return
      asked.current.add(id)
      pullGame(id).then((d) => !d && asked.current.delete(id))
    },
    [pullGame],
  )
  const askedP = useRef(new Set<string>())
  const wantPlayerExtra = useCallback((id: string) => {
    if (offline || askedP.current.has(id)) return
    askedP.current.add(id)
    fetchPlayerExtra(apiGet, id)
      .then((x) => setExtras((m) => ({ ...m, [id]: x })))
      .catch(() => askedP.current.delete(id))
  }, [])

  return { nyy, refreshNyy: refresh, nyyDetails: details, wantGame, gameFocus, setGameFocus, nyyExtras: extras, wantPlayerExtra, nyyGet: apiGet }
}
