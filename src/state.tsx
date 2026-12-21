import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cachedResult, dedupe, fetchMore, refreshFeeds, snapshotResult, type FeedResult } from './data/feeds'
import { useSportsState } from './data/sports'
import { usePersistent } from './lib/storage'
import { Capacitor } from '@capacitor/core'
import { open as openVault, type FullText } from './data/vault'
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
import { stripDay } from './data/strip-catalog'
import { READ_ON_KEY, type ReadOnRoute } from './lib/readOn'

function useAppState(brand: Brand) {
  const cfg = BRANDS[brand]
  const k = cfg.keys
  const all = cfg.sources.map((s) => s.id)
  const [enabled, setEnabled] = usePersistent<string[]>(`${k}enabled`, all)
  const [subscribed, setSubscribed] = usePersistent<string[]>(`${k}subscribed`, [])
  const [saved, setSaved] = usePersistent<string[]>(`${k}saved`, [])
  const [hidePaywalled, setHidePaywalled] = usePersistent(`${k}hidePaywalled`, false)
  // One setting for every app on this device: where "Read on …" links go.
  const [readOnRoute, setReadOnRoute] = usePersistent<ReadOnRoute>(READ_ON_KEY, 'off')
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
    toggleEnabled: toggle(enabled, setEnabled),
    toggleSubscribed: toggle(subscribed, setSubscribed),
    toggleSaved: toggle(saved, setSaved),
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
    ...feeds,
    ...vault,
    refresh: async () => {
      if (brand === 'giants') window.dispatchEvent(new Event('nyg-fantasy-refresh')) // temporary fantasy viewer
      await Promise.all([feeds.refresh(), brand === 'ufc' ? ufcState.refreshUfc() : brand === 'golf' ? golfState.refreshGolf() : brand === 'giants' ? giantsState.refreshGiants() : brand === 'nyy' ? nyyState.refreshNyy() : brand === 'register' ? registerState.refreshRegister() : brand === 'strip' ? stripState.refreshStrip() : brand === 'currents' ? currentsState.refreshCurrents() : brand === 'snap' ? snapState.refreshSnap() : brand === 'nba' ? nbaState.refreshNba() : sportsState.refreshSports()])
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
    if (r) setFeed(r)
    setRefreshing(false)
    // The front file is on screen; now bring in the older stories behind it.
    if (r && cfg.moreFile) {
      const more = await fetchMore(cfg, r.updatedAt ?? '')
      if (more) setFeed((cur) => (cur.updatedAt === r.updatedAt ? { ...cur, stories: dedupe([...cur.stories, ...more.stories]) } : cur))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  // (also triggered by pull-to-refresh in App.tsx)

  useEffect(() => {
    cachedResult(cfg).then((c) => {
      if (c) setFeed((cur) => (!cur.stories.length || (cur.updatedAt ?? '') < (c.updatedAt ?? '') ? c : cur))
    })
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
    const id = setInterval(tick, cfg.daily ? 15 * 60e3 : REFRESH_MS)
    const onVisible = () => document.visibilityState === 'visible' && tick()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  return { feed, refreshing, refresh }
}


// Private reader: the owner's passphrase unlocks the encrypted full-text file on this device.
function useVault(stamp: string | null, cfg: BrandConfig) {
  const [pass, setPass] = usePersistent<string>('readerKey', '')
  const [fullText, setFullText] = useState<FullText>({})
  const [vaultState, setVaultState] = useState<'off' | 'locked' | 'open' | 'wrong' | 'none'>('off')
  // The file is large, so an unlocked reader re-reads it at most every 20 minutes,
  // or sooner when a story is opened that it has no text for (refreshVault).
  const last = useRef({ at: 0, key: '' })
  const [nudge, setNudge] = useState(0)
  useEffect(() => {
    if (Capacitor.isNativePlatform() || import.meta.env.DEV || import.meta.env.MODE === 'preview') return
    const key = `${pass}|${cfg.vaultFile}|${nudge}`
    if (last.current.key === key && Date.now() - last.current.at < 20 * 60e3) return
    last.current = { at: Date.now(), key }
    // A read that is under way must finish even when the data stamp changes meanwhile;
    // only a newer read (other passphrase or app) may replace its result.
    const alive = () => last.current.key === key
    ;(async () => {
      try {
        const r = await fetch(`${new URL('./', location.href)}${cfg.vaultFile}?t=${Date.now()}`, { cache: 'no-store' })
        if (!r.ok) return alive() && setVaultState('none')
        const v = await r.json()
        if (!pass) return alive() && setVaultState('locked')
        const text = await openVault(pass, v).catch(() => null)
        if (!alive()) return
        if (text) setFullText(text)
        setVaultState(text ? 'open' : 'wrong')
      } catch {
        if (alive()) {
          last.current.at = 0
          setVaultState((s) => (s === 'open' ? s : 'none'))
        }
      }
    })()
  }, [pass, stamp, cfg.vaultFile, nudge])
  const refreshVault = useCallback(() => {
    if (Date.now() - last.current.at > 3 * 60e3) setNudge((n) => n + 1)
  }, [])
  return { fullText, vaultState, readerKey: pass, setReaderKey: setPass, refreshVault }
}

type AppState = ReturnType<typeof useAppState>
const Ctx = createContext<AppState | null>(null)

export function AppProvider({ brand, children }: { brand: Brand; children: ReactNode }) {
  return <Ctx.Provider value={useAppState(brand)}>{children}</Ctx.Provider>
}

export const useApp = () => useContext(Ctx)!
