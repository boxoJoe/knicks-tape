import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { cachedResult, refreshFeeds, snapshotResult, type FeedResult } from './data/feeds'
import { getSources, sampleStories } from './data/repository'
import { useSportsState } from './data/sports'
import { usePersistent } from './lib/storage'

export interface Alerts {
  tipoff: boolean
  final: boolean
  closeGame: boolean
  injuries: boolean
  rumorsTier1: boolean
  bigNights: boolean
}

const DEFAULT_ALERTS: Alerts = { tipoff: true, final: true, closeGame: true, injuries: true, rumorsTier1: true, bigNights: false }

function useAppState() {
  const all = getSources().map((s) => s.id)
  const [enabled, setEnabled] = usePersistent<string[]>('enabled', all)
  const [subscribed, setSubscribed] = usePersistent<string[]>('subscribed', [])
  const [saved, setSaved] = usePersistent<string[]>('saved', [])
  const [hidePaywalled, setHidePaywalled] = usePersistent('hidePaywalled', false)
  const [alerts, setAlerts] = usePersistent<Alerts>('alerts', DEFAULT_ALERTS)
  const [potg, setPotg] = usePersistent<string | null>('potg.g6', null)
  const sportsState = useSportsState()
  const feeds = useFeeds(enabled)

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
    alerts,
    setAlerts,
    potg,
    setPotg,
    ...sportsState,
    ...feeds,
    refresh: async () => {
      await Promise.all([feeds.refresh(), sportsState.refreshSports()])
    },
  }
}

const SAMPLE: FeedResult = { stories: sampleStories(), videos: [], posts: [], mode: 'sample', updatedAt: null, failed: [] }
const REFRESH_MS = 5 * 60 * 1000

function useFeeds(enabledIds: string[]) {
  const [feed, setFeed] = useState<FeedResult>(() => snapshotResult() ?? SAMPLE)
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
      if (c) setFeed((cur) => (cur.mode === 'sample' || (cur.updatedAt ?? '') < (c.updatedAt ?? '') ? c : cur))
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


type AppState = ReturnType<typeof useAppState>
const Ctx = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={useAppState()}>{children}</Ctx.Provider>
}

export const useApp = () => useContext(Ctx)!
