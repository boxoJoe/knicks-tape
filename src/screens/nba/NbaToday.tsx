// The Handle: the front page, video and the beat, all narrowed to the reader's
// teams (none picked = the whole league).
import { useMemo, useState } from 'react'
import { Icon } from '../../components/Icon'
import { PostRow, VideoRow } from '../../components/Social'
import { SourceBar } from '../../components/SourceBar'
import { BreakingBar } from '../../components/Topics'
import { Crowd } from '../../components/Crowd'
import { Chips, Empty, Monogram, StoryRow } from '../../components/ui'
import { etDate, lateGames } from '../../data/nba'
import { NBA_TEAMS, nbaTeam, storyTeams, teamsIn } from '../../data/nba-teams'
import { useTeamVideos } from '../../data/nba-state'
import { sourceById } from '../../data/sources'
import { frontPage } from '../../data/storytools'
import type { Post, Story, Video } from '../../data/types'
import { Block, Cols } from '../../components/Cols'
import { useApp } from '../../state'
import { Following, useFeed, useHighlights, useRanked, type Filter } from '../Today'
import { searchFor } from '../Search'
import { GameCard } from './NbaScores'
import { HandleArt, Logo, TeamBar, usePick } from './parts'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Top' },
  { id: 'news', label: 'News' },
  { id: 'blog', label: 'Team blogs' },
  { id: 'rumor', label: 'Rumors' },
  { id: 'injury', label: 'Injuries' },
  { id: 'result', label: 'Recaps' },
  { id: 'highlight', label: 'Highlights' },
]

/** A video's teams: its channel's team, else the teams its title names. */
export const videoTeams = (v: Video) => {
  const t = sourceById(v.sourceId).team
  return t ? [t] : teamsIn(v.title)
}
/** A post's teams: a team beat writer's team, plus the teams it names. */
const postTeams = (p: Post, beatTeam: Map<string, string>) => [...(beatTeam.has(p.handle) ? [beatTeam.get(p.handle)!] : []), ...teamsIn(`${p.text} ${p.linkTitle ?? ''}`)]

function useNbaVideos() {
  const { feed } = useApp()
  const pick = usePick()
  const extra = useTeamVideos(pick.ids, feed.videos)
  return useMemo(() => {
    const all = [...feed.videos, ...extra.filter((v) => !feed.videos.some((x) => x.id === v.id))].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    return pick.all ? all : all.filter((v) => pick.has(...videoTeams(v)))
  }, [feed.videos, extra, pick])
}

function usePosts() {
  const { feed, accounts } = useApp()
  const pick = usePick()
  return useMemo(() => {
    const beatTeam = new Map(accounts.filter((a) => a.team).map((a) => [a.handle, a.team!]))
    return pick.all ? feed.posts : feed.posts.filter((p) => pick.has(...postTeams(p, beatTeam)))
  }, [feed.posts, accounts, pick])
}

const byTeam = (list: Story[], has: (...ids: string[]) => boolean, all: boolean) => (all ? list : list.filter((s) => has(...storyTeams(s))))

function Hero() {
  const { nba } = useApp()
  const pick = usePick()
  const today = nba.days.find((d) => d.date === etDate(0))?.games ?? []
  // Last night's West Coast games still on after midnight count as live too.
  const on = [...lateGames(nba.days), ...today].filter((g) => g.state === 'in')
  const live = on.length
  const mine = pick.all ? [] : pick.ids.map((id) => [...nba.standings.east, ...nba.standings.west].find((r) => r.team.id === id)).filter(Boolean)
  const first = mine[0]
  const nextTip = today.filter((g) => g.state === 'pre').sort((a, b) => a.tipoff.localeCompare(b.tipoff))[0]
  return (
    <header className="hero">
      <HandleArt height={150} />
      <div className="hero-txt">
        <h1>The Handle</h1>
        <p>{pick.all ? 'Every NBA team, every game' : pick.ids.map((id) => nbaTeam(id)?.short).join(' · ')}</p>
      </div>
      <div className="strip">
        <div>
          <span>Tonight</span>
          <b>{today.length}</b>
          <small>{today.length === 1 ? 'game' : 'games'}{nextTip ? ` · first ${new Date(nextTip.tipoff).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}</small>
        </div>
        <div>
          <span>Live</span>
          <b className={live ? 'w' : ''}>{live}</b>
          <small>{live === 1 ? `${on[0].away.abbr} ${on[0].away.score ?? 0}-${on[0].home.score ?? 0} ${on[0].home.abbr}` : live ? 'on now' : today.some((g) => g.state === 'post') ? `${today.filter((g) => g.state === 'post').length} final` : 'none yet'}</small>
        </div>
        {first ? (
          <div>
            <span>{nbaTeam(first.team.id)?.short}</span>
            <b>
              {first.w}-{first.l}
            </b>
            <small>
              {first.seed ? `#${first.seed} ${nbaTeam(first.team.id)?.conf}` : ''} · {first.strk}
            </small>
          </div>
        ) : (
          <div>
            <span>Leader</span>
            <b>{[...nba.standings.east, ...nba.standings.west].sort((a, b) => parseFloat(b.pct) - parseFloat(a.pct))[0]?.team.abbr ?? '–'}</b>
            <small>best record</small>
          </div>
        )}
      </div>
    </header>
  )
}

function Tonight() {
  const { nba } = useApp()
  const pick = usePick()
  const d = nba.days.find((x) => x.date === etDate(0))
  const list = [...lateGames(nba.days), ...(d?.games ?? [])].filter((g) => pick.has(g.away.id, g.home.id))
  if (!list.length) return null
  const rank = (s: string) => (s === 'in' ? 0 : s === 'pre' ? 1 : 2)
  return (
    <section className="module nba-tonight">
      <h2 className="h2">
        Tonight <a href="#nba-scores">All scores ›</a>
      </h2>
      <ul className="nba-games strip-row">
        {[...list].sort((a, b) => rank(a.state) - rank(b.state) || a.tipoff.localeCompare(b.tipoff)).map((g) => (
          <GameCard key={g.id} g={g} compact />
        ))}
      </ul>
    </section>
  )
}

export function NbaToday({ open, activeId, wide }: { open: (s: Story) => void; activeId?: string; wide: boolean }) {
  const app = useApp()
  const pick = usePick()
  const [filter, setFilter] = useState<Filter>('all')
  const [src, setSrc] = useState('all')
  const { list: everything } = useRanked()
  const page = useMemo(() => frontPage(everything, { hours: 3, want: (l) => pick.all || l.some((s) => pick.has(...storyTeams(s))) }), [everything, pick])
  const typed = useFeed(filter)
  const byType = useMemo(() => byTeam(typed, pick.has, pick.all), [typed, pick])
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
  const videos = useNbaVideos()
  const hl = useHighlights()
  const highlights = pick.all ? hl : hl.filter((v) => pick.has(...videoTeams(v)))
  const posts = usePosts()
  const beat = posts.length > 0 && (
    <section className="module">
      <h2 className="h2">The beat</h2>
      <div className="posts">{posts.slice(0, 6).map((p) => <PostRow key={p.id} p={p} />)}</div>
    </section>
  )
  const reel = (highlights.length ? highlights : videos).slice(0, 4)
  const watch = reel.length > 0 && (
    <section className="module">
      <h2 className="h2">Highlights</h2>
      <div className="videos">{reel.map((v) => <VideoRow key={v.id} v={v} compact />)}</div>
    </section>
  )
  const row = (s: Story, big = false) => <StoryRow key={s.id} noDek big={big} story={s} subscribed={app.subscribed} saved={app.saved.has(s.id)} active={s.id === activeId} onOpen={() => open(s)} onSave={() => app.toggleSaved(s)} />
  return (
    <div className="screen today nba-today">
      <Hero />
      <TeamBar />
      <Tonight />
      <BreakingBar topics={page.breaking} open={open} />
      <Following stories={everything} pick={(f) => searchFor(app.brand, f, app.setSearchQ)} />
      <div className="filters">
        <Chips value={filter} options={FILTERS} onChange={(f) => { setFilter(f); setSrc('all') }} />
        {filter !== 'highlight' && <SourceBar value={src} options={sourceOpts} total={byType.length} onChange={setSrc} />}
      </div>
      {filter === 'highlight' && ((highlights.length ? highlights : videos).length ? <div className="videos">{(highlights.length ? highlights : videos).slice(0, 40).map((v) => <VideoRow key={v.id} v={v} />)}</div> : <Empty>No highlight videos right now.</Empty>)}
      <div className="feed">
        {filter !== 'highlight' && feed.length === 0 && <Empty>{pick.all ? 'Nothing here yet.' : 'Nothing on your teams here yet. Try Top, or add a team.'}</Empty>}
        {plain && feed[0] && row(feed[0], true)}
        {filter !== 'highlight' && (
          <Cols max={2}>
            {feed.slice(plain ? 1 : 0, 160).flatMap((s, i) => [
              row(s),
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
        )}
      </div>
    </div>
  )
}

/** Right-hand column on the wide layout. */
export function NbaRail() {
  const posts = usePosts()
  const videos = useNbaVideos()
  return (
    <div className="rail">
      <section className="module">
        <h2 className="h2">The beat</h2>
        {posts.length ? <div className="posts">{posts.slice(0, 12).map((p) => <PostRow key={p.id} p={p} />)}</div> : <p className="empty sm">Bluesky posts load in the app.</p>}
      </section>
      <section className="module">
        <h2 className="h2">Video</h2>
        {videos.length ? <div className="videos">{videos.slice(0, 6).map((v) => <VideoRow key={v.id} v={v} compact />)}</div> : <p className="empty sm">Videos load in the app.</p>}
      </section>
    </div>
  )
}

export function NbaWatch() {
  const { sources } = useApp()
  const pick = usePick()
  const videos = useNbaVideos()
  const [ch, setCh] = useState('all')
  const channels = sources.filter((s) => s.kind === 'video' && (pick.all || !s.team || pick.has(s.team)))
  const list = videos.filter((v) => ch === 'all' || v.sourceId === ch)
  const espnClips = useFeed('all').filter((s) => s.tags.includes('highlight') && /espn\.com\/video|\/video\/clip/i.test(s.url) && (pick.all || pick.has(...storyTeams(s))))
  return (
    <div className="screen">
      <TeamBar />
      <SourceBar value={ch} total={videos.length} options={channels.map((c) => ({ id: c.id, label: c.name, sourceId: c.id, count: videos.filter((v) => v.sourceId === c.id).length }))} onChange={setCh} />
      {list.length ? (
        <div className="videos">
          {list.slice(0, 60).map((v) => (
            <VideoRow key={v.id} v={v} />
          ))}
        </div>
      ) : (
        <p className="empty">No videos from these channels right now. Tap a channel below to open it on YouTube.</p>
      )}
      {espnClips.length > 0 && (
        <section className="module">
          <h2 className="h2">ESPN game highlights</h2>
          <ul className="nba-clips">
            {espnClips.slice(0, 20).map((s) => (
              <li key={s.id}>
                <a href={s.url} target="_blank" rel="noreferrer">
                  <Icon name="media" size={16} /> {s.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <h2 className="h2">Channels</h2>
      <div className="channels">
        {channels.map((s) => (
          <a key={s.id} className="channel" href={s.url} target="_blank" rel="noreferrer">
            {s.team ? <Logo id={s.team} size={30} /> : <Monogram sourceId={s.id} size={30} />}
            <span>
              <strong>{s.name}</strong>
              <small>YouTube</small>
            </span>
            <Icon name="out" size={14} />
          </a>
        ))}
      </div>
    </div>
  )
}

export function NbaBeat() {
  const app = useApp()
  const pick = usePick()
  const posts = usePosts()
  const [who, setWho] = useState('all')
  const accounts = app.accounts.filter((a) => pick.all || !a.team || pick.has(a.team))
  const list = who === 'all' ? posts : posts.filter((p) => p.handle === who)
  const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  // Fans: the picked teams' everyday Bluesky community feeds (no game needed).
  const fans = useMemo(() => {
    if (pick.all) return null
    const teams = pick.ids.map(nbaTeam).filter(Boolean).slice(0, 4) as (typeof NBA_TEAMS)[number][]
    return { feeds: teams.map((t) => ({ uri: `at://did:plc:hiir25vfvvwa6dmti5mu2gah/app.bsky.feed.generator/nba-${t.bsky}`, name: `${t.name} fans` })) }
  }, [pick])
  return (
    <div className="screen">
      <TeamBar />
      <SourceBar value={who} total={posts.length} options={accounts.map((a) => ({ id: a.handle, label: a.name, initials: initials(a.name), count: posts.filter((p) => p.handle === a.handle).length }))} onChange={setWho} />
      <section className="sec">
        {list.length ? (
          <Cols className="posts" min={300}>
            {list.slice(0, 80).map((p) => (
              <PostRow key={p.id} p={p} />
            ))}
          </Cols>
        ) : (
          <p className="empty sm">{pick.all ? 'Writers’ posts load here in the app.' : 'No posts about your teams from the writers right now.'}</p>
        )}
      </section>
      {fans && <Crowd brand="nba" config={fans} id={`fans-${pick.ids.join('-')}`} live={false} title="What fans are saying" />}
      <section className="sec">
        <h2 className="h2">Who's on the beat</h2>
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
    </div>
  )
}
