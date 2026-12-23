// Loads the warning outlines for the weather map, once it is on screen and again as they change.
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { useEffect, useState } from 'react'
import { published } from './published'
import type { WxShapes } from './currents-wx'

const SITE = 'https://boxojoe.github.io/knicks-tape/'
async function fetchShapes(): Promise<WxShapes | null> {
  if (import.meta.env.DEV) return (await import('./currents-wx.json')).default as unknown as WxShapes
  if (Capacitor.isNativePlatform()) {
    const r = await CapacitorHttp.get({ url: `${SITE}currents-wx.json?t=${Date.now()}`, responseType: 'json', connectTimeout: 10000, readTimeout: 15000 }).catch(() => null)
    if (!r || r.status >= 400) return null
    return (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as WxShapes
  }
  return published<WxShapes>('currents-wx.json')
}

/** null while loading; `false` when the file could not be read. Read again whenever `version` (the grid data's time) changes. */
export function useWxShapes(version: string): WxShapes | null | false {
  const [shapes, setShapes] = useState<WxShapes | null | false>(null)
  useEffect(() => {
    let alive = true
    fetchShapes().then((s) => alive && setShapes((old) => s ?? (old || false)), () => alive && setShapes((old) => old || false))
    return () => {
      alive = false
    }
  }, [version])
  return shapes
}
