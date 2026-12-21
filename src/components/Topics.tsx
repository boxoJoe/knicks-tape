// One story, many outlets: the dropdown of every version, and the breaking bar built on it.
import { useState } from 'react'
import type { Cluster } from '../data/register'
import { outletName, versions } from '../data/storytools'
import type { Story } from '../data/types'
import { ago } from '../lib/time'
import { Monogram } from './ui'

type Outlet = (s: Story) => string

/** Every outlet's version of a story; tap one to read it. */
export function VersionList({ stories, open, outlet = outletName }: { stories: Story[]; open: (s: Story) => void; outlet?: Outlet }) {
  const [all, setAll] = useState(false)
  const list = versions(stories, outlet)
  return (
    <ul className="reg-outlets">
      {(all ? list : list.slice(0, 12)).map((s) => (
        <li key={s.id}>
          <button onClick={() => open(s)}>
            <Monogram sourceId={s.sourceId} size={22} />
            <span>
              <small>
                <b>{outlet(s)}</b> · {ago(s.publishedAt)}
              </small>
              {s.title}
            </span>
          </button>
        </li>
      ))}
      {!all && list.length > 12 && (
        <li>
          <button className="more" onClick={() => setAll(true)}>
            Show {list.length - 12} more
          </button>
        </li>
      )}
    </ul>
  )
}

/** Breaking stories, one row each. A row with several versions drops them down; a lone story just opens. */
export function BreakingRows({ topics, open, outlet = outletName, badge }: { topics: Cluster[]; open: (s: Story) => void; outlet?: Outlet; badge?: boolean }) {
  // Any story in the group identifies it, so a new lead on refresh does not close the row.
  const [expanded, setExpanded] = useState<string[]>([])
  return topics.map((c) => {
    const n = versions(c.stories, outlet).length
    const on = n > 1 && c.stories.some((s) => expanded.includes(s.id))
    return (
      <div key={c.lead.id} className="brk-topic">
        <button aria-expanded={n > 1 ? on : undefined} onClick={() => (n > 1 ? setExpanded(on ? [] : c.stories.map((s) => s.id)) : open(c.lead))}>
          {badge && <b>Breaking</b>}
          <span>{c.lead.title}</span>
          <small>
            {n > 1 ? `${n} stories · ${c.outlets.slice(0, 3).join(', ')}${c.outlets.length > 3 ? '…' : ''}` : `${outlet(c.lead)} · ${ago(c.lead.publishedAt)}`}
          </small>
          {n > 1 && <i className="chev" aria-hidden="true">{on ? '▴' : '▾'}</i>}
        </button>
        {on && <VersionList stories={c.stories} open={open} outlet={outlet} />}
      </div>
    )
  })
}

/** The sports apps' breaking bar: four or more outlets on the same story inside 45 minutes. */
export function BreakingBar({ topics, open }: { topics: Cluster[]; open: (s: Story) => void }) {
  if (!topics.length) return null
  return (
    <section className="breaking-bar" aria-label="Breaking">
      <BreakingRows topics={topics} open={open} badge />
    </section>
  )
}
