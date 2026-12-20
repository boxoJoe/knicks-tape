import { Fragment, useMemo, useState } from 'react'
import { PostRow, VideoRow } from '../components/Social'
import { Skyline } from '../components/Skyline'
import { Chips, Empty, StoryRow } from '../components/ui'
import { SourceBar } from '../components/SourceBar'
import { rankStories } from '../data/repository'
import { lastGame, nextGame, ordinal, record } from '../data/sports'
import { sourceById } from '../data/sources'
import type { Story, StoryTag } from '../data/types'
import { junk } from '../data/adapters'
import { bursts, matcher, outletName, type Burst } from '../data/storytools'
import { ago } from '../lib/time'
import { gameDay, gameTime } from '../lib/time'
import { useApp } from '../state'
import { UfcHero } from './ufc/UfcHero'
import { GolfHero } from './golf/GolfHero'
import { GiantsHero } from './giants/GiantsHero'
import { GiantsRail } from './giants/GiantsRail'
import { NyyHero } from './nyy/NyyHero'
import { FullRounds, WatchGuide } from './golf/WatchNow'

type Filter = 'all' | 'news' | 'blog' | 'rumor' | 'injury' | 'highlight' | 'result' | 'gear'
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Top' },
  { id: 'news', label: 'News' },
  { id: 'blog', label: 'Blogs' },
  { id: 'rumor', label: 'Rumors' },
  { id: 'injury', label: 'Injuries' },
  { id: 'highlight', label: 'Highlights' },
]
const UFC_FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Top' },
  { id: 'result', label: 'Results' },
  { id: 'rumor', label: 'Bookings' },
  { id: 'injury', label: 'Pull-outs' },
  { id: 'news', label: 'News' },
  { id: 'blog', label: 'Blogs' },
  { id: 'highlight', label: 'Highlights' },
]

// GolfGrip: no Reddit pane. Watch = where to watch live, full rounds, then highlights.
const GOLF_FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Top' },
  { id: 'highlight', label: 'Watch' },
  { id: 'result', label: 'Results' },
  { id: 'rumor', label: 'Tour moves' },
  { id: 'injury', label: 'WDs' },
  { id: 'gear', label: 'Gear' },
  { id: 'news', label: 'News' },
  { id: 'blog', label: 'Blogs' },
]

// The Pinstripe: hot stove moves are the rumors, the injured list is injuries.
const NYY_FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Top' },
  { id: 'rumor', label: 'Hot stove' },
  { id: 'result', label: 'Games' },
  { id: 'injury', label: 'Injuries' },
  { id: 'news', label: 'News' },
  { id: 'blog', label: 'Blogs' },
  { id: 'highlight', label: 'Highlights' },
]

/** Every story on file, ranked, with bursts of coverage (4+ outlets inside 45 minutes) tagged Breaking. */
export function useRanked(): { list: Story[]; breaking: Burst[] } {
  const app = useApp()
  return useMemo(() => {
    // Reddit threads are no longer shown anywhere in the apps.
    const ranked = rankStories(app.feed.stories, app.enabled).filter((s) => sourceById(s.sourceId).feed?.type !== 'reddit' && !junk(s, sourceById(s.sourceId).topic))
    const breaking = bursts(ranked)
    const ids = new Set(breaking.flatMap((b) => b.stories.map((s) => s.id)))
    const list = ids.size ? ranked.map((s) => (ids.has(s.id) && !s.tags.includes('breaking') ? { ...s, tags: [...s.tags, 'breaking' as StoryTag] } : s)) : ranked
    return { list, breaking }
  }, [app.feed.stories, app.enabled])
}

export function useFeed(filter: Filter | 'watch' = 'all') {
  const app = useApp()
  const { list: ranked } = useRanked()
  return useMemo(() => {
    let list = ranked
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
      case 'gear':
        return list.filter((s) => s.tags.includes('gear') || sourceById(s.sourceId).gear)
      case 'highlight':
        return [] // the Highlights chip shows videos, not stories (see useHighlights)
      case 'watch':
        return list.filter((s) => kind(s) === 'video' || kind(s) === 'podcast')
      default: {
        // Breaking stories lead the Top list, the rest keep their order.
        const lead = list.filter((s) => s.tags.includes('breaking'))
        return lead.length ? [...lead, ...list.filter((s) => !s.tags.includes('breaking'))] : list
      }
    }
  }, [ranked, app.hidePaywalled, app.subscribed, filter])
}

// Highlight reels from the video channels: game highlights, top plays, finishes.
const HIGHLIGHT = /highlight|home run|homers?\b|grand slam|walk-?off|diving catch|robs?\b|immaculate|strikes out \d+|\d+ strikeouts|recap|top \d+|top plays|best (plays|of)|play of|dunk|buzzer|game[- ]winner|clutch|career[- ]high|\d+ (pts|points)|drops \d+|goes off|full game|knockout|\bkos?\b|finish(es)?\b|submission|free fight|full fight|hole[- ]in[- ]one|eagle|ace\b|shot of|every shot|best shots|final round|round [1-4]\b|condensed|extended|touchdown|\btds?\b|sacks?\b|interception|pick-six|one-handed|catch of|every (catch|sack|touchdown)|game recap/i
export function useHighlights() {
  const { feed } = useApp()
  return useMemo(() => {
    const hits = feed.videos.filter((v) => HIGHLIGHT.test(v.title))
    // Quiet day: fall back to the newest videos so the section is never empty.
    return hits.length >= 3 ? hits : feed.videos
  }, [feed.videos])
}

function Hero() {
  const app = useApp()
  return app.brand === 'ufc' ? <UfcHero /> : app.brand === 'golf' ? <GolfHero /> : app.brand === 'giants' ? <GiantsHero /> : app.brand === 'nyy' ? <NyyHero /> : <KnicksHero />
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

/** Four or more outlets on the same story inside 45 minutes. */
function BreakingBar({ items, open }: { items: Burst[]; open: (s: Story) => void }) {
  if (!items.length) return null
  return (
    <section className="breaking-bar" aria-label="Breaking">
      {items.slice(0, 3).map((b) => (
        <button key={b.lead.id} onClick={() => open(b.lead)}>
          <b>Breaking</b>
          <span>{b.lead.title}</span>
          <small>
            {b.outlets.length} outlets · {ago(b.stories[0].publishedAt)} ago: {b.outlets.slice(0, 4).join(', ')}
            {b.outlets.length > 4 ? '…' : ''}
          </small>
        </button>
      ))}
    </section>
  )
}

/** Followed players, fighters, golfers or topics, each with its own row: stories in the last 24 hours and the newest headline. */
function Following({ stories, pick, active }: { stories: Story[]; pick: (q: string) => void; active: string }) {
  const { teamFollows, toggleTeamFollow } = useApp()
  const rows = useMemo(
    () =>
      teamFollows.map((f) => {
        const hits = stories.filter(matcher(f)).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
        return { f, n: hits.filter((s) => Date.now() - new Date(s.publishedAt).getTime() < 864e5).length, top: hits[0] }
      }),
    [teamFollows, stories],
  )
  if (!rows.length) return null
  return (
    <section className="module following">
      <h2 className="h2">Following</h2>
      <ul>
        {rows.map(({ f, n, top }) => (
          <li key={f} className={active.toLowerCase() === f.toLowerCase() ? 'on' : undefined}>
            <button className="follow-row" onClick={() => pick(active.toLowerCase() === f.toLowerCase() ? '' : f)}>
              <span>
                <strong>{f}</strong>
                <b title="Stories in the last 24 hours">{n}</b>
              </span>
              <small>{top ? `${top.title} · ${outletName(top)}, ${ago(top.publishedAt)}` : 'Nothing yet. Its row fills in when a story mentions it.'}</small>
            </button>
            <button className="unfollow" onClick={() => toggleTeamFollow(f)} aria-label={`Stop following ${f}`}>
              ×
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

const SEARCH_HINT: Record<string, string> = {
  knicks: 'Search: a player, a trade, a rival',
  ufc: 'Search: a fighter, a card, a division',
  golf: 'Search: a golfer, an event, a club',
  giants: 'Search: a player, a coach, a pick',
  nyy: 'Search: a player, a free agent',
}

/** Right-hand column on the unfolded landscape layout, until a story is opened. */
export function Rail() {
  const app = useApp()
  const hl = useHighlights()
  return (
    <div className="rail">
      {app.brand === 'giants' ? (
        <GiantsRail />
      ) : (
      <section className="module">
          <h2 className="h2">The beat</h2>
          {app.feed.posts.length ? <div className="posts">{app.feed.posts.slice(0, 12).map((p) => <PostRow key={p.id} p={p} />)}</div> : <p className="empty sm">Bluesky posts load in the app.</p>}
        </section>
      )}
      {app.brand === 'golf' && (
        <section className="module">
          <h2 className="h2">Watch</h2>
          <WatchGuide limit={3} />
        </section>
      )}
      <section className="module">
        <h2 className="h2">Highlights</h2>
        {hl.length ? <div className="videos">{hl.slice(0, 6).map((v) => <VideoRow key={v.id} v={v} compact />)}</div> : <p className="empty sm">Videos load in the app.</p>}
      </section>
    </div>
  )
}

export function Today({ open, activeId, wide }: { open: (s: Story) => void; activeId?: string; wide: boolean }) {
  const app = useApp()
  const [filter, setFilter] = useState<Filter>('all')
  const [src, setSrc] = useState('all')
  const [q, setQ] = useState('')
  const query = q.trim()
  const searching = query.length >= 2
  const { list: everything, breaking } = useRanked()
  const chipped = useFeed(filter)
  // A search looks through every story on file (about two days), newest first, whatever chip is on.
  const byType = useMemo(() => (searching ? everything.filter(matcher(query)).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)) : chipped), [searching, everything, query, chipped])
  const feed = src === 'all' ? byType : byType.filter((s) => (s.outlet ? `g:${s.outlet}` : s.sourceId) === src)
  const followed = app.teamFollows.some((f) => f.toLowerCase() === query.toLowerCase())
  const plain = filter === 'all' && src === 'all' && !searching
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
  const highlights = useHighlights()
  const videos = highlights.slice(0, 4)

  const row = (s: Story, i: number) => (
    <StoryRow key={s.id} noDek big={i === 0 && plain} story={s} subscribed={app.subscribed} saved={app.saved.has(s.id)} active={s.id === activeId} onOpen={() => open(s)} onSave={() => app.toggleSaved(s.id)} />
  )
  const beat = posts.length > 0 && (
    <section className="module">
      <h2 className="h2">The beat</h2>
      <div className="posts">{posts.map((p) => <PostRow key={p.id} p={p} />)}</div>
    </section>
  )
  const golf = app.brand === 'golf'
  const watch = golf ? (
    <section className="module">
      <h2 className="h2">Watch</h2>
      <WatchGuide limit={2} />
      {videos.length > 0 && <div className="videos">{videos.slice(0, 3).map((v) => <VideoRow key={v.id} v={v} compact />)}</div>}
    </section>
  ) : (
    videos.length > 0 && (
      <section className="module">
        <h2 className="h2">Highlights</h2>
        <div className="videos">{videos.map((v) => <VideoRow key={v.id} v={v} compact />)}</div>
      </section>
    )
  )

  return (
    <div className="screen today">
      <Hero />
      <Ticker items={top.slice(0, 10)} />
      {!searching && <BreakingBar items={breaking} open={open} />}
      <Following stories={everything} pick={(f) => { setQ(f); setSrc('all') }} active={query} />
      <div className="filters">
        <div className="story-search">
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setSrc('all') }} placeholder={SEARCH_HINT[app.brand] ?? 'Search every story'} aria-label="Search stories" enterKeyHint="search" />
          {searching && (
            <>
              <small>{byType.length} found</small>
              <button className={followed ? 'on' : undefined} onClick={() => app.toggleTeamFollow(query)} aria-pressed={followed}>
                {followed ? 'Following' : 'Follow'}
              </button>
              <button onClick={() => setQ('')} aria-label="Clear search">
                Clear
              </button>
            </>
          )}
        </div>
        {!searching && <Chips value={filter} options={app.brand === 'ufc' ? UFC_FILTERS : app.brand === 'golf' ? GOLF_FILTERS : app.brand === 'nyy' ? NYY_FILTERS : FILTERS} onChange={(f) => { setFilter(f); setSrc('all') }} />}
        {(searching || filter !== 'highlight') && <SourceBar value={src} options={sourceOpts} total={byType.length} onChange={setSrc} />}
      </div>
      {!searching && filter === 'highlight' && golf && (
        <>
          <section className="module">
            <h2 className="h2">Where to watch</h2>
            <WatchGuide />
          </section>
          <FullRounds />
          <h2 className="h2">Highlights</h2>
        </>
      )}
      {!searching && filter === 'highlight' && (highlights.length ? <div className="videos">{highlights.map((v) => <VideoRow key={v.id} v={v} />)}</div> : <Empty>No highlight videos right now.</Empty>)}
      <div className="feed">
          {searching && feed.length === 0 && <Empty>Nothing in the last two days mentions “{query}”. Follow it and its row fills in when a story does.</Empty>}
          {!searching && filter !== 'highlight' && feed.length === 0 && <Empty>Nothing here yet. Turn on more sources in Sources.</Empty>}
          {feed.map((s, i) => (
            <Fragment key={s.id}>
              {row(s, i)}
              {!wide && plain && i === 4 && beat}
              {!wide && plain && i === 9 && watch}
            </Fragment>
          ))}
      </div>
    </div>
  )
}
