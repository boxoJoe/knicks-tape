// Builds src/data/ufc.json for UFCTape: every upcoming event with its full card,
// recent results, fighter profiles for the upcoming cards, and the official
// rankings from ufc.com. Runs in the GitHub Action every 20 minutes.
//   node scripts/snapshot-ufc.ts      (Node 22.18+, behind a proxy add NODE_USE_ENV_PROXY=1)
// Each section falls back to the last good copy, so one bad fetch never blanks the app.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fetchFighter, fetchYear, parseUfcRankings, type Fighter, type Ufc, type UfcEvent } from '../src/data/ufc.ts'

const OUT = process.env.OUT ?? new URL('../src/data/ufc.json', import.meta.url).pathname
const prev: Ufc = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { updatedAt: '', events: [], fighters: {}, rankings: [] }
const UA = 'Mozilla/5.0 (compatible; UFCTape/0.1; +https://github.com/boxojoe/knicks-tape)'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const get = async (url: string) => {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json, text/html, */*' }, signal: AbortSignal.timeout(20000) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return await r.text()
    } catch (e) {
      if (i >= 2) throw e
      await sleep(800 * (i + 1))
    }
  }
}
const report: string[] = []

// Events: this year and next, so results and the whole upcoming calendar are covered.
let events: UfcEvent[] = prev.events
try {
  const y = new Date().getUTCFullYear()
  const all = (await Promise.all([fetchYear(get, y - 1).catch(() => []), fetchYear(get, y), fetchYear(get, y + 1)])).flat()
  const byId = new Map(all.map((e) => [e.id, e]))
  const list = [...byId.values()].sort((a, b) => a.date.localeCompare(b.date))
  const past = list.filter((e) => e.state === 'post').slice(-24)
  const rest = list.filter((e) => e.state !== 'post')
  if (past.length + rest.length) events = [...past, ...rest]
  report.push(`ok   events       ${past.length} with results, ${rest.length} upcoming`)
} catch (e) {
  report.push(`FAIL events       ${(e as Error).message} (kept last good copy)`)
}

// Fighter profiles for everyone on the next cards and the last two cards.
const upcoming = events.filter((e) => e.state !== 'post')
const wanted = new Set([...upcoming.slice(0, 6), ...events.filter((e) => e.state === 'post').slice(-2)].flatMap((e) => e.bouts.flatMap((b) => [b.a.id, b.b.id])))
const fighters: Record<string, Fighter> = {}
for (const id of wanted) if (prev.fighters[id]) fighters[id] = prev.fighters[id]
let got = 0
let bad = 0
const ids = [...wanted]
for (let i = 0; i < ids.length; i += 6) {
  await Promise.all(
    ids.slice(i, i + 6).map(async (id) => {
      try {
        fighters[id] = await fetchFighter(get, id)
        got++
      } catch {
        bad++
      }
    }),
  )
  await sleep(150)
}
report.push(`ok   fighters     ${got} profiles${bad ? `, ${bad} failed (kept last copy)` : ''}`)

// Official rankings.
let rankings = prev.rankings
let rankingsAt = prev.rankingsAt
try {
  const r = parseUfcRankings(await get('https://www.ufc.com/rankings'))
  if (r.length >= 8) {
    rankings = r
    rankingsAt = new Date().toISOString()
    report.push(`ok   rankings     ${r.length} lists, ${r.filter((d) => d.champion).length} champions: ${r.map((d) => `${d.name} (${d.ranks.length})`).join('; ')}`)
  } else report.push(`FAIL rankings     page layout not recognised (${r.length} lists); kept last copy`)
} catch (e) {
  report.push(`FAIL rankings     ${(e as Error).message} (kept last good copy)`)
}

const out: Ufc = { updatedAt: new Date().toISOString(), events, fighters, rankings, rankingsAt }
writeFileSync(OUT, JSON.stringify(out))
console.log(report.join('\n'))
