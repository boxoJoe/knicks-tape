import { Fragment, useMemo, useState } from 'react'
import { PostRow, VideoRow } from '../components/Social'
import { Skyline } from '../components/Skyline'
import { Chips, Empty, StoryRow } from '../components/ui'
import { SourceBar } from '../components/SourceBar'
import { rankStories } from '../data/repository'
import { lastGame, nextGame, ordinal, record } from '../data/sports'
import { sourceById } from '../data/sources'
import type { Story } from '../data/types'
import { gameDay, gameTime } from '../lib/time'
import { useApp } from '../state'
import { UfcHero } from './ufc/UfcHero'
import { GolfHero } from './golf/GolfHero'

type Filter = 'all' | 'news' | 'blog' | 'rumor' | 'injury' | 'social' | 'result' | 'gear' | 'highlight'
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Top' },
  { id: 'news', label: 'News' },
  { id: 'blog', label: 'Blogs' },
  { id: 'rumor', label: 'Rumors' },
  { id: 'injury', label: 'Injuries' },
  { id: 'social', label: 'Reddit' },
]
const UFC_FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Top' },
  { id: 'result', label: 'Results' },
  { id: 'rumor', label: 'Bookings' },
  { id: 'injury', label: 'Pull-outs' },
  { id: 'news', label: 'News' },
  { id: 'blog', label: 'Blogs' },
  { id: 'social', label: 'Reddit' },
]

// GolfGrip: no Reddit pane; highlights (tour and major channels) instead.
const GOLF_FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Top' },
  { id: 'highlight', label: 'Highlights' },
  { id: 'result', label: 'Results' },
  { id: 'rumor', label: 'Tour moves' },
  { id: 'injury', label: 'WDs' },
  { id: 'gear', label: 'Gear' },
  { id: 'news', label: 'News' },
  { id: 'blog', label: 'Blogs' },
]
/** Golf highlight videos: tour, major and TV channels, plus anything titled as highlights. */
const HL = /highlight|every shot|best shots|round \d|final round|recap|hole-in-one|\bace\b|condensed|extended/i
const HL_CHANNELS = /^yt-(pgatour|dpwt|kft|lpga|liv|tgl|wtgl|golfchannel|ryder|masters|pgachamp|usga|olympicgolf)$/

export function useFeed(filter: Filter | 'watch' = 'all') {
  const app = useApp()
  return useMemo(() => {
    let list = rankStories(app.feed.stories, app.enabled)
    if (app.hidePaywalled) list = list.filter((s) => sourceById(s.sourceId).access === 'free' || app.subscribed.has(s.sourceId))
    const kind = (s: Story) => sourceById(s.sourceId).kind
    switch (filter) {
      case 'news':
        return list.filter((s) => kind(s) === 'news' || kind(s) === 'team')
      case 'blog':
        return list.filter((s) => kind(s) === 'blog')
      case 'rumor':
        return list.filter((s) => s.tags.includes('rumor'))
      case 'injury':
        return list.filter((s) => s.tags.includes('injury'))
      case 'result':
        return list.filter((s) => s.tags.includes('game'))
      case 'social':
        return list.filter((s) => kind(s) === 'social')
      case 'gear':
        return list.filter((s) => s.tags.includes('gear') || sourceById(s.sourceId).gear)
      case 'highlight':
        return list.filter((s) => s.tags.includes('highlight'))
      case 'watch':
        return list.filter((s) => kind(s) === 'video' || kind(s) === 'podcast')
      default:
        return list
    }
  }, [app.feed, app.enabled, app.hidePaywalled, app.subscribed, filter])
}

function Hero() {
  const app = useApp()
  return app.brand === 'ufc' ? <UfcHero /> : app.brand === 'golf' ? <GolfHero /> : <KnicksHero />
}

function KnicksHero() {
  const { sports } = useApp()
  const r = record(sports)
  const next = nextGame(sports)
  const last = lastGame(sports)
  return (
    <header className="hero">
      <Skyline height={150} />
      <div className="hero-txt">
        <h1>Knicks Tape</h1>
        {r && (
          <p>
            2026 champs · {r.w}-{r.l} · {ordinal(r.seed)} {r.conf} · {r.streak}
          </p>
        )}
      </div>
      <div className="strip">
        {next && (
          <div>
            <span>{next.state === 'in' ? 'Live' : 'Next'}</span>
            <b>
              {next.state === 'in' ? `${next.us ?? 0}-${next.them ?? 0} ` : next.home ? 'vs ' : '@ '}
              {next.opp.abbr}
            </b>
            <small>{next.state === 'in' ? next.detail : `${gameDay(next.tipoff)} ${gameTime(next.tipoff)}${next.tv ? ' · ' + next.tv : ''}`}</small>
          </div>
        )}
        {last && (
          <div>
            <span>Last</span>
            <b className={last.us! > last.them! ? 'w' : 'l'}>
              {last.us! > last.them! ? 'W' : 'L'} {last.us}-{last.them}
            </b>
            <small>
              {last.home ? 'vs' : '@'} {last.opp.abbr}
            </small>
          </div>
        )}
        {r && (
          <div>
            <span>Seed</span>
            <b>{ordinal(r.seed)}</b>
            <small>{r.conf}</small>
          </div>
        )}
      </div>
    </header>
  )
}

function Ticker({ items }: { items: Story[] }) {
  if (!items.length) return null
  const line = items.map((s) => (
    <span key={s.id}>
      <b>{(s.outlet ?? sourceById(s.sourceId).short).toUpperCase()}</b> {s.title}
    </span>
  ))
  return (
    <div className="ticker" aria-label="Top headlines">
      <div className="ticker-run">
        {line}
        {line}
      </div>
    </div>
  )
}

/** Right-hand column on the unfolded landscape layout, until a story is opened. */
export function Rail() {
  const app = useApp()
  return (
    <div className="rail">
      <section className="module">
        <h2 className="h2">The beat</h2>
        {app.feed.posts.length ? <div className="posts">{app.feed.posts.slice(0, 12).map((p) => <PostRow key={p.id} p={p} />)}</div> : <p className="empty sm">Bluesky posts load in the app.</p>}
      </section>
      <section className="module">
        <h2 className="h2">Watch</h2>
        {app.feed.videos.length ? <div className="videos">{app.feed.videos.slice(0, 6).map((v) => <VideoRow key={v.id} v={v} compact />)}</div> : <p className="empty sm">Videos load in the app.</p>}
      </section>
    </div>
  )
}

export function Today({ open, activeId, wide }: { open: (s: Story) => void; activeId?: string; wide: boolean }) {
  const app = useApp()
  const [filter, setFilter] = useState<Filter>('all')
  const [src, setSrc] = useState('all')
  const byType = useFeed(filter)
  const feed = src === 'all' ? byType : byType.filter((s) => (s.outlet ? `g:${s.outlet}` : s.sourceId) === src)
  const sourceOpts = useMemo(() => {
    const m = new Map<string, { id: string; label: string; count: number; sourceId: string }>()
    for (const s of byType) {
      const id = s.outlet ? `g:${s.outlet}` : s.sourceId
      const cur = m.get(id) ?? { id, label: s.outlet ?? sourceById(s.sourceId).name, count: 0, sourceId: s.sourceId }
      cur.count++
      m.set(id, cur)
    }
    return [...m.values()]
  }, [byType])
  const top = useFeed('all')
  const posts = app.feed.posts.slice(0, 6)
  const videos = app.feed.videos.slice(0, 4)

  const row = (s: Story, i: number) => (
    <StoryRow key={s.id} noDek big={i === 0 && filter === 'all'} story={s} subscribed={app.subscribed} saved={app.saved.has(s.id)} active={s.id === activeId} onOpen={() => open(s)} onSave={() => app.toggleSaved(s.id)} />
  )
  const beat = posts.length > 0 && (
    <section className="module">
      <h2 className="h2">The beat</h2>
      <div className="posts">{posts.map((p) => <PostRow key={p.id} p={p} />)}</div>
    </section>
  )
  const watch = videos.length > 0 && (
    <section className="module">
      <h2 className="h2">Watch</h2>
      <div className="videos">{videos.map((v) => <VideoRow key={v.id} v={v} compact />)}</div>
    </section>
  )

  return (
    <div className="screen today">
      <Hero />
      <Ticker items={top.slice(0, 10)} />
      <div className="filters">
        <Chips value={filter} options={app.brand === 'ufc' ? UFC_FILTERS : app.brand === 'golf' ? GOLF_FILTERS : FILTERS} onChange={(f) => { setFilter(f); setSrc('all') }} />
        <SourceBar value={src} options={sourceOpts} total={byType.length} onChange={setSrc} />
      </div>
      {filter === 'highlight' && <Highlights />}
      <div className="feed">
          {feed.length === 0 && filter !== 'highlight' && <Empty>Nothing here yet. Turn on more sources in Sources.</Empty>}
          {feed.map((s, i) => (
            <Fragment key={s.id}>
              {row(s, i)}
              {!wide && filter === 'all' && src === 'all' && i === 4 && beat}
              {!wide && filter === 'all' && src === 'all' && i === 9 && watch}
            </Fragment>
          ))}
      </div>
    </div>
  )
}


function Highlights() {
  const app = useApp()
  const vids = app.feed.videos.filter((v) => HL_CHANNELS.test(v.sourceId) || HL.test(v.title)).slice(0, 24)
  if (!vids.length) return <Empty>Highlight videos load in the app.</Empty>
  return (
    <div className="videos hl">
      {vids.map((v) => (
        <VideoRow key={v.id} v={v} />
      ))}
    </div>
  )
}
