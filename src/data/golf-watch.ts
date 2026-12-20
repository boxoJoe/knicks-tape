// Where to watch golf: the TV networks and apps for each event, full-round
// the newest full events from the tours' and creators' YouTube channels.
import type { FullEvent, GolfEvent, TeamMatch, TourId } from './golf'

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
  more: 'Golf Chnl, NBC, Peacock',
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
  more: { sourceId: 'yt-pgatour', url: 'https://www.youtube.com/@PGATOUR/streams' },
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

// ---------- build time: the newest full-length uploads and streams ----------
/** Channels whose uploads and past live streams hold full rounds, matches and events. */
export const FULL_CHANNELS: { handle: string; sourceId: string }[] = [
  { handle: 'PGATOUR', sourceId: 'yt-pgatour' },
  { handle: 'GolfChannel', sourceId: 'yt-golfchannel' },
  { handle: 'TGL', sourceId: 'yt-tgl' },
  { handle: 'WTGL', sourceId: 'yt-wtgl' },
  { handle: 'LIVGolf', sourceId: 'yt-liv' },
  { handle: 'LPGA', sourceId: 'yt-lpga' },
  { handle: 'dpworldtour', sourceId: 'yt-dpwt' },
  { handle: 'KornFerryTour', sourceId: 'yt-kft' },
  { handle: 'PGAChampionship', sourceId: 'yt-pgachamp' },
  { handle: 'TheMasters', sourceId: 'yt-masters' },
  { handle: 'USGA', sourceId: 'yt-usga' },
  { handle: 'RyderCup', sourceId: 'yt-ryder' },
  { handle: 'GoodGood', sourceId: 'yt-goodgood' },
  { handle: 'BobDoesSports', sourceId: 'yt-bob' },
  { handle: 'brysondechambeau', sourceId: 'yt-bryson' },
  { handle: 'GrantHorvatGolf', sourceId: 'yt-grant' },
  { handle: 'TAYLORMADEGOLF', sourceId: 'yt-taylormade' },
]

/** Event coverage: rounds, matches, broadcasts, extended highlights, made-for-TV games. */
const EVENTISH = /\bround\b|\bmatch\b|\bvs\.?\b|broadcast|coverage|extended|condensed|every shot|final day|\bday \d\b|replay|full\b|games\b|challenge|showdown|skins|shootout|shoot-out|scramble|cup\b|championship|classic|invitational|open\b|major\b|playoff/i
/** Talk, studio and feature content, even when it is long. */
const NOT_EVENT = /press conference|presser|preview|podcast|interview|takeaways|reaction|superlatives|\bshow\b|special|documentary|episode|\bep\.|on the bag|the turn\b|explained|recap|moments|best (golf )?shots of|state of|hanging out|q&a|\bshorts?\b|selection|tee sheet|on the range|locker room|wrap[- ]up|official film|joins us|range session|\bmost \w+ .*shots|what's next/i
/** A full event worth replaying: long enough to be more than a highlight cut, and about the golf itself. */
export const isFullEvent = (title: string, secs: number) =>
  !NOT_EVENT.test(title) && EVENTISH.test(title) && (/highlights?\b/i.test(title) && !/extended/i.test(title) ? secs >= 40 * 60 : secs >= 12 * 60)

const core = (n: string) =>
  n
    .toLowerCase()
    .replace(/ (presented|pres\.|driven|in honou?r|hosted) .*$/, '')
    .replace(/^(the|\d{4}) /, '')
    .trim()
/** The calendar event a video's title names, latest one that had started by `before`. */
function namedEvent(title: string, events: Pick<GolfEvent, 'name' | 'start' | 'end'>[], before: number) {
  const t = title.toLowerCase()
  return events
    .filter((e) => new Date(e.start).getTime() <= before && core(e.name).length > 6 && t.includes(core(e.name)))
    .sort((a, b) => b.start.localeCompare(a.start))[0]
}

/** Channels that mostly post archive broadcasts: keep only videos of events on our calendar. */
const ARCHIVE = new Set(['yt-usga', 'yt-pgachamp', 'yt-masters', 'yt-ryder'])
export const keepFromChannel = (sourceId: string, title: string, events: Pick<GolfEvent, 'name' | 'start' | 'end'>[], now = Date.now()) => !ARCHIVE.has(sourceId) || !!namedEvent(title, events, now)

/** Archive uploads ("1992 PGA Championship", "2025 Ryder Cup", April's Masters) give way to events that just happened. */
export function isRecentEvent(title: string, events: Pick<GolfEvent, 'name' | 'start' | 'end'>[], now = Date.now()): boolean {
  const years = (title.match(/\b(19|20)\d\d\b/g) ?? []).map(Number)
  const y = new Date(now).getUTCFullYear()
  if (years.length && Math.max(...years) < y) return false
  const e = namedEvent(title, events, now)
  return !e || now - new Date(e.end).getTime() < 45 * 864e5
}

/** When the golf in a video was played: the round's day for a named event, the match date for TGL/WTGL, else the upload or stream date. */
export function playedAt(title: string, uploaded: string, events: Pick<GolfEvent, 'name' | 'start' | 'end'>[], matches: Pick<TeamMatch, 'date' | 'home' | 'away'>[]): string {
  const up = new Date(uploaded).getTime()
  const t = title.toLowerCase()
  const short = (n: string) => n.toLowerCase().replace(/ (golf club|golf|gc)$/, '').replace(/ golf club$/, '')
  const m = matches
    .filter((x) => new Date(x.date).getTime() <= up + 3600e3 && t.includes(short(x.home.name)) && t.includes(short(x.away.name)))
    .sort((a, b) => b.date.localeCompare(a.date))[0]
  if (m) return m.date
  const e = namedEvent(title, events, up)
  if (!e) return uploaded
  const start = new Date(e.start).getTime()
  const end = new Date(e.end).getTime()
  const days = Math.max(1, Math.round((end - start) / 864e5) + 1)
  const ord = ['first', 'second', 'third', 'fourth'].findIndex((w) => t.includes(`${w} round`)) + 1
  const n = ord || Number(t.match(/\b(?:round|rd\.?|r)\s?([1-6])\b/)?.[1] ?? t.match(/\bday ([1-6])\b/)?.[1] ?? 0)
  const day = /final round|final day|sunday/.test(t) || !n ? end : start + Math.min(n - 1, days - 1) * 864e5
  return new Date(Math.min(day, up)).toISOString()
}

/** Tours, majors and TV (pro golf) vs creators and brands (YouTube golf). */
const PRO = /^yt-(pgatour|dpwt|kft|lpga|liv|tgl|wtgl|golfchannel|ryder|masters|pgachamp|usga|olympicgolf|nly|friedegg|golfdigest|espn|cbs|nbc)/
export const isProGolf = (sourceId: string) => PRO.test(sourceId)

const toSecs = (t: string) => t.split(':').reduce((n, x) => n * 60 + Number(x), 0)
const UNIT: Record<string, number> = { s: 1, sec: 1, second: 1, m: 60, min: 60, minute: 60, h: 3600, hour: 3600, d: 86400, day: 86400, w: 604800, wk: 604800, week: 604800, mo: 2592000, month: 2592000, y: 31536000, yr: 31536000, year: 31536000 }
/** "3d ago", "Streamed 2 weeks ago" → an ISO time, counted back from now. */
export function agoToIso(text: string, now = Date.now()): string | null {
  const m = text.match(/(\d+)\s*([a-z]+?)s?\s+ago/i)
  const unit = m && UNIT[m[2].toLowerCase()]
  return m && unit ? new Date(now - Number(m[1]) * unit * 1000).toISOString() : null
}
const unesc = (t: string) => t.replace(/\\u0026/g, '&').replace(/\\"/g, '"').replace(/\\u0027/g, "'")
/** Videos on a channel's /videos or /streams page: id, title, running time and age. */
export function parseChannelVideos(html: string, sourceId: string, now = Date.now()): FullEvent[] {
  const out: FullEvent[] = []
  for (const raw of html.split('"lockupViewModel":').slice(1)) {
    const b = raw.slice(0, 12000)
    const id = b.match(/"contentId":"([\w-]{11})"/)?.[1]
    const title = b.match(/"lockupMetadataViewModel":\{"title":\{"content":"((?:[^"\\]|\\.)*)"/)?.[1]
    const len = b.match(/"text":"(\d+(?::\d\d){1,2})"/)?.[1]
    const age = b.match(/"content":"((?:Streamed )?\d+\s*[a-z]+ ago)"/i)?.[1]
    const publishedAt = age && agoToIso(age, now)
    if (id && title && len && publishedAt) out.push({ id, title: unesc(title), sourceId, secs: toSecs(len), publishedAt })
  }
  return out
}
export const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`
export const thumb = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`
export const runtime = (secs: number) => (secs >= 3600 ? `${Math.floor(secs / 3600)}h ${Math.round((secs % 3600) / 60)}m` : `${Math.round(secs / 60)} min`)

/** One line for a schedule row: ESPN's listed channels, or "usually ..." from the tour's usual US coverage. */
export function tvLine(tv: string | undefined, tour: TourId): string {
  const p = watchPlan(tv, tour)
  if (!p.networks.length) return ''
  return (p.usual ? 'usually ' : '') + p.networks.join(', ')
}
