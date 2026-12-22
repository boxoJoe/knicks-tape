// Two more voices for the crowd, each switched on by a key Joe adds:
//
// Reddit game threads (r/NYKnicks, r/NYYankees, r/NYGiants, r/MMA, r/golf).
//   Needs a Reddit "installed app" client ID: repo variable REDDIT_CLIENT_ID,
//   or REDDIT_APP_ID below. That kind of ID isn't secret (Reddit issues it to
//   apps that run on people's phones), so it ships in the page. The app gets an
//   anonymous, read-only token with it and reads the newest comments of the
//   live game thread.
//
// YouTube watch-along chat (Knicks Fan TV, Knicks Film School, Talkin' Yanks,
//   Talkin' Giants and more; see CROWD in crowd.ts). Needs a YouTube Data API key
//   restricted to boxojoe.github.io: repo variable YOUTUBE_API_KEY. Free quota
//   is 10,000 units a day. Finding uploads costs ~1 unit a channel every 8
//   minutes; reading chat ~5 units a stream per refresh, up to the 5 busiest
//   streams, so one 3-hour game left open is about 7,000 units.
//
// YouTube comments (Knicks Tape, all week): the newest comments on the same
//   channels' latest postgame, reaction and news videos. 1 unit a video.
import type { Post } from './types'

const env = (import.meta as { env?: Record<string, string | undefined> }).env ?? {}
/** Paste Joe's Reddit app ID here if he sends it in chat instead of setting the repo variable. */
const REDDIT_APP_ID = ''
const REDDIT_ID = env.VITE_REDDIT_CLIENT_ID || REDDIT_APP_ID
const YT_KEY = env.VITE_YOUTUBE_API_KEY || ''

export const crowdKeys = { reddit: !!REDDIT_ID, youtube: !!YT_KEY }

// ---------- Reddit ----------
interface RToken {
  token: string
  until: number
}
const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k)
    } catch {
      return null
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v)
    } catch {
      /* private mode */
    }
  },
}

async function redditToken(): Promise<string> {
  const saved = JSON.parse(store.get('crowd.rtoken') || 'null') as RToken | null
  if (saved && saved.until > Date.now() + 60e3) return saved.token
  let device = store.get('crowd.rdevice')
  if (!device) {
    device = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')
    store.set('crowd.rdevice', device)
  }
  const r = await fetch('https://www.reddit.com/api/v1/access_token', {
    method: 'POST',
    // Reddit's CORS allows only the Authorization header; a URLSearchParams body sets a form content type, which needs no permission.
    headers: { Authorization: `Basic ${btoa(`${REDDIT_ID}:`)}` },
    body: new URLSearchParams({ grant_type: 'https://oauth.reddit.com/grants/installed_client', device_id: device }),
  })
  if (!r.ok) throw new Error(`reddit token ${r.status}`)
  const j = (await r.json()) as { access_token: string; expires_in: number }
  store.set('crowd.rtoken', JSON.stringify({ token: j.access_token, until: Date.now() + j.expires_in * 1e3 }))
  return j.access_token
}

async function reddit<T>(path: string): Promise<T> {
  const token = await redditToken()
  const r = await fetch(`https://oauth.reddit.com${path}${path.includes('?') ? '&' : '?'}raw_json=1`, { headers: { Authorization: `Bearer ${token}` } })
  if (r.status === 401) store.set('crowd.rtoken', 'null')
  if (!r.ok) throw new Error(`reddit ${r.status}`)
  return r.json() as Promise<T>
}

interface RPost {
  kind: string
  data: { id: string; title: string; created_utc: number; stickied?: boolean; author?: string; body?: string; score?: number; permalink?: string; replies?: unknown }
}
type Listing = { data: { children: RPost[] } }

const threadCache = new Map<string, { at: number; id: string | null; title?: string }>()

/** The live game thread (or, after the game, the post-game thread) of a subreddit. */
async function findThread(cfg: { sub: string; live: RegExp; post?: RegExp }, since: number, live: boolean) {
  const c = threadCache.get(cfg.sub)
  if (c && Date.now() - c.at < 5 * 60e3) return c
  const [hot, fresh] = await Promise.all([reddit<Listing>(`/r/${cfg.sub}/hot?limit=15`), reddit<Listing>(`/r/${cfg.sub}/new?limit=100`)])
  const posts = [...hot.data.children, ...fresh.data.children].map((c) => c.data).filter((p) => p.created_utc * 1e3 > since - 6 * 36e5)
  const isPost = (t: string) => !!cfg.post?.test(t)
  const pick = (want: (t: string) => boolean) => posts.filter((p) => want(p.title)).sort((a, b) => b.created_utc - a.created_utc)[0]
  const during = pick((t) => cfg.live.test(t) && !isPost(t))
  const after = cfg.post ? pick(isPost) : undefined
  const t = live ? during ?? after : after ?? during
  const out = { at: Date.now(), id: t?.id ?? null, title: t?.title }
  threadCache.set(cfg.sub, out)
  return out
}

export async function fetchRedditThread(cfg: { sub: string; live: RegExp; post?: RegExp }, since: number, live: boolean): Promise<Post[]> {
  if (!REDDIT_ID) return []
  const t = await findThread(cfg, since, live)
  if (!t.id) return []
  const [, comments] = await reddit<[Listing, Listing]>(`/comments/${t.id}?sort=new&limit=200&depth=1`)
  return comments.data.children
    .filter((c) => c.kind === 't1' && c.data.author && c.data.author !== 'AutoModerator' && c.data.body && !/^\[(deleted|removed)\]$/.test(c.data.body))
    .map((c) => ({
      id: `rd-${c.data.id}`,
      handle: `u/${c.data.author}`,
      name: `u/${c.data.author}`,
      text: c.data.body!.replace(/\s*\n+\s*/g, ' ').trim(),
      createdAt: new Date(c.data.created_utc * 1e3).toISOString(),
      url: `https://www.reddit.com${c.data.permalink}`,
      likes: Math.max(0, (c.data.score ?? 1) - 1),
      reposts: 0,
      replies: 0,
      via: 'reddit' as const,
    }))
}

// ---------- YouTube live chat ----------
const YT = 'https://www.googleapis.com/youtube/v3'

async function yt<T>(path: string): Promise<T> {
  const r = await fetch(`${YT}${path}&key=${YT_KEY}`)
  if (!r.ok) throw new Error(`youtube ${r.status}`)
  return r.json() as Promise<T>
}

/**
 * What these channels put up in the last few days. Cheap on quota: each channel's
 * uploads list (1 unit; a live stream sits at the top while it runs), then one
 * videos call per 50 of them (1 unit). Re-checked every 8 minutes and shared by
 * the live chat and the video comments.
 */
type Channel = { id: string; name: string; match?: RegExp }
interface Upload {
  id: string
  channel: string
  title: string
  at: number
  streamed: boolean
  comments: number
  /** Set while the stream is live. */
  chat?: string
  viewers: number
}
const DAY = 864e5
const RECHECK = 8 * 60e3
const uploadCache = new Map<string, { at: number; list: Promise<Upload[]> }>()

function uploads(channels: Channel[]): Promise<Upload[]> {
  const key = channels.map((c) => c.id).join(',')
  const c = uploadCache.get(key)
  if (c && Date.now() - c.at < RECHECK) return c.list
  const list = findUploads(channels)
  uploadCache.set(key, { at: Date.now(), list })
  list.catch(() => uploadCache.delete(key))
  return list
}

async function findUploads(channels: Channel[]): Promise<Upload[]> {
  const recent = await Promise.all(
    channels.map((ch) =>
      yt<{ items: { snippet: { publishedAt: string; resourceId: { videoId: string } } }[] }>(`/playlistItems?part=snippet&maxResults=12&playlistId=UU${ch.id.slice(2)}`)
        .then((r) => r.items.filter((i) => Date.now() - new Date(i.snippet.publishedAt).getTime() < 3 * DAY).map((i) => ({ ch, video: i.snippet.resourceId.videoId })))
        .catch(() => []),
    ),
  )
  const cand = [...new Map(recent.flat().map((x) => [x.video, x])).values()]
  const out: Upload[] = []
  for (let i = 0; i < cand.length; i += 50) {
    const part = cand.slice(i, i + 50)
    const v = await yt<{
      items: {
        id: string
        snippet: { title: string; publishedAt: string; liveBroadcastContent: string }
        statistics?: { commentCount?: string }
        liveStreamingDetails?: { activeLiveChatId?: string; concurrentViewers?: string }
      }[]
    }>(`/videos?part=snippet,statistics,liveStreamingDetails&id=${part.map((x) => x.video).join(',')}`)
    for (const it of v.items) {
      const ch = part.find((x) => x.video === it.id)!.ch
      if (it.snippet.liveBroadcastContent === 'upcoming' || (ch.match && !ch.match.test(it.snippet.title))) continue
      out.push({
        id: it.id,
        channel: ch.name,
        title: it.snippet.title,
        at: new Date(it.snippet.publishedAt).getTime(),
        streamed: !!it.liveStreamingDetails,
        comments: Number(it.statistics?.commentCount ?? 0),
        chat: it.snippet.liveBroadcastContent === 'live' ? it.liveStreamingDetails?.activeLiveChatId : undefined,
        viewers: Number(it.liveStreamingDetails?.concurrentViewers ?? 0),
      })
    }
  }
  return out
}

/** The busiest streams on now (by people watching), so the net is wide but the chat calls stay inside the free daily quota. */
const liveNow = async (channels: Channel[]) => (await uploads(channels)).filter((u) => u.chat).sort((a, b) => b.viewers - a.viewers).slice(0, 5)

/** Is any of these channels streaming? (Pregame shows, postgame shows, off-day call-ins.) */
export const anyLiveChat = async (channels: Channel[]) => crowdKeys.youtube && (await liveNow(channels).catch(() => [])).length > 0

const REACTION = /post ?-?game|postcast|reaction|recap|live|watch ?-?along|highlights & analysis/i
const commentCache = new Map<string, { at: number; posts: Post[] }>()

interface CommentThread {
  id: string
  snippet: { totalReplyCount: number; topLevelComment: { snippet: { textOriginal: string; authorDisplayName: string; authorProfileImageUrl?: string; likeCount: number; publishedAt: string } } }
}

/**
 * The newest comments on the channels' latest videos: postgame and reaction
 * shows first, then whatever is drawing the most talk; at most 3 videos a
 * channel. 1 unit a video, up to 14 videos, every 8 minutes.
 */
export async function fetchVideoComments(channels: Channel[]): Promise<Post[]> {
  if (!YT_KEY || !channels.length) return []
  const per = new Map<string, number>()
  const score = (u: Upload) => (u.comments * (u.streamed || REACTION.test(u.title) ? 3 : 1)) / ((Date.now() - u.at) / DAY + 0.25)
  const picks = (await uploads(channels))
    .filter((u) => u.comments > 0)
    .sort((a, b) => score(b) - score(a))
    .filter((u) => {
      const n = (per.get(u.channel) ?? 0) + 1
      per.set(u.channel, n)
      return n <= 3
    })
    .slice(0, 14)
  const lists = await Promise.all(
    picks.map(async (u) => {
      const c = commentCache.get(u.id)
      if (c && Date.now() - c.at < RECHECK) return c.posts
      try {
        const r = await yt<{ items: CommentThread[] }>(`/commentThreads?part=snippet&order=time&maxResults=100&textFormat=plainText&videoId=${u.id}`)
        const posts = r.items.map((t) => toComment(t, u)).filter((p) => p.text.length > 7 && /[a-z]{2}/i.test(p.text) && !/https?:|www\./i.test(p.text))
        commentCache.set(u.id, { at: Date.now(), posts })
        return posts
      } catch {
        return c?.posts ?? [] // comments turned off, or out of quota
      }
    }),
  )
  return lists.flat()
}

function toComment(t: CommentThread, u: Upload): Post {
  const s = t.snippet.topLevelComment.snippet
  const name = s.authorDisplayName.replace(/^@/, '')
  return {
    id: `ytc-${t.id}`,
    handle: name,
    name,
    text: s.textOriginal.replace(/\s*\n+\s*/g, ' ').trim(),
    createdAt: s.publishedAt,
    url: `https://www.youtube.com/watch?v=${u.id}&lc=${t.id}`,
    likes: s.likeCount,
    reposts: 0,
    replies: t.snippet.totalReplyCount,
    avatar: s.authorProfileImageUrl,
    via: 'ytcomment',
    on: `${u.channel}: ${u.title}`,
  }
}

interface ChatMsg {
  id: string
  snippet: { type: string; publishedAt: string; displayMessage?: string }
  authorDetails: { channelId: string; displayName: string; profileImageUrl?: string; isChatModerator?: boolean; isChatOwner?: boolean }
}

export async function fetchLiveChats(channels: Channel[]): Promise<Post[]> {
  if (!YT_KEY || !channels.length) return []
  const chats = await liveNow(channels)
  const lists = await Promise.allSettled(chats.map((c) => yt<{ items: ChatMsg[] }>(`/liveChat/messages?liveChatId=${encodeURIComponent(c.chat!)}&part=snippet,authorDetails&maxResults=200`).then((r) => r.items.map((m) => ({ m, c })))))
  return lists
    .flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
    .filter(({ m }) => m.snippet.type === 'textMessageEvent' && (m.snippet.displayMessage ?? '').trim().length > 3 && !/https?:|www\./i.test(m.snippet.displayMessage ?? ''))
    .map(({ m, c }) => ({
      id: `yt-${m.id}`,
      handle: m.authorDetails.displayName.replace(/^@/, ''),
      name: m.authorDetails.displayName.replace(/^@/, ''),
      text: m.snippet.displayMessage!.trim(),
      createdAt: m.snippet.publishedAt,
      url: `https://www.youtube.com/watch?v=${c.id}`,
      likes: 0,
      reposts: 0,
      replies: 0,
      avatar: m.authorDetails.profileImageUrl,
      via: 'youtube' as const,
      on: `${c.channel}: ${c.title}`,
    }))
}
