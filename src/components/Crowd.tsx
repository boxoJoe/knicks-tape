// The crowd: what fans are saying about the game right now. Pull down to
// refresh (and it checks on its own every 45 seconds while the game is live).
import { Cols } from './Cols'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Brand } from '../brand'
import { CROWD, fetchCrowd, loudness, onCrowdRefresh, type CrowdConfig } from '../data/crowd'
import { anyLiveChat, crowdKeys } from '../data/crowd-live'
import type { Post } from '../data/types'
import { PostRow } from './Social'
import { Chips, Section } from './ui'

const cache = new Map<string, { at: number; posts: Post[] }>()

/** `config` replaces the brand's own feeds (The Snap and The Handle pass the two teams' fan feeds for each game); `id` keeps each game's crowd apart. */
export function Crowd({ brand, live, start, words = [], title, config, id = '' }: { brand: Brand; live: boolean; start?: string; words?: string[]; title?: string; config?: CrowdConfig; id?: string }) {
  const cfg = config ?? CROWD[brand]
  // Live or just finished: everything since a little before the start. Otherwise the last 12 hours (or the brand's own window).
  const t0 = start ? new Date(start).getTime() : 0
  const recent = t0 && Date.now() - t0 < 6 * 36e5 && Date.now() > t0 - 30 * 60e3
  const since = live || recent ? t0 - 20 * 60e3 : Date.now() - (cfg?.hours ?? 12) * 36e5
  const key = `${brand}:${id}:${live || recent ? t0 : 'chatter'}`
  const [posts, setPosts] = useState<Post[] | null>(() => cache.get(key)?.posts ?? null)
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  const [mode, setMode] = useState<'new' | 'loud'>('new')
  const [shown, setShown] = useState(25)
  const [updated, setUpdated] = useState<number>(() => cache.get(key)?.at ?? 0)
  const [failed, setFailed] = useState(false)
  const [streaming, setStreaming] = useState(false) // a fan channel is live with no game on
  const prev = useRef<Set<string>>(new Set((cache.get(key)?.posts ?? []).map((p) => p.id)))
  const wordKey = words.join('|')
  // Rounded to 10 minutes so the window doesn't refetch on every clock tick.
  const sinceMin = Math.floor(since / 600e3) * 600e3

  const load = useCallback(async () => {
    if (!cfg) return
    try {
      const got = await fetchCrowd(cfg, sinceMin, wordKey ? wordKey.split('|') : [], { live })
      const before = prev.current
      setFresh(before.size ? new Set(got.filter((p) => !before.has(p.id)).map((p) => p.id)) : new Set())
      prev.current = new Set(got.map((p) => p.id))
      cache.set(key, { at: Date.now(), posts: got })
      setPosts(got)
      setUpdated(Date.now())
      setFailed(false)
      if (cfg.videos && cfg.youtube) setStreaming(await anyLiveChat(cfg.youtube))
    } catch {
      setFailed(true)
    }
  }, [cfg, sinceMin, wordKey, key, live])

  useEffect(() => {
    const c = cache.get(key)
    if (!c || Date.now() - c.at > 30e3) load()
  }, [load, key])
  useEffect(() => onCrowdRefresh(load), [load])
  useEffect(() => {
    if (!live && !streaming) return
    const id = setInterval(() => document.visibilityState === 'visible' && load(), live ? 45e3 : 90e3)
    return () => clearInterval(id)
  }, [live, streaming, load])

  // Royal Blue has no Bluesky feeds: its crowd waits for the Reddit or YouTube key.
  const hasReddit = !!cfg?.reddit && crowdKeys.reddit
  const hasYt = !!cfg?.youtube?.length && crowdKeys.youtube
  if (!cfg || (!cfg.feeds.length && !hasReddit && !hasYt)) return null
  const list = posts ? (mode === 'loud' ? [...posts].sort((a, b) => loudness(b) - loudness(a)) : posts) : []
  const people = new Set(list.map((p) => p.handle)).size
  const heading = title ?? (live ? 'The crowd · live' : recent ? 'The crowd' : 'Fan chatter')

  return (
    <Section
      title={heading}
      action={
        <Chips
          value={mode}
          onChange={setMode}
          options={[
            { id: 'new', label: 'Latest' },
            { id: 'loud', label: 'Loudest' },
          ]}
        />
      }
    >
      <p className="crowd-m">
        {live ? <span className="live-dot">Live</span> : streaming && <span className="live-dot">Live chat on</span>}
        {posts ? `${list.length} posts from ${people} fans` : 'Loading…'}
        {updated > 0 && ` · updated ${new Date(updated).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}
        {' · pull down for more'}
      </p>
      {failed && !posts && <p className="empty">Couldn't reach Bluesky. Pull down to try again.</p>}
      {posts && !list.length && <p className="empty">{live ? 'Quiet so far. Pull down to check again.' : 'No fan posts in the last few hours.'}</p>}
      <Cols className="crowd" min={300}>
        {list.slice(0, shown).map((p) => (
          <div key={p.id} className={`crowd-i via-${p.via ?? 'bluesky'}${fresh.has(p.id) ? ' new' : ''}`}>
            <PostRow p={p} />
            {p.on ? (
              <span className="crowd-on">
                <b>{p.via === 'youtube' ? 'Live chat' : 'YouTube'}</b> {p.on}
              </span>
            ) : (
              p.via === 'reddit' && <span className="crowd-via">Reddit</span>
            )}
          </div>
        ))}
      </Cols>
      {list.length > shown && (
        <button className="crowd-more" onClick={() => setShown((n) => n + 25)}>
          Show {Math.min(25, list.length - shown)} more
        </button>
      )}
      <p className="crowd-src">
        {cfg.feeds.length > 0 && (
          <>
            From Bluesky fan feeds:{' '}
            {cfg.feeds.map((f, i) => (
              <span key={f.uri}>
                {i > 0 && ', '}
                <a href={`https://bsky.app/profile/did:plc:${f.uri.split('did:plc:')[1].replace('/app.bsky.feed.generator/', '/feed/')}`} target="_blank" rel="noreferrer">
                  {f.name}
                </a>
              </span>
            ))}
            .{' '}
          </>
        )}
        {hasReddit && (
          <>
            The <a href={`https://www.reddit.com/r/${cfg.reddit!.sub}`} target="_blank" rel="noreferrer">r/{cfg.reddit!.sub}</a> game thread.{' '}
          </>
        )}
        {hasYt && (cfg.videos ? `Comments and live chat from ${cfg.youtube!.length} YouTube channels' latest shows. ` : 'Live chat from fan watch-along streams while the game is on. ')}
        Links, reposts and spam are left out.
      </p>
    </Section>
  )
}
