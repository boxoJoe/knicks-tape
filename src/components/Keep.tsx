// A quiet bookmark in the top corner of a post, wire row or video. It sits on the row's
// name line, so rows keep their size, and stays faint until the item is saved.
import type { ReactNode } from 'react'
import { Icon } from './Icon'

export function Keep({ on, what, toggle, children }: { on: boolean; what: string; toggle: () => void; children: ReactNode }) {
  return (
    <div className="keep">
      {children}
      <button className={on ? 'keep-b on' : 'keep-b'} onClick={toggle} aria-label={`Save ${what}`} aria-pressed={on}>
        <Icon name="saved" size={15} />
      </button>
    </div>
  )
}
