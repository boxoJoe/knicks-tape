// Where to watch golf: the TV networks and apps for each event, full-round
// replays from the tours' YouTube playlists, and full-round videos in the feed.
import type { GolfEvent, Replay, TourId } from './golf'

/** "Golf Chnl, CBS" from ESPN's scoreboard, by event id. The calendar leaves it out. */
export function scoreboardTv(raw: string): Record<string, string> {
  const j = JSON.parse(raw) as { events?: { id: string; competitions?: { broadcasts?: { names?: string[] }[] }[] }[] }
  const out: Record<string, string> = {}
  for (const e of j.events ?? []) {
    const names = [...new Set((e.competitions?.[0]?.broadcasts ?? []).flatMap((b) => b.names ?? []))]
    if (names.length) out[e.id] = names.join(', ')
  }
  return out
}

export interface WatchLink {
  id: string
  label: string
  href: string
  note: string
}
// Web links: on an iPhone each one opens the app when it is installed.
// YouTube TV has no public link to a single channel, so it opens the Live guide.
const YTTV: WatchLink = { id: 'yttv', label: 'YouTube TV', href: 'https://tv.youtube.com/live', note: 'Live guide' }
const PEACOCK: WatchLink = { id: 'peacock', label: 'Peacock', href: 'https://www.peacocktv.com/sports/golf', note: 'NBC · Golf Channel' }
const PARAMOUNT: WatchLink = { id: 'paramount', label: 'Paramount+', href: 'https://www.paramountplus.com/live-tv/', note: 'CBS live' }
const ESPN_APP: WatchLink = { id: 'espn', label: 'ESPN app', href: 'https://www.espn.com/watch/', note: 'ESPN · ABC · ESPN+' }
const ESPN_PLUS: WatchLink = { id: 'espnplus', label: 'PGA Tour Live', href: 'https://www.espn.com/watch/', note: 'ESPN+ featured groups' }
const FOX_ONE: WatchLink = { id: 'foxone', label: 'FOX One', href: 'https://www.foxone.com/', note: 'FOX · FS1' }
const LIV_PLUS: WatchLink = { id: 'livplus', label: 'LIV Golf+', href: 'https://www.livgolf.com/watch/where-to-watch', note: 'LIV app' }

/** Networks as ESPN spells them, and the apps that stream each one. */
const NETWORKS: { re: RegExp; name: string; links: WatchLink[] }[] = [
  { re: /golf ?ch/i, name: 'Golf Channel', links: [YTTV, PEACOCK] },
  { re: /^nbc$/i, name: 'NBC', links: [YTTV, PEACOCK] },
  { re: /peacock/i, name: 'Peacock', links: [PEACOCK] },
  { re: /^cbs$/i, name: 'CBS', links: [YTTV, PARAMOUNT] },
  { re: /paramount/i, name: 'Paramount+', links: [PARAMOUNT] },
  { re: /espn\+|pga tour live/i, name: 'ESPN+', links: [ESPN_PLUS] },
  { re: /^(espn2?|abc|espnu)$/i, name: '', links: [YTTV, ESPN_APP] },
  { re: /^(fox|fs1|fs2|fox business|fbn)$/i, name: '', links: [YTTV, FOX_ONE] },
  { re: /liv golf\+?/i, name: 'LIV Golf+', links: [LIV_PLUS] },
  { re: /^(cnbc|ion|usa( net(work)?)?)$/i, name: '', links: [YTTV] },
]

/** Where a tour usually airs in the US, for events ESPN hasn't listed yet. */
const USUAL: Partial<Record<TourId, string>> = {
  pga: 'Golf Chnl, CBS, NBC, ESPN+',
  ntw: 'Golf Chnl',
  eur: 'Golf Chnl, Peacock',
  liv: 'FOX, FS1, LIV Golf+',
  lpga: 'Golf Chnl, NBC, CBS, Peacock',
  'champions-tour': 'Golf Chnl',
  tgl: 'ESPN, ABC',
  wtgl: 'ESPN, ABC',
  'mens-olympics-golf': 'NBC, Golf Chnl, Peacock',
  'womens-olympics-golf': 'NBC, Golf Chnl, Peacock',
}

/** The tour's own YouTube channel, for its free live streams and full replays. */
export const TOUR_CHANNEL: Partial<Record<TourId, { sourceId: string; url: string }>> = {
  pga: { sourceId: 'yt-pgatour', url: 'https://www.youtube.com/@PGATOUR/streams' },
  ntw: { sourceId: 'yt-kft', url: 'https://www.youtube.com/@KornFerryTour/streams' },
  eur: { sourceId: 'yt-dpwt', url: 'https://www.youtube.com/@dpworldtour/streams' },
  liv: { sourceId: 'yt-liv', url: 'https://www.youtube.com/@LIVGolf/streams' },
  lpga: { sourceId: 'yt-lpga', url: 'https://www.youtube.com/@LPGA/streams' },
  tgl: { sourceId: 'yt-tgl', url: 'https://www.youtube.com/@TGL/streams' },
  wtgl: { sourceId: 'yt-wtgl', url: 'https://www.youtube.com/@WTGL/streams' },
  'mens-olympics-golf': { sourceId: 'yt-olympicgolf', url: 'https://www.youtube.com/@OlympicGolf/streams' },
  'womens-olympics-golf': { sourceId: 'yt-olympicgolf', url: 'https://www.youtube.com/@OlympicGolf/streams' },
}

export interface WatchPlan {
  networks: string[] // "Golf Channel", "CBS"
  usual: boolean // a guess from the tour, not ESPN's listing
  links: WatchLink[]
  youtube?: string
}
export function watchPlan(tv: string | undefined, tour: TourId): WatchPlan {
  const usual = !tv
  const names = (tv || USUAL[tour] || '').split(/,\s*/).filter(Boolean)
  const links = new Map<string, WatchLink>()
  const networks: string[] = []
  for (const n of names) {
    const hit = NETWORKS.find((x) => x.re.test(n.trim()))
    networks.push(hit?.name || n.replace(/golf chnl/i, 'Golf Channel'))
    for (const l of hit?.links ?? []) links.set(l.id, l)
  }
  // YouTube TV first: it carries every network above except the streaming-only ones.
  return { networks, usual, links: [...links.values()].sort((a, b) => (a.id === 'yttv' ? -1 : b.id === 'yttv' ? 1 : 0)), youtube: TOUR_CHANNEL[tour]?.url }
}
export const eventTv = (e: Pick<GolfEvent, 'tv' | 'tour'>) => watchPlan(e.tv, e.tour)

/** Full rounds and matches among the channels' newest videos (not highlight cuts). */
const FULL = /full (round|broadcast|match|replay|coverage|stream|event|episode)|live coverage|round \d broadcast|final round broadcast|\bbroadcast\b|every (single )?shot|condensed|\b18 holes\b|\bvs\.?\b|\b[12]v[12]\b|\bmatch\b|livestream/i
export const isFullRound = (title: string) => FULL.test(title) && !/highlights?\b|#shorts|\bshorts?\b|top \d+|best shots|recap/i.test(title)

// ---------- build time: playlists from the channels' YouTube pages ----------
/** Channels whose playlists hold full rounds, broadcasts and matches. */
export const REPLAY_CHANNELS: { handle: string; sourceId: string }[] = [
  { handle: 'PGATOUR', sourceId: 'yt-pgatour' },
  { handle: 'PGAChampionship', sourceId: 'yt-pgachamp' },
  { handle: 'TheMasters', sourceId: 'yt-masters' },
  { handle: 'USGA', sourceId: 'yt-usga' },
  { handle: 'RyderCup', sourceId: 'yt-ryder' },
  { handle: 'LPGA', sourceId: 'yt-lpga' },
  { handle: 'dpworldtour', sourceId: 'yt-dpwt' },
  { handle: 'LIVGolf', sourceId: 'yt-liv' },
  { handle: 'KornFerryTour', sourceId: 'yt-kft' },
  { handle: 'TGL', sourceId: 'yt-tgl' },
  { handle: 'WTGL', sourceId: 'yt-wtgl' },
  { handle: 'GolfChannel', sourceId: 'yt-golfchannel' },
  { handle: 'GoodGood', sourceId: 'yt-goodgood' },
  { handle: 'BobDoesSports', sourceId: 'yt-bob' },
]
/** Playlist titles worth showing: full rounds, broadcasts, condensed rounds, matches. */
export const REPLAY_LIST = /full (round|broadcast|match)|broadcasts|condensed|live coverage|every shot|greatest rounds|matches|match no\.|match series|final rounds?\b/i

/** Old seasons' playlists ("2023 Condensed Rounds") give way to this year's and last year's. */
export const recentList = (title: string, year: number) => !(title.match(/\b(19|20)\d\d\b/g) ?? []).length || (title.match(/\b(19|20)\d\d\b/g) ?? []).some((y) => +y >= year - 1)
/** Within a playlist: the rounds and matches, not press conferences, shorts or highlight cuts. */
export const replayVideo = (title: string) => !/press conference|presser|interview|post-?match|#|\bshorts?\b|highlights?\b|trailer|preview/i.test(title)

const unesc = (t: string) => t.replace(/\\u0026/g, '&').replace(/\\"/g, '"').replace(/\\u0027/g, "'")
/** Each lockup on a YouTube page: its content id (playlist or video) and title. */
export function parseLockups(html: string): { id: string; title: string }[] {
  const out: { id: string; title: string }[] = []
  const seen = new Set<string>()
  for (const b of html.split('"lockupViewModel":').slice(1)) {
    const id = b.match(/"contentId":"([\w-]+)"/)?.[1]
    const title = b.match(/"lockupMetadataViewModel":\{"title":\{"content":"((?:[^"\\]|\\.)*)"/)?.[1]
    if (!id || !title || seen.has(id)) continue
    seen.add(id)
    out.push({ id, title: unesc(title) })
  }
  return out
}
export const replayUrl = (r: Replay, videoId?: string) => (videoId ? `https://www.youtube.com/watch?v=${videoId}&list=${r.list}` : `https://www.youtube.com/playlist?list=${r.list}`)
export const thumb = (videoId: string) => `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`
