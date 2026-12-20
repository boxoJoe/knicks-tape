import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { cachedResult, refreshFeeds, snapshotResult, type FeedResult } from './data/feeds'
import { getSources } from './data/repository'
import { useSportsState } from './data/sports'
import { usePersistent } from './lib/storage'
import { Capacitor } from '@capacitor/core'
import { open as openVault, type FullText } from './data/vault'

function useAppState() {
  const all = getSources().map((s) => s.id)
  const [enabled, setEnabled] = usePersistent<string[]>('enabled', all)
  const [subscribed, setSubscribed] = usePersistent<string[]>('subscribed', [])
  const [saved, setSaved] = usePersistent<string[]>('saved', [])
  const [hidePaywalled, setHidePaywalled] = usePersistent('hidePaywalled', false)
  const [potg, setPotg] = usePersistent<string | null>('potg.g6', null)
  const sportsState = useSportsState()
  const feeds = useFeeds(enabled)
  const vault = useVault(feeds.feed.updatedAt)

  const toggle = (list: string[], set: (v: string[]) => void) => (id: string) =>
    set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

  return {
    enabled: useMemo(() => new Set(enabled), [enabled]),
    subscribed: useMemo(() => new Set(subscribed), [subscribed]),
    saved: useMemo(() => new Set(saved), [saved]),
    toggleEnabled: toggle(enabled, setEnabled),
    toggleSubscribed: toggle(subscribed, setSubscribed),
    toggleSaved: toggle(saved, setSaved),
    hidePaywalled,
    setHidePaywalled,
    potg,
    setPotg,
    ...sportsState,
    ...feeds,
    ...vault,
    refresh: async () => {
      await Promise.all([feeds.refresh(), sportsState.refreshSports()])
    },
  }
}

const EMPTY: FeedResult = { stories: [], videos: [], posts: [], mode: 'cached', updatedAt: null, failed: [] }
const REFRESH_MS = 5 * 60 * 1000

function useFeeds(enabledIds: string[]) {
  const [feed, setFeed] = useState<FeedResult>(() => snapshotResult() ?? EMPTY)
  const [refreshing, setRefreshing] = useState(false)
  const key = enabledIds.join(',')

  const refresh = useCallback(async () => {
    setRefreshing(true)
    const r = await refreshFeeds(new Set(key.split(',')))
    if (r) setFeed(r)
    setRefreshing(false)
  }, [key])
  // (also triggered by pull-to-refresh in App.tsx)

  useEffect(() => {
    cachedResult().then((c) => {
      if (c) setFeed((cur) => (!cur.stories.length || (cur.updatedAt ?? '') < (c.updatedAt ?? '') ? c : cur))
    })
  }, [])

  useEffect(() => {
    refresh()
    const id = setInterval(refresh, REFRESH_MS)
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  return { feed, refreshing, refresh }
}


// Private reader: the owner's passphrase unlocks the encrypted full-text file on this device.
function useVault(stamp: string | null) {
  const [pass, setPass] = usePersistent<string>('readerKey', '')
  const [fullText, setFullText] = useState<FullText>({})
  const [vaultState, setVaultState] = useState<'off' | 'locked' | 'open' | 'wrong' | 'none'>('off')
  useEffect(() => {
    if (Capacitor.isNativePlatform() || import.meta.env.DEV || import.meta.env.MODE === 'preview') return
    let alive = true
    ;(async () => {
      try {
        const r = await fetch(`${new URL('./', location.href)}full.enc.json?t=${Date.now()}`, { cache: 'no-store' })
        if (!r.ok) return alive && setVaultState('none')
        const v = await r.json()
        if (!pass) return alive && setVaultState('locked')
        const text = await openVault(pass, v).catch(() => null)
        if (!alive) return
        if (text) setFullText(text)
        setVaultState(text ? 'open' : 'wrong')
      } catch {
        if (alive) setVaultState((s) => (s === 'open' ? s : 'none'))
      }
    })()
    return () => {
      alive = false
    }
  }, [pass, stamp])
  return { fullText, vaultState, readerKey: pass, setReaderKey: setPass }
}

type AppState = ReturnType<typeof useAppState>
const Ctx = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={useAppState()}>{children}</Ctx.Provider>
}

export const useApp = () => useContext(Ctx)!
