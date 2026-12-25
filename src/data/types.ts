// Domain model. Kept framework-free so it can be reused by a native (Swift) port
// or a backend aggregator later.

export type SourceKind = 'news' | 'blog' | 'team' | 'social' | 'video' | 'podcast' | 'gov'
export type Access = 'free' | 'paid' | 'metered'

export interface Source {
  id: string
  name: string
  short: string // 2-3 letter monogram
  kind: SourceKind
  access: Access
  url: string
  /** Where an adapter pulls from (RSS, Reddit JSON, YouTube channel feed, etc.). */
  /** knicksOnly: keep only Knicks items. match: keep only items matching this regex (case-insensitive). */
  feed?: { type: 'rss' | 'reddit' | 'youtube' | 'api' | 'espn' | /** a web page that lists dated documents */ 'page'; url: string; knicksOnly?: boolean; match?: string; channelId?: string; /** a Google News search to read when the feed fails or is empty */ backup?: string }
  /** Which app the source belongs to. Default: the Knicks. */
  topic?: 'ufc' | 'golf' | 'nyy' | 'giants' | 'register' | 'strip' | 'currents' | 'snap' | 'nba' | 'byte'
  /** The team a source covers, for the team picker: The Snap uses the NFL team abbr, The Handle the NBA team's ESPN id. */
  team?: string
  /** The Register: the desk a source always files under (world, courts, congress…). */
  desk?: StoryTag[]
  /** Hours between reads on the website's build, for sources that publish weekly or slower. Unset: every build. */
  hours?: number
  /** Currents: who is speaking, for the Analysis desk (a source that publishes its own analysis, not news). */
  voice?: Voice
  /** The Register: a magazine, kept for days and ranked to age slowly. 'features' also fills the Long reads shelf. */
  mag?: 'features' | 'weekly'
  /** The Register: carries a morning newsletter for the Morning sheets, and stays out of the news lists.
   *  path: what an edition's address contains, to tell it from the rest of the outlet's feed. */
  /** hours: when editions go out, New York time, to tell them from the outlet's other briefings. */
  sheet?: { path?: string; hours?: [number, number] }
  /** Added after launch: on for everyone, even readers who saved their source list before it existed. */
  late?: boolean
  /** GolfGrip: equipment / gear outlet (feeds the Equipment tab). */
  gear?: boolean
  /** Read this many hours of the feed, all of it: for long feeds that aren't newest first, where a count would cut off new stories. */
  span?: number
  /** News aggregator: Google News (links can't be resolved) or Bing News (links unwrap). */
  agg?: 'gnews' | 'bing'
  color: string
  /** Feed carries the whole article, so it can be read inside the app. */
  fullText?: boolean
}

/** Currents' Analysis desk, by who wrote it. */
export type Voice = 'monitor' | 'state' | 'advocate' | 'consult' | 'street' | 'law' | 'academic'

export type StoryTag = 'game' | 'rumor' | 'injury' | 'analysis' | 'feature' | 'highlight' | 'presser' | 'gear'
  // The Register's desks
  | 'breaking' | 'us' | 'world' | 'congress' | 'whitehouse' | 'courts' | 'election' | 'war' | 'economy' | 'tech' | 'testimony' | 'opinion'
  // Currents' desks (the electricity industry)
  | 'rules' | 'ferc' | 'rto' | 'markets' | 'reliability' | 'transmission' | 'planning' | 'loads' | 'gas' | 'policy' | 'brattle' | 'baaja'
  // The Byte's desks (technology; it shares breaking, policy, opinion and feature)
  | 'ai' | 'chips' | 'security' | 'bigtech' | 'software' | 'gadgets' | 'science' | 'startups' | 'company'

export interface Story {
  id: string
  sourceId: string
  title: string
  dek?: string
  author?: string
  url: string
  publishedAt: string // ISO
  tags: StoryTag[]
  players?: string[] // player ids
  minutes?: number // read / watch / listen length
  body?: string[] // paragraphs shown in the reader (free sources / excerpts only)
  hot?: number // 0-100 engagement score used for ranking
  outlet?: string // original publisher, for aggregator feeds like Google News
  full?: boolean // body is the complete article, not an excerpt
  extracted?: boolean // text pulled from the web page by reader mode
  seenAt?: string // when the build first saw the story (The Register keeps stories across runs)
  headlines?: string[] // The Register: other headlines the same article ran under (register-twins.ts)
  copyOf?: string // The Register: another outlet's copy of the article with this id; counted, never listed
  teams?: string[] // The Handle: NBA teams the story is about (ESPN ids), from the feed's own tags
}

export interface Player {
  id: string
  name: string
  number: string
  pos: string
  ppg: number
  rpg: number
  apg: number
  fg: number // %
  status: 'active' | 'questionable' | 'out'
  note?: string
}

export interface Game {
  id: string
  opponent: string
  oppAbbr: string
  home: boolean
  tipoff: string // ISO
  tv: string
  result?: { us: number; them: number }
  cup?: boolean
}

export interface StandingRow {
  team: string
  abbr: string
  w: number
  l: number
  streak: string
}

export interface Rumor {
  id: string
  headline: string
  detail: string
  reporter: string
  outlet: string
  tier: 1 | 2 | 3 // 1 = top insider, 3 = aggregator / speculation
  heat: number // 0-100
  players: string[]
  reportedAt: string
}

export interface LiveGame {
  gameId: string
  opponent: string
  oppAbbr: string
  tv: string
  period: number
  clock: string
  us: number
  them: number
  quarters: { us: number[]; them: number[] }
  leaders: { name: string; line: string }[]
  plays: { t: string; text: string; team: 'us' | 'them' }[]
  winProb: number // 0-100 for NYK
}

/** A short social post (Bluesky). */
export interface Post {
  id: string
  handle: string
  name: string
  text: string
  createdAt: string
  url: string
  likes: number
  reposts: number
  replies: number
  avatar?: string
  image?: string
  linkTitle?: string // headline of the article the post links to
  linkText?: string // and its summary
  link?: string // address of the article or page the post links to (link card first, else the first link in the text)
  long?: string // the post with its line breaks kept
  via?: 'bluesky' | 'reddit' | 'youtube' | 'ytcomment' // where a crowd post came from
  on?: string // YouTube: title of the video or stream it was said on
}

/** A YouTube video from a Knicks channel. */
export interface Video {
  id: string
  sourceId: string
  title: string
  description: string
  url: string
  publishedAt: string
  thumb: string
  views?: number
}

/** Something the reader saved, kept whole on the device so it outlasts the feed it came from. Exactly one of story, post or video. */
export interface SavedItem {
  at: string // when it was saved, ISO
  story?: Story
  post?: Post
  video?: Video
}

export interface Account {
  handle: string
  name: string
  role: string // "SNY", "Fan", "The Athletic"…
  /** Mixed-topic accounts: keep only posts matching this regex. */
  match?: string
  /** How many recent posts to look through for matching ones (default 15). */
  scan?: number
  /** How many days of posts to keep (default 10). */
  days?: number
  /** Always show this many of the account's latest posts, even when they are older than `days`. */
  min?: number
  /** When filling up to `min` with older posts, take ones matching this regex first. */
  prefer?: string
  /** The Handle: a team beat writer's team (ESPN id). */
  team?: string
}
