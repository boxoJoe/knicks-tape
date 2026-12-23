// Currents' live state. First paint from the bundled currents.json, then the
// device cache, then the website's copy, which GitHub rebuilds every 5 minutes
// from the grid operators, FERC and the stakeholder calendars. Repeats every
// 5 minutes while the app is open and whenever it comes back to the front.
// The iOS app reads the same published file, so it needs no server of its own.
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { EMPTY_CURRENTS, type CurrentsData } from './currents'
import { useLastSeen } from '../lib/lastSeen'
import { load, save, usePersistent } from '../lib/storage'

export const CURRENTS_REFRESH_MS = 5 * 60 * 1000
const SITE = 'https://boxojoe.github.io/knicks-tape/'
const offline = import.meta.env.MODE === 'preview'

async function fetchBuilt(): Promise<CurrentsData | null> {
  if (Capacitor.isNativePlatform()) {
    const r = await CapacitorHttp.get({ url: `${SITE}currents.json?t=${Date.now()}`, responseType: 'json', connectTimeout: 10000, readTimeout: 15000 }).catch(() => null)
    if (!r || r.status >= 400) return null
    return (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as CurrentsData
  }
  if (import.meta.env.DEV) return null
  const r = await fetch(`${new URL('./', location.href)}currents.json?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null)
  return r?.ok ? ((await r.json()) as CurrentsData) : null
}

let fercText: Promise<Record<string, string[]>> | null = null
/** The full text of one FERC document from the published file, fetched once per visit. */
export async function fercDocText(id: string): Promise<string[] | null> {
  fercText ??= (async () => {
    if (Capacitor.isNativePlatform()) {
      const r = await CapacitorHttp.get({ url: `${SITE}currents-ferc.json`, responseType: 'json', connectTimeout: 10000, readTimeout: 20000 }).catch(() => null)
      return !r || r.status >= 400 ? {} : ((typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as Record<string, string[]>)
    }
    const r = await fetch(`${new URL('./', location.href)}currents-ferc.json`).catch(() => null)
    return r?.ok ? ((await r.json()) as Record<string, string[]>) : {}
  })()
  const all = await fercText
  if (!Object.keys(all).length) fercText = null
  return all[id] ?? null
}

export function useCurrentsState(active: boolean) {
  const [cur, setCur] = useState<CurrentsData>(EMPTY_CURRENTS)
  const latest = useRef(cur)
  latest.current = cur
  const busy = useRef(false)
  // Dockets the reader follows (e.g. "ER27-531"): each gets its own card on the Dockets tab.
  const [dockets, setDockets] = usePersistent<string[]>('cur.dockets', [])
  // The operator the Grid tab last showed.
  const [isoPick, setIsoPick] = usePersistent<string>('cur.iso', 'PJM')

  // When the reader last had Currents open, as of the start of this visit.
  const [since, setSince] = useLastSeen('cur.lastSeen', active)

  const refreshCurrents = useCallback(async () => {
    if (busy.current || offline) return
    busy.current = true
    try {
      const built = await fetchBuilt()
      if (built?.updatedAt && built.updatedAt > latest.current.updatedAt) {
        const next = { ...EMPTY_CURRENTS, ...built }
        setCur(next)
        save('currentsCache', next)
      }
    } finally {
      busy.current = false
    }
  }, [])

  useEffect(() => {
    if (!active) return
    let alive = true
    ;(async () => {
      const bundled = (await import('./currents.json')).default as unknown as CurrentsData
      if (alive && bundled.updatedAt) setCur((c) => (c.updatedAt ? c : { ...EMPTY_CURRENTS, ...bundled }))
      const cached = await load<CurrentsData | null>('currentsCache', null)
      if (alive && cached?.updatedAt && cached.updatedAt > latest.current.updatedAt) setCur({ ...EMPTY_CURRENTS, ...cached })
      refreshCurrents()
    })()
    const id = setInterval(refreshCurrents, CURRENTS_REFRESH_MS)
    const onVisible = () => document.visibilityState === 'visible' && refreshCurrents()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [active, refreshCurrents])

  const toggleDocket = (d: string) => {
    const k = d.trim().toUpperCase().match(/^[A-Z]{2}\d{2}-\d+/)?.[0]
    if (!k) return
    setDockets(dockets.includes(k) ? dockets.filter((x) => x !== k) : [...dockets, k].slice(-20))
  }
  return { cur, refreshCurrents, followedDockets: dockets, toggleDocket, isoPick, setIsoPick, curSince: since, markCurSeen: () => setSince(new Date().toISOString()) }
}
