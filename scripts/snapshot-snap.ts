// Builds src/data/snap.json for The Snap (the whole NFL): standings, this week's
// scoreboard, the season calendar, league leaders, the injury report, the
// league's transactions and all 32 teams' season stats (for league ranks).
// Runs in the GitHub Action on every site build.
//   node scripts/snapshot-snap.ts      (Node 22.18+, behind a proxy add NODE_USE_ENV_PROXY=1)
// Each section falls back to the last good copy, so one bad fetch never blanks the app.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { EMPTY_SNAP, fetchSnap, type SnapData } from '../src/data/snap.ts'

const OUT = process.env.OUT ?? new URL('../src/data/snap.json', import.meta.url).pathname
const UA = 'Mozilla/5.0 (compatible; TheSnap/0.1; +https://github.com/boxojoe/knicks-tape)'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const get = async (url: string) => {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json, */*' }, signal: AbortSignal.timeout(30000) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return await r.text()
    } catch (e) {
      if (i >= 2) throw e
      await sleep(800 * (i + 1))
    }
  }
}

// The copy that is live on the website fills in for anything ESPN turns away this run.
let prev: SnapData | null = null
const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? '').split('/')
if (owner) {
  try {
    prev = JSON.parse(await get(`https://${owner.toLowerCase()}.github.io/${repo}/snap.json`))
  } catch {
    /* first deploy */
  }
}
if (!prev?.standings?.length && existsSync(OUT)) {
  try {
    prev = JSON.parse(readFileSync(OUT, 'utf8'))
  } catch {
    prev = null
  }
}
prev = { ...EMPTY_SNAP, ...(prev ?? {}) }

const report: string[] = []
const s = await fetchSnap(get, prev, (x) => report.push(x), true)
if (!s.standings.length && !s.week) {
  console.error(report.join('\n'))
  throw new Error('nothing came back from ESPN')
}
writeFileSync(OUT, JSON.stringify(s))
console.log(report.join('\n'))
console.log(
  `snap: season ${s.season}, ${s.standings.length} teams in the standings, ${s.week?.label ?? 'no week'} with ${s.week?.games.length ?? 0} games, ${s.calendar.length} weeks, ${s.leaders.length} leader boards, ${s.league.length} team stat lines, ${Object.values(s.injuries).flat().length} injuries, ${s.moves.length} moves`,
)
