// Arriving from a search result: scroll to the thing asked for and mark it for a moment.
import { useEffect } from 'react'

/** Brings the first of these element ids that exists into view, waiting for it to load, until the reader touches the screen. */
export function useArrive(...ids: (string | false | undefined)[]) {
  const key = ids.filter(Boolean).join('\n')
  useEffect(() => {
    if (!key) return
    const want = key.split('\n')
    const timers: number[] = []
    let over = false
    const stop = () => {
      over = true
      timers.forEach(clearTimeout)
    }
    const at = (ms: number, f: () => void) => void timers.push(window.setTimeout(() => !over && f(), ms))
    const find = (n: number) => {
      // the row itself first; its section only when the row has had time to load and did not
      const el = want.slice(0, n < 12 ? 1 : undefined).map((id) => document.getElementById(id)).find(Boolean)
      if (!el) return n < 40 ? at(100, () => find(n + 1)) : undefined
      const show = () => el.scrollIntoView({ block: el.offsetHeight > innerHeight * 0.6 || el.classList.contains('cur-sec') ? 'start' : 'center' })
      show()
      if (!el.classList.contains('cur-sec')) el.classList.add('cur-arrived')
      // what loads above it pushes it down, so settle on it again
      for (const ms of [250, 700, 1500]) at(ms, show)
    }
    find(0)
    const touch = ['pointerdown', 'wheel', 'touchmove', 'keydown'] as const
    touch.forEach((t) => addEventListener(t, stop, { passive: true }))
    return () => {
      stop()
      touch.forEach((t) => removeEventListener(t, stop))
    }
  }, [key])
}
