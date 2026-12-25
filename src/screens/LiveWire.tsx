// Knicks Tape's live wire: every story, beat post and video as it lands, newest
// first, under hour headings with a time gutter. Same idea as The Register's wire.
import { useMemo, useState } from 'react'
import { Chips, Monogram } from '../components/ui'
import { Keep } from '../components/Keep'
import { WireViewButton } from '../components/WireView'
import { TopicBoard } from '../components/TopicBoard'
import { KeepVideo, PostRow } from '../components/Social'
import { sourceById } from '../data/sources'
import { outletName } from '../data/storytools'
import type { Post, Story, Video } from '../data/types'
import { useApp } from '../state'
import { useRanked } from './Today'
import { clockText, dateText } from '../lib/dates'

export type WireItem = { t: string; story?: Story; post?: Post; video?: Video }
export type WireFilter = 'all' | 'breaking' | 'stories' | 'posts' | 'videos'

/** How far back the wire reaches. Knicks news is slower than world news, so two days. */
const WINDOW_H = 48
const BREAKING_POST = /\bbreaking\b|\bjust in\b|\bper sources\b|\bsources tell\b/i

/** Who an item on the wire comes from: the outlet, the Bluesky account, or the YouTube channel. */
export const wireFrom = (i: WireItem) => (i.story ? outletName(i.story) : i.post ? i.post.name || i.post.handle : sourceById(i.video!.sourceId).name)
const keyOf = (i: WireItem) => i.story?.id ?? i.post?.id ?? `v:${i.video!.id}`
const isBreaking = (i: WireItem) => (i.story ? i.story.tags.includes('breaking') : i.post ? BREAKING_POST.test(i.post.text) : false)

export function useLiveWire(f: WireFilter = 'all', limit = 600, source = '') {
  const app = useApp()
  // Ranked stories are already junk-filtered and carry the Breaking tag for bursts of coverage.
  const { list: stories } = useRanked()
  const { posts, videos } = app.feed
  return useMemo(() => {
    const now = Date.now()
    const cutoff = now - WINDOW_H * 3600e3
    let list: WireItem[] = [
      ...stories.map((s) => ({ t: s.publishedAt, story: s })),
      ...posts.map((p) => ({ t: p.createdAt, post: p })),
      ...videos.map((v) => ({ t: v.publishedAt, video: v })),
    ].filter((i) => {
      const t = new Date(i.t).getTime()
      return t > cutoff && t < now + 5 * 60e3
    })
    if (f === 'breaking') list = list.filter(isBreaking)
    if (f === 'stories') list = list.filter((i) => i.story)
    if (f === 'posts') list = list.filter((i) => i.post)
    if (f === 'videos') list = list.filter((i) => i.video)
    // Sources with anything on the wire right now, busiest first.
    const n = new Map<string, number>()
    for (const i of list) n.set(wireFrom(i), (n.get(wireFrom(i)) ?? 0) + 1)
    const sources = [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name, count]) => ({ name, count }))
    if (source) list = list.filter((i) => wireFrom(i) === source)
    const items = list.sort((a, b) => b.t.localeCompare(a.t)).slice(0, limit)
    return { items, sources }
  }, [stories, posts, videos, f, limit, source])
}

const fmtTime = (iso: string) => clockText(iso)

/** The wire's rows: an hour heading, then the time and the story, post or video. */
export function LiveWireList({ items, open, activeId }: { items: WireItem[]; open: (s: Story) => void; activeId?: string }) {
  const app = useApp()
  let lastHour = ''
  return (
    <ol className="lw">
      {items.map((i) => {
        const hour = dateText(i.t, { weekday: 'short', hour: 'numeric' })
        const head = hour !== lastHour
        lastHour = hour
        const s = i.story
        return (
          <li key={keyOf(i)} className={isBreaking(i) ? 'brk' : undefined}>
            {head && <h3 className="lw-hour">{hour}</h3>}
            <div className="lw-row">
              <time dateTime={i.t}>
                {fmtTime(i.t)}
                {isBreaking(i) && <b>Breaking</b>}
              </time>
              {s ? (
                <Keep on={app.saved.has(s.id)} what={`story: ${s.title}`} toggle={() => app.toggleSaved(s)}>
                  <button className={s.id === activeId ? 'lw-story on' : 'lw-story'} onClick={() => open(s)}>
                    <Monogram sourceId={s.sourceId} size={22} />
                    <span>
                      <small>{outletName(s)}</small>
                      <strong>{s.title}</strong>
                    </span>
                  </button>
                </Keep>
              ) : i.post ? (
                <div className="lw-post">
                  <PostRow p={i.post} />
                </div>
              ) : (
                <div className="lw-video">
                  <KeepVideo v={i.video!} />
                </div>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

const FILTERS: { id: WireFilter; label: string }[] = [
  { id: 'all', label: 'Everything' },
  { id: 'breaking', label: 'Breaking' },
  { id: 'stories', label: 'Stories' },
  { id: 'posts', label: 'Bluesky' },
  { id: 'videos', label: 'Videos' },
]

/** `wide`: the inner display sideways with no story open, where the wire can fill the screen. */
export function LiveWire({ open, activeId, wide }: { open: (s: Story) => void; activeId?: string; wide?: boolean }) {
  const [f, setF] = useState<WireFilter>('all')
  const [source, setSource] = useState('')
  const { items, sources } = useLiveWire(f, 600, source)
  // A source picked under one filter may have nothing under the next; keep it listed.
  const listed = source && !sources.some((x) => x.name === source) ? [{ name: source, count: 0 }, ...sources] : sources
  return (
    <div className="screen lw-screen">
      <p className="lw-sub">Every Knicks story, beat post and video as it lands, newest first. Pull down to check now.</p>
      <div className="wire-bar">
        <Chips value={f} onChange={setF} options={FILTERS} />
        <label className="lw-src">
          Source
          <select value={source} onChange={(e) => setSource(e.target.value)} aria-label="Filter the wire by source">
            <option value="">All sources</option>
            {listed.map((x) => (
              <option key={x.name} value={x.name}>
                {x.name} ({x.count})
              </option>
            ))}
          </select>
          {source && (
            <button className="lw-clear" onClick={() => setSource('')}>
              Clear
            </button>
          )}
        </label>
        {wide && <WireViewButton />}
      </div>
      <div className="wire-two">
        <div className="wire-main">
          <LiveWireList items={items} open={open} activeId={activeId} />
          {!items.length && <p className="empty">{source ? `Nothing from ${source} in the last two days.` : f === 'breaking' ? 'No breaking Knicks news right now.' : 'Nothing on the wire yet.'}</p>}
        </div>
        <TopicBoard open={open} />
      </div>
    </div>
  )
}

/** The unfolded front page's side pane: the newest of the wire, with a way to the whole thing. */
export function WirePane({ go, open, activeId }: { go: () => void; open: (s: Story) => void; activeId?: string }) {
  const { items } = useLiveWire('all', 40)
  return (
    <section className="module lw-pane">
      <header className="lw-pane-h">
        <h2 className="h2">Live wire</h2>
        <small>Newest first</small>
        <button className="lw-clear" onClick={go}>
          Full wire
        </button>
      </header>
      {items.length ? <LiveWireList items={items} open={open} activeId={activeId} /> : <p className="empty sm">Nothing on the wire yet.</p>}
    </section>
  )
}
