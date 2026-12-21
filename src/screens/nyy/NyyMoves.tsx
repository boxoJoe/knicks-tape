// Hot stove: every official Yankees transaction, the injured list, and the
// trade, free agent and contract chatter from the news feeds and the beat.
import { useState } from 'react'
import { Cols } from '../../components/Cols'
import { PostRow } from '../../components/Social'
import { Chips, Empty, Section, StoryRow } from '../../components/ui'
import type { Story } from '../../data/types'
import { useApp } from '../../state'
import { useFeed } from '../Today'

const STOVE = /trade|free agen|sign(s|ed|ing)?\b|agree(s|d)?|contract|extension|deal\b|offer|waive|claim|dfa|designated|non-?tender|arbitration|rule 5|lockout|\bcba\b|hot stove|winter meetings|deadline|in talks|interest|target|pursu|finalist|posting|posted|sources?:|per sources/i

type View = 'talk' | 'moves' | 'il'

export function NyyMoves({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const app = useApp()
  const [view, setView] = useState<View>('talk')
  const stories = useFeed('rumor').sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  const posts = app.feed.posts.filter((p) => STOVE.test(p.text)).slice(0, 15)
  const il = app.nyy.roster.filter((p) => p.injury || /injured/i.test(p.status))
  return (
    <div className="screen">
      <div className="filters">
        <Chips<View>
          value={view}
          options={[
            { id: 'talk', label: 'Rumors & reports' },
            { id: 'moves', label: 'Transactions' },
            { id: 'il', label: `Injured list${il.length ? ` · ${il.length}` : ''}` },
          ]}
          onChange={setView}
        />
      </div>
      {view === 'talk' && (
        <>
          {posts.length > 0 && (
            <Section title="From the beat">
              <Cols className="posts" min={300}>
                {posts.map((p) => (
                  <PostRow key={p.id} p={p} />
                ))}
              </Cols>
            </Section>
          )}
          <Section title="Reports and rumors">
            {stories.length === 0 ? (
              <Empty>No trade or signing chatter in the feeds right now.</Empty>
            ) : (
              <Cols className="feed" min={320} max={2}>
                {stories.map((s) => (
                  <StoryRow key={s.id} story={s} subscribed={app.subscribed} saved={app.saved.has(s.id)} active={s.id === activeId} onOpen={() => open(s)} onSave={() => app.toggleSaved(s.id)} />
                ))}
              </Cols>
            )}
          </Section>
        </>
      )}
      {view === 'moves' &&
        (app.nyy.moves.length ? (
          <Cols className="moves" min={330} max={2} down>
            {app.nyy.moves.map((m, i) => (
              <div className="mv-row" key={i}>
                <time>{new Date(m.date).toLocaleDateString([], { month: 'short', day: 'numeric' })}</time>
                <p>{m.text}</p>
              </div>
            ))}
          </Cols>
        ) : (
          <Empty>Transactions load with the next refresh.</Empty>
        ))}
      {view === 'il' &&
        (il.length ? (
          <ul className="inj">
            {il.map((p) => (
              <li key={p.id}>
                <strong>
                  {p.name} <small>{p.pos}</small>
                </strong>
                <span>
                  {p.injury?.status ?? p.status}
                  {p.injury?.detail ? ` · ${p.injury.detail}` : ''}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Nobody on the injured list.</Empty>
        ))}
    </div>
  )
}
