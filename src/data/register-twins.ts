// The Register lists an article once, however many headlines it has run under. Newsrooms rewrite a
// headline and leave the line under it alone, and local papers put their own headline on a wire story,
// so the same subhead twice means the same article twice. A newsroom that keeps going back to a story
// thinks it matters, so the copy that stays is also ranked higher (register-quality.ts).
import { isRoundup } from './adapters.ts'
import { sourceWeight } from './register-quality.ts'
import { EVERYDAY, stems } from './register.ts'
import { sourceById } from './sources.ts'
import type { Story } from './types.ts'

/** How far apart two copies can be. A standing line under a regular column comes back for weeks. */
const APART = 48 * 3600e3
const time = (s: Story) => new Date(s.publishedAt).getTime()

/** What a subhead is compared by. Feeds cut long ones at different places, so its opening is what counts. */
function subhead(s: Story): string {
  const dek = s.dek ?? ''
  // The Times of Israel puts its live blog's list of the day's events, "one * two * three", on unrelated stories.
  if (dek.includes(' * ')) return ''
  const k = dek.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  return k.length < 30 ? '' : k.slice(0, 60) // shorter ones are labels: "Office of the Spokesman"
}

const shared = (a: string[], b: string[]) => a.filter((w) => b.includes(w))
/** Same subhead, and headlines on the same subject: "about us" lines sit under stories that have nothing else in common. */
function related(a: Story, b: Story): boolean {
  const both = shared(stems(a.title), stems(b.title))
  return both.length > 1 || both.some((w) => !EVERYDAY.has(w))
}

/** Stories that are one article under several headlines, grouped; every other story is a group of one. In list order. */
export function twinGroups(list: Story[]): Story[][] {
  const groups: Story[][] = []
  const bySubhead = new Map<string, Story[][]>()
  for (const s of list) {
    const k = subhead(s)
    const near = k ? (bySubhead.get(k) ?? []) : []
    const mine = near.filter((g) => g.some((o) => Math.abs(time(o) - time(s)) <= APART && related(o, s)))
    if (!mine.length) {
      const g = [s]
      groups.push(g)
      if (k) bySubhead.set(k, [...near, g])
      continue
    }
    // This headline can tie together two that had no word in common.
    const [home, ...others] = mine
    home.push(s, ...others.flat())
    if (others.length) {
      for (const g of others) groups.splice(groups.indexOf(g), 1)
      bySubhead.set(k, near.filter((g) => !others.includes(g)))
    }
  }
  return groups
}

/** The copy to show first: a magazine's own, then the better newsroom, its own feed, the latest headline.
 *  Rewrites often keep the first publishing time; when the build first saw each one settles those. */
const better = (a: Story, b: Story) => {
  const src = (s: Story) => sourceById(s.sourceId)
  return Number(!!src(b).mag) - Number(!!src(a).mag) || sourceWeight(b) - sourceWeight(a) || Number(!!src(a).agg) - Number(!!src(b).agg) || b.publishedAt.localeCompare(a.publishedAt) || (b.seenAt ?? '').localeCompare(a.seenAt ?? '')
}

/**
 * Lists each article once, with its other headlines noted on it (`headlines`).
 * Other outlets' copies are kept but marked (`copyOf`), because Breaking and Most covered count outlets;
 * `once` drops them for every list that shows stories.
 */
export function markTwins(list: Story[], outlet: (s: Story) => string): Story[] {
  const answer = new Map<string, Story>()
  for (const g of twinGroups(list)) {
    if (g.length === 1) {
      answer.set(g[0].id, g[0])
      continue
    }
    const [lead, ...rest] = [...g].sort(better)
    // A corrected typo is not a new headline, and a bulletin repeats by design.
    const wording = (s: Story) => stems(s.title).join(' ')
    const seen = new Set([wording(lead)])
    const headlines = isRoundup(lead.title) ? [] : rest.filter((s) => !seen.has(wording(s)) && seen.add(wording(s))).map((s) => s.title)
    // If any copy is labeled opinion, the article is opinion.
    const opinion = g.some((s) => s.tags.includes('opinion'))
    // Every desk a copy was filed under still finds it.
    const desks = [...new Set([...lead.tags, ...rest.flatMap((s) => s.tags.filter((t) => t !== 'breaking' && t !== 'feature'))])]
    const tags = opinion ? desks.filter((t) => t !== 'breaking') : desks
    answer.set(lead.id, { ...lead, tags, headlines: headlines.length ? headlines : undefined })
    const outlets = new Set([outlet(lead)])
    for (const s of rest) {
      if (outlets.has(outlet(s))) continue
      outlets.add(outlet(s))
      answer.set(s.id, { ...s, tags: opinion ? [...new Set([...s.tags.filter((t) => t !== 'breaking'), 'opinion' as const])] : s.tags, copyOf: lead.id })
    }
  }
  return list.flatMap((s) => answer.get(s.id) ?? [])
}

export const once = (list: Story[]) => list.filter((s) => !s.copyOf)
