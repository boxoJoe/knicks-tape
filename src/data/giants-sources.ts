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
  { id: 'nyg-com', name: 'Giants.com', short: 'NYG', kind: 'team', access: 'free', agg: 'gnews', url: 'https://www.giants.com/news/', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=site:giants.com+when:4d&hl=en-US&gl=US&ceid=US:en' }, topic: t, color: '#0b2265' },

  // Blogs – free, most publish the full article in RSS
  { id: 'bbv', name: 'Big Blue View', short: 'BBV', kind: 'blog', access: 'free', url: 'https://www.bigblueview.com', feed: { type: 'rss', url: 'https://www.bigblueview.com/rss/current.xml' }, fullText: true, topic: t, color: '#1d47b8' },
  { id: 'giantswire', name: 'Giants Wire', short: 'GW', kind: 'news', access: 'free', agg: 'gnews', url: 'https://giantswire.usatoday.com', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=site:giantswire.usatoday.com+when:4d&hl=en-US&gl=US&ceid=US:en' }, topic: t, color: '#009bff' },
  { id: 'esny-nyg', name: 'Elite Sports NY', short: 'ESNY', kind: 'blog', access: 'free', url: 'https://elitesportsny.com/category/nfl/new-york-giants/', feed: { type: 'rss', url: 'https://elitesportsny.com/feed/', match: NFL_GIANTS }, fullText: true, topic: t, color: '#111' },

  // News – free
  { id: 'espn-nyg', name: 'ESPN', short: 'E', kind: 'news', access: 'free', url: 'https://www.espn.com/nfl/team/_/name/nyg/new-york-giants', feed: { type: 'espn', url: 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/news?team=19&limit=40' }, topic: t, color: '#d00' },
  { id: 'nypost-nyg', name: 'New York Post', short: 'NYP', kind: 'news', access: 'free', url: 'https://nypost.com/new-york-giants/', feed: { type: 'rss', url: 'https://nypost.com/new-york-giants/feed/' }, topic: t, color: '#c8102e' },
  { id: 'cbs-nyg', name: 'CBS Sports', short: 'CBS', kind: 'news', access: 'free', url: 'https://www.cbssports.com/nfl/teams/NYG/new-york-giants/', feed: { type: 'rss', url: 'https://www.cbssports.com/rss/headlines/nfl/', match: GIANTS_RE }, topic: t, color: '#0d3a7a' },
  { id: 'nyg-bing', name: 'Bing News', short: 'B', kind: 'news', access: 'free', agg: 'bing', url: 'https://www.bing.com/news/search?q=New+York+Giants', feed: { type: 'rss', url: 'https://www.bing.com/news/search?q=%22New+York+Giants%22&qft=sortbydate%3d%221%22&format=rss', match: NFL_GIANTS }, topic: t, color: '#00809d' },
  { id: 'nyg-gnews', name: 'Google News', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=%22New+York+Giants%22+NFL+when:2d&hl=en-US&gl=US&ceid=US:en' }, topic: t, color: '#4285f4' },

  // Paid / metered: headlines through Google News, link out to the publisher
  { id: 'athletic-nyg', name: 'The Athletic', short: 'TA', kind: 'news', access: 'paid', agg: 'gnews', url: 'https://www.nytimes.com/athletic/nfl/team/giants/', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=site:nytimes.com/athletic+%22New+York+Giants%22+when:4d&hl=en-US&gl=US&ceid=US:en', match: GIANTS_RE }, topic: t, color: '#1a1a1a' },
  { id: 'dn-nyg', name: 'NY Daily News', short: 'DN', kind: 'news', access: 'metered', agg: 'gnews', url: 'https://www.nydailynews.com/sports/football/giants/', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=site:nydailynews.com+%22Giants%22+NFL+when:4d&hl=en-US&gl=US&ceid=US:en', match: GIANTS_RE }, topic: t, color: '#0b4d8f' },
  { id: 'newsday-nyg', name: 'Newsday', short: 'ND', kind: 'news', access: 'paid', agg: 'gnews', url: 'https://www.newsday.com/sports/football/giants', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=site:newsday.com/sports/football/giants+when:7d&hl=en-US&gl=US&ceid=US:en' }, topic: t, color: '#00467f' },
  { id: 'njcom-nyg', name: 'NJ.com', short: 'NJ', kind: 'news', access: 'metered', agg: 'gnews', url: 'https://www.nj.com/giants/', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=site:nj.com/giants+when:7d&hl=en-US&gl=US&ceid=US:en' }, topic: t, color: '#2b5797' },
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

/** Royal Blue has no Bluesky beat: Joe asked for it to be taken out (2026-12-20). */
export const GIANTS_BLUESKY: Account[] = []
