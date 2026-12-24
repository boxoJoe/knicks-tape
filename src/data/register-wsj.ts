// The Wall Street Journal on The Register. Its desks share stories (a trade story sits in World,
// Politics and Economy at once) and its "social" feeds swap the headline for a sentence, so the
// same article can arrive several times under different words. One article is listed once here.
import type { Story } from './types.ts'

/** What tells one Journal article from another: its address without the feed's tracking tag. */
const article = (s: Story) => s.url.match(/^https?:\/\/(?:www\.)?wsj\.com\/([^?#]+-[0-9a-f]{8})(?:[?#]|$)/)?.[1]

/** How much of the address's own headline a title carries, 0 to 1: high for the headline, low for a social sentence. */
function headlineShare(s: Story, path: string): number {
  const words = path.split('/').pop()!.split('-').slice(0, -1)
  const title = new Set(s.title.toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9]+/))
  return words.length ? words.filter((w) => title.has(w)).length / words.length : 0
}

/** The Journal's opinion pieces, which its World, U.S. and other news feeds mix in. Joe wants its reporting only. */
const wsjOpinion = (s: Story) => /^https?:\/\/(www\.)?wsj\.com\/opinion\//.test(s.url) || (s.sourceId.startsWith('r-wsj') && /^opinion \|/i.test(s.title))

/** Each Journal article once, under its newest real headline, opinion left out; everything else is passed through in place. */
export function oneWsj(all: Story[]): Story[] {
  const list = all.filter((s) => !wsjOpinion(s))
  const best = new Map<string, { s: Story; real: boolean; share: number }>()
  for (const s of list) {
    const path = article(s)
    if (!path) continue
    const share = headlineShare(s, path)
    const x = { s, share, real: share >= 0.6 }
    const b = best.get(path)
    if (!b || (x.real && b.real ? s.publishedAt > b.s.publishedAt : x.share > b.share)) best.set(path, x)
  }
  if (!best.size) return list
  // Every desk the story was filed under still finds it.
  const tags = new Map<string, Set<Story['tags'][number]>>()
  for (const s of list) {
    const path = article(s)
    if (path) tags.set(path, new Set([...(tags.get(path) ?? []), ...s.tags]))
  }
  return list.flatMap((s) => {
    const path = article(s)
    if (!path) return [s]
    if (best.get(path)!.s !== s) return []
    return [{ ...s, title: s.title.replace(/\s*Read more in today.s .*newsletter:?\s*$/i, ''), tags: [...tags.get(path)!] }]
  })
}

/** The paper goes by several names in feeds, news searches and on Bluesky; the app uses one. */
export const wsjName = (name: string) => (/^(the )?(wsj|wall street journal)$/i.test(name) ? 'Wall Street Journal' : name)
