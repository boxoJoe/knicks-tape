// Pull-to-refresh for the main scroll area (touch). Drag down from the top
// past THRESHOLD and let go to refresh; the indicator follows your finger.
import { useEffect, useRef, useState } from 'react'

const THRESHOLD = 70
const MAX = 110

export type PullState = { pull: number; armed: boolean; busy: boolean }

export function usePullToRefresh(el: () => HTMLElement | null, onRefresh: () => Promise<unknown>, enabled: boolean, onArm?: () => void) {
  const [state, setState] = useState<PullState>({ pull: 0, armed: false, busy: false })
  const start = useRef<number | null>(null)
  const busy = useRef(false)
  const armed = useRef(false)

  useEffect(() => {
    const node = el()
    if (!node || !enabled) return
    const down = (e: TouchEvent) => {
      start.current = node.scrollTop <= 0 && !busy.current ? e.touches[0].clientY : null
    }
    const move = (e: TouchEvent) => {
      if (start.current == null) return
      const dy = e.touches[0].clientY - start.current
      if (dy <= 0) return setState((s) => (s.pull ? { ...s, pull: 0, armed: false } : s))
      const pull = Math.min(MAX, dy * 0.5)
      const nowArmed = pull >= THRESHOLD
      if (nowArmed && !armed.current) onArm?.()
      armed.current = nowArmed
      setState({ pull, armed: nowArmed, busy: false })
    }
    const up = async () => {
      if (start.current == null) return
      start.current = null
      if (!armed.current) return setState({ pull: 0, armed: false, busy: false })
      armed.current = false
      busy.current = true
      setState({ pull: 56, armed: false, busy: true })
      await Promise.all([onRefresh(), new Promise((r) => setTimeout(r, 600))])
      busy.current = false
      setState({ pull: 0, armed: false, busy: false })
    }
    node.addEventListener('touchstart', down, { passive: true })
    node.addEventListener('touchmove', move, { passive: true })
    node.addEventListener('touchend', up)
    node.addEventListener('touchcancel', up)
    return () => {
      node.removeEventListener('touchstart', down)
      node.removeEventListener('touchmove', move)
      node.removeEventListener('touchend', up)
      node.removeEventListener('touchcancel', up)
    }
  }, [el, onRefresh, enabled, onArm])

  return state
}
