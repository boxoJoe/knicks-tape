// The Handle: where the NBA news, video and beat come from. League-wide outlets,
// then one news feed, one blog and one YouTube channel per team (from nba-teams.ts),
// so picking a team in the app still leaves a full page.
import type { Account, Source } from './types'
import { NBA_TEAMS } from './nba-teams.ts'

const API = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba'
const NBA_MATCH = '\\bnba\\b|basketball|playoffs|all-star|trade deadline|free agen|draft|' + NBA_TEAMS.map((t) => t.short.toLowerCase()).join('|')

const LEAGUE: Source[] = [
  { id: 'nba-espn', name: 'ESPN', short: 'E', kind: 'news', access: 'free', url: 'https://www.espn.com/nba/', feed: { type: 'espn', url: `${API}/news?limit=50` }, topic: 'nba', color: '#d00' },
  { id: 'nba-cbs', name: 'CBS Sports', short: 'CBS', kind: 'news', access: 'free', url: 'https://www.cbssports.com/nba/', feed: { type: 'rss', url: 'https://www.cbssports.com/rss/headlines/nba/', match: NBA_MATCH }, topic: 'nba', color: '#0d3a7a' },
  { id: 'nba-yahoo', name: 'Yahoo Sports', short: 'Y!', kind: 'news', access: 'free', url: 'https://sports.yahoo.com/nba/', feed: { type: 'rss', url: 'https://sports.yahoo.com/nba/rss.xml' }, topic: 'nba', color: '#6001d2' },
  { id: 'nba-nypost', name: 'New York Post', short: 'NYP', kind: 'news', access: 'free', url: 'https://nypost.com/nba/', feed: { type: 'rss', url: 'https://nypost.com/nba/feed/' }, topic: 'nba', color: '#c8102e' },
  { id: 'nba-realgm', name: 'RealGM', short: 'RGM', kind: 'news', access: 'free', url: 'https://basketball.realgm.com/nba/', feed: { type: 'rss', url: 'https://basketball.realgm.com/rss/wiretap/0/0.xml' }, topic: 'nba', color: '#1b3d6d' },
  { id: 'nba-sbn', name: 'SB Nation', short: 'SBN', kind: 'blog', access: 'free', url: 'https://www.sbnation.com/nba', feed: { type: 'rss', url: 'https://www.sbnation.com/rss/nba/index.xml' }, fullText: true, topic: 'nba', color: '#c4161c' },
  { id: 'nba-bing', name: 'Bing News', short: 'B', kind: 'news', access: 'free', agg: 'bing', url: 'https://www.bing.com/news/search?q=NBA', feed: { type: 'rss', url: 'https://www.bing.com/news/search?q=NBA+basketball&qft=sortbydate%3d%221%22&format=rss', match: NBA_MATCH }, topic: 'nba', color: '#00809d' },
  { id: 'nba-gnews', name: 'Google News', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=NBA+when:1d&hl=en-US&gl=US&ceid=US:en' }, topic: 'nba', color: '#4285f4' },
  // Headlines and a link out
  { id: 'nba-athletic', name: 'The Athletic', short: 'TA', kind: 'news', access: 'paid', url: 'https://www.nytimes.com/athletic/nba/', topic: 'nba', color: '#1a1a1a' },
  { id: 'nba-hoopshype', name: 'HoopsHype', short: 'HH', kind: 'news', access: 'free', url: 'https://hoopshype.com/rumors/', topic: 'nba', color: '#e0262b' },
  { id: 'nba-com', name: 'NBA.com', short: 'NBA', kind: 'team', access: 'free', url: 'https://www.nba.com/news', topic: 'nba', color: '#1d428a' },
  // Video
  { id: 'nba-yt', name: 'NBA', short: 'NBA', kind: 'video', access: 'free', url: 'https://www.youtube.com/@NBA', feed: { type: 'youtube', url: 'https://www.youtube.com/@NBA', channelId: 'UCWJ2lWNubArHWmf3FIHbfcQ' }, topic: 'nba', color: '#1d428a' },
  { id: 'nba-hoh', name: 'House of Highlights', short: 'HoH', kind: 'video', access: 'free', url: 'https://www.youtube.com/@houseofhighlights', feed: { type: 'youtube', url: 'https://www.youtube.com/@houseofhighlights', channelId: 'UCqQo7ewe87aYAe7ub5UqXMw', match: NBA_MATCH }, topic: 'nba', color: '#111' },
  { id: 'nba-espn-yt', name: 'NBA on ESPN', short: 'E', kind: 'video', access: 'free', url: 'https://www.youtube.com/@NBAonESPN', feed: { type: 'youtube', url: 'https://www.youtube.com/@NBAonESPN', channelId: 'UCVSSpcmZD2PwPBqb8yKQKBA' }, topic: 'nba', color: '#d00' },
  { id: 'nba-inside', name: 'Inside the NBA', short: 'ITN', kind: 'video', access: 'free', url: 'https://www.youtube.com/@InsideTheNBA', feed: { type: 'youtube', url: 'https://www.youtube.com/@InsideTheNBA', channelId: 'UCJA6NHFfI7vCDqJxvk_TqhQ' }, topic: 'nba', color: '#0b1f4b' },
  { id: 'nba-prime', name: 'NBA on Prime', short: 'PV', kind: 'video', access: 'free', url: 'https://www.youtube.com/@NBAonPrime', feed: { type: 'youtube', url: 'https://www.youtube.com/@NBAonPrime', channelId: 'UCelJn8OI283lFpgqRHoj7sg' }, topic: 'nba', color: '#1399ff' },
  { id: 'nba-tb', name: 'Thinking Basketball', short: 'TB', kind: 'video', access: 'free', url: 'https://www.youtube.com/@ThinkingBasketball', feed: { type: 'youtube', url: 'https://www.youtube.com/@ThinkingBasketball', channelId: 'UC3HPbvB6f58X_7SMIp6OPYw' }, topic: 'nba', color: '#2e5e4e' },
]

const gnews = (q: string) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`
// Blogs that left SB Nation's network, so its feed address is gone. Where the new address isn't known, news search has them.
const MOVED: Record<string, string> = { IND: 'https://www.indycornrows.com/feed', DEN: 'https://www.denverstiffs.com/feed/' }
const SEARCHED = ['CHI', 'MIA', 'CHA']
// Teams whose blog has closed: the hometown paper, and the team's site at Sports Illustrated.
const PAPER: Record<string, [name: string, site: string]> = {
  LAC: ['LA Times', 'latimes.com'],
  MEM: ['Commercial Appeal', 'commercialappeal.com'],
  NO: ['Times-Picayune', 'nola.com'],
  OKC: ['The Oklahoman', 'oklahoman.com'],
  ORL: ['Orlando Sentinel', 'orlandosentinel.com'],
  SAC: ['Sacramento Bee', 'sacbee.com'],
}
/** A team's second written source: its blog, or where that has closed, its hometown paper and SI. */
function written(t: (typeof NBA_TEAMS)[number]): Source {
  const base = { id: `nba-b-${t.abbr.toLowerCase()}`, short: t.abbr.slice(0, 3), access: 'free', topic: 'nba', team: t.id, color: t.color } as const
  // Read hourly: every team's search in every build would be too many at once for Google.
  if (!t.blog) {
    const [paper, site] = PAPER[t.abbr]
    return { ...base, name: `${paper} & SI: ${t.short}`, kind: 'news', agg: 'gnews', hours: 1, url: `https://www.${site}`, feed: { type: 'rss', url: gnews(`intitle:${t.short} NBA (site:${site} OR site:si.com) when:4d`) } }
  }
  const search = gnews(`site:${new URL(t.blog.url).hostname.replace('www.', '')} when:14d`)
  if (SEARCHED.includes(t.abbr)) return { ...base, name: t.blog.name, kind: 'blog', agg: 'gnews', hours: 1, url: t.blog.url, feed: { type: 'rss', url: search } }
  const moved = MOVED[t.abbr]
  return { ...base, name: t.blog.name, kind: 'blog', url: t.blog.url, feed: { type: 'rss', url: moved ?? `${t.blog.url}/rss/current.xml`, ...(moved ? { backup: search } : {}) }, fullText: true }
}

// Per team: ESPN's team news, the team blog, the team's YouTube channel.
const PER_TEAM: Source[] = NBA_TEAMS.flatMap((t): Source[] => [
  { id: `nba-n-${t.abbr.toLowerCase()}`, name: `ESPN ${t.short}`, short: t.abbr.slice(0, 3), kind: 'news', access: 'free', url: `https://www.espn.com/nba/team/_/name/${t.abbr.toLowerCase()}`, feed: { type: 'espn', url: `${API}/news?team=${t.id}&limit=30` }, topic: 'nba', team: t.id, color: t.color },
  written(t),
  { id: `nba-v-${t.abbr.toLowerCase()}`, name: t.name, short: t.abbr.slice(0, 3), kind: 'video', access: 'free', url: `https://www.youtube.com/channel/${t.yt}`, feed: { type: 'youtube', url: `https://www.youtube.com/channel/${t.yt}`, channelId: t.yt }, topic: 'nba', team: t.id, color: t.color },
])

export const NBA_SOURCES: Source[] = [...LEAGUE, ...PER_TEAM]

/** The beat: national NBA writers and insiders on Bluesky, then team beat writers (checked active 2026-12-21). */
export const NBA_BLUESKY: Account[] = [
  { handle: 'thesteinline.bsky.social', name: 'Marc Stein', role: 'The Stein Line' },
  { handle: 'mikeascotto.bsky.social', name: 'Michael Scotto', role: 'HoopsHype' },
  { handle: 'bmarksespn.bsky.social', name: 'Bobby Marks', role: 'ESPN' },
  { handle: 'vincegoodwill.bsky.social', name: 'Vincent Goodwill', role: 'ESPN' },
  { handle: 'anthonyvslater.bsky.social', name: 'Anthony Slater', role: 'ESPN' },
  { handle: 'marcjspears.bsky.social', name: 'Marc J. Spears', role: 'Andscape' },
  { handle: 'johnhollinger.bsky.social', name: 'John Hollinger', role: 'The Athletic' },
  { handle: 'mikevorkunov.bsky.social', name: 'Mike Vorkunov', role: 'The Athletic' },
  { handle: 'fredkatz.bsky.social', name: 'Fred Katz', role: 'The Athletic' },
  { handle: 'howardbeck.bsky.social', name: 'Howard Beck', role: 'The Ringer' },
  { handle: 'yourmandevine.bsky.social', name: 'Dan Devine', role: 'Yahoo Sports' },
  { handle: 'basketballtalk.bsky.social', name: 'Kurt Helin', role: 'NBC Sports' },
  { handle: 'jeffzillgitt.bsky.social', name: 'Jeff Zillgitt', role: 'USA Today' },
  { handle: 'stephnoh.bsky.social', name: 'Steph Noh', role: 'Sporting News' },
  { handle: 'ericpincus.bsky.social', name: 'Eric Pincus', role: 'NBA writer' },
  { handle: 'bobbykrivitsky.bsky.social', name: 'Bobby Krivitsky', role: 'Celtics', team: '2' },
  { handle: 'jlewenberg.bsky.social', name: 'Josh Lewenberg', role: 'Raptors · TSN', team: '28' },
  { handle: 'jonkrawczynski.bsky.social', name: 'Jon Krawczynski', role: 'Timberwolves · The Athletic', team: '16' },
  { handle: 'nbasarah.bsky.social', name: 'Sarah Todd', role: 'Timberwolves · Star Tribune', team: '16' },
  { handle: 'jledwardsiii.bsky.social', name: 'James L. Edwards III', role: 'Knicks · The Athletic', team: '18' },
  { handle: 'chrisadempsey.bsky.social', name: 'Christopher Dempsey', role: 'Nuggets', team: '7' },
  { handle: 'montepoole.bsky.social', name: 'Monte Poole', role: 'Warriors · NBC Sports BA', team: '9' },
  { handle: 'tomerazarly.bsky.social', name: 'Tomer Azarly', role: 'Clippers', team: '12' },
  { handle: 'jxlorenzi.bsky.social', name: 'Joel Lorenzi', role: 'Bulls · The Athletic', team: '4' },
  { handle: 'paulgarcia.bsky.social', name: 'Paul Garcia', role: 'Spurs', team: '24' },
]
