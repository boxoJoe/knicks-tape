import type { Account, Source } from './types'

// The Byte's source registry: technology news. Same shape and rules as The Register's
// (register-sources.ts). Every row carries topic 'byte', so stories are filed on tech desks and
// go through the tech filter (byte-filter.ts). `desk` pins a source to a desk; `mag` marks the
// slower, longer writers; `backup` is the news search to read when an outlet's own feed fails.
//
// Chosen for reporting: newsrooms with editors and corrections, the technology desks of the
// national papers and wires, and specialists in chips, security and software. Left out on
// purpose: review farms, rumor blogs, coupon sites and stock tip sheets.
const B = 'byte' as const
const gnews = (q: string) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`

export const BYTE_SOURCES: Source[] = [
  // Technology newsrooms
  { id: 'b-ars', name: 'Ars Technica', short: 'ARS', kind: 'news', access: 'free', url: 'https://arstechnica.com', feed: { type: 'rss', url: 'https://feeds.arstechnica.com/arstechnica/index', backup: gnews('site:arstechnica.com when:2d') }, topic: B, color: '#ff4e00' },
  { id: 'b-verge', name: 'The Verge', short: 'TV', kind: 'news', access: 'metered', url: 'https://www.theverge.com', feed: { type: 'rss', url: 'https://www.theverge.com/rss/index.xml', backup: gnews('site:theverge.com when:2d') }, topic: B, color: '#5200ff' },
  { id: 'b-wired', name: 'Wired', short: 'W', kind: 'news', access: 'metered', url: 'https://www.wired.com', feed: { type: 'rss', url: 'https://www.wired.com/feed/rss', backup: gnews('site:wired.com when:2d') }, topic: B, color: '#111' },
  { id: 'b-tc', name: 'TechCrunch', short: 'TC', kind: 'news', access: 'free', url: 'https://techcrunch.com', feed: { type: 'rss', url: 'https://techcrunch.com/feed/', backup: gnews('site:techcrunch.com when:2d') }, topic: B, color: '#0a9e01' },
  { id: 'b-404', name: '404 Media', short: '404', kind: 'news', access: 'metered', url: 'https://www.404media.co', feed: { type: 'rss', url: 'https://www.404media.co/rss/', backup: gnews('site:404media.co when:4d') }, topic: B, color: '#1f1f1f' },
  { id: 'b-reguk', name: 'The Register (UK)', short: 'REG', kind: 'news', access: 'free', url: 'https://www.theregister.com', feed: { type: 'rss', url: 'https://www.theregister.com/headlines.atom', backup: gnews('site:theregister.com when:2d') }, topic: B, color: '#d8232a' },
  { id: 'b-engadget', name: 'Engadget', short: 'ENG', kind: 'news', access: 'free', url: 'https://www.engadget.com', feed: { type: 'rss', url: 'https://www.engadget.com/rss.xml', backup: gnews('site:engadget.com when:2d') }, topic: B, color: '#6c2bd9' },
  { id: 'b-platformer', name: 'Platformer', short: 'PF', kind: 'news', access: 'metered', url: 'https://www.platformer.news', feed: { type: 'rss', url: 'https://www.platformer.news/rss/', backup: gnews('site:platformer.news when:7d') }, topic: B, color: '#d0402b', mag: 'weekly' },
  { id: 'b-info', name: 'The Information', short: 'TI', kind: 'news', access: 'paid', url: 'https://www.theinformation.com', feed: { type: 'rss', url: 'https://www.theinformation.com/feed', backup: gnews('site:theinformation.com/articles when:2d') }, topic: B, color: '#c4122f' },
  { id: 'b-geekwire', name: 'GeekWire', short: 'GW', kind: 'news', access: 'free', url: 'https://www.geekwire.com', feed: { type: 'rss', url: 'https://www.geekwire.com/feed/', backup: gnews('site:geekwire.com when:2d') }, topic: B, color: '#0b6fa4' },
  { id: 'b-row', name: 'Rest of World', short: 'ROW', kind: 'news', access: 'free', url: 'https://restofworld.org', feed: { type: 'rss', url: 'https://restofworld.org/feed/latest/', backup: gnews('site:restofworld.org when:7d') }, topic: B, color: '#e2583e' },

  // National papers, wires and broadcasters: their technology desks
  { id: 'b-reuters', name: 'Reuters: Technology', short: 'R', kind: 'news', access: 'metered', agg: 'gnews', url: 'https://www.reuters.com/technology/', feed: { type: 'rss', url: gnews('site:reuters.com/technology when:2d') }, topic: B, color: '#fa6400' },
  { id: 'b-ap', name: 'Associated Press: Technology', short: 'AP', kind: 'news', access: 'free', agg: 'gnews', url: 'https://apnews.com/technology', feed: { type: 'rss', url: gnews('site:apnews.com (AI OR tech OR technology OR chip OR cyber OR software) when:2d') }, topic: B, color: '#e4002b' },
  { id: 'b-bloomberg', name: 'Bloomberg: Technology', short: 'BBG', kind: 'news', access: 'paid', url: 'https://www.bloomberg.com/technology', feed: { type: 'rss', url: 'https://feeds.bloomberg.com/technology/news.rss', backup: gnews('site:bloomberg.com technology when:1d') }, topic: B, color: '#5b2be0' },
  { id: 'b-wsj', name: 'Wall Street Journal: Technology', short: 'WSJ', kind: 'news', access: 'paid', url: 'https://www.wsj.com/tech', feed: { type: 'rss', url: 'https://feeds.content.dowjones.io/public/rss/RSSWSJD', backup: gnews('site:wsj.com/tech when:2d') }, topic: B, span: 48, color: '#0274b6' },
  { id: 'b-nyt', name: 'New York Times: Technology', short: 'NYT', kind: 'news', access: 'paid', url: 'https://www.nytimes.com/section/technology', feed: { type: 'rss', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml' }, topic: B, color: '#111' },
  { id: 'b-wapo', name: 'Washington Post: Technology', short: 'WP', kind: 'news', access: 'paid', url: 'https://www.washingtonpost.com/technology/', feed: { type: 'rss', url: 'https://feeds.washingtonpost.com/rss/business/technology', backup: gnews('site:washingtonpost.com/technology when:3d') }, topic: B, color: '#231f20' },
  { id: 'b-ft', name: 'Financial Times: Technology', short: 'FT', kind: 'news', access: 'paid', url: 'https://www.ft.com/technology', feed: { type: 'rss', url: 'https://www.ft.com/technology?format=rss' }, topic: B, color: '#990f3d' },
  { id: 'b-economist', name: 'The Economist: Science and technology', short: 'TE', kind: 'news', access: 'paid', url: 'https://www.economist.com/science-and-technology', feed: { type: 'rss', url: 'https://www.economist.com/science-and-technology/rss.xml', backup: gnews('site:economist.com/science-and-technology when:10d') }, topic: B, mag: 'features', color: '#e3120b' },
  { id: 'b-bbc', name: 'BBC: Technology', short: 'BBC', kind: 'news', access: 'free', url: 'https://www.bbc.com/innovation/technology', feed: { type: 'rss', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml' }, topic: B, color: '#bb1919' },
  { id: 'b-guardian', name: 'The Guardian: Technology', short: 'G', kind: 'news', access: 'free', url: 'https://www.theguardian.com/technology', feed: { type: 'rss', url: 'https://www.theguardian.com/technology/rss', backup: gnews('site:theguardian.com/technology when:2d') }, topic: B, color: '#052962' },
  { id: 'b-npr', name: 'NPR: Technology', short: 'NPR', kind: 'news', access: 'free', url: 'https://www.npr.org/sections/technology/', feed: { type: 'rss', url: 'https://feeds.npr.org/1019/rss.xml' }, topic: B, color: '#d62021' },
  { id: 'b-cnbc', name: 'CNBC: Technology', short: 'CNBC', kind: 'news', access: 'free', url: 'https://www.cnbc.com/technology/', feed: { type: 'rss', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=19854910', backup: gnews('site:cnbc.com technology when:1d') }, topic: B, color: '#005594' },
  { id: 'b-axios', name: 'Axios: Technology', short: 'AX', kind: 'news', access: 'free', agg: 'gnews', url: 'https://www.axios.com/technology', feed: { type: 'rss', url: gnews('site:axios.com (AI OR tech OR chips OR cyber OR OpenAI) when:2d') }, topic: B, color: '#1d1d1d' },
  { id: 'b-scmp', name: 'South China Morning Post: Tech', short: 'SCMP', kind: 'news', access: 'metered', url: 'https://www.scmp.com/tech', feed: { type: 'rss', url: 'https://www.scmp.com/rss/36/feed', backup: gnews('site:scmp.com/tech when:2d') }, topic: B, color: '#001246' },

  // Chips, hardware and data centers
  { id: 'b-toms', name: "Tom's Hardware", short: 'TH', kind: 'news', access: 'free', url: 'https://www.tomshardware.com', feed: { type: 'rss', url: 'https://www.tomshardware.com/feeds/all', backup: gnews('site:tomshardware.com when:2d') }, topic: B, color: '#c1121f' },
  { id: 'b-sth', name: 'ServeTheHome', short: 'STH', kind: 'news', access: 'free', url: 'https://www.servethehome.com', feed: { type: 'rss', url: 'https://www.servethehome.com/feed/' }, topic: B, desk: ['chips'], color: '#1f5f99' },
  { id: 'b-chips', name: 'Chips and Cheese', short: 'C&C', kind: 'news', access: 'free', url: 'https://chipsandcheese.com', feed: { type: 'rss', url: 'https://chipsandcheese.com/feed' }, topic: B, desk: ['chips'], mag: 'features', color: '#c98a00' },
  { id: 'b-semi', name: 'SemiAnalysis', short: 'SA', kind: 'news', access: 'metered', url: 'https://newsletter.semianalysis.com', feed: { type: 'rss', url: 'https://newsletter.semianalysis.com/feed', backup: gnews('site:newsletter.semianalysis.com when:10d') }, topic: B, desk: ['chips'], mag: 'features', color: '#e8761e' },
  { id: 'b-eetimes', name: 'EE Times', short: 'EET', kind: 'news', access: 'free', url: 'https://www.eetimes.com', feed: { type: 'rss', url: 'https://www.eetimes.com/feed/', backup: gnews('site:eetimes.com when:4d') }, topic: B, desk: ['chips'], color: '#00548b' },
  { id: 'b-dcd', name: 'Data Center Dynamics', short: 'DCD', kind: 'news', access: 'free', url: 'https://www.datacenterdynamics.com', feed: { type: 'rss', url: 'https://www.datacenterdynamics.com/en/rss/', backup: gnews('site:datacenterdynamics.com when:2d') }, topic: B, color: '#00857c' },
  { id: 'b-phoronix', name: 'Phoronix', short: 'PHX', kind: 'news', access: 'free', url: 'https://www.phoronix.com', feed: { type: 'rss', url: 'https://www.phoronix.com/rss.php' }, topic: B, desk: ['software'], color: '#2f7d32' },

  // Security
  { id: 'b-krebs', name: 'Krebs on Security', short: 'KRB', kind: 'blog', access: 'free', url: 'https://krebsonsecurity.com', feed: { type: 'rss', url: 'https://krebsonsecurity.com/feed/' }, topic: B, desk: ['security'], mag: 'weekly', color: '#8d1b1b' },
  { id: 'b-bleeping', name: 'BleepingComputer', short: 'BC', kind: 'news', access: 'free', url: 'https://www.bleepingcomputer.com', feed: { type: 'rss', url: 'https://www.bleepingcomputer.com/feed/', backup: gnews('site:bleepingcomputer.com/news when:2d') }, topic: B, color: '#1b4f8f' },
  { id: 'b-record', name: 'The Record', short: 'REC', kind: 'news', access: 'free', url: 'https://therecord.media', feed: { type: 'rss', url: 'https://therecord.media/feed', backup: gnews('site:therecord.media when:3d') }, topic: B, desk: ['security'], color: '#ec1c24' },
  { id: 'b-cyberscoop', name: 'CyberScoop', short: 'CS', kind: 'news', access: 'free', url: 'https://cyberscoop.com', feed: { type: 'rss', url: 'https://cyberscoop.com/feed/', backup: gnews('site:cyberscoop.com when:3d') }, topic: B, desk: ['security'], color: '#123c69' },
  { id: 'b-secweek', name: 'SecurityWeek', short: 'SW', kind: 'news', access: 'free', url: 'https://www.securityweek.com', feed: { type: 'rss', url: 'https://www.securityweek.com/feed/', backup: gnews('site:securityweek.com when:2d') }, topic: B, desk: ['security'], color: '#0f6e84' },
  { id: 'b-darkreading', name: 'Dark Reading', short: 'DR', kind: 'news', access: 'free', url: 'https://www.darkreading.com', feed: { type: 'rss', url: 'https://www.darkreading.com/rss.xml', backup: gnews('site:darkreading.com when:2d') }, topic: B, desk: ['security'], color: '#333' },
  { id: 'b-cisa', name: 'CISA advisories', short: 'CISA', kind: 'gov', access: 'free', url: 'https://www.cisa.gov/news-events/cybersecurity-advisories', feed: { type: 'rss', url: 'https://www.cisa.gov/cybersecurity-advisories/all.xml' }, topic: B, desk: ['security'], color: '#005288' },

  // Phones, computers and the companies that make them
  { id: 'b-macrumors', name: 'MacRumors', short: 'MR', kind: 'news', access: 'free', url: 'https://www.macrumors.com', feed: { type: 'rss', url: 'https://feeds.macrumors.com/MacRumors-All', backup: gnews('site:macrumors.com when:2d') }, topic: B, desk: ['gadgets'], color: '#8e1b1b' },
  { id: 'b-9to5mac', name: '9to5Mac', short: '9M', kind: 'news', access: 'free', url: 'https://9to5mac.com', feed: { type: 'rss', url: 'https://9to5mac.com/feed/', backup: gnews('site:9to5mac.com when:2d') }, topic: B, desk: ['gadgets'], color: '#0a84c1' },
  { id: 'b-9to5google', name: '9to5Google', short: '9G', kind: 'news', access: 'free', url: 'https://9to5google.com', feed: { type: 'rss', url: 'https://9to5google.com/feed/', backup: gnews('site:9to5google.com when:2d') }, topic: B, desk: ['gadgets'], color: '#4285f4' },
  { id: 'b-aa', name: 'Android Authority', short: 'AA', kind: 'news', access: 'free', url: 'https://www.androidauthority.com', feed: { type: 'rss', url: 'https://www.androidauthority.com/feed/', backup: gnews('site:androidauthority.com when:2d') }, topic: B, desk: ['gadgets'], color: '#00a676' },

  // Software, open source and digital rights
  { id: 'b-lwn', name: 'LWN.net', short: 'LWN', kind: 'news', access: 'metered', url: 'https://lwn.net', feed: { type: 'rss', url: 'https://lwn.net/headlines/rss' }, topic: B, desk: ['software'], color: '#8a1c1c' },
  { id: 'b-willison', name: 'Simon Willison', short: 'SW', kind: 'blog', access: 'free', url: 'https://simonwillison.net', feed: { type: 'rss', url: 'https://simonwillison.net/atom/entries/' }, topic: B, desk: ['ai','software'], color: '#7a1f7a' },
  { id: 'b-eff', name: 'Electronic Frontier Foundation', short: 'EFF', kind: 'blog', access: 'free', url: 'https://www.eff.org/deeplinks', feed: { type: 'rss', url: 'https://www.eff.org/rss/updates.xml' }, topic: B, desk: ['policy'], color: '#c8102e' },

  // Long reads and analysis
  { id: 'b-mittr', name: 'MIT Technology Review', short: 'TR', kind: 'news', access: 'metered', url: 'https://www.technologyreview.com', feed: { type: 'rss', url: 'https://www.technologyreview.com/feed/', backup: gnews('site:technologyreview.com when:7d') }, topic: B, mag: 'features', color: '#000' },
  { id: 'b-spectrum', name: 'IEEE Spectrum', short: 'IEEE', kind: 'news', access: 'free', url: 'https://spectrum.ieee.org', feed: { type: 'rss', url: 'https://spectrum.ieee.org/feeds/feed.rss', backup: gnews('site:spectrum.ieee.org when:7d') }, topic: B, mag: 'features', color: '#00629b' },
  { id: 'b-quanta', name: 'Quanta Magazine', short: 'QM', kind: 'news', access: 'free', url: 'https://www.quantamagazine.org', feed: { type: 'rss', url: 'https://www.quantamagazine.org/feed/', backup: gnews('site:quantamagazine.org when:10d') }, topic: B, mag: 'features', desk: ['science'], color: '#e2571e' },
  { id: 'b-stratechery', name: 'Stratechery', short: 'ST', kind: 'news', access: 'paid', url: 'https://stratechery.com', feed: { type: 'rss', url: 'https://stratechery.com/feed/', backup: gnews('site:stratechery.com when:10d') }, topic: B, mag: 'features', color: '#e06c00' },
  { id: 'b-wiredlong', name: 'Wired: Backchannel', short: 'W', kind: 'news', access: 'metered', url: 'https://www.wired.com/category/backchannel/', feed: { type: 'rss', url: 'https://www.wired.com/feed/category/backchannel/latest/rss' }, topic: B, mag: 'features', color: '#111' },

  // Straight from the companies: announcements, kept on a desk of their own and out of the ranking's way
  { id: 'b-openai', name: 'OpenAI News', short: 'OAI', kind: 'blog', access: 'free', url: 'https://openai.com/news/', feed: { type: 'rss', url: 'https://openai.com/news/rss.xml', backup: gnews('site:openai.com/index when:7d') }, topic: B, desk: ['company'], color: '#0d0d0d' },
  { id: 'b-anthropic', name: 'Anthropic News', short: 'ANT', kind: 'blog', access: 'free', agg: 'gnews', url: 'https://www.anthropic.com/news', feed: { type: 'rss', url: gnews('site:anthropic.com/news when:14d') }, topic: B, desk: ['company'], color: '#c15f3c' },
  { id: 'b-deepmind', name: 'Google DeepMind', short: 'GDM', kind: 'blog', access: 'free', url: 'https://deepmind.google/blog/', feed: { type: 'rss', url: 'https://deepmind.google/blog/rss.xml' }, topic: B, desk: ['company'], color: '#1a73e8' },
  { id: 'b-nvidia', name: 'Nvidia Blog', short: 'NV', kind: 'blog', access: 'free', url: 'https://blogs.nvidia.com', feed: { type: 'rss', url: 'https://blogs.nvidia.com/feed/' }, topic: B, desk: ['company'], color: '#5a8f00' },
  { id: 'b-apple', name: 'Apple Newsroom', short: 'APL', kind: 'blog', access: 'free', url: 'https://www.apple.com/newsroom/', feed: { type: 'rss', url: 'https://www.apple.com/newsroom/rss-feed.rss' }, topic: B, desk: ['company'], color: '#6e6e73' },
  { id: 'b-microsoft', name: 'Official Microsoft Blog', short: 'MS', kind: 'blog', access: 'free', url: 'https://blogs.microsoft.com', feed: { type: 'rss', url: 'https://blogs.microsoft.com/feed/' }, topic: B, desk: ['company'], color: '#0067b8' },
  { id: 'b-meta', name: 'Meta Newsroom', short: 'META', kind: 'blog', access: 'free', url: 'https://about.fb.com/news/', feed: { type: 'rss', url: 'https://about.fb.com/news/feed/' }, topic: B, desk: ['company'], color: '#0866ff' },
  { id: 'b-github', name: 'GitHub Blog', short: 'GH', kind: 'blog', access: 'free', url: 'https://github.blog', feed: { type: 'rss', url: 'https://github.blog/feed/' }, topic: B, desk: ['company'], color: '#24292f' },
  { id: 'b-cloudflare', name: 'Cloudflare Blog', short: 'CF', kind: 'blog', access: 'free', url: 'https://blog.cloudflare.com', feed: { type: 'rss', url: 'https://blog.cloudflare.com/rss/' }, topic: B, desk: ['company'], color: '#c25700' },

  // News search: what the feeds above miss. Only outlets on the trusted list are kept (byte-filter.ts)
  { id: 'b-gnews', name: 'Google News: technology', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: 'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-US&gl=US&ceid=US:en' }, topic: B, color: '#4285f4' },
  { id: 'b-gnews-ai', name: 'Google News: AI companies', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: gnews('(OpenAI OR Anthropic OR Nvidia OR DeepMind OR xAI OR "artificial intelligence") when:1d') }, topic: B, desk: ['ai'], color: '#4285f4' },
  { id: 'b-gnews-policy', name: 'Google News: tech policy', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: gnews('(antitrust OR "export controls" OR "AI regulation" OR "data privacy" OR FTC OR "Digital Markets Act") (Google OR Apple OR Meta OR Amazon OR Microsoft OR Nvidia OR AI) when:2d') }, topic: B, desk: ['policy'], color: '#4285f4' },
  { id: 'b-gnews-hack', name: 'Google News: breaches and outages', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: gnews('(ransomware OR "data breach" OR cyberattack OR "zero-day" OR "service outage") when:1d') }, topic: B, color: '#4285f4' },
]

/** People post about their lives too: only posts that are about technology. */
const TECH = String.raw`\b(ai|a\.i\.|llms?|gpt|openai|anthropic|claude|gemini|google|apple|iphone|mac(book|os)?|ios|android|microsoft|windows|xbox|copilot|meta|instagram|facebook|amazon|aws|nvidia|amd|intel|arm|gpu|chips?|tesla|spacex|musk|twitter|bluesky|tiktok|hack(ed|ers?|ing)?|malware|ransomware|breach|spyware|surveillance|flock|privacy|encrypt\w*|security|vulnerabilit\w*|zero-?day|software|open.?source|linux|github|code|coding|developers?|startup|data cent\w*|robots?|computer|server|raspberry|app|apps|browser|chrome|internet|online|web|tech|model|models|podcast|decoder|scoop|new:|sources)\b`
const PERSON = { match: TECH, scan: 40 }

/** Newsrooms and reporters on Bluesky (each checked active 2026-12-25). */
export const BYTE_BLUESKY: Account[] = [
  { handle: 'arstechnica.com', name: 'Ars Technica', role: 'Newsroom' },
  { handle: 'theverge.com', name: 'The Verge', role: 'Newsroom' },
  { handle: 'wired.com', name: 'WIRED', role: 'Newsroom' },
  { handle: 'techcrunch.com', name: 'TechCrunch', role: 'Newsroom' },
  { handle: '404media.co', name: '404 Media', role: 'Newsroom' },
  { handle: 'theregister.com', name: 'The Register (UK)', role: 'Newsroom' },
  { handle: 'technologyreview.com', name: 'MIT Technology Review', role: 'Newsroom' },
  { handle: 'restofworld.org', name: 'Rest of World', role: 'Newsroom' },
  { handle: 'spectrum.ieee.org', name: 'IEEE Spectrum', role: 'Newsroom' },
  { handle: 'engadget.com', name: 'Engadget', role: 'Newsroom' },
  { handle: 'bleepingcomputer.com', name: 'BleepingComputer', role: 'Security' },
  { handle: '9to5mac.com', name: '9to5Mac', role: 'Apple' },
  { handle: 'techmeme.com', name: 'Techmeme', role: 'What tech is reading' },
  { handle: 'eff.org', name: 'EFF', role: 'Digital rights' },
  { handle: 'markgurman.bsky.social', name: 'Mark Gurman', role: 'Bloomberg, Apple', ...PERSON },
  { handle: 'caseynewton.bsky.social', name: 'Casey Newton', role: 'Platformer', ...PERSON },
  { handle: 'reckless.bsky.social', name: 'Nilay Patel', role: 'The Verge', ...PERSON },
  { handle: 'tomwarren.co.uk', name: 'Tom Warren', role: 'Microsoft and games', ...PERSON },
  { handle: 'jasonkoebler.bsky.social', name: 'Jason Koebler', role: '404 Media', ...PERSON },
  { handle: 'josephcox.bsky.social', name: 'Joseph Cox', role: '404 Media', ...PERSON },
  { handle: 'samleecole.bsky.social', name: 'Sam Cole', role: '404 Media', ...PERSON },
  { handle: 'zackwhittaker.com', name: 'Zack Whittaker', role: 'Security reporter', ...PERSON },
  { handle: 'agreenberg.bsky.social', name: 'Andy Greenberg', role: 'WIRED, security', ...PERSON },
  { handle: 'lhn.bsky.social', name: 'Lily Hay Newman', role: 'WIRED, security', ...PERSON },
  { handle: 'lorenzofb.bsky.social', name: 'Lorenzo Franceschi-Bicchierai', role: 'Security reporter', ...PERSON },
  { handle: 'dangoodin.bsky.social', name: 'Dan Goodin', role: 'Ars Technica, security', ...PERSON },
  { handle: 'simonwillison.net', name: 'Simon Willison', role: 'AI and software', ...PERSON },
  { handle: 'emollick.bsky.social', name: 'Ethan Mollick', role: 'Wharton, AI', ...PERSON },
  { handle: 'natolambert.bsky.social', name: 'Nathan Lambert', role: 'Open AI models', ...PERSON },
  { handle: 'jeffgeerling.com', name: 'Jeff Geerling', role: 'Hardware', ...PERSON },
  { handle: 'parismarx.com', name: 'Paris Marx', role: 'Tech critic', ...PERSON },
  { handle: 'edzitron.com', name: 'Ed Zitron', role: 'Tech critic', ...PERSON },
]
