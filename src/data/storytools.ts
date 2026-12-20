// Search, follow and breaking detection for the sports apps (Knicks Tape, UFCTape,
// GolfGrip, Royal Blue, The Pinstripe). Same rules as The Register's.
import { clusterStories } from './register.ts'
import { sourceById } from './sources.ts'
import type { Story } from './types.ts'

/** Who published a story: the outlet Google/Bing name, or the feed's own name. */
export const outletName = (s: Story) => s.outlet ?? sourceById(s.sourceId).name

/** Every word of the query appears in the headline, summary or outlet. "Quoted words" stay together. */
export function matcher(q: string) {
  const terms = (q.toLowerCase().match(/"[^"]+"|\S+/g) ?? []).map((t) => t.replace(/"/g, '')).filter(Boolean)
  return (s: Story) => {
    const hay = `${s.title} ${s.dek ?? ''} ${outletName(s)}`.toLowerCase()
    return terms.length > 0 && terms.every((t) => hay.includes(t))
  }
}

export interface Burst {
  lead: Story
  stories: Story[]
  outlets: string[]
}
/** Four or more outlets publishing the same story inside 45 minutes: that is breaking news, whatever the headline says.
 *  Flagged for two hours after the last of them. */
export function bursts(list: Story[], outlet: (s: Story) => string = outletName): Burst[] {
  const out: Burst[] = []
  for (const c of clusterStories(list, 3, outlet)) {
    if (c.outlets.length < 4) continue
    const by = [...c.stories].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt))
    const t = by.map((s) => new Date(s.publishedAt).getTime())
    let hit = false
    for (let i = 0; i < by.length && !hit; i++) {
      const o = new Set<string>()
      for (let k = i; k < by.length && t[k] - t[i] <= 45 * 60e3; k++) o.add(outlet(by[k]))
      hit = o.size >= 4
    }
    if (hit && Date.now() - t.at(-1)! < 2 * 3600e3) out.push({ lead: c.lead, stories: by, outlets: c.outlets })
  }
  return out
}
