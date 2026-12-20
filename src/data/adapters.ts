// Feed adapters: turn raw RSS / Atom / Reddit JSON into Story objects.
// Pure string parsing (no DOM), so the same code runs in the iOS app, the
// browser and Node (scripts/snapshot-feeds.mjs).
import type { Source, Story, StoryTag } from './types'

export type Fetcher = (url: string) => Promise<string>

// ---------- tiny XML helpers ----------
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', mdash: '—', ndash: '–', hellip: '…' }
export const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m)

const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'))
  return m ? decode(m[1]).trim() : ''
}
const attr = (xml: string, name: string, a: string) => xml.match(new RegExp(`<${name}[^>]*\\s${a}="([^"]*)"`, 'i'))?.[1] ?? ''

/** HTML → plain-text paragraphs. Drops scripts, embeds, figures and boilerplate. */
export function paragraphs(html: string): string[] {
  const clean = decode(html)
    .replace(/<(script|style|figure|iframe|blockquote class="twitter[^"]*"|aside)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
  const parts = clean.split(/<\/p>|<\/h[1-6]>|<\/li>|\n{2,}/i)
  return parts
    .map((p) => decode(p.replace(/<\/?(a|span|em|strong|b|i|u|sup|sub|abbr|time)\b[^>]*>/gi, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim())
    .filter((p) => p.length > 1 && !/^(the post .* appeared first on|read more|related:|follow .* on|subscribe)/i.test(p))
}

// ---------- classification ----------
const KNICKS = /knick|brunson|karl-anthony towns|anunoby|mikal bridges|josh hart|mcbride|tyler kolek|yabusele|dadiet|madison square garden/i
export const PLAYER_NAMES: Record<string, RegExp> = {
  brunson: /brunson/i, towns: /towns\b|\bkat\b/i, anunoby: /anunoby|\bog\b/i, bridges: /mikal|bridges/i, hart: /josh hart|\bhart\b/i,
  mcbride: /mcbride|deuce/i, shamet: /shamet/i, kolek: /kolek/i, clarkson: /clarkson/i, alvarado: /alvarado/i, drummond: /drummond/i,
  wiseman: /wiseman/i, knecht: /knecht/i, dadiet: /dadiet/i, diawara: /diawara/i,
}
/** Regex a league-wide feed is filtered by, if any. */
export const relevance = (src: Source) => (src.feed?.match ? new RegExp(src.feed.match, 'i') : src.feed?.knicksOnly ? KNICKS : null)

// UFC: bookings and fight talk are the "rumors"; pull-outs are the "injuries".
function ufcTags(text: string): StoryTag[] {
  const t: StoryTag[] = []
  if (/in talks|targeted|targeting|verbal|agreement|expected to (face|fight|meet)|booked|set to (face|fight|meet)|re-?booked|sources?:|per sources|deal for|callout|calls out|wants (a |to )?fight|next fight|contract|re-?signs|signs with|released|title shot|rematch|free agen/i.test(text)) t.push('rumor')
  if (/injur|withdraw|pulls? out|out of (ufc|the fight|his|her)|replace(s|d|ment)|medical suspension|surgery|torn|broken|scrapped|cancel+ed|off the card|miss(es|ed) weight|usada|drug test|suspend/i.test(text)) t.push('injury')
  if (/results?|recap|def\.|defeats|beats|knocks? out|\bko\b|tko|submits|submission|scorecard|decision|wins|retains|stuns|upset|post-fight|bonuses/i.test(text)) t.push('game')
  if (/breakdown|analysis|predictions?|picks|odds|betting|preview|film|technique|how |why |ranking|power rank/i.test(text)) t.push('analysis')
  if (/highlight|watch:|video|full fight|face-?off|weigh-?in|media day|press conference/i.test(text)) t.push('highlight')
  if (/press conference|media day|post-fight presser/i.test(text)) t.push('presser')
  return t
}

function tagsFor(text: string, topic?: Source['topic']): StoryTag[] {
  if (topic === 'ufc') return ufcTags(text)
  const t: StoryTag[] = []
  if (/trade|rumou?r|target|interest|deadline|free agen|sign(s|ed|ing)? |extension/i.test(text)) t.push('rumor')
  if (/injur|ankle|knee|hamstring|out for|questionable|day-to-day|sidelined|return(s)? from/i.test(text)) t.push('injury')
  if (/recap|takeaways|grades|beat|fall to|win over|loss to|vs\.?|game thread|preview|observations/i.test(text)) t.push('game')
  if (/film|breakdown|analysis|deep dive|numbers|stats|why |how /i.test(text)) t.push('analysis')
  if (/highlight|watch:|video/i.test(text)) t.push('highlight')
  return t
}
const playersIn = (text: string) => Object.entries(PLAYER_NAMES).filter(([, re]) => re.test(text)).map(([id]) => id)
const hash = (s: string) => {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0
  return (h >>> 0).toString(36)
}

// ---------- parsers ----------
export function parseRss(src: Source, xml: string): Story[] {
  const items = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? []
  const out: Story[] = []
  for (const it of items) {
    let title = tag(it, 'title').replace(/<[^>]+>/g, '')
    let link = tag(it, 'link') || attr(it, 'link', 'href') || src.url
    // Bing News wraps the publisher's address in a redirect: unwrap it.
    const wrapped = link.match(/[?&]url=([^&]+)/)
    if (src.agg === 'bing' && wrapped) link = decodeURIComponent(wrapped[1])
    const date = tag(it, 'pubDate') || tag(it, 'published') || tag(it, 'updated') || tag(it, 'dc:date')
    const author = tag(it, 'dc:creator') || tag(tag(it, 'author') ? it : '', 'name') || tag(it, 'author').replace(/<[^>]+>/g, '')
    const full = tag(it, 'content:encoded') || tag(it, 'content')
    const desc = tag(it, 'description') || tag(it, 'summary')
    let outlet: string | undefined
    if (src.agg === 'gnews') {
      outlet = tag(it, 'source')
      if (outlet && title.endsWith(` - ${outlet}`)) title = title.slice(0, -(outlet.length + 3))
    }
    if (src.agg === 'bing') {
      outlet = tag(it, 'News:Source') || undefined
      try {
        outlet ??= new URL(link).hostname.replace(/^www\./, '')
      } catch {
        /* keep undefined */
      }
    }
    const body = src.agg === 'gnews' ? [] : paragraphs(full || desc)
    const dek = src.agg === 'gnews' ? undefined : (paragraphs(desc)[0] ?? body[0] ?? '').slice(0, 220) || undefined
    const text = `${title} ${dek ?? ''} ${body.slice(0, 4).join(' ')}`
    const cats = (it.match(/<category[^>]*>[\s\S]*?<\/category>/gi) ?? []).map((c) => decode(c.replace(/<[^>]+>/g, ''))).join(' ')
    const only = relevance(src)
    if (only && !only.test(`${title} ${dek ?? ''} ${cats}`)) continue
    const words = body.join(' ').split(/\s+/).length
    const isFull = !!full && words > 120
    out.push({
      id: `${src.id}-${hash(link + title)}`,
      sourceId: src.id,
      title,
      dek: dek && dek !== title ? dek : undefined,
      author: author || undefined,
      url: link,
      publishedAt: new Date(date || Date.now()).toISOString(),
      tags: tagsFor(text, src.topic),
      players: src.topic ? [] : playersIn(text),
      minutes: isFull ? Math.max(1, Math.round(words / 230)) : undefined,
      body: body.length ? body : undefined,
      full: isFull,
      outlet,
      hot: isFull ? 75 : src.agg === 'gnews' ? 45 : src.agg === 'bing' ? 48 : 58,
    })
  }
  return out
}

interface RedditPost { id: string; title: string; permalink: string; created_utc: number; score: number; num_comments: number; selftext?: string; stickied?: boolean; author?: string; link_flair_text?: string }

export function parseReddit(src: Source, raw: string): Story[] {
  const json = JSON.parse(raw) as { data: { children: { data: RedditPost }[] } }
  return json.data.children
    .map((c) => c.data)
    .filter((p) => !p.stickied || /game thread/i.test(p.title))
    .map((p) => ({
      id: `reddit-${p.id}`,
      sourceId: src.id,
      title: decode(p.title),
      dek: `${p.score.toLocaleString()} upvotes · ${p.num_comments.toLocaleString()} comments${p.link_flair_text ? ` · ${p.link_flair_text}` : ''}`,
      author: p.author ? `u/${p.author}` : undefined,
      url: `https://www.reddit.com${p.permalink}`,
      publishedAt: new Date(p.created_utc * 1000).toISOString(),
      tags: tagsFor(p.title, src.topic),
      players: src.topic ? [] : playersIn(p.title),
      body: p.selftext ? paragraphs(p.selftext.replace(/\n\n/g, '</p>')) : undefined,
      hot: Math.min(100, 30 + Math.round(Math.log10(p.score + 1) * 18)),
    }))
}

export async function fetchSource(src: Source, get: Fetcher): Promise<Story[]> {
  if (!src.feed || src.feed.type === 'youtube') return []
  const raw = await get(src.feed.url)
  return src.feed.type === 'reddit' ? parseReddit(src, raw) : parseRss(src, raw)
}
