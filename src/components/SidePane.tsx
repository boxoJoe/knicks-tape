// What fills the reading pane beside a list until a story is opened (inner display, landscape),
// and the trending block on Search. Everything here is counted from the stories, posts and
// videos already on file.
import { useMemo, type ReactNode } from 'react'
import { frontPage, outletName } from '../data/storytools'
import { trending } from '../data/trending'
import type { Post, Story, Video } from '../data/types'
import { ago } from '../lib/time'
import { useRanked } from '../screens/Today'
import { outletOf, useRegisterStories } from '../screens/register/parts'
import { useApp } from '../state'
import { BreakingRows } from './Topics'
import { PostRow, VideoRow } from './Social'

const SKIP: Record<string, string[]> = {
  knicks: ['New York Knicks', 'Knicks'],
  giants: ['New York Giants', 'Giants', 'Big Blue', 'MetLife Stadium'],
  nyy: ['New York Yankees', 'Yankees', 'Yankee Stadium'],
  register: ['White House', 'Supreme Court', 'Security Council', 'Prime Minister', 'Middle East'],
  byte: ['White House', 'Supreme Court', 'New York', 'San Francisco', 'Silicon Valley', 'United States', 'Artificial Intelligence', 'Big Tech', 'Data Center', 'Google News'],
  strip: ['Comics Kingdom'],
}

/** Every story the app has on file, ranked the app's own way. */
export function useAllStories(): Story[] {
  const app = useApp()
  const sports = useRanked().list
  const news = useRegisterStories()
  return app.brand === 'register' || app.brand === 'currents' || app.brand === 'byte' ? news : sports
}

function useTrends(only?: (s: Story) => boolean, limit = 10) {
  const app = useApp()
  const all = useAllStories()
  return useMemo(() => {
    const list = only ? all.filter(only) : all
    return trending(list, app.feed.posts, { hours: app.brand === 'currents' || app.brand === 'strip' ? 96 : 48, limit, skip: SKIP[app.brand] })
  }, [all, app.feed.posts, app.brand, only, limit])
}

/** Names in the news: a bar for how many stories, a sparkline for when they landed. Tap to search. */
export function Trending({ title = 'Who everyone is writing about', only, limit = 10, pick }: { title?: string; only?: (s: Story) => boolean; limit?: number; pick: (q: string) => void }) {
  const t = useTrends(only, limit)
  if (t.length < 2) return null
  const max = t.reduce((m, x) => Math.max(m, x.n), 1)
  return (
    <section className="module trend">
      <h2 className="h2">{title}</h2>
      <ol>
        {t.map((x, i) => {
          const hi = Math.max(...x.bars, 1)
          return (
            <li key={x.name}>
              <button onClick={() => pick(x.name)} aria-label={`${x.name}: ${x.n} stories. Search`}>
                <i className="trend-n">{i + 1}</i>
                <span className="trend-b">
                  <span className="trend-h">
                    <strong>{x.name}</strong>
                    <small>
                      {x.n} {x.n === 1 ? 'story' : 'stories'}
                      {x.outlets > 1 ? ` · ${x.outlets} outlets` : ''}
                    </small>
                  </span>
                  <span className="trend-t">
                    <i style={{ width: `${Math.max(4, (x.n / max) * 100)}%` }} />
                  </span>
                  <small className="trend-l">{x.top.title}</small>
                </span>
                <span className="trend-s" aria-hidden="true">
                  {x.bars.map((b, k) => (
                    <i key={k} style={{ height: `${b ? Math.max(18, (b / hi) * 100) : 4}%` }} />
                  ))}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/** How busy the last day has been: stories, posts and videos an hour, with the busiest hour named. */
export function Pulse({ stories, posts, videos }: { stories: Story[]; posts: Post[]; videos: Video[] }) {
  const { rows, max, busiest, total } = useMemo(() => {
    const now = Date.now()
    const rows = Array.from({ length: 24 }, () => [0, 0, 0])
    const add = (iso: string, k: number) => {
      const h = Math.floor((now - new Date(iso).getTime()) / 3600e3)
      if (h >= 0 && h < 24) rows[23 - h][k]++
    }
    for (const s of stories) add(s.publishedAt, 0)
    for (const p of posts) add(p.createdAt, 1)
    for (const v of videos) add(v.publishedAt, 2)
    const sum = rows.map((r) => r[0] + r[1] + r[2])
    const max = Math.max(1, ...sum)
    return { rows, max, busiest: sum.indexOf(max), total: sum.reduce((a, b) => a + b, 0) }
  }, [stories, posts, videos])
  if (!total) return null
  const at = (i: number) => new Date(Date.now() - (23 - i) * 3600e3).toLocaleTimeString([], { hour: 'numeric' })
  return (
    <section className="module pulse">
      <h2 className="h2">Last 24 hours</h2>
      <p className="pulse-k">
        <span><i className="s" /> Stories</span>
        <span><i className="p" /> Posts</span>
        {videos.length > 0 && <span><i className="v" /> Videos</span>}
        <b>Busiest: {at(busiest)}</b>
      </p>
      <div className="pulse-c" role="img" aria-label={`${total} items in 24 hours, busiest around ${at(busiest)}`}>
        {rows.map((r, i) => (
          <span key={i} title={`${at(i)}: ${r[0]} stories, ${r[1]} posts, ${r[2]} videos`}>
            {r[2] > 0 && <i className="v" style={{ height: `${(r[2] / max) * 100}%` }} />}
            {r[1] > 0 && <i className="p" style={{ height: `${(r[1] / max) * 100}%` }} />}
            {r[0] > 0 && <i className="s" style={{ height: `${(r[0] / max) * 100}%` }} />}
          </span>
        ))}
      </div>
      <p className="pulse-x">
        <span>{at(0)}</span>
        <span>{at(12)}</span>
        <span>Now</span>
      </p>
    </section>
  )
}

/** Stories the most outlets have run, each a dropdown of every version. */
export function MostCovered({ open, limit = 6, title = 'Most covered today' }: { open: (s: Story) => void; limit?: number; title?: string }) {
  const app = useApp()
  const all = useAllStories()
  const outlet = app.brand === 'register' || app.brand === 'currents' || app.brand === 'byte' ? outletOf : outletName
  const topics = useMemo(() => frontPage(all, { outlet, hours: 24, breakingLimit: 0, coveredLimit: limit, minOutlets: 2 }).covered, [all, outlet, limit])
  if (!topics.length) return null
  return (
    <section className="module covered">
      <h2 className="h2">{title}</h2>
      <BreakingRows topics={topics} open={open} outlet={outlet} />
    </section>
  )
}

export type SideKind = 'search' | 'wire' | 'saved' | 'rumors' | 'news'
const isRumor = (s: Story) => s.tags.includes('rumor')

export function SidePane({ kind, open, pick, top }: { kind: SideKind; open: (s: Story) => void; pick: (q: string) => void; top?: ReactNode }) {
  const app = useApp()
  const all = useAllStories()
  const { posts, videos } = app.feed
  const newest = useMemo(() => [...all].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 14), [all])
  return (
    <div className="rail side">
      {top}
      {kind === 'wire' && <Pulse stories={all} posts={posts} videos={videos} />}
      {kind !== 'saved' && <MostCovered open={open} limit={kind === 'search' ? 5 : 4} />}
      {kind !== 'search' && <Trending pick={pick} limit={8} only={kind === 'rumors' ? isRumor : undefined} title={kind === 'rumors' ? 'Names in the mill' : undefined} />}
      {(kind === 'search' || kind === 'saved') && newest.length > 0 && (
        <section className="module newest">
          <h2 className="h2">Just in</h2>
          <ul>
            {newest.map((s) => (
              <li key={s.id}>
                <button onClick={() => open(s)}>
                  <time>{ago(s.publishedAt)}</time>
                  <span>
                    {s.title} <small>{s.outlet ?? outletName(s)}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {kind !== 'wire' && kind !== 'rumors' && videos.length > 0 && (
        <section className="module">
          <h2 className="h2">Video</h2>
          <div className="videos">
            {videos.slice(0, 5).map((v) => (
              <VideoRow key={v.id} v={v} compact />
            ))}
          </div>
        </section>
      )}
      {(kind === 'news' || kind === 'rumors') && posts.length > 0 && (
        <section className="module">
          <h2 className="h2">The beat</h2>
          <div className="posts">
            {posts.slice(0, 8).map((p) => (
              <PostRow key={p.id} p={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
