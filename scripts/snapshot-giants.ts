// Builds src/data/giants.json for Royal Blue (New York Giants): schedule and
// results, NFL standings by division, this week's NFL scoreboard, the next and
// last Giants games in full (injury report, odds, drives, box score), roster,
// depth chart, player leaders and all 32 teams' season stats for league ranks.
// Runs in the GitHub Action every 20 minutes.
//   node scripts/snapshot-giants.ts      (Node 22.18+, behind a proxy add NODE_USE_ENV_PROXY=1)
// Each section falls back to the last good copy, so one bad fetch never blanks the app.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { EMPTY_GIANTS, fetchGiants, myStanding, recordText, type Giants } from '../src/data/nfl.ts'

const OUT = process.env.OUT ?? new URL('../src/data/giants.json', import.meta.url).pathname
const UA = 'Mozilla/5.0 (compatible; RoyalBlue/0.1; +https://github.com/boxojoe/knicks-tape)'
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

// The copy that is live on the website fills in for anything ESPN turns away this run.
let prev: Giants | null = null
const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? '').split('/')
if (owner) {
  try {
    prev = JSON.parse(await get(`https://${owner.toLowerCase()}.github.io/${repo}/giants.json`))
  } catch {
    /* first deploy */
  }
}
if (!prev?.schedule?.length && existsSync(OUT)) prev = JSON.parse(readFileSync(OUT, 'utf8'))
prev = { ...EMPTY_GIANTS, ...(prev ?? {}) }

const report: string[] = []
const g = await fetchGiants(get, prev, (s) => report.push(s), true)
writeFileSync(OUT, JSON.stringify(g))
const me = myStanding(g)
console.log(report.join('\n'))
console.log(
  `giants: ${g.schedule.length} games, record ${me ? recordText(me) : '?'} (${me?.div} seed ${me?.seed}), ${g.standings.length} teams, ${g.week?.games.length ?? 0} games this week, ${g.roster.length} players, ${g.depth.length} depth units, ${g.injuries.length} injuries, ${g.league.length} team stat lines, ${Object.keys(g.games).length} game details`,
)
