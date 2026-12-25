// The Byte's live state: chip and token prices, outages, exploited holes, discussions. First
// paint from the website's own copy, then the newest one, which GitHub rebuilds every 5 minutes.
// Repeats every 5 minutes while the app is open and whenever it comes back to the front.
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { EMPTY_BYTE, type ByteData } from './byte'
import { firstCopy, published } from './published'
import { useLastSeen } from '../lib/lastSeen'
import { load, save, usePersistent } from '../lib/storage'

export const BYTE_REFRESH_MS = 5 * 60 * 1000
const SITE = 'https://boxojoe.github.io/knicks-tape/'
const offline = import.meta.env.MODE === 'preview'

async function fetchBuilt(): Promise<ByteData | null> {
  if (Capacitor.isNativePlatform()) {
    const r = await CapacitorHttp.get({ url: `${SITE}byte.json?t=${Date.now()}`, responseType: 'json', connectTimeout: 10000, readTimeout: 15000 }).catch(() => null)
    if (!r || r.status >= 400) return null
    return (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as ByteData
  }
  return published<ByteData>('byte.json')
}

export function useByteState(active: boolean) {
  const [byte, setByte] = useState<ByteData>(EMPTY_BYTE)
  const latest = useRef(byte)
  latest.current = byte
  const busy = useRef(false)
  // The chip whose price leads the Compute page and the top line.
  const [chip, setChip] = usePersistent<string>('byte.chip', 'nvidia-h100')
  // When the reader last had The Byte open, as of the start of this visit.
  const [since, setSince] = useLastSeen('byte.lastSeen', active)

  const refreshByte = useCallback(async () => {
    if (busy.current || offline) return
    busy.current = true
    try {
      const built = await fetchBuilt()
      if (built?.updatedAt && built.updatedAt > latest.current.updatedAt) {
        const next = { ...EMPTY_BYTE, ...built }
        setByte(next)
        save('byteCache', next)
      }
    } finally {
      busy.current = false
    }
  }, [])

  useEffect(() => {
    if (!active) return
    let alive = true
    ;(async () => {
      const bundled = import.meta.env.MODE === 'web' ? await firstCopy<ByteData>('byte.json') : ((await import('./byte.json')).default as unknown as ByteData)
      if (alive && bundled?.updatedAt) setByte((c) => (c.updatedAt ? c : { ...EMPTY_BYTE, ...bundled }))
      const cached = await load<ByteData | null>('byteCache', null)
      if (alive && cached?.updatedAt && cached.updatedAt > latest.current.updatedAt) setByte({ ...EMPTY_BYTE, ...cached })
      refreshByte()
    })()
    const id = setInterval(refreshByte, BYTE_REFRESH_MS)
    const onVisible = () => document.visibilityState === 'visible' && refreshByte()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [active, refreshByte])

  return { byte, refreshByte, byteChip: chip, setByteChip: setChip, byteSince: since, markByteSeen: () => setSince(new Date().toISOString()) }
}
