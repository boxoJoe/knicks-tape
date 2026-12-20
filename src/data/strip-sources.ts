import type { Account, Source } from './types'

// The Strip's news desk: what's happening in the funny pages (new strips,
// retirements, anniversaries, cartoonists in the news). Same shape as the
// other apps' registries. The strips themselves live in ./strip-catalog.ts.
const S = 'strip' as const
// The Daily Cartoonist's own feed answers 404 to GitHub's servers (2026-12-20), so it's read through Bing.
const gnews = (q: string) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`
const bing = (q: string) => `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&qft=sortbydate%3d%221%22&format=rss`

export const STRIP_SOURCES: Source[] = [
  { id: 's-dailycartoonist', name: 'The Daily Cartoonist', short: 'DC', kind: 'blog', access: 'free', url: 'https://www.dailycartoonist.com', agg: 'bing', feed: { type: 'rss', url: bing('site:dailycartoonist.com') }, topic: S, color: '#e2231a' },
  { id: 's-tcj', name: 'The Comics Journal', short: 'TCJ', kind: 'news', access: 'free', url: 'https://www.tcj.com', feed: { type: 'rss', url: 'https://www.tcj.com/feed/' }, topic: S, color: '#222222' },
  { id: 's-gocomics-blog', name: 'Bing News: GoComics', short: 'GC', kind: 'news', access: 'free', agg: 'bing', url: 'https://www.gocomics.com/news', feed: { type: 'rss', url: bing('GoComics comic strip') }, topic: S, color: '#f6c500' },
  { id: 's-bing', name: 'Bing News: comic strips', short: 'B', kind: 'news', access: 'free', agg: 'bing', url: 'https://www.bing.com/news', feed: { type: 'rss', url: bing('"comic strip" OR cartoonist OR "Calvin and Hobbes" OR Peanuts Snoopy') }, topic: S, color: '#1f5fbf' },
  { id: 's-gnews', name: 'Google News: the funnies', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: gnews('"comic strip" OR "syndicated cartoonist" OR "newspaper comics"') }, topic: S, color: '#2a9d4b' },
]

// Cartoonists and the comics houses on Bluesky (handles checked 2026-12-20).
export const STRIP_BLUESKY: Account[] = [
  { handle: 'officialgocomics.bsky.social', name: 'GoComics', role: 'Syndicate' },
  { handle: 'comicskingdom.bsky.social', name: 'Comics Kingdom', role: 'Syndicate' },
  { handle: 'dailycartoonist.bsky.social', name: 'The Daily Cartoonist', role: 'News' },
  { handle: 'billamend.bsky.social', name: 'Bill Amend', role: 'FoxTrot' },
  { handle: 'danasimpson.com', name: 'Dana Simpson', role: 'Phoebe and Her Unicorn' },
  { handle: 'georgiadunnbcn.bsky.social', name: 'Georgia Dunn', role: 'Breaking Cat News' },
  { handle: 'hilaryprice.bsky.social', name: 'Hilary Price', role: 'Rhymes with Orange' },
  { handle: 'sarahseeandersen.bsky.social', name: 'Sarah Andersen', role: 'Sarah’s Scribbles' },
  { handle: 'poorlydrawnlines.bsky.social', name: 'Poorly Drawn Lines', role: 'Reza Farazmand' },
  { handle: 'zachweinersmith.bsky.social', name: 'Zach Weinersmith', role: 'SMBC' },
  { handle: 'xkcd.com', name: 'Randall Munroe', role: 'xkcd' },
]
