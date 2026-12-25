import type { Account, Source } from './types'

// The Register's source registry: news, politics and international affairs.
// Same shape and rules as the Knicks registry in ./sources.ts. Every row
// carries topic 'register' so the adapters file stories on desks (U.S.,
// World, Congress, Courts, Elections, War, Economy, Tech, Testimony).
// `desk` pins a source to a desk whatever the headline says.
//
// Chosen for reliability: wire services, public broadcasters, papers of
// record, specialist outlets (defense, law, elections) and primary sources
// (the White House, State Department, Pentagon, UN, CISA). Paywalled papers
// show headlines and a link; nothing is stored in full on the public site.
const R = 'register' as const
const gnews = (q: string) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`
const bing = (q: string) => `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&qft=sortbydate%3d%221%22&format=rss`

/** Hours of an opinion feed to read (they are not all newest first); the same four days the pieces are kept. */
const OPINION_SPAN = 96

export const REGISTER_SOURCES: Source[] = [
  // Wire services and outlets whose feeds turn away GitHub's servers: read through
  // Bing News search, whose links go to the outlet's own page
  { id: 'r-ap', name: 'Associated Press', short: 'AP', kind: 'news', access: 'free', agg: 'bing', url: 'https://apnews.com', feed: { type: 'rss', url: bing('site:apnews.com') }, topic: R, color: '#e4002b' },
  { id: 'r-reuters', name: 'Reuters', short: 'R', kind: 'news', access: 'metered', agg: 'bing', url: 'https://www.reuters.com', feed: { type: 'rss', url: bing('site:reuters.com') }, topic: R, color: '#fa6400' },

  // Public broadcasters
  { id: 'r-npr', name: 'NPR News', short: 'NPR', kind: 'news', access: 'free', url: 'https://www.npr.org/sections/news/', feed: { type: 'rss', url: 'https://feeds.npr.org/1001/rss.xml' }, topic: R, color: '#d62021' },
  { id: 'r-npr-pol', name: 'NPR Politics', short: 'NPR', kind: 'news', access: 'free', url: 'https://www.npr.org/sections/politics/', feed: { type: 'rss', url: 'https://feeds.npr.org/1014/rss.xml' }, topic: R, desk: ['us'], color: '#d62021' },
  { id: 'r-npr-world', name: 'NPR World', short: 'NPR', kind: 'news', access: 'free', url: 'https://www.npr.org/sections/world/', feed: { type: 'rss', url: 'https://feeds.npr.org/1004/rss.xml' }, topic: R, desk: ['world'], color: '#d62021' },
  { id: 'r-pbs', name: 'PBS News', short: 'PBS', kind: 'news', access: 'free', url: 'https://www.pbs.org/newshour/', feed: { type: 'rss', url: 'https://www.pbs.org/newshour/feeds/rss/headlines' }, topic: R, color: '#2638c4' },
  { id: 'r-pbs-pol', name: 'PBS News Politics', short: 'PBS', kind: 'news', access: 'free', url: 'https://www.pbs.org/newshour/politics', feed: { type: 'rss', url: 'https://www.pbs.org/newshour/feeds/rss/politics' }, topic: R, desk: ['us'], color: '#2638c4' },
  { id: 'r-bbc', name: 'BBC World', short: 'BBC', kind: 'news', access: 'free', url: 'https://www.bbc.com/news/world', feed: { type: 'rss', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' }, topic: R, desk: ['world'], color: '#bb1919' },
  { id: 'r-bbc-us', name: 'BBC US & Canada', short: 'BBC', kind: 'news', access: 'free', url: 'https://www.bbc.com/news/world/us_and_canada', feed: { type: 'rss', url: 'https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml' }, topic: R, color: '#bb1919' },
  { id: 'r-dw', name: 'DW', short: 'DW', kind: 'news', access: 'free', url: 'https://www.dw.com/en/', feed: { type: 'rss', url: 'https://rss.dw.com/rdf/rss-en-all' }, topic: R, desk: ['world'], color: '#05b2fc' },
  { id: 'r-f24', name: 'France 24', short: 'F24', kind: 'news', access: 'free', url: 'https://www.france24.com/en/', feed: { type: 'rss', url: 'https://www.france24.com/en/rss' }, topic: R, desk: ['world'], color: '#0d9bd7' },
  { id: 'r-aje', name: 'Al Jazeera English', short: 'AJ', kind: 'news', access: 'free', url: 'https://www.aljazeera.com', feed: { type: 'rss', url: 'https://www.aljazeera.com/xml/rss/all.xml' }, topic: R, desk: ['world'], color: '#c8a500' },

  // U.S. networks and papers
  { id: 'r-cbs', name: 'CBS News Politics', short: 'CBS', kind: 'news', access: 'free', url: 'https://www.cbsnews.com/politics/', feed: { type: 'rss', url: 'https://www.cbsnews.com/latest/rss/politics' }, topic: R, desk: ['us'], color: '#0a0a0a' },
  { id: 'r-cbs-world', name: 'CBS News World', short: 'CBS', kind: 'news', access: 'free', url: 'https://www.cbsnews.com/world/', feed: { type: 'rss', url: 'https://www.cbsnews.com/latest/rss/world' }, topic: R, desk: ['world'], color: '#0a0a0a' },
  { id: 'r-abc', name: 'ABC News Politics', short: 'ABC', kind: 'news', access: 'free', url: 'https://abcnews.go.com/Politics', feed: { type: 'rss', url: 'https://feeds.abcnews.com/abcnews/politicsheadlines' }, topic: R, desk: ['us'], color: '#1f1f1f' },
  { id: 'r-nbc', name: 'NBC News Politics', short: 'NBC', kind: 'news', access: 'free', url: 'https://www.nbcnews.com/politics', feed: { type: 'rss', url: 'https://feeds.nbcnews.com/nbcnews/public/politics' }, topic: R, desk: ['us'], color: '#6460aa' },
  { id: 'r-fox', name: 'Fox News Politics', short: 'FOX', kind: 'news', access: 'free', url: 'https://www.foxnews.com/politics', feed: { type: 'rss', url: 'https://moxie.foxnews.com/google-publisher/politics.xml' }, topic: R, desk: ['us'], color: '#003366' },
  { id: 'r-csm', name: 'Christian Science Monitor', short: 'CSM', kind: 'news', access: 'metered', url: 'https://www.csmonitor.com', feed: { type: 'rss', url: 'https://rss.csmonitor.com/feeds/all' }, topic: R, color: '#7a1f2b' },
  { id: 'r-nyt-pol', name: 'New York Times Politics', short: 'NYT', kind: 'news', access: 'paid', url: 'https://www.nytimes.com/section/politics', feed: { type: 'rss', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Politics.xml' }, topic: R, desk: ['us'], color: '#111' },
  { id: 'r-nyt-world', name: 'New York Times World', short: 'NYT', kind: 'news', access: 'paid', url: 'https://www.nytimes.com/section/world', feed: { type: 'rss', url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml' }, topic: R, desk: ['world'], color: '#111' },
  { id: 'r-wsj', name: 'Wall Street Journal', short: 'WSJ', kind: 'news', access: 'paid', url: 'https://www.wsj.com/world', feed: { type: 'rss', url: 'https://feeds.content.dowjones.io/public/rss/RSSWorldNews' }, topic: R, span: 48, desk: ['world'], color: '#0274b6' },
  { id: 'r-wsj-pol', name: 'Wall Street Journal: Politics', short: 'WSJ', kind: 'news', access: 'paid', url: 'https://www.wsj.com/politics', feed: { type: 'rss', url: 'https://feeds.content.dowjones.io/public/rss/socialpoliticsfeed' }, topic: R, span: 48, desk: ['us'], color: '#0274b6' },
  // The Journal's other news desks: World and Politics alone were 31 of the 125 pieces its feeds listed over 36 hours (2026-12-24).
  // Its opinion pages are with the other papers' below. Left out on purpose: lifestyle, arts, style, sports, real estate and personal finance.
  { id: 'r-wsj-us', name: 'Wall Street Journal: U.S. News', short: 'WSJ', kind: 'news', access: 'paid', url: 'https://www.wsj.com/us-news', feed: { type: 'rss', url: 'https://feeds.content.dowjones.io/public/rss/RSSUSnews', backup: gnews('site:wsj.com/us-news when:2d') }, topic: R, span: 48, desk: ['us'], late: true, color: '#0274b6' },
  { id: 'r-wsj-econ', name: 'Wall Street Journal: Economy', short: 'WSJ', kind: 'news', access: 'paid', url: 'https://www.wsj.com/economy', feed: { type: 'rss', url: 'https://feeds.content.dowjones.io/public/rss/socialeconomyfeed', backup: gnews('site:wsj.com/economy when:2d') }, topic: R, span: 48, desk: ['economy'], late: true, color: '#0274b6' },
  { id: 'r-wsj-mkts', name: 'Wall Street Journal: Markets', short: 'WSJ', kind: 'news', access: 'paid', url: 'https://www.wsj.com/finance', feed: { type: 'rss', url: 'https://feeds.content.dowjones.io/public/rss/RSSMarketsMain', backup: gnews('site:wsj.com/finance when:2d') }, topic: R, span: 48, desk: ['economy'], late: true, color: '#0274b6' },
  { id: 'r-wsj-biz', name: 'Wall Street Journal: Business', short: 'WSJ', kind: 'news', access: 'paid', url: 'https://www.wsj.com/business', feed: { type: 'rss', url: 'https://feeds.content.dowjones.io/public/rss/WSJcomUSBusiness', backup: gnews('site:wsj.com/business when:2d') }, topic: R, span: 48, desk: ['economy'], late: true, color: '#0274b6' },
  { id: 'r-wsj-tech', name: 'Wall Street Journal: Technology', short: 'WSJ', kind: 'news', access: 'paid', url: 'https://www.wsj.com/tech', feed: { type: 'rss', url: 'https://feeds.content.dowjones.io/public/rss/RSSWSJD', backup: gnews('site:wsj.com/tech when:2d') }, topic: R, span: 48, desk: ['tech'], late: true, color: '#0274b6' },
  { id: 'r-wsj-health', name: 'Wall Street Journal: Health', short: 'WSJ', kind: 'news', access: 'paid', url: 'https://www.wsj.com/health', feed: { type: 'rss', url: 'https://feeds.content.dowjones.io/public/rss/socialhealth', backup: gnews('site:wsj.com/health when:2d') }, topic: R, span: 48, desk: ['us'], late: true, color: '#0274b6' },
  { id: 'r-wapo', name: 'Washington Post', short: 'WP', kind: 'news', access: 'paid', url: 'https://www.washingtonpost.com/politics/', feed: { type: 'rss', url: 'https://feeds.washingtonpost.com/rss/politics' }, topic: R, desk: ['us'], color: '#231f20' },
  { id: 'r-bloomberg', name: 'Bloomberg Politics', short: 'BBG', kind: 'news', access: 'paid', url: 'https://www.bloomberg.com/politics', feed: { type: 'rss', url: 'https://feeds.bloomberg.com/politics/news.rss' }, topic: R, color: '#5b2be0' },
  { id: 'r-economist', name: 'The Economist', short: 'TE', kind: 'news', access: 'paid', url: 'https://www.economist.com', feed: { type: 'rss', url: 'https://www.economist.com/international/rss.xml', backup: gnews('site:economist.com/international when:10d') }, topic: R, desk: ['world'], mag: 'features', color: '#e3120b' },
  { id: 'r-ft', name: 'Financial Times', short: 'FT', kind: 'news', access: 'paid', url: 'https://www.ft.com/world', feed: { type: 'rss', url: 'https://www.ft.com/world?format=rss' }, topic: R, desk: ['world'], color: '#990f3d' },
  { id: 'r-guardian-us', name: 'The Guardian US', short: 'G', kind: 'news', access: 'free', agg: 'bing', url: 'https://www.theguardian.com/us-news', feed: { type: 'rss', url: bing('site:theguardian.com us-news') }, topic: R, desk: ['us'], color: '#052962' },
  { id: 'r-guardian-world', name: 'The Guardian World', short: 'G', kind: 'news', access: 'free', agg: 'bing', url: 'https://www.theguardian.com/world', feed: { type: 'rss', url: bing('site:theguardian.com world') }, topic: R, desk: ['world'], color: '#052962' },

  // Politics and Congress specialists
  { id: 'r-politico', name: 'Politico', short: 'POL', kind: 'news', access: 'free', url: 'https://www.politico.com', feed: { type: 'rss', url: 'https://rss.politico.com/politics-news.xml' }, topic: R, desk: ['us'], color: '#dc0000' },
  { id: 'r-politico-hill', name: 'Politico Congress', short: 'POL', kind: 'news', access: 'free', url: 'https://www.politico.com/congress', feed: { type: 'rss', url: 'https://rss.politico.com/congress.xml' }, topic: R, desk: ['us', 'congress'], color: '#dc0000' },
  { id: 'r-hill', name: 'The Hill', short: 'TH', kind: 'news', access: 'free', url: 'https://thehill.com', feed: { type: 'rss', url: 'https://thehill.com/homenews/feed/' }, topic: R, desk: ['us'], color: '#1e5a9c' },
  { id: 'r-rollcall', name: 'Roll Call', short: 'RC', kind: 'news', access: 'free', url: 'https://rollcall.com', feed: { type: 'rss', url: 'https://rollcall.com/feed/' }, fullText: true, topic: R, desk: ['us', 'congress'], color: '#00488a' },
  { id: 'r-axios', name: 'Axios', short: 'AX', kind: 'news', access: 'free', url: 'https://www.axios.com', feed: { type: 'rss', url: 'https://api.axios.com/feed/' }, topic: R, color: '#1d1d1d' },
  { id: 'r-semafor', name: 'Semafor', short: 'SEM', kind: 'news', access: 'free', url: 'https://www.semafor.com', feed: { type: 'rss', url: 'https://www.semafor.com/rss.xml' }, topic: R, color: '#e8c33a' },
  { id: 'r-propublica', name: 'ProPublica', short: 'PP', kind: 'news', access: 'free', url: 'https://www.propublica.org', feed: { type: 'rss', url: 'https://feeds.propublica.org/propublica/main' }, fullText: true, topic: R, mag: 'features', desk: ['us'], color: '#000' },
  { id: 'r-stateline', name: 'Stateline', short: 'SL', kind: 'news', access: 'free', url: 'https://stateline.org', feed: { type: 'rss', url: 'https://stateline.org/feed/' }, fullText: true, topic: R, desk: ['us'], color: '#2d6a9f' },

  // Courts and the law
  { id: 'r-scotusblog', name: 'SCOTUSblog', short: 'SB', kind: 'blog', access: 'free', url: 'https://www.scotusblog.com', feed: { type: 'rss', url: 'https://www.scotusblog.com/feed/' }, fullText: true, topic: R, desk: ['us', 'courts'], color: '#16365c' },
  { id: 'r-lawfare', name: 'Lawfare', short: 'LF', kind: 'blog', access: 'free', agg: 'gnews', url: 'https://www.lawfaremedia.org', feed: { type: 'rss', url: gnews('site:lawfaremedia.org when:7d') }, topic: R, desk: ['courts'], color: '#2b4a6f' },
  { id: 'r-justsec', name: 'Just Security', short: 'JS', kind: 'blog', access: 'free', url: 'https://www.justsecurity.org', feed: { type: 'rss', url: 'https://www.justsecurity.org/feed/' }, fullText: true, topic: R, desk: ['courts'], color: '#0b3954' },

  // Elections
  { id: 'r-ballotpedia', name: 'Ballotpedia News', short: 'BP', kind: 'blog', access: 'free', url: 'https://news.ballotpedia.org', feed: { type: 'rss', url: 'https://news.ballotpedia.org/feed/' }, fullText: true, topic: R, desk: ['election', 'us'], color: '#1f4e79' },
  { id: 'r-crystalball', name: "Sabato's Crystal Ball", short: 'SCB', kind: 'blog', access: 'free', agg: 'bing', url: 'https://centerforpolitics.org/crystalball/', feed: { type: 'rss', url: bing('site:centerforpolitics.org crystal ball') }, topic: R, desk: ['election', 'us'], color: '#232d4b' },
  { id: 'r-votebeat', name: 'Votebeat', short: 'VB', kind: 'news', access: 'free', url: 'https://www.votebeat.org', feed: { type: 'rss', url: 'https://www.votebeat.org/arc/outboundfeeds/rss/?outputType=xml' }, topic: R, desk: ['election', 'us'], color: '#6a2c91' },

  // Foreign policy, defense and war
  { id: 'r-fp', name: 'Foreign Policy', short: 'FP', kind: 'news', access: 'metered', url: 'https://foreignpolicy.com', feed: { type: 'rss', url: 'https://foreignpolicy.com/feed/' }, topic: R, mag: 'weekly', desk: ['world'], color: '#000' },
  { id: 'r-fa', name: 'Foreign Affairs', short: 'FA', kind: 'news', access: 'metered', url: 'https://www.foreignaffairs.com', feed: { type: 'rss', url: 'https://www.foreignaffairs.com/rss.xml' }, topic: R, mag: 'features', desk: ['world'], color: '#8b0000' },
  { id: 'r-defenseone', name: 'Defense One', short: 'D1', kind: 'news', access: 'free', url: 'https://www.defenseone.com', feed: { type: 'rss', url: 'https://www.defenseone.com/rss/all/' }, topic: R, desk: ['war'], color: '#24364b' },
  { id: 'r-breakingdef', name: 'Breaking Defense', short: 'BD', kind: 'news', access: 'free', url: 'https://breakingdefense.com', feed: { type: 'rss', url: 'https://breakingdefense.com/feed/' }, topic: R, desk: ['war'], color: '#c41e3a' },
  { id: 'r-wotr', name: 'War on the Rocks', short: 'WOTR', kind: 'blog', access: 'free', url: 'https://warontherocks.com', feed: { type: 'rss', url: 'https://warontherocks.com/feed/' }, topic: R, desk: ['war', 'world'], color: '#3b3b3b' },
  { id: 'r-isw', name: 'Institute for the Study of War', short: 'ISW', kind: 'blog', access: 'free', agg: 'bing', url: 'https://understandingwar.org', feed: { type: 'rss', url: bing('"Institute for the Study of War" OR site:understandingwar.org') }, topic: R, desk: ['war', 'world'], color: '#1c3f60' },
  { id: 'r-kyiv', name: 'The Kyiv Independent', short: 'KI', kind: 'news', access: 'free', agg: 'bing', url: 'https://kyivindependent.com', feed: { type: 'rss', url: bing('site:kyivindependent.com') }, topic: R, desk: ['world'], color: '#0057b7' },
  { id: 'r-toi', name: 'Times of Israel', short: 'TOI', kind: 'news', access: 'free', agg: 'bing', url: 'https://www.timesofisrael.com', feed: { type: 'rss', url: bing('site:timesofisrael.com') }, topic: R, desk: ['world'], color: '#0b5394' },
  { id: 'r-meduza', name: 'Meduza (English)', short: 'MDZ', kind: 'news', access: 'free', url: 'https://meduza.io/en', feed: { type: 'rss', url: 'https://meduza.io/rss/en/all' }, topic: R, desk: ['world'], color: '#b88b59' },
  { id: 'r-scmp', name: 'South China Morning Post', short: 'SCMP', kind: 'news', access: 'metered', url: 'https://www.scmp.com', feed: { type: 'rss', url: 'https://www.scmp.com/rss/91/feed' }, topic: R, desk: ['world'], color: '#001246' },
  { id: 'r-diplomat', name: 'The Diplomat', short: 'TD', kind: 'news', access: 'metered', url: 'https://thediplomat.com', feed: { type: 'rss', url: 'https://thediplomat.com/feed/' }, topic: R, desk: ['world'], color: '#9b1c1f' },
  { id: 'r-politico-eu', name: 'Politico Europe', short: 'PEU', kind: 'news', access: 'free', agg: 'gnews', url: 'https://www.politico.eu', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=site:politico.eu+when:1d&hl=en-US&gl=US&ceid=US:en' }, topic: R, desk: ['world'], color: '#dc0000' },
  { id: 'r-euronews', name: 'Euronews', short: 'EN', kind: 'news', access: 'free', url: 'https://www.euronews.com', feed: { type: 'rss', url: 'https://www.euronews.com/rss', backup: 'https://news.google.com/rss/search?q=site:euronews.com+when:1d&hl=en-US&gl=US&ceid=US:en' }, topic: R, desk: ['world'], color: '#003a70' },

  // Tech and cyber
  { id: 'r-record', name: 'The Record', short: 'REC', kind: 'news', access: 'free', url: 'https://therecord.media', feed: { type: 'rss', url: 'https://therecord.media/feed' }, topic: R, desk: ['tech'], color: '#ec1c24' },
  { id: 'r-cisa', name: 'CISA advisories', short: 'CISA', kind: 'gov', access: 'free', url: 'https://www.cisa.gov/news-events/cybersecurity-advisories', feed: { type: 'rss', url: 'https://www.cisa.gov/cybersecurity-advisories/all.xml' }, topic: R, desk: ['tech'], color: '#005288' },

  // Primary sources: the government's own words
  { id: 'r-wh', name: 'White House: presidential actions', short: 'WH', kind: 'gov', access: 'free', url: 'https://www.whitehouse.gov/presidential-actions/', feed: { type: 'rss', url: 'https://www.whitehouse.gov/presidential-actions/feed/' }, topic: R, desk: ['us', 'whitehouse'], color: '#0a3161' },
  { id: 'r-state', name: 'State Department', short: 'DOS', kind: 'gov', access: 'free', url: 'https://www.state.gov/press-releases/', feed: { type: 'rss', url: 'https://www.state.gov/rss-feed/press-releases/feed/' }, topic: R, desk: ['world'], color: '#1b3e6f' },
  { id: 'r-dod', name: 'Department of Defense', short: 'DOD', kind: 'gov', access: 'free', url: 'https://www.defense.gov/News/Releases/', feed: { type: 'rss', url: 'https://www.defense.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=1&Site=945&max=10' }, topic: R, desk: ['war'], color: '#2c3e50' },
  { id: 'r-un', name: 'UN News', short: 'UN', kind: 'gov', access: 'free', url: 'https://news.un.org/en/', feed: { type: 'rss', url: 'https://news.un.org/feed/subscribe/en/news/all/rss.xml' }, topic: R, desk: ['world'], color: '#009edb' },
  { id: 'r-congress-floor', name: 'Congress.gov: bills presented to the President', short: 'CG', kind: 'gov', access: 'free', url: 'https://www.congress.gov', feed: { type: 'rss', url: 'https://www.congress.gov/rss/presented-to-president.xml' }, topic: R, desk: ['us', 'congress'], color: '#1f3a5f' },

  // News search: catches what the feeds above miss (top stories across outlets)
  { id: 'r-gnews-top', name: 'Google News: top stories', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: 'https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en' }, topic: R, color: '#4285f4' },
  { id: 'r-gnews-world', name: 'Google News: world', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en' }, topic: R, desk: ['world'], color: '#4285f4' },
  { id: 'r-gnews-us', name: 'Google News: U.S.', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: 'https://news.google.com/rss/headlines/section/topic/NATION?hl=en-US&gl=US&ceid=US:en' }, topic: R, desk: ['us'], color: '#4285f4' },
  { id: 'r-gnews-testimony', name: 'Google News: hearings & testimony', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: gnews('(testifies OR testimony OR "hearing") (Senate OR House OR committee) when:2d') }, topic: R, desk: ['us', 'testimony'], color: '#4285f4' },
  { id: 'r-bing-war', name: 'Bing News: conflicts', short: 'B', kind: 'news', access: 'free', agg: 'bing', url: 'https://www.bing.com/news', feed: { type: 'rss', url: bing('Ukraine OR Gaza OR Sudan OR Iran OR Taiwan military') }, topic: R, desk: ['war', 'world'], color: '#00809d' },

  // Magazines and long-form desks: these fill the Long reads shelf on Today. Each has a news
  // search to fall back on if its own feed fails.
  { id: 'r-econ-briefing', name: 'The Economist: briefing', short: 'TE', kind: 'news', access: 'paid', url: 'https://www.economist.com/briefing', feed: { type: 'rss', url: 'https://www.economist.com/briefing/rss.xml', backup: gnews('site:economist.com/briefing when:10d') }, topic: R, mag: 'features', late: true, color: '#e3120b' },
  { id: 'r-econ-leaders', name: 'The Economist: leaders', short: 'TE', kind: 'news', access: 'paid', url: 'https://www.economist.com/leaders', feed: { type: 'rss', url: 'https://www.economist.com/leaders/rss.xml', backup: gnews('site:economist.com/leaders when:10d') }, topic: R, desk: ['opinion'], mag: 'features', late: true, color: '#e3120b' },
  { id: 'r-econ-us', name: 'The Economist: United States', short: 'TE', kind: 'news', access: 'paid', url: 'https://www.economist.com/united-states', feed: { type: 'rss', url: 'https://www.economist.com/united-states/rss.xml', backup: gnews('site:economist.com/united-states when:10d') }, topic: R, desk: ['us'], mag: 'features', late: true, color: '#e3120b' },
  { id: 'r-econ-fin', name: 'The Economist: finance and economics', short: 'TE', kind: 'news', access: 'paid', url: 'https://www.economist.com/finance-and-economics', feed: { type: 'rss', url: 'https://www.economist.com/finance-and-economics/rss.xml', backup: gnews('site:economist.com/finance-and-economics when:10d') }, topic: R, desk: ['economy'], mag: 'features', late: true, color: '#e3120b' },
  { id: 'r-atlantic', name: 'The Atlantic', short: 'ATL', kind: 'news', access: 'paid', url: 'https://www.theatlantic.com', feed: { type: 'rss', url: 'https://www.theatlantic.com/feed/all/', backup: gnews('site:theatlantic.com when:7d') }, topic: R, mag: 'features', color: '#000' },
  { id: 'r-newyorker', name: 'The New Yorker', short: 'NY', kind: 'news', access: 'paid', url: 'https://www.newyorker.com/magazine', feed: { type: 'rss', url: 'https://www.newyorker.com/feed/magazine/rss', backup: gnews('site:newyorker.com/magazine when:10d') }, topic: R, mag: 'features', late: true, color: '#1a1a1a' },
  { id: 'r-nyt-mag', name: 'New York Times Magazine', short: 'NYT', kind: 'news', access: 'paid', url: 'https://www.nytimes.com/section/magazine', feed: { type: 'rss', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Magazine.xml' }, topic: R, mag: 'features', late: true, color: '#111' },
  { id: 'r-harpers', name: "Harper's Magazine", short: 'HM', kind: 'news', access: 'metered', url: 'https://harpers.org', feed: { type: 'rss', url: 'https://harpers.org/feed/', backup: gnews('site:harpers.org when:10d') }, topic: R, mag: 'features', late: true, color: '#7b1113' },
  { id: 'r-nyrb', name: 'The New York Review of Books', short: 'NYR', kind: 'news', access: 'metered', url: 'https://www.nybooks.com', feed: { type: 'rss', url: 'https://www.nybooks.com/feed/', backup: gnews('site:nybooks.com when:10d') }, topic: R, mag: 'features', late: true, color: '#9c1b1f' },
  { id: 'r-lrb', name: 'London Review of Books', short: 'LRB', kind: 'news', access: 'metered', url: 'https://www.lrb.co.uk', feed: { type: 'rss', url: 'https://www.lrb.co.uk/feeds/rss', backup: gnews('site:lrb.co.uk when:10d') }, topic: R, mag: 'features', late: true, color: '#2a5d84' },
  { id: 'r-politico-mag', name: 'Politico Magazine', short: 'POL', kind: 'news', access: 'free', agg: 'gnews', url: 'https://www.politico.com/magazine', feed: { type: 'rss', url: gnews('site:politico.com/news/magazine when:10d') }, topic: R, desk: ['us'], mag: 'features', late: true, color: '#dc0000' },
  { id: 'r-businessweek', name: 'Bloomberg Businessweek', short: 'BW', kind: 'news', access: 'paid', url: 'https://www.bloomberg.com/businessweek', feed: { type: 'rss', url: 'https://feeds.bloomberg.com/businessweek/news.rss', backup: gnews('site:bloomberg.com/news/features when:7d') }, topic: R, mag: 'features', late: true, color: '#5b2be0' },
  { id: 'r-newlines', name: 'New Lines Magazine', short: 'NL', kind: 'news', access: 'free', url: 'https://newlinesmag.com', feed: { type: 'rss', url: 'https://newlinesmag.com/feed/', backup: gnews('site:newlinesmag.com when:10d') }, topic: R, desk: ['world'], mag: 'features', late: true, color: '#b5402a' },
  { id: 'r-noema', name: 'Noema Magazine', short: 'NOE', kind: 'news', access: 'free', url: 'https://www.noemamag.com', feed: { type: 'rss', url: 'https://www.noemamag.com/feed/', backup: gnews('site:noemamag.com when:10d') }, topic: R, mag: 'features', late: true, color: '#3d4a3a' },
  { id: 'r-aeon', name: 'Aeon', short: 'AE', kind: 'news', access: 'free', url: 'https://aeon.co', feed: { type: 'rss', url: 'https://aeon.co/feed.rss', backup: gnews('site:aeon.co when:10d') }, topic: R, mag: 'features', late: true, color: '#c2452d' },
  { id: 'r-newstatesman', name: 'New Statesman', short: 'NS', kind: 'news', access: 'metered', url: 'https://www.newstatesman.com', feed: { type: 'rss', url: 'https://www.newstatesman.com/feed', backup: gnews('site:newstatesman.com when:7d') }, topic: R, desk: ['world'], mag: 'weekly', late: true, color: '#c8102e' },

  // Opinion: columns, op-eds and editorials, for the Opinion tab and the live wire's Opinion switch
  // (register-opinion.ts). The Economist's leaders and The Atlantic's Ideas come in with the magazines.
  { id: 'r-op-wsj', name: 'Wall Street Journal: Opinion', short: 'WSJ', kind: 'news', access: 'paid', url: 'https://www.wsj.com/opinion', feed: { type: 'rss', url: 'https://feeds.content.dowjones.io/public/rss/RSSOpinion', backup: gnews('site:wsj.com/opinion when:3d') }, topic: R, desk: ['opinion'], span: OPINION_SPAN, late: true, color: '#0274b6' },
  { id: 'r-op-nyt', name: 'New York Times: Opinion', short: 'NYT', kind: 'news', access: 'paid', url: 'https://www.nytimes.com/section/opinion', feed: { type: 'rss', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Opinion.xml' }, topic: R, desk: ['opinion'], span: OPINION_SPAN, late: true, color: '#111' },
  { id: 'r-op-wapo', name: 'Washington Post: Opinions', short: 'WP', kind: 'news', access: 'paid', url: 'https://www.washingtonpost.com/opinions/', feed: { type: 'rss', url: 'https://feeds.washingtonpost.com/rss/opinions', backup: gnews('site:washingtonpost.com/opinions when:3d') }, topic: R, desk: ['opinion'], span: OPINION_SPAN, late: true, color: '#231f20' },
  { id: 'r-op-ft', name: 'Financial Times: Opinion', short: 'FT', kind: 'news', access: 'paid', url: 'https://www.ft.com/opinion', feed: { type: 'rss', url: 'https://www.ft.com/opinion?format=rss' }, topic: R, desk: ['opinion'], span: OPINION_SPAN, late: true, color: '#990f3d' },
  { id: 'r-op-bloomberg', name: 'Bloomberg: Opinion', short: 'BBG', kind: 'news', access: 'paid', url: 'https://www.bloomberg.com/opinion', feed: { type: 'rss', url: 'https://feeds.bloomberg.com/bview/news.rss', backup: gnews('site:bloomberg.com/opinion when:3d') }, topic: R, desk: ['opinion'], span: OPINION_SPAN, late: true, color: '#5b2be0' },
  { id: 'r-op-guardian', name: 'The Guardian: Opinion', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://www.theguardian.com/commentisfree', feed: { type: 'rss', url: gnews('site:theguardian.com/commentisfree when:3d') }, topic: R, desk: ['opinion'], span: OPINION_SPAN, late: true, color: '#052962' },
  { id: 'r-op-hill', name: 'The Hill: Opinion', short: 'TH', kind: 'news', access: 'free', url: 'https://thehill.com/opinion/', feed: { type: 'rss', url: 'https://thehill.com/opinion/feed/', backup: gnews('site:thehill.com/opinion when:3d') }, topic: R, desk: ['opinion'], span: OPINION_SPAN, late: true, color: '#1e5a9c' },
  { id: 'r-op-usat', name: 'USA Today: Opinion', short: 'USAT', kind: 'news', access: 'free', agg: 'gnews', url: 'https://www.usatoday.com/opinion/', feed: { type: 'rss', url: gnews('site:usatoday.com/story/opinion when:3d') }, topic: R, desk: ['opinion'], span: OPINION_SPAN, late: true, color: '#009bff' },
  { id: 'r-op-lat', name: 'Los Angeles Times: Opinion', short: 'LAT', kind: 'news', access: 'metered', url: 'https://www.latimes.com/opinion', feed: { type: 'rss', url: 'https://www.latimes.com/opinion/rss2.0.xml', backup: gnews('site:latimes.com/opinion when:3d') }, topic: R, desk: ['opinion'], span: OPINION_SPAN, late: true, color: '#2b2b2b' },

  // Morning newsletters, for the Morning sheets on the Briefing (register-sheets.ts)
  { id: 'r-sheet-wsj', name: 'WSJ Politics newsletter', short: 'WSJ', kind: 'news', access: 'paid', agg: 'gnews', url: 'https://www.wsj.com/politics', feed: { type: 'rss', url: gnews('site:wsj.com "WSJ Politics Newsletter" when:5d') }, topic: R, sheet: {}, late: true, color: '#0274b6' },
  { id: 'r-sheet-playbook', name: 'Politico Playbook', short: 'POL', kind: 'news', access: 'free', url: 'https://www.politico.com/newsletters/playbook', feed: { type: 'rss', url: 'https://rss.politico.com/playbook.xml', backup: gnews('site:politico.com/newsletters/playbook when:5d') }, topic: R, sheet: { path: '/newsletters/playbook/' }, late: true, color: '#dc0000' },
  // (the Times files every newsletter under the day's /briefing/; The Morning is the one sent around 6:30 AM)
  { id: 'r-sheet-nyt', name: 'NYT: The Morning', short: 'NYT', kind: 'news', access: 'paid', agg: 'gnews', url: 'https://www.nytimes.com/newsletters', feed: { type: 'rss', url: gnews('site:nytimes.com/{day}/briefing OR site:nytimes.com/{yesterday}/briefing') }, topic: R, sheet: { hours: [5, 9] }, late: true, color: '#111' },
  { id: 'r-sheet-economist', name: 'The Economist: The World in Brief', short: 'TE', kind: 'news', access: 'paid', agg: 'gnews', url: 'https://www.economist.com/the-world-in-brief', feed: { type: 'rss', url: gnews('site:economist.com intitle:"World in Brief" when:5d') }, topic: R, sheet: {}, late: true, color: '#e3120b' },
  { id: 'r-sheet-hill', name: 'The Hill: Morning Report', short: 'TH', kind: 'news', access: 'free', url: 'https://thehill.com/newsletters/morning-report/', feed: { type: 'rss', url: 'https://thehill.com/newsletters/morning-report/feed/', backup: gnews('site:thehill.com/newsletters/morning-report when:5d') }, topic: R, sheet: { path: '/newsletters/morning-report/' }, late: true, color: '#1e5a9c' },
  // (Up First's headlines all read "One story. And, another")
  { id: 'r-sheet-npr', name: 'NPR: Up First', short: 'NPR', kind: 'news', access: 'free', agg: 'gnews', url: 'https://www.npr.org/about-npr/471757314/newsletters', feed: { type: 'rss', url: gnews('site:npr.org "Up First newsletter" when:5d'), match: '\\. And, ' }, topic: R, sheet: {}, late: true, color: '#d62021' },
  { id: 'r-sheet-ft', name: 'FirstFT', short: 'FT', kind: 'news', access: 'paid', agg: 'gnews', url: 'https://www.ft.com', feed: { type: 'rss', url: gnews('site:ft.com intitle:FirstFT when:5d') }, topic: R, sheet: {}, late: true, color: '#990f3d' },
  { id: 'r-sheet-dispatch', name: 'The Morning Dispatch', short: 'TMD', kind: 'news', access: 'metered', agg: 'gnews', url: 'https://thedispatch.com/newsletter/morning/', feed: { type: 'rss', url: gnews('site:thedispatch.com/newsletter/morning when:5d') }, topic: R, sheet: {}, late: true, color: '#7a1f2b' },
  { id: 'r-sheet-guardian', name: 'The Guardian: First Thing', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://www.theguardian.com/us-news', feed: { type: 'rss', url: gnews('site:theguardian.com intitle:"First Thing" when:5d') }, topic: R, sheet: {}, late: true, color: '#052962' },
  { id: 'r-punchbowl', name: 'Punchbowl News', short: 'PB', kind: 'news', access: 'paid', agg: 'gnews', url: 'https://punchbowl.news', feed: { type: 'rss', url: gnews('site:punchbowl.news/article when:2d') }, topic: R, sheet: {}, late: true, color: '#ff5a36' },

  // Live TV and video (links: this app leans on reading, not watching)
  { id: 'r-yt-cspan', name: 'C-SPAN', short: 'CSPN', kind: 'video', access: 'free', url: 'https://www.youtube.com/@CSPAN', feed: { type: 'youtube', url: 'https://www.youtube.com/@CSPAN', channelId: 'UCb--64Gl51jIEVE-GLDAVTg' }, topic: R, color: '#0e2a4f' },
  { id: 'r-yt-pbs', name: 'PBS NewsHour', short: 'PBS', kind: 'video', access: 'free', url: 'https://www.youtube.com/@PBSNewsHour', feed: { type: 'youtube', url: 'https://www.youtube.com/@PBSNewsHour', channelId: 'UC6ZFN9Tx6xh-skXCuRHCDpQ' }, topic: R, color: '#2638c4' },
]

/** Bluesky accounts for The beat and the live wire: newsrooms, then reporters and analysts. */
export const REGISTER_BLUESKY: Account[] = [
  { handle: 'apnews.com', name: 'The Associated Press', role: 'Wire', days: 2 },
  { handle: 'reuters.com', name: 'Reuters', role: 'Wire', days: 2 },
  { handle: 'npr.org', name: 'NPR', role: 'Public radio', days: 2 },
  { handle: 'pbsnews.org', name: 'PBS News', role: 'Public TV', days: 2 },
  { handle: 'nytimes.com', name: 'The New York Times', role: 'Newspaper', days: 2 },
  { handle: 'washingtonpost.com', name: 'The Washington Post', role: 'Newspaper', days: 2 },
  { handle: 'wsj.com', name: 'The Wall Street Journal', role: 'Newspaper', days: 2 },
  { handle: 'bloomberg.com', name: 'Bloomberg News', role: 'Business', days: 2 },
  { handle: 'politico.com', name: 'Politico', role: 'Politics', days: 2 },
  { handle: 'axios.com', name: 'Axios', role: 'Politics', days: 2 },
  { handle: 'semafor.com', name: 'Semafor', role: 'Politics', days: 2 },
  { handle: 'theguardian.com', name: 'The Guardian', role: 'Newspaper', days: 2 },
  { handle: 'aljazeera.com', name: 'Al Jazeera English', role: 'World', days: 2 },
  { handle: 'france24.com', name: 'France 24', role: 'World', days: 2 },
  { handle: 'kyivindependent.com', name: 'The Kyiv Independent', role: 'Ukraine', days: 2 },
  { handle: 'economist.com', name: 'The Economist', role: 'World', days: 3 },
  { handle: 'foreignpolicy.com', name: 'Foreign Policy', role: 'World', days: 4 },
  { handle: 'propublica.org', name: 'ProPublica', role: 'Investigations', days: 5 },
  { handle: 'scotusblog.com', name: 'SCOTUSblog', role: 'Supreme Court', days: 7 },
  { handle: 'lawfaremedia.org', name: 'Lawfare', role: 'Law & security', days: 4 },
  { handle: 'justsecurity.org', name: 'Just Security', role: 'Law & security', days: 5 },
  { handle: 'kyledcheney.bsky.social', name: 'Kyle Cheney', role: 'Politico, legal', days: 4 },
  { handle: 'joshgerstein.bsky.social', name: 'Josh Gerstein', role: 'Politico, courts', days: 4 },
  { handle: 'chrisgeidner.bsky.social', name: 'Chris Geidner', role: 'Law Dork, courts', days: 3 },
  { handle: 'decisiondeskhq.bsky.social', name: 'Decision Desk HQ', role: 'Election results', days: 7 },
  { handle: 'gelliottmorris.com', name: 'G. Elliott Morris', role: 'Polling & data', days: 5 },
  { handle: 'shashj.bsky.social', name: 'Shashank Joshi', role: 'The Economist, defense', days: 7 },
  { handle: 'michaelkofman.bsky.social', name: 'Michael Kofman', role: 'Military analyst', days: 10 },
  { handle: 'osinttechnical.bsky.social', name: 'OSINTtechnical', role: 'Open-source intel', days: 5 },
]
