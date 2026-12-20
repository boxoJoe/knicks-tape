// Watch: where to watch what's on now (TV network plus a direct link to the
// app that streams it), and full rounds, broadcasts and matches to replay.
import { useMemo } from 'react'
import { Icon } from '../../components/Icon'
import { VideoRow } from '../../components/Social'
import { STROKE_TOURS, tourById, type GolfEvent, type Replay, type TourId } from '../../data/golf'
import { isFullRound, replayUrl, thumb, watchPlan } from '../../data/golf-watch'
import { sourceById } from '../../data/sources'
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
    const strokes = golf.events.filter((e) => !e.canceled && (STROKE_TOURS.includes(e.tour) || e.tour.includes('olympics')) && e.state !== 'post' && !/q-school|qualifying/i.test(e.name))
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
      <p className="fine">Buttons open the app on your phone when it's installed. YouTube TV opens its Live guide, since it has no links to a single channel.</p>
    </div>
  )
}

const asVideo = (r: Replay, v: Replay['videos'][number]): Video => ({ id: `${r.list}:${v.id}`, sourceId: r.sourceId, title: v.title, description: '', url: replayUrl(r, v.id), publishedAt: '', thumb: thumb(v.id) })

/** Full-round videos from the channels' newest uploads, newest first. */
export function useFullRounds() {
  const { feed } = useApp()
  return useMemo(() => feed.videos.filter((v) => isFullRound(v.title)), [feed.videos])
}

export function FullRounds({ compact }: { compact?: boolean }) {
  const { golf } = useApp()
  const fresh = useFullRounds()
  const replays = golf.replays ?? []
  if (!fresh.length && !replays.length) return <p className="empty sm">Full rounds and matches load with the next site update.</p>
  return (
    <>
      {fresh.length > 0 && (
        <section className="module">
          <h2 className="h2">New full rounds & matches</h2>
          <div className="videos">{fresh.slice(0, compact ? 4 : 30).map((v) => <VideoRow key={v.id} v={v} compact />)}</div>
        </section>
      )}
      {replays.slice(0, compact ? 3 : undefined).map((r) => (
        <section key={r.list} className="module replay">
          <h2 className="h2 replay-h">
            <span>
              {sourceById(r.sourceId).name} · {r.title}
            </span>
            <a href={replayUrl(r)} target="_blank" rel="noreferrer" className="replay-all">
              Playlist <Icon name="out" size={12} />
            </a>
          </h2>
          <div className="replay-row">
            {r.videos.slice(0, 12).map((v) => (
              <VideoRow key={v.id} v={asVideo(r, v)} compact />
            ))}
          </div>
        </section>
      ))}
    </>
  )
}
