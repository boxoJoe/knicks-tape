// Small shared pieces for scores, standings and stats screens.
import type { ReactNode } from 'react'
import { isUs } from '../data/sports'

export function Crest({ abbr, id, size = 'sm' }: { abbr: string; id?: string; size?: 'xs' | 'sm' | 'lg' }) {
  const me = id ? isUs(id) : abbr === 'NY' || abbr === 'NYK'
  return <span className={`crest ${size}${me ? ' nyk' : ''}`}>{abbr === 'NY' ? 'NYK' : abbr}</span>
}

export function WL({ us, them }: { us?: number; them?: number }) {
  if (us === undefined || them === undefined) return null
  const w = us > them
  return <span className={w ? 'wl w' : 'wl l'}>{w ? 'W' : 'L'}</span>
}

/** League rank pill: green top 10, red bottom 10. */
export function Rank({ n, of = 30 }: { n: number; of?: number }) {
  const cls = n <= 10 ? 'rk good' : n > of - 10 ? 'rk bad' : 'rk'
  return <span className={cls}>{ordinalShort(n)}</span>
}
export const ordinalShort = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')

export function Ext({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={className}>
      {children}
    </a>
  )
}

export const f1 = (n: number) => (Number.isFinite(n) ? n.toFixed(1) : '–')
export const pct = (n: number) => (n ? n.toFixed(1) : '–')
