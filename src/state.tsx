import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { cachedResult, refreshFeeds, snapshotResult, type FeedResult } from './data/feeds'
import { getLiveGame, getSources, sampleStories } from './data/repository'
import type { LiveGame } from './data/types'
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
  const live = useLiveSim()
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
    live,
    ...feeds,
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

// Plays the sample game forward so Game Day feels live. Replace with a
// websocket / polling client against a scores API in production.
function useLiveSim() {
  const [g, setG] = useState<LiveGame>(getLiveGame)
  useEffect(() => {
    const plays = [
      ['us', 3, 'Bridges corner three'],
      ['them', 2, 'Celtics pull-up in the lane'],
      ['us', 2, 'Brunson floater over the top'],
      ['us', 1, 'Towns and-one free throw'],
      ['them', 3, 'Celtics three off the screen'],
      ['us', 2, 'Hart putback'],
      ['them', 2, 'Celtics dunk in transition'],
      ['us', 3, 'McBride pull-up three'],
    ] as const
    let i = 0
    const id = setInterval(() => {
      setG((prev) => {
        const [team, pts, text] = plays[i++ % plays.length]
        const [m, s] = prev.clock.split(':').map(Number)
        let total = m * 60 + s - 26
        let period = prev.period
        if (total <= 0) {
          total = 12 * 60
          period = Math.min(4, period + 1)
        }
        const clock = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
        const q = structuredClone(prev.quarters)
        const qi = period - 1
        q.us[qi] ??= 0
        q.them[qi] ??= 0
        q[team][qi] += pts
        const us = prev.us + (team === 'us' ? pts : 0)
        const them = prev.them + (team === 'them' ? pts : 0)
        const winProb = Math.max(5, Math.min(95, Math.round(50 + (us - them) * 2.6 + (period - 2) * (us - them))))
        return { ...prev, clock, period, us, them, quarters: q, winProb, plays: [{ t: clock, text, team }, ...prev.plays].slice(0, 12) }
      })
    }, 6000)
    return () => clearInterval(id)
  }, [])
  return g
}

type AppState = ReturnType<typeof useAppState>
const Ctx = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={useAppState()}>{children}</Ctx.Provider>
}

export const useApp = () => useContext(Ctx)!
