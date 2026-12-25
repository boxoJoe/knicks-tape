// What The Byte keeps and which desks it goes on. Tech sites make their money on deals pages,
// buying guides and puzzle hints, and a news search returns anyone who types "AI", so both are
// cleaned here before anything is ranked (byte-quality.ts). The rules follow The Register's and
// Currents': named outlets are trusted as chosen; an open search keeps only outlets on the list.
import type { Source, Story, StoryTag } from './types'

export const BYTE_DESK_RE: Partial<Record<StoryTag, RegExp>> = {
  breaking: /^breaking\b(?! (into|down|up|the|free|bad|out|through))|\bbreaking( news)?:|live updates|^live:|\blive:|just in\b|developing story/i,
  ai: /\bA\.?I\.?\b|artificial intelligence|\bllms?\b|chatbots?|chatgpt|\bgpt-?\d|openai|anthropic|\bclaude\b|\bgemini\b|deepmind|\bgrok\b|\bxai\b|deepseek|\bqwen\b|mistral|\bllama\b|\bcopilot\b|hugging face|perplexity|superintelligence|machine learning|neural network|\bagentic\b|midjourney|\bsora\b/i,
  chips: /\bchips?\b|chipmak|semiconductor|\bnvidia\b|\bamd\b|\bintel\b|\btsmc\b|\basml\b|\bgpus?\b|\bcpus?\b|\btpus?\b|\bdram\b|\bhbm\b|\bnand\b|\bmicron\b|sk hynix|\bqualcomm\b|\bbroadcom\b|\bcerebras\b|\bgroq\b|data cent(er|re)s?|\bcoreweave\b|\bfoundry\b|\bwafers?\b|lithograph|supercomputer|\bryzen\b|\bgeforce\b|\brtx \d|\bepyc\b|\bxeon\b|\brisc-v\b|high.bandwidth memory|compute (capacity|cost|price|shortage)/i,
  security: /\bhack(ed|ers?|ing|s)?\b|cyber|ransomware|malware|data (breach|leak|theft)|\bbreach(ed|es)?\b|zero-?day|vulnerabilit|\bcve-\d|exploit|phishing|botnet|spyware|infostealer|backdoor|patch tuesday|\bddos\b|encryption|supply.chain attack|credential|\bcisa\b|threat actor|security (flaw|hole|bug|update|patch|researcher)/i,
  policy: /antitrust|\bftc\b|\bfcc\b|\bdoj\b|justice department|regulat|lawsuit|\bsues?\b|\bsued\b|\bsuing\b|\bcourts?\b|\bjudges?\b|supreme court|\btrial\b|settle(s|d|ment)|\bfined?\b|congress|senat(e|or)|lawmakers?|legislat|\bbill\b.*\b(ai|tech|privacy|kids|online)|white house|executive order|export (controls?|ban|curbs)|\btariffs?\b|\bprivacy\b|surveillance|\beu\b|european (union|commission)|digital markets act|\bgdpr\b|copyright|age verification|section 230|\bban(s|ned)?\b|flock|\bpatents?\b/i,
  bigtech: /\bapple\b|\bgoogle\b|alphabet\b|\bmicrosoft\b|\bamazon\b|\baws\b|\bmeta\b(?! description)|facebook|instagram|whatsapp|\btesla\b|\bspacex\b|\bmusk\b|zuckerberg|\bnadella\b|\bpichai\b|\btim cook\b|\bbezos\b|\btiktok\b|bytedance|\bnetflix\b|\boracle\b|\bsamsung\b/i,
  software: /\blinux\b|open.?source|\bgithub\b|\bkernel\b|programming|developers?\b|\bpython\b|\brust\b|javascript|typescript|\bapis?\b|\bwindows \d+|\bmacos\b|\bios \d|android \d|\bbrowsers?\b|\bchrome\b|\bfirefox\b|\bmozilla\b|\bdatabase\b|kubernetes|cloudflare|\bcloud (comput|servic|provid|outage|platform)|software|\bdebian\b|ubuntu|red hat|\bpostgres|outage|\bapps?\b/i,
  gadgets: /\biphones?\b|\bipads?\b|\bmacbooks?\b|apple watch|airpods|\bpixel \w+|\bgalaxy (s|z|watch|tab|ring|buds)|smartphones?|\bphones?\b|\blaptops?\b|headphones|earbuds|smart ?watch|smart glasses|\bheadset\b|vision pro|\bquest \d|\bconsoles?\b|playstation|\bxbox\b|nintendo|steam (deck|machine|frame)|\bcameras?\b|\btvs?\b|\bwearables?\b|\bfoldables?\b|\brobot vacuum|\be-?bikes?\b|\bdrones?\b/i,
  science: /\bnasa\b|\bspacex\b|\brockets?\b|satellites?|starlink|starship|\borbit|\bmoon\b|\bmars\b|telescope|astronom|asteroid|spacecraft|deep space|quantum|physic(s|ists?)|\bfusion\b|\bnuclear\b|reactors?|robot(s|ics|axis?)?\b|humanoid|\bwaymo\b|self-driving|autonomous|\bcrispr\b|biotech|\bgenom|neuro|\bbatter(y|ies)\b|climate|researchers?|scientists?|mathemati/i,
  startups: /\bstart-?ups?\b|\braises? \$|raised \$|\bseries [a-f]\b|\bseed (round|funding)|venture|\bvcs?\b|\bipos?\b|going public|valuation|acqui(re|res|red|sition|hire)|\bmerger\b|\bbuyout\b|unicorn|y combinator|funding round|layoffs?|laid off|lays off|\bjob cuts\b/i,
}

export function byteTags(text: string, desk?: StoryTag[]): StoryTag[] {
  const t = new Set<StoryTag>(desk ?? [])
  // A company's own announcement stays on the company desk: it is not breaking news or reporting on that company.
  if (t.has('company')) return [...t, ...(['ai', 'chips', 'security'] as const).filter((k) => BYTE_DESK_RE[k]!.test(text))]
  for (const [k, re] of Object.entries(BYTE_DESK_RE)) if (re!.test(text)) t.add(k as StoryTag)
  return [...t]
}

/** Shopping, puzzles, streaming guides, sweepstakes: what tech sites run beside the news. */
const JUNK = new RegExp(
  [
    // deals and buying guides
    '\\b(best|top|great|early|last.minute|holiday|christmas|new year.s?|black friday|cyber monday|prime day|boxing day|clearance|after.christmas)\\b.*\\b(deals?|sales?|gifts?|discounts?|savings)\\b',
    '\\bdeals?( of the (day|week)| roundup| alert|:)|^deals?\\b|gift (guide|ideas?|cards?)|stocking stuffer|\\bpromo codes?|\\bcoupons?|discount codes?|\\b(\\d+% off|\\$\\d[\\d,.]* off|save (up to )?\\$\\d|save \\d+%|lowest price|all-time low|record low price|price drop|on sale|half off|for (just|only) \\$\\d|drops? to \\$\\d|under \\$\\d+|now \\$\\d)',
    '^(the |our )?(\\d+ )?best .*\\b(20\\d\\d|we.ve tested|for every|for most|you can buy|to buy|right now|reviewed|tested|picks)\\b|\\bbuying guide\\b|\\bshould you buy\\b|\\bwhich .* should you\\b|\\b(vs\\.?|versus) .*\\bwhich\\b',
    // puzzles and entertainment
    '\\b(wordle|connections|strands|quordle|nyt mini|crossword|spelling bee|pips)\\b.*\\b(hints?|answers?|today|clues?)|\\b(hints?|answers?) (for|and answers?|today)\\b|\\bhoroscopes?\\b|\\bquiz\\b',
    'where to (watch|stream)|how to watch|what to watch|\\b(movies|shows|series|games) (to (watch|play|stream)|on (netflix|hulu|max|disney|prime|apple tv))|new on (netflix|hulu|disney)|\\bbox office\\b|\\btrailer\\b|season \\d+ (review|recap|episode|release)|\\bending explained\\b|\\bspoilers?\\b|\\brecap:',
    // how-tos and filler
    '^how to (?!.*\\b(hack|regulat|govern))|^\\d+ (tips|tricks|ways|things|apps|features|settings|reasons)\\b|\\btips and tricks\\b|\\bwallpapers?\\b|\\bgiveaway\\b|\\bsweepstakes\\b|\\bpodcast\\b.*\\b(episode|ep\\.? ?\\d)|\\bvergecast\\b|\\bnewsletter signup\\b|\\bsubscribe\\b',
    // advertising and stock tips
    '\\bsponsored\\b|\\bpartner content\\b|\\bpaid (post|program)\\b|\\bwebinar\\b|\\bwhitepaper\\b|\\bstocks? to (buy|watch|own)|\\b(buy|sell|hold) rating\\b|price target|better (ai )?stock|\\bmotley fool\\b|\\bshould (you|investors) buy\\b|is .* stock a buy|\\bmillionaire\\b|interview tip|side hustle|passive income|\\brecord lows?\\b|\\bprice prediction\\b|\\bstock forecast\\b|techcrunch (disrupt|all stage).*(ticket|pass|save|register|exhibit)|(ticket|pass|register|days? left).*techcrunch',
    // index pages that searches file as stories
    '^[-–|]|\\barchives?( [-–|].*)?$|\\bpage \\d+ of \\d+|^\\w+ \\+ \\w+$|^[\\w.&-]+( [\\w.&-]+)? \\([^)]+\\)$|speaker details|profile and biography|^industry views|in real time$|^the briefing by|market talk$|^the .{3,30} report: |^watch\\b|^(latest|all) .*\\bnews$|^page \\d|^(technology|tech|ai|business|science)( news)?$|\\bnews, (reviews|videos)|\\blatest news\\b.*\\b(photos|videos)|^author:|\\bstock price\\b.*\\bquote\\b',
  ].join('|'),
  'i',
)
/** Sport, celebrity and lifestyle items general outlets file next to technology. */
const OFFBEAT = /\b(nfl|nba|mlb|nhl|premier league|super bowl|quarterback|touchdowns?|playoffs?|red carpet|kardashian|taylor swift|recipes?|skincare|mattress(es)?|air fryers?|vacuum cleaners?|sheets for|pajamas|perfume|bourbon|sex toys?|vibrators?|protein powder|dating advice)\b/i

/** Has something to do with technology. Asked only of searches over general newsrooms. */
export const TECH_RE = new RegExp(`${[BYTE_DESK_RE.ai, BYTE_DESK_RE.chips, BYTE_DESK_RE.security, BYTE_DESK_RE.bigtech].map((r) => `(?:${r!.source})`).join('|')}|\\btech(nology)?\\b|software|\\binternet\\b|\\bonline (safety|platforms?)|social media|\\brobots?\\b|\\bsatellites?\\b|\\bquantum\\b|\\bsmartphones?\\b|\\bcrypto\\b|\\bstart-?ups?\\b`, 'i')

/** Outlets an open news search may bring in: newsrooms with editors, specialists, and the agencies themselves. */
const TRUSTED = new RegExp(
  `^(the )?(?:${[
    'ars technica', 'verge', 'wired', 'techcrunch', '404 media', 'register', 'engadget', 'mit technology review', 'technology review', 'ieee spectrum', 'platformer', 'information$', 'geekwire', 'rest of world', 'semafor', 'axios', 'politico', 'puck', 'the markup', 'markup', 'protocol', 'zdnet', 'cnet', 'pcmag', 'pc gamer', 'pcworld', 'tom.s hardware', 'anandtech', 'the next web', 'new stack', 'infoq', 'infoworld', 'computerworld', 'computer weekly', 'cio dive', 'cybersecurity dive', 'utility dive', 'data center (dynamics|knowledge)', 'datacenterdynamics', 'eetimes', 'ee times', 'digitimes', 'nikkei', 'trendforce', 'hpcwire', 'next platform', 'servethehome', 'phoronix', 'lwn',
    'krebs', 'bleepingcomputer', 'bleeping computer', 'record$', 'record from recorded future', 'the record', 'cyberscoop', 'securityweek', 'security week', 'dark reading', 'help net security', 'infosecurity', 'the hacker news', 'hacker news$', 'sc media', 'sc world', 'nextgov', 'fedscoop', 'defense one', 'statescoop', 'lawfare', 'cisa',
    'reuters', 'associated press', 'ap news', 'ap$', 'bloomberg', 'wall street journal', 'wsj', 'new york times', 'washington post', 'financial times', 'ft\\.com', 'economist', 'bbc', 'guardian', 'npr', 'pbs', 'cnbc', 'cnn', 'nbc news', 'abc news', 'cbs news', 'propublica', 'los angeles times', 'san francisco (chronicle|standard)', 'seattle times', 'boston globe', 'time$', 'time magazine', 'atlantic', 'new yorker', 'fortune', 'business insider', 'forbes australia', 'quartz', 'marketwatch', 'barron', 'nature', 'science( magazine)?$', 'scientific american', 'new scientist', 'space\\.com', 'spacenews', 'quanta', 'south china morning post', 'scmp', 'japan times', 'straits times', 'al jazeera', 'dw', 'france 24', 'le monde', 'euronews', 'der spiegel', 'irish times', 'globe and mail', 'cbc', 'abc \\(australia\\)', 'stat( news)?$', 'the hill', 'roll call', 'courthouse news', 'law360', 'mactech', '9to5', 'macrumors', 'android authority', 'windows central',
  ].join('|')})`,
  'i',
)
/** Never, whatever the search. */
const BAD_OUTLET = /motley fool|simply wall st|barchart|tradingview|seeking alpha|zacks|investing\.com|benzinga|marketbeat|stock ?titan|investorplace|tipranks|24\/7 wall|msn|yahoo|\baol\b|newswire|businesswire|business wire|accesswire|marketscreener|substack|medium$|linkedin|facebook|youtube|reddit|instagram|x\.com|tiktok|coin(desk|telegraph|gape)|crypto|bitcoin/i

const siteSearch = (src: Source) => /site(:|%3A)/i.test(src.feed?.url ?? '')
/** Searches over the whole web, where the outlet has to be checked. */
const openSearch = (src?: Source) => !!src && src.topic === 'byte' && !!src.agg && !siteSearch(src)
/** Newsrooms that cover everything, read by searching their site for tech words. */
const GENERAL = new Set(['b-wsj', 'b-ap', 'b-axios', 'b-cnbc', 'b-bloomberg', 'b-npr'])

/** A story The Byte should not show. The build asks again for kept stories, so a tighter rule cleans those too. */
export function byteJunk(s: Pick<Story, 'title' | 'dek' | 'outlet'>, src?: Source): boolean {
  if (s.title.trim().split(/\s+/).length < 3 && src?.kind !== 'gov') return true
  if (JUNK.test(s.title) || OFFBEAT.test(s.title) || BAD_OUTLET.test(s.outlet ?? '')) return true
  if (openSearch(src)) return !TRUSTED.test(s.outlet ?? '') || !TECH_RE.test(s.title)
  return !!src && GENERAL.has(src.id) && !TECH_RE.test(`${s.title} ${s.dek ?? ''}`)
}

/** Searches name some outlets by their home page's title. */
const outletFix = (o?: string) => o?.replace(/ - .*$/, '').replace(/\.com$/i, '').replace(/^WSJ$/, 'Wall Street Journal').replace(/^AP News$/, 'Associated Press').trim()
/** Feeds that fail are read through search, which also digs up pages from years ago. */
const MAX_AGE_DAYS = 21

/** One feed's stories, cleaned. `searched`: read through a news search, where headlines carry the site's name. */
export function byteStories(src: Source, list: Story[], searched = false): Story[] {
  return list
    .map((s) => ({
      ...s,
      // A search limited to one site returns that site's stories, under the name it has here.
      outlet: openSearch(src) ? outletFix(s.outlet) : undefined,
      title: (searched ? s.title.replace(/ [|–—-] (WIRED|The Verge|TechCrunch|Ars Technica|Reuters|AP News|Bloomberg|WSJ|The Guardian|Axios|The Economist|CNBC)$/i, '') : s.title).replace(/ \| CNN( \w+)?$/, '').replace(/\s+/g, ' ').trim(),
    }))
    .filter((s) => Date.now() - new Date(s.publishedAt).getTime() < MAX_AGE_DAYS * 864e5 && !byteJunk(s, src))
}
