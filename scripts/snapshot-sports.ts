// Fetches real scores, schedule, standings and stats and writes src/data/sports.json.
//   node scripts/snapshot-sports.ts   (behind a proxy add NODE_USE_ENV_PROXY=1)
import { readFileSync, writeFileSync } from 'node:fs'
import { fetchSports } from '../src/data/espn.ts'

const OUT = process.env.SPORTS_OUT ?? new URL('../src/data/sports.json', import.meta.url).pathname
const get = async (url: string) => {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; KnicksTape/0.1)', Accept: 'application/json,*/*' }, signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.text()
}
// The copy that is live right now fills in for any section ESPN turns away this run.
let prev = null
const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? '').split('/')
if (owner) {
  try {
    prev = JSON.parse(await get(`https://${owner.toLowerCase()}.github.io/${repo}/sports.json`))
  } catch {
    /* first deploy */
  }
}
prev ??= JSON.parse(readFileSync(OUT, 'utf8'))
let s
try {
  s = await fetchSports(get, console.log, prev)
} catch (e) {
  console.log(`sports fetch failed (${(e as Error).message}); keeping the last good copy`)
  writeFileSync(OUT, JSON.stringify(prev))
  process.exit(0)
}
writeFileSync(OUT, JSON.stringify(s))
const me = [...s.standings.east, ...s.standings.west].find((r) => r.team.id === '18')
console.log(`sports: ${s.schedule.length} games, ${s.players.length} players, ${s.league.length} teams, record ${me?.w}-${me?.l} seed ${me?.seed}, ${Object.keys(s.games).length} box scores, week ${s.week.map((d) => d.games.length).join("/")}`)
