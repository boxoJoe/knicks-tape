// The crowd: live fan reactions on Game Day, from public Bluesky community
// feeds (custom feeds fans built for each team or sport). Read straight from
// Bluesky's public AppView in the browser and the iOS app (CORS open, no login,
// no key), so it keeps working on GitHub Pages without anything else running.
// Bluesky's keyword search needs a login now (403 without one), which is why
// this reads curated feeds instead. Reddit game threads and YouTube watch-along
// chats join in once Joe's Reddit app ID / YouTube key are in (crowd-live.ts).
import type { Brand } from '../brand'
import type { Post } from './types'
import { BLUESKY } from './sources'
import { fetchLiveChats, fetchRedditThread, fetchVideoComments } from './crowd-live'
import { NBA_TEAMS, nbaTeam } from './nba-teams'

const BSKY = 'https://public.api.bsky.app/xrpc'
const at = (did: string, rkey: string) => `at://did:plc:${did}/app.bsky.feed.generator/${rkey}`

export interface CrowdConfig {
  /** Community feeds, best first. `match`: keep only this feed's posts that match (a league-wide feed during one game). */
  feeds: { uri: string; name: string; match?: RegExp }[]
  /** Posts must match this (plus the game's own words) when set; for feeds that wander off topic. */
  topic?: RegExp
  /** Reddit: the subreddit and how its live thread is titled (needs Joe's Reddit app ID). */
  reddit?: { sub: string; live: RegExp; post?: RegExp }
  /** YouTube channels that stream watch-alongs; their live chat joins in (needs Joe's YouTube key). */
  youtube?: { id: string; name: string; match?: RegExp }[]
  /** Those channels all week: comments on their latest videos, and live chat whenever one of them streams, game or not. */
  videos?: boolean
  /** Stay on the team: a post must match, or be a quick reaction from someone whose other posts do (see onTeam). */
  about?: RegExp
  /** Accounts that aren't fans talking (news tickers, weather, odds bots). */
  mute?: RegExp
  /** This brand's beat writers have their own list, so leave them out of the crowd. */
  beat?: boolean
  /** How far back to go when no game is on (default 12 hours). */
  hours?: number
}

// Picked 2026-12-20 by reading each feed: volume, how many distinct fans, spam.
export const CROWD: Partial<Record<Brand, CrowdConfig>> = {
  knicks: {
    feeds: [
      { uri: at('mdcqnpzmagixmunf4l6xpihq', 'aaan4i3i4qawu'), name: 'New York Knicks (#KnicksSky)' },
      { uri: at('hiir25vfvvwa6dmti5mu2gah', 'nba-knicks-li'), name: 'New York Knicks (Live)' },
      { uri: at('befmqee65snuf5sbe6j3gkqj', 'new-york-knicks'), name: 'New York Knicks' },
      { uri: at('aeix5u7myob5u3yzlpxggxnu', 'nba-ny'), name: 'Knicks, 2nd Screen' },
      { uri: at('ygvuw3tg5gsy73wpggfz3oj4', 'orangeblueski'), name: 'Orange & Blue Skies' },
      { uri: at('dnne5gbk6yjt4ej7as4x3ikl', 'knicks'), name: 'Knicks' },
      { uri: at('dnne5gbk6yjt4ej7as4x3ikl', 'jalen-brunson'), name: 'Jalen Brunson' },
      { uri: at('6nkng5626orolzuyvuzocl4e', 'posting-and-t'), name: 'Posting And Toasting' },
    ],
    about: /knick|\bnyk\b|new ?york ?forever|brunson|\bkat\b|\btowns\b|anunoby|\bog\b|mikal|bridges|\bhart\b|mcbride|deuce|kolek|shamet|clarkson|alvarado|drummond|wiseman|dadiet|diawara|knecht|mike brown|coach brown|leon rose|thibs|dolan|\bmsg\b|the garden/i,
    mute: /bot\b|sportswire|cavs|cleveland|^(ridgewoodweather|the-rundown-gg|beyondthestandings|nowbreezing|sideeyesports|courtside\w+|bbmalerts|nbascores|nbastat|nba\.lob|scoresplice|nightlyhoops|fineprintsports|clutchpoints)\.|^nba\.com$/i,
    beat: true,
    hours: 24,
    videos: true,
    reddit: { sub: 'NYKnicks', live: /^\W*game thread/i, post: /post[- ]?game thread/i },
    youtube: [
      { id: 'UC4w7Wl5Ptq4A10attECLflg', name: 'Knicks Fan TV' },
      { id: 'UCmKROtn7VeDZ6k6NIT8HdzA', name: 'Knicks Film School' },
      { id: 'UCJapf8MGSsZAH_fetq9o3jg', name: 'The Knicks Wall' },
      { id: 'UCjuSAS6zindcyhPMu6EzEnw', name: 'Locked On Knicks' },
      { id: 'UCcEIeG02IB5EurotNdpV33Q', name: 'Knicks Nation' },
      { id: 'UCRG8WTYEujgMd_C_f2MflAg', name: 'Knicks Central' },
      { id: 'UCIwcLAjjqbRdSmsQYs3fOUQ', name: 'SNY', match: /knick/i },
      { id: 'UChU3XsRYdEqexby9F8dk2eg', name: 'MSG', match: /knick/i },
      { id: 'UCipL5qLGrYClXTKuWdtvq3Q', name: 'The Knicks Recap' },
      { id: 'UC8cYEIxnSZp9Mo93nQ_52Rg', name: 'Knicks Digest' },
      { id: 'UCWWy2Y5wbN0xlwrAEM65CEg', name: 'The Knick of Time Show' },
      { id: 'UCpRRJy1szEIiumx1idE4-Mw', name: 'Knicks Now' },
      { id: 'UCgTeVJXR_KrddZrdF1hz-gA', name: 'Knicks Basketball 365' },
      { id: 'UC0SaVNbGRTutuV4apGX0K_g', name: 'Knicks Media' },
      { id: 'UCXkhbxDDuA5d8ED2jC3psBg', name: 'Knicks On The Call' },
      { id: 'UC0hb8f0OXHEzDrJDUq-YVVw', name: 'New York Knicks' },
      { id: 'UCfEY9sIzt47RuINxOvRchZQ', name: 'The Strickland', match: /knick/i },
      { id: 'UC2Sn2qqMxAXu8hxELR_BzIg', name: 'ALLBALL TV', match: /knick/i },
      { id: 'UCR7hOJFBzhEpgwBL_HJVteA', name: 'New York Post Sports', match: /knick/i },
      { id: 'UCZDpKRXDSFSc6IXPMQ3GHpA', name: 'ESPN New York', match: /knick/i },
      { id: 'UCIPAod7xs85jEWbon0DQZVw', name: 'CK2K', match: /knick/i },
    ],
  },
  nyy: {
    feeds: [
      { uri: at('alahutph4eo3m26opigl5uym', 'yankees'), name: 'Yankees' },
      { uri: at('hiir25vfvvwa6dmti5mu2gah', 'yankees-live'), name: 'Yankees Live' },
      { uri: at('s2lsrwxwgxgtc7otp7wwx5jv', 'newyorkyankees'), name: 'New York Yankees' },
    ],
    reddit: { sub: 'NYYankees', live: /^\W*game thread/i, post: /post[- ]?game thread/i },
    youtube: [
      { id: 'UCzcaZfAmCJlCSoBOiNWx20Q', name: "Talkin' Yanks" },
      { id: 'UCdK9C3TlqNQJWSx708Tu0SA', name: 'YankeesFanTV' },
      { id: 'UCH5857VCyYLAzsWr9vHk4sQ', name: 'Locked On Yankees' },
      { id: 'UCl9E4Zxa8CVr2LBLD0_TaNg', name: 'Jomboy Media', match: /yank/i },
      { id: 'UCIwcLAjjqbRdSmsQYs3fOUQ', name: 'SNY', match: /yank/i },
    ],
  },
  ufc: {
    feeds: [
      { uri: at('muf7q62o2yetqynzx66juk5v', 'aaanl4wevzpom'), name: 'MMA Sky' },
      { uri: at('r57v25jr2wydnwok62mc3qid', 'aaaddvzp7trk2'), name: 'UFC' },
    ],
    youtube: [
      { id: 'UCE-gv6zO4Qo6AAZiLvuVN3w', name: 'The MMA Guru' },
      { id: 'UCuxpZGa8UolIUplRe8AGWAw', name: 'The MMA Guru' },
      { id: 'UCJwzYDWMjcrm49k7gmyE1tg', name: 'MMA Junkie', match: /ufc|live|fight/i },
    ],
    reddit: { sub: 'MMA', live: /live discussion|discussion thread/i, post: /post[- ]?fight|post[- ]?event/i },
    topic: /\bufc|\bmma\b|fight|knock ?out|\bko\b|tko|submission|choke|decision|judges|octagon|belt|dana white|rogan|cormier|anik|weigh-?in|main card|prelims/i,
  },
  golf: {
    feeds: [
      { uri: at('2cb5csiezndhoul7zjsusmyn', 'aaaf2lawpqvqg'), name: 'The Golf Feed' },
      { uri: at('ftfatua44z654sdlx65urvn4', 'aaad2mlgjxht2'), name: "Women's Golf" },
    ],
    youtube: [
      { id: 'UCZn1UAWT9W0pLTWCdt8CTBg', name: 'No Laying Up' },
      { id: 'UC5igJFdBQVqg7hXFI7075OQ', name: 'Golf Channel', match: /live|round|watch/i },
    ],
    reddit: { sub: 'golf', live: /discussion|round \d|final round|live thread/i },
    topic: /\bpga\b|lpga|liv\b|tgl|korn ferry|dp world|birdie|eagle|bogey|par\b|putt|leaderboard|tee shot|fairway|the green|cut line|masters|us open|the open|ryder|scheffler|mcilroy|rory|schauffele|morikawa|rahm|deChambeau|spieth|thomas|koepka|korda|tiger|woods/i,
  },
  // Royal Blue: Joe took Bluesky out of the Giants app, so the Giants crowd is
  // Reddit and YouTube only, and shows once one of those keys is in.
  giants: {
    feeds: [],
    reddit: { sub: 'NYGiants', live: /^\W*game thread/i, post: /post[- ]?game thread/i },
    youtube: [
      { id: 'UC7ObcUyUnDoydrRpmwu4Uew', name: "Talkin' Giants" },
      { id: 'UCF43vQxpAXznMX_UYPtqv8A', name: 'Giants Fan TV' },
      { id: 'UC4XGArSg0rCTBUkn0MPyQtQ', name: 'Big Blue View' },
      { id: 'UCVmzf-nD8oaTBShrW_zTeXA', name: 'Locked On Giants' },
      { id: 'UCIwcLAjjqbRdSmsQYs3fOUQ', name: 'SNY', match: /giants/i },
    ],
  },
}

// The Snap: every NFL team has a pair of public Bluesky fan feeds ("<Team>" and
// "<Team> Live", by one feed builder; checked 2026-12-20 during Lions-Vikings: ~90
// posts an hour in each). A game's crowd is both teams' feeds.
const NFL_FEEDS = 'hiir25vfvvwa6dmti5mu2gah'
export function nflCrowd(teams: { sky: string; short: string }[]): CrowdConfig {
  return {
    feeds: teams.flatMap((t) => [
      { uri: at(NFL_FEEDS, `nfl-${t.sky}-li`), name: `${t.short} Live` },
      { uri: at(NFL_FEEDS, `nfl-${t.sky}`), name: t.short },
    ]),
  }
}

// The Handle: league-wide chatter when no game is picked; every game gets its own crowd (nbaCrowd).
const NBA_SKY = { uri: at('u45hqzk7counfbwyg5edhmvi', 'aaadvxju4txkk'), name: 'NBAsky' }
const NBA_CONVO = { uri: at('25zp6dqvuu53muwi6fy7ln3u', 'nba-convo'), name: 'NBA Conversation' }
CROWD.nba = { feeds: [NBA_SKY, NBA_CONVO] }
const TEAM_FEEDS = 'hiir25vfvvwa6dmti5mu2gah'
const WATCH_ALONG = /live|watch|stream|vs\.?|\bv\b|@|game|reaction|post ?game|pre ?game/i

/**
 * One game's crowd: both teams' live community feeds (built for game nights) and
 * their everyday fan feeds, plus the league-wide feeds filtered to posts naming
 * either team or a player in the game; YouTube watch-along chat from each team's
 * fan channel (and the Knicks' regulars when the Knicks play).
 */
export function nbaCrowd(awayId: string, homeId: string, names: string[] = []): CrowdConfig {
  const teams = [nbaTeam(awayId), nbaTeam(homeId)].filter(Boolean) as NonNullable<ReturnType<typeof nbaTeam>>[]
  const words = [...teams.flatMap((t) => [t.short, t.abbr.length > 2 ? t.abbr : '']), ...names.filter((n) => n.length > 3)].filter(Boolean).map(esc)
  const about = new RegExp(words.join('|'), 'i')
  const youtube = teams.flatMap((t) => (t.id === '18' ? (CROWD.knicks?.youtube ?? []) : [{ ...t.fan, match: WATCH_ALONG }]))
  return {
    feeds: [
      ...teams.map((t) => ({ uri: at(TEAM_FEEDS, `nba-${t.bsky}-li`), name: `${t.name} (Live)` })),
      ...teams.map((t) => ({ uri: at(TEAM_FEEDS, `nba-${t.bsky}`), name: t.name })),
      ...(words.length ? [{ ...NBA_SKY, match: about }, { ...NBA_CONVO, match: about }] : []),
    ],
    youtube,
  }
}

interface FeedItem {
  post: {
    uri: string
    author: { handle: string; displayName?: string; avatar?: string; labels?: { val: string }[] }
    record: { text?: string; createdAt: string; reply?: unknown; langs?: string[] }
    embed?: { $type?: string; images?: { thumb: string }[]; external?: { uri?: string }; media?: { images?: { thumb: string }[] } }
    indexedAt: string
    likeCount?: number
    repostCount?: number
    replyCount?: number
    labels?: { val: string }[]
  }
  reason?: unknown
}

// Reactions are people talking, not links: anything carrying a link card or a
// URL is a story share or (on the sport-wide feeds) one of the link-farm bots.
const LINKY = /https?:\/\/|www\.|\b[\w-]+\.(com|net|org|io|ua|co|me|ly|tv|news|games)\/\S*/i
const SPAMMY = /link in (bio|profile)|use code|promo|giveaway|subscribe|onlyfans|betting tips|free picks|\bpicks?\b.*\bdm\b|【広告】|#ad\b|sponsored/i
const NSFW = new Set(['porn', 'sexual', 'nudity', 'graphic-media', 'spam'])

export function toReaction(i: FeedItem): Post | null {
  const p = i.post
  const text = (p.record.text ?? '').replace(/\s*[\n\u2028]+\s*/g, ' ').trim()
  if (i.reason || p.record.reply) return null // reposts and replies (out of context on their own)
  if (text.length < 2 || LINKY.test(text) || SPAMMY.test(text)) return null
  if (p.embed?.external || p.embed?.$type?.includes('external')) return null
  if (p.record.langs?.length && !p.record.langs.some((l) => l.startsWith('en'))) return null
  if ([...(p.labels ?? []), ...(p.author.labels ?? [])].some((l) => NSFW.has(l.val))) return null
  return {
    id: p.uri,
    handle: p.author.handle,
    name: p.author.displayName || p.author.handle,
    text,
    createdAt: p.record.createdAt < p.indexedAt ? p.record.createdAt : p.indexedAt, // some clients backdate
    url: `https://bsky.app/profile/${p.author.handle}/post/${p.uri.split('/').pop()}`,
    likes: p.likeCount ?? 0,
    reposts: p.repostCount ?? 0,
    replies: p.replyCount ?? 0,
    avatar: p.author.avatar,
    image: p.embed?.images?.[0]?.thumb ?? p.embed?.media?.images?.[0]?.thumb,
  }
}

const WRITERS = new Set(BLUESKY.map((a) => a.handle))
const OTHER_TEAMS = new RegExp(`\\b(${NBA_TEAMS.filter((t) => t.id !== '18').map((t) => t.short).join('|')}|cavs|sixers|mavs|wolves|yankees|mets|jets|giants|rangers)\\b`, 'i')
/**
 * Keeps a team's crowd on the team. Mid-game, fans say "Six turnovers" without
 * naming anyone, so a short post with no name in it stays when the same person
 * has at least two others that do, and it isn't about another team.
 */
function onTeam(posts: Post[], about: RegExp): Post[] {
  const named = new Map<string, number>()
  for (const p of posts) if (about.test(p.text)) named.set(p.handle, (named.get(p.handle) ?? 0) + 1)
  return posts.filter((p) => about.test(p.text) || ((named.get(p.handle) ?? 0) >= 2 && p.text.length < 200 && !OTHER_TEAMS.test(p.text)))
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Everything the crowd said since `since`, newest first, across the brand's
 * feeds: no reposts, replies, links, spam or non-English; one post per text;
 * at most 4 per person so one loud fan can't take over the column.
 * `words` (opponent, fighters, players on the leaderboard) widen a topic filter.
 */
export async function fetchCrowd(cfg: CrowdConfig, since: number, words: string[] = [], opts: { live?: boolean; get?: (u: string) => Promise<unknown> } = {}): Promise<Post[]> {
  const get = opts.get ?? getJson
  const extra = words.filter((w) => w.length > 2).map(esc)
  const topic = cfg.topic ? new RegExp(`${cfg.topic.source}${extra.length ? '|' + extra.join('|') : ''}`, 'i') : null
  const pages = await Promise.allSettled(
    cfg.feeds.map(async (f) => {
      const out: FeedItem[] = []
      let cursor: string | undefined
      // Up to 3 pages a feed, stopping once posts are older than the window.
      for (let n = 0; n < 3; n++) {
        const d = (await get(`${BSKY}/app.bsky.feed.getFeed?feed=${encodeURIComponent(f.uri)}&limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)) as { feed?: FeedItem[]; cursor?: string }
        const items = d.feed ?? []
        out.push(...items)
        cursor = d.cursor
        const oldest = items.at(-1)?.post.indexedAt
        if (!cursor || !items.length || (oldest && new Date(oldest).getTime() < since)) break
      }
      return f.match ? out.filter((i) => f.match!.test(i.post.record.text ?? '')) : out
    }),
  )
  const extraPosts = await Promise.allSettled([
    cfg.reddit ? fetchRedditThread(cfg.reddit, since, !!opts.live) : Promise.resolve([]),
    cfg.youtube && (opts.live || cfg.videos) ? fetchLiveChats(cfg.youtube) : Promise.resolve([]),
    cfg.youtube && cfg.videos ? fetchVideoComments(cfg.youtube) : Promise.resolve([]),
  ])
  const seen = new Set<string>()
  const texts = new Set<string>()
  const per = new Map<string, number>()
  let posts: Post[] = []
  for (const r of pages) {
    if (r.status !== 'fulfilled') continue
    for (const item of r.value) {
      if (seen.has(item.post.uri)) continue
      seen.add(item.post.uri)
      const p = toReaction(item)
      if (!p || new Date(p.createdAt).getTime() < since || new Date(p.createdAt).getTime() > Date.now() + 120e3) continue
      if (topic && !topic.test(p.text)) continue
      if (cfg.mute?.test(p.handle) || (cfg.beat && WRITERS.has(p.handle))) continue
      const key = p.text.toLowerCase().replace(/\W+/g, '')
      if (texts.has(key)) continue
      texts.add(key)
      posts.push({ ...p, via: 'bluesky' })
    }
  }
  if (cfg.about) posts = onTeam(posts, cfg.about)
  for (const r of extraPosts) {
    if (r.status !== 'fulfilled') continue
    for (const p of r.value) {
      // Comments on a postgame or news video stay a day, even when the crowd's own window starts at tip-off.
      if (seen.has(p.id) || new Date(p.createdAt).getTime() < (p.via === 'ytcomment' ? Math.min(since, Date.now() - 24 * 36e5) : since)) continue
      if (SPAMMY.test(p.text)) continue
      seen.add(p.id)
      const key = p.text.toLowerCase().replace(/\W+/g, '')
      if (key.length > 3 && texts.has(key)) continue
      texts.add(key)
      posts.push(p)
    }
  }
  posts.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return posts.filter((p) => {
    const n = (per.get(p.handle) ?? 0) + 1
    per.set(p.handle, n)
    return n <= 4
  })
}

async function getJson(u: string) {
  const r = await fetch(u)
  if (!r.ok) throw new Error(`${r.status}`)
  return r.json()
}

/** Loudest first: likes, reposts and replies, with a nudge toward the newest. */
export const loudness = (p: Post) => (p.likes + 2 * p.reposts + 1.5 * p.replies + 1) / Math.pow((Date.now() - new Date(p.createdAt).getTime()) / 36e5 + 1, 0.6)

// Pull to refresh: mounted crowd panels register here and the app's refresh calls them.
const refreshers = new Set<() => Promise<void>>()
export const onCrowdRefresh = (fn: () => Promise<void>) => {
  refreshers.add(fn)
  return () => void refreshers.delete(fn)
}
export const refreshCrowd = () => Promise.allSettled([...refreshers].map((f) => f()))
