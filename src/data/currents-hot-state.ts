// Loads the hot filings for the FERC tab: the website's published copy, which
// GitHub recounts from eLibrary through the day. Nothing is shown until it arrives.
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { useEffect, useState } from 'react'
import { EMPTY_HOT, type HotData } from './currents-hot'

const SITE = 'https://boxojoe.github.io/knicks-tape/'
export async function fetchHot(): Promise<HotData | null> {
  if (Capacitor.isNativePlatform()) {
    const r = await CapacitorHttp.get({ url: `${SITE}currents-hot.json?t=${Date.now()}`, responseType: 'json', connectTimeout: 10000, readTimeout: 15000 }).catch(() => null)
    if (!r || r.status >= 400) return null
    return (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as HotData
  }
  const r = await fetch(`${new URL('./', location.href)}currents-hot.json?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null)
  return r?.ok ? ((await r.json().catch(() => null)) as HotData | null) : null
}

export function useHot(): HotData {
  const [hot, setHot] = useState<HotData>(EMPTY_HOT)
  useEffect(() => {
    let alive = true
    const read = async () => {
      if (document.visibilityState !== 'visible') return
      const next = import.meta.env.DEV ? ((await import('./currents-hot.json')).default as unknown as HotData) : await fetchHot()
      if (alive && next?.dockets?.length) setHot((h) => (next.updatedAt > h.updatedAt ? next : h))
    }
    read()
    const id = setInterval(read, 10 * 60 * 1000)
    document.addEventListener('visibilitychange', read)
    return () => {
      alive = false
      clearInterval(id)
      document.removeEventListener('visibilitychange', read)
    }
  }, [])
  return hot
}
