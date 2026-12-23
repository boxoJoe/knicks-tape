// Riptide's state: the reader's favorite stations and the one on screen, plus the
// hooks that keep tides, live readings and marine weather fresh while the app is
// open. Everything is fetched from NOAA by the device itself.
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { usePersistent } from '../lib/storage'
import {
  DAY, HOUR, fetchAlerts, fetchCurve, fetchFlow, fetchMarine, fetchMarks, fetchObs, fetchWind, loadCurrentStations, loadStations, nearest, savedTides, tides, YEAR_AHEAD,
  type Place, type Station, type TideTable,
} from './riptide'

export type Units = 'ft' | 'm'

export function useRiptideState(active: boolean) {
  const [stations, setStations] = useState<Station[]>([])
  const [stationsFailed, setFailed] = useState(false)
  // The first favorite opens with the app; without favorites, the last station looked at.
  const [favIds, setFavIds] = usePersistent<string[]>('rip.favs', [])
  const [last, setLast] = usePersistent<string>('rip.last', '')
  const [place, setPlace] = usePersistent<Place | null>('rip.place', null)
  const [units, setUnits] = usePersistent<Units>('rip.units', 'ft')
  const [picked, setPicked] = useState('')

  const loadList = useCallback(async () => {
    try {
      setStations(await loadStations())
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [])
  useEffect(() => {
    if (active) loadList()
  }, [active, loadList])

  const byId = useMemo(() => new Map(stations.map((s) => [s.id, s])), [stations])
  const id = picked || favIds.find((f) => byId.has(f)) || last
  const station = byId.get(id) ?? null
  const favs = useMemo(() => favIds.map((f) => byId.get(f)).filter((s): s is Station => !!s), [favIds, byId])

  return {
    rip: {
      stations,
      stationsFailed,
      byId,
      station,
      favs,
      isFav: (sid: string) => favIds.includes(sid),
      place,
      setPlace,
      units,
      setUnits,
      pick: (s: Station) => {
        setPicked(s.id)
        setLast(s.id)
      },
      toggleFav: (sid: string) => setFavIds((cur) => (cur.includes(sid) ? cur.filter((x) => x !== sid) : [...cur, sid])),
      moveFav: (sid: string, by: -1 | 1) =>
        setFavIds((cur) => {
          const i = cur.indexOf(sid)
          const j = i + by
          if (i < 0 || j < 0 || j >= cur.length) return cur
          const next = [...cur]
          ;[next[i], next[j]] = [next[j], next[i]]
          return next
        }),
    },
    refreshRiptide: async () => {
      if (!stations.length) await loadList()
      await refreshAll()
    },
  }
}

// ---------- a small shared cache with timed refresh ----------

export interface Loaded<T> { data: T | null; error: string | null; at: number }
interface Entry { data: unknown; error: string | null; at: number; tried: number; job: Promise<void> | null; subs: Set<() => void>; make: () => Promise<unknown> }
const entries = new Map<string, Entry>()

const run = (e: Entry): Promise<void> =>
  (e.job ??= e
    .make()
    .then((d) => {
      e.data = d
      e.error = null
      e.at = Date.now()
    })
    .catch((x: unknown) => {
      const m = x instanceof Error ? x.message : ''
      e.error = !navigator.onLine ? 'You’re offline.' : x instanceof TypeError || (x as Error)?.name === 'TimeoutError' || /^HTTP|Failed to fetch|JSON/i.test(m) ? 'No answer from the weather service. Trying again shortly.' : m
    })
    .finally(() => {
      e.tried = Date.now()
      e.job = null
      e.subs.forEach((f) => f())
    }))
/** Reload everything on screen (pull to refresh). */
export const refreshAll = () => Promise.all([...entries.values()].filter((e) => e.subs.size).map(run))

/** Data under `key`, reloaded every `every` ms while the app is in front. The last good copy stays through a failure. */
export function useLive<T>(key: string | null, make: () => Promise<T>, every: number): Loaded<T> {
  const [, bump] = useReducer((n: number) => n + 1, 0)
  const maker = useRef(make)
  maker.current = make
  useEffect(() => {
    if (!key) return
    let e = entries.get(key)
    if (!e) entries.set(key, (e = { data: null, error: null, at: 0, tried: 0, job: null, subs: new Set(), make: maker.current }))
    const entry = e
    entry.make = maker.current
    entry.subs.add(bump)
    const tick = () => {
      if (document.visibilityState !== 'visible') return
      // a failed load is tried again after 30 seconds, not a whole cycle later
      const wait = entry.error ? Math.min(every, 30e3) : every
      if (Date.now() - entry.tried >= wait - 500) run(entry)
    }
    tick()
    const id = setInterval(tick, Math.min(every, 30e3))
    document.addEventListener('visibilitychange', tick)
    return () => {
      entry.subs.delete(bump)
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [key, every])
  const e = key ? entries.get(key) : undefined
  return { data: (e?.data as T) ?? null, error: e?.error ?? null, at: e?.at ?? 0 }
}

/** The moment, ticking. */
export function useNow(every = 20e3) {
  const [t, set] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => set(Date.now()), every)
    const on = () => document.visibilityState === 'visible' && set(Date.now())
    document.addEventListener('visibilitychange', on)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', on)
    }
  }, [every])
  return t
}

/** Highs and lows: the saved copy at once, five weeks from NOAA next, then the whole year behind it. */
export function useTides(s: Station | null, long = true): { table: TideTable | null; error: string | null; year: boolean } {
  const [table, setTable] = useState<{ id: string; t: TideTable } | null>(null)
  const [error, setError] = useState<{ id: string; m: string } | null>(null)
  const [again, retry] = useReducer((n: number) => n + 1, 0)
  const id = s?.id
  useEffect(() => {
    if (!id) return
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const put = (t: TideTable | null) => alive && t && (setTable({ id, t }), setError(null))
    ;(async () => {
      try {
        put(await savedTides(id))
        put(await tides(id, 32))
        if (long) put(await tides(id, YEAR_AHEAD - 40))
      } catch (e) {
        if (!alive) return
        const m = (e as Error).message
        setError({ id, m: /fetch|network|HTTP|load failed|timed? ?out/i.test(m) ? 'Could not reach NOAA. Check your signal; Riptide keeps trying.' : m })
        timer = setTimeout(retry, 30e3)
      }
    })()
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [id, long, again])
  const t = table && table.id === id ? table.t : null
  return { table: t, error: error && error.id === id ? error.m : null, year: !!t && t.to > Date.now() + (YEAR_AHEAD - 45) * DAY }
}

const today = () => Math.floor(Date.now() / DAY) * DAY
export const useCurve = (s: Station | null) => useLive(s?.harmonic ? `curve:${s.id}:${today()}` : null, () => fetchCurve(s!.id, today() - 2 * DAY, today() + 8 * DAY), 12 * HOUR)
/** Gauge readings, every six minutes at NOAA's end; asked for every two. */
export const useWater = (s: Station | null) => useLive(s?.live ? `water:${s.id}` : null, () => fetchObs(s!.id, 'water_level', 50), 2 * 60e3)
export const useMarks = (s: Station | null) => useLive(s?.live || s?.harmonic ? `marks:${s.id}` : null, () => fetchMarks(s!.id), DAY)
export const useMarine = (s: Station | null) => useLive(s ? `marine:${s.id}` : null, () => fetchMarine(s!), 20 * 60e3)
export const useAlerts = (s: Station | null) => useLive(s ? `alerts:${s.id}` : null, () => fetchAlerts(s!), 3 * 60e3)

/** The nearest station with a given sensor, itself included, within reach. */
export function useSensor(s: Station | null, stations: Station[], which: 'wind' | 'waterTemp' | 'pressure' | 'live', reach: number) {
  return useMemo(() => {
    if (!s) return null
    if (s[which]) return { s, mi: 0 }
    const n = nearest(stations.filter((x) => x[which]), s, 1)[0]
    return n && n.mi <= reach ? n : null
  }, [s, stations, which, reach])
}
export const useWind = (s: Station | null | undefined) => useLive(s ? `wind:${s.id}` : null, () => fetchWind(s!.id, 48), 4 * 60e3)
export const useReading = (s: Station | null | undefined, product: 'air_temperature' | 'water_temperature' | 'air_pressure') => useLive(s ? `${product}:${s.id}` : null, () => fetchObs(s!.id, product, 48), 6 * 60e3)
export const useCurrentStations = () => useLive('currents', loadCurrentStations, DAY)
export const useFlow = (id: string | null) => useLive(id ? `flow:${id}:${today()}` : null, () => fetchFlow(id!, 4), 12 * HOUR)
