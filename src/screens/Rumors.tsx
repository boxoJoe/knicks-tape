// Rumor mill: real trade, signing and deadline chatter, pulled from the live
// news feeds and the beat writers' Bluesky posts. Newest first.
import { PostRow } from '../components/Social'
import { Section, StoryRow } from '../components/ui'
import type { Story } from '../data/types'
import { useApp } from '../state'
import { useFeed } from './Today'

const RUMOR = /\btrade[sd]?\b|trade (talk|market|deadline|target|rumou?r)|rumou?r|deadline|free agen|buyout|waive[sd]?|\bsign(s|ed|ing)\b|extension|two-way|10-day|in talks|interest in|sources?:|per sources|up for grabs/i

export function Rumors({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const app = useApp()
  const stories = useFeed('rumor').sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  const posts = app.feed.posts.filter((p) => RUMOR.test(p.text)).slice(0, 15)
  return (
    <div className="screen">
      {posts.length > 0 && (
        <Section title="From the beat">
          <div className="posts">
            {posts.map((p) => (
              <PostRow key={p.id} p={p} />
            ))}
          </div>
        </Section>
      )}
      <Section title="Reports and rumors">
        {stories.length === 0 ? (
          <p className="empty">No trade or signing chatter in the feeds right now.</p>
        ) : (
          <div className="feed">
            {stories.map((s) => (
              <StoryRow key={s.id} story={s} subscribed={app.subscribed} saved={app.saved.has(s.id)} active={s.id === activeId} onOpen={() => open(s)} onSave={() => app.toggleSaved(s.id)} />
            ))}
          </div>
        )}
      </Section>
    </div>
  )
}
