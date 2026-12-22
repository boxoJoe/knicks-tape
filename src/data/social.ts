// YouTube channel feeds and Bluesky posts. Pure string/JSON parsing, so the
// same code runs in the app and in Node (scripts/snapshot-feeds.ts).
import { decode, type Fetcher } from './adapters.ts'
import type { Account, Post, Source, Video } from './types'

const KNICKS = /knick|brunson|karl-anthony|anunoby|mikal bridges|josh hart|mcbride|kolek|clarkson|yabusele/i
const tag = (xml: string, name: string) => decode(xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'))?.[1] ?? '').trim()
const attr = (xml: string, name: string, a: string) => xml.match(new RegExp(`<${name}[^>]*\\s${a}="([^"]*)"`, 'i'))?.[1] ?? ''

// ---------- YouTube ----------
const PROMO = /sponsor|use code|promo|subscribe|follow (us|me)|patreon|merch|discount|% off|sign up|download|join (this|our)|membership|business inquir|\d{1,2}:\d{2}|^#|chapters|timestamps|links?[:!]|instagram|tiktok|twitter|facebook|apple podcasts|spotify|about msg networks|msg networks inc|connect with|never miss|discord|advertise|sub to|preloaded|game calendar|join the conversation|🎙|📞|^[-–•*]|^\s*$/i
/** First real sentences of a description: no links, sponsor reads, timestamps or hashtags. */
function cleanDescription(d: string, title = '') {
  return d
    .replace(/https?:\/\/\S+/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 3 && !PROMO.test(l) && l !== title)
    .join(' ')
    .slice(0, 320)
}
/** Channel page HTML -> "UC…" id. */
export const channelIdFrom = (html: string) =>
  html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/)?.[1] ?? html.match(/"(?:externalId|channelId)":"(UC[\w-]{22})"/)?.[1] ?? null

export function parseYouTube(src: Source, xml: string): Video[] {
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? []
  return entries
    .map((e) => {
      const id = tag(e, 'yt:videoId')
      return {
        id: `yt-${id}`,
        sourceId: src.id,
        title: tag(e, 'title'),
        description: cleanDescription(tag(e, 'media:description'), tag(e, 'title')),
        url: attr(e, 'link', 'href') || `https://www.youtube.com/watch?v=${id}`,
        publishedAt: new Date(tag(e, 'published')).toISOString(),
        thumb: attr(e, 'media:thumbnail', 'url') || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        views: Number(attr(e, 'media:statistics', 'views')) || undefined,
      }
    })
    .filter((v) => {
      const only = src.feed?.match ? new RegExp(src.feed.match, 'i') : src.feed?.knicksOnly ? KNICKS : null
      return !only || only.test(`${v.title} ${v.description}`)
    })
}

export async function fetchVideos(src: Source, get: Fetcher, knownId?: string | null): Promise<{ videos: Video[]; channelId: string | null }> {
  const channelId = knownId ?? src.feed?.channelId ?? channelIdFrom(await get(src.feed!.url))
  if (!channelId) return { videos: [], channelId: null }
  const xml = await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`)
  return { videos: parseYouTube(src, xml), channelId }
}

// ---------- Bluesky (public AppView, no login) ----------
const BSKY = 'https://public.api.bsky.app/xrpc'

interface BskyFeedItem {
  post: {
    uri: string
    author: { handle: string; displayName?: string; avatar?: string }
    record: { text: string; createdAt: string; reply?: unknown; facets?: { features?: { $type?: string; uri?: string }[] }[] }
    embed?: { images?: { thumb: string }[]; external?: { thumb?: string; title?: string; description?: string; uri?: string } }
    likeCount?: number
    repostCount?: number
    replyCount?: number
  }
  reason?: unknown
}

const toPost = ({ post: p }: BskyFeedItem): Post => ({
  id: p.uri,
  handle: p.author.handle,
  name: p.author.displayName || p.author.handle,
  // A post that is only a link shows the article's headline.
  text: ((/^\s*\S+\.\S+\/\S*\s*$/.test(p.record.text) ? '' : p.record.text) || p.embed?.external?.title || p.record.text).replace(/\s*[\n\u2028]+\s*/g, ' '),
  createdAt: p.record.createdAt,
  url: `https://bsky.app/profile/${p.author.handle}/post/${p.uri.split('/').pop()}`,
  likes: p.likeCount ?? 0,
  reposts: p.repostCount ?? 0,
  replies: p.replyCount ?? 0,
  avatar: p.author.avatar,
  image: p.embed?.images?.[0]?.thumb ?? p.embed?.external?.thumb,
  linkTitle: p.record.text ? p.embed?.external?.title?.trim() || undefined : undefined,
  linkText: p.embed?.external?.description?.trim().slice(0, 400) || undefined,
  link: p.embed?.external?.uri || p.record.facets?.flatMap((f) => f.features ?? []).find((f) => f.$type === 'app.bsky.richtext.facet#link' && f.uri)?.uri || undefined,
  long: /\n/.test(p.record.text) ? p.record.text.replace(/\n{3,}/g, '\n\n').trim() : undefined,
})

/**
 * Latest original posts (no replies, no reposts) from one account. With `min`,
 * a quiet account still shows its newest posts, so everyone listed is on the beat.
 */
export async function fetchAuthorPosts(acct: Account, get: Fetcher, limit = 15): Promise<Post[]> {
  const ask = Math.max(limit, acct.scan ?? 0, acct.min ? 40 : 0)
  const raw = await get(`${BSKY}/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(acct.handle)}&limit=${ask}&filter=posts_no_replies`)
  const { feed } = JSON.parse(raw) as { feed: BskyFeedItem[] }
  const cutoff = Date.now() - (acct.days ?? 10) * 864e5 // keep the beat fresh: last 10 days (per account)
  const only = acct.match ? new RegExp(acct.match, 'i') : null
  const own = feed.filter((i) => !i.reason && !i.post.record.reply && (i.post.record.text || i.post.embed?.external?.title))
  const onTopic = own.filter((i) => !only || only.test(`${i.post.record.text} ${i.post.embed?.external?.title ?? ''}`))
  const fresh = onTopic.filter((i) => new Date(i.post.record.createdAt).getTime() > cutoff)
  const min = acct.min ?? 0
  if (fresh.length >= min) return fresh.slice(0, Math.max(limit, min)).map(toPost).filter((p) => p.text)
  // Quiet account: newest on-topic posts of any age first, then whatever it posted last.
  const like = acct.prefer ? new RegExp(acct.prefer, 'i') : null
  const best = like ? onTopic.filter((i) => like.test(`${i.post.record.text} ${i.post.embed?.external?.title ?? ''}`)) : onTopic
  const keep = [...new Set([...fresh, ...best, ...onTopic, ...own])].slice(0, min)
  return keep.map(toPost).filter((p) => p.text)
}

/** Find accounts by keyword (used to build the BLUESKY list). */
export async function searchAccounts(q: string, get: Fetcher) {
  const raw = await get(`${BSKY}/app.bsky.actor.searchActors?q=${encodeURIComponent(q)}&limit=50`)
  return (JSON.parse(raw) as { actors: { handle: string; displayName?: string; description?: string; followersCount?: number }[] }).actors
}
