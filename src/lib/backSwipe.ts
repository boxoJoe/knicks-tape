// Back-swipe for anything that opens over a list (a story, a detail sheet).
// Shared by every app in this repo: call useBackToClose(isOpen, close).
//
// While open, the view owns one browser-history entry, so all of these close it:
//   - iOS's own back gesture (Safari and Home Screen apps), Android back, browser Back
//   - a drag from the left edge of the screen toward the right (handled here, for
//     places where the system gesture is not available)
import { useEffect, useRef } from 'react'

const EDGE = 28 // px from the left edge where the drag must start
const DISTANCE = 70 // px to the right before it counts
const MARK = 'overlay'

// history.back() calls we made ourselves: their popstate is not a user action.
let selfPops = 0
let skip = false
if (typeof addEventListener === 'function')
  addEventListener('popstate', () => {
    if (selfPops > 0) {
      selfPops--
      skip = true
      setTimeout(() => (skip = false), 0)
    }
  })

// What is open, the newest last: a document over a card over a list closes one at a time.
const stack: object[] = []

export function useBackToClose(open: boolean, onClose: () => void) {
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    if (!open) return
    history.pushState({ ...(history.state ?? {}), kt: MARK }, '')
    let popped = false
    const me = {}
    stack.push(me)
    const onTop = () => stack.at(-1) === me
    const onPop = () => {
      if (skip || !onTop()) return
      popped = true
      close.current()
    }
    const goBack = () => {
      if (onTop() && history.state?.kt === MARK) history.back() // onPop then closes
    }

    let startX = -1
    let startY = 0
    const down = (e: TouchEvent) => {
      const t = e.touches[0]
      startX = e.touches.length === 1 && t.clientX <= EDGE ? t.clientX : -1
      startY = t.clientY
    }
    const up = (e: TouchEvent) => {
      if (startX < 0) return
      const t = e.changedTouches[0]
      const dx = t.clientX - startX
      const dy = Math.abs(t.clientY - startY)
      startX = -1
      // Wait a beat: if the system's own gesture already went back, there is nothing left to do.
      if (dx > DISTANCE && dy < dx * 0.6) setTimeout(goBack, 60)
    }
    addEventListener('popstate', onPop)
    document.addEventListener('touchstart', down, { passive: true })
    document.addEventListener('touchend', up, { passive: true })
    return () => {
      stack.splice(stack.indexOf(me), 1)
      removeEventListener('popstate', onPop)
      document.removeEventListener('touchstart', down)
      document.removeEventListener('touchend', up)
      // Closed some other way (close button, scrim, Escape): drop our history entry.
      if (!popped && history.state?.kt === MARK) {
        selfPops++
        history.back()
      }
    }
  }, [open])
}
