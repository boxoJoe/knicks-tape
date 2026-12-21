// Watch: where to watch what's on now (TV network plus a direct link to the
// app that streams it), and full rounds, broadcasts and matches to replay.
import { useMemo } from 'react'
import { Cols } from '../../components/Cols'
import { Icon } from '../../components/Icon'
import { VideoRow } from '../../components/Social'
import { BOARD_TOURS, tourById, type GolfEvent, type TeamMatch, type TourId } from '../../data/golf'
import { isFullRound, isProGolf, isRecentEvent, playedAt, runtime, thumb, watchPlan, watchUrl } from '../../data/golf-watch'
import type { Video } from '../../data/types'
import { gameDay, gameTime } from '../../lib/time'
import { useApp } from '../../state'

interface Slot {
  key: string
  tour: TourId
  name: string
  when: string
  live: boolean
  tv?: string
}
const clean = (n: string) => n.replace(/ presented by .*| pres\. by .*/i, '')

/** What's live now, then what starts in the next week (falls back to the next three). */
function useSlots(): Slot[] {
  const { golf } = useApp()
  return useMemo(() => {
    const now = Date.now()
    const week = now + 7 * 864e5
    const ev = (e: GolfEvent): Slot => ({ key: `${e.tour}:${e.id}`, tour: e.tour, name: clean(e.name), live: e.state === 'in', when: e.state === 'in' ? (e.detail ?? 'Live now') : `${gameDay(e.start)}`, tv: e.tv })
    const strokes = golf.events.filter((e) => !e.canceled && (BOARD_TOURS.includes(e.tour) || e.tour.includes('olympics')) && e.state !== 'post' && !/q-school|qualifying/i.test(e.name))
    const matches = golf.matches.filter((m) => m.state !== 'post')
    const team = (m: (typeof matches)[number]): Slot => ({ key: `${m.tour}:${m.id}`, tour: m.tour, name: `${m.away.name} vs ${m.home.name}`, live: m.state === 'in', when: m.state === 'in' ? m.detail : `${gameDay(m.date)} ${gameTime(m.date)}`, tv: m.tv })
    const all = [
      ...strokes.map((e) => ({ s: ev(e), t: new Date(e.start).getTime(), live: e.state === 'in' })),
      ...matches.map((m) => ({ s: team(m), t: new Date(m.date).getTime(), live: m.state === 'in' })),
    ].sort((a, b) => Number(b.live) - Number(a.live) || a.t - b.t)
    const soon = all.filter((x) => x.live || x.t < week)
    return (soon.length ? soon : all.slice(0, 3)).map((x) => x.s)
  }, [golf])
}

export function WatchGuide({ limit }: { limit?: number }) {
  const slots = useSlots().slice(0, limit)
  if (!slots.length) return <p className="empty sm">No events on the schedule right now.</p>
  return (
    <div className="watch-guide">
      <Cols min={290} max={2} className="rowgap">
      {slots.map((s) => {
        const plan = watchPlan(s.tv, s.tour)
        const t = tourById(s.tour)
        return (
          <div key={s.key} className={s.live ? 'watch-ev live' : 'watch-ev'}>
            <div className="watch-ev-h">
              <span className="watch-tour">
                <i className="tour-dot" style={{ background: t.color }} />
                {t.short}
              </span>
              <b>{s.name}</b>
              <small>{s.live ? <span className="live-dot">Live</span> : null} {s.when}</small>
            </div>
            <p className="watch-tv">
              {plan.networks.length ? plan.networks.join(' · ') : 'TV not announced'}
              {plan.usual && plan.networks.length ? <em> usual US coverage</em> : null}
            </p>
            <div className="watch-links">
              {plan.links.map((l) => (
                <a key={l.id} className={`watch-btn ${l.id}`} href={l.href} target="_blank" rel="noreferrer" title={l.note}>
                  {l.label}
                  <Icon name="out" size={12} />
                </a>
              ))}
              {plan.youtube && (
                <a className="watch-btn yt" href={plan.youtube} target="_blank" rel="noreferrer" title="Free streams on the tour's YouTube channel">
                  YouTube live
                  <Icon name="out" size={12} />
                </a>
              )}
            </div>
          </div>
        )
      })}
      </Cols>
      <p className="fine">Buttons open the app on your phone when it's installed. YouTube TV opens its Live guide, since it has no links to a single channel.</p>
    </div>
  )
}

/** Recent full events, sorted by when the golf was played: full rounds, matches, extended coverage, plus TGL/WTGL replays. */
type Item = { kind: 'video'; at: string; pro: boolean; v: Video } | { kind: 'match'; at: string; pro: true; m: TeamMatch }
export function useFullEvents(): Item[] {
  const { feed, golf } = useApp()
  return useMemo(() => {
    const seen = new Set<string>()
    const items: Item[] = []
    const add = (v: Video) => items.push({ kind: 'video', at: playedAt(v.title, v.publishedAt, golf.events, golf.matches), pro: isProGolf(v.sourceId), v })
    for (const e of golf.fullEvents ?? []) {
      seen.add(e.id)
      add({ id: e.id, sourceId: e.sourceId, title: e.title, description: runtime(e.secs), url: watchUrl(e.id), publishedAt: e.publishedAt, thumb: thumb(e.id) })
    }
    // Between site updates: full rounds from the channels' feeds.
    for (const v of feed.videos) {
      const id = v.url.match(/v=([\w-]{11})/)?.[1] ?? v.id
      if (!seen.has(id) && isFullRound(v.title) && isRecentEvent(v.title, golf.events)) add(v)
    }
    // TGL and WTGL air on ESPN; finished matches from the last three weeks replay in the ESPN app.
    const since = new Date(Date.now() - 21 * 864e5).toISOString()
    for (const m of golf.matches) if (m.state === 'post' && m.date >= since) items.push({ kind: 'match', at: m.date, pro: true, m })
    return items.sort((a, b) => b.at.localeCompare(a.at))
  }, [feed.videos, golf.fullEvents, golf.matches, golf.events])
}

const played = (iso: string) => new Date(iso).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })

function MatchReplay({ m }: { m: TeamMatch }) {
  const t = tourById(m.tour)
  const won = (m.home.score ?? 0) > (m.away.score ?? 0) ? m.home : m.away
  return (
    <div className="watch-ev match-replay">
      <div className="watch-ev-h">
        <span className="watch-tour">
          <i className="tour-dot" style={{ background: t.color }} />
          {t.short}
        </span>
        <b>
          {m.away.name} vs {m.home.name}
        </b>
        <small>
          {gameDay(m.date)} · Final {m.away.score ?? ''}-{m.home.score ?? ''}
          {m.overtime ? ' (OT)' : ''} · {won.name} won
        </small>
      </div>
      <div className="watch-links">
        <a className="watch-btn espn" href="https://www.espn.com/watch/" target="_blank" rel="noreferrer">
          Full match in ESPN app <Icon name="out" size={12} />
        </a>
        <a className="watch-btn yt" href={`https://www.youtube.com/@${m.tour === 'wtgl' ? 'WTGL' : 'TGL'}/videos`} target="_blank" rel="noreferrer">
          Every shot on YouTube <Icon name="out" size={12} />
        </a>
      </div>
    </div>
  )
}

export function FullRounds({ limit }: { limit?: number }) {
  const all = useFullEvents()
  if (!all.length) return <p className="empty sm">Full events load with the next site update.</p>
  const block = (title: string, items: Item[]) =>
    items.length > 0 && (
      <section className="module">
        <h2 className="h2">{title}</h2>
        <div className="videos">
          {items.slice(0, limit).map((x) =>
            x.kind === 'match' ? (
              <MatchReplay key={x.m.id} m={x.m} />
            ) : (
              <div key={x.v.id} className="fe-row">
                <span className="fe-day">{x.at === x.v.publishedAt ? "Posted" : "Played"} {played(x.at)}</span>
                <VideoRow v={x.v} compact />
              </div>
            ),
          )}
        </div>
      </section>
    )
  return (
    <>
      {block('Pro golf', all.filter((x) => x.pro))}
      {block('YouTube golf', all.filter((x) => !x.pro))}
    </>
  )
}
