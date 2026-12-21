// Side by side columns wherever there is room: one on the outer display and in a split pane,
// two or three on the inner display. Reads left to right, newest first, with no gaps, because
// each item goes to the shorter column. Measures its own box, so any posture just works.
import { Children, isValidElement, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

/** Something taller than one row inside a Cols (a module between stories). `w` is about how many rows tall. */
export function Block({ children }: { w: number; children: ReactNode }) {
  return <>{children}</>
}

/** `down` fills the first column before the next, for lists read in order from top to bottom (a season, a depth chart). */
export function Cols({ children, min = 290, max = 3, className = '', down }: { children: ReactNode; min?: number; max?: number; className?: string; down?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [n, setN] = useState(1)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => setN(Math.max(1, Math.min(max, Math.floor((el.clientWidth + 22) / (min + 22)))))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [min, max])
  const items = Children.toArray(children)
  const cols: ReactNode[][] = Array.from({ length: n }, () => [])
  const tall = new Array(n).fill(0) as number[]
  const size = (c: ReactNode) => (isValidElement<{ w?: number }>(c) && typeof c.props.w === 'number' ? c.props.w : 1)
  const share = items.reduce<number>((a, c) => a + size(c), 0) / n
  let k = 0
  for (const c of items) {
    if (!down) k = tall.indexOf(Math.min(...tall))
    else if (k < n - 1 && tall[k] + size(c) / 2 > share) k++
    cols[k].push(c)
    tall[k] += size(c)
  }
  return (
    <div ref={ref} className={`cols n${n} ${className}`} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
      {cols.map((c, i) => (
        <div key={i}>{c}</div>
      ))}
    </div>
  )
}
