// Fetches every feed once and writes src/data/snapshot.json, which the static
// preview (and the app's very first launch offline) shows until live feeds load.
//   node scripts/snapshot-feeds.ts            (Node 22.18+, behind a proxy add NODE_USE_ENV_PROXY=1)
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { open as unseal, seal, type FullText } from '../src/data/vault.ts'
import { dropVault, openOld, writeVault } from './vault-files.ts'
import { fetchSource } from '../src/data/adapters.ts'
import { BLUESKY as KNICKS_BLUESKY, SOURCES as KNICKS_SOURCES } from '../src/data/sources.ts'
import { UFC_BLUESKY, UFC_SOURCES } from '../src/data/ufc-sources.ts'
import { GOLF_BLUESKY, GOLF_SOURCES } from '../src/data/golf-sources.ts'
import { GIANTS_BLUESKY, GIANTS_SOURCES } from '../src/data/giants-sources.ts'
import { NYY_BLUESKY, NYY_SOURCES } from '../src/data/nyy-sources.ts'
import { REGISTER_BLUESKY, REGISTER_SOURCES } from '../src/data/register-sources.ts'
import { STRIP_BLUESKY, STRIP_SOURCES } from '../src/data/strip-sources.ts'
import { CURRENTS_BLUESKY, CURRENTS_SOURCES } from '../src/data/currents-sources.ts'
import { SNAP_BLUESKY, SNAP_SOURCES } from '../src/data/snap-sources.ts'
import { NBA_BLUESKY, NBA_SOURCES } from '../src/data/nba-sources.ts'
import { BYTE_BLUESKY, BYTE_SOURCES } from '../src/data/byte-sources.ts'
import { fetchAuthorPosts, fetchVideos } from '../src/data/social.ts'
import { canExtract, extractText } from '../src/data/extract.ts'
import { parseHTML } from 'linkedom'
import type { Post, Story, Video } from '../src/data/types.ts'

// PUBLIC=1: build for the public website. Stories keep only a short excerpt and
// a link; no full article text is stored or served.
const PUBLIC = process.env.PUBLIC === '1'
// BRAND=ufc: build UFCTape's feeds (ufc-snapshot.json) instead of the Knicks'.
// BRAND=golf: GolfGrip's (golf-snapshot.json).
// BRAND=giants: Royal Blue's (giants-snapshot.json).
// BRAND=nyy: The Pinstripe's (nyy-snapshot.json).
// BRAND=register: The Register's (register-snapshot.json).
// BRAND=strip: The Strip's comics news (strip-snapshot.json), once a day.
// BRAND=currents: Currents' power-industry news (currents-snapshot.json).
// BRAND=snap: The Snap's NFL news and videos (snap-snapshot.json).
// BRAND=nba: The Handle's league and 30-team news, video and beat (nba-snapshot.json).
// BRAND=byte: The Byte's technology news (byte-snapshot.json).
const BRAND = ['ufc', 'golf', 'giants', 'nyy', 'register', 'strip', 'currents', 'snap', 'nba', 'byte'].includes(process.env.BRAND ?? '') ? process.env.BRAND! : ''
const SOURCES = BRAND === 'ufc' ? UFC_SOURCES : BRAND === 'golf' ? GOLF_SOURCES : BRAND === 'giants' ? GIANTS_SOURCES : BRAND === 'nyy' ? NYY_SOURCES : BRAND === 'register' ? REGISTER_SOURCES : BRAND === 'strip' ? STRIP_SOURCES : BRAND === 'currents' ? CURRENTS_SOURCES : BRAND === 'snap' ? SNAP_SOURCES : BRAND === 'byte' ? BYTE_SOURCES : BRAND === 'nba' ? NBA_SOURCES : KNICKS_SOURCES
const BLUESKY = BRAND === 'ufc' ? UFC_BLUESKY : BRAND === 'golf' ? GOLF_BLUESKY : BRAND === 'giants' ? GIANTS_BLUESKY : BRAND === 'nyy' ? NYY_BLUESKY : BRAND === 'register' ? REGISTER_BLUESKY : BRAND === 'strip' ? STRIP_BLUESKY : BRAND === 'currents' ? CURRENTS_BLUESKY : BRAND === 'snap' ? SNAP_BLUESKY : BRAND === 'byte' ? BYTE_BLUESKY : BRAND === 'nba' ? NBA_BLUESKY : KNICKS_BLUESKY
const pre = BRAND ? `${BRAND}-` : ''
// READER_KEY: the owner's passphrase. With it, full text is still collected but
// written only as encrypted files (vault-files.ts) that the app unlocks on the device.
const READER_KEY = (process.env.READER_KEY ?? '').trim()
const VAULT_APP = BRAND || 'knicks'
const OUT = process.env.OUT ?? new URL(`../src/data/${pre}snapshot.json`, import.meta.url).pathname

const UA = 'Mozilla/5.0 (compatible; KnicksTape/0.1; RSS reader)'
const get = async (url: string) => {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, application/json, */*' }, signal: AbortSignal.timeout(15000) })
  if (r.status === 429) {
    // Google News asks for a pause when several searches arrive together: wait once and retry.
    await new Promise((res) => setTimeout(res, 4000))
    const again = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, application/json, */*' }, signal: AbortSignal.timeout(15000) })
    if (!again.ok) throw new Error(`HTTP ${again.status}`)
    return again.text()
  }
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.text()
}

// The last copy written (on the website build, the one the site shows right now: see
// restore-last.ts). A feed, channel or account that fails this run keeps what it had there,
// so one outlet's bad minute doesn't empty its corner of the app.
let last: { stories?: Story[]; videos?: Video[]; posts?: Post[] } = {}
try {
  if (existsSync(OUT)) last = JSON.parse(readFileSync(OUT, 'utf8'))
} catch {
  /* unreadable: start fresh */
}
const lastStories = (sourceId: string) => (last.stories ?? []).filter((x) => x.sourceId === sourceId)

// Printed as it happens, so the log of a run that gets stopped shows which feeds had not answered.
const report = { push: (line: string) => console.log(line) }
// Currents reads the most sites and is stopped at four minutes, which loses everything it read.
// Past this point it keeps the last copy of whatever is left, and saves.
const outOfTime = () => BRAND === 'currents' && performance.now() > 110e3
const all: Story[] = []
// Read the feeds 8 at a time (The Register alone has ~60).
const queue = SOURCES.filter((x) => x.feed && x.feed.type !== 'youtube')
// Sources that publish weekly or slower (`hours`) are read every few hours and carried between
// builds in .cache/<app>-slow.json; at most ten are due in one build, longest-waiting first, so
// Google News isn't asked for all of them at once.
const SLOW_FILE = new URL(`../.cache/${pre}slow.json`, import.meta.url).pathname
let slow: Record<string, { t: number; q: string; stories: Story[] }> = {}
try {
  slow = JSON.parse(readFileSync(SLOW_FILE, 'utf8'))
} catch {
  /* first run */
}
const slowOnes = queue.filter((s) => s.hours)
const lastRead = (id: string) => slow[id]?.t ?? 0
const due = new Set(
  slowOnes
    .filter((s) => Date.now() - lastRead(s.id) > s.hours! * 3600e3 || slow[s.id].q !== s.feed!.url)
    .sort((a, b) => lastRead(a.id) - lastRead(b.id))
    .slice(0, 10)
    .map((s) => s.id),
)
const worker = async () => {
 for (let s = queue.shift(); s; s = queue.shift()) {
  if (s.hours && !due.has(s.id)) {
    all.push(...(slow[s.id]?.stories ?? []))
    continue
  }
  try {
    if (outOfTime()) throw new Error('skipped, out of time')
    // Google lists up to 100 stories, not newest first. Knicks Tape takes them all, so a game's coverage isn't cut short.
    const cap = s.agg === 'gnews' && !BRAND ? 100 : s.agg === 'gnews' || BRAND === 'register' || BRAND === 'currents' || BRAND === 'byte' ? 25 : 15
    const read = await fetchSource(s, get)
    // One outlet read through news search: its newest stories, not the ones Google puts first.
    if (s.agg === 'gnews' && BRAND !== 'register' && BRAND !== 'currents' && BRAND !== 'byte' && decodeURIComponent(s.feed!.url).includes('site:')) read.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    const stories = s.span ? read.filter((x) => Date.now() - new Date(x.publishedAt).getTime() < s.span! * 3600e3) : read.slice(0, cap)
    const full = stories.filter((x) => x.full).length
    report.push(`ok   ${s.id.padEnd(12)} ${String(stories.length).padStart(3)} stories, ${full} full text${!s.agg && stories.some((x) => x.url.includes('//news.google.com/')) ? ' (own feed failed, read through news search)' : ''}`)
    all.push(...stories)
    // copied: the public build trims the ones it goes on to publish
    if (s.hours) slow[s.id] = { t: Date.now(), q: s.feed!.url, stories: stories.map((x) => ({ ...x, body: undefined, full: false })) }
  } catch (e) {
    const kept = s.hours ? (slow[s.id]?.stories ?? []) : lastStories(s.id)
    report.push(`FAIL ${s.id.padEnd(12)} ${(e as Error).message}${kept.length ? ` (kept ${kept.length} from the last copy)` : ''}`)
    all.push(...kept)
  }
 }
}
await Promise.all(Array.from({ length: 8 }, worker))
if (slowOnes.length) {
  mkdirSync(new URL('../.cache/', import.meta.url).pathname, { recursive: true })
  writeFileSync(SLOW_FILE, JSON.stringify(slow))
  report.push(`slow sources: ${due.size} due this run, ${slowOnes.length - due.size} carried from earlier runs`)
}
const videos: Video[] = []
for (const s of SOURCES.filter((x) => x.feed?.type === 'youtube')) {
  try {
    // YouTube's feeds answer 503 now and then; one more try after a short pause usually works.
    const r = await fetchVideos(s, get).catch(() => new Promise((res) => setTimeout(res, 1500)).then(() => fetchVideos(s, get)))
    report.push(`ok   ${s.id.padEnd(12)} ${String(r.videos.length).padStart(3)} videos (channel ${r.channelId})`)
    videos.push(...r.videos.slice(0, BRAND === 'golf' ? 6 : BRAND === 'snap' ? 6 : BRAND === 'nba' ? 6 : 8))
  } catch (e) {
    const kept = (last.videos ?? []).filter((v) => v.sourceId === s.id)
    report.push(`FAIL ${s.id.padEnd(12)} ${(e as Error).message}${kept.length ? ` (kept ${kept.length} videos from the last copy)` : ''}`)
    videos.push(...kept)
  }
}
videos.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
const posts: Post[] = []
for (const a of BLUESKY) {
  try {
    const p = await fetchAuthorPosts(a, get, 10)
    posts.push(...p)
    report.push(`ok   bsky ${a.handle.padEnd(28)} ${p.length} posts`)
  } catch (e) {
    const kept = (last.posts ?? []).filter((x) => x.handle === a.handle)
    report.push(`FAIL bsky ${a.handle} ${(e as Error).message}${kept.length ? ` (kept ${kept.length} posts from the last copy)` : ''}`)
    posts.push(...kept)
  }
}
posts.sort((a, b) => b.createdAt.localeCompare(a.createdAt))

// Text already pulled on an earlier run is reused instead of asking the publisher again every
// few minutes, and a story that has left the feed keeps its text while the app still lists it.
// The file between runs (.cache/<app>text.bin) is encrypted with the same passphrase as
// the vault, so full articles never sit anywhere in the clear.
const KEPT_FILE = new URL(`../.cache/${pre}text.bin`, import.meta.url).pathname
const OLD_KEPT_FILE = new URL(`../.cache/${pre}text.enc.json`, import.meta.url).pathname
type Kept = { text: Record<string, { t: number; body: string[] }>; miss: Record<string, number> }
let kept: Kept = { text: {}, miss: {} }
if (PUBLIC && READER_KEY) {
  try {
    const k = existsSync(KEPT_FILE) ? await unseal<Kept>(READER_KEY, readFileSync(KEPT_FILE)) : (openOld(READER_KEY, readFileSync(OLD_KEPT_FILE, 'utf8')) as Kept)
    if (k?.text && k?.miss) kept = k
  } catch {
    /* first run, or a new passphrase: start again */
  }
}
const nowMs = Date.now()
let reused = 0

// Reader mode for the preview: pre-extract article text the way the app does on tap.
const parse = (html: string) => parseHTML(html).document as unknown as Document
let extracted = 0
// 16 pages at a time: hundreds at once trip publishers' rate limits and time each other out.
const pool = async <T,>(items: T[], n: number, fn: (x: T) => Promise<void>) => {
  const q = [...items]
  await Promise.all(Array.from({ length: n }, async () => {
    for (let x = q.shift(); x !== undefined; x = q.shift()) await fn(x)
  }))
}
await pool(all, 16, async (st) => {
    if (PUBLIC && !READER_KEY) return
    const src = SOURCES.find((x) => x.id === st.sourceId)
    if (!src || !canExtract(st, src)) return
    const had = kept.text[st.id]
    if (had) {
      st.body = had.body
      st.full = true
      st.extracted = true
      st.minutes = Math.max(1, Math.round(had.body.join(' ').split(/\s+/).length / 230))
      st.hot = 70
      reused++
      return
    }
    // a page that gave nothing is asked again after six hours, not every run
    if (kept.miss[st.id] && nowMs - kept.miss[st.id] < 6 * 3600e3) return
    if (outOfTime()) return
    try {
      const body = await extractText(st.url, get, parse)
      if (!body) kept.miss[st.id] = nowMs
      if (body) {
        st.body = body
        st.full = true
        st.extracted = true
        st.minutes = Math.max(1, Math.round(body.join(' ').split(/\s+/).length / 230))
        st.hot = 70
        extracted++
      }
    } catch {
      kept.miss[st.id] = nowMs
    }
})
report.push(`reader mode: pulled full text for ${extracted} stories, reused ${reused} from earlier runs`)

if (!READER_KEY) dropVault(VAULT_APP)
if (PUBLIC && READER_KEY) {
  for (const st of all) if (st.full && st.body?.length) kept.text[st.id] = { t: nowMs, body: st.body }
  // text stays two days after its story was last in a feed (the apps list stories that long)
  for (const [id, v] of Object.entries(kept.text)) if (nowMs - v.t > 48 * 3600e3) delete kept.text[id]
  for (const [id, t] of Object.entries(kept.miss)) if (nowMs - t > 48 * 3600e3) delete kept.miss[id]
  const full: FullText = {}
  for (const [id, v] of Object.entries(kept.text)) full[id] = v.body
  await writeVault(VAULT_APP, READER_KEY, full, [...all].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).map((x) => x.id))
  mkdirSync(new URL('../.cache/', import.meta.url).pathname, { recursive: true })
  writeFileSync(KEPT_FILE, await seal(READER_KEY, kept))
  rmSync(OLD_KEPT_FILE, { force: true })
  report.push(`private vault: ${Object.keys(full).length} full stories, encrypted`)
}
if (PUBLIC) {
  for (const st of all) {
    st.body = st.body?.slice(0, 1).map((p) => (p.length > 280 ? p.slice(0, 277) + '…' : p))
    st.full = false
    st.extracted = false
    // The Register's Long reads shelf shows how long a feature is, and leaves out short ones.
    if (!SOURCES.find((x) => x.id === st.sourceId)?.mag) st.minutes = undefined
  }
  report.push('public build: stories trimmed to a short excerpt + link')
}
writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), stories: all, videos, posts }))
console.log(`\n${all.length} stories written`)
