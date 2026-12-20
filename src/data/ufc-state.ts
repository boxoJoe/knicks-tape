// UFCTape's live data: starts from the bundled ufc.json (fight cards, results,
// fighter profiles, rankings), then keeps it fresh straight from ESPN's API.
// While an event is on, the card refreshes every 20 seconds.
import { Capacitor } from '@capacitor/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchCurrent, fetchFighter, isLive, nextEvent, type Fighter, type Ufc, type UfcEvent } from './ufc'
import { load, save } from '../lib/storage'
import { usePersistent } from '../lib/storage'

const EMPTY: Ufc = { updatedAt: '', events: [], fighters: {}, rankings: [] }
const offline = import.meta.env.MODE === 'preview'
const apiGet = async (url: string) => {
  const r = await fetch(url, { cache: 'no-store' })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.text()
}

/** Put fresh events over the stored ones (same id = replace). */
function mergeEvents(base: UfcEvent[], fresh: UfcEvent[]) {
  const m = new Map(base.map((e) => [e.id, e]))
  for (const e of fresh) m.set(e.id, e)
  return [...m.values()].sort((a, b) => a.date.localeCompare(b.date))
}

export type Picks = Record<string, 'a' | 'b'>

export function useUfcState(active: boolean) {
  const [ufc, setUfc] = useState<Ufc>(EMPTY)
  const latest = useRef(ufc)
  latest.current = ufc
  const busy = useRef(false)
  const [picks, setPicks] = usePersistent<Picks>('ufc.picks', {})

  const refresh = useCallback(async () => {
    if (busy.current || offline) return
    busy.current = true
    try {
      let base = latest.current
      // The website's scheduled rebuild has rankings and profiles ESPN can't give the browser.
      if (!Capacitor.isNativePlatform() && !import.meta.env.DEV) {
        const r = await fetch(`${new URL('./', location.href)}ufc.json?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null)
        const built = r?.ok ? ((await r.json()) as Ufc) : null
        if (built?.events?.length && built.updatedAt > base.updatedAt) base = built
      }
      const cur = await fetchCurrent(apiGet).catch(() => [])
      const next: Ufc = { ...base, events: mergeEvents(base.events, cur), updatedAt: cur.length ? new Date().toISOString() : base.updatedAt }
      setUfc(next)
      save('ufcCache', next)
    } finally {
      busy.current = false
    }
  }, [])

  // First paint from the bundled copy (loaded only when UFCTape is opened), then the device cache, then the network.
  useEffect(() => {
    if (!active) return
    let alive = true
    ;(async () => {
      const bundled = ((await import('./ufc.json')).default as unknown) as Ufc
      const cached = await load<Ufc | null>('ufcCache', null)
      if (!alive) return
      const best = cached && cached.updatedAt > bundled.updatedAt ? { ...cached, rankings: cached.rankings.length ? cached.rankings : bundled.rankings } : bundled
      setUfc((cur) => (cur.updatedAt > best.updatedAt ? cur : best))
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

  // Fight night: poll the card every 20 seconds.
  const ev = nextEvent(ufc)
  const liveId = active && ev && isLive(ev) ? ev.id : undefined
  const [liveTick, setLiveTick] = useState(0)
  useEffect(() => {
    if (!liveId || offline) return
    let stop = false
    const poll = async () => {
      try {
        const cur = await fetchCurrent(apiGet)
        if (stop || !cur.length) return
        setUfc((u) => ({ ...u, events: mergeEvents(u.events, cur), updatedAt: new Date().toISOString() }))
        setLiveTick((n) => n + 1)
      } catch {
        /* next tick */
      }
    }
    poll()
    const id = setInterval(poll, 20e3)
    return () => {
      stop = true
      clearInterval(id)
    }
  }, [liveId])

  // Fighter profiles not in the bundle are fetched on demand (ESPN allows any page to read them).
  const asked = useRef(new Set<string>())
  const wantFighter = useCallback((id: string) => {
    if (offline || asked.current.has(id) || latest.current.fighters[id]) return
    asked.current.add(id)
    fetchFighter(apiGet, id)
      .then((f: Fighter) => setUfc((u) => ({ ...u, fighters: { ...u.fighters, [id]: f } })))
      .catch(() => asked.current.delete(id))
  }, [])

  const setPick = (boutId: string, side: 'a' | 'b' | null) =>
    setPicks((p) => {
      const n = { ...p }
      if (side) n[boutId] = side
      else delete n[boutId]
      return n
    })

  return { ufc, refreshUfc: refresh, ufcLiveTick: liveTick, wantFighter, picks, setPick }
}
