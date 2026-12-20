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
//   restricted to boxojoe.github.io: repo variable YOUTUBE_API_KEY. Only used
//   while a game is live. Finding streams costs ~1 unit per channel every 5
//   minutes; reading chat ~5 units a stream per refresh, up to the 5 busiest
//   streams, which keeps a 3-hour game well inside the free 10,000 units a day.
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
const liveCache = new Map<string, { at: number; chats: { chat: string; video: string; title: string; viewers: number }[] }>()

async function yt<T>(path: string): Promise<T> {
  const r = await fetch(`${YT}${path}&key=${YT_KEY}`)
  if (!r.ok) throw new Error(`youtube ${r.status}`)
  return r.json() as Promise<T>
}

/**
 * Live streams on these channels right now. Cheap on quota: each channel's
 * uploads list (1 unit; a live stream sits at the top while it runs), then one
 * videos call for all of them (1 unit). Re-checked every 5 minutes. Keeps the
 * busiest streams (by people watching), so the net is wide but the chat calls
 * stay inside the free daily quota.
 */
type Channel = { id: string; name: string; match?: RegExp }
async function liveChats(channels: Channel[]) {
  const key = channels.map((c) => c.id).join(',')
  const c = liveCache.get(key)
  if (c && Date.now() - c.at < 5 * 60e3) return c.chats
  const recent = await Promise.all(
    channels.map((ch) =>
      yt<{ items: { snippet: { publishedAt: string; resourceId: { videoId: string } } }[] }>(`/playlistItems?part=snippet&maxResults=5&playlistId=UU${ch.id.slice(2)}`)
        .then((r) => r.items.filter((i) => Date.now() - new Date(i.snippet.publishedAt).getTime() < 2 * 864e5).map((i) => ({ ch, video: i.snippet.resourceId.videoId })))
        .catch(() => []),
    ),
  )
  const cand = [...new Map(recent.flat().map((x) => [x.video, x])).values()]
  let chats: { chat: string; video: string; title: string; viewers: number }[] = []
  for (let i = 0; i < cand.length; i += 50) {
    const part = cand.slice(i, i + 50)
    const v = await yt<{ items: { id: string; snippet: { title: string; liveBroadcastContent: string }; liveStreamingDetails?: { activeLiveChatId?: string; concurrentViewers?: string } }[] }>(
      `/videos?part=snippet,liveStreamingDetails&id=${part.map((x) => x.video).join(',')}`,
    )
    for (const it of v.items) {
      const ch = part.find((x) => x.video === it.id)!.ch
      const chat = it.liveStreamingDetails?.activeLiveChatId
      if (it.snippet.liveBroadcastContent !== 'live' || !chat || (ch.match && !ch.match.test(it.snippet.title))) continue
      chats.push({ chat, video: it.id, title: it.snippet.title, viewers: Number(it.liveStreamingDetails?.concurrentViewers ?? 0) })
    }
  }
  chats = chats.sort((a, b) => b.viewers - a.viewers).slice(0, 5)
  liveCache.set(key, { at: Date.now(), chats })
  return chats
}

interface ChatMsg {
  id: string
  snippet: { type: string; publishedAt: string; displayMessage?: string }
  authorDetails: { channelId: string; displayName: string; profileImageUrl?: string; isChatModerator?: boolean; isChatOwner?: boolean }
}

export async function fetchLiveChats(channels: Channel[]): Promise<Post[]> {
  if (!YT_KEY || !channels.length) return []
  const chats = await liveChats(channels)
  const lists = await Promise.allSettled(chats.map((c) => yt<{ items: ChatMsg[] }>(`/liveChat/messages?liveChatId=${encodeURIComponent(c.chat)}&part=snippet,authorDetails&maxResults=200`).then((r) => r.items.map((m) => ({ m, c })))))
  return lists
    .flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
    .filter(({ m }) => m.snippet.type === 'textMessageEvent' && (m.snippet.displayMessage ?? '').trim().length > 3 && !/https?:|www\./i.test(m.snippet.displayMessage ?? ''))
    .map(({ m, c }) => ({
      id: `yt-${m.id}`,
      handle: m.authorDetails.displayName.replace(/^@/, ''),
      name: m.authorDetails.displayName.replace(/^@/, ''),
      text: m.snippet.displayMessage!.trim(),
      createdAt: m.snippet.publishedAt,
      url: `https://www.youtube.com/watch?v=${c.video}`,
      likes: 0,
      reposts: 0,
      replies: 0,
      avatar: m.authorDetails.profileImageUrl,
      via: 'youtube' as const,
    }))
}
