// Beside the widescreen live wire: the topics in the news right now, ranked by how many
// outlets are on each. A bar for the outlets, a sparkline for when the stories landed, and a
// dropdown of every outlet's version. Counted from the stories already on file.
import { useMemo, useState } from 'react'
import { frontPage, outletName, versions } from '../data/storytools'
import type { Story } from '../data/types'
import { outletOf } from '../screens/register/parts'
import { useApp } from '../state'
import { useAllStories } from './SidePane'
import { VersionList } from './Topics'

const HOURS = 24
const BUCKETS = 12

export function TopicBoard({ open }: { open: (s: Story) => void }) {
  const app = useApp()
  const all = useAllStories()
  const outlet = app.brand === 'register' || app.brand === 'currents' || app.brand === 'byte' ? outletOf : outletName
  const topics = useMemo(() => {
    const now = Date.now()
    return frontPage(all, { outlet, hours: HOURS, breakingLimit: 0, coveredLimit: 14, minOutlets: 2 }).covered.map((c) => {
      const list = versions(c.stories, outlet)
      const bars = new Array(BUCKETS).fill(0) as number[]
      for (const s of list) {
        const h = (now - new Date(s.publishedAt).getTime()) / 3600e3
        if (h >= 0 && h < HOURS) bars[BUCKETS - 1 - Math.floor(h / (HOURS / BUCKETS))]++
      }
      return { ...c, n: list.length, bars }
    })
  }, [all, outlet])
  // Any story in the group identifies it, so a refresh that changes the lead does not close the row.
  const [expanded, setExpanded] = useState<string[]>([])
  if (topics.length < 2) return null
  const max = Math.max(...topics.map((t) => t.outlets.length))
  return (
    <aside className="topic-board" aria-label="Topics in the news">
      <header>
        <h2 className="h2">Topics in the news</h2>
        <small>By outlets covering it, last {HOURS} hours</small>
      </header>
      <ol>
        {topics.map((t, i) => {
          const on = t.stories.some((s) => expanded.includes(s.id))
          const hi = Math.max(...t.bars, 1)
          return (
            <li key={t.lead.id} className={on ? 'on' : undefined}>
              <button aria-expanded={on} onClick={() => setExpanded(on ? [] : t.stories.map((s) => s.id))}>
                <i className="topic-n">{i + 1}</i>
                <span className="topic-b">
                  <strong>{t.lead.title}</strong>
                  <span className="topic-t">
                    <i style={{ width: `${Math.max(6, (t.outlets.length / max) * 100)}%` }} />
                  </span>
                  <small>
                    {t.outlets.length} outlets · {t.n} stories
                  </small>
                </span>
                <span className="topic-s" aria-hidden="true">
                  {t.bars.map((b, k) => (
                    <i key={k} style={{ height: `${b ? Math.max(18, (b / hi) * 100) : 4}%` }} />
                  ))}
                </span>
                <i className="chev" aria-hidden="true">
                  {on ? '▴' : '▾'}
                </i>
              </button>
              {on && <VersionList stories={t.stories} open={open} outlet={outlet} />}
            </li>
          )
        })}
      </ol>
    </aside>
  )
}
