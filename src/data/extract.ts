// Reader mode: pull the article text out of a story's web page, the same way
// Safari Reader does (Mozilla Readability). Runs on demand when a story opens,
// keeps only the text, and caches it on the device. Paywalled outlets are never
// fetched – those open in the browser where your own subscription applies.
import { paragraphs, type Fetcher } from './adapters.ts'
import type { Source, Story } from './types'

const PAYWALLED = /athletic|newsday|new york times|nytimes|wall street|wsj|daily news|bloomberg|washington post/i
const JUNK = /^(see more|play\b|watch\b|read more|related|advertisement|subscribe|sign up|follow us|click here|getty images|photo:|credit:|\(ap photo|this story has been)/i

export function canExtract(story: Story, src: Source) {
  if (story.full || src.access !== 'free') return false
  if (src.feed?.type === 'page' || /\.pdf($|[?#])/i.test(story.url)) return false // filings and letters: PDFs, not articles
  if (src.agg === 'gnews' || /\/\/news\.google\.com\//.test(story.url) || src.feed?.type === 'reddit') return false // aggregator links can't be resolved on-device
  return !PAYWALLED.test(`${story.outlet ?? ''} ${story.url}`)
}

const clean = (html: string) => paragraphs(html).filter((p) => !JUNK.test(p) && !/\(\d+:\d{2}\)$/.test(p) && !(p.length < 90 && /[A-Z][a-z]{2} \d{1,2}, \d{4}/.test(p)) && (p.length > 40 || /[.!?”"]$/.test(p)))
const enough = (body: string[] | null | undefined): body is string[] => !!body && body.join(' ').split(/\s+/).length > 120

// Method 1: Readability on the article page (what Safari Reader does).
async function fromPage(html: string, parse: (html: string) => Document) {
  // loaded when the first article is read, not with the app
  const { Readability } = await import('@mozilla/readability')
  const article = new Readability(parse(html), { charThreshold: 400 }).parse()
  return article?.content ? clean(article.content) : null
}

// Method 2: the article text many publishers embed for search engines (JSON-LD articleBody).
function fromJsonLd(html: string) {
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (n: any): string | null => {
        if (!n || typeof n !== 'object') return null
        if (typeof n.articleBody === 'string' && n.articleBody.length > 600) return n.articleBody
        for (const v of Array.isArray(n) ? n : Object.values(n)) {
          const r = walk(v)
          if (r) return r
        }
        return null
      }
      const text = walk(JSON.parse(m[1]))
      if (text) return text.split(/\n{1,}|(?<=[.!?”"])\s{2,}/).map((p) => p.trim()).filter((p) => p.length > 1)
    } catch {
      /* not JSON */
    }
  }
  return null
}

// Method 3: the page's AMP version, which is simpler and often parses when the main page does not.
async function fromAmp(html: string, get: Fetcher, parse: (html: string) => Document) {
  const amp = html.match(/<link[^>]+rel=["']amphtml["'][^>]*href=["']([^"']+)["']/i)?.[1] ?? html.match(/<link[^>]+href=["']([^"']+)["'][^>]*rel=["']amphtml["']/i)?.[1]
  return amp ? fromPage(await get(amp), parse) : null
}

// Method 4: WordPress sites publish each post through a public API (works from a web page too).
async function fromWordPress(url: string, get: Fetcher) {
  const u = new URL(url)
  const slug = u.pathname.split('/').filter(Boolean).pop()
  if (!slug || /\.\w+$/.test(slug)) return null
  const posts = JSON.parse(await get(`${u.origin}/wp-json/wp/v2/posts?slug=${encodeURIComponent(slug)}&_fields=content`))
  const html = posts?.[0]?.content?.rendered
  return html ? clean(html) : null
}

/**
 * Tries every method in turn and returns the first that yields a real article.
 * `parse` turns HTML into a Document: DOMParser in the app, linkedom in Node.
 */
export async function extractText(url: string, get: Fetcher, parse: (html: string) => Document): Promise<string[] | null> {
  const html = await get(url).catch(() => null)
  if (html) {
    const tries = [() => fromPage(html, parse), () => fromJsonLd(html), () => fromAmp(html, get, parse)]
    for (const t of tries) {
      try {
        const body = await t()
        if (enough(body)) return body
      } catch {
        /* next method */
      }
    }
  }
  const wp = await fromWordPress(url, get).catch(() => null)
  return enough(wp) ? wp : null
}

/** In a plain web page there is no native networking: ask the publisher directly, which works where they allow it (CORS). */
export const webGet: Fetcher = async (url) => {
  // A secure page may not read plain http addresses, which ESPN's feeds still use for recaps.
  const r = await fetch(url.replace(/^http:/, 'https:'), { credentials: 'omit' })
  if (!r.ok) throw new Error(`${r.status}`)
  return r.text()
}

export const browserParse = (html: string) => new DOMParser().parseFromString(html, 'text/html')
