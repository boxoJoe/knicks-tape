// Search, follow and breaking detection for the sports apps (Knicks Tape, UFCTape,
// GolfGrip, Royal Blue, The Pinstripe). Same rules as The Register's.
import { DESK_RE, isRoundup } from './adapters.ts'
import { clusterStories, stems, strayFinder } from './register.ts'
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
  for (const c of clusterStories(list.filter((s) => !isRoundup(s.title)), 3, outlet)) {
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

// ---------- The front page: each story once ----------

/** The headline that speaks for a group: the best placed of those that say what most of the others say. */
function spokesman(from: Story[], group: Story[], place: (s: Story) => number) {
  const said = new Map<string, number>()
  for (const t of new Set(group.map((s) => s.title))) for (const w of stems(t)) said.set(w, (said.get(w) ?? 0) + 1)
  const typical = (s: Story) => stems(s.title).reduce((a, w) => a + said.get(w)!, 0) / Math.sqrt(stems(s.title).length || 1)
  const bar = Math.max(...from.map(typical)) * 0.6
  return from.filter((s) => typical(s) >= bar).sort((a, b) => place(a) - place(b))[0]
}

export interface FrontPageOptions {
  outlet?: (s: Story) => string
  /** Most covered counts outlets this far back. Older versions of the same story still belong to it. */
  hours?: number
  breakingLimit?: number
  /** Rows in "Most covered now"; 0 where an app has no such pane. */
  coveredLimit?: number
  minOutlets?: number
  /** Which breaking stories to show at all (The Handle: the picked teams'). */
  want?: (stories: Story[]) => boolean
}
/**
 * Splits a ranked list into what is breaking, what is most covered, and the rest, with no story in two places.
 * Every version of a story sits in its group. Only groups that are actually shown leave `rest`.
 */
export function frontPage(list: Story[], { outlet = outletName, hours = 12, breakingLimit = 3, coveredLimit = 0, minOutlets = 3, want = () => true }: FrontPageOptions = {}) {
  const now = Date.now()
  const age = (s: Story) => now - new Date(s.publishedAt).getTime()
  const order = new Map(list.map((s, i) => [s.id, i]))
  const hot = (s: Story) => s.tags.includes('breaking') && age(s) < 3 * 3600e3

  const window = Math.max(hours, 36)
  // Bulletins and briefings touch every story of the day, so they belong to none: they stay in the list below.
  const news = list.filter((s) => !isRoundup(s.title))
  const groups = clusterStories(news, window, outlet, 1)
  const grouped = new Set(groups.flatMap((c) => c.stories.map((s) => s.id)))
  // Headlines too short to compare stand alone.
  for (const s of news) if (hot(s) && !grouped.has(s.id)) groups.push({ lead: s, stories: [s], outlets: [outlet(s)] })

  // Breaking, in the page's own order; the best-placed breaking headline speaks for its group.
  const place = (s: Story) => order.get(s.id)!
  const breaking = groups
    // One outlet alone is breaking only if its headline says so.
    .filter((c) => c.stories.some((s) => hot(s) && (c.outlets.length > 1 || DESK_RE.breaking!.test(s.title))) && want(c.stories))
    .map((c) => ({ ...c, lead: spokesman(c.stories.filter(hot), c.stories, place) }))
    .sort((a, b) => place(a.lead) - place(b.lead))
    .slice(0, breakingLimit)
  const taken = new Set(breaking.flatMap((c) => c.stories.map((s) => s.id)))
  const covered = groups
    .filter((c) => !taken.has(c.stories[0].id))
    .map((c) => {
      const recent = c.stories.filter((s) => age(s) < hours * 3600e3)
      return { ...c, recent, outlets: [...new Set(recent.map(outlet))] }
    })
    .filter((c) => c.outlets.length >= minOutlets)
    .sort((a, b) => b.outlets.length - a.outlets.length)
    .slice(0, coveredLimit)
    .map(({ recent, ...c }) => ({ ...c, lead: spokesman(recent, c.stories, place) }))
  // Versions worded too differently to group on the headline join by their summary.
  const onPage = [...breaking, ...covered].map((c) => ({ ...c, stories: [...c.stories] }))
  const shown = new Set(onPage.flatMap((c) => c.stories.map((s) => s.id)))
  const home = strayFinder(news, onPage)
  for (const s of news) {
    if (shown.has(s.id) || age(s) > window * 3600e3) continue
    const c = home(s)
    if (!c) continue
    c.stories.push(s)
    shown.add(s.id)
  }
  return { breaking: onPage.slice(0, breaking.length), covered: onPage.slice(breaking.length), shown, rest: list.filter((s) => !shown.has(s.id)) }
}

/** A group's stories for its dropdown, newest first. An outlet that reworded or refiled one story is listed once;
 *  a second, different story from it keeps its own row. */
export function versions(stories: Story[], outlet: (s: Story) => string = outletName): Story[] {
  const kept: Story[] = []
  const alike = (a: string, b: string) => {
    const [x, y] = [stems(a), stems(b)]
    return x.filter((w) => y.includes(w)).length >= Math.min(x.length, y.length) / 2
  }
  for (const s of [...stories].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))) {
    if (!kept.some((k) => outlet(k) === outlet(s) && alike(k.title, s.title))) kept.push(s)
  }
  return kept
}
