// SAMPLE DATA for the preview build. Every screen reads through ./repository.ts,
// so swapping this file for live adapters does not touch any UI code.
import type { Game, LiveGame, Player, Rumor, StandingRow, Story } from './types'

const now = Date.now()
const h = (hrs: number) => new Date(now - hrs * 3600e3).toISOString()

export const PLAYERS: Player[] = [
  { id: 'brunson', name: 'Jalen Brunson', number: '11', pos: 'PG', ppg: 27.4, rpg: 3.1, apg: 7.0, fg: 48.2, status: 'active', note: 'Reigning Finals MVP' },
  { id: 'towns', name: 'Karl-Anthony Towns', number: '32', pos: 'C', ppg: 23.8, rpg: 12.6, apg: 3.2, fg: 50.4, status: 'active' },
  { id: 'anunoby', name: 'OG Anunoby', number: '8', pos: 'F', ppg: 17.2, rpg: 5.4, apg: 2.1, fg: 47.9, status: 'questionable', note: 'Left ankle soreness' },
  { id: 'bridges', name: 'Mikal Bridges', number: '25', pos: 'SF', ppg: 16.9, rpg: 4.0, apg: 3.6, fg: 49.1, status: 'active' },
  { id: 'hart', name: 'Josh Hart', number: '3', pos: 'G/F', ppg: 12.1, rpg: 9.3, apg: 5.2, fg: 51.0, status: 'active' },
  { id: 'mcbride', name: 'Miles McBride', number: '2', pos: 'G', ppg: 9.8, rpg: 2.2, apg: 2.4, fg: 44.3, status: 'active' },
  { id: 'kolek', name: 'Tyler Kolek', number: '13', pos: 'PG', ppg: 6.4, rpg: 2.0, apg: 4.1, fg: 45.8, status: 'active' },
  { id: 'clarkson', name: 'Jordan Clarkson', number: '00', pos: 'G', ppg: 10.7, rpg: 2.3, apg: 2.0, fg: 42.6, status: 'active' },
  { id: 'yabusele', name: 'Guerschon Yabusele', number: '28', pos: 'F', ppg: 7.2, rpg: 4.1, apg: 1.3, fg: 46.0, status: 'active' },
  { id: 'dadiet', name: 'Pacôme Dadiet', number: '4', pos: 'F', ppg: 4.1, rpg: 2.0, apg: 0.7, fg: 43.1, status: 'active' },
  { id: 'hukporti', name: 'Ariel Hukporti', number: '55', pos: 'C', ppg: 3.6, rpg: 4.4, apg: 0.4, fg: 61.2, status: 'out', note: 'Right knee, re-evaluated next week' },
  { id: 'diawara', name: 'Mohamed Diawara', number: '51', pos: 'F', ppg: 3.0, rpg: 2.1, apg: 0.6, fg: 44.0, status: 'active' },
]

// Recent results and upcoming games as reported by Posting and Toasting /
// Elite Sports NY (Dec 2026). A schedule API replaces this in production.
const at = (iso: string) => new Date(iso).toISOString()
export const GAMES: Game[] = [
  { id: 'g1', opponent: 'Washington Wizards', oppAbbr: 'WAS', home: true, tipoff: at('2026-12-06T18:00:00-05:00'), tv: 'MSG', result: { us: 112, them: 115 } },
  { id: 'g2', opponent: 'New Orleans Pelicans', oppAbbr: 'NOP', home: false, tipoff: at('2026-12-15T20:00:00-05:00'), tv: 'MSG', result: { us: 114, them: 113 } },
  { id: 'g3', opponent: 'Washington Wizards', oppAbbr: 'WAS', home: false, tipoff: at('2026-12-18T19:00:00-05:00'), tv: 'MSG', result: { us: 105, them: 108 } },
  { id: 'g4', opponent: 'Cleveland Cavaliers', oppAbbr: 'CLE', home: false, tipoff: at('2026-12-21T19:00:00-05:00'), tv: 'MSG' },
  { id: 'g5', opponent: 'Utah Jazz', oppAbbr: 'UTA', home: true, tipoff: at('2026-12-23T19:30:00-05:00'), tv: 'MSG' },
  { id: 'g6', opponent: 'San Antonio Spurs', oppAbbr: 'SAS', home: true, tipoff: at('2026-12-25T12:00:00-05:00'), tv: 'ABC · ESPN' },
]

export const STANDINGS: StandingRow[] = [
  { team: 'Cleveland', abbr: 'CLE', w: 19, l: 7, streak: 'W4' },
  { team: 'Detroit', abbr: 'DET', w: 18, l: 8, streak: 'W1' },
  { team: 'Boston', abbr: 'BOS', w: 17, l: 9, streak: 'L1' },
  { team: 'Orlando', abbr: 'ORL', w: 16, l: 10, streak: 'W2' },
  { team: 'Atlanta', abbr: 'ATL', w: 15, l: 11, streak: 'L2' },
  { team: 'Miami', abbr: 'MIA', w: 15, l: 12, streak: 'W1' },
  { team: 'New York', abbr: 'NYK', w: 15, l: 13, streak: 'L1' },
  { team: 'Philadelphia', abbr: 'PHI', w: 14, l: 12, streak: 'L1' },
  { team: 'Milwaukee', abbr: 'MIL', w: 13, l: 14, streak: 'W1' },
  { team: 'Toronto', abbr: 'TOR', w: 12, l: 14, streak: 'L3' },
  { team: 'Indiana', abbr: 'IND', w: 11, l: 15, streak: 'W2' },
  { team: 'Chicago', abbr: 'CHI', w: 10, l: 16, streak: 'L1' },
]

export const RUMORS: Rumor[] = [
  { id: 'r1', headline: 'Knicks shopping for a starting-caliber big', detail: 'With Mitchell Robinson gone, the front office is canvassing the league for size. Rim protection is the priority over spacing.', reporter: 'Marc Stein', outlet: 'The Stein Line', tier: 1, heat: 82, players: [], reportedAt: h(20) },
  { id: 'r2', headline: 'Kolek viewed as a keeper', detail: 'Teams have asked about the backup point guard. New York has been reluctant to include him in talks.', reporter: 'Marc Stein', outlet: 'The Stein Line', tier: 1, heat: 64, players: ['kolek'], reportedAt: h(22) },
  { id: 'r3', headline: 'McBride and Dadiet most likely to move', detail: 'League sources point to the two as the likeliest outgoing pieces in any midseason deal.', reporter: 'League sources', outlet: 'Bleacher Report', tier: 2, heat: 71, players: ['mcbride', 'dadiet'], reportedAt: h(30) },
  { id: 'r4', headline: 'Towns extension chatter heats up', detail: 'Speculation on talk radio about a long-term deal. No reporting yet that talks are active.', reporter: 'Talk radio', outlet: 'Aggregated', tier: 3, heat: 38, players: ['towns'], reportedAt: h(50) },
]

export const STORIES: Story[] = [
  { id: 's1', sourceId: 'athletic', title: 'How the champs plan to fix a 15-12 start', dek: 'Inside the film sessions, the rotation tweaks and the big-man search.', author: 'Beat reporter', url: 'https://www.nytimes.com/athletic/nba/team/knicks/', publishedAt: h(1.2), tags: ['analysis'], players: ['brunson', 'towns'], minutes: 9, hot: 94 },
  { id: 's2', sourceId: 'knicks', title: 'Game preview: Celtics at Knicks', dek: 'Injury report, probable starters and three things to watch tonight at the Garden.', url: 'https://www.nba.com/knicks/news', publishedAt: h(2), tags: ['game'], minutes: 4, hot: 88, body: [
    'The Knicks host Boston tonight at Madison Square Garden, looking to stack a second straight win after a blowout in Brooklyn.',
    'OG Anunoby is listed as questionable with left ankle soreness and will test it in warmups. Ariel Hukporti remains out.',
    'Three things to watch: the battle on the glass without a true backup center, Jalen Brunson against Boston’s switching, and whether the bench can hold the line in the second quarter.',
  ] },
  { id: 's3', sourceId: 'pnt', title: 'Film room: Hart at the five is back, and it works', dek: 'The small-ball lineup that won a title is quietly returning.', author: 'P&T staff', url: 'https://www.postingandtoasting.com', publishedAt: h(3.5), tags: ['analysis'], players: ['hart'], minutes: 7, hot: 76, body: [
    'Over the last four games the Knicks have played 41 minutes with Josh Hart as the nominal center, and they have won those minutes handily.',
    'It is not a full-time answer, but it buys time while the front office looks for size.',
  ] },
  { id: 's4', sourceId: 'reddit', title: '[Post Game Thread] Knicks dismantle the Nets 121-98', url: 'https://www.reddit.com/r/NYKnicks/', publishedAt: h(20), tags: ['game'], minutes: 2, hot: 91 },
  { id: 's5', sourceId: 'nypost', title: 'Anunoby a game-time decision against Boston', dek: 'The forward tweaked his ankle late in Brooklyn.', url: 'https://nypost.com/new-york-knicks/', publishedAt: h(4), tags: ['injury'], players: ['anunoby'], minutes: 3, hot: 80 },
  { id: 's6', sourceId: 'kftv', title: 'LIVE: Knicks vs Celtics pregame show', url: 'https://www.youtube.com/@KnicksFanTV', publishedAt: h(0.4), tags: ['game'], minutes: 60, hot: 70 },
  { id: 's7', sourceId: 'putback', title: 'Robinson’s gone. Who’s the big?', dek: 'Ian Begley on the trade market for centers and what it could cost.', url: 'https://sny.tv', publishedAt: h(9), tags: ['rumor'], minutes: 38, hot: 66 },
  { id: 's8', sourceId: 'espn', title: 'NBA power rankings: where the defending champs stand', url: 'https://www.espn.com/nba/', publishedAt: h(14), tags: ['feature'], minutes: 6, hot: 58 },
  { id: 's9', sourceId: 'kfs', title: 'Brunson’s pick-and-roll diet, charted', dek: 'He’s seeing more blitzes than any guard in the league. Here’s the counter.', url: 'https://knicksfilmschool.net', publishedAt: h(16), tags: ['analysis'], players: ['brunson'], minutes: 8, hot: 62, body: [
    'Opponents are sending two at Jalen Brunson on almost half of his ball screens, up sharply from last season.',
    'The counter has been Towns short-rolling into the middle of the floor, where his passing has turned blitzes into open corner threes.',
  ] },
  { id: 's10', sourceId: 'sny', title: 'Highlights: Bridges goes for 28 in Brooklyn return', url: 'https://sny.tv/teams/knicks', publishedAt: h(19), tags: ['highlight'], players: ['bridges'], minutes: 3, hot: 73 },
  { id: 's12', sourceId: 'lok', title: 'Is the bench the real problem?', url: 'https://www.lockedonpodcasts.com', publishedAt: h(26), tags: ['analysis'], minutes: 31, hot: 41 },
  { id: 's13', sourceId: 'daily-news', title: 'Ring night still echoes as the Knicks chase another run', url: 'https://www.nydailynews.com/sports/basketball/knicks/', publishedAt: h(30), tags: ['feature'], minutes: 6, hot: 45 },
  { id: 's15', sourceId: 'newsday', title: 'Kolek’s rise from No. 34 pick to untouchable', url: 'https://www.newsday.com/sports/basketball/knicks', publishedAt: h(40), tags: ['feature'], players: ['kolek'], minutes: 7, hot: 52 },
  { id: 's16', sourceId: 'msg', title: 'Knicks Game Night: full Brooklyn postgame', url: 'https://www.msgnetworks.com', publishedAt: h(19.5), tags: ['highlight', 'presser'], minutes: 22, hot: 48 },
]

// A scripted live game that the preview "plays" so Game Day feels alive.
export const LIVE_SCRIPT: LiveGame = {
  gameId: 'demo',
  opponent: 'Boston Celtics',
  oppAbbr: 'BOS',
  tv: 'MSG',
  period: 3,
  clock: '7:42',
  us: 78,
  them: 74,
  quarters: { us: [28, 31, 19], them: [26, 29, 19] },
  leaders: [
    { name: 'Brunson', line: '24 PTS · 6 AST' },
    { name: 'Towns', line: '17 PTS · 11 REB' },
    { name: 'Hart', line: '8 PTS · 9 REB · 5 AST' },
  ],
  plays: [
    { t: '7:42', text: 'Brunson step-back jumper from 18 ft', team: 'us' },
    { t: '8:10', text: 'Celtics three from the left wing', team: 'them' },
    { t: '8:36', text: 'Towns dunk, assist Hart', team: 'us' },
    { t: '9:02', text: 'Bridges steal and layup in transition', team: 'us' },
  ],
  winProb: 61,
}
