// Opinion on The Register: columns, op-eds and editorials from the key papers. They have
// their own tab, and run on the live wire while its Opinion switch is on. Everywhere else
// (front page, breaking, most covered, the desks) is reporting only.
import { sourceById } from './sources.ts'
import type { Source, Story } from './types.ts'

/** Hours a piece stays on file: long enough to carry the weekend papers into the week. */
export const OPINION_KEEP_H = 4 * 24

const opinionSource = (id: string) => !!sourceById(id).desk?.includes('opinion')
// The papers' own opinion sections, wherever a news feed happens to mix one in.
const SECTION = /\/\/(www\.)?(wsj|washingtonpost|bloomberg|ft|thehill|latimes|aljazeera)\.com\/opinions?\/|\/\/(www\.)?nytimes\.com\/(\d{4}\/\d\d\/\d\d\/|interactive\/\d{4}\/\d\d\/\d\d\/)?opinion\/|\/\/(www\.)?usatoday\.com\/story\/opinion\/|\/commentisfree\/|\/\/(www\.)?theatlantic\.com\/ideas\/|\/\/(www\.)?economist\.com\/leaders\//
const LABEL = /^(opinion|op-ed|editorial|commentary|guest essay|contributor)\s*[|:]\s*/i
const TAIL = /\s*\|\s*(opinion|editorial|commentary)\s*$/i

/** A column, op-ed or editorial, by its source, its address or its label. A poll of public opinion is news. */
export const isOpinion = (s: Story) => opinionSource(s.sourceId) || SECTION.test(s.url) || LABEL.test(s.title) || TAIL.test(s.title)

/** What opinion sections file that nobody argues in: letters pages, video clips, cartoons, games, sign-up pages. */
const NOT_A_PIECE = /^letters?\b|letters? to the editor|\| letters?$|^video:|^(watch|listen):|cartoon|\bcomic\b|crossword|^first dog on the moon|^pepper ?… ?and salt|\| page \d+$|^opinion \+ |^sign up\b|^subscribe\b|newsletter|^(opinion|opinions|editorials?|columnists?|commentary)$/i

// News search also lists section and series pages, whose "headlines" are a word or three.
const piece = (s: Story) => !NOT_A_PIECE.test(s.title.trim()) && !(/news\.google\.com/.test(s.url) && s.title.trim().split(/\s+/).length < 4)

/** An opinion feed's own list, without the filler. */
export const opinionPieces = (list: Story[]) => list.filter(piece)
export const isOpinionSource = (src: Source) => !!src.desk?.includes('opinion')

/** The headline without the "Opinion |" label, and the writer the Guardian's search results put after it. */
function tidy(s: Story): Story {
  let title = s.title.replace(LABEL, '').replace(TAIL, '').trim()
  let author = s.author
  const by = s.sourceId === 'r-op-guardian' && title.match(/^(.+) \| ([^|]{4,60})$/)
  if (by) {
    title = by[1]
    author ??= by[2]
  }
  // An opinion is never breaking news, whatever words its headline uses.
  const tags = [...new Set([...s.tags.filter((t) => t !== 'breaking'), 'opinion' as const])]
  return { ...s, title: title || s.title, author, tags }
}

/** Marks opinion pieces and lists each once: a paper's opinion feed, its news feed and a news search can all carry it. */
export function sortOpinion(all: Story[], outlet: (s: Story) => string): Story[] {
  const key = (s: Story) => `${outlet(s).toLowerCase().replace(/^the /, '')}|${s.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')}`
  const out = all.filter((s) => !isOpinion(s) || piece(s)).map((s) => (isOpinion(s) ? tidy(s) : s.tags.includes('opinion') ? { ...s, tags: s.tags.filter((t) => t !== 'opinion') } : s))
  // The magazine's copy is the one on the Long reads shelf; the next best says what the piece is about.
  const worth = (s: Story) => (sourceById(s.sourceId).mag ? 4 : 0) + (s.dek ? 2 : 0) + (s.author ? 1 : 0)
  const best = new Map<string, Story>()
  for (const s of out) {
    if (!s.tags.includes('opinion')) continue
    const b = best.get(key(s))
    if (!b || worth(s) > worth(b)) best.set(key(s), s)
  }
  return out.filter((s) => !s.tags.includes('opinion') || best.get(key(s)) === s)
}
