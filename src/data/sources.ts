import type { Account, Source } from './types'
import { UFC_SOURCES } from './ufc-sources.ts'
import { GOLF_SOURCES } from './golf-sources.ts'
import { GIANTS_SOURCES } from './giants-sources.ts'
import { NYY_SOURCES } from './nyy-sources.ts'
import { REGISTER_SOURCES } from './register-sources.ts'
import { STRIP_SOURCES } from './strip-sources.ts'
import { CURRENTS_SOURCES } from './currents-sources.ts'
import { SNAP_SOURCES } from './snap-sources.ts'
import { NBA_SOURCES } from './nba-sources.ts'
import { BYTE_SOURCES } from './byte-sources.ts'

// The source registry. Adding a source = adding a row here. Rows with a `feed`
// are fetched live by ./feeds.ts. `knicksOnly` filters a league-wide feed down
// to Knicks stories. `fullText` marks feeds that carry the whole article, so it
// opens in the in-app reader instead of the browser.
export const SOURCES: Source[] = [
  // Team
  { id: 'knicks', name: 'Knicks.com', short: 'NYK', kind: 'team', access: 'free', url: 'https://www.nba.com/knicks', color: '#006BB6' },

  // Blogs – free, most publish full text in RSS
  { id: 'pnt', name: 'Posting and Toasting', short: 'P&T', kind: 'blog', access: 'free', url: 'https://www.postingandtoasting.com', feed: { type: 'rss', url: 'https://www.postingandtoasting.com/rss/current.xml' }, fullText: true, color: '#f58426' },
  { id: 'kfs', name: 'Knicks Film School', short: 'KFS', kind: 'blog', access: 'free', url: 'https://www.youtube.com/@KnickFilmSkool', color: '#2a2a2a' },
  { id: 'dailyknicks', name: 'Daily Knicks', short: 'DK', kind: 'blog', access: 'free', url: 'https://dailyknicks.com', feed: { type: 'rss', url: 'https://dailyknicks.com/feed/' }, fullText: true, color: '#1d4e89' },
  { id: 'esny', name: 'Elite Sports NY', short: 'ESNY', kind: 'blog', access: 'free', url: 'https://elitesportsny.com', feed: { type: 'rss', url: 'https://elitesportsny.com/feed/', knicksOnly: true }, fullText: true, color: '#111' },

  // News – free
  { id: 'nypost', name: 'New York Post', short: 'NYP', kind: 'news', access: 'free', url: 'https://nypost.com/new-york-knicks/', feed: { type: 'rss', url: 'https://nypost.com/new-york-knicks/feed/' }, color: '#c8102e' },
  // Knicks Wire has closed; its owner's own Knicks stories took its place (same id, so saved stories and settings carry over).
  { id: 'knickswire', name: 'USA Today', short: 'USAT', kind: 'news', access: 'free', agg: 'gnews', url: 'https://www.usatoday.com/sports/nba/knicks/', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=intitle:Knicks+site:usatoday.com+when:4d&hl=en-US&gl=US&ceid=US:en' }, color: '#009bff' },
  { id: 'hoopshype', name: 'HoopsHype', short: 'HH', kind: 'news', access: 'free', url: 'https://hoopshype.com/team/new-york-knicks/', agg: 'gnews', late: true, feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=intitle:Knicks+site:hoopshype.com+when:2d&hl=en-US&gl=US&ceid=US:en' }, color: '#e0262b' },
  { id: 'si', name: 'Knicks On SI', short: 'SI', kind: 'news', access: 'free', url: 'https://www.si.com/nba/knicks', color: '#0a0a0a' },
  { id: 'espn', name: 'ESPN', short: 'E', kind: 'news', access: 'free', url: 'https://www.espn.com/nba/team/_/name/ny/new-york-knicks', feed: { type: 'rss', url: 'https://www.espn.com/espn/rss/nba/news', knicksOnly: true }, color: '#d00' },
  { id: 'cbs', name: 'CBS Sports', short: 'CBS', kind: 'news', access: 'free', url: 'https://www.cbssports.com/nba/teams/NY/new-york-knicks/', feed: { type: 'rss', url: 'https://www.cbssports.com/rss/headlines/nba/', knicksOnly: true }, color: '#0d3a7a' },
  { id: 'bing', name: 'Bing News', short: 'B', kind: 'news', access: 'free', agg: 'bing', url: 'https://www.bing.com/news/search?q=New+York+Knicks', feed: { type: 'rss', url: 'https://www.bing.com/news/search?q=%22New+York+Knicks%22&qft=sortbydate%3d%221%22&format=rss', knicksOnly: true }, color: '#00809d' },
  { id: 'gnews', name: 'Google News', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=%22New+York+Knicks%22+when:2d&hl=en-US&gl=US&ceid=US:en' }, color: '#4285f4' },
  // The search above only finds stories that spell out "New York Knicks", and Google returns 100 at most. These two
  // fill in the rest of the day: every headline that says Knicks, and what is written about the latest game.
  { id: 'gnews-knicks', name: 'Google News: Knicks headlines', short: 'G', kind: 'news', access: 'free', agg: 'gnews', late: true, url: 'https://news.google.com', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=intitle:Knicks+when:1d&hl=en-US&gl=US&ceid=US:en' }, color: '#4285f4' },
  { id: 'gnews-game', name: 'Google News: Knicks games', short: 'G', kind: 'news', access: 'free', agg: 'gnews', late: true, url: 'https://news.google.com', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=Knicks+(loss+OR+win+OR+beat+OR+rout+OR+recap+OR+takeaways+OR+postgame+OR+grades)+when:1d&hl=en-US&gl=US&ceid=US:en', knicksOnly: true }, color: '#4285f4' },

  // News – paid / metered (headlines + link out). They publish no Knicks feed, so their headlines come from news search.
  { id: 'athletic', name: 'The Athletic', short: 'TA', kind: 'news', access: 'paid', url: 'https://www.nytimes.com/athletic/nba/team/knicks/', agg: 'gnews', late: true, feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=intitle:Knicks+site:nytimes.com/athletic+when:2d&hl=en-US&gl=US&ceid=US:en' }, color: '#1a1a1a' },
  { id: 'daily-news', name: 'NY Daily News', short: 'DN', kind: 'news', access: 'metered', url: 'https://www.nydailynews.com/sports/basketball/knicks/', agg: 'gnews', late: true, feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=intitle:Knicks+site:nydailynews.com+when:2d&hl=en-US&gl=US&ceid=US:en' }, color: '#0b4d8f' },
  { id: 'newsday', name: 'Newsday', short: 'ND', kind: 'news', access: 'paid', url: 'https://www.newsday.com/sports/basketball/knicks', agg: 'gnews', late: true, feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=intitle:Knicks+site:newsday.com+when:2d&hl=en-US&gl=US&ceid=US:en' }, color: '#00467f' },
  { id: 'sny', name: 'SNY', short: 'SNY', kind: 'news', access: 'free', url: 'https://sny.tv/teams/knicks', color: '#00539b' },

  // Social – posts come from Bluesky (free public API); see BLUESKY below

  // YouTube – `feed.url` is the channel page; the app looks up the channel id
  // once, then reads https://www.youtube.com/feeds/videos.xml?channel_id=…
  { id: 'yt-knicks', name: 'New York Knicks', short: 'NYK', kind: 'video', access: 'free', url: 'https://www.youtube.com/@nyknicks', feed: { type: 'youtube', url: 'https://www.youtube.com/@nyknicks' }, color: '#006BB6' },
  { id: 'kftv', name: 'Knicks Fan TV', short: 'KFTV', kind: 'video', access: 'free', url: 'https://www.youtube.com/@KnicksFanTV', feed: { type: 'youtube', url: 'https://www.youtube.com/@KnicksFanTV' }, color: '#ff0000' },
  { id: 'yt-kfs', name: 'Knicks Film School', short: 'KFS', kind: 'video', access: 'free', url: 'https://www.youtube.com/@KnickFilmSkool', feed: { type: 'youtube', url: 'https://www.youtube.com/@KnickFilmSkool' }, color: '#2a2a2a' },
  { id: 'yt-sny', name: 'SNY', short: 'SNY', kind: 'video', access: 'free', url: 'https://www.youtube.com/@SNY', feed: { type: 'youtube', url: 'https://www.youtube.com/@SNY', knicksOnly: true }, color: '#00539b' },
  { id: 'msg', name: 'MSG Networks', short: 'MSG', kind: 'video', access: 'free', url: 'https://www.youtube.com/@MSGNetworks', feed: { type: 'youtube', url: 'https://www.youtube.com/@MSGNetworks', knicksOnly: true }, color: '#0c2340' },

  // Podcasts (links)
  { id: 'putback', name: 'The Putback with Ian Begley', short: 'PB', kind: 'podcast', access: 'free', url: 'https://sny.tv', color: '#003da5' },
  { id: 'lok', name: 'Locked On Knicks', short: 'LOK', kind: 'podcast', access: 'free', url: 'https://www.lockedonpodcasts.com', color: '#e5132f' },
]

/** A post about the Knicks: the team, its players, coach and front office (update with the roster). */
const KNICKS_POST = String.raw`knick|\bnyk\b|brunson|karl-anthony|\bkat\b|anunoby|mikal|josh hart|mcbride|kolek|shamet|clarkson|alvarado|drummond|wiseman|dadiet|diawara|knecht|mike brown|leon rose|dolan`
/** Writers who post about more than the Knicks: look further back and keep only the Knicks posts. */
const MIXED = { match: KNICKS_POST, scan: 60 }

/** Bluesky accounts whose posts fill The Beat (checked active 2026-12-21). */
export const BLUESKY: Account[] = [
  { handle: 'jledwardsiii.bsky.social', name: 'James L. Edwards III', role: 'The Athletic' },
  { handle: 'fredkatz.bsky.social', name: 'Fred Katz', role: 'The Athletic', ...MIXED },
  { handle: 'stevepopper.bsky.social', name: 'Steve Popper', role: 'Newsday' },
  { handle: 'krisplashed.bsky.social', name: 'Kristian Winfield', role: 'NY Daily News' },
  { handle: 'tommybeernba.bsky.social', name: 'Tommy Beer', role: 'Knicks Centric', ...MIXED },
  { handle: 'jonathanmacri.bsky.social', name: 'Jonathan Macri', role: 'Knicks Film School', ...MIXED },
  { handle: 'knickfilmskool.bsky.social', name: 'Knicks Film School', role: 'Fans' },
  { handle: 'postingandtoasting.bsky.social', name: 'Posting and Toasting', role: 'Fans' },
  { handle: 'theknickswall.bsky.social', name: 'The Knicks Wall', role: 'Fans' },
  { handle: 'dannyb.bsky.social', name: 'DannyB', role: 'Fans', ...MIXED },
  { handle: 'knicksfantv.bsky.social', name: 'Knicks Fan TV', role: 'Fans' },
  { handle: 'letstalkknickspod.bsky.social', name: "Let's Talk Knicks", role: 'Podcast' },
  // More Knicks voices, then league writers and insiders: only their Knicks posts.
  { handle: 'omarzahran.bsky.social', name: 'Omar Zahran', role: 'Knicks Fan TV', ...MIXED },
  { handle: 'krisap.bsky.social', name: 'Kris Pursiainen', role: 'ClutchPoints', ...MIXED },
  { handle: 'matthewmiranda.bsky.social', name: 'Matthew Miranda', role: 'Knicks On SI', ...MIXED },
  { handle: 'nbanewyork.bsky.social', name: 'New York Basketball', role: 'Knicks news', ...MIXED },
  { handle: 'knicksnumbers.bsky.social', name: 'Knicks Numbers', role: 'Knicks stats' },
  { handle: 'chinajoeflynn.bsky.social', name: 'Joe Flynn', role: 'Knicks writer', ...MIXED },
  { handle: 'paulknepper.bsky.social', name: 'Paul Knepper', role: 'Knicks author', ...MIXED },
  { handle: 'robertsilverman.bsky.social', name: 'Bobby Silverman', role: 'Reporter', ...MIXED },
  { handle: 'jadubin5.bsky.social', name: 'Jared Dubin', role: 'NBA writer', ...MIXED },
  { handle: 'mikevorkunov.bsky.social', name: 'Mike Vorkunov', role: 'The Athletic', ...MIXED },
  { handle: 'johnhollinger.bsky.social', name: 'John Hollinger', role: 'The Athletic', ...MIXED },
  { handle: 'davedufour.bsky.social', name: 'Dave DuFour', role: 'The Athletic', ...MIXED },
  { handle: 'thesteinline.bsky.social', name: 'Marc Stein', role: 'The Stein Line', ...MIXED },
  { handle: 'mikeascotto.bsky.social', name: 'Michael Scotto', role: 'HoopsHype', ...MIXED },
  { handle: 'bmarksespn.bsky.social', name: 'Bobby Marks', role: 'ESPN', ...MIXED },
  { handle: 'yourmandevine.bsky.social', name: 'Dan Devine', role: 'Yahoo Sports', ...MIXED },
  { handle: 'basketballtalk.bsky.social', name: 'Kurt Helin', role: 'NBC Sports', ...MIXED },
  { handle: 'johnschuhmann.bsky.social', name: 'John Schuhmann', role: 'NBA.com', ...MIXED },
  { handle: 'stephnoh.bsky.social', name: 'Steph Noh', role: 'Sporting News', ...MIXED },
  { handle: 'danfavale.bsky.social', name: 'Dan Favale', role: 'Bleacher Report', ...MIXED },
  { handle: 'stevejones20.bsky.social', name: 'Steve Jones', role: 'The Dunker Spot', ...MIXED },
  { handle: 'yossigozlan.bsky.social', name: 'Yossi Gozlan', role: 'Salary cap analyst', ...MIXED },
]

// Called for every story on every ranking pass, so ids are looked up in a map. An id in two lists belongs to the first.
const byId = new Map<string, Source>()
for (const s of [...SOURCES, ...UFC_SOURCES, ...GOLF_SOURCES, ...GIANTS_SOURCES, ...NYY_SOURCES, ...REGISTER_SOURCES, ...STRIP_SOURCES, ...CURRENTS_SOURCES, ...SNAP_SOURCES, ...NBA_SOURCES, ...BYTE_SOURCES]) if (!byId.has(s.id)) byId.set(s.id, s)
export const sourceById = (id: string) => byId.get(id) ?? SOURCES[0]

export const KIND_LABEL: Record<Source['kind'], string> = {
  news: 'News',
  blog: 'Blogs',
  team: 'Team',
  social: 'Social',
  video: 'Video',
  podcast: 'Podcasts',
  gov: 'Government',
}
