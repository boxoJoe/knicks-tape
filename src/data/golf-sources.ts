import type { Account, Source } from './types'

// GolfGrip's source registry. Same shape and rules as the Knicks one in
// ./sources.ts. Every row carries topic 'golf' so the adapters tag stories for
// golf (results, tour moves, withdrawals, equipment). `gear: true` marks
// equipment outlets: their stories fill the Equipment tab.
const GOLF = 'golf|pga|lpga|liv|masters|ryder|open champ|korn ferry|dp world|tgl|birdie|bogey|fairway|putt|driver|wedge|irons?\\b|caddie|scheffler|mcilroy|dechambeau|rahm|schauffele|koepka|morikawa|tiger'
/** Gear stories in general feeds: clubs, balls, launches, fittings, conforming lists, WITB. */
export const GEAR = /\b(driver|drivers|fairway woods?|hybrids?|irons?|wedges?|putters?|golf balls?|shafts?|grips?|launch monitor|rangefinder|fitting|witb|what'?s in the bag|equipment|gear|club review|new clubs?|conforming list|usga conforming|prototype|tour van|qi\d|elyte|ai smoke|g4\d{2}|gt[1-4]\b|pro v1|tp5|chrome tour|tour b|mg\d|sm1\d|vokey|scotty cameron|spider tour|jaws|stealth|paradym|darkspeed|ds-adapt|0311|limited release)\b/i

export const GOLF_SOURCES: Source[] = [
  // Tours (ESPN's own tour news feeds: same text the ESPN app shows)
  { id: 'espn-pga', name: 'ESPN Golf (PGA Tour)', short: 'E', kind: 'news', access: 'free', url: 'https://www.espn.com/golf/', feed: { type: 'espn', url: 'https://site.api.espn.com/apis/site/v2/sports/golf/pga/news?limit=50' }, topic: 'golf', color: '#d00' },
  { id: 'espn-lpga', name: 'ESPN Golf (LPGA)', short: 'E', kind: 'news', access: 'free', url: 'https://www.espn.com/golf/', feed: { type: 'espn', url: 'https://site.api.espn.com/apis/site/v2/sports/golf/lpga/news?limit=30' }, topic: 'golf', color: '#d00' },
  { id: 'espn-eur', name: 'ESPN Golf (DP World)', short: 'E', kind: 'news', access: 'free', url: 'https://www.espn.com/golf/', feed: { type: 'espn', url: 'https://site.api.espn.com/apis/site/v2/sports/golf/eur/news?limit=30' }, topic: 'golf', color: '#d00' },
  { id: 'espn-liv', name: 'ESPN Golf (LIV)', short: 'E', kind: 'news', access: 'free', url: 'https://www.espn.com/golf/', feed: { type: 'espn', url: 'https://site.api.espn.com/apis/site/v2/sports/golf/liv/news?limit=30' }, topic: 'golf', color: '#d00' },
  { id: 'espn-tgl', name: 'ESPN Golf (TGL)', short: 'E', kind: 'news', access: 'free', url: 'https://www.espn.com/golf/', feed: { type: 'espn', url: 'https://site.api.espn.com/apis/site/v2/sports/golf/tgl/news?limit=30' }, topic: 'golf', color: '#d00' },

  // Golfweek, GolfWRX and MyGolfSpy turn this reader away, so their headlines come from a news search and link to the story.
  // Golf news sites and blogs – free, most publish RSS
  { id: 'golfdigest', name: 'Golf Digest', short: 'GD', kind: 'news', access: 'metered', agg: 'gnews', url: 'https://www.golfdigest.com', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=site:golfdigest.com+when:3d&hl=en-US&gl=US&ceid=US:en' }, topic: 'golf', color: '#c8102e' },
  { id: 'golfcom', name: 'GOLF.com', short: 'GOLF', kind: 'news', access: 'free', url: 'https://golf.com', feed: { type: 'rss', url: 'https://golf.com/feed/' }, fullText: true, topic: 'golf', color: '#111' },
  { id: 'golfweek', name: 'Golfweek', short: 'GW', kind: 'news', access: 'free', agg: 'gnews', url: 'https://golfweek.usatoday.com', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=site:golfweek.usatoday.com+when:3d&hl=en-US&gl=US&ceid=US:en' }, topic: 'golf', color: '#0a5fd1' },
  { id: 'golfmonthly', name: 'Golf Monthly', short: 'GM', kind: 'news', access: 'free', url: 'https://www.golfmonthly.com', feed: { type: 'rss', url: 'https://www.golfmonthly.com/feeds/all' }, topic: 'golf', color: '#00563f' },
  { id: 'ncg', name: 'National Club Golfer', short: 'NCG', kind: 'blog', access: 'free', url: 'https://www.nationalclubgolfer.com', feed: { type: 'rss', url: 'https://www.nationalclubgolfer.com/feed/' }, fullText: true, topic: 'golf', color: '#1b365d' },
  { id: 'friedegg', name: 'The Fried Egg', short: 'FE', kind: 'blog', access: 'metered', agg: 'gnews', url: 'https://thefriedegg.com', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=site:thefriedegg.com+when:14d&hl=en-US&gl=US&ceid=US:en' }, topic: 'golf', color: '#f2b705' },
  { id: 'golfinggazette', name: 'The Golfing Gazette', short: 'TGG', kind: 'blog', access: 'free', url: 'https://thegolfinggazette.com', feed: { type: 'rss', url: 'https://thegolfinggazette.com/feed/' }, fullText: true, topic: 'golf', color: '#2d6a4f' },

  // Big outlets – free headlines
  { id: 'espn-golf-rss', name: 'ESPN Golf', short: 'E', kind: 'news', access: 'free', url: 'https://www.espn.com/golf/', feed: { type: 'rss', url: 'https://www.espn.com/espn/rss/golf/news' }, topic: 'golf', color: '#d00' },
  { id: 'cbs-golf', name: 'CBS Sports Golf', short: 'CBS', kind: 'news', access: 'free', url: 'https://www.cbssports.com/golf/', feed: { type: 'rss', url: 'https://www.cbssports.com/rss/headlines/golf/' }, topic: 'golf', color: '#0d3a7a' },
  { id: 'nypost-golf', name: 'NY Post Golf', short: 'NYP', kind: 'news', access: 'free', url: 'https://nypost.com/golf/', feed: { type: 'rss', url: 'https://nypost.com/golf/feed/' }, topic: 'golf', color: '#c8102e' },
  { id: 'golf-bing', name: 'Bing News', short: 'B', kind: 'news', access: 'free', agg: 'bing', url: 'https://www.bing.com/news/search?q=golf', feed: { type: 'rss', url: 'https://www.bing.com/news/search?q=PGA+Tour+OR+LPGA+OR+%22DP+World+Tour%22+OR+%22Korn+Ferry%22+OR+TGL+golf&qft=sortbydate%3d%221%22&format=rss', match: GOLF }, topic: 'golf', color: '#00809d' },
  { id: 'golf-gnews', name: 'Google News', short: 'G', kind: 'news', access: 'free', agg: 'gnews', url: 'https://news.google.com', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=golf+(PGA+OR+LPGA+OR+%22DP+World%22+OR+%22Korn+Ferry%22+OR+TGL+OR+LIV)+when:2d&hl=en-US&gl=US&ceid=US:en' }, topic: 'golf', color: '#4285f4' },

  // Equipment: gear sites, plus news searches for the big club makers
  { id: 'golfwrx', name: 'GolfWRX', short: 'WRX', kind: 'blog', access: 'free', agg: 'gnews', url: 'https://www.golfwrx.com', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=site:golfwrx.com+-site:forums.golfwrx.com+when:7d&hl=en-US&gl=US&ceid=US:en' }, gear: true, topic: 'golf', color: '#e2231a' },
  { id: 'mygolfspy', name: 'MyGolfSpy', short: 'MGS', kind: 'blog', access: 'free', agg: 'gnews', url: 'https://mygolfspy.com', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=site:mygolfspy.com+-site:forum.mygolfspy.com+when:7d&hl=en-US&gl=US&ceid=US:en' }, gear: true, topic: 'golf', color: '#00a3e0' },
  { id: 'golfcom-gear', name: 'GOLF.com Gear', short: 'GG', kind: 'blog', access: 'free', url: 'https://golf.com/gear/', feed: { type: 'rss', url: 'https://golf.com/gear/feed/' }, fullText: true, gear: true, topic: 'golf', color: '#333' },
  { id: 'gm-gear', name: 'Golf Monthly Gear', short: 'GM', kind: 'blog', access: 'free', url: 'https://www.golfmonthly.com/gear', feed: { type: 'rss', url: 'https://www.golfmonthly.com/feeds/gear/all' }, gear: true, topic: 'golf', color: '#00563f' },
  { id: 'gear-gnews', name: 'Google News: club makers', short: 'G', kind: 'news', access: 'free', agg: 'gnews', gear: true, url: 'https://news.google.com', feed: { type: 'rss', url: 'https://news.google.com/rss/search?q=(TaylorMade+OR+Titleist+OR+Callaway+OR+PING+OR+Cobra+OR+Mizuno+OR+Srixon+OR+PXG+OR+%22Scotty+Cameron%22+OR+Odyssey+OR+Wilson+OR+Bridgestone)+(driver+OR+irons+OR+putter+OR+wedges+OR+ball+OR+launch)+when:7d&hl=en-US&gl=US&ceid=US:en' }, topic: 'golf', color: '#4285f4' },
  { id: 'gear-bing', name: 'Bing News: club makers', short: 'B', kind: 'news', access: 'free', agg: 'bing', gear: true, url: 'https://www.bing.com/news/search?q=golf+equipment', feed: { type: 'rss', url: 'https://www.bing.com/news/search?q=TaylorMade+OR+Titleist+OR+Callaway+OR+PING+OR+Cobra+OR+Mizuno+OR+Srixon+OR+PXG+golf+club&qft=sortbydate%3d%221%22&format=rss', match: GEAR.source }, topic: 'golf', color: '#00809d' },

  // Paid / metered (headlines + link out)
  { id: 'athletic-golf', name: 'The Athletic Golf', short: 'TA', kind: 'news', access: 'paid', url: 'https://www.nytimes.com/athletic/golf/', topic: 'golf', color: '#1a1a1a' },
  { id: 'golfdigest-plus', name: 'Golf Digest+', short: 'GD+', kind: 'news', access: 'paid', url: 'https://www.golfdigest.com/golf-digest-plus', topic: 'golf', color: '#c8102e' },


  // YouTube: tours and TV
  { id: 'yt-pgatour', name: 'PGA TOUR', short: 'PGA', kind: 'video', access: 'free', url: 'https://www.youtube.com/@PGATOUR', feed: { type: 'youtube', url: 'https://www.youtube.com/@PGATOUR', channelId: 'UCKwGZZMrhNYKzucCtTPY2Nw' }, topic: 'golf', color: '#001e60' },
  { id: 'yt-dpwt', name: 'DP World Tour', short: 'DPW', kind: 'video', access: 'free', url: 'https://www.youtube.com/@dpworldtour', feed: { type: 'youtube', url: 'https://www.youtube.com/@dpworldtour', channelId: 'UCvZwbZt6YZQ4wj_7qyjPDZw' }, topic: 'golf', color: '#0a2240' },
  { id: 'yt-kft', name: 'Korn Ferry Tour', short: 'KFT', kind: 'video', access: 'free', url: 'https://www.youtube.com/@KornFerryTour', feed: { type: 'youtube', url: 'https://www.youtube.com/@KornFerryTour', channelId: 'UCZoQ6VBnQGF2T3hwevWLJUA' }, topic: 'golf', color: '#003b5c' },
  { id: 'yt-lpga', name: 'LPGA', short: 'LPGA', kind: 'video', access: 'free', url: 'https://www.youtube.com/@LPGA', feed: { type: 'youtube', url: 'https://www.youtube.com/@LPGA', channelId: 'UCWZbPo5_riXyCFDyaMl2yRA' }, topic: 'golf', color: '#00205b' },
  { id: 'yt-liv', name: 'LIV Golf', short: 'LIV', kind: 'video', access: 'free', url: 'https://www.youtube.com/@LIVGolf', feed: { type: 'youtube', url: 'https://www.youtube.com/@LIVGolf', channelId: 'UCuC-Is0pVH9RudfZJw-LSmw' }, topic: 'golf', color: '#000' },
  { id: 'yt-tgl', name: 'TGL', short: 'TGL', kind: 'video', access: 'free', url: 'https://www.youtube.com/@TGL', feed: { type: 'youtube', url: 'https://www.youtube.com/@TGL', channelId: 'UCgk93lGsVvGQrcQ-GHvh9uw' }, topic: 'golf', color: '#141414' },
  { id: 'yt-wtgl', name: 'WTGL', short: 'WTGL', kind: 'video', access: 'free', url: 'https://www.youtube.com/@WTGL', feed: { type: 'youtube', url: 'https://www.youtube.com/@WTGL', channelId: 'UC0A67Kd3wQ9y_o62-Rw3-OQ' }, topic: 'golf', color: '#3a1f5d' },
  { id: 'yt-golfchannel', name: 'Golf Channel', short: 'GC', kind: 'video', access: 'free', url: 'https://www.youtube.com/@GolfChannel', feed: { type: 'youtube', url: 'https://www.youtube.com/@GolfChannel', channelId: 'UC5igJFdBQVqg7hXFI7075OQ' }, topic: 'golf', color: '#0b5394' },
  { id: 'yt-ryder', name: 'Ryder Cup', short: 'RC', kind: 'video', access: 'free', url: 'https://www.youtube.com/@RyderCup', feed: { type: 'youtube', url: 'https://www.youtube.com/@RyderCup', channelId: 'UCFiswEI_awoQBRQ1JK6v0cA' }, topic: 'golf', color: '#002f6c' },
  { id: 'yt-masters', name: 'The Masters', short: 'M', kind: 'video', access: 'free', url: 'https://www.youtube.com/@TheMasters', feed: { type: 'youtube', url: 'https://www.youtube.com/@TheMasters', channelId: 'UCSZxaHGo1OEs06vQumIooug' }, topic: 'golf', color: '#006747' },
  { id: 'yt-pgachamp', name: 'PGA Championship', short: 'PGA', kind: 'video', access: 'free', url: 'https://www.youtube.com/@PGAChampionship', feed: { type: 'youtube', url: 'https://www.youtube.com/@PGAChampionship', channelId: 'UCnUYyAtDiyeaobSzKqVE_BA' }, topic: 'golf', color: '#1f2a44' },
  { id: 'yt-usga', name: 'USGA', short: 'USGA', kind: 'video', access: 'free', url: 'https://www.youtube.com/@USGA', feed: { type: 'youtube', url: 'https://www.youtube.com/@USGA', channelId: 'UCsZsn_S93Zs8JOdKMRbklmg' }, topic: 'golf', color: '#002d72' },
  { id: 'yt-olympicgolf', name: 'Olympic Golf', short: 'OLY', kind: 'video', access: 'free', url: 'https://www.youtube.com/@OlympicGolf', feed: { type: 'youtube', url: 'https://www.youtube.com/@OlympicGolf', channelId: 'UCLdo323n9GkKbnDKEi-u6Qw' }, topic: 'golf', color: '#0085c7' },
  { id: 'yt-nly', name: 'No Laying Up', short: 'NLU', kind: 'video', access: 'free', url: 'https://www.youtube.com/@NoLayingUp', feed: { type: 'youtube', url: 'https://www.youtube.com/@NoLayingUp', channelId: 'UCZn1UAWT9W0pLTWCdt8CTBg' }, topic: 'golf', color: '#1d3557' },
  { id: 'yt-friedegg', name: 'Fried Egg Golf', short: 'FE', kind: 'video', access: 'free', url: 'https://www.youtube.com/@FriedEggGolf', feed: { type: 'youtube', url: 'https://www.youtube.com/@FriedEggGolf', channelId: 'UCc5JXe0hSVA-VOh0x5qkXag' }, topic: 'golf', color: '#f2b705' },
  { id: 'yt-golfdigest', name: 'Golf Digest', short: 'GD', kind: 'video', access: 'free', url: 'https://www.youtube.com/@golfdigest', feed: { type: 'youtube', url: 'https://www.youtube.com/@golfdigest', channelId: 'UCkMOtD7MMYs1H55XH6CkWEw' }, topic: 'golf', color: '#c8102e' },

  // YouTube: creators (the social-media golf world: matches, Break 50, creator events)
  { id: 'yt-goodgood', name: 'Good Good', short: 'GG', kind: 'video', access: 'free', url: 'https://www.youtube.com/@GoodGood', feed: { type: 'youtube', url: 'https://www.youtube.com/@GoodGood', channelId: 'UCfi-mPMOmche6WI-jkvnGXw' }, topic: 'golf', color: '#2b9348' },
  { id: 'yt-bryson', name: 'Bryson DeChambeau', short: 'BD', kind: 'video', access: 'free', url: 'https://www.youtube.com/@brysondechambeau', feed: { type: 'youtube', url: 'https://www.youtube.com/@brysondechambeau', channelId: 'UCCxF55adGXOscJ3L8qdKnrQ' }, topic: 'golf', color: '#1d3557' },
  { id: 'yt-bob', name: 'Bob Does Sports', short: 'BDS', kind: 'video', access: 'free', url: 'https://www.youtube.com/@BobDoesSports', feed: { type: 'youtube', url: 'https://www.youtube.com/@BobDoesSports', channelId: 'UCqr4sONkmFEOPc3rfoVLEvg' }, topic: 'golf', color: '#e76f51' },
  { id: 'yt-grant', name: 'Grant Horvat', short: 'GH', kind: 'video', access: 'free', url: 'https://www.youtube.com/@GrantHorvatGolf', feed: { type: 'youtube', url: 'https://www.youtube.com/@GrantHorvatGolf', channelId: 'UCLQs4NhoLcGqg1pLYkXxJIA' }, topic: 'golf', color: '#264653' },
  { id: 'yt-rick', name: 'Rick Shiels', short: 'RS', kind: 'video', access: 'free', url: 'https://www.youtube.com/@RickShielsPGA', feed: { type: 'youtube', url: 'https://www.youtube.com/@RickShielsPGA', channelId: 'UCFHZHhZaH7Rc_FOMIzUziJA' }, topic: 'golf', color: '#00509d' },
  { id: 'yt-finch', name: 'Peter Finch', short: 'PF', kind: 'video', access: 'free', url: 'https://www.youtube.com/@PeterFinchGolf', feed: { type: 'youtube', url: 'https://www.youtube.com/@PeterFinchGolf', channelId: 'UCFoez1Xjc90CsHvCzqKnLcw' }, topic: 'golf', color: '#6a994e' },
  { id: 'yt-wesley', name: 'Wesley Bryan', short: 'WB', kind: 'video', access: 'free', url: 'https://www.youtube.com/@WesleyBryan', feed: { type: 'youtube', url: 'https://www.youtube.com/@WesleyBryan', channelId: 'UCnV8-YSdhrs1r7z3VCRMrCw' }, topic: 'golf', color: '#7f5539' },
  { id: 'yt-bryanbros', name: 'Bryan Bros Golf', short: 'BB', kind: 'video', access: 'free', url: 'https://www.youtube.com/@BryanBrosGolf', feed: { type: 'youtube', url: 'https://www.youtube.com/@BryanBrosGolf', channelId: 'UCdCxaD8rWfAj12rloIYS6jQ' }, topic: 'golf', color: '#9c6644' },
  { id: 'yt-garrett', name: 'Garrett Clark', short: 'GC', kind: 'video', access: 'free', url: 'https://www.youtube.com/@GarrettClarkGolf', feed: { type: 'youtube', url: 'https://www.youtube.com/@GarrettClarkGolf', channelId: 'UClljAz6ZKy0XeViKsohdjqA' }, topic: 'golf', color: '#457b9d' },
  { id: 'yt-zac', name: 'Zac Radford', short: 'ZR', kind: 'video', access: 'free', url: 'https://www.youtube.com/@ZacRadford', feed: { type: 'youtube', url: 'https://www.youtube.com/@ZacRadford', channelId: 'UCRQr7DMCUwYAW1X4CCgKPjA' }, topic: 'golf', color: '#588157' },
  { id: 'yt-midhcp', name: 'Mid Handicap', short: 'MH', kind: 'video', access: 'free', url: 'https://www.youtube.com/@MidHandicapGolf', feed: { type: 'youtube', url: 'https://www.youtube.com/@MidHandicapGolf', channelId: 'UC7p0R6pEk7ta272UzRCXy9A' }, topic: 'golf', color: '#a98467' },

  // YouTube: equipment testers and club makers
  { id: 'yt-txg', name: 'TXG', short: 'TXG', kind: 'video', access: 'free', gear: true, url: 'https://www.youtube.com/@TXG', feed: { type: 'youtube', url: 'https://www.youtube.com/@TXG', channelId: 'UCI2Xb3grkLny_do6qNbEtog' }, topic: 'golf', color: '#111' },
  { id: 'yt-golfwrx', name: 'GolfWRX', short: 'WRX', kind: 'video', access: 'free', gear: true, url: 'https://www.youtube.com/@GolfWRXcom', feed: { type: 'youtube', url: 'https://www.youtube.com/@GolfWRXcom', channelId: 'UCPPo1HKVabLa-iEa1soxyyQ' }, topic: 'golf', color: '#e2231a' },
  { id: 'yt-golfmonthly', name: 'Golf Monthly', short: 'GM', kind: 'video', access: 'free', gear: true, url: 'https://www.youtube.com/@GolfMonthly', feed: { type: 'youtube', url: 'https://www.youtube.com/@GolfMonthly', channelId: 'UCHs_XdW23ArpXSfYUiscoRA' }, topic: 'golf', color: '#00563f' },
  { id: 'yt-crossfield', name: 'Mark Crossfield', short: 'MC', kind: 'video', access: 'free', gear: true, url: 'https://www.youtube.com/@MarkCrossfield', feed: { type: 'youtube', url: 'https://www.youtube.com/@MarkCrossfield', channelId: 'UCZelGnfKLXic4gDP63dIRxw' }, topic: 'golf', color: '#5f0f40' },
  { id: 'yt-taylormade', name: 'TaylorMade', short: 'TM', kind: 'video', access: 'free', gear: true, url: 'https://www.youtube.com/@TaylorMadeGolf', feed: { type: 'youtube', url: 'https://www.youtube.com/@TaylorMadeGolf', channelId: 'UClJO9jvaU5mvNuP-XTbhHGw' }, topic: 'golf', color: '#000' },
  { id: 'yt-titleist', name: 'Titleist', short: 'T', kind: 'video', access: 'free', gear: true, url: 'https://www.youtube.com/@titleist', feed: { type: 'youtube', url: 'https://www.youtube.com/@titleist', channelId: 'UCyy8ULLDGSm16_EkXdIt4Gw' }, topic: 'golf', color: '#000' },
  { id: 'yt-callaway', name: 'Callaway', short: 'CW', kind: 'video', access: 'free', gear: true, url: 'https://www.youtube.com/@CallawayGolf', feed: { type: 'youtube', url: 'https://www.youtube.com/@CallawayGolf', channelId: 'UCDifOmdDEDNZkV0eZl2soQg' }, topic: 'golf', color: '#1d1d1d' },
  { id: 'yt-ping', name: 'PING', short: 'P', kind: 'video', access: 'free', gear: true, url: 'https://www.youtube.com/@pinggolf', feed: { type: 'youtube', url: 'https://www.youtube.com/@pinggolf', channelId: 'UCMh3Gk66pH2Oubwuhx8kD8g' }, topic: 'golf', color: '#000' },
  { id: 'yt-cobra', name: 'Cobra Golf', short: 'CB', kind: 'video', access: 'free', gear: true, url: 'https://www.youtube.com/@CobraGolf', feed: { type: 'youtube', url: 'https://www.youtube.com/@CobraGolf', channelId: 'UCFNzdmF8KDIrs8MTGa_MAEQ' }, topic: 'golf', color: '#e2231a' },
  { id: 'yt-pxg', name: 'PXG', short: 'PXG', kind: 'video', access: 'free', gear: true, url: 'https://www.youtube.com/@PXG', feed: { type: 'youtube', url: 'https://www.youtube.com/@PXG', channelId: 'UCWesyp7FA5eN4GABf3yHHBw' }, topic: 'golf', color: '#000' },
  { id: 'yt-cleveland', name: 'Cleveland Golf', short: 'CG', kind: 'video', access: 'free', gear: true, url: 'https://www.youtube.com/@clevelandgolf', feed: { type: 'youtube', url: 'https://www.youtube.com/@clevelandgolf', channelId: 'UC04CFXbLnqBcg7ZALd-Jq_w' }, topic: 'golf', color: '#000' },
  { id: 'yt-odyssey', name: 'Odyssey Golf', short: 'OD', kind: 'video', access: 'free', gear: true, url: 'https://www.youtube.com/@OdysseyGolf', feed: { type: 'youtube', url: 'https://www.youtube.com/@OdysseyGolf', channelId: 'UCKRbpyvGc2pkg7jn8sMrKIQ' }, topic: 'golf', color: '#000' },
  { id: 'yt-scotty', name: 'Scotty Cameron', short: 'SC', kind: 'video', access: 'free', gear: true, url: 'https://www.youtube.com/@ScottyCameron', feed: { type: 'youtube', url: 'https://www.youtube.com/@ScottyCameron', channelId: 'UC3bGF5M6Pk9Vi26wUH0qUbA' }, topic: 'golf', color: '#000' },

  // Podcasts (links)
  { id: 'pod-nly', name: 'No Laying Up Podcast', short: 'NLU', kind: 'podcast', access: 'free', url: 'https://www.nolayingup.com/podcast', topic: 'golf', color: '#1d3557' },
  { id: 'pod-shotgun', name: 'The Shotgun Start', short: 'SS', kind: 'podcast', access: 'free', url: 'https://thefriedegg.com/shotgun-start/', topic: 'golf', color: '#f2b705' },
  { id: 'pod-subpar', name: 'Subpar', short: 'SP', kind: 'podcast', access: 'free', url: 'https://www.youtube.com/@SubparGolf', topic: 'golf', color: '#222' },
  { id: 'pod-mgs', name: 'MyGolfSpy Podcast', short: 'MGS', kind: 'podcast', access: 'free', url: 'https://mygolfspy.com/podcast/', topic: 'golf', color: '#00a3e0' },
]

/** Club makers on the Equipment tab: name and what to look for in a headline. */
export const OEMS: { id: string; name: string; re: RegExp; site: string }[] = [
  { id: 'taylormade', name: 'TaylorMade', re: /taylor ?made|qi\d|\bp7\w*|stealth|spider|tp5|\bmg\d/i, site: 'https://www.taylormadegolf.com' },
  { id: 'titleist', name: 'Titleist', re: /titleist|vokey|scotty cameron|pro v1|\bgt[1-4]\b|\bt[1-3]00\b/i, site: 'https://www.titleist.com' },
  { id: 'callaway', name: 'Callaway', re: /callaway|odyssey|elyte|paradym|ai smoke|chrome tour|jaws|toulon/i, site: 'https://www.callawaygolf.com' },
  { id: 'ping', name: 'PING', re: /\bping\b|g4\d{2}|blueprint|i5\d{2}|s159|glide/i, site: 'https://ping.com' },
  { id: 'cobra', name: 'Cobra', re: /\bcobra\b|darkspeed|ds-adapt|king tec|3d printed putter/i, site: 'https://www.cobragolf.com' },
  { id: 'mizuno', name: 'Mizuno', re: /mizuno|\bjpx|\bpro 2\d{2}|\bst-?(max|g|z)/i, site: 'https://mizunogolf.com' },
  { id: 'srixon', name: 'Srixon / Cleveland', re: /srixon|cleveland|\bzx\d|z-star|\brtx|\bcbx/i, site: 'https://www.srixon.com' },
  { id: 'pxg', name: 'PXG', re: /\bpxg\b|0311|black ops/i, site: 'https://www.pxg.com' },
  { id: 'bridgestone', name: 'Bridgestone', re: /bridgestone|tour b\b/i, site: 'https://www.bridgestonegolf.com' },
  { id: 'wilson', name: 'Wilson', re: /\bwilson\b|dynapower|staff model/i, site: 'https://www.wilson.com/en-us/golf' },
  { id: 'putters', name: 'Putter makers', re: /scotty cameron|odyssey|l\.?a\.?b\.? golf|bettinardi|evnroll|toulon|putter/i, site: 'https://labgolf.com' },
  { id: 'shafts', name: 'Shafts, balls & tech', re: /\bshafts?\b|fujikura|true temper|project x|mitsubishi|golf ball|launch monitor|trackman|rangefinder|garmin|bushnell/i, site: 'https://www.trackman.com' },
]

/** Bluesky accounts for GolfGrip's beat. Golf Bluesky is quiet, so posts stay a month. */
const SWING = 'golf|pga|lpga|liv|tour|masters|ryder|open|birdie|eagle|bogey|par\\b|putt|driver|wedge|iron|scheffler|mcilroy|rory|tiger|bryson|rahm|tgl|course'
export const GOLF_BLUESKY: Account[] = [
  { handle: 'eamonlynch.bsky.social', name: 'Eamon Lynch', role: 'Golf Channel / Golfweek', days: 30 },
  { handle: 'joelmbeall.bsky.social', name: 'Joel Beall', role: 'Golf Digest', days: 30 },
  { handle: 'kvanvalkenburg.bsky.social', name: 'Kevin Van Valkenburg', role: 'Fried Egg Golf', days: 30 },
  { handle: 'brodymiller.bsky.social', name: 'Brody Miller', role: 'The Athletic', days: 30 },
  { handle: 'gabbyherzig.bsky.social', name: 'Gabby Herzig', role: 'The Athletic', days: 30 },
  { handle: 'paolouggetti.bsky.social', name: 'Paolo Uggetti', role: 'ESPN', match: SWING, days: 30 },
  { handle: 'seanzak.bsky.social', name: 'Sean Zak', role: 'GOLF.com', days: 30 },
  { handle: 'lenhochberg.bsky.social', name: 'Len Hochberg', role: 'RotoWire', days: 30 },
  { handle: 'bamfordgolf.bsky.social', name: 'Steve Bamford', role: 'Form & stats', days: 30 },
  { handle: 'thegolfinggazette.com', name: 'The Golfing Gazette', role: 'Outlet', days: 14 },
  { handle: 'golf-monthly.co.uk.web.brid.gy', name: 'Golf Monthly', role: 'Outlet', days: 14 },
  { handle: 'thenexttee.bsky.social', name: 'The Next Tee', role: 'Equipment', days: 30 },
  { handle: 'golfgearblog.bsky.social', name: 'Golf Gear Reviews', role: 'Equipment', days: 30 },
  { handle: 'nolayingup.com', name: 'No Laying Up', role: 'Podcast', days: 30 },
  { handle: 'friedegggolf.bsky.social', name: 'Fried Egg Golf', role: 'Outlet', days: 30 },
]
