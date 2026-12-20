import { useState } from 'react'
import { PostRow } from '../components/Social'
import { SourceBar } from '../components/SourceBar'
import { StoryRow } from '../components/ui'
import { sourceById } from '../data/sources'
import type { Story } from '../data/types'
import { useApp } from '../state'

export function Beat({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const app = useApp()
  const BLUESKY = app.accounts
  const reddit = app.feed.stories.filter((s) => sourceById(s.sourceId).feed?.type === 'reddit' && app.enabled.has(s.sourceId)).slice(0, 12)
  const subs = app.sources.filter((s) => s.feed?.type === 'reddit').map((s) => s.name).join(' and ')
  const [who, setWho] = useState('all')
  const posts = who === 'all' ? app.feed.posts : app.feed.posts.filter((p) => p.handle === who)
  const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  return (
    <div className="screen">
      <SourceBar
        value={who}
        total={app.feed.posts.length}
        options={BLUESKY.map((a) => ({ id: a.handle, label: a.name, initials: initials(a.name), count: app.feed.posts.filter((p) => p.handle === a.handle).length }))}
        onChange={setWho}
      />
      <section className="sec">
        {posts.length ? (
          <div className="posts">
            {posts.map((p) => (
              <PostRow key={p.id} p={p} />
            ))}
          </div>
        ) : (
          <p className="empty sm">Beat writers' and fan accounts' posts load here in the app.</p>
        )}
      </section>
      {reddit.length > 0 && (
        <section className="sec">
          <h2 className="h2">Hot on {subs}</h2>
          <div className="feed">
            {reddit.map((s) => (
              <StoryRow key={s.id} story={s} subscribed={app.subscribed} saved={app.saved.has(s.id)} active={s.id === activeId} onOpen={() => open(s)} onSave={() => app.toggleSaved(s.id)} />
            ))}
          </div>
        </section>
      )}
      <section className="sec">
        <h2 className="h2">Who's on the beat</h2>
        <div className="xlist">
          {BLUESKY.map((a) => (
            <a key={a.handle} href={`https://bsky.app/profile/${a.handle}`} target="_blank" rel="noreferrer" className="xacct">
              <b>{a.name}</b>
              <span>
                @{a.handle.replace('.bsky.social', '')} · {a.role}
              </span>
            </a>
          ))}
        </div>
      </section>
    </div>
  )
}
