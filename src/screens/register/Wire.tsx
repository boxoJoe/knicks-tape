// The live wire: every story and newsroom post, newest first, with a
// timestamp gutter. Breaking items are flagged; filter to just those.
import { useMemo, useState } from 'react'
import { Chips, Monogram } from '../../components/ui'
import { Keep } from '../../components/Keep'
import { PostRow } from '../../components/Social'
import { sourceById } from '../../data/sources'
import type { Post, Story } from '../../data/types'
import { useApp } from '../../state'
import { fmtTime, notCongressGov, outletOf, useRegisterFeed, useRegisterPosts } from './parts'
import { dateText } from '../../lib/dates'

type Item = { t: string; story?: Story; post?: Post }
type F = 'all' | 'breaking' | 'stories' | 'posts' | 'official'

/** Everything as it lands: stories and newsroom posts, newest first. */
/** Who an item on the wire comes from: the outlet, or the account for a post. */
const from = (i: Item) => (i.story ? outletOf(i.story) : i.post!.name || i.post!.handle)

export function useWire(f: F = 'all', limit = 250, source = '') {
  const stories = useRegisterFeed()
  const posts = useRegisterPosts()
  return useMemo(() => {
    const cutoff = Date.now() - 36 * 3600e3
    const breaking = /\bbreaking\b|just in|developing|live updates/i
    let list: Item[] = [
      // Congress.gov's feed is on the Congress tab; it crowds the wire.
      ...stories.filter(notCongressGov).map((s) => ({ t: s.publishedAt, story: s })),
      ...posts.map((p) => ({ t: p.createdAt, post: p })),
    ].filter((i) => new Date(i.t).getTime() > cutoff && new Date(i.t).getTime() < Date.now() + 5 * 60e3)
    if (f === 'breaking') list = list.filter((i) => (i.story ? i.story.tags.includes('breaking') : breaking.test(i.post!.text)))
    if (f === 'stories') list = list.filter((i) => i.story && sourceById(i.story.sourceId).kind !== 'gov')
    if (f === 'posts') list = list.filter((i) => i.post)
    if (f === 'official') list = list.filter((i) => i.story && sourceById(i.story.sourceId).kind === 'gov')
    // Sources that have anything on the wire right now, busiest first.
    const n = new Map<string, number>()
    for (const i of list) n.set(from(i), (n.get(from(i)) ?? 0) + 1)
    const sources = [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name, count]) => ({ name, count }))
    if (source) list = list.filter((i) => from(i) === source)
    const items = list.sort((a, b) => b.t.localeCompare(a.t)).slice(0, limit)
    return { items, sources }
  }, [stories, posts, f, limit, source])
}

/** The wire's rows: an hour heading, then time, outlet and headline (or the post). */
export function WireList({ items, open, activeId }: { items: Item[]; open: (s: Story) => void; activeId?: string }) {
  const app = useApp()
  let lastHour = ''
  return (
      <ol className="wire">
        {items.map((i) => {
          const d = new Date(i.t)
          const hour = dateText(d, { weekday: 'short', hour: 'numeric' })
          const head = hour !== lastHour
          lastHour = hour
          const s = i.story
          return (
            <li key={s?.id ?? i.post!.id} className={s?.tags.includes('breaking') ? 'brk' : undefined}>
              {head && <h3 className="wire-hour">{hour}</h3>}
              <div className="wire-row">
                <time>{fmtTime(i.t)}</time>
                {s ? (
                  <Keep on={app.saved.has(s.id)} what={`story: ${s.title}`} toggle={() => app.toggleSaved(s)}>
                    <button className={s.id === activeId ? 'wire-story on' : 'wire-story'} onClick={() => open(s)}>
                      <Monogram sourceId={s.sourceId} size={22} />
                      <span>
                        <small>{outletOf(s)}{sourceById(s.sourceId).kind === 'gov' ? ' · official' : ''}</small>
                        <strong>{s.title}</strong>
                      </span>
                    </button>
                  </Keep>
                ) : (
                  <div className="wire-post">
                    <PostRow p={i.post!} />
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ol>
  )
}

export function Wire({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const [f, setF] = useState<F>('all')
  const [source, setSource] = useState('')
  const { items, sources } = useWire(f, 250, source)
  // A source picked under one filter may have nothing under the next; keep it listed.
  const listed = source && !sources.some((x) => x.name === source) ? [{ name: source, count: 0 }, ...sources] : sources
  return (
    <div className="screen reg-wire">
      <p className="reg-sub">Everything as it lands, newest first. Refreshes every 5 minutes; pull down to check now.</p>
      <Chips value={f} onChange={setF} options={[{ id: 'all', label: 'Everything' }, { id: 'breaking', label: 'Breaking' }, { id: 'stories', label: 'Stories' }, { id: 'posts', label: 'Bluesky' }, { id: 'official', label: 'Official' }]} />
      <label className="reg-sort reg-wire-src">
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
          <button className="reg-more" onClick={() => setSource('')}>
            Clear
          </button>
        )}
      </label>
      <WireList items={items} open={open} activeId={activeId} />
      {!items.length && <p className="empty">{source ? `Nothing from ${source} here in the last day and a half.` : 'Nothing on the wire yet.'}</p>}
    </div>
  )
}
