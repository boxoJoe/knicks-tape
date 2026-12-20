// Builds src/data/golf.json for GolfGrip: every tour's schedule with winners,
// live and recent leaderboards, the season points race for each tour, TGL and
// WTGL matches, and the Official World Golf Ranking. Runs in the GitHub Action
// every 20 minutes.
//   node scripts/snapshot-golf.ts      (Node 22.18+, behind a proxy add NODE_USE_ENV_PROXY=1)
// Finished events never change, so their results are kept in .cache/golf-results.json
// (restored between runs by actions/cache) and fetched only once.
// Each section falls back to the last good copy, so one bad fetch never blanks the app.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { parseLockups, recentList, REPLAY_CHANNELS, REPLAY_LIST, replayVideo, scoreboardTv } from '../src/data/golf-watch.ts'
import {
  EMPTY_GOLF,
  STROKE_TOURS,
  fetchLeaderboard,
  fetchMatches,
  fetchOwgr,
  fetchWomensRanking,
  parseCalendar,
  seasonTable,
  type Golf,
  type GolfEvent,
  type GolfPlayer,
  type ResultRow,
  type TeamMatch,
  type TourId,
} from '../src/data/golf.ts'

const OUT = process.env.OUT ?? new URL('../src/data/golf.json', import.meta.url).pathname
const CACHE = new URL('../.cache/golf-results.json', import.meta.url).pathname
const prev: Golf = existsSync(OUT) ? { ...EMPTY_GOLF, ...JSON.parse(readFileSync(OUT, 'utf8')) } : EMPTY_GOLF
type Cached = { tour: TourId; event: GolfEvent; results: ResultRow[] }
const cache: Record<string, Cached> = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {}

const UA = 'Mozilla/5.0 (compatible; GolfGrip/0.1; +https://github.com/boxojoe/knicks-tape)'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const get = async (url: string) => {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json, */*' }, signal: AbortSignal.timeout(20000) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return await r.text()
    } catch (e) {
      if (i >= 2) throw e
      await sleep(800 * (i + 1))
    }
  }
}
/** Run tasks a few at a time, politely. */
async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += n) {
    await Promise.all(items.slice(i, i + n).map(fn))
    await sleep(120)
  }
}
const report: string[] = []
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/golf'
const y = new Date().getUTCFullYear()
const compact = (b: GolfPlayer[]): ResultRow[] => b.map((p) => ({ id: p.id, name: p.name, flag: p.flag, pos: p.pos, points: p.points, earnings: p.earnings, out: p.out }))

// 1. Schedules: the current season (ESPN's default) and next year's, for every stroke-play tour and the Olympics.
// Where each current event airs (ESPN lists it on the scoreboard, not the calendar).
const tvById: Record<string, string> = {}
const events = new Map<string, GolfEvent>(prev.events.map((e) => [`${e.tour}:${e.id}`, e]))
const seasonIds: Partial<Record<TourId, string[]>> = {}
const seasonYear: Partial<Record<TourId, string>> = { ...prev.seasonYear }
for (const tour of [...STROKE_TOURS, 'mens-olympics-golf', 'womens-olympics-golf'] as TourId[]) {
  try {
    const oly = tour.includes('olympics')
    const raw = await get(`${SITE}/${tour}/scoreboard${oly ? '?dates=2024' : ''}`)
    const cur = parseCalendar(raw, tour)
    Object.assign(tvById, scoreboardTv(raw))
    seasonIds[tour] = cur.map((e) => e.id)
    seasonYear[tour] = (JSON.parse(raw) as { leagues?: { season?: { displayName?: string } }[] }).leagues?.[0]?.season?.displayName
    const next = oly ? [] : parseCalendar(await get(`${SITE}/${tour}/scoreboard?dates=${y + 1}`), tour).filter((e) => !cur.some((c) => c.id === e.id))
    for (const e of [...cur, ...next]) {
      const old = events.get(`${tour}:${e.id}`)
      events.set(`${tour}:${e.id}`, { ...old, ...e, ...(cache[e.id]?.event ?? {}), state: old?.state === 'post' || cache[e.id] ? 'post' : e.state })
    }
    report.push(`ok   ${tour.padEnd(20)} ${cur.length} events this season, ${next.length} more next year`)
  } catch (e) {
    report.push(`FAIL ${tour.padEnd(20)} schedule ${(e as Error).message} (kept last copy)`)
  }
}
// Keep only this season onward (plus the Olympics' last edition).
const keepFrom = new Date(Date.UTC(y - 1, 6, 1)).toISOString()
for (const [k, e] of events) if (e.end < keepFrom && !e.tour.includes('olympics')) events.delete(k)

// 2. Finished events: results once, from the cache after that.
const done = [...events.values()].filter((e) => new Date(e.end).getTime() + 86400e3 < Date.now() && !cache[e.id])
let fetched = 0
await pool(done, 6, async (e) => {
  try {
    const r = await fetchLeaderboard(get, e.tour, e.id)
    if (!r) return
    if (r.event.state !== 'post' && !r.event.canceled) return // not final yet (playoff Monday, weather)
    cache[e.id] = { tour: e.tour, event: { ...r.event, start: e.start, end: e.end }, results: compact(r.board) }
    events.set(`${e.tour}:${e.id}`, { ...e, ...r.event, start: e.start, end: e.end })
    fetched++
  } catch {
    /* next run */
  }
})
report.push(`ok   results      ${fetched} new finished events, ${Object.keys(cache).length} cached`)

// 3. Live, next and last leaderboards for each tour (always fresh).
const boards: Golf['boards'] = {}
for (const tour of STROKE_TOURS) {
  const list = [...events.values()].filter((e) => e.tour === tour && !e.canceled).sort((a, b) => a.start.localeCompare(b.start))
  const live = list.filter((e) => e.state === 'in')
  const next = list.find((e) => e.state === 'pre')
  const last = list.filter((e) => e.state === 'post').at(-1)
  for (const e of [...live, next, last].filter(Boolean) as GolfEvent[]) {
    try {
      const r = await fetchLeaderboard(get, tour, e.id)
      if (!r) continue
      boards[e.id] = r.board
      events.set(`${tour}:${e.id}`, { ...e, ...r.event, start: e.start, end: e.end })
    } catch (err) {
      if (prev.boards[e.id]) boards[e.id] = prev.boards[e.id]
      report.push(`FAIL board ${tour} ${e.name}: ${(err as Error).message}`)
    }
  }
}
report.push(`ok   boards       ${Object.keys(boards).length} leaderboards (${Object.values(boards).reduce((n, b) => n + b.length, 0)} players)`)

// 4. Season race per tour, from this season's finished events.
const season: Golf['season'] = { ...prev.season }
for (const tour of STROKE_TOURS) {
  const ids = seasonIds[tour]
  if (!ids) continue
  const results = ids.map((id) => cache[id]).filter((c) => c && c.tour === tour && !c.event.canceled && !/q-school|qualifying/i.test(c.event.name)).map((c) => c.results)
  if (results.length) season[tour] = seasonTable(results)
  report.push(`ok   season       ${tour}: ${results.length} events counted, ${season[tour]?.length ?? 0} players`)
}

// 5. TGL and WTGL: every match in the window around today.
let matches: TeamMatch[] = prev.matches
try {
  const d = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10).replace(/-/g, '')
  const all = (await Promise.all((['tgl', 'wtgl'] as const).map((t) => fetchMatches(get, t, d(-150), d(120)).catch(() => [] as TeamMatch[])))).flat()
  if (all.length) matches = all.sort((a, b) => a.date.localeCompare(b.date))
  report.push(`ok   tgl/wtgl     ${matches.filter((m) => m.tour === 'tgl').length} TGL, ${matches.filter((m) => m.tour === 'wtgl').length} WTGL matches`)
} catch (e) {
  report.push(`FAIL tgl/wtgl     ${(e as Error).message} (kept last copy)`)
}

// 6. World ranking.
let owgr = prev.owgr
let owgrAt = prev.owgrAt
try {
  const r = await fetchOwgr(get)
  if (r.length >= 50) {
    owgr = r
    owgrAt = new Date().toISOString()
  }
  report.push(`ok   owgr         ${r.length} players${r[0] ? `, No. 1 ${r[0].name}` : ''}`)
} catch (e) {
  report.push(`FAIL owgr         ${(e as Error).message} (kept last copy; the app falls back to the PGA Tour points list)`)
}

let wwgr = prev.wwgr ?? []
let wwgrAt = prev.wwgrAt
try {
  const r = await fetchWomensRanking(get)
  if (r.length >= 50) {
    wwgr = r.slice(0, 200)
    wwgrAt = new Date().toISOString()
  }
  report.push(`ok   women's rank ${r.length} players${r[0] ? `, No. 1 ${r[0].name}` : ''}`)
} catch (e) {
  report.push(`FAIL women's rank ${(e as Error).message} (kept last copy; the app falls back to the LPGA points list)`)
}

// 6. Full rounds and matches: playlists from the tours' and creators' YouTube channels.
let replays = prev.replays ?? []
try {
  const yt = (url: string) => fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Cookie: 'CONSENT=YES+1; SOCS=CAI', 'Accept-Language': 'en-US' }, signal: AbortSignal.timeout(20000) }).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
  const found: NonNullable<Golf['replays']> = []
  await pool(REPLAY_CHANNELS, 4, async (c) => {
    try {
      const lists = parseLockups(await yt(`https://www.youtube.com/@${c.handle}/playlists`)).filter((l) => /^PL[\w-]{16,}$/.test(l.id) && REPLAY_LIST.test(l.title) && recentList(l.title, y))
      for (const l of lists.slice(0, 4)) {
        const videos = parseLockups(await yt(`https://www.youtube.com/playlist?list=${l.id}`)).filter((v) => /^[\w-]{11}$/.test(v.id) && replayVideo(v.title)).slice(0, 24)
        if (videos.length) found.push({ list: l.id, title: l.title, sourceId: c.sourceId, videos })
      }
    } catch {
      /* keep going */
    }
  })
  if (found.length >= 3) replays = REPLAY_CHANNELS.flatMap((c) => found.filter((r) => r.sourceId === c.sourceId))
  report.push(`ok   replays      ${found.length} full-round playlists (${found.reduce((n, r) => n + r.videos.length, 0)} videos)`)
} catch (e) {
  report.push(`FAIL replays      ${(e as Error).message} (kept last copy)`)
}

for (const [k, e] of events) {
  const tv = tvById[e.id] || e.tv || prev.events.find((p) => p.id === e.id)?.tv
  if (tv) events.set(k, { ...e, tv })
}
const out: Golf = { updatedAt: new Date().toISOString(), events: [...events.values()].sort((a, b) => a.start.localeCompare(b.start)), boards, matches, season, seasonYear, owgr, owgrAt, wwgr, wwgrAt, replays }
writeFileSync(OUT, JSON.stringify(out))
mkdirSync(new URL('../.cache/', import.meta.url).pathname, { recursive: true })
writeFileSync(CACHE, JSON.stringify(cache))
console.log(report.join('\n'))
console.log(`golf.json: ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`)
