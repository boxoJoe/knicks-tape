// Reader mode: pull the article text out of a story's web page, the same way
// Safari Reader does (Mozilla Readability). Runs on demand when a story opens,
// keeps only the text, and caches it on the device. Paywalled outlets are never
// fetched – those open in the browser where your own subscription applies.
import { Readability } from "@mozilla/readability"
import { paragraphs, type Fetcher } from './adapters.ts'
import type { Source, Story } from './types'

const PAYWALLED = /athletic|newsday|new york times|nytimes|wall street|wsj|daily news|bloomberg|washington post/i
const JUNK = /^(see more|play\b|watch\b|read more|related|advertisement|subscribe|sign up|follow us|click here|getty images|photo:|credit:|\(ap photo|this story has been)/i

export function canExtract(story: Story, src: Source) {
  if (story.full || src.access !== 'free') return false
  if (src.id === 'gnews' || src.id === 'reddit') return false // aggregator links can't be resolved on-device
  return !PAYWALLED.test(`${story.outlet ?? ''} ${story.url}`)
}

/** `parse` turns HTML into a Document: DOMParser in the app, linkedom in Node. */
export async function extractText(url: string, get: Fetcher, parse: (html: string) => Document): Promise<string[] | null> {
  const html = await get(url)
  const doc = parse(html)
  const article = new Readability(doc, { charThreshold: 400 }).parse()
  if (!article?.content) return null
  const body = paragraphs(article.content).filter((p) => !JUNK.test(p) && !/\(\d+:\d{2}\)$/.test(p) && !(p.length < 90 && /[A-Z][a-z]{2} \d{1,2}, \d{4}/.test(p)) && (p.length > 40 || /[.!?”"]$/.test(p)))
  const words = body.join(' ').split(/\s+/).length
  return words > 120 ? body : null
}

export const browserParse = (html: string) => new DOMParser().parseFromString(html, 'text/html')
