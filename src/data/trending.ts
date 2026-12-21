// Who and what the coverage is about right now: names read out of the headlines, summaries
// and Bluesky posts on file. No list of players or people to keep up: a name counts when it is
// capitalised inside ordinary running text, then every story that mentions it is counted.
import type { Post, Story } from './types.ts'
import { outletName } from './storytools.ts'

export interface Trend {
  name: string
  /** Stories in the window that mention it, and by how many outlets. */
  n: number
  outlets: number
  /** Stories per bucket, oldest first. */
  bars: number[]
  top: Story
}

const NAME = /(?<![.!?:“"‘]\s?|^)\b[A-Z][a-zA-Zà-öø-ÿ'’-]*[a-zà-öø-ÿ](?:\s(?:(?:[A-Z]\.){1,2}|de|van|von|der|la|St\.)?\s?[A-Z][a-zA-Zà-öø-ÿ'’-]*[a-zà-öø-ÿ]){1,2}\b/g
/** Words that begin or end a capitalised phrase that is not a name. */
const STOP = new Set(
  ('The A An In On At For With And But After Before From By Of To As Is Are Was Were Will This That These Those Here How Why What When Where Who Which If It Its He She They We You I His Her Our Their My Your No Not All More Most Best Top First Last Next ' +
    'Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December Christmas Eve Day Week Night Season Year ' +
    'Read Watch Listen Subscribe Download Click Follow Photo Image Getty Images Associated Press News Report Reports Podcast Newsletter Video Live Breaking Update Updates Podcasts Sports Illustrated Fox Yahoo Google Bleacher Athletic Twitter Instagram Facebook YouTube Bluesky Spotify Apple ' +
    'York City Los Angeles San Francisco Diego Antonio Las Vegas United States America American National League Conference Division East West Eastern Western North South Northern Southern Central Coach Head President Sen Rep Gov Mr Mrs Ms Dr ' +
    'Game Games Preview Recap Highlights Garden Madison Square Super Bowl Pro World Series Cup Final Finals Playoffs Draft Free Agency Trade Deadline Injury Rumors Power Rankings Week').split(' '),
)
const plain = (s: string) => s.replace(/[’‘]/g, "'").replace(/'s?$/, '')
/** Headlines in Title Case capitalise everything, so names are only learned from sentence-case text. */
const sentenceCase = (t: string) => {
  const w = t.split(/\s+/).filter((x) => /^[A-Za-z]/.test(x) && x.length > 3)
  return w.length >= 5 && w.filter((x) => /^[A-Z]/.test(x)).length / w.length < 0.5
}

export function trending(stories: Story[], posts: Post[], { hours = 48, limit = 10, buckets = 12, skip = [] as string[] } = {}): Trend[] {
  const now = Date.now()
  const recent = stories.filter((s) => now - new Date(s.publishedAt).getTime() < hours * 3600e3)
  const seen = new Map<string, number>()
  const learn = (t?: string) => {
    if (!t || !sentenceCase(t)) return
    for (const m of new Set(t.match(NAME) ?? [])) {
      let w = plain(m).split(/\s+/)
      while (w.length && STOP.has(w[0])) w = w.slice(1)
      while (w.length && STOP.has(w.at(-1)!)) w = w.slice(0, -1)
      if (w.length < 2 || w.some((x) => STOP.has(x))) continue
      const name = w.join(' ')
      seen.set(name, (seen.get(name) ?? 0) + 1)
    }
  }
  for (const s of recent) (learn(s.title), learn(s.dek))
  for (const p of posts) learn(p.text)

  const skipped = skip.map((s) => s.toLowerCase())
  const outlets = new Set(recent.map((s) => outletName(s).toLowerCase()))
  const texts = recent.map((s) => ({ s, hay: ` ${s.title} ${s.dek ?? ''} `.replace(/[’‘]/g, "'").toLowerCase() }))
  const found: (Trend & { ids: Set<string> })[] = []
  const names = [...seen].sort((a, b) => b[1] - a[1]).slice(0, 160)
  for (const [name] of names) {
    const low = name.toLowerCase()
    if (skipped.some((x) => low.includes(x) || x.includes(low)) || outlets.has(low)) continue
    const hits = texts.filter((t) => t.hay.includes(low)).map((t) => t.s)
    if (hits.length < 2) continue
    const by = new Set(hits.map(outletName))
    if (by.size < 2 && hits.length < 4) continue
    const bars = new Array(buckets).fill(0) as number[]
    for (const s of hits) bars[Math.min(buckets - 1, Math.max(0, buckets - 1 - Math.floor((now - new Date(s.publishedAt).getTime()) / ((hours / buckets) * 3600e3))))]++
    found.push({ name, n: hits.length, outlets: by.size, bars, top: hits.reduce((a, b) => (a.publishedAt > b.publishedAt ? a : b)), ids: new Set(hits.map((s) => s.id)) })
  }
  found.sort((a, b) => b.outlets * 2 + b.n - (a.outlets * 2 + a.n))
  const out: typeof found = []
  for (const t of found) {
    // "Karl-Anthony Towns" and "Anthony Towns", or two names that always appear together, are one row.
    const same = out.some((o) => o.name.toLowerCase().includes(t.name.toLowerCase()) || t.name.toLowerCase().includes(o.name.toLowerCase()) || (t.n > 2 && [...t.ids].every((id) => o.ids.has(id))))
    if (!same) out.push(t)
    if (out.length >= limit) break
  }
  return out.map(({ name, n, outlets, bars, top }) => ({ name, n, outlets, bars, top }))
}
