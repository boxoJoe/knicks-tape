import { useState } from 'react'
import { PostRow } from '../components/Social'
import { SourceBar } from '../components/SourceBar'
import type { Story } from '../data/types'
import { useApp } from '../state'
import { Cols } from '../components/Cols'

// `open`/`activeId` are kept so callers don't change; the beat is posts only now.
export function Beat(_: { open: (s: Story) => void; activeId?: string }) {
  const app = useApp()
  const BLUESKY = app.accounts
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
          <Cols className="posts" min={300}>
            {posts.map((p) => (
              <PostRow key={p.id} p={p} full={app.brand === 'register'} />
            ))}
          </Cols>
        ) : (
          <p className="empty sm">Beat writers' and fan accounts' posts load here in the app.</p>
        )}
      </section>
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
