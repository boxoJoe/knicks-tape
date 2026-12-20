import type { Account, Source } from './types'

// UFCTape's source registry. Same shape and rules as the Knicks one in
// ./sources.ts; every row carries topic 'ufc' so the adapters tag stories for
// fights (bookings, pull-outs, results) instead of basketball.
// `match` keeps a mixed combat-sports feed to MMA / UFC items.
const MMA = 'ufc|mma|octagon|dana white|fight night|mixed martial|bantamweight|flyweight|featherweight|lightweight|welterweight|middleweight|heavyweight|strawweight|pfl|title fight'

export const UFC_SOURCES: Source[] = [
  // Official
  { id: 'ufc-com', name: 'UFC.com', short: 'UFC', kind: 'team', access: 'free', url: 'https://www.ufc.com/news', topic: 'ufc', color: '#d20a0a' },

  // MMA news sites and blogs – free, most publish RSS
  { id: 'mmafighting', name: 'MMA Fighting', short: 'MMAF', kind: 'blog', access: 'free', url: 'https://www.mmafighting.com', feed: { type: 'rss', url: 'https://www.mmafighting.com/rss/current.xml' }, fullText: true, topic: 'ufc', color: '#c41e3a' },
  { id: 'mmajunkie', name: 'MMA Junkie', short: 'MMAJ', kind: 'news', access: 'free', url: 'https://mmajunkie.usatoday.com', feed: { type: 'rss', url: 'https://mmajunkie.usatoday.com/feed/' }, fullText: true, topic: 'ufc', color: '#0a5fd1' },
  { id: 'bloodyelbow', name: 'Bloody Elbow', short: 'BE', kind: 'blog', access: 'free', url: 'https://bloodyelbow.com', feed: { type: 'rss', url: 'https://bloodyelbow.com/feed/', match: MMA }, fullText: true, topic: 'ufc', color: '#8b0000' },
  { id: 'sherdog', name: 'Sherdog', short: 'SD', kind: 'news', access: 'free', url: 'https://www.sherdog.com', feed: { type: 'rss', url: 'https://www.sherdog.com/rss/news.xml', match: MMA }, topic: 'ufc', color: '#1f1f1f' },
  { id: 'mmamania', name: 'MMA Mania', short: 'MMAM', kind: 'blog', access: 'free', url: 'https://www.mmamania.com', feed: { type: 'rss', url: 'https://www.mmamania.com/rss/current.xml' }, fullText: true, topic: 'ufc', color: '#e3262b' },
  { id: 'cageside', name: 'Cageside Press', short: 'CP', kind: 'blog', access: 'free', url: 'https://cagesidepress.com', feed: { type: 'rss', url: 'https://cagesidepress.com/feed/', match: MMA }, fullText: true, topic: 'ufc', color: '#222' },
  { id: 'bjpenn', name: 'BJPenn.com', short: 'BJP', kind: 'blog', access: 'free', url: 'https://www.bjpenn.com', feed: { type: 'rss', url: 'https://www.bjpenn.com/feed/', match: MMA }, topic: 'ufc', color: '#b31b1b' },

  // Big outlets – free headlines
  { id: 'espn-mma', name: 'ESPN MMA', short: 'E', kind: 'news', access: 'free', url: 'https://www.espn.com/mma/', feed: { type: 'rss', url: 'https://www.espn.com/espn/rss/mma/news' }, topic: 'ufc', color: '#d00' },
  { id: 'cbs-mma', name: 'CBS Sports MMA', short: 'CBS', kind: 'news', access: 'free', url: 'https://www.cbssports.com/mma/', feed: { type: 'rss', url: 'https://www.cbssports.com/rss/headlines/mma/' }, topic: 'ufc', color: '#0d3a7a' },
  { id: 'ufc-bing', name: 'Bing News', short: 'B', kind: 'news', access: 'free', agg: 'bing', url: 'https://www.bing.com/news/search?q=UFC', feed: { type: 'rss', url: 'https://www.bing.com/news/search?q=UFC&qft=sortbydate%3d%221%22&format=rss', match: MMA }, topic: 'ufc', color: '#00809d' },
  { id: 'ufc-gnews', name: 'Google News', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=UFC+when:2d&hl=en-US&gl=US&ceid=US:en' }, topic: 'ufc', color: '#4285f4' },

  // Paid / metered (headlines + link out)
  { id: 'athletic-mma', name: 'The Athletic MMA', short: 'TA', kind: 'news', access: 'paid', url: 'https://www.nytimes.com/athletic/ufc/', topic: 'ufc', color: '#1a1a1a' },
  { id: 'nypost-mma', name: 'NY Post MMA', short: 'NYP', kind: 'news', access: 'free', url: 'https://nypost.com/mma/', feed: { type: 'rss', url: 'https://nypost.com/mma/feed/' }, topic: 'ufc', color: '#c8102e' },

  // Social
  { id: 'r-mma', name: 'r/MMA', short: 'r/', kind: 'social', access: 'free', url: 'https://www.reddit.com/r/MMA/', feed: { type: 'reddit', url: 'https://www.reddit.com/r/MMA/hot.json?limit=30' }, topic: 'ufc', color: '#ff4500' },
  { id: 'r-ufc', name: 'r/ufc', short: 'r/', kind: 'social', access: 'free', url: 'https://www.reddit.com/r/ufc/', feed: { type: 'reddit', url: 'https://www.reddit.com/r/ufc/hot.json?limit=30' }, topic: 'ufc', color: '#ff5700' },

  // YouTube
  { id: 'yt-ufc', name: 'UFC', short: 'UFC', kind: 'video', access: 'free', url: 'https://www.youtube.com/@ufc', feed: { type: 'youtube', url: 'https://www.youtube.com/@ufc' }, topic: 'ufc', color: '#d20a0a' },
  { id: 'yt-espnmma', name: 'ESPN MMA', short: 'E', kind: 'video', access: 'free', url: 'https://www.youtube.com/@espnmma', feed: { type: 'youtube', url: 'https://www.youtube.com/@espnmma' }, topic: 'ufc', color: '#d00' },
  { id: 'yt-mmafighting', name: 'MMA Fighting', short: 'MMAF', kind: 'video', access: 'free', url: 'https://www.youtube.com/@MMAFightingonSBN', feed: { type: 'youtube', url: 'https://www.youtube.com/@MMAFightingonSBN' }, topic: 'ufc', color: '#c41e3a' },
  { id: 'yt-helwani', name: 'The Ariel Helwani Show', short: 'AH', kind: 'video', access: 'free', url: 'https://www.youtube.com/@arielhelwani', feed: { type: 'youtube', url: 'https://www.youtube.com/@arielhelwani' }, topic: 'ufc', color: '#111' },
  { id: 'yt-lukethomas', name: 'Luke Thomas', short: 'LT', kind: 'video', access: 'free', url: 'https://www.youtube.com/@lukethomas', feed: { type: 'youtube', url: 'https://www.youtube.com/@lukethomas' }, topic: 'ufc', color: '#3b3b3b' },
  { id: 'yt-morningkombat', name: 'Morning Kombat', short: 'MK', kind: 'video', access: 'free', url: 'https://www.youtube.com/@MorningKombat', feed: { type: 'youtube', url: 'https://www.youtube.com/@MorningKombat' }, topic: 'ufc', color: '#e2a400' },
  { id: 'yt-btb', name: 'Below the Belt', short: 'BTB', kind: 'video', access: 'free', url: 'https://www.youtube.com/@BelowTheBeltShow', feed: { type: 'youtube', url: 'https://www.youtube.com/@BelowTheBeltShow' }, topic: 'ufc', color: '#5a2d82' },
  { id: 'yt-sherdog', name: 'Sherdog', short: 'SD', kind: 'video', access: 'free', url: 'https://www.youtube.com/@sherdog', feed: { type: 'youtube', url: 'https://www.youtube.com/@sherdog' }, topic: 'ufc', color: '#1f1f1f' },
  { id: 'yt-fightpass', name: 'UFC Fight Pass', short: 'FP', kind: 'video', access: 'free', url: 'https://www.youtube.com/@UFCFightPass', feed: { type: 'youtube', url: 'https://www.youtube.com/@UFCFightPass' }, topic: 'ufc', color: '#9b0000' },
  { id: 'yt-fullsend', name: 'Full Send MMA', short: 'FS', kind: 'video', access: 'free', url: 'https://www.youtube.com/@FullSendMMA', feed: { type: 'youtube', url: 'https://www.youtube.com/@FullSendMMA' }, topic: 'ufc', color: '#000' },

  // Podcasts (links)
  { id: 'pod-mmahour', name: 'The MMA Hour', short: 'HR', kind: 'podcast', access: 'free', url: 'https://www.mmafighting.com/the-mma-hour', topic: 'ufc', color: '#c41e3a' },
  { id: 'pod-weighingin', name: 'Weighing In', short: 'WI', kind: 'podcast', access: 'free', url: 'https://www.mmafighting.com/weighing-in', topic: 'ufc', color: '#444' },
  { id: 'pod-btb', name: 'Below the Belt', short: 'BTB', kind: 'podcast', access: 'free', url: 'https://www.youtube.com/@BelowTheBeltShow', topic: 'ufc', color: '#5a2d82' },
]

/** Bluesky accounts for UFCTape's beat. Mixed-topic accounts keep only fight posts. */
const FIGHT = 'ufc|mma|fight|bout|octagon|title|champ|card|knock|submi|decision|weigh|dana|pfl|cage'
export const UFC_BLUESKY: Account[] = [
  { handle: 'mmafighting.bsky.social', name: 'MMA Fighting', role: 'Outlet' },
  { handle: 'bloodyelbow.com', name: 'Bloody Elbow', role: 'Outlet', match: FIGHT },
  { handle: 'lukethomas.bsky.social', name: 'Luke Thomas', role: 'Analyst' },
  { handle: 'joseyoungs.bsky.social', name: 'José Youngs', role: 'MMA Fighting', match: FIGHT },
  { handle: 'pridefightingchampionships.com', name: 'Brent Brookhouse', role: 'CBS Sports', match: FIGHT },
  { handle: 'jasonburgos.bsky.social', name: 'Jason Burgos', role: 'Sportsnaut', match: FIGHT },
  { handle: 'lynchonsports.bsky.social', name: 'James Lynch', role: 'Reporter', match: FIGHT },
  { handle: 'ufcmma.bsky.social', name: 'UFC MMA', role: 'Stats & news' },
  { handle: 'skcombat.bsky.social', name: 'Sportskeeda MMA', role: 'Outlet', match: FIGHT },
  { handle: 'mmastack.bsky.social', name: 'MMA Stack', role: 'News', match: FIGHT },
]
