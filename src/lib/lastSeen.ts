// When the reader last had an app open, as of the start of this visit: what "new since you last looked" counts from.
import { useEffect, useState } from 'react'
import { load, save } from './storage'

export function useLastSeen(key: string, active: boolean) {
  const [since, setSince] = useState<string | null>(null)
  useEffect(() => {
    if (!active) return
    let hiddenAt = 0
    load<string | null>(key, null).then((v) => {
      setSince(v)
      save(key, new Date().toISOString())
    })
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now()
        save(key, new Date().toISOString())
      } else if (hiddenAt && Date.now() - hiddenAt > 30 * 60e3) setSince(new Date(hiddenAt).toISOString()) // back after a while: a new visit
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [key, active])
  return [since, setSince] as const
}
