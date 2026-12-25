import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cachedResult, dedupe, fetchMore, moreInHand, refreshFeeds, snapshotResult, type FeedResult } from './data/feeds'
import { useSportsState } from './data/sports'
import { usePersistent, useShared } from './lib/storage'
import { Capacitor } from '@capacitor/core'
import { frontFile, open as openVault, partFile, partOf, type FullText, type VaultFront } from './data/vault'
import { BRANDS, type Brand, type BrandConfig } from './brand'
import { useUfcState } from './data/ufc-state'
import { useGolfState } from './data/golf-state'
import { useGiantsState } from './data/giants-state'
import { useNyyState } from './data/nyy-state'
import { useRegisterState } from './data/register-state'
import { useStripState } from './data/strip-state'
import { useCurrentsState } from './data/currents-state'
import { useSnapState } from './data/snap-state'
import { useNbaState } from './data/nba-state'
import { useRiptideState } from './data/riptide-state'
import { useByteState } from './data/byte-state'
import { stripDay } from './data/strip-catalog'
import type { Post, SavedItem, Story, Video } from './data/types'
import { READ_ON_KEY, type ReadOnRoute } from './lib/readOn'

function useAppState(brand: Brand) {
  const cfg = BRANDS[brand]
  const k = cfg.keys
  const all = cfg.sources.map((s) => s.id)
  const [savedOn, setSavedOn] = usePersistent<string[]>(`${k}enabled`, all)
  // A source list saved before a source existed can't mention it: sources marked `late` are on
  // unless the reader has switched them off, which is remembered separately.
  const [lateOff, setLateOff] = usePersistent<string[]>(`${k}lateOff`, [])
  const enabled = useMemo(() => {
    const late = new Set(cfg.sources.filter((s) => s.late).map((s) => s.id))
    return [...savedOn.filter((id) => !late.has(id)), ...[...late].filter((id) => !lateOff.includes(id))]
  }, [savedOn, lateOff, cfg])
  const [subscribed, setSubscribed] = usePersistent<string[]>(`${k}subscribed`, [])
  const [saved, setSaved] = usePersistent<string[]>(`${k}saved`, [])
  // The saved things themselves, newest first: beat posts, wire videos, and a copy of each saved
  // story so it stays in Saved after the feeds drop it. (`saved` above stays the list of story ids;
  // stories saved before this existed are only there.)
  const [savedItems, setSavedItems] = usePersistent<SavedItem[]>(`${k}savedItems`, [])
  const [hidePaywalled, setHidePaywalled] = usePersistent(`${k}hidePaywalled`, false)
  // One setting for every app on this device: where "Read on …" links go.
  // Until the reader picks one, each app has its own starting point (The Byte: Unwall; the rest: off).
  const [readOnPick, setReadOnRoute] = useShared<ReadOnRoute | 'unset'>(READ_ON_KEY, 'unset')
  const readOnRoute: ReadOnRoute = readOnPick === 'unset' ? (cfg.readOn ?? 'off') : readOnPick
  // Sports apps: players, fighters, golfers or topics the reader follows, each with its own row on Today.
  // (The Register keeps its own list under register.follows.)
  const [teamFollows, setTeamFollows] = usePersistent<string[]>(`${k}followTopics`, [])
  // The Search tab's query, kept while switching tabs (a Following row on the front page fills it in).
  const [searchQ, setSearchQ] = useState('')
  const [potg, setPotg] = usePersistent<string | null>('potg.g6', null)
  // Only the app on screen talks to the network.
  const sportsState = useSportsState(brand === 'knicks')
  const ufcState = useUfcState(brand === 'ufc')
  const golfState = useGolfState(brand === 'golf')
  const giantsState = useGiantsState(brand === 'giants')
  const nyyState = useNyyState(brand === 'nyy')
  const registerState = useRegisterState(brand === 'register')
  const stripState = useStripState(brand === 'strip')
  const currentsState = useCurrentsState(brand === 'currents')
  const snapState = useSnapState(brand === 'snap')
  const nbaState = useNbaState(brand === 'nba')
  const riptideState = useRiptideState(brand === 'riptide')
  const byteState = useByteState(brand === 'byte')
  const feeds = useFeeds(enabled, cfg)
  const vault = useVault(feeds.feed.updatedAt, cfg)

  const toggle = (list: string[], set: (v: string[]) => void) => (id: string) =>
    set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

  return {
    brand,
    cfg,
    sources: cfg.sources,
    accounts: cfg.accounts,
    enabled: useMemo(() => new Set(enabled), [enabled]),
    subscribed: useMemo(() => new Set(subscribed), [subscribed]),
    saved: useMemo(() => new Set(saved), [saved]),
    toggleEnabled: (id: string) => (cfg.sources.find((s) => s.id === id)?.late ? toggle(lateOff, setLateOff) : toggle(savedOn, setSavedOn))(id),
    toggleSubscribed: toggle(subscribed, setSubscribed),
    toggleSaved: (story: Story) => {
      const on = saved.includes(story.id)
      setSaved((cur) => (on ? cur.filter((id) => id !== story.id) : [...cur, story.id]))
      // The copy leaves out the article text: device storage is small and shared by every app.
      const copy: Story = { ...story, body: undefined, full: undefined, extracted: undefined }
      setSavedItems((cur) => {
        const rest = cur.filter((i) => i.story?.id !== story.id)
        return on ? rest : [{ at: new Date().toISOString(), story: copy }, ...rest]
      })
    },
    savedItems,
    savedPosts: useMemo(() => new Set(savedItems.flatMap((i) => i.post?.id ?? [])), [savedItems]),
    savedVideos: useMemo(() => new Set(savedItems.flatMap((i) => i.video?.id ?? [])), [savedItems]),
    togglePost: (post: Post) =>
      setSavedItems((cur) => {
        const rest = cur.filter((i) => i.post?.id !== post.id)
        return rest.length < cur.length ? rest : [{ at: new Date().toISOString(), post }, ...cur]
      }),
    toggleVideo: (video: Video) =>
      setSavedItems((cur) => {
        const rest = cur.filter((i) => i.video?.id !== video.id)
        return rest.length < cur.length ? rest : [{ at: new Date().toISOString(), video }, ...cur]
      }),
    hidePaywalled,
    setHidePaywalled,
    readOnRoute,
    setReadOnRoute,
    potg,
    setPotg,
    searchQ,
    setSearchQ,
    teamFollows,
    toggleTeamFollow: (q: string) => {
      const t = q.trim().replace(/\s+/g, ' ')
      if (!t) return
      const has = teamFollows.some((f) => f.toLowerCase() === t.toLowerCase())
      setTeamFollows(has ? teamFollows.filter((f) => f.toLowerCase() !== t.toLowerCase()) : [...teamFollows, t].slice(-12))
    },
    ...sportsState,
    ...ufcState,
    ...golfState,
    ...giantsState,
    ...nyyState,
    ...registerState,
    ...stripState,
    ...currentsState,
    ...snapState,
    ...nbaState,
    ...riptideState,
    ...byteState,
    ...feeds,
    ...vault,
    refresh: async () => {
      if (vault.vaultState === 'failed') vault.refreshVault()
      await Promise.all([feeds.refresh(), brand === 'ufc' ? ufcState.refreshUfc() : brand === 'golf' ? golfState.refreshGolf() : brand === 'giants' ? giantsState.refreshGiants() : brand === 'nyy' ? nyyState.refreshNyy() : brand === 'register' ? registerState.refreshRegister() : brand === 'strip' ? stripState.refreshStrip() : brand === 'currents' ? currentsState.refreshCurrents() : brand === 'snap' ? snapState.refreshSnap() : brand === 'nba' ? nbaState.refreshNba() : brand === 'byte' ? byteState.refreshByte() : brand === 'riptide' ? riptideState.refreshRiptide() : sportsState.refreshSports()])
    },
  }
}

const EMPTY: FeedResult = { stories: [], videos: [], posts: [], mode: 'cached', updatedAt: null, failed: [] }
const REFRESH_MS = 5 * 60 * 1000

function useFeeds(enabledIds: string[], cfg: BrandConfig) {
  const [feed, setFeed] = useState<FeedResult>(() => snapshotResult(cfg) ?? EMPTY)
  const [refreshing, setRefreshing] = useState(false)
  const key = enabledIds.join(',')

  const refresh = useCallback(async () => {
    setRefreshing(true)
    const r = await refreshFeeds(new Set(key.split(',')), cfg)
    // The same file as last time leaves the screen alone.
    // Older stories already on the phone go straight in behind the new front file, so the list never shrinks.
    if (r)
      setFeed((cur) => {
        if (cur.updatedAt === r.updatedAt && cur.mode === r.mode) return cur
        const more = moreInHand(cfg)
        if (!more) return r
        // stories that have just dropped off the front file aren't in the older ones read a while ago
        const oldest = r.stories.reduce((t, s) => (s.publishedAt < t ? s.publishedAt : t), '9')
        const dropped = cur.stories.filter((s) => s.publishedAt < oldest)
        return { ...r, stories: dedupe([...r.stories, ...more, ...dropped]) }
      })
    setRefreshing(false)
    // The front file is on screen; now bring in the older stories behind it. They hardly change, and
    // the file is several times the size of the front one, so it is read again only every half hour.
    if (r && cfg.moreFile) {
      const more = await fetchMore(cfg)
      if (more) setFeed((cur) => (cur.updatedAt === r.updatedAt ? { ...cur, stories: dedupe([...cur.stories, ...more]) } : cur))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  // (also triggered by pull-to-refresh in App.tsx)

  useEffect(() => {
    cachedResult(cfg).then((c) => {
      if (c) setFeed((cur) => (!cur.stories.length || (cur.updatedAt ?? '') < (c.updatedAt ?? '') ? c : cur))
    })
    // Back in an app opened earlier: its front page is drawn first, then the older stories go in behind it.
    const more = moreInHand(cfg)
    const id = more && setTimeout(() => setFeed((cur) => ({ ...cur, stories: dedupe([...cur.stories, ...more]) })), 600)
    return () => clearTimeout(id ?? undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    // Daily apps (The Strip): one refresh per New York day, checked locally every 15 minutes.
    let day = ''
    const tick = () => {
      if (!cfg.daily) return refresh()
      const d = stripDay()
      if (d !== day) {
        day = d
        refresh()
      }
    }
    tick()
    const onVisible = () => document.visibilityState === 'visible' && tick()
    const id = setInterval(onVisible, cfg.daily ? 15 * 60e3 : REFRESH_MS)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  return { feed, refreshing, refresh }
}


// Private reader: the owner's passphrase, typed once in any app, unlocks the encrypted
// full-text files of every app on this device. Unlocked text stays in memory across app switches.
type VaultState = 'off' | 'locked' | 'opening' | 'open' | 'wrong' | 'failed' | 'none'
interface Unlocked { pass: string; at: number; parts: number; count: number; text: FullText; asked: Set<number> }
type VaultRead = { state: 'open' | 'wrong' | 'failed' | 'none'; got?: Unlocked }
const VAULT_FRESH_MS = 20 * 60e3
// The front page and an app switch come first; the articles behind them can wait this long.
const VAULT_DELAY_MS = 1200
const unlocked = new Map<Brand, Unlocked>()
const reading = new Map<string, Promise<VaultRead>>()
const vaultUrl = (file: string) => `${new URL('./', location.href)}${file}`
const bytes = async (r: Response) => new Uint8Array(await r.arrayBuffer())

/** Download and unlock an app's front file. Asking again while a read is under way joins that read. */
function readVault(app: Brand, pass: string): Promise<VaultRead> {
  const id = `${app}|${pass}`
  const running = reading.get(id)
  if (running) return running
  const job = (async (): Promise<VaultRead> => {
    try {
      const r = await fetch(vaultUrl(frontFile(app)), { cache: 'no-cache' })
      if (r.status === 404) return { state: 'none' }
      if (!r.ok) return { state: 'failed' }
      const v = await openVault<VaultFront>(pass, await bytes(r))
      if (!v) return { state: 'wrong' }
      // text already on the phone from the parts stays; new stories may be in any part, so each can be asked again
      const before = unlocked.get(app)
      const got: Unlocked = { pass, at: Date.now(), parts: v.parts, count: v.count, text: { ...(before?.pass === pass ? before.text : {}), ...v.text }, asked: new Set() }
      unlocked.set(app, got)
      return { state: 'open', got }
    } catch {
      return { state: 'failed' }
    }
  })().finally(() => reading.delete(id))
  reading.set(id, job)
  return job
}

const NO_TEXT: FullText = {}
function useVault(stamp: string | null, cfg: BrandConfig) {
  const app = cfg.id
  const [pass, setPass, ready] = useShared<string>('readerKey', '')
  const [got, setGot] = useState<{ pass: string; state: VaultState; text: FullText; count: number }>(() => {
    const u = unlocked.get(app)
    return u ? { pass: u.pass, state: 'open', text: u.text, count: u.count } : { pass: '', state: 'off', text: NO_TEXT, count: 0 }
  })
  // An unlocked reader re-reads the front file at most every 20 minutes,
  // or sooner when a story is opened that it has no text for (wantText).
  const [nudge, setNudge] = useState(0)
  const nudged = useRef(0)
  const [textBusy, setTextBusy] = useState(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => void (alive.current = false)
  }, [])
  useEffect(() => {
    if (!cfg.vault || !ready || Capacitor.isNativePlatform() || import.meta.env.DEV || import.meta.env.MODE === 'preview') return
    let on = true
    let timer = 0
    if (!pass) {
      unlocked.clear()
      // Nothing to unlock with: only ask whether there is a file.
      fetch(vaultUrl(frontFile(app)), { method: 'HEAD', cache: 'no-cache' })
        .then((r) => (r.ok ? 'locked' : r.status === 404 ? 'none' : 'failed') as VaultState)
        .catch(() => 'failed' as VaultState)
        .then((state) => on && setGot({ pass, state, text: NO_TEXT, count: 0 }))
    } else {
      const u = unlocked.get(app)
      const have = u?.pass === pass ? u : undefined
      // (a passphrase already found wrong keeps its form on screen while it is checked again)
      setGot((cur) => (have ? { pass, state: 'open', text: have.text, count: have.count } : cur.pass === pass && cur.state === 'wrong' ? cur : { pass, state: 'opening', text: NO_TEXT, count: 0 }))
      const asked = nudge !== nudged.current
      nudged.current = nudge
      const read = () =>
        readVault(app, pass).then((r) => {
          if (!on) return
          if (r.got) setGot({ pass, state: 'open', text: r.got.text, count: r.got.count })
          // a refresh that fails keeps the text already unlocked
          else if (!have || r.state === 'wrong') setGot({ pass, state: r.state, text: NO_TEXT, count: 0 })
        })
      if (asked) read()
      else if (!have || Date.now() - have.at > VAULT_FRESH_MS) timer = window.setTimeout(read, VAULT_DELAY_MS)
    }
    return () => {
      on = false
      clearTimeout(timer)
    }
  }, [ready, pass, stamp, app, cfg.vault, nudge])
  const refreshVault = useCallback(() => {
    if (Date.now() - (unlocked.get(app)?.at ?? 0) > 3 * 60e3) setNudge((n) => n + 1)
  }, [app])
  /** A story on screen has no text: read the part file it would be in, or failing that a newer front file. */
  const wantText = useCallback(
    (id: string) => {
      const u = unlocked.get(app)
      if (!u) return
      if (u.text[id]) return setGot((cur) => ({ ...cur, text: u.text }))
      const n = u.parts ? partOf(id, u.parts) : -1
      if (n < 0 || u.asked.has(n)) return refreshVault()
      u.asked.add(n)
      setTextBusy(true)
      fetch(vaultUrl(partFile(app, u.parts, n)), { cache: 'no-cache' })
        .then(async (r) => {
          const more = r.ok ? await openVault<FullText>(u.pass, await bytes(r)) : null
          if (!more) return refreshVault() // the site has moved on to other files
          u.text = { ...more, ...u.text }
          if (alive.current) setGot((cur) => (cur.state === 'open' ? { ...cur, text: u.text } : cur))
          if (!more[id]) refreshVault()
        })
        .catch(() => u.asked.delete(n))
        .finally(() => alive.current && setTextBusy(false))
    },
    [app, refreshVault],
  )
  return { fullText: got.text, fullCount: Math.max(got.count, Object.keys(got.text).length), textBusy, wantText, vaultState: got.state, readerKey: pass, setReaderKey: setPass, refreshVault }
}

type AppState = ReturnType<typeof useAppState>
const Ctx = createContext<AppState | null>(null)

export function AppProvider({ brand, children }: { brand: Brand; children: ReactNode }) {
  return <Ctx.Provider value={useAppState(brand)}>{children}</Ctx.Provider>
}

export const useApp = () => useContext(Ctx)!
