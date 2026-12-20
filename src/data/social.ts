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
    record: { text: string; createdAt: string; reply?: unknown }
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
  text: (p.record.text || p.embed?.external?.title || '').replace(/\s*[\n\u2028]+\s*/g, ' '),
  createdAt: p.record.createdAt,
  url: `https://bsky.app/profile/${p.author.handle}/post/${p.uri.split('/').pop()}`,
  likes: p.likeCount ?? 0,
  reposts: p.repostCount ?? 0,
  replies: p.replyCount ?? 0,
  avatar: p.author.avatar,
  image: p.embed?.images?.[0]?.thumb ?? p.embed?.external?.thumb,
  linkTitle: p.record.text ? p.embed?.external?.title?.trim() || undefined : undefined,
  linkText: p.embed?.external?.description?.trim().slice(0, 400) || undefined,
  long: /\n/.test(p.record.text) ? p.record.text.replace(/\n{3,}/g, '\n\n').trim() : undefined,
})

/** Latest original posts (no replies, no reposts) from one account. */
export async function fetchAuthorPosts(acct: Account, get: Fetcher, limit = 15): Promise<Post[]> {
  const raw = await get(`${BSKY}/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(acct.handle)}&limit=${limit}&filter=posts_no_replies`)
  const { feed } = JSON.parse(raw) as { feed: BskyFeedItem[] }
  const cutoff = Date.now() - (acct.days ?? 10) * 864e5 // keep the beat fresh: last 10 days (per account)
  const only = acct.match ? new RegExp(acct.match, 'i') : null
  return feed.filter((i) => !i.reason && !i.post.record.reply && new Date(i.post.record.createdAt).getTime() > cutoff && (!only || only.test(i.post.record.text))).map(toPost).filter((p) => p.text)
}

/** Find accounts by keyword (used to build the BLUESKY list). */
export async function searchAccounts(q: string, get: Fetcher) {
  const raw = await get(`${BSKY}/app.bsky.actor.searchActors?q=${encodeURIComponent(q)}&limit=50`)
  return (JSON.parse(raw) as { actors: { handle: string; displayName?: string; description?: string; followersCount?: number }[] }).actors
}
