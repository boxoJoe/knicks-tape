// Search: its own tab in every app (Joe, 2026-12-20), so Today and the Briefing open
// straight to the news. Looks through every story on file (about two days), newest first.
// Follow turns a search into a row on Today / the Briefing and at the top of this tab.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { StoryRow, Empty } from '../components/ui'
import { SourceBar } from '../components/SourceBar'
import { matcher as sportsMatcher, outletName } from '../data/storytools'
import type { Story } from '../data/types'
import { ago } from '../lib/time'
import { useApp } from '../state'
import { Cols } from '../components/Cols'
import { Trending } from '../components/SidePane'
import { useRanked } from './Today'
import { matcher as registerMatcher, outletOf as registerOutlet, useRegisterStories } from './register/parts'

// Currents also searches its own data: prices, facilities, dockets, projects and the rest.
const CurrentsSearch = lazy(() => import('./currents/CurrentsSearch'))

const HINT: Record<string, string> = {
  knicks: 'A player, a trade, a rival',
  ufc: 'A fighter, a card, a division',
  golf: 'A golfer, an event, a club',
  giants: 'A player, a coach, a pick',
  nyy: 'A player, a free agent, a prospect',
  register: 'A topic, a person, a bill',
  currents: 'Price, line, docket, project, news',
  byte: 'A company, a chip, a breach',
  snap: 'A player, a team, a coach',
  nba: 'A player, a team, a trade',
}

/** The route of each app's Search tab. */
export const SEARCH_ROUTE: Record<string, string> = { knicks: 'search', ufc: 'ufc-search', golf: 'golf-search', giants: 'nyg-search', nyy: 'nyy-search', register: 'reg-search', currents: 'cur-search', snap: 'snap-search', nba: 'nba-search', byte: 'byte-search' }

/** Open the Search tab with a query already typed (from a Following row). */
export function searchFor(brand: string, q: string, setQ: (q: string) => void) {
  setQ(q)
  location.hash = SEARCH_ROUTE[brand]
}

export function Search({ open, activeId, go }: { open: (s: Story) => void; activeId?: string; go: (r: string) => void }) {
  const app = useApp()
  const reg = app.brand === 'register'
  const currents = app.brand === 'currents'
  // Currents and The Byte rank and match like The Register; their follows are kept per app like the sports apps'.
  const regLike = reg || currents || app.brand === 'byte'
  const sports = useRanked().list
  const regStories = useRegisterStories(true)
  const all = regLike ? regStories : sports
  const follows = reg ? app.follows : app.teamFollows
  const toggle = reg ? app.toggleFollow : app.toggleTeamFollow
  const match = regLike ? registerMatcher : sportsMatcher
  const outlet = regLike ? registerOutlet : outletName
  const q = app.searchQ
  const setQ = app.setSearchQ
  const [src, setSrc] = useState('all')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!q) input.current?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const query = q.trim()
  const searching = query.length >= 2
  const hits = useMemo(() => (searching ? all.filter(match(query)).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)) : []), [all, match, query, searching])
  const list = src === 'all' ? hits : hits.filter((s) => (s.outlet ? `g:${s.outlet}` : s.sourceId) === src)
  const sourceOpts = useMemo(() => {
    const m = new Map<string, { id: string; label: string; count: number; sourceId: string }>()
    for (const s of hits) {
      const id = s.outlet ? `g:${s.outlet}` : s.sourceId
      const cur = m.get(id) ?? { id, label: outlet(s), count: 0, sourceId: s.sourceId }
      cur.count++
      m.set(id, cur)
    }
    return [...m.values()]
  }, [hits, outlet])
  const rows = useMemo(
    () =>
      follows.map((f) => {
        const h = all.filter(match(f)).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
        return { f, n: h.filter((s) => Date.now() - new Date(s.publishedAt).getTime() < 864e5).length, top: h[0] }
      }),
    [follows, all, match],
  )
  const followed = follows.some((f) => f.toLowerCase() === query.toLowerCase())

  const news = (
    <>
      {sourceOpts.length > 1 && <SourceBar value={src} options={sourceOpts} total={hits.length} onChange={setSrc} />}
      <div className="feed">
        {list.length === 0 && <Empty>Nothing on file mentions “{query}”. Follow it and its row fills in when a story does.</Empty>}
        <Cols>
          {list.slice(0, 200).map((s) => (
            <StoryRow key={s.id} noDek story={s} subscribed={app.subscribed} saved={app.saved.has(s.id)} active={s.id === activeId} onOpen={() => open(s)} onSave={() => app.toggleSaved(s)} />
          ))}
        </Cols>
      </div>
    </>
  )

  return (
    <div className="screen search-screen">
      <div className="story-search">
        <input ref={input} type="search" value={q} onChange={(e) => { setQ(e.target.value); setSrc('all') }} placeholder={currents ? HINT.currents : `Search every story: ${(HINT[app.brand] ?? '').toLowerCase()}`} aria-label={currents ? 'Search Currents' : 'Search stories'} enterKeyHint="search" />
        {searching && (
          <>
            {!currents && <small>{hits.length} found</small>}
            <button className={followed ? 'on' : undefined} onClick={() => toggle(query)} aria-pressed={followed}>
              {followed ? 'Following' : 'Follow'}
            </button>
            <button onClick={() => setQ('')} aria-label="Clear search">
              Clear
            </button>
          </>
        )}
      </div>
      {!searching && (
        <section className="module following">
          <h2 className="h2">Following</h2>
          {rows.length ? (
            <ul>
              {rows.map(({ f, n, top }) => (
                <li key={f}>
                  <button className="follow-row" onClick={() => setQ(f)}>
                    <span>
                      <strong>{f}</strong>
                      <b title="Stories in the last 24 hours">{n}</b>
                    </span>
                    <small>{top ? `${top.title} · ${outlet(top)}, ${ago(top.publishedAt)}` : 'Nothing yet. Its row fills in when a story mentions it.'}</small>
                  </button>
                  <button className="unfollow" onClick={() => toggle(f)} aria-label={`Stop following ${f}`}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty sm">Search for anything, then tap Follow: it gets its own row here and on the front page, with a count of the last 24 hours.</p>
          )}
        </section>
      )}
      {!searching && <Trending pick={setQ} limit={10} />}
      {searching &&
        (currents ? (
          <Suspense fallback={news}>
            <CurrentsSearch q={query} stories={hits.length} news={news} open={open} go={go} />
          </Suspense>
        ) : (
          news
        ))}
    </div>
  )
}
