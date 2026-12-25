import type { Account, Source } from './types'

// The Pinstripe's source registry (the Yankees app). Same shape and rules as
// the Knicks one in ./sources.ts. Every row carries topic 'nyy' so the adapters
// tag stories for baseball (hot stove, injured list, game stories).
// `match` keeps a league-wide feed to Yankees items.
export const YANKS = 'yankee|bronx bomber|aaron judge|\\bjudge\\b|gerrit cole|max fried|carlos rod[oó]n|schlittler|jasson dom[ií]nguez|anthony volpe|austin wells|ben rice|giancarlo stanton|cody bellinger|luis arraez|ryan mcmahon|spencer jones|george lombard|david bednar|clarke schmidt|will warren|aaron boone|brian cashman|hal steinbrenner|yankee stadium|pinstripe'

export const NYY_SOURCES: Source[] = [
  // Team
  { id: 'nyy-mlb', name: 'Yankees.com', short: 'NYY', kind: 'team', access: 'free', url: 'https://www.mlb.com/yankees/news', feed: { type: 'rss', url: 'https://www.mlb.com/yankees/feeds/news/rss.xml' }, topic: 'nyy', color: '#0c2340' },

  // Blogs – free, most publish full text in RSS
  { id: 'pinstripealley', name: 'Pinstripe Alley', short: 'PA', kind: 'blog', access: 'free', url: 'https://www.pinstripealley.com', feed: { type: 'rss', url: 'https://www.pinstripealley.com/rss/current.xml' }, fullText: true, topic: 'nyy', color: '#1c2841' },
  { id: 'yanksgoyard', name: 'Yanks Go Yard', short: 'YGY', kind: 'blog', access: 'free', url: 'https://yanksgoyard.com', feed: { type: 'rss', url: 'https://yanksgoyard.com/feed/' }, fullText: true, topic: 'nyy', color: '#13274f' },
  // Yankees Wire has closed (same id, so saved stories and settings carry over).
  { id: 'yankeeswire', name: 'USA Today', short: 'USAT', kind: 'news', access: 'free', agg: 'gnews', url: 'https://www.usatoday.com/sports/mlb/yankees/', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=intitle:Yankees+site:usatoday.com+when:30d&hl=en-US&gl=US&ceid=US:en' }, topic: 'nyy', color: '#009bff' },
  { id: 'esny-nyy', name: 'Elite Sports NY', short: 'ESNY', kind: 'blog', access: 'free', url: 'https://elitesportsny.com', feed: { type: 'rss', url: 'https://elitesportsny.com/feed/', match: YANKS }, fullText: true, topic: 'nyy', color: '#111' },
  { id: 'fangraphs-nyy', name: 'FanGraphs', short: 'FG', kind: 'blog', access: 'free', url: 'https://blogs.fangraphs.com', feed: { type: 'rss', url: 'https://blogs.fangraphs.com/feed/', match: YANKS }, fullText: true, topic: 'nyy', color: '#3b7a3e' },

  // News – free
  { id: 'nypost-nyy', name: 'New York Post', short: 'NYP', kind: 'news', access: 'free', url: 'https://nypost.com/new-york-yankees/', feed: { type: 'rss', url: 'https://nypost.com/new-york-yankees/feed/' }, topic: 'nyy', color: '#c8102e' },
  { id: 'mlbtr-nyy', name: 'MLB Trade Rumors', short: 'MLBTR', kind: 'news', access: 'free', url: 'https://www.mlbtraderumors.com/new-york-yankees', feed: { type: 'rss', url: 'https://www.mlbtraderumors.com/new-york-yankees/feed' }, fullText: true, topic: 'nyy', color: '#1d3f6e' },
  { id: 'espn-nyy', name: 'ESPN MLB', short: 'E', kind: 'news', access: 'free', url: 'https://www.espn.com/mlb/team/_/name/nyy/new-york-yankees', feed: { type: 'espn', url: 'https://site.api.espn.com/apis/site/v2/sports/baseball/mlb/news?limit=50', match: YANKS }, topic: 'nyy', color: '#d00' },
  { id: 'espn-rss-nyy', name: 'ESPN', short: 'E', kind: 'news', access: 'free', url: 'https://www.espn.com/mlb/', feed: { type: 'rss', url: 'https://www.espn.com/espn/rss/mlb/news', match: YANKS }, topic: 'nyy', color: '#d00' },
  { id: 'cbs-nyy', name: 'CBS Sports', short: 'CBS', kind: 'news', access: 'free', url: 'https://www.cbssports.com/mlb/teams/NYY/new-york-yankees/', feed: { type: 'rss', url: 'https://www.cbssports.com/rss/headlines/mlb/', match: YANKS }, topic: 'nyy', color: '#0d3a7a' },
  { id: 'bing-nyy', name: 'Bing News', short: 'B', kind: 'news', access: 'free', agg: 'bing', url: 'https://www.bing.com/news/search?q=New+York+Yankees', feed: { type: 'rss', url: 'https://www.bing.com/news/search?q=%22New+York+Yankees%22&qft=sortbydate%3d%221%22&format=rss', match: YANKS }, topic: 'nyy', color: '#00809d' },
  { id: 'gnews-nyy', name: 'Google News', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=%22New+York+Yankees%22+when:2d&hl=en-US&gl=US&ceid=US:en' }, topic: 'nyy', color: '#4285f4' },

  // News – paid / metered (headlines + link out)
  { id: 'athletic-nyy', name: 'The Athletic', short: 'TA', kind: 'news', access: 'paid', url: 'https://www.nytimes.com/athletic/mlb/team/yankees/', topic: 'nyy', color: '#1a1a1a' },
  { id: 'dn-nyy', name: 'NY Daily News', short: 'DN', kind: 'news', access: 'metered', url: 'https://www.nydailynews.com/sports/baseball/yankees/', topic: 'nyy', color: '#0b4d8f' },
  { id: 'newsday-nyy', name: 'Newsday', short: 'ND', kind: 'news', access: 'paid', url: 'https://www.newsday.com/sports/baseball/yankees', topic: 'nyy', color: '#00467f' },
  { id: 'yes-nyy', name: 'YES Network', short: 'YES', kind: 'news', access: 'free', url: 'https://www.yesnetwork.com/yankees', topic: 'nyy', color: '#002d72' },

  // YouTube
  { id: 'yt-yankees', name: 'New York Yankees', short: 'NYY', kind: 'video', access: 'free', url: 'https://www.youtube.com/@Yankees', feed: { type: 'youtube', url: 'https://www.youtube.com/@Yankees' }, topic: 'nyy', color: '#0c2340' },
  { id: 'yt-yes', name: 'YES Network', short: 'YES', kind: 'video', access: 'free', url: 'https://www.youtube.com/@YESNetwork', feed: { type: 'youtube', url: 'https://www.youtube.com/@YESNetwork', match: YANKS }, topic: 'nyy', color: '#002d72' },
  { id: 'yt-talkinyanks', name: "Talkin' Yanks", short: 'TY', kind: 'video', access: 'free', url: 'https://www.youtube.com/@TalkinYanks', feed: { type: 'youtube', url: 'https://www.youtube.com/@TalkinYanks' }, topic: 'nyy', color: '#1f1f1f' },
  { id: 'yt-mlb-nyy', name: 'MLB', short: 'MLB', kind: 'video', access: 'free', url: 'https://www.youtube.com/@MLB', feed: { type: 'youtube', url: 'https://www.youtube.com/@MLB', match: YANKS }, topic: 'nyy', color: '#041e42' },
  { id: 'yt-jomboy', name: 'Jomboy Media', short: 'JM', kind: 'video', access: 'free', url: 'https://www.youtube.com/@JomboyMedia', feed: { type: 'youtube', url: 'https://www.youtube.com/@JomboyMedia', match: YANKS }, topic: 'nyy', color: '#e4002b' },
  { id: 'yt-sny-nyy', name: 'SNY', short: 'SNY', kind: 'video', access: 'free', url: 'https://www.youtube.com/@SNY', feed: { type: 'youtube', url: 'https://www.youtube.com/@SNY', match: YANKS }, topic: 'nyy', color: '#00539b' },

  // Podcasts and radio (links)
  { id: 'pod-talkinyanks', name: "Talkin' Yanks", short: 'TY', kind: 'podcast', access: 'free', url: 'https://www.youtube.com/@TalkinYanks', topic: 'nyy', color: '#1f1f1f' },
  { id: 'pod-pa', name: 'Pinstripe Alley Podcast', short: 'PA', kind: 'podcast', access: 'free', url: 'https://www.pinstripealley.com/pinstripe-alley-podcast', topic: 'nyy', color: '#1c2841' },
  { id: 'pod-shoot', name: 'The Show with Joel Sherman', short: 'JS', kind: 'podcast', access: 'free', url: 'https://nypost.com/podcasts/', topic: 'nyy', color: '#c8102e' },
  { id: 'radio-wfan', name: 'WFAN Yankees Radio', short: 'FAN', kind: 'podcast', access: 'free', url: 'https://www.audacy.com/wfan', topic: 'nyy', color: '#e4002b' },
]

/** Bluesky accounts for The Pinstripe's beat. Mixed-topic accounts keep only Yankees posts. */
export const NYY_BLUESKY: Account[] = [
  { handle: 'garyhphillips.bsky.social', name: 'Gary Phillips', role: 'NY Daily News', days: 21 },
  { handle: 'pinstripealley.bsky.social', name: 'Pinstripe Alley', role: 'Fans', days: 21 },
  { handle: 'yankeesbot.bsky.social', name: 'Yankees feed', role: 'Team news', days: 14 },
  { handle: 'conorfoleyyes.bsky.social', name: 'Conor Foley', role: 'YES Network', days: 30 },
  { handle: 'jamessmyth621.bsky.social', name: 'James Smyth', role: 'YES stats', match: YANKS, days: 30 },
  { handle: 'yestoresearch.bsky.social', name: 'Jeff Quagliata', role: 'YES research', days: 30 },
  { handle: 'joelsherman.bsky.social', name: 'Joel Sherman', role: 'NY Post', match: YANKS, days: 21 },
  { handle: 'mlbtraderumors.bsky.social', name: 'MLB Trade Rumors', role: 'Hot stove', match: YANKS, days: 14 },
  { handle: 'jaysonst.bsky.social', name: 'Jayson Stark', role: 'The Athletic', match: YANKS, days: 30 },
  { handle: 'keithlaw.bsky.social', name: 'Keith Law', role: 'Prospects', match: YANKS, days: 30 },
  { handle: 'fangraphs.com', name: 'FanGraphs', role: 'Analysis', match: YANKS, days: 30 },
]
