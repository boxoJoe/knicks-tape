// The Handle's data: the league file (src/data/nba.json: standings, leaders, all 30 teams'
// numbers, scores from three days back to a week ahead, the injury report) and the teams
// file (src/data/nba-teams.json: every team's schedule, roster and season stats).
//   node scripts/snapshot-nba.ts   (behind a proxy add NODE_USE_ENV_PROXY=1)
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fetchNba, fetchNbaTeams, type Nba, type NbaTeams } from '../src/data/nba.ts'

const OUT = new URL('../src/data/nba.json', import.meta.url).pathname
const TEAMS_OUT = new URL('../src/data/nba-teams.json', import.meta.url).pathname
const get = async (url: string) => {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; KnicksTape/0.1)', Accept: 'application/json,*/*' }, signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.text()
}
// restore-last.ts has already put the website's current copies here, so these are the last good ones.
const read = <T,>(p: string): T | null => {
  try {
    return existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as T) : null
  } catch {
    return null
  }
}
const prev = read<Nba>(OUT)
const prevTeams = read<NbaTeams>(TEAMS_OUT)

const nba = await fetchNba(get, console.log, prev?.updatedAt ? prev : null)
writeFileSync(OUT, JSON.stringify(nba))
const games = nba.days.reduce((n, d) => n + d.games.length, 0)
console.log(`nba.json: ${nba.standings.east.length + nba.standings.west.length} teams in standings, ${nba.league.length} team stat lines, ${games} games over ${nba.days.length} days, ${nba.injuries.length} injuries, ${(JSON.stringify(nba).length / 1024).toFixed(0)} KB`)

const teams = await fetchNbaTeams(get, console.log, prevTeams?.updatedAt ? prevTeams : null)
writeFileSync(TEAMS_OUT, JSON.stringify(teams))
console.log(`nba-teams.json: ${teams.games.length} games, ${teams.players.length} players, ${Object.keys(teams.coaches).length} coaches, ${(JSON.stringify(teams).length / 1024).toFixed(0)} KB`)
