// The Strip's state: the reader's own page of strips, which strips they've
// read each day, and the latest webcomic titles (strip.json, rebuilt by GitHub
// once a day). The lineup itself is worked out from the date on the device,
// so a new day's strips appear the moment the New York date turns over.
import { Capacitor } from '@capacitor/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { usePersistent, load, save } from '../lib/storage'
import { DEFAULT_PAGE, stripDay, shiftDay } from './strip-catalog'

export interface WebStrip {
  title: string
  url: string
  date?: string
  /** Shown inline only where the comic's license allows it (xkcd, CC BY-NC). */
  img?: string
  alt?: string
}
export interface StripData {
  updatedAt: string | null
  day: string | null
  web: Record<string, WebStrip>
}
export const EMPTY_STRIP: StripData = { updatedAt: null, day: null, web: {} }

const offline = import.meta.env.MODE === 'preview'

export function useStripState(active: boolean) {
  const [strip, setStrip] = useState<StripData>(EMPTY_STRIP)
  const [today, setToday] = useState(stripDay)
  const [page, setPage] = usePersistent<string[]>('strip.page', DEFAULT_PAGE)
  const [readLog, setReadLog] = usePersistent<Record<string, string[]>>('strip.read', {})
  const latest = useRef(strip)
  latest.current = strip
  const fetchedFor = useRef('')

  const refreshStrip = useCallback(async () => {
    if (offline || Capacitor.isNativePlatform() || import.meta.env.DEV) return
    const r = await fetch(`${new URL('./', location.href)}strip.json?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null)
    const built = r?.ok ? ((await r.json().catch(() => null)) as StripData | null) : null
    if (built?.updatedAt && built.updatedAt > (latest.current.updatedAt ?? '')) {
      setStrip({ ...EMPTY_STRIP, ...built })
      save('stripCache', built)
    }
  }, [])

  useEffect(() => {
    if (!active) return
    let alive = true
    ;(async () => {
      const bundled = (await import('./strip.json')).default as unknown as StripData
      if (alive && bundled.updatedAt) setStrip((cur) => (cur.updatedAt ? cur : { ...EMPTY_STRIP, ...bundled }))
      const cached = await load<StripData | null>('stripCache', null)
      if (alive && cached?.updatedAt && cached.updatedAt > (latest.current.updatedAt ?? '')) setStrip({ ...EMPTY_STRIP, ...cached })
    })()
    // Once a day: check (locally, no network) whether the date has turned over.
    const check = () => setToday(stripDay())
    const id = setInterval(check, 15 * 60e3)
    const onVisible = () => document.visibilityState === 'visible' && check()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [active])

  // One fetch of the day's webcomic titles per day.
  useEffect(() => {
    if (!active || fetchedFor.current === today) return
    fetchedFor.current = today
    refreshStrip()
  }, [active, today, refreshStrip])

  const markRead = (day: string, id: string) => {
    if (readLog[day]?.includes(id)) return
    const oldest = shiftDay(stripDay(), -21)
    const next: Record<string, string[]> = {}
    for (const [d, ids] of Object.entries(readLog)) if (d >= oldest) next[d] = ids
    next[day] = [...(next[day] ?? []), id]
    setReadLog(next)
  }
  const togglePage = (id: string) => setPage(page.includes(id) ? page.filter((x) => x !== id) : [...page, id])
  const movePage = (id: string, by: number) => {
    const i = page.indexOf(id)
    const j = i + by
    if (i < 0 || j < 0 || j >= page.length) return
    const next = [...page]
    ;[next[i], next[j]] = [next[j], next[i]]
    setPage(next)
  }
  return { strip, stripToday: today, stripPage: page, togglePage, movePage, readLog, markRead, refreshStrip }
}
