// The Handle: all 30 NBA teams. ESPN's team ids and abbreviations, colors,
// conference/division, and the words that tell us a headline or a post is
// about a team. Also where each team's fans talk (Bluesky community feeds for
// the live crowd on every gamecast) and its YouTube channels.
// Checked 2026-12-21: ESPN /teams, Bluesky feed generators, YouTube channel search.
import type { Story } from './types'

export interface NbaTeam {
  id: string // ESPN team id
  abbr: string // ESPN abbreviation (GS, NY, SA, UTAH, WSH…)
  name: string // "Boston Celtics"
  short: string // "Celtics"
  city: string
  conf: 'East' | 'West'
  div: string
  color: string
  alt: string
  /** Words that mean this team in a headline (nickname first). */
  words: RegExp
  /** Bluesky community feeds by did:plc:hiir25vfvvwa6dmti5mu2gah, named nba-<key> and nba-<key>-li (live). */
  bsky: string
  /** Official YouTube channel. */
  yt: string
  /** A fan or podcast channel that streams around games (its live chat joins the crowd). */
  fan: { id: string; name: string }
  /** SB Nation (or similar) team blog with a full-text RSS feed. */
  blog?: { name: string; url: string }
}

const T = (
  id: string, abbr: string, name: string, short: string, city: string, conf: 'East' | 'West', div: string, color: string, alt: string,
  words: RegExp, bsky: string, yt: string, fan: [string, string], blog?: [string, string],
): NbaTeam => ({ id, abbr, name, short, city, conf, div, color: `#${color}`, alt: `#${alt}`, words, bsky, yt, fan: { id: fan[0], name: fan[1] }, blog: blog && { name: blog[0], url: blog[1] } })

// Nicknames are matched as capitalized words so "heat check" or "the magic number" don't count.
export const NBA_TEAMS: NbaTeam[] = [
  T('1', 'ATL', 'Atlanta Hawks', 'Hawks', 'Atlanta', 'East', 'Southeast', 'c8102e', 'fdb927', /\bHawks\b|\bAtlanta\b(?! (Dream|Falcons|Braves|United))/, 'hawks', 'UCpfcwELvR1wtcRJ0UxNXHYw', ['UCsO1r2v6ucYzWxDLZdz589w', 'We Talk Hawks TV'], ['Peachtree Hoops', 'https://www.peachtreehoops.com']),
  T('2', 'BOS', 'Boston Celtics', 'Celtics', 'Boston', 'East', 'Atlantic', '008348', 'ffffff', /\bCeltics\b|\bC's\b/, 'celtics', 'UCMfT9dr6xC_RIWoA9hI0meQ', ['UCTNMXdUDhy_ivZkhbsQ_7ZA', 'Celtics on CLNS'], ['CelticsBlog', 'https://www.celticsblog.com']),
  T('17', 'BKN', 'Brooklyn Nets', 'Nets', 'Brooklyn', 'East', 'Atlantic', '000000', 'ffffff', /\bNets\b|\bBrooklyn\b(?! Bridge)/, 'nets', 'UCTenKHt0h3VjdMvRWP6Lbvw', ['UCWsWu_BVwFloXha-e_eyiNQ', 'Locked On Nets'], ['NetsDaily', 'https://www.netsdaily.com']),
  T('30', 'CHA', 'Charlotte Hornets', 'Hornets', 'Charlotte', 'East', 'Southeast', '008ca8', '1d1060', /\bHornets\b/, 'hornets', 'UCPhFI5lIFnSggz7HgY9UuuQ', ['UCUwPOyS1gVeoO_rgaz8X6ig', 'Locked On Hornets'], ['At The Hive', 'https://www.atthehive.com']),
  T('4', 'CHI', 'Chicago Bulls', 'Bulls', 'Chicago', 'East', 'Central', 'ce1141', '000000', /\bBulls\b/, 'bulls', 'UCvZi1jVVZ2yq0k5kkjzmuGw', ['UCbNEqT8ygTi4durvdF6MQtw', 'Bulls Central'], ['Blog a Bull', 'https://www.blogabull.com']),
  T('5', 'CLE', 'Cleveland Cavaliers', 'Cavaliers', 'Cleveland', 'East', 'Central', '860038', 'bc945c', /\bCavaliers\b|\bCavs\b/, 'cavs', 'UCOdS-I1sYkKWhtTjMUWP_TA', ['UCGq71v5PhzOkkwcpaIdw09g', 'Locked On Cavs'], ['Fear The Sword', 'https://www.fearthesword.com']),
  T('6', 'DAL', 'Dallas Mavericks', 'Mavericks', 'Dallas', 'West', 'Southwest', '0064b1', 'bbc4ca', /\bMavericks\b|\bMavs\b/, 'mavs', 'UCZywaCS_y9YOSSAC9z3dIeg', ['UC6_uLdHZRKzKIB6Ae_E4DjQ', 'Locked On Mavericks'], ['Mavs Moneyball', 'https://www.mavsmoneyball.com']),
  T('7', 'DEN', 'Denver Nuggets', 'Nuggets', 'Denver', 'West', 'Northwest', '0e2240', 'fec524', /\bNuggets\b/, 'nuggets', 'UCl8hzdP5wVlhuzNG3WCJa1w', ['UCDfVqMBTxstChZ5YVrrXPPQ', 'Locked On Nuggets'], ['Denver Stiffs', 'https://www.denverstiffs.com']),
  T('8', 'DET', 'Detroit Pistons', 'Pistons', 'Detroit', 'East', 'Central', '1d428a', 'c8102e', /\bPistons\b/, 'pistons', 'UCtcSBo9EzOtXHxiPhU6RN8A', ['UCqH6JgHydtydftU935Fe4Fg', 'Locked On Pistons'], ['Detroit Bad Boys', 'https://www.detroitbadboys.com']),
  T('9', 'GS', 'Golden State Warriors', 'Warriors', 'Golden State', 'West', 'Pacific', 'fdb927', '1d428a', /\bWarriors\b|\bDubs\b|\bGolden State\b/, 'warriors', 'UCeYc_OjHs3QNxIjti2whKzg', ['UC6G2qqcK4B8YviDnSwv7MAw', 'Locked On Warriors'], ['Golden State of Mind', 'https://www.goldenstateofmind.com']),
  T('10', 'HOU', 'Houston Rockets', 'Rockets', 'Houston', 'West', 'Southwest', 'ce0e2d', '000000', /\bRockets\b/, 'rockets', 'UCVD7l69MVGFq_wzQvbk9HbQ', ['UCnizQkhQWv7GwQ1PY2EJGLw', 'Locked On Rockets'], ['The Dream Shake', 'https://www.thedreamshake.com']),
  T('11', 'IND', 'Indiana Pacers', 'Pacers', 'Indiana', 'East', 'Central', '0c2340', 'ffd520', /\bPacers\b/, 'pacers', 'UCUQDCnAwU-35cOo8WCzg6zA', ['UCKaJsU7eEpuYea4CE1Y0nDQ', 'Locked On Pacers'], ['Indy Cornrows', 'https://www.indycornrows.com']),
  T('12', 'LAC', 'LA Clippers', 'Clippers', 'Los Angeles', 'West', 'Pacific', '12173f', 'c8102e', /\bClippers\b|\bClips\b/, 'clippers', 'UCoK6pw3iIVF9WAWnQd3hj-g', ['UCpzSL40WCqS_xnDmRJgl9Mw', 'Clippers Talk'], ['Clips Nation', 'https://www.clipsnation.com']),
  T('13', 'LAL', 'Los Angeles Lakers', 'Lakers', 'Los Angeles', 'West', 'Pacific', '552583', 'fdb927', /\bLakers\b/, 'lakers', 'UC8CSt-oVqy8pUAoKSApTxQw', ['UCbNWe0snu7U9H2qioNH2nvg', 'Lakers Nation'], ['Silver Screen and Roll', 'https://www.silverscreenandroll.com']),
  T('29', 'MEM', 'Memphis Grizzlies', 'Grizzlies', 'Memphis', 'West', 'Southwest', '5d76a9', '12173f', /\bGrizzlies\b|\bGrizz\b/, 'grizz', 'UCCK5EpWKYrAmILfaZThCV-Q', ['UCxpOJSF3SM2jdLh_8P7Y_2g', 'Locked On Grizzlies'], ['Grizzly Bear Blues', 'https://www.grizzlybearblues.com']),
  T('14', 'MIA', 'Miami Heat', 'Heat', 'Miami', 'East', 'Southeast', '98002e', '000000', /\bHeat\b(?! (wave|index|advisory|check))|\bHEAT\b/, 'heat', 'UC8bZbiKoPNRi3taABIaFeBw', ['UC8MJxt44241R-whetvTwHhQ', 'Miami Heat Talk'], ['Hot Hot Hoops', 'https://www.hothothoops.com']),
  T('15', 'MIL', 'Milwaukee Bucks', 'Bucks', 'Milwaukee', 'East', 'Central', '00471b', 'eee1c6', /\bBucks\b/, 'bucks', 'UCRZDEVva3Z8h_Q0VetTgDUA', ['UCUuy2plwFImXNfYk4Wnlg_Q', 'Locked On Bucks'], ['Brew Hoop', 'https://www.brewhoop.com']),
  T('16', 'MIN', 'Minnesota Timberwolves', 'Timberwolves', 'Minnesota', 'West', 'Northwest', '266092', '79bc43', /\bTimberwolves\b|\bWolves\b|\bT-Wolves\b/, 'wolves', 'UCXWDN5NKVFgnPt25CMh98Cg', ['UC5qUvidylm-_Km8hAk4q1vg', 'Flagrant Howls'], ['Canis Hoopus', 'https://www.canishoopus.com']),
  T('3', 'NO', 'New Orleans Pelicans', 'Pelicans', 'New Orleans', 'West', 'Southwest', '0a2240', 'b4975a', /\bPelicans\b|\bPels\b/, 'pels', 'UCHvG7tf62PwI04ZRfoptRSw', ['UCYVsDBl8aGNeinWx--BkJ-w', 'Locked On Pelicans'], ['The Bird Writes', 'https://www.thebirdwrites.com']),
  T('18', 'NY', 'New York Knicks', 'Knicks', 'New York', 'East', 'Atlantic', '1d428a', 'f58426', /\bKnicks\b|\bKnicks'|\bMSG\b/, 'knicks', 'UC0hb8f0OXHEzDrJDUq-YVVw', ['UC4w7Wl5Ptq4A10attECLflg', 'Knicks Fan TV'], ['Posting and Toasting', 'https://www.postingandtoasting.com']),
  T('25', 'OKC', 'Oklahoma City Thunder', 'Thunder', 'Oklahoma City', 'West', 'Northwest', '007ac1', 'ef3b24', /\bThunder\b|\bOKC\b/, 'thunder', 'UCpXdQhy6kb5CTD8hKlmOL3w', ['UCjlN5XsmfH8ruXg6mWyPyHA', 'Locked On Thunder'], ['Welcome to Loud City', 'https://www.welcometoloudcity.com']),
  T('19', 'ORL', 'Orlando Magic', 'Magic', 'Orlando', 'East', 'Southeast', '0150b5', '9ca0a3', /\bMagic\b(?! (Johnson|number|mushroom|trick|show|kingdom))/, 'magic', 'UCxHFH-yfbhUrsWY4prPx3oQ', ['UCfGfaeDbd7YvB3qKs01odDg', 'Locked On Magic'], ['Orlando Pinstriped Post', 'https://www.orlandopinstripedpost.com']),
  T('20', 'PHI', 'Philadelphia 76ers', '76ers', 'Philadelphia', 'East', 'Atlantic', '1d428a', 'e01234', /\b76ers\b|\bSixers\b/, 'sixers', 'UC5qJUyng_ezl0TVjVJFqtfQ', ['UCZ6xo8_BSzZJVYfWEqEt1Gw', 'Philly Take with RB'], ['Liberty Ballers', 'https://www.libertyballers.com']),
  T('21', 'PHX', 'Phoenix Suns', 'Suns', 'Phoenix', 'West', 'Pacific', '29127a', 'e56020', /\bSuns\b/, 'suns', 'UCLxlWVVHz2a8SdCfxzVXzQw', ['UCBzL8XS_08NDMTlDwwVWEWA', 'Locked On Suns'], ['Bright Side of the Sun', 'https://www.brightsideofthesun.com']),
  T('22', 'POR', 'Portland Trail Blazers', 'Trail Blazers', 'Portland', 'West', 'Northwest', 'e03a3e', '000000', /\bTrail Blazers\b|\bBlazers\b|\bRip City\b/, 'blazers', 'UCXk66yyzXo7-2M1BMqLhltQ', ['UCeE7WdPaNWwA-IZGfHek90Q', 'Locked On Blazers'], ['Blazer\u2019s Edge', 'https://www.blazersedge.com']),
  T('23', 'SAC', 'Sacramento Kings', 'Kings', 'Sacramento', 'West', 'Pacific', '5a2d81', '6a7a82', /\bSacramento\b|\bKings\b(?! (County|Point|of))(?<!LA Kings|Los Angeles Kings)/, 'kings', 'UCSgFigczGdNMilV1K23JgUQ', ['UCer6XxOVaMbmW2HBLpuLkzQ', 'Locked On Kings'], ['Sactown Royalty', 'https://www.sactownroyalty.com']),
  T('24', 'SA', 'San Antonio Spurs', 'Spurs', 'San Antonio', 'West', 'Southwest', '000000', 'c4ced4', /\bSpurs\b(?! (vs|v) (Arsenal|Chelsea|Liverpool|Man))|\bWembanyama\b|\bWemby\b/, 'spurs', 'UCEZHE-0CoHqeL1LGFa2EmQw', ['UCq-QiExqgmOS4qUNJQaLKcA', 'Locked On Spurs'], ['Pounding The Rock', 'https://www.poundingtherock.com']),
  T('28', 'TOR', 'Toronto Raptors', 'Raptors', 'Toronto', 'East', 'Atlantic', 'd91244', '000000', /\bRaptors\b|\bRaps\b/, 'raptors', 'UCYBFE432C2AmNRDGEXE4uVg', ['UC1Avd3XGqFtPwW-HPmS6Nhw', 'Raptors Nation'], ['Raptors HQ', 'https://www.raptorshq.com']),
  T('26', 'UTAH', 'Utah Jazz', 'Jazz', 'Utah', 'West', 'Northwest', '4e008e', '79a3dc', /\bJazz\b(?! (festival|band|music|club|album|pianist|singer|legend))|\bUtah\b(?! (Mammoth|Utes|State|Royals|Hockey))/, 'jazz', 'UCv9iSdeI9IzWfV8yTDsMYWA', ['UCQxdULfeeOoUeT60tEvrDTg', 'Locked On Jazz'], ['SLC Dunk', 'https://www.slcdunk.com']),
  T('27', 'WSH', 'Washington Wizards', 'Wizards', 'Washington', 'East', 'Southeast', 'e31837', '002b5c', /\bWizards\b/, 'wizards', 'UChvzoBPvORuNGtHTMzjUsIQ', ['UCPfuts4r3XoF0XBZF-emhoQ', 'Locked On Wizards'], ['Bullets Forever', 'https://www.bulletsforever.com']),
]

const BY_ID = new Map(NBA_TEAMS.map((t) => [t.id, t]))
const BY_ABBR = new Map(NBA_TEAMS.flatMap((t) => [[t.abbr, t], [t.abbr.toLowerCase(), t]] as [string, NbaTeam][]))
// a few other spellings ESPN and the outlets use
for (const [a, id] of [['GSW', '9'], ['NYK', '18'], ['SAS', '24'], ['NOP', '3'], ['PHO', '21'], ['UTA', '26'], ['WAS', '27'], ['BRK', '17'], ['CHO', '30']] as const) BY_ABBR.set(a, BY_ID.get(id)!)

export const nbaTeam = (id?: string) => (id ? BY_ID.get(id) : undefined)
export const nbaTeamByAbbr = (abbr?: string) => (abbr ? BY_ABBR.get(abbr) ?? BY_ABBR.get(abbr.toUpperCase()) : undefined)
export const teamColor = (id?: string) => nbaTeam(id)?.color ?? '#555'
/** ESPN's team logo, sized by their image service. */
export const teamLogo = (abbr: string, px = 64) => `https://a.espncdn.com/combiner/i?img=/i/teamlogos/nba/500/${abbr.toLowerCase()}.png&h=${px * 2}&w=${px * 2}`

/** Which teams a piece of text is about (ESPN ids). */
export function teamsIn(text: string): string[] {
  const out: string[] = []
  for (const t of NBA_TEAMS) if (t.words.test(text) || text.includes(t.name)) out.push(t.id)
  return out
}

/** A story's teams: what the feed says (ESPN's tags, a team blog) first, else the headline's words. */
export function storyTeams(s: Pick<Story, 'title' | 'dek' | 'teams'>): string[] {
  if (s.teams?.length) return s.teams
  return teamsIn(`${s.title} ${s.dek ?? ''}`)
}

export const DIVISIONS: Record<'East' | 'West', string[]> = {
  East: ['Atlantic', 'Central', 'Southeast'],
  West: ['Northwest', 'Pacific', 'Southwest'],
}
