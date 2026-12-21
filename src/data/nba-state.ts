// The Handle's live data. Starts from the bundled nba.json (loaded only when the
// app is opened), then the device cache, then the website's scheduled rebuild
// (nba.json + nba-teams.json), then ESPN's API directly:
//   - tonight's scoreboard every 20 seconds while a game is on (every 2 minutes otherwise),
//   - the whole league file every 10 minutes,
//   - a team's schedule and roster straight from ESPN when it is picked, so a picked team is always current.
// Gamecasts poll their own game (see useGameCast).
import { Capacitor } from '@capacitor/core'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { etDate, fetchDay, fetchGameCast, fetchNba, fetchNbaTeams, fetchTeamPlayers, fetchTeamSchedule, slimFromScore, type GameCast, type Nba, type NbaTeams, type ScoreDay, type SlimGame } from './nba'
import { load, save, usePersistent } from '../lib/storage'
import type { Video } from './types'
import { nbaTeam } from './nba-teams'

const offline = import.meta.env.MODE === 'preview'
const onWeb = !Capacitor.isNativePlatform() && !import.meta.env.DEV
const apiGet = async (url: string) => {
  const r = await fetch(url, { cache: 'no-store' })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.text()
}
const site = (f: string) => `${new URL('./', location.href)}${f}?t=${Date.now()}`
const siteJson = async <T,>(f: string): Promise<T | null> => {
  if (!onWeb || offline) return null
  try {
    const r = await fetch(site(f), { cache: 'no-store' })
    return r.ok ? ((await r.json()) as T) : null
  } catch {
    return null
  }
}

export const EMPTY_NBA: Nba = { updatedAt: '', season: '', standings: { east: [], west: [] }, leaders: {}, league: [], days: [], injuries: [] }
export const EMPTY_TEAMS: NbaTeams = { updatedAt: '', games: [], players: [], coaches: {} }

const putDay = (n: Nba, d: ScoreDay): Nba => ({ ...n, days: n.days.some((x) => x.date === d.date) ? n.days.map((x) => (x.date === d.date ? d : x)) : [...n.days, d].sort((a, b) => a.date.localeCompare(b.date)) })
const anyLive = (d?: ScoreDay, now = Date.now()) => !!d?.games.some((g) => g.state === 'in' || (g.state === 'pre' && Math.abs(new Date(g.tipoff).getTime() - now) < 30 * 60e3))

export function useNbaState(active: boolean) {
  const [nba, setNba] = useState<Nba>(EMPTY_NBA)
  const [nbaTeams, setTeams] = useState<NbaTeams>(EMPTY_TEAMS)
  // The reader's teams. Empty = the whole league.
  const [nbaPicked, setNbaPicked] = usePersistent<string[]>('nba.teams', [])
  const [scoresAt, setScoresAt] = useState(0)
  // The game the gamecast shows (set by tapping a game anywhere in the app).
  const [nbaGameId, setNbaGameId] = usePersistent<string | null>('nba.game', null)
  const latest = useRef(nba)
  latest.current = nba
  const latestTeams = useRef(nbaTeams)
  latestTeams.current = nbaTeams
  const busy = useRef(false)
  const liveDays = useRef(new Map<string, { at: number; day: ScoreDay }>())

  const refresh = useCallback(async () => {
    if (busy.current || offline) return
    busy.current = true
    try {
      let base = latest.current
      const built = await siteJson<Nba>('nba.json')
      if (built?.updatedAt && built.updatedAt > base.updatedAt) base = built
      // The website's rebuild is at most a few minutes old; the app and the dev server read ESPN themselves.
      const next = onWeb ? base : await fetchNba(apiGet, undefined, base.updatedAt ? base : null).catch(() => base)
      // days polled live in the last few minutes are newer than any file
      const polled = [...liveDays.current.values()].filter((x) => Date.now() - x.at < 5 * 60e3).map((x) => x.day)
      setNba((cur) => (next.updatedAt >= cur.updatedAt ? polled.reduce(putDay, next) : cur))
      save('nba.cache', next)
      const t = await siteJson<NbaTeams>('nba-teams.json')
      if (t?.games?.length && t.updatedAt > latestTeams.current.updatedAt) {
        setTeams(t)
        save('nba.teamsCache', t)
      } else if (!onWeb && (!latestTeams.current.games.length || Date.now() - new Date(latestTeams.current.updatedAt || 0).getTime() > 3600e3)) {
        const fresh = await fetchNbaTeams(apiGet, undefined, latestTeams.current.games.length ? latestTeams.current : null).catch(() => null)
        if (fresh?.games.length) {
          setTeams(fresh)
          save('nba.teamsCache', fresh)
        }
      }
    } finally {
      busy.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // First paint: bundled copy, then the device cache, then the network.
  useEffect(() => {
    if (!active) return
    let alive = true
    ;(async () => {
      const bundled = { ...EMPTY_NBA, ...((await import('./nba.json')).default as unknown as Nba) }
      const cached = await load<Nba | null>('nba.cache', null)
      const cachedTeams = await load<NbaTeams | null>('nba.teamsCache', null)
      if (!alive) return
      const best = cached && cached.updatedAt > bundled.updatedAt ? cached : bundled
      setNba((cur) => (cur.updatedAt > best.updatedAt ? cur : best))
      latest.current = best
      if (cachedTeams?.games?.length) {
        setTeams((cur) => (cur.updatedAt > cachedTeams.updatedAt ? cur : cachedTeams))
        latestTeams.current = cachedTeams
      }
      refresh()
    })()
    const id = setInterval(refresh, 10 * 60e3)
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [active, refresh])

  // Tonight's scores straight from ESPN: every 20 seconds while a game is on.
  // Before 6 AM Eastern last night's late games are still "today" for fans, so that day is polled too.
  useEffect(() => {
    if (!active || offline) return
    let stop = false
    let timer: ReturnType<typeof setTimeout>
    const tick = async () => {
      if (document.visibilityState === 'visible') {
        const days = [etDate(0)]
        const hourEt = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hour12: false }).format(new Date()))
        if (hourEt < 6) days.push(etDate(-1))
        const got = await Promise.all(days.map((d) => fetchDay(apiGet, d).catch(() => null)))
        if (stop) return
        const ok = got.filter(Boolean) as ScoreDay[]
        if (ok.length) {
          for (const d of ok) liveDays.current.set(d.date, { at: Date.now(), day: d })
          setNba((cur) => ok.reduce(putDay, cur))
          setScoresAt(Date.now())
        }
      }
      if (stop) return
      const live = latest.current.days.some((d) => anyLive(d))
      timer = setTimeout(tick, live ? 20e3 : 120e3)
    }
    tick()
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      clearTimeout(timer)
      tick()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stop = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [active])

  // A picked team: its schedule and roster straight from ESPN (the teams file can be a few hours old).
  const pickKey = nbaPicked.join(',')
  useEffect(() => {
    if (!active || offline || !pickKey) return
    let stop = false
    ;(async () => {
      for (const id of pickKey.split(',').slice(0, 6)) {
        const [sched, roster] = await Promise.all([fetchTeamSchedule(apiGet, id).catch(() => null), fetchTeamPlayers(apiGet, id).catch(() => null)])
        if (stop) return
        setTeams((cur) => {
          let games = cur.games
          if (sched?.length) {
            const byId = new Map(games.map((g) => [g.id, g]))
            for (const g of sched) byId.set(g.id, g)
            games = [...byId.values()].sort((a, b) => a.t.localeCompare(b.t))
          }
          const players = roster?.players.length ? [...cur.players.filter((p) => p.team !== id), ...roster.players] : cur.players
          const coaches = roster?.coach ? { ...cur.coaches, [id]: roster.coach } : cur.coaches
          return { ...cur, games, players, coaches }
        })
      }
    })()
    return () => {
      stop = true
    }
  }, [active, pickKey])

  // The season schedule, with tonight's scores laid over it.
  const nbaGames = useMemo(() => {
    const live = new Map<string, SlimGame>()
    for (const d of nba.days) for (const g of d.games) live.set(g.id, slimFromScore(g))
    const out = nbaTeams.games.map((g) => {
      const l = live.get(g.id)
      return l ? { ...g, as: l.as, hs: l.hs, st: l.st, d: l.d, tv: l.tv || g.tv } : g
    })
    const have = new Set(out.map((g) => g.id))
    for (const g of live.values()) if (!have.has(g.id)) out.push(g)
    return out.sort((a, b) => a.t.localeCompare(b.t))
  }, [nba.days, nbaTeams.games])

  return {
    nba,
    nbaTeams,
    nbaGames,
    nbaPicked,
    setNbaPicked,
    toggleNbaTeam: (id: string) => setNbaPicked(nbaPicked.includes(id) ? nbaPicked.filter((x) => x !== id) : [...nbaPicked, id]),
    nbaScoresAt: scoresAt,
    nbaGameId,
    setNbaGameId,
    refreshNba: refresh,
  }
}

// ---------- one game ----------
const castCache = new Map<string, { at: number; cast: GameCast }>()

/** A game's gamecast: polled every 15 seconds while it is on, read once when it is over or not started. */
export function useGameCast(id: string | null) {
  const [cast, setCast] = useState<GameCast | null>(() => (id ? castCache.get(id)?.cast ?? null : null))
  const [at, setAt] = useState(() => (id ? castCache.get(id)?.at ?? 0 : 0))
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setCast(id ? castCache.get(id)?.cast ?? null : null)
    setAt(id ? castCache.get(id)?.at ?? 0 : 0)
    setFailed(false)
    if (!id || offline) return
    let stop = false
    let timer: ReturnType<typeof setTimeout>
    const tick = async () => {
      const c = castCache.get(id)
      const fresh = c && (c.cast.state === 'post' ? Date.now() - c.at < 10 * 60e3 : Date.now() - c.at < 12e3)
      if (!fresh && document.visibilityState === 'visible') {
        try {
          const g = await fetchGameCast(apiGet, id)
          if (stop) return
          castCache.set(id, { at: Date.now(), cast: g })
          setCast(g)
          setAt(Date.now())
          setFailed(false)
        } catch {
          if (!stop) setFailed(true)
        }
      }
      if (stop) return
      const st = castCache.get(id)?.cast
      // pre-game: check every minute (lineups, injuries); live: 15 s; final: done
      if (st?.state !== 'post') timer = setTimeout(tick, st?.state === 'in' ? 15e3 : 60e3)
    }
    tick()
    return () => {
      stop = true
      clearTimeout(timer)
    }
  }, [id])
  return { cast, at, failed }
}

// ---------- team videos when the scheduled build couldn't read a channel ----------
const YT_KEY = ((import.meta as { env?: Record<string, string | undefined> }).env ?? {}).VITE_YOUTUBE_API_KEY || ''
const vidCache = new Map<string, { at: number; videos: Video[] }>()

/**
 * YouTube's channel feeds often refuse cloud servers, so a team channel can come
 * back empty from the scheduled build. For picked teams with no videos on file,
 * the app asks YouTube itself (1 unit of the free daily quota per channel, at most
 * once every 30 minutes per channel on this device).
 */
export function useTeamVideos(teamIds: string[], have: Video[]) {
  const [extra, setExtra] = useState<Video[]>([])
  const key = teamIds.join(',')
  const haveKey = have.length
  useEffect(() => {
    if (!YT_KEY || offline || !key) return
    let stop = false
    const missing = key.split(',').filter((id) => !have.some((v) => v.sourceId === `nba-v-${nbaTeam(id)?.abbr.toLowerCase()}`)).slice(0, 4)
    ;(async () => {
      const out: Video[] = []
      for (const id of missing) {
        const t = nbaTeam(id)
        if (!t) continue
        const c = vidCache.get(id)
        if (c && Date.now() - c.at < 30 * 60e3) {
          out.push(...c.videos)
          continue
        }
        try {
          const r = await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=8&playlistId=UU${t.yt.slice(2)}&key=${YT_KEY}`)
          if (!r.ok) continue
          const j = (await r.json()) as { items: { snippet: { title: string; description: string; publishedAt: string; resourceId: { videoId: string }; thumbnails?: { high?: { url: string } } } }[] }
          const videos = j.items.map((i) => ({
            id: `yt-${i.snippet.resourceId.videoId}`,
            sourceId: `nba-v-${t.abbr.toLowerCase()}`,
            title: i.snippet.title,
            description: i.snippet.description.split('\n')[0].slice(0, 280),
            url: `https://www.youtube.com/watch?v=${i.snippet.resourceId.videoId}`,
            publishedAt: i.snippet.publishedAt,
            thumb: i.snippet.thumbnails?.high?.url ?? `https://i.ytimg.com/vi/${i.snippet.resourceId.videoId}/hqdefault.jpg`,
          }))
          vidCache.set(id, { at: Date.now(), videos })
          out.push(...videos)
        } catch {
          /* leave it */
        }
      }
      if (!stop) setExtra(out)
    })()
    return () => {
      stop = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, haveKey])
  return extra
}
