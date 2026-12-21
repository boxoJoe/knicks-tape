// The Snap: the 32 NFL teams. ESPN team ids, colors (from ESPN's teams API), divisions,
// each team's official YouTube channel and its Bluesky fan feeds (a public set of
// "<team>" and "<team> Live" feeds, used for live game comments).
export interface SnapTeam {
  id: string // ESPN team id
  abbr: string
  name: string
  short: string // nickname
  city: string
  div: string // "AFC East"
  color: string
  alt: string
  yt: string // official YouTube channel id
  sky: string // Bluesky feed key: nfl-<sky> and nfl-<sky>-li
}

export const TEAMS: SnapTeam[] = [
  { id: '22', abbr: 'ARI', name: 'Arizona Cardinals', short: 'Cardinals', city: 'Arizona', div: 'NFC West', color: '#a40227', alt: '#ffffff', yt: 'UCzNfiKcvNjLHljohEkO83Rg', sky: 'cards' },
  { id: '1', abbr: 'ATL', name: 'Atlanta Falcons', short: 'Falcons', city: 'Atlanta', div: 'NFC South', color: '#a71930', alt: '#000000', yt: 'UCzjCfV3LHyarKbdb-2ScGZg', sky: 'falcons' },
  { id: '33', abbr: 'BAL', name: 'Baltimore Ravens', short: 'Ravens', city: 'Baltimore', div: 'AFC North', color: '#29126f', alt: '#000000', yt: 'UCbpj2JAUMb8G_oQQFPeGrhg', sky: 'ravens' },
  { id: '2', abbr: 'BUF', name: 'Buffalo Bills', short: 'Bills', city: 'Buffalo', div: 'AFC East', color: '#00338d', alt: '#d50a0a', yt: 'UCcEvCxUe2Sm5W6MliEUv0vg', sky: 'bills' },
  { id: '29', abbr: 'CAR', name: 'Carolina Panthers', short: 'Panthers', city: 'Carolina', div: 'NFC South', color: '#0085ca', alt: '#000000', yt: 'UC6vl4XAyO5mZLczhFC8MgpA', sky: 'panthers' },
  { id: '3', abbr: 'CHI', name: 'Chicago Bears', short: 'Bears', city: 'Chicago', div: 'NFC North', color: '#0b1c3a', alt: '#e64100', yt: 'UCP0Cdc6moLMyDJiO0s-yhbQ', sky: 'bears' },
  { id: '4', abbr: 'CIN', name: 'Cincinnati Bengals', short: 'Bengals', city: 'Cincinnati', div: 'AFC North', color: '#fb4f14', alt: '#000000', yt: 'UCnQUpSnJ39KsjZKbT0CprHQ', sky: 'bengals' },
  { id: '5', abbr: 'CLE', name: 'Cleveland Browns', short: 'Browns', city: 'Cleveland', div: 'AFC North', color: '#472a08', alt: '#ff3c00', yt: 'UCQQQO7Kdo0cu9iEb19qOoYA', sky: 'browns' },
  { id: '6', abbr: 'DAL', name: 'Dallas Cowboys', short: 'Cowboys', city: 'Dallas', div: 'NFC East', color: '#002a5c', alt: '#b0b7bc', yt: 'UCC0BPKJxAyxjQoRTYbpW0FQ', sky: 'cowboys' },
  { id: '7', abbr: 'DEN', name: 'Denver Broncos', short: 'Broncos', city: 'Denver', div: 'AFC West', color: '#0a2343', alt: '#fc4c02', yt: 'UCDGdBexlDZA8T7hnweWWyow', sky: 'broncos' },
  { id: '8', abbr: 'DET', name: 'Detroit Lions', short: 'Lions', city: 'Detroit', div: 'NFC North', color: '#0076b6', alt: '#bbbbbb', yt: 'UCv5J06V-ESk5_1uriG65f3w', sky: 'lions' },
  { id: '9', abbr: 'GB', name: 'Green Bay Packers', short: 'Packers', city: 'Green Bay', div: 'NFC North', color: '#204e32', alt: '#ffb612', yt: 'UCJtI-l6La0zniodFtSHYrBg', sky: 'packers' },
  { id: '34', abbr: 'HOU', name: 'Houston Texans', short: 'Texans', city: 'Houston', div: 'AFC South', color: '#021018', alt: '#eb0028', yt: 'UCa_FcpOBe8G6VAR18RYS-aA', sky: 'texans' },
  { id: '11', abbr: 'IND', name: 'Indianapolis Colts', short: 'Colts', city: 'Indianapolis', div: 'AFC South', color: '#003b75', alt: '#ffffff', yt: 'UCyYn26HPC4HIedifGnNbjBw', sky: 'colts' },
  { id: '30', abbr: 'JAX', name: 'Jacksonville Jaguars', short: 'Jaguars', city: 'Jacksonville', div: 'AFC South', color: '#007487', alt: '#d7a22a', yt: 'UCsGacW6z0GedR-Wv45SBRZg', sky: 'jaguars' },
  { id: '12', abbr: 'KC', name: 'Kansas City Chiefs', short: 'Chiefs', city: 'Kansas City', div: 'AFC West', color: '#e31837', alt: '#ffb612', yt: 'UCjNqfT9S7PPzbim_gPvsj4A', sky: 'chiefs' },
  { id: '13', abbr: 'LV', name: 'Las Vegas Raiders', short: 'Raiders', city: 'Las Vegas', div: 'AFC West', color: '#000000', alt: '#a5acaf', yt: 'UC1es5fp8FEK1L0EgHjCvmtQ', sky: 'raiders' },
  { id: '24', abbr: 'LAC', name: 'Los Angeles Chargers', short: 'Chargers', city: 'Los Angeles', div: 'AFC West', color: '#0080c6', alt: '#ffc20e', yt: 'UCUyz_gEY_N-KBU4zjt2s-uQ', sky: 'chargers' },
  { id: '14', abbr: 'LAR', name: 'Los Angeles Rams', short: 'Rams', city: 'Los Angeles', div: 'NFC West', color: '#003594', alt: '#ffd100', yt: 'UCyJ6yZdVUkBvt2vl4R03jcA', sky: 'rams' },
  { id: '15', abbr: 'MIA', name: 'Miami Dolphins', short: 'Dolphins', city: 'Miami', div: 'AFC East', color: '#008e97', alt: '#fc4c02', yt: 'UCHUSfEzpSRkUUsRkk_aJwDw', sky: 'dolphins' },
  { id: '16', abbr: 'MIN', name: 'Minnesota Vikings', short: 'Vikings', city: 'Minnesota', div: 'NFC North', color: '#4f2683', alt: '#ffc62f', yt: 'UCcsw_KrB_wg5lQ5nXWR_LFA', sky: 'vikings' },
  { id: '17', abbr: 'NE', name: 'New England Patriots', short: 'Patriots', city: 'New England', div: 'AFC East', color: '#002a5c', alt: '#c60c30', yt: 'UCMm_V8YjmnZRhToXIqDYDuw', sky: 'patriots' },
  { id: '18', abbr: 'NO', name: 'New Orleans Saints', short: 'Saints', city: 'New Orleans', div: 'NFC South', color: '#d3bc8d', alt: '#000000', yt: 'UCwuddf1JrodMlc5fYpVlrQA', sky: 'saints' },
  { id: '19', abbr: 'NYG', name: 'New York Giants', short: 'Giants', city: 'New York', div: 'NFC East', color: '#003c7f', alt: '#c9243f', yt: 'UCk2FqoG8dN5EAz5WU3A0D7A', sky: 'giants' },
  { id: '20', abbr: 'NYJ', name: 'New York Jets', short: 'Jets', city: 'New York', div: 'AFC East', color: '#115740', alt: '#ffffff', yt: 'UCROj9vBjc4ZW3AL4cd_BjHg', sky: 'jets' },
  { id: '21', abbr: 'PHI', name: 'Philadelphia Eagles', short: 'Eagles', city: 'Philadelphia', div: 'NFC East', color: '#06424d', alt: '#000000', yt: 'UCaogx6OHpsGg0zuGRKsjbtQ', sky: 'eagles' },
  { id: '23', abbr: 'PIT', name: 'Pittsburgh Steelers', short: 'Steelers', city: 'Pittsburgh', div: 'AFC North', color: '#000000', alt: '#ffb612', yt: 'UChaRXjMDs4ppKfnTPE6Z89w', sky: 'steelers' },
  { id: '25', abbr: 'SF', name: 'San Francisco 49ers', short: '49ers', city: 'San Francisco', div: 'NFC West', color: '#aa0000', alt: '#b3995d', yt: 'UCeIOarQkwmGhimim9cDUTng', sky: '49ers' },
  { id: '26', abbr: 'SEA', name: 'Seattle Seahawks', short: 'Seahawks', city: 'Seattle', div: 'NFC West', color: '#002a5c', alt: '#69be28', yt: 'UCzkFCRiMcOBeef8xcaqipmw', sky: 'seahawks' },
  { id: '27', abbr: 'TB', name: 'Tampa Bay Buccaneers', short: 'Buccaneers', city: 'Tampa Bay', div: 'NFC South', color: '#bd1c36', alt: '#3e3a35', yt: 'UC0Wwu7r1ybaaR09ANhudTzA', sky: 'bucs' },
  { id: '10', abbr: 'TEN', name: 'Tennessee Titans', short: 'Titans', city: 'Tennessee', div: 'AFC South', color: '#4495d2', alt: '#001532', yt: 'UCHBsqVkFraWvtNd1w0Qx4_g', sky: 'titans' },
  { id: '28', abbr: 'WSH', name: 'Washington Commanders', short: 'Commanders', city: 'Washington', div: 'NFC East', color: '#5a1414', alt: '#ffb612', yt: 'UC2a0ENbCZqIO5C1fWXGXZXA', sky: 'cmdrs' },
]

export const DIVISIONS = ['AFC East', 'AFC North', 'AFC South', 'AFC West', 'NFC East', 'NFC North', 'NFC South', 'NFC West']
export const teamByAbbr = (a?: string) => TEAMS.find((t) => t.abbr === a)
export const teamById = (id?: string) => TEAMS.find((t) => t.id === id)

// Extra names fans and headlines use for a team.
const ALSO: Record<string, string> = { SF: 'niners', TB: 'bucs', NE: 'pats', WSH: 'washington commanders', LAC: 'bolts', GB: 'green bay', KC: 'kansas city', JAX: 'jags', PHI: 'philly' }
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const RE = new Map<string, RegExp>()
/** Words that mean this team in a headline: its nickname (and a common short form). */
export function teamRe(t: SnapTeam): RegExp {
  let re = RE.get(t.abbr)
  if (!re) {
    const words = [t.short, t.name, ...(ALSO[t.abbr] ? ALSO[t.abbr].split('|') : [])].map(esc)
    re = new RegExp(`\\b(${words.join('|')})\\b`, 'i')
    RE.set(t.abbr, re)
  }
  return re
}
/** The teams a piece of text is about. */
export const teamsIn = (text: string) => TEAMS.filter((t) => teamRe(t).test(text)).map((t) => t.abbr)
