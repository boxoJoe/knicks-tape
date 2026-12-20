// Brattle in the news: every story that names The Brattle Group (its own
// releases, coverage of its reports and experts, quotes), how often it is
// mentioned week by week, where, and on which topics; plus Brattle's posts.
import { useMemo, useState } from 'react'
import { PostRow } from '../../components/Social'
import type { Story } from '../../data/types'
import { useApp } from '../../state'
import { Mod, outletOf, StoryList } from '../register/parts'
import { useCurrentsStories } from './parts'

const TOPICS: { id: string; label: string; re: RegExp }[] = [
  { id: 'power', label: 'Power & utilities', re: /grid|power|electric|utilit|energy|transmission|ferc|rto|pjm|miso|ercot|caiso|battery|solar|wind|nuclear|gas|der\b|virtual power|capacity|rate/i },
  { id: 'litigation', label: 'Litigation & antitrust', re: /antitrust|litigation|lawsuit|court|amicus|damages|class action|trial|expert witness/i },
  { id: 'finance', label: 'Finance & securities', re: /\bsec\b|securities|enforcement|valuation|financ|bank|tax|merger|acquisition/i },
  { id: 'health', label: 'Health & life sciences', re: /pharma|drug|health|medic|hospital|biotech|wellbutrin/i },
  { id: 'firm', label: 'The firm', re: /joins brattle|hires|appoint|named|promot|principal|office|award|ranked|recogni/i },
]

export function Brattle({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const { feed } = useApp()
  const all = useCurrentsStories()
  const stories = useMemo(() => all.filter((s) => s.tags.includes('brattle')).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)), [all])
  const [topic, setTopic] = useState('all')
  const list = topic === 'all' ? stories : stories.filter((s) => TOPICS.find((t) => t.id === topic)!.re.test(`${s.title} ${s.dek ?? ''}`))
  // mentions per week, last 12 weeks
  const weeks = useMemo(() => {
    const w = new Array(12).fill(0)
    for (const s of stories) {
      const k = Math.floor((Date.now() - new Date(s.publishedAt).getTime()) / (7 * 864e5))
      if (k >= 0 && k < 12) w[11 - k]++
    }
    return w
  }, [stories])
  const outlets = useMemo(() => {
    const m = new Map<string, number>()
    for (const s of stories) m.set(outletOf(s), (m.get(outletOf(s)) ?? 0) + 1)
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 8)
  }, [stories])
  const posts = feed.posts.filter((p) => /brattle/i.test(`${p.handle} ${p.text}`)).slice(0, 6)
  const max = Math.max(1, ...weeks)
  const maxO = Math.max(1, ...outlets.map((o) => o[1]))
  const week = weeks[11]
  return (
    <div className="screen cur-brattle">
      <header className="cur-brattle-h">
        <h2>The Brattle Group</h2>
        <p>
          <b>{stories.length}</b> stories on file · <b>{week}</b> this week · <b>{stories.filter((s) => TOPICS[0].re.test(s.title)).length}</b> on power and utilities
        </p>
      </header>
      <div className="cur-brattle-grid">
        <Mod title="Mentions per week" note="Last 12 weeks">
          <div className="cur-weeks" role="img" aria-label="Brattle mentions per week">
            {weeks.map((n, i) => (
              <span key={i} title={`${n} stories`}>
                <i style={{ height: `${(n / max) * 100}%` }} />
                <small>{i === 11 ? 'now' : i % 3 === 2 ? `−${11 - i}w` : ''}</small>
              </span>
            ))}
          </div>
        </Mod>
        <Mod title="Where" note="Outlets carrying the most">
          <div className="bars">
            {outlets.map(([o, n]) => (
              <div key={o} className="bar">
                <span className="bar-l">{o}</span>
                <span className="bar-t">
                  <i style={{ width: `${(n / maxO) * 100}%`, background: '#00365f' }} />
                </span>
                <b>{n}</b>
              </div>
            ))}
          </div>
        </Mod>
      </div>
      <div className="chips">
        <button className={topic === 'all' ? 'chip on' : 'chip'} onClick={() => setTopic('all')}>
          Everything ({stories.length})
        </button>
        {TOPICS.map((t) => {
          const n = stories.filter((s) => t.re.test(`${s.title} ${s.dek ?? ''}`)).length
          return n ? (
            <button key={t.id} className={topic === t.id ? 'chip on' : 'chip'} onClick={() => setTopic(t.id)}>
              {t.label} ({n})
            </button>
          ) : null
        })}
      </div>
      <StoryList stories={list} open={open} activeId={activeId} limit={150} empty="No Brattle mentions on file yet. The searches run every 5 minutes." />
      {posts.length > 0 && (
        <Mod title="Brattle on Bluesky">
          <div className="posts">{posts.map((p) => <PostRow key={p.id} p={p} />)}</div>
        </Mod>
      )}
    </div>
  )
}
