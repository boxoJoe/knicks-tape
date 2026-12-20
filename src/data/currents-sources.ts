import type { Account, Source } from './types'

// Currents' source registry: the electricity industry. Trade press that covers
// FERC and the RTO/ISO markets, the grid operators' own newsrooms, regulators
// and reliability bodies, wires and general business press, and Brattle in the
// news. Every row carries topic 'currents' so the adapters file stories on
// desks (FERC, markets, reliability, transmission, planning, large loads, gas,
// policy, Brattle). `desk` pins a source to a desk whatever the headline says.
// Paywalled outlets show a headline and a link; nothing is stored in full on the public site.
const C = 'currents' as const
const gnews = (q: string) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`
const bing = (q: string) => `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&qft=sortbydate%3d%221%22&format=rss`

/** Mixed-practice blogs keep only their electricity and FERC posts. */
const RULES = 'FERC|electric|power market|wholesale|transmission|interconnect|capacity market|\\bPJM\\b|\\bMISO\\b|ERCOT|CAISO|NYISO|ISO-NE|\\bSPP\\b|\\bRTO\\b|grid|utilit|large load|data center|resource adequacy|NERC'

export const CURRENTS_SOURCES: Source[] = [
  // Trade press: FERC, markets and the grid
  { id: 'c-utilitydive', name: 'Utility Dive', short: 'UD', kind: 'news', access: 'free', url: 'https://www.utilitydive.com', feed: { type: 'rss', url: 'https://www.utilitydive.com/feeds/news/' }, topic: C, color: '#0b6ea8' },
  { id: 'c-rtoinsider', name: 'RTO Insider', short: 'RTO', kind: 'news', access: 'paid', agg: 'bing', url: 'https://www.rtoinsider.com', feed: { type: 'rss', url: bing('site:rtoinsider.com') }, topic: C, desk: ['rto'], color: '#c0392b' },
  { id: 'c-eenews', name: 'E&E News', short: 'E&E', kind: 'news', access: 'paid', agg: 'bing', url: 'https://www.eenews.net', feed: { type: 'rss', url: bing('site:eenews.net electricity OR grid OR FERC OR utilities') }, topic: C, color: '#1a5d8f' },
  { id: 'c-canary', name: 'Canary Media', short: 'CAN', kind: 'news', access: 'free', agg: 'bing', url: 'https://www.canarymedia.com', feed: { type: 'rss', url: bing('site:canarymedia.com') }, topic: C, color: '#f2b705' },
  { id: 'c-latitude', name: 'Latitude Media', short: 'LAT', kind: 'news', access: 'free', agg: 'bing', url: 'https://www.latitudemedia.com', feed: { type: 'rss', url: bing('site:latitudemedia.com') }, topic: C, color: '#2b2d42' },
  { id: 'c-heatmap', name: 'Heatmap', short: 'HM', kind: 'news', access: 'free', agg: 'bing', url: 'https://heatmap.news', feed: { type: 'rss', url: bing('site:heatmap.news grid OR power OR electricity OR utilities') }, topic: C, color: '#ff5a1f' },
  { id: 'c-power', name: 'POWER Magazine', short: 'PWR', kind: 'news', access: 'free', url: 'https://www.powermag.com', feed: { type: 'rss', url: 'https://www.powermag.com/feed/' }, topic: C, color: '#00539b' },
  { id: 'c-tdworld', name: 'T&D World', short: 'T&D', kind: 'news', access: 'free', agg: 'bing', url: 'https://www.tdworld.com', feed: { type: 'rss', url: bing('site:tdworld.com') }, topic: C, desk: ['transmission'], color: '#00703c' },
  { id: 'c-ess', name: 'Energy-Storage.news', short: 'ESN', kind: 'news', access: 'free', url: 'https://www.energy-storage.news', feed: { type: 'rss', url: 'https://www.energy-storage.news/feed/' }, topic: C, color: '#00a19a' },
  { id: 'c-pvusa', name: 'pv magazine USA', short: 'PV', kind: 'news', access: 'free', url: 'https://pv-magazine-usa.com', feed: { type: 'rss', url: 'https://pv-magazine-usa.com/feed/' }, topic: C, color: '#e30613' },
  { id: 'c-spglobal', name: 'S&P Global Commodity Insights', short: 'S&P', kind: 'news', access: 'paid', agg: 'bing', url: 'https://www.spglobal.com/commodityinsights/en/market-insights/latest-news/electric-power', feed: { type: 'rss', url: bing('site:spglobal.com electric power') }, topic: C, desk: ['markets'], color: '#d6002a' },

  // Rule changes, read closely: the firms that practice before FERC, and the academics who study the markets
  { id: 'c-troutman', name: 'Troutman Pepper Locke: Energy Report', short: 'TPL', kind: 'blog', access: 'free', url: 'https://www.troutmanenergyreport.com', feed: { type: 'rss', url: 'https://www.troutmanenergyreport.com/feed/' }, topic: C, desk: ['rules', 'ferc'], color: '#7a1f3d' },
  { id: 'c-covington', name: 'Covington: Inside Energy & Environment', short: 'COV', kind: 'blog', access: 'free', url: 'https://www.insideenergyandenvironment.com', feed: { type: 'rss', url: 'https://www.insideenergyandenvironment.com/feed/', match: RULES }, topic: C, desk: ['rules'], color: '#003a70' },
  { id: 'c-latham', name: 'Latham: Environment, Land & Resources', short: 'LW', kind: 'blog', access: 'free', url: 'https://www.globalelr.com', feed: { type: 'rss', url: 'https://www.globalelr.com/feed/', match: RULES }, topic: C, desk: ['rules'], color: '#b3001b' },
  { id: 'c-powerpipes', name: 'Morgan Lewis: Power & Pipes', short: 'P&P', kind: 'blog', access: 'free', agg: 'bing', url: 'https://www.morganlewis.com/blogs/powerandpipes', feed: { type: 'rss', url: bing('site:morganlewis.com/blogs/powerandpipes') }, topic: C, desk: ['rules', 'ferc'], color: '#00263e' },
  { id: 'c-akin', name: 'Akin: Speaking Energy', short: 'AKN', kind: 'blog', access: 'free', agg: 'bing', url: 'https://www.akingump.com/en/insights/blogs/speaking-energy', feed: { type: 'rss', url: bing('site:akingump.com "Speaking Energy" FERC') }, topic: C, desk: ['rules', 'ferc'], color: '#5c2d91' },
  { id: 'c-jdsupra', name: 'JD Supra: FERC client alerts', short: 'JDS', kind: 'blog', access: 'free', agg: 'bing', url: 'https://www.jdsupra.com/topics/ferc/', feed: { type: 'rss', url: bing('site:jdsupra.com FERC (electric OR transmission OR "capacity market" OR tariff OR PJM OR MISO)') }, topic: C, desk: ['rules'], color: '#0d6e6e' },
  { id: 'c-eelp', name: 'Harvard Electricity Law Initiative', short: 'HLS', kind: 'blog', access: 'free', url: 'https://eelp.law.harvard.edu', feed: { type: 'rss', url: 'https://eelp.law.harvard.edu/feed/', match: RULES }, topic: C, desk: ['rules'], color: '#a51c30', fullText: true },
  { id: 'c-haas', name: 'Energy Institute at Haas', short: 'EI', kind: 'blog', access: 'free', url: 'https://energyathaas.wordpress.com', feed: { type: 'rss', url: 'https://energyathaas.wordpress.com/feed/' }, topic: C, color: '#003262' },
  { id: 'c-sferc', name: 'Sustainable FERC Project', short: 'SFP', kind: 'blog', access: 'free', url: 'https://sustainableferc.org', feed: { type: 'rss', url: 'https://sustainableferc.org/feed/' }, topic: C, desk: ['rules', 'ferc'], color: '#2e7d32' },
  { id: 'c-ferc-news', name: 'FERC news releases', short: 'FERC', kind: 'gov', access: 'free', agg: 'bing', url: 'https://www.ferc.gov/news-events/news', feed: { type: 'rss', url: bing('site:ferc.gov/news-events/news') }, topic: C, desk: ['rules', 'ferc'], color: '#1f3a5f' },
  { id: 'c-monitors', name: 'Market monitors', short: 'IMM', kind: 'gov', access: 'free', agg: 'bing', url: 'https://www.monitoringanalytics.com', feed: { type: 'rss', url: bing('"market monitor" (PJM OR MISO OR ERCOT OR "ISO New England" OR NYISO OR SPP OR CAISO) report') }, topic: C, desk: ['markets'], color: '#455a64' },
  // The Federal Register's own text of FERC rules and notices (FERC dockets tab opens these in full)
  { id: 'c-fedreg', name: 'Federal Register', short: 'FR', kind: 'gov', access: 'free', url: 'https://www.federalregister.gov/agencies/federal-energy-regulatory-commission', topic: C, desk: ['rules', 'ferc'], color: '#1f3a5f' },

  // Wires and business press, on power only
  { id: 'c-reuters', name: 'Reuters', short: 'R', kind: 'news', access: 'metered', agg: 'bing', url: 'https://www.reuters.com/business/energy/', feed: { type: 'rss', url: bing('site:reuters.com power grid OR electricity OR FERC OR utilities') }, topic: C, color: '#fa6400' },
  { id: 'c-bloomberg', name: 'Bloomberg', short: 'BBG', kind: 'news', access: 'paid', agg: 'bing', url: 'https://www.bloomberg.com/energy', feed: { type: 'rss', url: bing('site:bloomberg.com power grid OR electricity OR PJM OR ERCOT') }, topic: C, color: '#5b2be0' },
  { id: 'c-ap', name: 'Associated Press', short: 'AP', kind: 'news', access: 'free', agg: 'bing', url: 'https://apnews.com/hub/energy-industry', feed: { type: 'rss', url: bing('site:apnews.com power grid OR electricity OR utilities') }, topic: C, color: '#e4002b' },

  // Grid operators' own newsrooms
  { id: 'c-pjm', name: 'PJM Inside Lines', short: 'PJM', kind: 'team', access: 'free', url: 'https://insidelines.pjm.com', feed: { type: 'rss', url: 'https://insidelines.pjm.com/feed/' }, topic: C, desk: ['rto'], color: '#0c4d8c' },
  { id: 'c-isone', name: 'ISO Newswire (ISO New England)', short: 'ISO', kind: 'team', access: 'free', url: 'https://isonewswire.com', feed: { type: 'rss', url: 'https://isonewswire.com/feed/' }, topic: C, desk: ['rto'], color: '#004b87' },
  { id: 'c-miso', name: 'MISO news', short: 'MISO', kind: 'team', access: 'free', agg: 'bing', url: 'https://www.misoenergy.org/about/media-center/', feed: { type: 'rss', url: bing('MISO "Midcontinent Independent System Operator"') }, topic: C, desk: ['rto'], color: '#00a3e0' },
  { id: 'c-ercot', name: 'ERCOT in the news', short: 'ERC', kind: 'team', access: 'free', agg: 'bing', url: 'https://www.ercot.com/news', feed: { type: 'rss', url: bing('ERCOT grid') }, topic: C, desk: ['rto'], color: '#003a70' },
  { id: 'c-caiso', name: 'California ISO in the news', short: 'CAI', kind: 'team', access: 'free', agg: 'bing', url: 'https://www.caiso.com/about/news', feed: { type: 'rss', url: bing('"California ISO" OR CAISO grid') }, topic: C, desk: ['rto'], color: '#0071bc' },
  { id: 'c-nyiso', name: 'NYISO in the news', short: 'NY', kind: 'team', access: 'free', agg: 'bing', url: 'https://www.nyiso.com/press-releases', feed: { type: 'rss', url: bing('NYISO') }, topic: C, desk: ['rto'], color: '#00447c' },
  { id: 'c-spp', name: 'SPP in the news', short: 'SPP', kind: 'team', access: 'free', agg: 'bing', url: 'https://www.spp.org/newsroom/', feed: { type: 'rss', url: bing('"Southwest Power Pool"') }, topic: C, desk: ['rto'], color: '#e37222' },

  // Regulators and reliability: their own words, and coverage of them
  { id: 'c-ferc', name: 'FERC in the news', short: 'FERC', kind: 'gov', access: 'free', agg: 'bing', url: 'https://www.ferc.gov/news-events/news', feed: { type: 'rss', url: bing('FERC "Federal Energy Regulatory Commission"') }, topic: C, desk: ['ferc'], color: '#1c3f6e' },
  { id: 'c-nerc', name: 'NERC in the news', short: 'NERC', kind: 'gov', access: 'free', agg: 'bing', url: 'https://www.nerc.com/news/Pages/default.aspx', feed: { type: 'rss', url: bing('NERC reliability grid') }, topic: C, desk: ['reliability'], color: '#4a6b8a' },
  { id: 'c-eia', name: 'EIA Today in Energy', short: 'EIA', kind: 'gov', access: 'free', url: 'https://www.eia.gov/todayinenergy/', feed: { type: 'rss', url: 'https://www.eia.gov/rss/todayinenergy.xml' }, topic: C, color: '#2e6da4' },

  // Searches across every outlet (Google News: links can't be unwrapped, so these show headline + outlet)
  { id: 'c-g-ferc', name: 'Google News: FERC', short: 'GN', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: gnews('FERC when:3d') }, topic: C, desk: ['ferc'], color: '#4285f4' },
  { id: 'c-g-rto', name: 'Google News: RTOs and ISOs', short: 'GN', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: gnews('PJM OR MISO OR ERCOT OR CAISO OR NYISO OR "ISO New England" OR "Southwest Power Pool" when:3d') }, topic: C, desk: ['rto'], color: '#4285f4' },
  { id: 'c-g-grid', name: 'Google News: grid emergencies', short: 'GN', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: gnews('"power grid" OR blackout OR "rolling blackouts" OR "energy emergency" OR "conservation appeal" when:2d') }, topic: C, desk: ['reliability'], color: '#4285f4' },
  { id: 'c-g-tx', name: 'Google News: transmission', short: 'GN', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: gnews('"transmission line" OR "transmission planning" OR interconnection queue when:3d') }, topic: C, desk: ['transmission'], color: '#4285f4' },
  { id: 'c-g-loads', name: 'Google News: data centers and load growth', short: 'GN', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: gnews('"data center" (grid OR utility OR "large load" OR interconnection) when:2d') }, topic: C, desk: ['loads'], color: '#4285f4' },
  { id: 'c-g-capacity', name: 'Google News: capacity markets', short: 'GN', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: gnews('"capacity auction" OR "capacity market" OR "resource adequacy" when:5d') }, topic: C, desk: ['markets'], color: '#4285f4' },

  // Brattle in the news (its own tab)
  { id: 'c-brattle-g', name: 'Google News: Brattle', short: 'BRT', kind: 'news', access: 'free', agg: 'gnews', url: 'https://www.brattle.com', feed: { type: 'rss', url: gnews('"Brattle Group" OR "The Brattle Group" OR "Brattle economist" OR "Brattle report" OR "Brattle study"') }, topic: C, desk: ['brattle'], color: '#00365f' },
  { id: 'c-brattle-b', name: 'Bing News: Brattle', short: 'BRT', kind: 'news', access: 'free', agg: 'bing', url: 'https://www.brattle.com', feed: { type: 'rss', url: bing('"Brattle Group"') }, topic: C, desk: ['brattle'], color: '#00365f' },
  { id: 'c-brattle-site', name: 'Brattle: news and insights', short: 'BRT', kind: 'team', access: 'free', agg: 'bing', url: 'https://www.brattle.com/insights-events/', feed: { type: 'rss', url: bing('site:brattle.com') }, topic: C, desk: ['brattle'], color: '#00365f' },
]

// The beat: reporters, analysts and outlets on Bluesky. Mixed-topic accounts keep only power posts.
const POWER = 'grid|power|electric|utilit|FERC|PJM|MISO|ERCOT|CAISO|NYISO|ISO-NE|SPP|transmission|interconnect|capacity|load|data cent|megawatt|\\bMW\\b|\\bGW\\b|kilowatt|battery|batteries|solar|wind|nuclear|gas plant|blackout|outage|reliability|NERC|rate case|ratepayer'
export const CURRENTS_BLUESKY: Account[] = [
  { handle: 'ethanhowl.bsky.social', name: 'Ethan Howland', role: 'Utility Dive, FERC', days: 7, min: 3, prefer: POWER },
  { handle: 'rtoinsider.bsky.social', name: 'RTO Insider', role: 'RTO markets', days: 5, min: 3, prefer: POWER },
  { handle: 'jonlamson.bsky.social', name: 'Jon Lamson', role: 'RTO Insider, New England', days: 7, min: 3, prefer: POWER },
  { handle: 'vincentgabrielle.bsky.social', name: 'Vincent Gabrielle', role: 'RTO Insider, New York', days: 7, min: 3, prefer: POWER },
  { handle: 'jeffstjohn.bsky.social', name: 'Jeff St. John', role: 'Canary Media', days: 7, min: 3, prefer: POWER },
  { handle: 'canarymedia.com', name: 'Canary Media', role: 'Energy newsroom', days: 4, min: 3, prefer: POWER },
  { handle: 'heatmap.news', name: 'Heatmap News', role: 'Climate & energy', days: 4, min: 3, match: POWER },
  { handle: 'emilypont.bsky.social', name: 'Emily Pontecorvo', role: 'Heatmap', days: 7, min: 3, match: POWER },
  { handle: 'latitudemedia.bsky.social', name: 'Latitude Media', role: 'Energy transition', days: 5, min: 3, prefer: POWER },
  { handle: 'stephenlacey.bsky.social', name: 'Stephen Lacey', role: 'Latitude Media', days: 7, min: 3, match: POWER },
  { handle: 'gridstatus.io', name: 'Grid Status', role: 'Grid data', days: 7, min: 3, prefer: POWER },
  { handle: 'bpbartholomew.bsky.social', name: 'Brian Bartholomew', role: 'Power markets analyst', days: 7, min: 3, match: POWER },
  { handle: 'douglewin.bsky.social', name: 'Doug Lewin', role: 'Texas grid, ERCOT', days: 7, min: 3, match: POWER },
  { handle: 'jessedjenkins.com', name: 'Jesse Jenkins', role: 'Princeton, energy systems', days: 7, min: 3, match: POWER },
  { handle: 'volts.wtf', name: 'David Roberts', role: 'Volts', days: 7, min: 3, match: POWER },
  { handle: 'aripeskoe.bsky.social', name: 'Ari Peskoe', role: 'Harvard Electricity Law Initiative', days: 10, min: 3, prefer: POWER },
  { handle: 'robgramlichdc.bsky.social', name: 'Rob Gramlich', role: 'Grid Strategies', days: 10, min: 3, prefer: POWER },
  { handle: 'gkershaw.bsky.social', name: 'Gretchen Kershaw', role: 'Grid Strategies', days: 10, min: 3, match: POWER },
  { handle: 'dscohan.bsky.social', name: 'Daniel Cohan', role: 'Rice University', days: 7, min: 3, match: POWER },
  { handle: 'cmorehouse.bsky.social', name: 'Catherine Morehouse', role: 'PowerLines', days: 10, min: 3, match: POWER },
  { handle: 'jmichaelhagerty.bsky.social', name: 'Michael Hagerty', role: 'Brattle, transmission', days: 30, min: 3, match: POWER },
]
