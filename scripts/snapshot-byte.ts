// The Byte's data: chip rental and token prices, service outages, exploited security holes and
// what engineers are discussing. Writes src/data/byte.json. Run by the scheduled GitHub build.
//   node scripts/snapshot-byte.ts      (behind a proxy add NODE_USE_ENV_PROXY=1)
// Needs no key. Optional: OPENROUTER_API_KEY, in case OpenRouter ever closes its model list to
// readers without one.
// A block that can't be read keeps its last good copy, with the date it was read.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import {
  CHIPS, CLOUDS, EMPTY_BYTE, logDay, parseChipWeeks, parseCloud, parseExploits, parseHN, parseLobsters, parseModels, parseOpenModels, parseStatus, priceMoves, SERVICES, statusFeed, tokenGauge, type ByteData,
} from '../src/data/byte.ts'

const OUT = process.env.OUT ?? new URL('../src/data/byte.json', import.meta.url).pathname
let last: ByteData = EMPTY_BYTE
try {
  if (existsSync(OUT)) last = { ...EMPTY_BYTE, ...(JSON.parse(readFileSync(OUT, 'utf8')) as Partial<ByteData>) }
} catch {
  /* unreadable: start fresh */
}
const UA = 'TheByte/0.1 (news reader)'
const get = async (url: string, ms = 20000, headers: Record<string, string> = {}) => {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json, application/rss+xml, text/csv, */*', ...headers }, signal: AbortSignal.timeout(ms) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.text()
}
const now = new Date()
const nowIso = now.toISOString()
/** The day in New York, which is the reader's day. */
const day = now.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
const report: string[] = []
/** Prices that change daily at most are read every few hours, to go easy on the people who publish them. */
const due = (readAt: string, hours: number) => !readAt || +now - +new Date(readAt) > hours * 3600e3
async function step<T>(name: string, fn: () => Promise<T>, fallback: T, say: (v: T) => string | number): Promise<T> {
  try {
    const v = await fn()
    report.push(`ok   ${name.padEnd(20)} ${say(v)}`)
    return v
  } catch (e) {
    report.push(`FAIL ${name.padEnd(20)} ${(e as Error).message} (kept last copy)`)
    return fallback
  }
}

const chips = async () => {
  if (!due(last.chips.readAt, 4)) return last.chips
  const { asOf, list } = parseChipWeeks(await get('https://getdeploying.com/dataset/gpu-prices/weekly.json', 40000))
  if (!list.length) throw new Error('no chips in the file')
  const daily = { ...last.chips.daily }
  for (const c of list) daily[c.slug] = logDay(daily[c.slug] ?? [], /^\d{4}-\d\d-\d\d/.test(asOf) ? asOf.slice(0, 10) : day, c.od)
  return { asOf, readAt: nowIso, list, daily }
}
const clouds = async () => {
  if (!due(last.clouds.readAt, 6)) return last.clouds
  const failed: string[] = []
  const list = (
    await Promise.all(
      CLOUDS.map(async ({ id }) => {
        try {
          return parseCloud(id, await get(`https://raw.githubusercontent.com/skypilot-org/skypilot-catalog/master/catalogs/v8/${id}/vms.csv`, 40000))
        } catch {
          failed.push(id)
          return last.clouds.list.filter((c) => c.cloud === id)
        }
      }),
    )
  ).flat()
  if (failed.length === CLOUDS.length || !list.length) throw new Error('no cloud could be read')
  if (failed.length) report.push(`note clouds kept from the last copy: ${failed.join(', ')}`)
  return { readAt: nowIso, list }
}
const models = async () => {
  if (!due(last.models.readAt, 1)) return last.models
  const key = process.env.OPENROUTER_API_KEY?.trim()
  const list = parseModels(await get('https://openrouter.ai/api/v1/models?sort=top-weekly&limit=500', 30000, key ? { Authorization: `Bearer ${key}` } : {}))
  if (list.length < 30) throw new Error(`only ${list.length} models in the list`)
  const moves = [...(last.models.list.length ? priceMoves(last.models.list, list, nowIso) : []), ...last.models.moves].filter((m) => +now - +new Date(m.t) < 60 * 864e5).slice(0, 80)
  return { readAt: nowIso, list, daily: logDay(last.models.daily, day, tokenGauge(list)), moves }
}
const open = async () => {
  if (!due(last.open.readAt, 2)) return last.open
  const list = parseOpenModels(await get('https://huggingface.co/api/models?sort=trendingScore&direction=-1&limit=20'))
  if (!list.length) throw new Error('empty')
  return { readAt: nowIso, list }
}
const exploits = async () => {
  // CISA's own copy on GitHub, which it keeps beside the one on its website.
  const x = parseExploits(await get('https://raw.githubusercontent.com/cisagov/kev-data/develop/known_exploited_vulnerabilities.json', 30000), now)
  if (!x.list.length) throw new Error('empty')
  return x
}
const status = async () => {
  const quiet: string[] = []
  const list = (
    await Promise.all(
      SERVICES.map(async (s) => {
        try {
          return [parseStatus(s, await get(statusFeed(s), 12000), now)]
        } catch (e) {
          quiet.push(`${s.id} ${(e as Error).message}`)
          // An old answer about an outage is worse than none: keep it for half an hour.
          return last.status.filter((x) => x.id === s.id && +now - +new Date(x.at) < 30 * 60e3)
        }
      }),
    )
  ).flat()
  if (quiet.length) report.push(`note status pages not read: ${quiet.join('; ')}`)
  return list
}
const talk = async () => {
  const [hn, lo] = await Promise.all([
    get('https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=40').then(parseHN).catch(() => null),
    get('https://lobste.rs/hottest.json').then(parseLobsters).catch(() => null),
  ])
  if (!hn && !lo) throw new Error('neither site answered')
  const list = [...(hn ?? last.talk.list.filter((t) => t.site === 'hn')), ...(lo ?? last.talk.list.filter((t) => t.site === 'lobsters'))]
  return { readAt: nowIso, list }
}

const [c, cl, m, o, st, ex, t] = await Promise.all([
  step('chip prices', chips, last.chips, (v) => `${v.list.length} of ${CHIPS.length} chips, H100 ${v.list.find((x) => x.slug === 'nvidia-h100')?.od ?? '?'}, as of ${v.asOf}`),
  step('cloud list prices', clouds, last.clouds, (v) => `${v.list.length} prices from ${new Set(v.list.map((x) => x.cloud)).size} clouds`),
  step('token prices', models, last.models, (v) => `${v.list.length} models, gauge ${v.daily.at(-1)?.[1] ?? '?'}, ${v.moves.length} price moves on file`),
  step('open models', open, last.open, (v) => v.list.length),
  step('service status', status, [], (v) => `${v.length} of ${SERVICES.length} pages, ${v.filter((x) => x.level !== 'ok').length} reporting something`),
  step('exploited holes', exploits, last.exploits, (v) => `${v.total} on the list, newest ${v.list[0]?.added}`),
  step('discussions', talk, last.talk, (v) => v.list.length),
])
const out: ByteData = { updatedAt: nowIso, report, chips: c, clouds: cl, models: m, open: o, status: st, exploits: ex, talk: t }
writeFileSync(OUT, JSON.stringify(out))
console.log(report.join('\n'))
