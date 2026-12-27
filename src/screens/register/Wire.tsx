// The live wire: every story and newsroom post, newest first, with a
// timestamp gutter. Breaking items are flagged; a dropdown narrows it to those, and a
// switch takes opinion pieces off it (they always have their own tab).
// The Bluesky filter took over from The Register's beat tab: whole posts with the
// articles they link to, back as far as each account is kept, and who is on the list.
import { useMemo, useState } from 'react'
import { Monogram } from '../../components/ui'
import { Keep } from '../../components/Keep'
import { WireViewButton } from '../../components/WireView'
import { TopicBoard } from '../../components/TopicBoard'
import { PostRow } from '../../components/Social'
import { sourceById } from '../../data/sources'
import type { Post, Story } from '../../data/types'
import { wsjName } from '../../data/register-wsj'
import { useApp } from '../../state'
import { fmtTime, notCongressGov, outletOf, takeWire, useRegisterFeed, useRegisterPosts, type WireFilter as F } from './parts'
import { dateText } from '../../lib/dates'
import { useShared } from '../../lib/storage'

type Item = { t: string; story?: Story; post?: Post }

/** Who an item on the wire comes from: the outlet, or the account for a post. */
const from = (i: Item) => (i.story ? outletOf(i.story) : wsjName(i.post!.name || i.post!.handle))

/** The Opinion switch, kept on this device. It rules the front page's side wire too. */
const useWireOpinion = () => useShared<boolean>(useApp().brand === 'byte' ? 'byte.wireOpinion' : 'register.wireOpinion', true)

const FILTERS: { id: F; label: string }[] = [
  { id: 'all', label: 'Everything' },
  { id: 'breaking', label: 'Breaking' },
  { id: 'stories', label: 'Stories' },
  { id: 'posts', label: 'Bluesky' },
  { id: 'official', label: 'Official' },
]

/** Everything as it lands: stories and newsroom posts, newest first. The Bluesky filter also keeps older posts. */
export function useWire(f: F = 'all', limit = 250, source = '') {
  const stories = useRegisterFeed()
  const posts = useRegisterPosts()
  const [opinion] = useWireOpinion()
  // Technology outlets go quiet over weekends and holidays; a day and a half would drop them from The Byte's wire.
  const hours = useApp().brand === 'byte' && f !== 'breaking' ? 7 * 24 : 36
  return useMemo(() => {
    const cutoff = Date.now() - hours * 3600e3
    const breaking = /\bbreaking\b|just in|developing|live updates/i
    const everything: Item[] = [
      // Congress.gov's feed is on the Congress tab; it crowds the wire.
      ...stories.filter((s) => notCongressGov(s) && (opinion || !s.tags.includes('opinion'))).map((s) => ({ t: s.publishedAt, story: s })),
      ...posts.map((p) => ({ t: p.createdAt, post: p })),
    ]
    let list = everything.filter((i) => (new Date(i.t).getTime() > cutoff || (f === 'posts' && i.post)) && new Date(i.t).getTime() < Date.now() + 5 * 60e3)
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
    return { items, sources, total: list.length }
  }, [stories, posts, opinion, f, limit, source, hours])
}

/** The wire's rows: an hour heading, then time, outlet and headline (or the post; `full` shows all of it). */
export function WireList({ items, open, activeId, full }: { items: Item[]; open: (s: Story) => void; activeId?: string; full?: boolean }) {
  const app = useApp()
  const weekAgo = Date.now() - 6 * 864e5
  let lastHour = ''
  return (
      <ol className="wire">
        {items.map((i) => {
          const d = new Date(i.t)
          const hour = dateText(d, d.getTime() < weekAgo ? { month: 'short', day: 'numeric', hour: 'numeric' } : { weekday: 'short', hour: 'numeric' })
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
                        <small>{outletOf(s)}{sourceById(s.sourceId).kind === 'gov' ? ' · official' : ''}{s.tags.includes('opinion') ? ' · opinion' : ''}</small>
                        <strong>{s.title}</strong>
                      </span>
                    </button>
                  </Keep>
                ) : (
                  <div className="wire-post">
                    <PostRow p={i.post!} full={full} />
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ol>
  )
}

/** Rows shown before "Show more". */
const PAGE = 250

/** `wide`: the inner display sideways with no story open, where the wire can fill the screen. */
export function Wire({ open, activeId, wide }: { open: (s: Story) => void; activeId?: string; wide?: boolean }) {
  const { accounts, brand } = useApp()
  const [f, setF] = useState<F>(() => takeWire() ?? 'all')
  const [source, setSource] = useState('')
  const [shown, setShown] = useState(PAGE)
  const [opinion, setOpinion] = useWireOpinion()
  const { items, sources, total } = useWire(f, shown, source)
  const pickFilter = (v: F) => {
    setF(v)
    setShown(PAGE)
  }
  const pickSource = (v: string) => {
    setSource(v)
    setShown(PAGE)
  }
  // A source picked under one filter may have nothing under the next; keep it listed.
  const listed = source && !sources.some((x) => x.name === source) ? [{ name: source, count: 0 }, ...sources] : sources
  return (
    <div className="screen reg-wire">
      <p className="reg-sub">Everything as it lands, newest first. Refreshes every 5 minutes; pull down to check now.</p>
      <div className="wire-bar">
        <label className="reg-sort">
          Show
          <select value={f} onChange={(e) => pickFilter(e.target.value as F)} aria-label="What the wire shows">
            {FILTERS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        {brand !== 'byte' && <span className="reg-sort">
          Opinion
          <button role="switch" aria-checked={opinion} aria-label="Opinion pieces on the wire" className={opinion ? 'switch on' : 'switch'} onClick={() => setOpinion(!opinion)}>
            <span />
          </button>
        </span>}
        <label className="reg-sort reg-wire-src">
          Source
          <select value={source} onChange={(e) => pickSource(e.target.value)} aria-label="Filter the wire by source">
            <option value="">All sources</option>
            {listed.map((x) => (
              <option key={x.name} value={x.name}>
                {x.name} ({x.count})
              </option>
            ))}
          </select>
          {source && (
            <button className="reg-more" onClick={() => pickSource('')}>
              Clear
            </button>
          )}
        </label>
        {wide && <WireViewButton />}
      </div>
      <div className="wire-two">
        <div className="wire-main">
          <WireList items={items} open={open} activeId={activeId} full={f === 'posts' || !!source} />
          {!items.length && <p className="empty">{source ? `Nothing from ${source} here${f === 'posts' ? '' : brand === 'byte' && f !== 'breaking' ? ' in the last week' : ' in the last day and a half'}.` : 'Nothing on the wire yet.'}</p>}
          {total > items.length && (
            <button className="crowd-more" onClick={() => setShown((n) => n + PAGE)}>
              Show {Math.min(PAGE, total - items.length)} more
            </button>
          )}
          {f === 'posts' && (
            <section className="sec">
              <h2 className="h2">Who's on the wire</h2>
              <div className="xlist">
                {accounts.map((a) => (
                  <a key={a.handle} href={`https://bsky.app/profile/${a.handle}`} target="_blank" rel="noreferrer" className="xacct">
                    <b>{a.name}</b>
                    <span>
                      @{a.handle.replace('.bsky.social', '')} · {a.role}
                    </span>
                  </a>
                ))}
              </div>
            </section>
          )}
        </div>
        <TopicBoard open={open} />
      </div>
    </div>
  )
}
