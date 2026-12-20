// Builds src/data/nyy.json for The Pinstripe (the Yankees app): last season's
// results and postseason, next season's spring and regular-season calendar,
// MLB standings, the roster with every player's season and career stats,
// transactions, and the most recent game's box score. Runs in the GitHub
// Action every 20 minutes, straight from ESPN's public API.
//   node scripts/snapshot-nyy.ts      (Node 22.18+, behind a proxy add NODE_USE_ENV_PROXY=1)
// Each section falls back to the last good copy, so one bad fetch never blanks the app.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { API, EMPTY_NYY, byDate, compactDetail, fetchMoves, fetchPlayerStats, fetchSchedule, fetchStandings, fetchSummary, parseRoster, type MGame, type Yanks } from '../src/data/nyy.ts'

const OUT = process.env.OUT ?? new URL('../src/data/nyy.json', import.meta.url).pathname
const prev: Yanks = existsSync(OUT) ? { ...EMPTY_NYY, ...JSON.parse(readFileSync(OUT, 'utf8')) } : EMPTY_NYY
const UA = 'Mozilla/5.0 (compatible; ThePinstripe/0.1; +https://github.com/boxojoe/knicks-tape)'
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
async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += n) {
    await Promise.all(items.slice(i, i + n).map(fn))
    await sleep(100)
  }
}
const report: string[] = []
const y = new Date().getUTCFullYear()
const out: Yanks = { ...prev, updatedAt: new Date().toISOString() }

// 1. Schedules: three seasons around today, so January still shows last year and the year ahead.
const games = new Map<string, MGame>()
let teamInfo: { recordSummary?: string; standingSummary?: string } | null = null
for (const season of [y - 1, y, y + 1]) {
  for (const type of [1, 2, 3] as const) {
    try {
      const r = await fetchSchedule(get, season, type)
      for (const g of r.games) games.set(g.id, g)
      if (r.games.length) report.push(`ok   schedule ${season} ${type === 1 ? 'spring' : type === 3 ? 'post' : 'regular'}: ${r.games.length} games`)
      if (type === 2 && r.team && r.games.some((g) => g.state === 'post')) teamInfo = r.team
    } catch (e) {
      report.push(`FAIL schedule ${season}/${type}: ${(e as Error).message}`)
    }
  }
}
const finishedReg = [...games.values()].filter((g) => g.kind === 'reg' && g.state === 'post' && !g.postponed)
const statsSeason = finishedReg.length ? Math.max(...finishedReg.map((g) => seasonOf(g))) : prev.statsSeason || y - 1
function seasonOf(g: MGame) {
  // MLB seasons sit inside one calendar year (spring in Feb, World Series by early Nov).
  return new Date(g.date).getUTCFullYear()
}
if (games.size) {
  out.games = [...games.values()].filter((g) => seasonOf(g) >= statsSeason).sort(byDate)
  out.statsSeason = statsSeason
}
if (teamInfo) {
  out.record = teamInfo.recordSummary
  out.standing = teamInfo.standingSummary
}

// 2. Standings for that season.
try {
  const st = await fetchStandings(get, statsSeason)
  if (st.length) out.standings = st
  report.push(`ok   standings ${statsSeason}: ${st.length} divisions`)
} catch (e) {
  report.push(`FAIL standings: ${(e as Error).message}`)
}

// 3. Roster, then every player's season and career lines.
try {
  const roster = parseRoster(await get(`${API}/teams/nyy/roster`))
  let ok = 0
  await pool(roster, 6, async (p) => {
    try {
      Object.assign(p, await fetchPlayerStats(get, p.id, statsSeason))
      ok++
    } catch {
      const old = prev.roster.find((x) => x.id === p.id)
      if (old) Object.assign(p, { bat: old.bat, pit: old.pit, batCareer: old.batCareer, pitCareer: old.pitCareer, adv: old.adv, xpit: old.xpit })
    }
  })
  if (roster.length) out.roster = roster
  report.push(`ok   roster: ${roster.length} players, stats for ${ok}`)
} catch (e) {
  report.push(`FAIL roster: ${(e as Error).message}`)
}

// 4. Transactions.
try {
  const m = await fetchMoves(get)
  if (m.length) out.moves = m
  report.push(`ok   transactions: ${m.length}`)
} catch (e) {
  report.push(`FAIL transactions: ${(e as Error).message}`)
}

// 5. The most recent finished game, in full.
const last = out.games.filter((g) => g.state === 'post' && !g.postponed && g.us !== undefined).at(-1)
if (last && (prev.last?.id !== last.id || prev.last?.state !== 'post')) {
  try {
    out.last = compactDetail(await fetchSummary(get, last.id))
    report.push(`ok   last game ${last.id}: ${out.last.away.abbr} ${out.last.away.runs} @ ${out.last.home.abbr} ${out.last.home.runs}`)
  } catch (e) {
    report.push(`FAIL last game: ${(e as Error).message}`)
  }
}

// 6. Key dates on the calendar ahead.
const now = Date.now()
const ahead = out.games.filter((g) => new Date(g.date).getTime() > now)
const firstOf = (k: MGame['kind']) => ahead.filter((g) => g.kind === k).sort(byDate)[0]
const sp = firstOf('spring')
const od = firstOf('reg')
out.keyDates = [
  sp && { label: `Spring Training opener ${sp.home ? 'vs' : '@'} ${sp.opp.abbr}`, date: sp.date },
  od && { label: `Opening Day ${od.home ? 'vs' : '@'} ${od.opp.short}`, date: od.date },
  od && !od.home && { label: 'Home opener', date: ahead.filter((g) => g.kind === 'reg' && g.home).sort(byDate)[0]?.date },
].filter((x): x is { label: string; date: string } => !!x && !!x.date)

writeFileSync(OUT, JSON.stringify(out))
console.log(report.join('\n'))
console.log(`\nThe Pinstripe: ${out.games.length} games, ${out.roster.length} players, ${out.moves.length} moves (stats season ${out.statsSeason})`)
