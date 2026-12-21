import type { Account, Source } from './types'
import { TEAMS } from './snap-teams.ts'

// The Snap's source registry (the whole NFL). Same shape and rules as the
// Knicks one in ./sources.ts; every row carries topic 'snap' so the adapters
// tag stories for football. League-wide outlets first, then each team's own
// ESPN news feed and official YouTube channel (marked with `team`, so the team
// picker can narrow the app down to the teams a fan follows).
const t = 'snap' as const
const gn = (q: string, days = 2) => `https://news.google.com/rss/search?q=${q}+when:${days}d&hl=en-US&gl=US&ceid=US:en`

const LEAGUE: Source[] = [
  { id: 'snap-espn', name: 'ESPN', short: 'E', kind: 'news', access: 'free', url: 'https://www.espn.com/nfl/', feed: { type: 'espn', url: 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/news?limit=50' }, topic: t, color: '#d00' },
  { id: 'snap-nflcom', name: 'NFL.com', short: 'NFL', kind: 'team', access: 'free', agg: 'gnews', url: 'https://www.nfl.com/news/', feed: { type: 'rss', url: gn('site:nfl.com/news') }, topic: t, color: '#013369' },
  { id: 'snap-pft', name: 'ProFootballTalk', short: 'PFT', kind: 'news', access: 'free', url: 'https://www.nbcsports.com/nfl/profootballtalk', feed: { type: 'rss', url: 'https://profootballtalk.nbcsports.com/feed/' }, topic: t, color: '#0a5c36' },
  { id: 'snap-cbs', name: 'CBS Sports', short: 'CBS', kind: 'news', access: 'free', url: 'https://www.cbssports.com/nfl/', feed: { type: 'rss', url: 'https://www.cbssports.com/rss/headlines/nfl/' }, topic: t, color: '#0d3a7a' },
  { id: 'snap-nypost', name: 'New York Post', short: 'NYP', kind: 'news', access: 'free', url: 'https://nypost.com/nfl/', feed: { type: 'rss', url: 'https://nypost.com/nfl/feed/' }, topic: t, color: '#c8102e' },
  { id: 'snap-yahoo', name: 'Yahoo Sports', short: 'Y!', kind: 'news', access: 'free', url: 'https://sports.yahoo.com/nfl/', feed: { type: 'rss', url: 'https://sports.yahoo.com/nfl/rss/' }, topic: t, color: '#6001d2' },
  { id: 'snap-usat', name: 'USA Today', short: 'USA', kind: 'news', access: 'free', agg: 'gnews', url: 'https://www.usatoday.com/sports/nfl/', feed: { type: 'rss', url: gn('site:usatoday.com+NFL') }, topic: t, color: '#009bff' },
  { id: 'snap-si', name: 'Sports Illustrated', short: 'SI', kind: 'news', access: 'free', agg: 'gnews', url: 'https://www.si.com/nfl', feed: { type: 'rss', url: gn('site:si.com/nfl') }, topic: t, color: '#111' },
  { id: 'snap-ringer', name: 'The Ringer', short: 'R', kind: 'blog', access: 'free', agg: 'gnews', url: 'https://www.theringer.com/nfl', feed: { type: 'rss', url: gn('site:theringer.com+NFL', 4) }, topic: t, color: '#222' },
  { id: 'snap-sbn', name: 'SB Nation', short: 'SBN', kind: 'blog', access: 'free', agg: 'gnews', url: 'https://www.sbnation.com/nfl', feed: { type: 'rss', url: gn('site:sbnation.com+NFL') }, topic: t, color: '#c4161c' },
  { id: 'snap-bing', name: 'Bing News', short: 'B', kind: 'news', access: 'free', agg: 'bing', url: 'https://www.bing.com/news/search?q=NFL', feed: { type: 'rss', url: 'https://www.bing.com/news/search?q=NFL&qft=sortbydate%3d%221%22&format=rss' }, topic: t, color: '#00809d' },
  { id: 'snap-gnews', name: 'Google News', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: gn('NFL', 1) }, topic: t, color: '#4285f4' },
  // Paid / metered: headlines through Google News, link out to the publisher
  { id: 'snap-athletic', name: 'The Athletic', short: 'TA', kind: 'news', access: 'paid', agg: 'gnews', url: 'https://www.nytimes.com/athletic/nfl/', feed: { type: 'rss', url: gn('site:nytimes.com/athletic+NFL', 3) }, topic: t, color: '#1a1a1a' },

  // YouTube: league and national shows
  { id: 'snap-yt-nfl', name: 'NFL', short: 'NFL', kind: 'video', access: 'free', url: 'https://www.youtube.com/@NFL', feed: { type: 'youtube', url: 'https://www.youtube.com/@NFL', channelId: 'UCDVYQ4Zhbm3S2dlz7P1GBDg' }, topic: t, color: '#013369' },
  { id: 'snap-yt-nfln', name: 'NFL Network', short: 'NFLN', kind: 'video', access: 'free', url: 'https://www.youtube.com/@nflnetwork', feed: { type: 'youtube', url: 'https://www.youtube.com/@nflnetwork', channelId: 'UC_1H9v258pXiyLDaW0R5exw' }, topic: t, color: '#013369' },
  { id: 'snap-yt-gmfb', name: 'Good Morning Football', short: 'GMFB', kind: 'video', access: 'free', url: 'https://www.youtube.com/@GoodMorningFootball', feed: { type: 'youtube', url: 'https://www.youtube.com/@GoodMorningFootball', channelId: 'UC6vAztUicir81j-bmVKpF7Q' }, topic: t, color: '#f2a900' },
  { id: 'snap-yt-espn', name: 'NFL on ESPN', short: 'ESPN', kind: 'video', access: 'free', url: 'https://www.youtube.com/@ESPNNFL', feed: { type: 'youtube', url: 'https://www.youtube.com/@ESPNNFL', channelId: 'UCiio0ydw439X13KyZgMIcHw' }, topic: t, color: '#d00' },
  { id: 'snap-yt-cbs', name: 'NFL on CBS', short: 'CBS', kind: 'video', access: 'free', url: 'https://www.youtube.com/@NFLonCBS', feed: { type: 'youtube', url: 'https://www.youtube.com/@NFLonCBS', channelId: 'UC7ZUfHFsuQcW7BkTHnXJtqw' }, topic: t, color: '#0d3a7a' },
  { id: 'snap-yt-pff', name: 'Pro Football Focus', short: 'PFF', kind: 'video', access: 'free', url: 'https://www.youtube.com/@profootballfocus', feed: { type: 'youtube', url: 'https://www.youtube.com/@profootballfocus', channelId: 'UCY-IDqcyz8tev_jmRboQRsg' }, topic: t, color: '#0f2a3d' },
]

// Each team: ESPN's team news (headline, summary and link) and the team's own YouTube channel.
const PER_TEAM: Source[] = TEAMS.flatMap((tm): Source[] => [
  { id: `snap-espn-${tm.abbr.toLowerCase()}`, name: `ESPN ${tm.short}`, short: tm.abbr, kind: 'news', access: 'free', url: `https://www.espn.com/nfl/team/_/name/${tm.abbr.toLowerCase()}`, feed: { type: 'espn', url: `https://site.api.espn.com/apis/site/v2/sports/football/nfl/news?team=${tm.id}&limit=12` }, topic: t, team: tm.abbr, color: tm.color },
  { id: `snap-yt-${tm.abbr.toLowerCase()}`, name: tm.name, short: tm.abbr, kind: 'video', access: 'free', url: `https://www.youtube.com/channel/${tm.yt}`, feed: { type: 'youtube', url: `https://www.youtube.com/channel/${tm.yt}`, channelId: tm.yt }, topic: t, team: tm.abbr, color: tm.color },
])

export const SNAP_SOURCES: Source[] = [...LEAGUE, ...PER_TEAM]

/** The Snap's fan voices come from each team's Bluesky fan feeds (see the Fans tab and the gamecast), not a beat list. */
export const SNAP_BLUESKY: Account[] = []
