// Feed adapters: turn raw RSS / Atom / Reddit JSON into Story objects.
// Pure string parsing (no DOM), so the same code runs in the iOS app, the
// browser and Node (scripts/snapshot-feeds.mjs).
import { byteJunk, byteStories, byteTags } from './byte-filter.ts'
import { isOpinionSource, opinionPieces } from './register-opinion.ts'
import { datedUrl, freshEditions, sheetStories } from './register-sheets.ts'
import type { Source, Story, StoryTag, Voice } from './types'
import { teamsIn } from './nba-teams.ts'

export type Fetcher = (url: string) => Promise<string>

// ---------- tiny XML helpers ----------
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', mdash: '—', ndash: '–', hellip: '…' }
export const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m)

const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'))
  return m ? decode(m[1]).trim() : ''
}
const attr = (xml: string, name: string, a: string) => xml.match(new RegExp(`<${name}[^>]*\\s${a}="([^"]*)"`, 'i'))?.[1] ?? ''

/** HTML → plain-text paragraphs. Drops scripts, embeds, figures and boilerplate. */
export function paragraphs(html: string): string[] {
  const clean = decode(html)
    .replace(/<(script|style|figure|iframe|blockquote class="twitter[^"]*"|aside)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
  const parts = clean.split(/<\/p>|<\/h[1-6]>|<\/li>|\n{2,}/i)
  return parts
    .map((p) => decode(p.replace(/<\/?(a|span|em|strong|b|i|u|sup|sub|abbr|time)\b[^>]*>/gi, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim())
    .filter((p) => p.length > 1 && !/^(the post .* appeared first on|read more|related:|follow .* on|subscribe)/i.test(p))
}

// ---------- classification ----------
const KNICKS = /knick|brunson|karl-anthony towns|anunoby|mikal bridges|josh hart|mcbride|tyler kolek|yabusele|dadiet|madison square garden/i
export const PLAYER_NAMES: Record<string, RegExp> = {
  brunson: /brunson/i, towns: /towns\b|\bkat\b/i, anunoby: /anunoby|\bog\b/i, bridges: /mikal|bridges/i, hart: /josh hart|\bhart\b/i,
  mcbride: /mcbride|deuce/i, shamet: /shamet/i, kolek: /kolek/i, clarkson: /clarkson/i, alvarado: /alvarado/i, drummond: /drummond/i,
  wiseman: /wiseman/i, knecht: /knecht/i, dadiet: /dadiet/i, diawara: /diawara/i,
}
/** Regex a league-wide feed is filtered by, if any. */
export const relevance = (src: Source) => (src.feed?.match ? new RegExp(src.feed.match, 'i') : src.feed?.knicksOnly ? KNICKS : null)

// UFC: bookings and fight talk are the "rumors"; pull-outs are the "injuries".
function ufcTags(text: string): StoryTag[] {
  const t: StoryTag[] = []
  if (/in talks|targeted|targeting|verbal|agreement|expected to (face|fight|meet)|booked|set to (face|fight|meet)|re-?booked|sources?:|per sources|deal for|callout|calls out|wants (a |to )?fight|next fight|contract|re-?signs|signs with|released|title shot|rematch|free agen/i.test(text)) t.push('rumor')
  if (/injur|withdraw|pulls? out|out of (ufc|the fight|his|her)|replace(s|d|ment)|medical suspension|surgery|torn|broken|scrapped|cancel+ed|off the card|miss(es|ed) weight|usada|drug test|suspend/i.test(text)) t.push('injury')
  if (/results?|recap|def\.|defeats|beats|knocks? out|\bko\b|tko|submits|submission|scorecard|decision|wins|retains|stuns|upset|post-fight|bonuses/i.test(text)) t.push('game')
  if (/breakdown|analysis|predictions?|picks|odds|betting|preview|film|technique|how |why |ranking|power rank/i.test(text)) t.push('analysis')
  if (/highlight|watch:|video|full fight|face-?off|weigh-?in|media day|press conference/i.test(text)) t.push('highlight')
  if (/press conference|media day|post-fight presser/i.test(text)) t.push('presser')
  return t
}

// Golf: tour moves and field news are the "rumors"; withdrawals are the "injuries".
function golfTags(text: string, gear?: boolean): StoryTag[] {
  const t: StoryTag[] = []
  if (/commits?|field (for|set)|joins?|leav(es|ing)|defect|signs? with|sources?:|per sources|in talks|reinstat|return(s|ing)? to|qualif|exempt|card|sponsor|captain|vice captain|picks?\b|liv (golf )?(deal|merger|bankrupt|liquidat)|merger|pif|framework/i.test(text)) t.push('rumor')
  if (/injur|withdr(aw|ew)|\bwd\b|surgery|back (issue|injury)|wrist|illness|disqualif|\bdq\b|suspend|out for the season|miss(es)? the cut/i.test(text)) t.push('injury')
  if (/wins?\b|won\b|victory|champion\b|takes (the )?lead|leads?\b|leaderboard|round \d|first round|second round|third round|final round|tee times|pairings|playoff|hole-in-one|ace\b|shoots|fires|cards? a|\d{2} to (lead|win)|results?/i.test(text)) t.push('game')
  if (/breakdown|analysis|predictions?|picks|odds|betting|preview|power rank|ranking|strokes gained|stats|how |why /i.test(text)) t.push('analysis')
  if (gear || GEAR_RE.test(text)) t.push('gear')
  if (/highlight|watch:|video|every shot/i.test(text)) t.push('highlight')
  if (/press conference|presser|interview|said|says/i.test(text)) t.push('presser')
  return t
}
// Baseball: hot stove moves are the "rumors"; the injured list is "injuries".
function baseballTags(text: string): StoryTag[] {
  const t: StoryTag[] = []
  if (/trade|rumou?r|target|interest(ed)? in|in talks|free agen|sign(s|ed|ing)?\b|agree(s|d)? to|contract|extension|deal\b|offer|waive|claim(s|ed)?|dfa|designated for|non-?tender|arbitration|rule 5|lockout|cba|hot stove|winter meetings|deadline|pursu|mystery team|finalist|posting|posted/i.test(text)) t.push('rumor')
  if (/injur|injured list|\bil\b|10-day|15-day|60-day|surgery|tommy john|ucl|oblique|hamstring|strain|sprain|fracture|torn|sidelined|rehab|setback|day-to-day|mri|scratched/i.test(text)) t.push('injury')
  if (/recap|takeaways|walk-?off|beat(s|en)?\b|top(s|ped)?\b|blank|shut ?out|sweep|split|rally|homer(s|ed)?\b|grand slam|fall to|loss to|win over|\bvs\.?|game \d|observations|series (win|loss)|clinch/i.test(text)) t.push('game')
  if (/film|breakdown|analysis|deep dive|numbers|stats|statcast|projection|why |how |prospect|ranking|grades?\b/i.test(text)) t.push('analysis')
  if (/highlight|watch:|video/i.test(text)) t.push('highlight')
  if (/press conference|presser|boone said|cashman said|media availability/i.test(text)) t.push('presser')
  return t
}
const GEAR_RE = /\b(driver|drivers|fairway woods?|hybrids?|irons|wedges?|putters?|golf balls?|shafts?|launch monitor|rangefinder|witb|what'?s in the bag|equipment|gear|club review|new clubs?|conforming list|prototype)\b/i

// Football (Royal Blue): signings, cuts and trades are the "rumors"; the injury report is the "injuries".
function nflTags(text: string): StoryTag[] {
  const t: StoryTag[] = []
  if (/\btrade[sd]?\b|rumou?r|free agen|\bsign(s|ed|ing)?\b|re-?sign|waive[sd]?|\bcut[s]?\b|releas(e|es|ed)|claim(s|ed)? off|practice squad|elevat|activat|extension|contract|interest(ed)? in|target|sources?:|per sources|in talks|hot seat|fired|hire[sd]?|interview(s|ed)? for|coordinator|draft pick|mock draft/i.test(text)) t.push('rumor')
  if (/injur|questionable|doubtful|\bruled out\b|out (for|vs|against|sunday)|\bIR\b|injured reserve|concussion|hamstring|ankle|knee|acl|mcl|shoulder|groin|limited|did not practice|\bdnp\b|week-to-week|day-to-day|pup\b|return(s|ing)? from|carted/i.test(text)) t.push('injury')
  if (/recap|takeaways|grades|observations|snap counts|\bbeat\b|beats|fall to|falls to|loss to|lose to|win over|wins?\b|victory|defeat|final score|game (thread|preview)|preview|prediction|keys to|what we learned|instant reaction|by the numbers/i.test(text)) t.push('game')
  if (/film|breakdown|analysis|all-22|deep dive|numbers|stats|pff|grade|why |how |ranking|power rank|playoff (picture|odds|scenarios)|draft order|mock draft/i.test(text)) t.push('analysis')
  if (/highlight|watch:|video|every (catch|sack|touchdown)|top plays|mic'?d up/i.test(text)) t.push('highlight')
  if (/press conference|presser|said|says|media availability|locker room/i.test(text)) t.push('presser')
  return t
}

// The Register: which desks a news story belongs on. A source's own desk always applies.
export const DESK_RE: Partial<Record<StoryTag, RegExp>> = {
  breaking: /\bbreaking\b|live updates|^live:|\blive:|just in\b|developing story/i,
  congress: /\bcongress(ional)?\b|\bsenate\b|\bsenators?\b|house (of representatives|speaker|republicans|democrats|gop|vote|votes|passes|passed|committee|floor|majority|minority|panel)|\bspeaker (johnson|of the house)|filibuster|appropriations|government shutdown|\bshutdown\b|lawmakers|\bcaucus\b|cloture|reconciliation bill|continuing resolution|\bndaa\b|\bbill (would|to|passes|passed|heads|clears)|\brep\. |\bsen\. |capitol hill/i,
  whitehouse: /white house|executive order|oval office|press secretary|president trump|trump (signs|signed|orders|ordered|administration|pardons|pardoned|vetoes|nominates|fires|fired|announces|threatens|says he)|\bvance\b|(trump|biden) administration|administration (official|says|plans|moves|will)|cabinet (secretary|meeting|pick)|\bpardons?\b/i,
  courts: /supreme court|\bscotus\b|\bjustices\b|federal (judge|court|jury|prosecutors?)|appeals court|circuit court|district court|\bjudge (rules|ruled|blocks|blocked|orders|ordered|dismiss|tosses|sides|halts|allows|rejects)|lawsuit|\bsues?\b|\bsued\b|indict|\bverdict|convicted|acquitted|sentenced|on trial|trial (of|begins|opens)|attorney general|justice department|\bdoj\b|prosecutors?\b|injunction|grand jury|court (rules|ruling|blocks|order|filing|upholds|strikes|hears|sides|rejects|allows)|plea deal|\bfbi\b/i,
  election: /\belections?\b|\bballots?\b|\bvoters?\b|\bpolls? (show|open|close|find)|\bpoll\b|polling|primary (election|race|challenge|voters|ballot|win|loss)|\bprimaries\b|runoff|candidate|campaign (trail|ad|rally|finance|manager|launch)|presidential campaign|re-?election|referendum|midterm|redistrict|gerrymander|electoral|exit poll|vote count|governor's race|mayoral race|senate race|house race/i,
  war: /(?<!trade |culture |price |bidding |turf |tariff )\bwars?\b|military|troops|missiles?\b|\bdrones?\b|airstrike|air strike|\bstrikes? (on|kill|hit|target)|shelling|ceasefire|cease-fire|\binvasion|front ?line|\bhamas\b|hezbollah|houthi|\bidf\b|\bnato\b|pentagon|defen[cs]e (secretary|minister|department|ministry)|artillery|insurgen|\brebels\b|militia|hostages?|bombard|warship|nuclear (talks|program|weapon|test)|armed forces|\bsoldiers?\b|\bbattlefield|counteroffensive/i,
  economy: /\beconom(y|ic|ies|ists?)\b|inflation|federal reserve|\bthe fed\b|interest rates?|rate (cut|hike)|jobs report|unemployment|\bgdp\b|tariffs?\b|trade (deal|war|talks)|stock market|\bstocks\b|wall street|recession|deficit|debt ceiling|treasury (yield|secretary|department)|(oil|gas|consumer|housing|food) prices|consumer (spending|confidence)|\bopec\b|markets (fall|rise|slide|rally|tumble|drop|surge)|\bs&p 500|\bdow\b|layoffs/i,
  tech: /\bcyber|\bhack(ed|ers?|ing)?\b|ransomware|\bai\b|artificial intelligence|\btech\b|tiktok|data breach|semiconductor|chip (maker|export|ban|curbs)|\bchips act|openai|surveillance|spyware|\bnvidia\b|big tech/i,
  testimony: /testif|testimony|(senate|house|committee|confirmation|congressional|oversight|impeachment) hearing|hearing (on|before|into)|deposition|subpoena|grilled|before (the )?(house|senate)|questioned by (lawmakers|senators)|whistleblower|inspector general/i,
}
const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?'
const ROUNDUP_RE = new RegExp(
  [
    // Named as one: "Latest news bulletin", "Ukraine war briefing:", "News Wrap:", "... : Morning Rundown"
    'news ?bulletin|\\bbulletin \\||\\bnews (?:brief|wrap|round-?up|digest|summary|in brief)\\b|\\bnewscast\\b|\\bdaily (?:briefing|digest|brief|round-?up|rundown)\\b|\\bwar briefing:|\\b(?:morning|evening|midday|nightly) (?:briefing|rundown|bulletin|digest|round-?up|edition|headlines)\\b|^(?:the )?(?:morning|evening|early edition|round-?up)\\s*:|(?:&|and) other (?:top|big) stories|\\by otras noticias\\b',
    // A show's or newsletter's dated edition: "12/22: CBS Evening News", "Meet the Press NOW — December 22", "Early Edition: December 22, 2026"
    '^\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?\\s*:',
    `^[^:|–—]{3,40}\\s*[:|–—]\\s*(?:\\w+day,? )?${MONTH} \\d{1,2}(?:st|nd|rd|th)?(?:,? 20\\d\\d)?(?:\\s*[|–—-]\\s*(?:morning|midday|afternoon|evening|night))?$`,
  ].join('|'),
  'i',
)
/** Recurring bulletins, briefings and dated show editions: they sum up the day's news, so they are never breaking news themselves. */
export const isRoundup = (title: string) => ROUNDUP_RE.test(title)
// Words that put a story on the World desk (places and institutions outside the U.S.).
export const WORLD_RE = /\b(ukrain|russia|kremlin|putin|zelensk|kyiv|moscow|israel|gaza|west bank|palestin|iran\b|iranian|tehran|iraq|syria|lebanon|yemen|saudi|qatar|egypt|t[uü]rkiye|erdogan|ankara|china\b|chinese|beijing|xi jinping|taiwan|japan|korea|pyongyang|india\b|indian (government|prime|army|navy|court)|new delhi|pakistan|afghan|bangladesh|myanmar|philippines|vietnam|indonesia|australia|europe|european union|eu\b|brussels|britain|british|uk\b|london|starmer|france|french|paris\b|macron|germany|german\b|berlin|italy|spain|poland|hungary|nato|united nations|u\.n\.|un (security council|general assembly|chief|agency)|sudan|congo|ethiopia|somalia|nigeria|sahel|mali\b|niger\b|kenya|south africa|libya|mexico\b|mexican|canada|canadian|venezuela|colombia|brazil|argentina|cuba\b|cuban|haiti|greenland|panama|sanctions|diplomat|embassy|summit|foreign minister|prime minister)/i
/** Sports, celebrity and lifestyle items that general feeds and newsroom accounts mix in. */
export const OFFBEAT_RE = /\b(nfl|nba|mlb|nhl|ncaa|wnba|slalom|cricket|test match|wickets?|innings|the ashes|grand prix|formula (1|one)|tennis|wimbledon|rugby|soccer|football|basketball|baseball|hockey|la liga|serie a|bundesliga|europa league|fifa|world cup|golf(er)?|marathon|kate middleton|super bowl|touchdowns?|quarterback|world series|premier league|champions league|grand slam|pga tour|ufc|box score|halftime|head coach|draft pick|college football|march madness|scoring pass|wild.card game|top 25|heisman|recipes?|horoscope|wordle|crossword|box office|red carpet|grammys|oscars|academy awards|emmys|golden globes|taylor swift|kardashian|best (gifts|deals)|gift guide|what to watch|streaming this|photos of the (day|week)|week in pictures)\b/i
/** True for a story or post that belongs in a sports or lifestyle section, not a news monitor. */
/** Google News sometimes lists a social network as the "outlet": those are posts, not reporting. */
export const socialOutlet = (outlet?: string) => /^(facebook|instagram|x\.com|twitter|youtube|tiktok|threads|linkedin|reddit|pinterest|msn)\b/i.test(outlet ?? '')
export const offbeat = (text: string, tags: string[] = []) => OFFBEAT_RE.test(text) && !tags.some((t) => t === 'congress' || t === 'whitehouse' || t === 'courts' || t === 'election' || t === 'war')
function registerTags(text: string, desk?: StoryTag[]): StoryTag[] {
  const t = new Set<StoryTag>(desk ?? [])
  for (const [k, re] of Object.entries(DESK_RE)) if (re!.test(text)) t.add(k as StoryTag)
  if (WORLD_RE.test(text)) t.add('world')
  // A story about another country's courts, vote or economy is World news, not the U.S. desk.
  if (t.has('congress') || t.has('whitehouse') || t.has('courts') || (t.has('election') && !t.has('world'))) t.add('us')
  return [...t]
}

// Currents: the electricity industry's desks.
export const CURRENTS_DESK_RE: Partial<Record<StoryTag, RegExp>> = {
  // changes to the wholesale market rules: rulemakings, orders, tariff filings and the stakeholder votes that precede them
  rules: /rulemaking|\bnopr\b|proposed rule|final rule|order (no\.? )?\d{3,4}\b|tariff (revision|change|filing|amendment)|\btariff\b.*\bferc\b|\bferc\b.*\b(approv|reject|accept|order|rehearing|rule|direct|propos|compliance)|compliance filing|rehearing|show.cause|section 20[56]|market (rule|design|reform)|rule change|capacity market (reform|redesign|rule)|price (cap|collar) (extension|proposal)|stakeholders? (vote|approv|endors)|members committee|markets and reliability committee|board of (managers|directors|governors) (approv|vot)/i,
  ferc: /\bferc\b|federal energy regulatory|\bdocket\b|\bcommissioners?\b.*\b(energy|power)|order (no\.? )?\d{3,4}\b|rulemaking|show.cause/i,
  rto: /\b(pjm|miso|ercot|caiso|california iso|nyiso|iso.?ne|iso new england|spp|southwest power pool|rto|iso)\b|grid operator|independent system operator|regional transmission organization/i,
  markets: /capacity (auction|market|price)|base residual auction|\bbra\b|resource adequacy|wholesale (power|electricity|market|price)|power prices|electricity prices|\blmps?\b|day.ahead market|real.time market|price (spike|cap|collar)|energy market|ancillary|edam|markets\+|market design|auction results/i,
  reliability: /reliab|\bnerc\b|blackout|outages?\b|rolling|load shed|energy emergency|\beea\b|conservation (appeal|alert)|grid (alert|emergency|stress|strain)|winter storm|heat wave|cold snap|extreme (heat|cold)|\b202\(c\)|emergency order|reserve shortage|max gen|flex alert|tight (supply|conditions)/i,
  transmission: /transmission|interconnect|high.voltage|\bhvdc\b|power lines?\b|substation|transmission planning|order (no\.? )?1920|order (no\.? )?2023|queue|interregional|siting|grid.enhancing|reconductor/i,
  planning: /transmission planning|integrated resource plan|\birp\b|planning region|\bmtep\b|\brtep\b|long.range|load forecast|sertp|northerngrid|westconnect|westtec|\bfrcc\b|scrtp|order (no\.? )?1920|regional plan|portfolio/i,
  loads: /data cent|large load|hyperscal|\bai\b.*(power|grid|electric)|co.locat|load growth|electricity demand|crypto min|behind.the.meter/i,
  gas: /natural gas|\blng\b|pipeline|gas.electric|gas prices|henry hub|gas supply|fuel (supply|security)/i,
  policy: /\bdoe\b|department of energy|\bepa\b|congress|senate|house (bill|committee)|legislat|state (regulators|commission)|public (utility|service) commission|\bpuc\b|\bpsc\b|rate case|ratepayers?|tax credits?|permitting|executive order|white house/i,
  brattle: /\bbrattle\b/i,
  // the Bipartisan American Affordability and Jobs Act of 2026: permitting, transmission planning, FERC's new duties
  baaja: /\bbaaja\b|bipartisan american affordability and jobs|\bgridmas\b/i,
}
// A news story that carries one of these voices, by its headline: "...reduces utility risks: ICF".
const CUR_VOICE_RE: [Voice, RegExp][] = [
  ['monitor', /market monitor|monitoring analytics|potomac economics|\b(imm|mmu)\b|(grid|pjm|energy|power) watchdog/i],
  ['advocate', /(consumer|ratepayer|public|utility) advocates?\b|consumers?.? counsel|people.s counsel|rate counsel|citizens utility board|\bcub\b|\bnasuca\b/i],
  ['state', /\bopsi\b|\boms\b|nescoe|necpuc|naruc|regional state committee|(pjm|miso|spp) states\b|states (file|ask|urge|seek|press)|governors (file|ask|urge|seek|press|challenge)|state regulators/i],
  ['consult', /(:|–|—) ?(icf|brattle|e3|grid strategies|synapse|gridlab|mckinsey|deloitte)( (report|study|analysis))?\s*$|\b(icf|brattle|grid strategies|synapse|gridlab|mckinsey) (says?|finds?|report|study|estimates?|projects?|forecasts?)\b/i],
  ['street', /(:|–|—) ?(goldman sachs|morgan stanley|jefferies|bofa|wells fargo|barclays|jpmorgan|evercore|guggenheim|clearview|moody.s|fitch|s&p global ratings|wood mackenzie|enverus|bnef|bloombergnef|rystad|aurora energy)( (says?|report|analysis))?\s*$|\b(goldman sachs|morgan stanley|jefferies|bofa|wells fargo|barclays|jpmorgan|evercore|guggenheim|clearview|moody.s|fitch|s&p global ratings|wood mackenzie|enverus|bnef|bloombergnef|rystad|aurora energy|analysts?) (says?|sees?|expects?|forecasts?|warns?|estimates?|finds?|calls?|projects?|flags?)\b/i],
]
export const curVoice = (title: string): Voice | undefined => CUR_VOICE_RE.find(([, re]) => re.test(title))?.[0]
// Currents: keep power stories only. "MISO" and "Brattle" both have lives outside the grid.
const CUR_OFF_RE = /brattleboro|brattle (street|theat|square|book)|miso (soup|paste|ramen|glaze|butter|flavou?r|salmon|cod|dressing)|tsukemen|recipe|crimea|occupied|ukrain|gaza|your phone battery/i
const CUR_POWER_RE = /\b(power|grid|electric|electricity|energy|utilit|ferc|nerc|transmission|megawatt|gigawatt|mw|gw|load|data cent|blackout|outage|nuclear|reactor|natural gas|solar|wind|batter|storage|interconnect|capacity|rto|iso|pjm|ercot|caiso|nyiso|spp|kwh|ratepayer|rate case|substation|reliab|generat|baaja)/i
/** Investor tip sheets: stock picks and price charts, not industry news. */
const CUR_STOCK_RE = /stocks? to (buy|watch|own|sell)|\((nasdaq|nyse|tsx)[:\s]|\([A-Z]{2,5}\) (gets|stock|shares)|price target|futures price history|\b(buy|sell) rating|shares (jump|soar|slide|surge|plunge|rall)|motley fool|simply wall st|barchart|is it (too late|time) to buy|massive power deal:/i
/**
 * Currents takes news two ways. Named outlets (their own feeds, or a search limited to their site) are
 * trusted as chosen. Keyword searches across the whole web ("ERCOT grid", "capacity market") are not:
 * they return local TV, stock tips, car reviews and anything else that uses the word. From those
 * searches only the outlets below are kept: the energy trade press, national and wire desks that cover
 * power, statehouse newsrooms in the RTO states, the operators and regulators themselves, and the firms
 * and institutes that analyze the markets.
 */
const CUR_TRUSTED = new RegExp(
  `\\b(?:${[
    // energy trade press
    'utility dive', 'rto insider', 'e&e news', 'eenews', 'politico', 'power magazine', 'powermag', 'power engineering', 't&d world', 'td world', 'tdworld', 'hart energy', 's&p global', 'platts', 'argus media', 'wood mackenzie', 'energy news network', 'renewable energy world', 'utility week', 'transmission hub', 'daily energy insider', 'public power', 'american public power', 'nreca', 'data center dynamics', 'datacenterdynamics', 'data center frontier', 'ieee spectrum', 'power grid international', 'power-grid', 'factor this', 'smart energy decisions', 'energywire', 'world nuclear news', 'ans nuclear newswire', 'nuclear newswire', 'natural gas intelligence', 'rbn energy',
    // national, wire and business desks
    'reuters', 'bloomberg', 'associated press', 'ap news', 'apnews', 'wall street journal', 'wsj', 'new york times', 'nytimes', 'washington post', 'financial times', 'ft\\.com', 'axios', 'cnbc', 'npr', 'the hill', 'semafor', 'propublica', 'the economist', 'marketplace', 'fortune', 'barron', 'the verge', 'mit technology review', 'pbs', 'cnn', 'nbc news', 'abc news', 'cbs news', 'usa today', 'the guardian', 'the atlantic', 'vox', 
    // statehouse and metro newsrooms in the market states
    'texas tribune', 'houston chronicle', 'dallas morning news', 'austin american', 'san antonio express', 'texas standard', 'kut', 'los angeles times', 'calmatters', 'san francisco chronicle', 'sacramento bee', 'boston globe', 'commonwealth beacon', 'wbur', 'ct mirror', 'vtdigger', 'maine monitor', 'new hampshire bulletin', 'rhode island current', 'times union', 'gothamist', 'city & state', 'the city', 'newsday', 'spotlight pa', 'philadelphia inquirer', 'whyy', 'pennsylvania capital-star', 'penn capital-star', 'state impact', 'stateimpact', 'nj spotlight', 'new jersey monitor', 'nj\\.com', 'maryland matters', 'baltimore banner', 'baltimore sun', 'virginia mercury', 'cardinal news', 'richmond times', 'ohio capital journal', 'cleveland\\.com', 'columbus dispatch', 'chicago tribune', "crain's", 'capitol news illinois', 'michigan advance', 'bridge michigan', 'detroit (free press|news)', 'indiana capital chronicle', 'minnesota reformer', 'star tribune', 'minnpost', 'wisconsin examiner', 'iowa capital dispatch', 'missouri independent', 'kansas reflector', 'nebraska examiner', 'oklahoma voice', 'the oklahoman', 'arkansas advocate', 'louisiana illuminator', 'mississippi today', 'north dakota monitor', 'south dakota searchlight', 'kentucky lantern', 'west virginia watch', 'delaware (online|public)', 'dcist', 'states newsroom', 'stateline',
    // operators, regulators and public agencies
    'pjm', 'miso', 'midcontinent', 'ercot', 'caiso', 'california iso', 'nyiso', 'iso new england', 'iso newswire', 'iso-ne', 'southwest power pool', 'spp\\.org', 'ferc', 'nerc', 'eia', 'energy information administration', 'department of energy', 'energy\\.gov', 'doe', 'nrc', 'federal register', 'public utility commission', 'public service commission', 'bonneville', 'tennessee valley authority', 'tva',
    // firms, institutes and market monitors
    'brattle', 'monitoring analytics', 'potomac economics', 'grid strategies', 'rmi', 'rocky mountain institute', 'resources for the future', 'energy institute at haas', 'harvard', 'columbia', 'princeton', 'r street', 'niskanen', 'brookings', 'lawrence berkeley', 'lbnl', 'nrel', 'epri', 'esig', 'aces', 'advanced energy united', 'epsa', 'electric power supply association', 'edison electric', 'american clean power', 'seia', 'jd supra', 'jdsupra', 'troutman', 'morgan lewis', 'akin', 'covington', 'latham', 'van ness feldman', 'bracewell', 'mcguirewoods', 'k&l gates', 'national law review', 'law360', 'holland & knight', 'steptoe', 'jenner & block', 'orrick', 'white & case', 'morrison foerster', 'vinson & elkins', 'velaw', 'ballard spahr', 'mayer brown', 'sidley', 'perkins coie', 'hunton', 'stoel rives', 'lexology', 'bipartisan policy center', 'council on foreign relations', 'engineering news-record',
    // analysts and market data houses
    'grid status', 'enverus', 'icf', 'aurora energy research', 'ascend analytics', 'yes energy', 'capstone dc', 'clearview energy', 'goldman sachs', 'morgan stanley', 'moody', 'fitch ratings',
  ].join('|')})\\b`,
  'i',
)
/** Never, whatever the search: tip sheets, price-history pages, listings, entertainment and car pages. */
const CUR_BAD_OUTLET = /motley fool|simply wall st|barchart|tradingview|onebullex|seeking alpha|zacks|investing\.com|benzinga|marketbeat|stock ?titan|insider monkey|investorplace|tipranks|yahoo finance|msn|imdb|motor1|car and driver|autoblog|altcoin|coin(desk|telegraph|geek)|crypto|bitcoin|globenewswire|pr newswire|prnewswire|business wire|businesswire|accesswire|openpr|einpresswire|newswire\.com|marketscreener|morningstar|nasdaq|thestreet|kalkine|finviz|stocktwits|quiver quant/i
const CUR_BAD_TITLE = /spoilers?\b|horoscope|\betf\b (overview|holdings)|futures price|price history|blackout (edition|package|trim|wheels|curtains|dates?|tattoo)|\b(nfl|nba|mlb|nhl) blackout|tv blackout|power rankings|power play|powerball|wind chill|solar eclipse|stock (forecast|analysis|price)|\(?(nasdaq|nyse|otc)[:\s]|dividend|earnings (call|preview|beat|miss)|analyst (upgrade|downgrade|rating)|opinion: blackout of/i
/** Currents' searches across the whole web: everything they find must come from a trusted outlet. */
const curOpenSearch = (src?: Source) => !!src && src.topic === 'currents' && !!src.agg && !/site(:|%3A)/i.test(src.feed?.url ?? '') && !src.desk?.includes('brattle')
/** A story Currents should not show. */
export function currentsLowQuality(s: Pick<Story, 'title' | 'outlet'>, src?: Source): boolean {
  if (CUR_BAD_OUTLET.test(s.outlet ?? '') || CUR_BAD_TITLE.test(s.title) || socialOutlet(s.outlet)) return true
  return curOpenSearch(src) && !CUR_TRUSTED.test(s.outlet ?? '')
}

// What a firm's or research house's site lists beside its notes: people, events, hiring, deals it advised on, products.
const CUR_PAGE = /\b(webinar|podcast|video|episode|ep\.\d+|log ?in|registration|methodology|benchmarks|careers?|intern|live demo|advises|promotions?|joins|to speak|speaker|presents cle|top lawyers|special invitation|summit|seminar|energy gang|energy pulse|job|to host auction|most read|take action|new weather feature|homebuilding|housing)\b|\b(services|investigations) for\b|\b(solutions?|platform|conference|highlights|customer adoption|hourly)$| - E3$|^(draft|smart operations)\b|^(solutions|enverus for|data & analytics|summaries \||sunshine notice|notational order|federal energy regulatory commission$|\d+\/\d+\/\d+|year in review)|\| (monitor|contact|alerts)\b|^\d+ FERC ¶|[$] ?\d+ million (loan|debt)/i
// JD Supra's and Lexology's author pages: "Jennifer Brough on Permits".
const CUR_AUTHOR_PAGE = /^[A-Z][a-z]+ (?:[A-Z]\. ?){0,2}[A-Z][\w'-]+ on [A-Z]|- Experts$/
/** Places outside the U.S. power markets. */
export const CUR_ABROAD = /\b(india|indian|europe(an)?|eu|uk|u\.k\.|gb|britain|british|german[ys]?|france|french|dutch|netherlands|ital(y|ian)|spain|spanish|poland|swiss|austria|ireland|nordic|sweden|norway|t[uü]rkiye|australia|nsw|new zealand|china|chinese|japan|korea|taiwan|asia|philippines|vietnam|indonesia|pakistan|africa|saudi|uae|cuba|colombia|brazil|chile|argentina|mexico|venezuela|canad\w*|world cup)\b/i
/** News search over one publisher's own site: every story is that publisher's, under the name it has here. */
const curOneSite = (src: Source) => !!src.agg && (decodeURIComponent(src.feed?.url ?? '').match(/site:/g) ?? []).length === 1 && !src.desk?.includes('brattle')
/** Old posts that a news search still lists. */
const CUR_MAX_AGE = 120 * 864e5
/** Site pages that state groups, advocates and monitors file next to their releases. */
const CUR_OFFICE_PAGE = /\b(monthly|annual|public|board|committee|kickoff|joint) (meeting|forum)|hold a meeting|meeting (series|summary)|symposium|\bagenda\b|\b(work group response|notice of annual|org(anization)? chart|charter|manual|template|flyer|staffing|staff directory|supervisory|position:|career|open positions|press information|press releases|untitled|document title|pptxgenjs|submission window|event|calendar|directory|users? group|bpm|market participant|settlement|year in review|page \d+ of|live stream|radioactive|hlrwc|request for proposals|orientation|honors|foundations of|know your rights|fellowship|utilities 101|past-due|division of corporation|customer resources|for utilities$|^transmission planning and development$|enverus one|audit|effective date|library \||protected:|category:|about)\b|^(organization of|energy data in sync)|, inc\.?$/i
/** Grid Status's page for one pricing node: "TYRONEN 46 KV HULOGGSP". */
const CUR_NODE_PAGE = /^(?=.*[\d_])[A-Z0-9_ .|/-]+$/
/** Advocates work on phones, water and gas too. */
const CUR_OTHER_UTILITY = /landline|broadband|copper|cell phone|telephone|\bat&t|verizon|frontier|wireless|telecom|lifeline|\bwater\b|\bwc \d|\bfcc\b|ex parte|gas (rates?|compan|utilit|distribution|market|bill|price)|(peoples|columbia|ohio|nicor|natural) gas|streetlight/i
const CUR_VOICE_WORDS = /\b(congestion|state of the market|markets?|rates?|bills?|affordab\w*|auction|curtail\w*|regulat\w*|commission|wind|batteries|hedge)\b/i
/** A search result's headline made readable: firm suffixes off, press-release boilerplate off, unnamed filings named. */
function curTitle(s: Story): string {
  const who = (s.outlet ?? '').replace(/ \(.*\)$/, '')
  if (/UNITED STATES OF AMERICA\b.*\bBEFORE THE/i.test(s.title) && who) {
    const iso = s.title.match(/PJM|Midcontinent|New England|Southwest Power Pool|New York Independent|California Independent/i)?.[0]
    return `FERC filing by ${who}${iso ? ` in a ${iso === 'Midcontinent' ? 'MISO' : iso === 'Southwest Power Pool' ? 'SPP' : iso} case` : ''}, ${new Date(s.publishedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })}`
  }
  const cut = /^FOR IMMEDIATE RELEASE/.test(s.title)
  return s.title
    .replace(/ [–|-] Power & Pipes$| \| Alerts and Articles.*$| \| Insights$/, '')
    .replace(/^FOR IMMEDIATE RELEASE.*?\((?:c|w)\),? (?:\S+@\S+ )?(?=[A-Z])/, '')
    .replace(/^OCC-|\.pdf$/g, '')
    // search cuts a long release off mid-word
    .replace(/ \S{1,2}$/, (m) => (cut ? '…' : m))
    .replace(/^[A-Z ]+$/, (m) => m[0] + m.slice(1).toLowerCase())
    .trim()
}
const OWN_WORK: Record<string, RegExp> = { 'c-institutes': /r street|bipartisan|rmi|resources for/i, 'c-advocates': /counsel|advocate|nasuca|delaware/i }
function currentsStories(src: Source, list: Story[]): Story[] {
  const one = curOneSite(src) || src.id === 'c-gridstatus'
  // Notes and releases found by search: a real headline about U.S. power, not a page of the site.
  const picky = (src.agg === 'gnews' && (src.kind === 'blog' || src.kind === 'gov')) || src.feed?.type === 'page' || src.id === 'c-cub'
  // Monitors and state groups write about nothing but power.
  const always = picky && (src.voice === 'monitor' || src.voice === 'state')
  const keep = (text: string) => always || currentsKeep(text, src.desk) || (!!src.voice && picky && CUR_VOICE_WORDS.test(text))
  const seen = new Set<string>()
  return list
    // Job boards, and the press coverage some institutes repost as their own.
    .filter((s) => !/career/i.test(s.outlet ?? '') && (!OWN_WORK[src.id] || OWN_WORK[src.id].test(s.outlet ?? '')))
    .map((s) => ({ ...s, title: curTitle(s), outlet: one ? undefined : s.outlet?.replace(/ \(.*\)$|,? (LLP|Inc\.)$/g, '').replace(/^CT\.GOV.*/, 'Connecticut Consumer Counsel').replace(/^turn\.org$/, 'TURN').replace(/^Maine\.gov$/, 'Maine Public Advocate').replace(/^Office of the People's Counsel$/, "DC People's Counsel") }))
    .filter((s) => !currentsLowQuality(s, src) && keep(`${s.title} ${s.dek ?? ''}`))
    .filter((s) => Date.now() - new Date(s.publishedAt).getTime() < CUR_MAX_AGE)
    .filter((s) => !(src.kind === 'blog' && CUR_AUTHOR_PAGE.test(s.title)))
    .filter((s) => !picky || (s.title.split(/\s+/).length >= 4 && !CUR_PAGE.test(s.title) && !CUR_ABROAD.test(s.title) && !/^FOR IMMEDIATE/.test(s.title)))
    .filter((s) => !(picky && src.voice && src.voice !== 'law') || (!CUR_OFFICE_PAGE.test(s.title) && !CUR_NODE_PAGE.test(s.title) && !CUR_OTHER_UTILITY.test(s.title)))
    // Search lists some pages twice.
    .filter((s) => !picky || (!seen.has(s.title) && !!seen.add(s.title)))
    // The searches for coverage of analysts, monitors, advocates and state groups keep the stories about them.
    .filter((s) => !(src.voice && src.kind === 'news') || curVoice(s.title) === src.voice)
}

function currentsKeep(text: string, desk?: StoryTag[]): boolean {
  if (CUR_OFF_RE.test(text)) return false
  if (CUR_STOCK_RE.test(text)) return false
  // Brattle's own desk covers its economics and litigation work too.
  if (desk?.includes('brattle')) return true
  return CUR_POWER_RE.test(text)
}

function currentsTags(text: string, desk?: StoryTag[]): StoryTag[] {
  const t = new Set<StoryTag>(desk ?? [])
  for (const [k, re] of Object.entries(CURRENTS_DESK_RE)) if (re!.test(text)) t.add(k as StoryTag)
  // "Brattle" in a headline about the street or the theatre is not the firm
  if (t.has('brattle') && /brattle (street|theat|square)|brattleboro/i.test(text) && !(desk ?? []).includes('brattle')) t.delete('brattle')
  return [...t]
}

function tagsFor(text: string, topic?: Source['topic'], gear?: boolean, desk?: StoryTag[]): StoryTag[] {
  if (topic === 'register') return registerTags(text, desk)
  if (topic === 'currents') return currentsTags(text, desk)
  if (topic === 'byte') return byteTags(text, desk)
  if (topic === 'strip') return []
  if (topic === 'ufc') return ufcTags(text)
  if (topic === 'giants' || topic === 'snap') return nflTags(text)
  if (topic === 'golf') return golfTags(text, gear)
  if (topic === 'nyy') return baseballTags(text)
  const t: StoryTag[] = []
  if (/trade|rumou?r|target|interest|deadline|free agen|sign(s|ed|ing)? |extension/i.test(text)) t.push('rumor')
  if (/injur|ankle|knee|hamstring|out for|questionable|day-to-day|sidelined|return(s)? from/i.test(text)) t.push('injury')
  if (/recap|takeaways|grades|beat|fall to|win over|loss to|vs\.?|game thread|preview|observations/i.test(text)) t.push('game')
  if (/film|breakdown|analysis|deep dive|numbers|stats|why |how /i.test(text)) t.push('analysis')
  if (/highlight|watch:|video/i.test(text)) t.push('highlight')
  return t
}
const playersIn = (text: string) => Object.entries(PLAYER_NAMES).filter(([, re]) => re.test(text)).map(([id]) => id)
const hash = (s: string) => {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0
  return (h >>> 0).toString(36)
}

// ---------- parsers ----------
export function parseRss(src: Source, xml: string): Story[] {
  const items = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? []
  const out: Story[] = []
  for (const it of items) {
    let title = tag(it, 'title').replace(/<[^>]+>/g, '')
    let link = tag(it, 'link') || attr(it, 'link', 'href') || src.url
    // Bing News wraps the publisher's address in a redirect: unwrap it.
    const wrapped = link.match(/[?&]url=([^&]+)/)
    if (src.agg === 'bing' && wrapped) link = decodeURIComponent(wrapped[1])
    const date = tag(it, 'pubDate') || tag(it, 'published') || tag(it, 'updated') || tag(it, 'dc:date')
    const author = tag(it, 'dc:creator') || tag(tag(it, 'author') ? it : '', 'name') || tag(it, 'author').replace(/<[^>]+>/g, '')
    const full = tag(it, 'content:encoded') || tag(it, 'content')
    const desc = tag(it, 'description') || tag(it, 'summary')
    let outlet: string | undefined
    if (src.agg === 'gnews') {
      outlet = tag(it, 'source')
      if (outlet && title.endsWith(` - ${outlet}`)) title = title.slice(0, -(outlet.length + 3))
    }
    if (src.agg === 'bing') {
      outlet = tag(it, 'News:Source') || undefined
      try {
        outlet ??= new URL(link).hostname.replace(/^www\./, '')
      } catch {
        /* keep undefined */
      }
    }
    const body = src.agg === 'gnews' ? [] : paragraphs(full || desc)
    const dek = src.agg === 'gnews' ? undefined : (paragraphs(desc)[0] ?? body[0] ?? '').slice(0, 220) || undefined
    const text = `${title} ${dek ?? ''} ${body.slice(0, 4).join(' ')}`
    const cats = (it.match(/<category[^>]*>[\s\S]*?<\/category>/gi) ?? []).map((c) => decode(c.replace(/<[^>]+>/g, ''))).join(' ')
    if (src.agg === 'gnews' && NOT_A_STORY.test(title)) continue
    const only = relevance(src)
    if (only && !only.test(`${title} ${dek ?? ''} ${cats}`)) continue
    const words = body.join(' ').split(/\s+/).length
    const isFull = !!full && words > 120
    out.push({
      id: `${src.id}-${hash(link + title)}`,
      sourceId: src.id,
      title,
      dek: dek && dek !== title ? dek : undefined,
      author: author || undefined,
      url: link,
      publishedAt: new Date(date || Date.now()).toISOString(),
      tags: tagsFor(text, src.topic, src.gear, src.desk).filter((t) => t !== 'breaking' || !isRoundup(title)),
      players: src.topic ? [] : playersIn(text),
      minutes: isFull ? Math.max(1, Math.round(words / 230)) : undefined,
      body: body.length ? body : undefined,
      full: isFull,
      outlet,
      hot: isFull ? 75 : src.agg === 'gnews' ? 45 : src.agg === 'bing' ? 48 : 58,
    })
  }
  return out
}

/** What news search lists of a site besides its stories: pictures by file name, author, topic and page-number listings, game pages, blanks. */
const NOT_A_STORY = /^\s*(-|$)|^(author name:|page \d+\b)|^\S*[_-]\S*$|^title: all articles|news, rumou?rs (&|and) analysis|sports news (&|and) analysis|\bMLB game summary\b|^day: \w+ \d+, 20\d\d$/i

/** A page that lists documents by date: table rows with a date cell, or entries that open with 2026-11-30.
 *  An entry whose date can't be read is left out. */
export function parsePage(src: Source, html: string): Story[] {
  const text = (h: string) => decode(h.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
  const page = html.replace(/<(script|style|head)[\s>][\s\S]*?<\/\1>/gi, '')
  const found: { day: string; title: string; href?: string }[] = []
  for (const [row] of page.matchAll(/<tr[\s>](?:(?!<tr[\s>])[\s\S])*?<\/tr>/gi)) {
    const cells = (row.match(/<td[\s>][\s\S]*?<\/td>/gi) ?? []).map(text)
    const d = cells.map((c) => c.match(/^(\d{1,2})\/(\d{1,2})\/(20\d\d)$/)).find(Boolean)
    if (d) found.push({ day: `${d[3]}-${d[1].padStart(2, '0')}-${d[2].padStart(2, '0')}`, title: cells.reduce((a, b) => (b.length > a.length ? b : a), ''), href: attr(row, 'a', 'href') })
  }
  if (!found.length) {
    // Only dates in the page's text, not those inside a link's address. Each stretch of text is
    // read once: a pattern that looks back to the last tag from every letter takes minutes on a
    // page with a picture written into it.
    const marks: { day: string; at: number }[] = []
    for (const run of page.matchAll(/>([^<]+)/g)) for (const d of run[1].matchAll(/\b20\d\d-[01]\d-[0-3]\d\b/g)) marks.push({ day: d[0], at: run.index + 1 + d.index })
    marks.forEach((m, i) => {
      const entry = page.slice(m.at + 10, Math.min(marks[i + 1]?.at ?? Infinity, m.at + 1500))
      found.push({ day: m.day, title: text(entry.replace(/<[^>]*$/, '')).replace(/^[\s·|–-]+/, ''), href: attr(entry, 'a', 'href') })
    })
  }
  return found
    .filter((f) => f.title.length > 12 && !Number.isNaN(Date.parse(f.day)) && !/honoring/i.test(f.title))
    .map((f) => {
      const title = `${src.short}: ${f.title.length > 150 ? `${f.title.slice(0, 147).replace(/\s+\S*$/, '')}…` : f.title}`
      let url = src.url
      try {
        if (f.href && !/^(#|mailto|javascript)/i.test(f.href)) url = new URL(decode(f.href), src.feed!.url).href
      } catch {
        /* the page itself */
      }
      return { id: `${src.id}-${hash(url + f.title)}`, sourceId: src.id, title, url, publishedAt: `${f.day}T17:00:00.000Z`, tags: tagsFor(title, src.topic, src.gear, src.desk), players: [], hot: 50 }
    })
}

interface RedditPost { id: string; title: string; permalink: string; created_utc: number; score: number; num_comments: number; selftext?: string; stickied?: boolean; author?: string; link_flair_text?: string }

export function parseReddit(src: Source, raw: string): Story[] {
  const json = JSON.parse(raw) as { data: { children: { data: RedditPost }[] } }
  return json.data.children
    .map((c) => c.data)
    .filter((p) => !p.stickied || /game thread/i.test(p.title))
    .map((p) => ({
      id: `reddit-${p.id}`,
      sourceId: src.id,
      title: decode(p.title),
      dek: `${p.score.toLocaleString()} upvotes · ${p.num_comments.toLocaleString()} comments${p.link_flair_text ? ` · ${p.link_flair_text}` : ''}`,
      author: p.author ? `u/${p.author}` : undefined,
      url: `https://www.reddit.com${p.permalink}`,
      publishedAt: new Date(p.created_utc * 1000).toISOString(),
      tags: tagsFor(p.title, src.topic, src.gear),
      players: src.topic ? [] : playersIn(p.title),
      body: p.selftext ? paragraphs(p.selftext.replace(/\n\n/g, '</p>')) : undefined,
      hot: Math.min(100, 30 + Math.round(Math.log10(p.score + 1) * 18)),
    }))
}

interface EspnArticle { id: number; headline: string; description?: string; published: string; type?: string; byline?: string; premium?: boolean; links?: { web?: { href?: string } }; images?: { url: string }[]; categories?: { type?: string; teamId?: number | string }[] }

/** ESPN's JSON news feed (site.api.espn.com/.../news): readable from any web page. */
export function parseEspnNews(src: Source, raw: string): Story[] {
  const { articles = [] } = JSON.parse(raw) as { articles?: EspnArticle[] }
  return articles
    .filter((a) => a.links?.web?.href && a.headline)
    .map((a) => {
      const text = `${a.headline} ${a.description ?? ''}`
      return {
        id: `espn-${a.id}`,
        sourceId: src.id,
        title: decode(a.headline),
        dek: a.description && a.description !== a.headline ? decode(a.description) : undefined,
        author: a.byline || undefined,
        url: a.links!.web!.href!,
        publishedAt: new Date(a.published).toISOString(),
        tags: tagsFor(text, src.topic, src.gear).concat(a.type === 'Media' ? (['highlight'] as StoryTag[]) : []),
        players: [],
        body: a.description ? [decode(a.description)] : undefined,
        hot: a.type === 'Media' ? 50 : 60,
        // ESPN tags each story with the teams in it (The Handle filters by these)
        teams: [...new Set((a.categories ?? []).filter((c) => c.type === 'team' && c.teamId).map((c) => String(c.teamId)))],
      }
    })
}

export async function fetchSource(src: Source, get: Fetcher): Promise<Story[]> {
  const list = await readSource(src, get)
  return src.topic === 'register' && isOpinionSource(src) ? opinionPieces(list) : list
}

async function readSource(src: Source, get: Fetcher): Promise<Story[]> {
  if (!src.feed || src.feed.type === 'youtube') return []
  const { backup } = src.feed
  if (src.sheet) {
    // Morning newsletters: the outlet's own feed if it is current, else news search.
    const own = await get(datedUrl(src.feed.url)).then((xml) => parseRss(src, xml), (e) => { if (backup) return []; throw e })
    const list = src.agg ? own : freshEditions(src, own)
    return sheetStories(src, list.length || !backup ? list : parseRss({ ...src, agg: 'gnews' }, await get(backup)))
  }
  // Magazines whose own feed is down, or turns this reader away, are read through news search instead.
  if (backup) {
    const own = await get(src.feed.url).then((xml) => (src.feed!.type === 'page' ? parsePage(src, xml) : parseRss(src, xml)), () => [])
    if (isSports(src)) return tidy(src, own.length ? own : parseRss({ ...src, agg: 'gnews' }, await get(backup)))
    if (own.length) return src.topic === 'currents' ? currentsStories(src, own) : src.topic === 'byte' ? byteStories(src, own) : own
    if (src.topic === 'currents') return currentsStories({ ...src, agg: 'gnews', feed: { type: 'rss', url: backup } }, parseRss({ ...src, agg: 'gnews' }, await get(backup)))
    if (src.topic === 'byte') return byteStories(src, parseRss({ ...src, agg: 'gnews' }, await get(backup)), true)
    // Search headlines carry the byline: "Author · Title", "Title | Author", "Title, by Author".
    return parseRss({ ...src, agg: 'gnews' }, await get(backup))
      .filter((s) => !/^\s*-/.test(s.title)) // a listing with no headline
      .map((s) => {
        // A newspaper's desk: every result is its own, and "Headline | The 10-Point" is not a byline.
        if (src.topic === 'register' && !src.mag) return { ...s, outlet: undefined }
        const first = s.title.match(/^([^·]{4,60}) · (.+)$/)
        if (first) return { ...s, title: first[2], author: first[1] }
        const last = s.title.match(/^(.+) \| ([^|]{4,60})$/) ?? s.title.match(/^(.+), by ([^,]{4,60})$/)
        return last ? { ...s, title: last[1], author: last[2] } : s
      })
  }
  const raw = await get(src.feed.url)
  if (src.feed.type === 'page') {
    const docs = parsePage(src, raw)
    if (!docs.length) throw new Error('no dated documents found on the page')
    return currentsStories(src, docs)
  }
  const list = src.feed.type === 'espn' ? parseEspnNews(src, raw) : src.feed.type === 'reddit' ? parseReddit(src, raw) : parseRss(src, raw)
  return tidy(src, list)
}

const isSports = (src: Source) => !['register', 'currents', 'byte', 'strip'].includes(src.topic ?? '')
function tidy(src: Source, list: Story[]): Story[] {
  // The sports apps: no sportsbook promos, betting guides, "watch for free", shopping posts or index pages,
  // and nothing from another sport that a league-wide feed mixes in.
  if (src.topic === 'register') return list
  if (src.topic === 'currents') return currentsStories(src, list)
  if (src.topic === 'byte') return byteStories(src, list, !!src.agg)
  // The Strip: drop auction listings, film databases and shops that news searches mix in.
  if (src.topic === 'strip') return list.filter((s) => !/\b(IMDb|Artnet|eBay|Heritage Auctions|Amazon|Etsy|Walmart)\b/i.test(s.outlet ?? '') && !/\boriginal art\b|\bfor sale\b/i.test(s.title))
  // The Handle: every story knows its teams (the feed's tags, the team blog's team, the headline's words).
  if (src.topic === 'nba')
    return list
      .filter((s) => !junk(s, 'nba'))
      .map((s) => ({ ...s, teams: [...new Set([...(s.teams ?? []), ...(src.team ? [src.team] : []), ...teamsIn(`${s.title} ${s.dek ?? ''}`)])] }))
  return list
    .map((s) => (!src.topic || src.topic === 'giants' || src.topic === 'snap' ? { ...s, title: s.title.replace(/ - (The Athletic|The New York Times)$/, '') } : s))
    .filter((s) => !junk(s, src.topic))
}
// Index pages, player bio pages and store listings that Google News files as "articles".
const JUNK = /Bio, News, Stats|\bArchives\b|^Audio\b|^New York (Giants|Knicks|Yankees)$|^(Giants|Knicks|Yankees)$|Game Discussion|Playoff Simulator|^Stats, News|Player Profile\b|Schedule, Results|^Tickets\b/i
// Sportsbook ads, betting guides, "how to watch for free" and shopping posts.
const PROMO = /bonus (code|bets?)|promo(tion)? code|\bpromos?\b|bet365|draftkings|fanduel|betmgm|caesars sportsbook|sportsbook|kalshi|underdog fantasy|prizepicks|\bodds\b|betting|bettors?|best bets?|prop bets?|player props|parlay|\bats\b picks|against the spread|point spread|moneyline|over\/under|\bdfs\b|fantasy (football|baseball|basketball|golf|tips|rankings|start|sit|picks|lineup)|start 'em|sit 'em|live ?stream|watch .* (for )?free|free live|tickets? (on sale|prices?|deals?)|how to buy|buy now|\bshop\b|gift guide|on sale\b|(black friday|cyber monday|holiday|best|top|amazon) deals?|deals? (on|for) (tickets|gear|jerseys|apparel|merch)|\bmerch\b|jerseys? (on sale|deal)/i
// "How to watch" guides: junk in most apps, but GolfGrip's tee-time and TV guides are worth keeping.
const WATCH_GUIDE = /where to watch|how to watch|tv channel|what channel|tv schedule/i
// Betting as news (a scandal, a suspension) is not a promo.
const BET_NEWS = /scandal|investigat|banned|suspen|arrest|indict|charged|probe|lawsuit|legaliz/i
// What each app is about, and the other sports a league-wide feed carries (CBS's MMA feed is half NFL).
const OWN: Record<string, RegExp> = {
  knicks: /knick|\bnba\b|basketball|brunson|towns\b|anunoby|bridges|josh hart|madison square garden|\bmsg\b/i,
  ufc: /\bufc\b|\bmma\b|octagon|\bfight(s|er|ers|ing)?\b|\bbout\b|knock ?out|\bko\b|\btko\b|submission|weigh-?in|bellator|\bpfl\b|one championship|boxing|dana white|contender series/i,
  golf: /golf|\bpga\b|\blpga\b|\bliv\b|dp world|korn ferry|\btgl\b|the masters|open championship|ryder cup|solheim|presidents cup|birdie|bogey|fairway|\bowgr\b|scottie scheffler|rory mcilroy/i,
  giants: /new york giants|\bnyg\b|giants'? (qb|quarterback|defense|offense|coach|rookie|draft|roster|injur|sign|re-sign|waive|release|trade|cut|win|lose|loss|fall|beat|vs)|\bnfl\b|football|quarterback|touchdown|daboll|schoen|metlife|big blue|nfc east/i,
  snap: /\bnfl\b|football|quarterback|touchdown|super bowl|\b(afc|nfc)\b|wide receiver|running back|linebacker|cornerback|safety|tight end|head coach|offensive coordinator|defensive coordinator|draft pick|wild card|playoff/i,
  nyy: /yankee|\bmlb\b|baseball|pitcher|bronx|boone|cashman|judge\b|cole\b|hot stove|spring training|al east/i,
  nba: /\bnba\b|all-star|celtics|knicks|lakers|warriors|nuggets|thunder|cavaliers|cavs|bucks|76ers|sixers|timberwolves|mavericks|clippers|pacers|rockets|grizzlies|pelicans|spurs|wembanyama|lebron|curry|jokic|giannis|doncic|gilgeous/i,
}
const OTHER = /\b(nfl|nba|mlb|nhl|wnba|ncaa|ufc|mma|pga tour|lpga|super bowl|touchdowns?|quarterback|world series|stanley cup|slam dunk|march madness|college football|premier league|champions league|formula (1|one)|grand prix|nascar|tennis|wimbledon|soccer|cricket|rugby|boxing|golf(er)?|basketball|baseball|hockey|football)\b|san francisco giants|sf giants|\bmets\b/i
// For each app, the words from its own sport that should not count as "another sport".
const SELF: Record<string, RegExp> = {
  knicks: /\b(nba|wnba|basketball|slam dunk)\b/gi,
  ufc: /\b(ufc|mma|boxing)\b/gi,
  golf: /\b(pga tour|lpga|golf(er)?)\b/gi,
  giants: /\b(nfl|super bowl|touchdowns?|quarterback|football)\b/gi,
  snap: /\b(nfl|super bowl|touchdowns?|quarterback|football)\b/gi,
  nyy: /\b(mlb|world series|baseball)\b/gi,
  nba: /\b(nba|wnba|basketball|slam dunk)\b/gi,
}
// Knicks Tape: scoreboard, roster and clip pages that Google News files as stories. Game Day has the scores and stats,
// and a dozen of these after every game crowd the written coverage off the wire.
const SCORE_PAGE = /^\w+ knicks basketball$|\bplay-by-play$|\bbox scores?$|\bbox score( and stats)? - \w+ \d|\blive score$|\| nba matchup$|\b(quarter|half) highlights$|\bnba blueprint$|^all possessions:|\bnba game summary\b|\bgame - scores, stats|live game updates, stats|\bknicks roster$|^[\w ]+ (at|vs\.?|@) (new york )?knicks$/i
// Fantasy blurbs and sites that reprint wire copy.
const FILLER_OUTLET = /fantasypros|fanduel|howl\.link|knup\.com|limapagi|beritajejaring|\.id$/i
/** A story a sports app should not show: a promo, an index page, or another sport's news. */
export function junk(s: Pick<Story, 'title' | 'dek' | 'outlet'>, topic?: Source['topic'], src?: Source): boolean {
  // Currents: the same outlet rules as at the feed, so a tightened list cleans the kept stories too
  if (topic === 'currents') return currentsLowQuality(s, src)
  if (topic === 'byte') return byteJunk(s, src)
  if (topic === 'register' || topic === 'strip') return false
  if ((PROMO.test(s.title) && !BET_NEWS.test(s.title)) || (WATCH_GUIDE.test(s.title) && topic !== 'golf') || JUNK.test(s.title) || /online store|fanatics|pro shop/i.test(s.outlet ?? '')) return true
  const app = topic ?? 'knicks'
  if (app === 'knicks' && (SCORE_PAGE.test(s.title) || FILLER_OUTLET.test(s.outlet ?? ''))) return true
  const text = `${s.title} ${s.dek ?? ''}`
  if (app === 'snap' && /college football|\bncaa\b|\bcfp\b|heisman|bowl game|transfer portal|recruit/i.test(text) && !/\bnfl\b/i.test(text)) return true
  if (app === 'giants' && /san francisco giants|sf giants|giants (ace|pitcher|outfielder|infielder|catcher)/i.test(text) && !/\bnfl\b|football/i.test(text)) return true
  return OTHER.test(text.replace(SELF[app], ' ')) && !OWN[app].test(text)
}
