// The Register's live state. First paint from the bundled register.json, then
// the device cache, then the website's copy (rebuilt by GitHub every 10
// minutes), then the sources any device can read directly (USGS, NWS, the
// Federal Register, Polymarket). Repeats every 10 minutes while the app is
// open and whenever it comes back to the foreground.
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { EMPTY_REGISTER, fetchLive, type RegisterData } from './register'
import { load, save, usePersistent } from '../lib/storage'

export const REGISTER_REFRESH_MS = 10 * 60 * 1000
const offline = import.meta.env.MODE === 'preview'

const webGet = async (url: string) => {
  const r = await fetch(url, { cache: 'no-store' })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.text()
}
const nativeGet = async (url: string) => {
  const r = await CapacitorHttp.get({ url, responseType: 'text', headers: { 'User-Agent': 'TheRegister/0.1 (iOS)', Accept: 'application/json, application/geo+json, */*' }, connectTimeout: 10000, readTimeout: 10000 })
  if (r.status >= 400) throw new Error(`${r.status}`)
  return typeof r.data === 'string' ? r.data : JSON.stringify(r.data)
}

export function useRegisterState(active: boolean) {
  const [reg, setReg] = useState<RegisterData>(EMPTY_REGISTER)
  const [checkedAt, setCheckedAt] = useState<string | null>(null)
  const latest = useRef(reg)
  latest.current = reg
  const busy = useRef(false)
  const [watchlist, setWatchlist] = usePersistent<string[]>('register.watch', [])
  // Topics, people or bills the reader follows: each gets its own row on the front page.
  const [follows, setFollows] = usePersistent<string[]>('register.follows', [])
  // When the reader last had The Register open, as of the start of this visit.
  const [since, setSince] = useState<string | null>(null)
  useEffect(() => {
    if (!active) return
    let hiddenAt = 0
    load<string | null>('register.lastSeen', null).then((v) => {
      setSince(v)
      save('register.lastSeen', new Date().toISOString())
    })
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now()
        save('register.lastSeen', new Date().toISOString())
      } else if (hiddenAt && Date.now() - hiddenAt > 30 * 60e3) setSince(new Date(hiddenAt).toISOString()) // back after a while: a new visit
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [active])

  const refreshRegister = useCallback(async () => {
    if (busy.current || offline) return
    busy.current = true
    try {
      if (!Capacitor.isNativePlatform() && !import.meta.env.DEV) {
        const r = await fetch(`${new URL('./', location.href)}register.json?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null)
        const built = r?.ok ? ((await r.json()) as RegisterData) : null
        if (built?.updatedAt && built.updatedAt > latest.current.updatedAt) setReg({ ...EMPTY_REGISTER, ...built })
      }
      const live = await fetchLive(Capacitor.isNativePlatform() ? nativeGet : webGet)
      setReg((cur) => {
        const next: RegisterData = {
          ...cur,
          quakes: live.quakes ?? cur.quakes,
          alerts: live.alerts ?? cur.alerts,
          docs: live.docs ?? cur.docs,
          markets: live.markets?.length ? live.markets : cur.markets,
        }
        save('registerCache', next)
        return next
      })
      setCheckedAt(new Date().toISOString())
    } finally {
      busy.current = false
    }
  }, [])

  useEffect(() => {
    if (!active) return
    let alive = true
    ;(async () => {
      const bundled = (await import('./register.json')).default as unknown as RegisterData
      if (alive && bundled.updatedAt) setReg((cur) => (cur.updatedAt ? cur : { ...EMPTY_REGISTER, ...bundled }))
      const cached = await load<RegisterData | null>('registerCache', null)
      if (alive && cached?.updatedAt && cached.updatedAt > latest.current.updatedAt) setReg({ ...EMPTY_REGISTER, ...cached })
      refreshRegister()
    })()
    const id = setInterval(refreshRegister, REGISTER_REFRESH_MS)
    const onVisible = () => document.visibilityState === 'visible' && refreshRegister()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [active, refreshRegister])

  const toggleWatch = (id: string) => setWatchlist(watchlist.includes(id) ? watchlist.filter((x) => x !== id) : [...watchlist, id])
  const toggleFollow = (q: string) => {
    const k = q.trim()
    if (!k) return
    const has = follows.some((f) => f.toLowerCase() === k.toLowerCase())
    setFollows(has ? follows.filter((f) => f.toLowerCase() !== k.toLowerCase()) : [...follows, k].slice(-12))
  }
  return { reg, regCheckedAt: checkedAt, refreshRegister, watchlist: new Set(watchlist), toggleWatch, follows, toggleFollow, regSince: since, markSeen: () => setSince(new Date().toISOString()) }
}
