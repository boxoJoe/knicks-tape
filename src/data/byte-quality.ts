// The Byte's judgment: whose reporting leads the page, which subjects matter most, what sits on
// the Long reads shelf. Works like The Register's (register-quality.ts), with one addition from
// Currents': what a headline is about counts too, because a good newsroom's phone rumor is still
// a phone rumor. Pure functions, shared by the app and the build.
import { stems } from './register.ts'
import { sourceById } from './sources.ts'
import type { Story } from './types.ts'

const name = (s: Story) => s.outlet ?? sourceById(s.sourceId).name

// Original reporting with editors behind it, and the specialists other newsrooms cite.
const TOP = /^(the )?(ars technica|verge|wired|404 media|mit technology review|ieee spectrum|platformer|information$|krebs|reuters|associated press|ap news|ap$|bloomberg|wall street journal|wsj|new york times|washington post|financial times|economist|bbc|guardian|npr|propublica|quanta|stratechery|semianalysis|lwn|politico|record$|cyberscoop|the markup|markup|semafor|nature|science$|scientific american)/i
// Single-company fan sites and high-volume product blogs: kept, never leading.
const LOW = /9to5|macrumors|android authority|windows central|phoronix|the hacker news|digitimes|pc gamer|cnet|zdnet|pcmag|business insider|fortune|tom.s hardware/i

/** How far an outlet's name moves a story: about 1.5 points to the hour. */
export function byteWeight(s: Story): number {
  const n = name(s)
  if (LOW.test(n)) return -6
  if (TOP.test(n)) return 10
  return sourceById(s.sourceId).agg && s.outlet ? -4 : 4
}

// What the page is for: consequences, money, security, law, the machines themselves.
const SUBSTANCE = /antitrust|lawsuit|\bsues?\b|\bsued\b|\bjudge\b|\bcourt\b|ruling|settle|\bftc\b|regulat|export controls?|\bban(s|ned)?\b|breach|ransomware|zero-?day|exploited|outage|\bdown for\b|layoffs?|laid off|job cuts|acqui(re|res|red|sition)|\bipo\b|billion|resign|steps? down|ousted|\bfired\b|whistleblower|investigat|internal (documents|emails|memo)|exclusive|surveillance|safety|data cent(er|re)s?|new model|releases? .*\b(model|chip)|unveils? .*\b(model|chip)|benchmark|breakthrough|shortage|recall(s|ed)?\b|\bstudy\b/i
// Product chatter: leaks, betas, colors, hands-ons, accessories.
const THIN = /\bleak(s|ed)? (images?|renders?|specs?|design|photos?)|\brumou?r(s|ed)?\b|tipped to|reportedly (coming|getting|launching)|\bbeta \d|(developer|public) beta|\bfirst look\b|hands-on|\breview:|\breview\b|\bunboxing\b|\bnow (available|rolling out)|\brolling out\b|\brolls? out\b|\bnew (color|feature|emoji|widget)|\bfirmware\b|\baccessor(y|ies)\b|\bcases?\b for|\bdriver (update|release)|\bversion \d|\b\d+\.\d+(\.\d+)? (released|update|is out|arrives)|\bpatches\b|\bconcept\b|here.s (what|how|why|everything)|everything (we know|you need)|\bopinion:|\bwishlist\b|year in review|of the year|\b20\d\d in review|looking back/i

/** Best first: fresh, breaking, well sourced, and about something. No outlet fills the page by volume. */
export function rankByte(list: Story[], outlet: (s: Story) => string, now = Date.now()): Story[] {
  const scored = list.map((s) => {
    const ageH = (now - new Date(s.publishedAt).getTime()) / 3600e3
    const src = sourceById(s.sourceId)
    // Tech news keeps longer than politics: a day-old breach report still matters more than a new phone case.
    let h = 50 + byteWeight(s) - ageH * (src.mag ? 0.6 : 1.5)
    if (s.tags.includes('breaking') && ageH < 6) h += 18
    if (SUBSTANCE.test(s.title)) h += 9
    if (THIN.test(s.title)) h -= 12
    // Every newsroom picking up the same article under a new headline is a sign it matters.
    if (s.headlines) h += Math.min(5 + 5 * s.headlines.length, 20)
    if (!s.tags.some((t) => t !== 'breaking' && t !== 'feature' && t !== 'opinion')) h -= 8 // on no desk: probably not technology
    if (s.tags.includes('company')) h -= 30 // announcements have a shelf of their own
    if (src.kind === 'gov') h -= 14
    return { s, h }
  })
  scored.sort((a, b) => b.h - a.h)
  const n = new Map<string, number>()
  const room = (s: Story) => outlet(s).toLowerCase().replace(/^the /, '').replace(/^ap( news)?$|^associated press.*/, 'ap').replace(/^wsj$/, 'wall street journal').replace(/^(bbc|pbs|npr|bloomberg|9to5)\b.*/, '$1')
  for (const x of scored) {
    const o = room(x.s)
    const k = n.get(o) ?? 0
    x.h -= Math.min(k * 2, 30)
    n.set(o, k + 1)
  }
  scored.sort((a, b) => b.h - a.h)
  // The fifth headline about one bill sits below other news: the first few already told it.
  const top = scored.slice(0, 220).map((x) => ({ x, w: new Set(stems(x.s.title)) }))
  for (const [i, a] of top.entries()) {
    let alike = 0
    for (let k = 0; k < i && alike < 3; k++) if ([...a.w].filter((w) => top[k].w.has(w)).length >= 3) alike++
    a.x.h -= alike * 7
  }
  return scored.sort((a, b) => b.h - a.h).map((x) => x.s)
}

// What the long-form outlets file that is not a feature: daily roundups, newsletters, event notes, video.
const NOT_FEATURE = /^the download\b|video friday|^(daily|weekly) |newsletter|podcast|roundup|\bepisode\b|^(watch|video|listen|audio)\b|\barchives?$|the week in|this week.s|\breading list\b|what.s next in tech|\bwebinar\b|most.read|top \d+ |\d+ (most|best)|\bcrossword\b|\bpuzzle|roundtables?|\bmembers?.only\b|(holiday|winter) (break|schedule)|^20\d\d\.\d+|on video:|year in review|(stories|books) of|\binterview with\b.*earnings/i
export function isByteLongRead(s: Story): boolean {
  if (sourceById(s.sourceId).mag !== 'features') return false
  if (s.minutes !== undefined && s.minutes < 5) return false
  // The Economist's science desk also writes about digestifs.
  if (!/^b-(quanta|spectrum|chips)$/.test(s.sourceId) && !s.tags.some((t) => t !== 'feature' && t !== 'breaking')) return false
  return !NOT_FEATURE.test(s.title) && s.title.trim().split(/\s+/).length > 2
}
const KEEP_DAYS = 12
/** The shelf: one feature from each outlet, newest first, then everyone's second. */
export function byteLongReads(list: Story[], outlet: (s: Story) => string, now = Date.now()): Story[] {
  const by = new Map<string, Story[]>()
  const fresh = list.filter((s) => isByteLongRead(s) && now - new Date(s.publishedAt).getTime() < KEEP_DAYS * 864e5).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  for (const s of fresh) by.set(outlet(s), [...(by.get(outlet(s)) ?? []), s])
  const rows = [...by.values()]
  return Array.from({ length: Math.max(0, ...rows.map((r) => r.length)) }, (_, i) => rows.flatMap((r) => (r[i] ? [r[i]] : []))).flat()
}
