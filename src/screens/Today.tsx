import { useMemo, useState, type ReactNode } from 'react'
import { PostRow, VideoRow } from '../components/Social'
import { Skyline } from '../components/Skyline'
import { Chips, Empty, StoryRow } from '../components/ui'
import { SourceBar } from '../components/SourceBar'
import { BreakingBar } from '../components/Topics'
import { rankStories } from '../data/repository'
import { lastGame, nextGame, ordinal, record } from '../data/sports'
import { sourceById } from '../data/sources'
import type { Story, StoryTag } from '../data/types'
import { isRoundup, junk } from '../data/adapters'
import { bursts, frontPage, matcher, outletName } from '../data/storytools'
import { searchFor } from './Search'
import { ago } from '../lib/time'
import { gameDay, gameTime } from '../lib/time'
import { Block, Cols } from '../components/Cols'
import { lastAnswer } from '../lib/lastAnswer'
import { useApp } from '../state'
import { UfcHero } from './ufc/UfcHero'
import { GolfHero } from './golf/GolfHero'
import { GiantsHero } from './giants/GiantsHero'
import { GiantsRail } from './giants/GiantsRail'
import { NyyHero } from './nyy/NyyHero'
import { FullRounds, WatchGuide } from './golf/WatchNow'
import { SnapHero } from './snap/SnapHero'
import { SnapRail } from './snap/SnapRail'
import { hits, storyTeams, videoTeams } from './snap/parts'

export type Filter = 'all' | 'news' | 'blog' | 'rumor' | 'injury' | 'highlight' | 'result' | 'gear'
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

// Every story on file, ranked, with bursts of coverage (4+ outlets inside 45 minutes) tagged Breaking.
// Shared: a front page, its side pane and its filters all start from this one list.
const rankAll = lastAnswer((stories: Story[], enabled: Set<string>, teams: string[] | null) => {
  // Reddit threads are no longer shown anywhere in the apps.
  const all = rankStories(stories, enabled).filter((s) => sourceById(s.sourceId).feed?.type !== 'reddit' && !junk(s, sourceById(s.sourceId).topic))
  // The Snap: only the teams the fan picked (none picked = the whole league).
  const ranked = teams?.length ? all.filter((s) => hits(storyTeams(s), teams)) : all
  const ids = new Set(bursts(ranked).flatMap((b) => b.stories.map((s) => s.id)))
  const list = ranked.map((s) => {
    const tagged = s.tags.includes('breaking')
    // Stories already on file may carry the tag from before bulletins were ruled out.
    if (isRoundup(s.title)) return tagged ? { ...s, tags: s.tags.filter((t) => t !== 'breaking') } : s
    return ids.has(s.id) && !tagged ? { ...s, tags: [...s.tags, 'breaking' as StoryTag] } : s
  })
  return { list }
})
/** Breaking stories lead the Top list, the rest keep their order. */
const breakingFirst = lastAnswer((list: Story[]) => {
  const lead = list.filter((s) => s.tags.includes('breaking'))
  return lead.length ? [...lead, ...list.filter((s) => !s.tags.includes('breaking'))] : list
})
const readable = lastAnswer((list: Story[], subscribed: Set<string>) => list.filter((s) => sourceById(s.sourceId).access === 'free' || subscribed.has(s.sourceId)))

export function useRanked(): { list: Story[] } {
  const { feed, enabled, brand, snapTeams } = useApp()
  const teams = brand === 'snap' ? snapTeams : null
  return useMemo(() => rankAll(feed.stories, enabled, teams), [feed.stories, enabled, teams])
}

export function useFeed(filter: Filter | 'watch' = 'all') {
  const app = useApp()
  const { list: ranked } = useRanked()
  return useMemo(() => {
    const list = app.hidePaywalled ? readable(ranked, app.subscribed) : ranked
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
      default:
        return breakingFirst(list)
    }
  }, [ranked, app.hidePaywalled, app.subscribed, filter])
}

// Highlight reels from the video channels: game highlights, top plays, finishes.
const HIGHLIGHT = /highlight|home run|homers?\b|grand slam|walk-?off|diving catch|robs?\b|immaculate|strikes out \d+|\d+ strikeouts|recap|top \d+|top plays|best (plays|of)|play of|dunk|buzzer|game[- ]winner|clutch|career[- ]high|\d+ (pts|points)|drops \d+|goes off|full game|knockout|\bkos?\b|finish(es)?\b|submission|free fight|full fight|hole[- ]in[- ]one|eagle|ace\b|shot of|every shot|best shots|final round|round [1-4]\b|condensed|extended|touchdown|\btds?\b|sacks?\b|interception|pick-six|one-handed|catch of|every (catch|sack|touchdown)|game recap/i
export function useHighlights() {
  const { feed, brand, snapTeams } = useApp()
  return useMemo(() => {
    const vids = brand === 'snap' && snapTeams.length ? feed.videos.filter((v) => hits(videoTeams(v), snapTeams)) : feed.videos
    const found = vids.filter((v) => HIGHLIGHT.test(v.title))
    // Quiet day: fall back to the newest videos so the section is never empty.
    return found.length >= 3 ? found : vids
  }, [feed.videos, brand, snapTeams])
}

function Hero() {
  const app = useApp()
  return app.brand === 'ufc' ? <UfcHero /> : app.brand === 'golf' ? <GolfHero /> : app.brand === 'giants' ? <GiantsHero /> : app.brand === 'nyy' ? <NyyHero /> : app.brand === 'snap' ? <SnapHero /> : <KnicksHero />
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
              {next.state === 'in' && next.us !== undefined ? `${next.us}-${next.them} ` : next.home ? 'vs ' : '@ '}
              {next.opp.abbr}
            </b>
            <small>{next.state === 'in' ? next.detail : `${gameDay(next.tipoff)} ${gameTime(next.tipoff)}`}{` · ${next.tv || 'TV TBA'}`}</small>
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

/** Followed players, fighters, golfers or topics, each with its own row: stories in the last 24 hours and the newest headline. */
export function Following({ stories, pick }: { stories: Story[]; pick: (q: string) => void }) {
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
          <li key={f}>
            <button className="follow-row" onClick={() => pick(f)}>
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

/** Right-hand column on the unfolded landscape layout, until a story is opened. */
/** The unfolded front page's side column. `top` replaces The beat there (Knicks Tape puts its live wire in). */
export function Rail({ top }: { top?: ReactNode } = {}) {
  const app = useApp()
  const hl = useHighlights()
  return (
    <div className="rail">
      {top ? (
        top
      ) : app.brand === 'giants' ? (
        <GiantsRail />
      ) : app.brand === 'snap' ? (
        <SnapRail />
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
  const { list: everything } = useRanked()
  const page = useMemo(() => frontPage(everything, { hours: 3 }), [everything])
  const byType = useFeed(filter)
  const plain = filter === 'all' && src === 'all'
  // The front page leaves out what the breaking bar already carries; a chosen filter or source shows all it has.
  const feed = plain ? byType.filter((s) => !page.shown.has(s.id)) : src === 'all' ? byType : byType.filter((s) => (s.outlet ? `g:${s.outlet}` : s.sourceId) === src)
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
  const posts = app.feed.posts.slice(0, 6)
  const highlights = useHighlights()
  const videos = highlights.slice(0, 4)

  const row = (s: Story, i: number) => (
    <StoryRow key={s.id} noDek big={i === 0 && plain} story={s} subscribed={app.subscribed} saved={app.saved.has(s.id)} active={s.id === activeId} onOpen={() => open(s)} onSave={() => app.toggleSaved(s)} />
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
      <BreakingBar topics={page.breaking} open={open} />
      <Following stories={everything} pick={(f) => searchFor(app.brand, f, app.setSearchQ)} />
      <div className="filters">
        <Chips value={filter} options={app.brand === 'ufc' ? UFC_FILTERS : app.brand === 'golf' ? GOLF_FILTERS : app.brand === 'nyy' ? NYY_FILTERS : FILTERS} onChange={(f) => { setFilter(f); setSrc('all') }} />
        {filter !== 'highlight' && <SourceBar value={src} options={sourceOpts} total={byType.length} onChange={setSrc} />}
      </div>
      {filter === 'highlight' && golf && (
        <>
          <section className="module">
            <h2 className="h2">Where to watch</h2>
            <WatchGuide />
          </section>
          <FullRounds />
          <h2 className="h2">Highlights</h2>
        </>
      )}
      {filter === 'highlight' && (highlights.length ? <div className="videos">{highlights.map((v) => <VideoRow key={v.id} v={v} />)}</div> : <Empty>No highlight videos right now.</Empty>)}
      <div className="feed">
          {filter !== 'highlight' && feed.length === 0 && <Empty>Nothing here yet. Turn on more sources in Settings.</Empty>}
          {plain && feed[0] && row(feed[0], 0)}
          <Cols max={2}>
            {feed.slice(plain ? 1 : 0).flatMap((s, i) => [
              row(s, plain ? i + 1 : i),
              !wide && plain && i === 3 && beat && (
                <Block key="beat" w={7}>
                  {beat}
                </Block>
              ),
              !wide && plain && i === 8 && watch && (
                <Block key="watch" w={6}>
                  {watch}
                </Block>
              ),
            ])}
          </Cols>
      </div>
    </div>
  )
}
