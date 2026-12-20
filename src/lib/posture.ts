// iPhone Duo layout logic.
//   folded   : 5.4" outer display, one column, bottom tab bar
//   open     : 7.6" inner display in portrait, content + labeled bottom bar with every section
//   wide     : inner display in landscape, list + reader, same bottom bar
//   tabletop : half-folded and posed like a tiny laptop; the top half shows the
//              game, the bottom half the controls / feed. Uses the Viewport
//              Segments API where the browser supports it, and a manual toggle
//              in the preview.
import { useEffect, useState } from 'react'

export type Posture = 'folded' | 'open' | 'wide'

const compute = (): Posture => {
  const w = window.innerWidth
  if (w >= 800) return 'wide'
  if (w >= 600) return 'open'
  return 'folded'
}

const tabletopQuery = '(vertical-viewport-segments: 2)'

export function usePosture() {
  const [posture, setPosture] = useState<Posture>(compute)
  const [tabletop, setTabletop] = useState(() => window.matchMedia?.(tabletopQuery).matches ?? false)
  useEffect(() => {
    const onResize = () => setPosture(compute())
    const mq = window.matchMedia?.(tabletopQuery)
    const onMq = () => setTabletop(mq.matches)
    window.addEventListener('resize', onResize)
    mq?.addEventListener?.('change', onMq)
    return () => {
      window.removeEventListener('resize', onResize)
      mq?.removeEventListener?.('change', onMq)
    }
  }, [])
  return { posture, tabletop, setTabletop }
}
