import { useState } from 'react'
import { PostRow } from '../components/Social'
import { SourceBar } from '../components/SourceBar'
import type { Story } from '../data/types'
import { useApp } from '../state'
import { Cols } from '../components/Cols'
import { Chips } from '../components/ui'
import { BeatCrowd, hasBeatCrowd, useGameOn } from '../components/GameCrowd'
import { initials } from '../lib/initials'

// `open`/`activeId` are kept so callers don't change; the beat is posts only now.
// Apps with a Game Day also get its fan comments here: beside the writers on the
// inner display, behind a switch on the outer one (opens on fans during a game).
export function Beat(_: { open: (s: Story) => void; activeId?: string }) {
  const app = useApp()
  const BLUESKY = app.accounts
  const wire = app.brand === 'currents' // Currents calls this tab The wire
  const [who, setWho] = useState('all')
  const [shown, setShown] = useState(60)
  const posts = who === 'all' ? app.feed.posts : app.feed.posts.filter((p) => p.handle === who)
  const gameOn = useGameOn(app.brand)
  const [side, setSide] = useState<'writers' | 'fans'>(gameOn ? 'fans' : 'writers')
  const writers = (
    <>
      <SourceBar
        value={who}
        total={app.feed.posts.length}
        options={BLUESKY.map((a) => ({ id: a.handle, label: a.name, initials: initials(a.name), count: app.feed.posts.filter((p) => p.handle === a.handle).length }))}
        onChange={setWho}
      />
      <section className="sec">
        {posts.length ? (
          <Cols className="posts" min={300}>
            {posts.slice(0, shown).map((p) => (
              <PostRow key={p.id} p={p} />
            ))}
          </Cols>
        ) : (
          <p className="empty sm">{wire ? "Reporters' and analysts' posts load here in the app." : "Beat writers' and fan accounts' posts load here in the app."}</p>
        )}
        {posts.length > shown && (
          <button className="crowd-more" onClick={() => setShown((n) => n + 60)}>
            Show {Math.min(60, posts.length - shown)} more
          </button>
        )}
      </section>
      <section className="sec">
        <h2 className="h2">Who's on the {wire ? 'wire' : 'beat'}</h2>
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
    </>
  )
  if (!hasBeatCrowd(app.brand)) return <div className="screen">{writers}</div>
  return (
    <div className={`screen beat-two on-${side}`}>
      <div className="beat-switch">
        <Chips
          value={side}
          options={[
            { id: 'writers', label: 'Beat writers' },
            { id: 'fans', label: gameOn ? 'Fan comments · live' : 'Fan comments' },
          ]}
          onChange={setSide}
        />
      </div>
      <div className="pair">
        <div className="beat-writers">{writers}</div>
        <div className="beat-fans">
          <BeatCrowd brand={app.brand} />
        </div>
      </div>
    </div>
  )
}
