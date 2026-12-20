import type { Account, Source } from './types'

// Royal Blue's source registry (New York Giants). Same shape and rules as the
// Knicks one in ./sources.ts; every row carries topic 'giants' so the adapters
// tag stories for football (signings, injury report, game results).
// `match` keeps a league-wide or multi-team feed to Giants items.
export const GIANTS_RE = "\\bgiants\\b|\\bnyg\\b|big blue|metlife stadium|joe schoen|john harbaugh|malik nabers|nabers|skattebo|jaxson dart|j\\.j\\. mccarthy|dexter lawrence|thibodeaux|abdul carter|brian burns|arvell reese|isaiah likely|darnell mooney|wan'?dale robinson|andrew thomas"
// Multi-sport New York outlets also say "Giants" for San Francisco's baseball team.
const NFL_GIANTS = `(?=[\\s\\S]*(nfl|football|quarterback|qb\\b|touchdown|harbaugh|schoen|nabers|skattebo|dart|mccarthy|draft|playoff|nfc|metlife|wide receiver|linebacker|cornerback|offensive|defensive))(${GIANTS_RE})`
const t = 'giants' as const

export const GIANTS_SOURCES: Source[] = [
  // Team
  { id: 'nyg-com', name: 'Giants.com', short: 'NYG', kind: 'team', access: 'free', url: 'https://www.giants.com/news/', topic: t, color: '#0b2265' },

  // Blogs – free, most publish the full article in RSS
  { id: 'bbv', name: 'Big Blue View', short: 'BBV', kind: 'blog', access: 'free', url: 'https://www.bigblueview.com', feed: { type: 'rss', url: 'https://www.bigblueview.com/rss/current.xml' }, fullText: true, topic: t, color: '#1d47b8' },
  { id: 'giantswire', name: 'Giants Wire', short: 'GW', kind: 'news', access: 'free', url: 'https://giantswire.usatoday.com', feed: { type: 'rss', url: 'https://giantswire.usatoday.com/feed/' }, fullText: true, topic: t, color: '#009bff' },
  { id: 'esny-nyg', name: 'Elite Sports NY', short: 'ESNY', kind: 'blog', access: 'free', url: 'https://elitesportsny.com/category/nfl/new-york-giants/', feed: { type: 'rss', url: 'https://elitesportsny.com/feed/', match: NFL_GIANTS }, fullText: true, topic: t, color: '#111' },

  // News – free
  { id: 'espn-nyg', name: 'ESPN', short: 'E', kind: 'news', access: 'free', url: 'https://www.espn.com/nfl/team/_/name/nyg/new-york-giants', feed: { type: 'espn', url: 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/news?team=19&limit=40' }, topic: t, color: '#d00' },
  { id: 'nypost-nyg', name: 'New York Post', short: 'NYP', kind: 'news', access: 'free', url: 'https://nypost.com/new-york-giants/', feed: { type: 'rss', url: 'https://nypost.com/new-york-giants/feed/' }, topic: t, color: '#c8102e' },
  { id: 'cbs-nyg', name: 'CBS Sports', short: 'CBS', kind: 'news', access: 'free', url: 'https://www.cbssports.com/nfl/teams/NYG/new-york-giants/', feed: { type: 'rss', url: 'https://www.cbssports.com/rss/headlines/nfl/', match: GIANTS_RE }, topic: t, color: '#0d3a7a' },
  { id: 'nyg-bing', name: 'Bing News', short: 'B', kind: 'news', access: 'free', agg: 'bing', url: 'https://www.bing.com/news/search?q=New+York+Giants', feed: { type: 'rss', url: 'https://www.bing.com/news/search?q=%22New+York+Giants%22&qft=sortbydate%3d%221%22&format=rss', match: NFL_GIANTS }, topic: t, color: '#00809d' },
  { id: 'nyg-gnews', name: 'Google News', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=%22New+York+Giants%22+NFL+when:2d&hl=en-US&gl=US&ceid=US:en' }, topic: t, color: '#4285f4' },

  // Paid / metered (headlines + link out)
  { id: 'athletic-nyg', name: 'The Athletic', short: 'TA', kind: 'news', access: 'paid', url: 'https://www.nytimes.com/athletic/nfl/team/giants/', topic: t, color: '#1a1a1a' },
  { id: 'dn-nyg', name: 'NY Daily News', short: 'DN', kind: 'news', access: 'metered', url: 'https://www.nydailynews.com/sports/football/giants/', topic: t, color: '#0b4d8f' },
  { id: 'newsday-nyg', name: 'Newsday', short: 'ND', kind: 'news', access: 'paid', url: 'https://www.newsday.com/sports/football/giants', topic: t, color: '#00467f' },
  { id: 'njcom-nyg', name: 'NJ.com', short: 'NJ', kind: 'news', access: 'metered', url: 'https://www.nj.com/giants/', topic: t, color: '#2b5797' },
  { id: 'sny-nyg', name: 'SNY', short: 'SNY', kind: 'news', access: 'free', url: 'https://sny.tv/teams/giants', topic: t, color: '#00539b' },

  // YouTube
  { id: 'yt-nyg', name: 'New York Giants', short: 'NYG', kind: 'video', access: 'free', url: 'https://www.youtube.com/@NYGiants', feed: { type: 'youtube', url: 'https://www.youtube.com/@NYGiants', channelId: 'UCk2FqoG8dN5EAz5WU3A0D7A' }, topic: t, color: '#0b2265' },
  { id: 'yt-bbv', name: 'Big Blue View', short: 'BBV', kind: 'video', access: 'free', url: 'https://www.youtube.com/@BigBlueView', feed: { type: 'youtube', url: 'https://www.youtube.com/@BigBlueView', channelId: 'UC4XGArSg0rCTBUkn0MPyQtQ' }, topic: t, color: '#1d47b8' },
  { id: 'yt-talkin', name: "Talkin' Giants", short: 'TG', kind: 'video', access: 'free', url: 'https://www.youtube.com/@TalkinGiants', feed: { type: 'youtube', url: 'https://www.youtube.com/@TalkinGiants', channelId: 'UC7ObcUyUnDoydrRpmwu4Uew' }, topic: t, color: '#a71930' },
  { id: 'yt-lockedon-nyg', name: 'Locked On Giants', short: 'LOG', kind: 'video', access: 'free', url: 'https://www.youtube.com/@LockedOnGiantsNFL', feed: { type: 'youtube', url: 'https://www.youtube.com/@LockedOnGiantsNFL', channelId: 'UCVmzf-nD8oaTBShrW_zTeXA' }, topic: t, color: '#e5132f' },
  { id: 'yt-sny-nyg', name: 'SNY', short: 'SNY', kind: 'video', access: 'free', url: 'https://www.youtube.com/@SNY', feed: { type: 'youtube', url: 'https://www.youtube.com/@SNY', channelId: 'UCIwcLAjjqbRdSmsQYs3fOUQ', match: GIANTS_RE }, topic: t, color: '#00539b' },
  { id: 'yt-nfl-nyg', name: 'NFL', short: 'NFL', kind: 'video', access: 'free', url: 'https://www.youtube.com/@NFL', feed: { type: 'youtube', url: 'https://www.youtube.com/@NFL', channelId: 'UCDVYQ4Zhbm3S2dlz7P1GBDg', match: GIANTS_RE }, topic: t, color: '#013369' },

  // Podcasts (links)
  { id: 'pod-huddle', name: 'Giants Huddle', short: 'GH', kind: 'podcast', access: 'free', url: 'https://www.giants.com/podcasts/', topic: t, color: '#0b2265' },
  { id: 'pod-bbv', name: 'Big Blue View podcasts', short: 'BBV', kind: 'podcast', access: 'free', url: 'https://www.bigblueview.com/pages/podcasts', topic: t, color: '#1d47b8' },
  { id: 'pod-lockedon-nyg', name: 'Locked On Giants', short: 'LOG', kind: 'podcast', access: 'free', url: 'https://www.youtube.com/@LockedOnGiantsNFL', topic: t, color: '#e5132f' },
]

/** Bluesky accounts for Royal Blue's beat. Giants Bluesky is small, so national writers keep only Giants posts. */
const NYG_POSTS = 'giants|nyg|big blue|harbaugh|schoen|nabers|skattebo|dart|mccarthy|metlife'
export const GIANTS_BLUESKY: Account[] = [
  { handle: 'edvalentine.bsky.social', name: 'Ed Valentine', role: 'Big Blue View' },
  { handle: 'raptormkii.bsky.social', name: 'Chris Pflum', role: 'Big Blue View', match: NYG_POSTS },
  { handle: 'evanbarnes.bsky.social', name: 'Evan Barnes', role: 'Newsday', match: NYG_POSTS, days: 21 },
  { handle: 'ralphvacchiano.bsky.social', name: 'Ralph Vacchiano', role: 'FOX Sports', match: NYG_POSTS, days: 21 },
  { handle: 'tonydelgenio.bsky.social', name: 'Tony DelGenio', role: 'Big Blue View', match: NYG_POSTS, days: 30 },
  { handle: 'nygiantsfansuk.bsky.social', name: 'NY Giants Fans UK', role: 'Fans', days: 21 },
  { handle: 'pigskinpapers.bsky.social', name: 'PigskinPapers', role: 'Big Blue View', match: NYG_POSTS, days: 30 },
  { handle: 'plonnfl.bsky.social', name: 'Pat Leonard', role: 'NY Daily News', match: NYG_POSTS },
  { handle: 'artstapleton.bsky.social', name: 'Art Stapleton', role: 'The Record', match: NYG_POSTS },
  { handle: 'jordanraanan.bsky.social', name: 'Jordan Raanan', role: 'ESPN', match: NYG_POSTS },
  { handle: 'charlottecrrll.bsky.social', name: 'Charlotte Carroll', role: 'The Athletic', match: NYG_POSTS },
]
