// Rumor mill: real trade, signing and deadline chatter, pulled from the live
// news feeds and the beat writers' Bluesky posts. Newest first.
import { PostRow } from '../components/Social'
import { Section, StoryRow } from '../components/ui'
import type { Story } from '../data/types'
import { useApp } from '../state'
import { Cols } from '../components/Cols'
import { useFeed } from './Today'

const RUMOR = /\btrade[sd]?\b|trade (talk|market|deadline|target|rumou?r)|rumou?r|deadline|free agen|buyout|waive[sd]?|\bsign(s|ed|ing)\b|extension|two-way|10-day|in talks|interest in|sources?:|per sources|up for grabs/i

// UFC: bookings, targets, callouts, pull-outs and contract news.
const UFC_RUMOR = /in talks|targeted|targeting|verbal|agreement|expected to (face|fight|meet)|booked|set to (face|fight|meet)|rebook|sources?:|per sources|callout|calls out|next fight|contract|title shot|rematch|pulls? out|withdraw|replace|injur|released|signs/i

// Football: signings, cuts, trades, coaching moves and the draft.
const NFL_RUMOR = /\btrade[sd]?\b|rumou?r|free agen|\bsign(s|ed|ing)?\b|re-?sign|waive[sd]?|releas(e|ed)|claim(ed)?|practice squad|elevat|extension|contract|in talks|interest in|sources?:|per sources|hot seat|fired|hire[sd]?|interview|coordinator|draft/i

export function Rumors({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const app = useApp()
  const stories = useFeed('rumor').sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  const re = app.brand === 'ufc' ? UFC_RUMOR : app.brand === 'giants' || app.brand === 'snap' ? NFL_RUMOR : RUMOR
  const posts = app.feed.posts.filter((p) => re.test(p.text)).slice(0, 15)
  return (
    <div className="screen">
      {posts.length > 0 && (
        <Section title="From the beat">
          <Cols className="posts">
            {posts.map((p) => (
              <PostRow key={p.id} p={p} />
            ))}
          </Cols>
        </Section>
      )}
      <Section title="Reports and rumors">
        {stories.length === 0 ? (
          <p className="empty">{app.brand === 'ufc' ? 'No booking chatter in the feeds right now.' : app.brand === 'giants' || app.brand === 'snap' ? 'No signing, trade or coaching chatter in the feeds right now.' : 'No trade or signing chatter in the feeds right now.'}</p>
        ) : (
          <Cols className="feed">
            {stories.map((s) => (
              <StoryRow key={s.id} story={s} subscribed={app.subscribed} saved={app.saved.has(s.id)} active={s.id === activeId} onOpen={() => open(s)} onSave={() => app.toggleSaved(s.id)} />
            ))}
          </Cols>
        )}
      </Section>
    </div>
  )
}
