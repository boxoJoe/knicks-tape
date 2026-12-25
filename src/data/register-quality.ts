// The Register's judgment about sources: which outlets lead the front page, and which
// stories belong on the Long reads shelf. Pure functions, shared by the app and the build.
import { sourceById } from './sources.ts'
import type { Story } from './types.ts'

/** Hours a magazine piece stays on file: features are read for days, not hours. */
export const MAG_KEEP_H = 10 * 24

const name = (s: Story) => s.outlet ?? sourceById(s.sourceId).name

// Wires, public broadcasters, papers of record and magazines with real reporting and editing behind them.
const TOP = /^(the )?(associated press|ap news|ap$|reuters|bbc|npr|pbs|public broadcasting|new york times|nytimes|wall street journal|wsj|washington post|financial times|ft\.com|economist|bloomberg|guardian|propublica|foreign affairs|foreign policy|atlantic|new yorker|harper's|new york review|london review|christian science monitor|lawfare|scotusblog|politico)/i
// Reposts, tabloids, partisan aggregators and reader blogs.
const LOW = /\bon msn\b|^msn|yahoo|\baol\b|page six|new york post|daily (mail|express|star|caller|beast|kos)|(us|u\.s\.) sun|^the sun$|raw story|newsmax|breitbart|gateway pundit|common dreams|radar online|\btmz\b|international business times|dagens|the blogs|^the mirror|firstpost|legit\.ng|\d{2,4} ?(am|fm)\b|\b(am|fm) \d{2,4}|kiss-?fm|radio 1\d{3}/i

/** How far an outlet's name moves a story: about 3 points to the hour. */
export function sourceWeight(s: Story): number {
  const n = name(s)
  if (LOW.test(n)) return -12
  if (TOP.test(n)) return 10
  // Every outlet with its own feed here was picked by hand; one that only turned up in a news search was not.
  return sourceById(s.sourceId).agg && s.outlet ? -4 : 4
}

/** Best first: fresh, breaking, well sourced. Magazine pieces age slowly, and no outlet fills the page by volume. */
export function rankRegister(list: Story[], outlet: (s: Story) => string, now = Date.now()): Story[] {
  const scored = list.map((s) => {
    const ageH = (now - new Date(s.publishedAt).getTime()) / 3600e3
    const src = sourceById(s.sourceId)
    let h = 50 + sourceWeight(s) - ageH * (src.mag ? 1 : 3)
    if (s.tags.includes('breaking') && ageH < 6) h += 18
    // The same article back under a new headline: its newsroom is pushing it. Worth 6 to 12 hours of age.
    if (s.headlines) h += Math.min(9 + 9 * s.headlines.length, 36) / (src.mag ? 3 : 1)
    if (src.kind === 'gov') h -= 6 // official releases are on their own shelves
    if (s.tags.includes('opinion') && !src.mag) h -= 10
    return { s, h }
  })
  scored.sort((a, b) => b.h - a.h)
  const n = new Map<string, number>()
  // "AP News" and "Associated Press" are one newsroom.
  const room = (s: Story) => outlet(s).toLowerCase().replace(/^the /, '').replace(/^ap( news)?$|^associated press.*/, 'ap').replace(/^wsj$/, 'wall street journal').replace(/^(bbc|pbs|npr|bloomberg)\b.*/, '$1')
  for (const x of scored) {
    const o = room(x.s)
    const k = n.get(o) ?? 0
    x.h -= Math.min(k * 1.5, 30)
    n.set(o, k + 1)
  }
  return scored.sort((a, b) => b.h - a.h).map((x) => x.s)
}

// What magazines file that is not a feature: games, newsletters, lists, audio, index pages.
const NOT_FEATURE = /crossword|cryptic|play catalogues?|caption contest|cartoons?\b|puzzle|\bquiz|newsletter|podcast|\bepisode\b|^(watch|video|listen|audio)\b|\barchives?$|gift guide|the (best|top) .*\b20\d\d\b|\bbest of 20\d\d|(books|albums|films|movies|tv shows) of (the year|20\d\d)|daily roundup|what we.re reading|briefly noted|goings on|^(letters|the mail|corrections?|contributors|new books|announcing|poem)\b|writing retreat|diversity report|war room|your questions answered|\blive\b.*\bupdates\b|^the world this week|^(politics|business)( this week)?$|^subscribe\b|advent calendar|^[a-z]+ & [a-z]+$|\b(january|february|march|april|may|june|july|august|september|october|november|december) 20\d\d$/i

/** Crosswords, newsletters, subscribe pages: nothing a news front page should carry from a magazine's feed. */
export const magFiller = (s: Story) => sourceById(s.sourceId).mag === 'features' && s.sourceId !== 'r-propublica' && NOT_FEATURE.test(s.title)

/** Feature-length: from a magazine's features feed, not filler, and at least five minutes when the length is known. */
export function isLongRead(s: Story): boolean {
  if (sourceById(s.sourceId).mag !== 'features') return false
  if (s.minutes !== undefined && s.minutes < 5) return false
  // News search also lists author and topic pages, whose "headlines" are a name.
  if (/news\.google\.com/.test(s.url) && s.title.trim().split(/\s+/).length < 3) return false
  return !NOT_FEATURE.test(s.title)
}

// Head start on the shelf, in days of age: without it the weeklies, which publish once and hold up
// for the week, would always sit behind the sites that post every day.
const SHELF: [RegExp, number][] = [[/economist/i, 6], [/new yorker/i, 5], [/atlantic|new york times/i, 4], [/foreign affairs/i, 3.5], [/harper|review of books/i, 2.5]]
const headStart = (o: string) => SHELF.find(([re]) => re.test(o))?.[1] ?? 1

/** The shelf: one feature from each outlet, then everyone's second, so an issue day doesn't take every spot. */
export function longReads(list: Story[], outlet: (s: Story) => string, now = Date.now()): Story[] {
  const by = new Map<string, Story[]>()
  const fresh = list
    .filter((s) => isLongRead(s) && now - new Date(s.publishedAt).getTime() < MAG_KEEP_H * 3600e3)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  for (const s of fresh) by.set(outlet(s), [...(by.get(outlet(s)) ?? []), s])
  const place = (s: Story) => (now - new Date(s.publishedAt).getTime()) / 864e5 - headStart(outlet(s))
  const out: Story[] = []
  for (let i = 0; out.length < fresh.length; i++) out.push(...[...by.values()].flatMap((r) => (r[i] ? [r[i]] : [])).sort((a, b) => place(a) - place(b)))
  return out
}
