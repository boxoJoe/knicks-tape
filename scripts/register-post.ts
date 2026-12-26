// The Register, after its feeds and intelligence are read:
//   1. drops sports and lifestyle items that general feeds mix in,
//   2. keeps stories across runs (.cache/register-archive.json) so wires that
//      only show their newest dozen still build a full day's file,
//   3. draws each conflict's 7-day trend line from the app's own story counts,
//   4. splits the stories: the newest go in the front file the app loads
//      first (register-data.json), the rest in register-more.json.
//   node scripts/register-post.ts
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { offbeat, socialOutlet } from '../src/data/adapters.ts'
import { CONFLICTS, type RegisterData } from '../src/data/register.ts'
import { longReads, MAG_KEEP_H } from '../src/data/register-quality.ts'
import { isOpinion, OPINION_KEEP_H } from '../src/data/register-opinion.ts'
import { fillSheets, SHEET_KEEP_H } from '../src/data/register-sheets.ts'
import { sourceById } from '../src/data/sources.ts'
import type { Post, Story, Video } from '../src/data/types.ts'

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

const KEEP_H = 40 // hours a story stays on file (magazine pieces: MAG_KEEP_H)
const mag = (s: Story) => !!sourceById(s.sourceId).mag
const sheet = (s: Story) => !!sourceById(s.sourceId).sheet
const keepH = (s: Story) => (mag(s) ? MAG_KEEP_H : sheet(s) ? SHEET_KEEP_H : isOpinion(s) ? OPINION_KEEP_H : KEEP_H)
const FEATURES = 60 // long reads that ride in the front file
const FRONT = 320 // stories in the file the front page loads first
const BUCKET = 6 * 3600e3
const now = Date.now()
const nowIso = new Date(now).toISOString()

const snap = read<{ generatedAt: string; stories: Story[]; videos?: Video[]; posts?: Post[] }>(DATA + 'register-snapshot.json', { generatedAt: nowIso, stories: [] })
if (!snap.stories.length) {
  console.log('register-post: no stories this run, leaving the files alone')
  process.exit(0)
}

// 1. sports, celebrity, shopping
const before = snap.stories.length
const fresh = snap.stories.filter((s) => sheet(s) || (!offbeat(s.title, s.tags) && !socialOutlet(s.outlet)))
const posts = (snap.posts ?? []).filter((p) => !offbeat(p.text))

// 2. the archive
const hadArchive = existsSync(CACHE + 'register-archive.json')
// (a source taken out of the app takes its stories with it; they would be credited to another outlet)
const old = read<{ stories: Story[] }>(CACHE + 'register-archive.json', { stories: [] }).stories.filter((s) => sourceById(s.sourceId).id === s.sourceId)
const firstSeen = new Map(old.map((s) => [s.id, s.seenAt]))
const byId = new Map<string, Story>()
const age = (s: Story) => now - new Date(s.publishedAt).getTime()
for (const s of old) if (age(s) < keepH(s) * 3600e3 && (sheet(s) || (!offbeat(s.title, s.tags) && !socialOutlet(s.outlet)))) byId.set(s.id, s)
for (const s of fresh) {
  if (mag(s) && age(s) >= MAG_KEEP_H * 3600e3) continue
  // "First seen" is only news when the story is itself new; an old item from a newly read feed keeps its own time.
  const seenAt = firstSeen.get(s.id) ?? (hadArchive && age(s) < 6 * 3600e3 ? nowIso : s.publishedAt)
  byId.set(s.id, { ...s, seenAt })
}
// The same headline from the same outlet under a new link is one story.
const seenTitle = new Set<string>()
const filed = [...byId.values()]
  .filter((s) => age(s) > -3600e3)
  .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  .filter((s) => {
    const k = `${s.sourceId}|${s.outlet ?? ''}|${s.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 70)}`
    return !seenTitle.has(k) && seenTitle.add(k)
  })
// The size limit is for the news; it must not push out magazine pieces from earlier in the week.
let room = 3600
const all = filed.filter((s) => mag(s) || sheet(s) || room-- > 0)
writeFileSync(CACHE + 'register-archive.json', JSON.stringify({ stories: all }))

// 3. conflict lines: share of the file's stories about each conflict, in 6-hour steps over 7 days
type Buckets = Record<string, Record<string, number>>
const buckets = read<Buckets>(CACHE + 'register-pulse.json', {})
const floor = (t: number) => Math.floor(t / BUCKET) * BUCKET
const counted: Buckets = {}
for (const s of all) {
  const t = new Date(s.publishedAt).getTime()
  // (magazine and opinion pieces outlive the window; counting them would redraw settled steps)
  if (sheet(s) || isOpinion(s) || Number.isNaN(t) || age(s) >= KEEP_H * 3600e3) continue
  const k = String(floor(t))
  const b = (counted[k] ??= { total: 0 })
  b.total++
  for (const c of CONFLICTS) if (c.re.test(s.title)) b[c.id] = (b[c.id] ?? 0) + 1
}
// A step is settled once it has left the archive's window; until then the fuller count wins.
for (const [k, b] of Object.entries(counted)) if (!buckets[k] || b.total >= buckets[k].total) buckets[k] = b
const first = floor(now) - 27 * BUCKET
for (const k of Object.keys(buckets)) if (Number(k) < first) delete buckets[k]
writeFileSync(CACHE + 'register-pulse.json', JSON.stringify(buckets))
const steps = Array.from({ length: 28 }, (_, i) => String(first + i * BUCKET)).filter((k) => buckets[k]?.total >= 8)
const pulse: Record<string, number[]> = {}
for (const c of CONFLICTS) pulse[c.id] = steps.map((k) => Math.round(((buckets[k][c.id] ?? 0) / buckets[k].total) * 1000) / 10)

const regPath = DATA + 'register.json'
const reg = read<Partial<RegisterData>>(regPath, {})
if (reg.updatedAt) {
  reg.pulse = pulse
  reg.pulseFrom = steps.length ? new Date(Number(steps[0])).toISOString() : undefined
  reg.report = [...(reg.report ?? []), `ok   story file             ${all.length} kept (${fresh.length} this run, ${before - fresh.length} sports/lifestyle dropped)`, `ok   conflict lines         ${steps.length} six-hour steps`]
  writeFileSync(regPath, JSON.stringify(reg))
}

// 4. front file first, the rest behind it
// (opinion rides along with the news it ran beside, without taking the news stories' places)
const newsOnly = all.filter((s) => !isOpinion(s)).slice(0, FRONT)
const reach = newsOnly.at(-1)?.publishedAt ?? ''
const lead = new Set([...newsOnly, ...all.filter((s) => isOpinion(s) && s.publishedAt >= reach)])
// The shelf's own order, so weeklies are in the first file even when daily sites have newer pieces.
const publisher = (s: Story) => s.outlet ?? sourceById(s.sourceId).name.replace(/: .*$/, '')
for (const s of longReads(all, publisher).slice(0, FEATURES)) lead.add(s)
// The morning sheets open with the page, so what they show is in the first file too.
// (By id: an edition comes back as a tidied copy, not the story on file.)
const onSheets = new Set(fillSheets(all, now).flatMap((f) => [f.edition, ...f.headlines]).map((s) => s?.id))
for (const s of all) if (onSheets.has(s.id)) lead.add(s)
const front = all.filter((s) => lead.has(s))
writeFileSync(DATA + 'register-snapshot.json', JSON.stringify({ generatedAt: snap.generatedAt, stories: front, videos: snap.videos ?? [], posts, more: all.length - front.length }))
writeFileSync(DATA + 'register-more.json', JSON.stringify({ generatedAt: snap.generatedAt, stories: all.filter((s) => !lead.has(s)) }))
console.log(`register-post: ${all.length} stories on file (${front.length} in the front file, ${all.length - front.length} behind it), ${before - fresh.length} sports/lifestyle dropped, ${(snap.posts?.length ?? 0) - posts.length} posts dropped, conflict lines over ${steps.length} steps`)
