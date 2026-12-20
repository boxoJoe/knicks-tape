// Builds src/data/giants.json for Royal Blue (New York Giants): schedule and
// results, NFL standings by division, this week's NFL scoreboard, the next and
// last Giants games in full (injury report, odds, drives, box score), roster,
// depth chart, player leaders and all 32 teams' season stats for league ranks.
// Runs in the GitHub Action every 20 minutes.
//   node scripts/snapshot-giants.ts      (Node 22.18+, behind a proxy add NODE_USE_ENV_PROXY=1)
// Each section falls back to the last good copy, so one bad fetch never blanks the app.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { EMPTY_GIANTS, fetchGiants, myStanding, parseCapSpace, parsePodcast, recordText, type Giants, type Podcast } from '../src/data/nfl.ts'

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

// Cap space from Over The Cap (ESPN's free API has salaries but no cap numbers).
g.cap = prev.cap
try {
  const cap = parseCapSpace(await get('https://overthecap.com/salary-cap-space'))
  if (cap) {
    g.cap = cap
    report.push(`ok   cap space    ${(cap.space / 1e6).toFixed(1)}M this season${cap.next !== undefined ? `, ${(cap.next / 1e6).toFixed(1)}M next` : ''}`)
  } else {
    const html = await get('https://overthecap.com/salary-cap-space')
    const i = html.search(/<tr[^>]*>(?:(?!<\/tr>)[\s\S])*?new-york-giants/i)
    report.push(`FAIL cap space    table not recognised (kept last copy); page ${html.length} bytes, near the Giants row: ${i < 0 ? 'no Giants link' : JSON.stringify(html.slice(Math.max(0, i - 120), i + 420))}`)
  }
} catch (e) {
  report.push(`FAIL cap space    ${(e as Error).message} (kept last copy)`)
}

// Podcasts: find each show's feed once through Apple's podcast directory, then read its newest episodes.
const SHOWS: { id: string; term: string; name: RegExp; link: string }[] = [
  { id: 'huddle', term: 'Giants Huddle', name: /^giants huddle/i, link: 'https://www.giants.com/podcasts/' },
  { id: 'bbv', term: 'Big Blue View New York Giants', name: /big blue view/i, link: 'https://www.bigblueview.com/pages/podcasts' },
  { id: 'talkin', term: "Talkin' Giants", name: /talkin.? giants/i, link: 'https://www.youtube.com/@TalkinGiants' },
  { id: 'lockedon', term: 'Locked On Giants', name: /locked on giants/i, link: 'https://www.youtube.com/@LockedOnGiantsNFL' },
  { id: 'bbkl', term: 'Big Blue Kickoff Live', name: /big blue kickoff/i, link: 'https://www.giants.com/podcasts/' },
]
const pods: Podcast[] = []
for (const sh of SHOWS) {
  const old = prev.podcasts?.find((p) => p.id === sh.id)
  try {
    // A remembered feed is only reused while its name still fits the show.
    let feed = old?.feed && sh.name.test(old.show) ? old.feed : undefined
    let show = feed ? old?.show : undefined
    if (!feed) {
      const r = JSON.parse(await get(`https://itunes.apple.com/search?media=podcast&entity=podcast&limit=25&term=${encodeURIComponent(sh.term)}`))
      const hit = (r.results ?? []).find((x: { collectionName?: string; feedUrl?: string }) => sh.name.test(x.collectionName ?? '') && x.feedUrl)
      feed = hit?.feedUrl
      show = hit?.collectionName
    }
    if (!feed) throw new Error('show not found in the directory')
    const episodes = parsePodcast(await get(feed))
    if (!episodes.length) throw new Error('no playable episodes in the feed')
    pods.push({ id: sh.id, show: show ?? sh.term, link: sh.link, feed, episodes })
    report.push(`ok   podcast ${sh.id.padEnd(9)} ${episodes.length} episodes (${show})`)
  } catch (e) {
    if (old && sh.name.test(old.show)) pods.push(old)
    report.push(`FAIL podcast ${sh.id.padEnd(9)} ${(e as Error).message}${old ? ' (kept last copy)' : ''}`)
  }
}
g.podcasts = pods

writeFileSync(OUT, JSON.stringify(g))
const me = myStanding(g)
console.log(report.join('\n'))
console.log(
  `giants: ${g.schedule.length} games, record ${me ? recordText(me) : '?'} (${me?.div} seed ${me?.seed}), ${g.standings.length} teams, ${g.week?.games.length ?? 0} games this week, ${g.roster.length} players, ${g.depth.length} depth units, ${g.injuries.length} injuries, ${g.league.length} team stat lines, ${Object.keys(g.games).length} game details`,
)
