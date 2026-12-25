// The sports apps (Knicks Tape, UFCTape, GolfGrip, Royal Blue, The Pinstripe), after their feeds are read:
//   1. drop betting promos, shopping posts, index pages and other sports' news (adapters.ts junk()),
//      from this run and from what was kept before (so a tightened filter cleans the archive too),
//   2. keep stories across runs (.cache/<brand>-archive.json): everything the feeds show now, plus
//      anything from the last two days that has since scrolled off a feed,
//   3. split the file: the newest go in the front file the app loads first, the rest in <brand>-more.json.
//   BRAND=ufc node scripts/keep-stories.ts      (no BRAND = Knicks Tape)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { junk } from '../src/data/adapters.ts'
import { sourceById } from '../src/data/sources.ts'
import type { Post, Story, Video } from '../src/data/types.ts'

const BRAND = ['ufc', 'golf', 'giants', 'nyy', 'currents', 'snap', 'nba', 'byte'].includes(process.env.BRAND ?? '') ? process.env.BRAND! : ''
const name = BRAND || 'knicks'
const pre = BRAND ? `${BRAND}-` : ''
const DATA = new URL('../src/data/', import.meta.url).pathname
const CACHE = new URL('../.cache/', import.meta.url).pathname
mkdirSync(CACHE, { recursive: true })
const read = <T,>(path: string, fallback: T): T => {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch {
    return fallback
  }
}

const KEEP_H = 48 // hours a story stays on file after its feed stops showing it
const FRONT = 220 // stories in the file the app loads first
const now = Date.now()
const nowIso = new Date(now).toISOString()
const SNAP = `${DATA}${pre}snapshot.json`
const ARCHIVE = `${CACHE}${name}-archive.json`
const MORE = `${DATA}${pre}more.json`

const snap = read<{ generatedAt: string; stories: Story[]; videos?: Video[]; posts?: Post[] }>(SNAP, { generatedAt: nowIso, stories: [] })
if (!snap.stories.length) {
  console.log(`keep-stories ${name}: no stories this run, leaving the files alone`)
  process.exit(0)
}
const topicOf = (s: Story) => sourceById(s.sourceId).topic
const isJunk = (s: Story) => junk(s, topicOf(s), sourceById(s.sourceId))

const fresh = snap.stories.filter((s) => !isJunk(s))
const freshIds = new Set(fresh.map((s) => s.id))
const hadArchive = existsSync(ARCHIVE)
const old = read<{ stories: Story[] }>(ARCHIVE, { stories: [] }).stories
const firstSeen = new Map(old.map((s) => [s.id, s.seenAt]))
const age = (s: Story) => now - new Date(s.publishedAt).getTime()
const byId = new Map<string, Story>()
for (const s of old) if (age(s) < KEEP_H * 3600e3 && !isJunk(s)) byId.set(s.id, s)
for (const s of fresh) {
  // This run's copy wins (its excerpt, tags and heat are current); "first seen" is kept from the first sighting.
  const seenAt = firstSeen.get(s.id) ?? (hadArchive && age(s) < 6 * 3600e3 ? nowIso : s.publishedAt)
  byId.set(s.id, { ...s, seenAt })
}
// The same headline from the same outlet under a new link is one story.
const seenTitle = new Set<string>()
const all = [...byId.values()]
  // Everything the feeds show now stays (slow blogs included); older copies stay up to KEEP_H.
  .filter((s) => age(s) > -3600e3 && (freshIds.has(s.id) || age(s) < KEEP_H * 3600e3))
  .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  .filter((s) => {
    // Knicks Tape's Google searches overlap: one outlet's story found by several of them is one story.
    const from = !BRAND && sourceById(s.sourceId).agg === 'gnews' ? 'gnews' : s.sourceId
    const k = `${from}|${s.outlet ?? ''}|${s.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 70)}`
    return !seenTitle.has(k) && seenTitle.add(k)
  })
  .slice(0, 1500)
writeFileSync(ARCHIVE, JSON.stringify({ stories: all }))

// The Byte's Long reads are days old by nature: they ride in the front file so the shelf doesn't pop in late.
const front = [...all.slice(0, FRONT), ...(BRAND === 'byte' ? all.slice(FRONT).filter((s) => sourceById(s.sourceId).mag === 'features') : [])]
const frontIds = new Set(front.map((s) => s.id))
writeFileSync(SNAP, JSON.stringify({ generatedAt: snap.generatedAt, stories: front, videos: snap.videos ?? [], posts: snap.posts ?? [], more: all.length - front.length }))
writeFileSync(MORE, JSON.stringify({ generatedAt: snap.generatedAt, stories: all.filter((s) => !frontIds.has(s.id)) }))
console.log(`keep-stories ${name}: ${all.length} stories on file (${fresh.length} this run, ${snap.stories.length - fresh.length} promos/off-topic dropped, ${old.length ? 'archive had ' + old.length : 'new archive'}); ${front.length} in the front file, ${all.length - front.length} behind it`)
