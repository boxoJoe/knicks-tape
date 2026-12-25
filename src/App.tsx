import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Icon } from './components/Icon'
import type { Story } from './data/types'
import { tap, thump } from './lib/haptics'
import { usePosture } from './lib/posture'
import { usePullToRefresh } from './lib/pullToRefresh'
import { refreshCrowd } from './data/crowd'
import { useBackToClose } from './lib/backSwipe'
import { ParadeMark } from './components/Skyline'
import { Beat } from './screens/Beat'
import { Saved } from './screens/Saved'
import { Watch } from './screens/Watch'
import { Reader } from './screens/Reader'
import { Rumors } from './screens/Rumors'
import { Sources } from './screens/Sources'
import { Rail, Today } from './screens/Today'
import { LiveWire, WirePane } from './screens/LiveWire'
import { Search, searchFor } from './screens/Search'
import { SidePane, type SideKind } from './components/SidePane'
import { Guard } from './components/Guard'
import { useWireBeside } from './components/WireView'
import { AppProvider, useApp } from './state'
import * as apps from './apps'
import { usePersistent } from './lib/storage'
import { aimAt, BRANDS, initialBrand, rememberBrand, type Brand } from './brand'
import { OctagonMark } from './components/Octagon'
import { GripMark } from './components/Course'
import { RoyalMark } from './components/RoyalBlue'
import { PinstripeMark } from './components/Pinstripe'
import { RegisterMark } from './screens/register/parts'
import { StripMark } from './components/StripArt'
import { CurrentsMark } from './screens/currents/parts'
const GridMapScreen = lazy(() => import('./screens/currents/GridMap'))
import { SnapMark } from './components/SnapArt'
import { HandleMark } from './screens/nba/parts'
import { ByteMark } from './components/ByteMark'
import { RiptideMark } from './components/RiptideArt'

// Screens, by app. Their code arrives when the app is opened (apps.ts).
const { GameDay, Schedule, Team, League, Scores } = apps.knicks.screens
const { FightNight, Events, Rankings, Fighters, MyPicks } = apps.ufc.screens
const { Leaderboard, GolfSchedule, GolfStandings, Tgl, Equipment, GolfWatch, MyPlayers } = apps.golf.screens
const { GiantsGameDay, GiantsSchedule, GiantsStandings, GiantsScores, GiantsRoster, GiantsStats, GiantsOffice } = apps.giants.screens
const { Ballpark, NyySchedule, NyyStandings, NyyStats, NyyMoves, NyyScores } = apps.nyy.screens
const { Briefing, RegisterRail, Wire, Opinion, Congress, Hearings, Elections, World, Signals } = apps.register.screens
const { StripAll, StripClassics, StripNews, StripRail, StripToday } = apps.strip.screens
const { CurrentsToday, Grid, Dockets, Meetings, Planning, Baaja, LargeLoads, Brattle, News, NewsRail } = apps.currents.screens
const { SnapGame, SnapScores, SnapSchedule, SnapStandings, SnapTeams, SnapStats, SnapFans, SnapMoves } = apps.snap.screens
const { NbaBeat, NbaRail, NbaToday, NbaWatch, NbaScores, NbaGame, NbaSchedule, NbaInjuries, NbaStandings, NbaStats, NbaPlayers } = apps.nba.screens
const { Tides, Mine, Find, Month, Live, Flow, Plan, RiptidePrefs } = apps.riptide.screens
const { ByteBriefing, ByteRail, ByteWire, Compute, ByteSecurity, Outages, Talk } = apps.byte.screens

type Route =
  | 'search' | 'ufc-search' | 'golf-search' | 'nyg-search' | 'nyy-search' | 'reg-search' | 'cur-search'
  | 'cur' | 'cur-map' | 'cur-grid' | 'cur-dockets' | 'cur-meetings' | 'cur-planning' | 'cur-baaja' | 'cur-loads' | 'cur-brattle' | 'cur-news' | 'cur-beat' | 'cur-saved' | 'cur-sources'
  | 'today' | 'wire' | 'scores' | 'watch' | 'beat' | 'schedule' | 'league' | 'game' | 'team' | 'rumors' | 'saved' | 'sources'
  | 'ufc' | 'ufc-fight' | 'ufc-events' | 'ufc-beat' | 'ufc-watch' | 'ufc-rankings' | 'ufc-fighters' | 'ufc-picks' | 'ufc-rumors' | 'ufc-saved' | 'ufc-sources'
  | 'golf' | 'golf-board' | 'golf-schedule' | 'golf-standings' | 'golf-tgl' | 'golf-gear' | 'golf-watch' | 'golf-beat' | 'golf-mine' | 'golf-saved' | 'golf-sources'
  | 'nyg' | 'nyg-game' | 'nyg-scores' | 'nyg-standings' | 'nyg-schedule' | 'nyg-watch' | 'nyg-roster' | 'nyg-stats' | 'nyg-office' | 'nyg-rumors' | 'nyg-saved' | 'nyg-sources'
  | 'reg' | 'reg-wire' | 'reg-opinion' | 'reg-congress' | 'reg-hearings' | 'reg-elections' | 'reg-world' | 'reg-signals' | 'reg-saved' | 'reg-sources'
  | 'strip' | 'strip-classics' | 'strip-all' | 'strip-news' | 'strip-beat' | 'strip-saved' | 'strip-sources'
  | 'snap' | 'snap-search' | 'snap-scores' | 'snap-game' | 'snap-schedule' | 'snap-standings' | 'snap-teams' | 'snap-stats' | 'snap-watch' | 'snap-fans' | 'snap-moves' | 'snap-saved' | 'snap-sources'
  | 'nba' | 'nba-search' | 'nba-scores' | 'nba-game' | 'nba-schedule' | 'nba-standings' | 'nba-players' | 'nba-stats' | 'nba-injuries' | 'nba-watch' | 'nba-beat' | 'nba-rumors' | 'nba-saved' | 'nba-sources'
  | 'nyy' | 'nyy-game' | 'nyy-scores' | 'nyy-schedule' | 'nyy-standings' | 'nyy-stats' | 'nyy-stove' | 'nyy-beat' | 'nyy-watch' | 'nyy-saved' | 'nyy-sources'
  | 'rip' | 'rip-mine' | 'rip-find' | 'rip-live' | 'rip-month' | 'rip-plan' | 'rip-flow' | 'rip-sources'
  | 'byte' | 'byte-search' | 'byte-wire' | 'byte-compute' | 'byte-security' | 'byte-outages' | 'byte-talk' | 'byte-saved' | 'byte-sources'
type NavItem = { id: Route; label: string; icon: string; title: string; short?: string } // short: label in the phone tab bar

const KNICKS_NAV: NavItem[] = [
  { id: 'today', label: 'Today', icon: 'today', title: 'Today' },
  { id: 'search', label: 'Search', icon: 'search', title: 'Search' },
  { id: 'wire', label: 'Live wire', short: 'Wire', icon: 'wire', title: 'Live wire' },
  { id: 'scores', label: 'Scores', icon: 'game', title: 'NBA scores' },
  { id: 'watch', label: 'Watch', icon: 'media', title: 'Watch' },
  { id: 'beat', label: 'The beat', icon: 'chat', title: 'The beat' },
  { id: 'schedule', label: 'Schedule', icon: 'schedule', title: 'Schedule' },
  { id: 'league', label: 'Standings', icon: 'trophy', title: 'NBA standings' },
  { id: 'game', label: 'Game Day', icon: 'tv', title: 'Game Day' },
  { id: 'team', label: 'Stats', icon: 'team', title: 'Knicks stats' },
  { id: 'rumors', label: 'Rumors', icon: 'rumor', title: 'Rumor mill' },
  { id: 'saved', label: 'Saved', icon: 'saved', title: 'Saved' },
  { id: 'sources', label: 'Settings', icon: 'sources', title: 'Settings' },
]
const UFC_NAV: NavItem[] = [
  { id: 'ufc', label: 'Today', icon: 'today', title: 'Today' },
  { id: 'ufc-search', label: 'Search', icon: 'search', title: 'Search' },
  { id: 'ufc-fight', label: 'Fight Night', short: 'Fight', icon: 'tv', title: 'Fight Night' },
  { id: 'ufc-events', label: 'Events', icon: 'schedule', title: 'Events & results' },
  { id: 'ufc-beat', label: 'The beat', icon: 'chat', title: 'The beat' },
  { id: 'ufc-watch', label: 'Watch', icon: 'media', title: 'Watch' },
  { id: 'ufc-rankings', label: 'Rankings', icon: 'trophy', title: 'UFC rankings' },
  { id: 'ufc-fighters', label: 'Fighters', icon: 'team', title: 'Fighters' },
  { id: 'ufc-picks', label: 'My picks', icon: 'check', title: 'My picks' },
  { id: 'ufc-rumors', label: 'Rumors', icon: 'rumor', title: 'Booking rumors' },
  { id: 'ufc-saved', label: 'Saved', icon: 'saved', title: 'Saved' },
  { id: 'ufc-sources', label: 'Settings', icon: 'sources', title: 'Settings' },
]
const GOLF_NAV: NavItem[] = [
  { id: 'golf', label: 'Today', icon: 'today', title: 'Today' },
  { id: 'golf-search', label: 'Search', icon: 'search', title: 'Search' },
  { id: 'golf-board', label: 'Leaderboard', short: 'Board', icon: 'flag', title: 'Leaderboard' },
  { id: 'golf-gear', label: 'Gear', icon: 'club', title: 'Equipment' },
  { id: 'golf-watch', label: 'Watch', icon: 'media', title: 'Watch' },
  { id: 'golf-schedule', label: 'Schedule', icon: 'schedule', title: 'Schedule & results' },
  { id: 'golf-standings', label: 'Rankings', icon: 'trophy', title: 'Rankings & season races' },
  { id: 'golf-tgl', label: 'TGL', icon: 'grid', title: 'TGL & WTGL' },
  { id: 'golf-mine', label: 'My players', icon: 'star', title: 'My players' },
  { id: 'golf-beat', label: 'The beat', icon: 'chat', title: 'The beat' },
  { id: 'golf-saved', label: 'Saved', icon: 'saved', title: 'Saved' },
  { id: 'golf-sources', label: 'Settings', icon: 'sources', title: 'Settings' },
]
const GIANTS_NAV: NavItem[] = [
  { id: 'nyg', label: 'Today', icon: 'today', title: 'Today' },
  { id: 'nyg-search', label: 'Search', icon: 'search', title: 'Search' },
  { id: 'nyg-game', label: 'Game Day', icon: 'football', title: 'Game Day' },
  { id: 'nyg-scores', label: 'Scores', icon: 'grid', title: 'NFL scores' },
  { id: 'nyg-standings', label: 'Standings', icon: 'trophy', title: 'Standings & playoff picture' },
  { id: 'nyg-schedule', label: 'Schedule', icon: 'schedule', title: 'Schedule' },
  { id: 'nyg-watch', label: 'Watch', icon: 'media', title: 'Watch' },
  { id: 'nyg-roster', label: 'Depth chart', icon: 'team', title: 'Depth chart & injuries' },
  { id: 'nyg-stats', label: 'Stats', icon: 'spark', title: 'Giants stats' },
  { id: 'nyg-office', label: 'Front office', icon: 'star', title: 'Cap, free agents & draft' },
  { id: 'nyg-rumors', label: 'Rumors', icon: 'rumor', title: 'Moves & rumors' },
  { id: 'nyg-saved', label: 'Saved', icon: 'saved', title: 'Saved' },
  { id: 'nyg-sources', label: 'Settings', icon: 'sources', title: 'Settings' },
]
const NYY_NAV: NavItem[] = [
  { id: 'nyy', label: 'Today', icon: 'today', title: 'Today' },
  { id: 'nyy-search', label: 'Search', icon: 'search', title: 'Search' },
  { id: 'nyy-game', label: 'Game Day', icon: 'tv', title: 'Game Day' },
  { id: 'nyy-schedule', label: 'Schedule', icon: 'schedule', title: 'Schedule & results' },
  { id: 'nyy-stats', label: 'Stats', icon: 'team', title: 'Yankees stats' },
  { id: 'nyy-stove', label: 'Hot stove', icon: 'rumor', title: 'Hot stove' },
  { id: 'nyy-standings', label: 'Standings', icon: 'trophy', title: 'MLB standings' },
  { id: 'nyy-scores', label: 'Scores', icon: 'grid', title: 'MLB scores' },
  { id: 'nyy-beat', label: 'The beat', icon: 'chat', title: 'The beat' },
  { id: 'nyy-watch', label: 'Watch', icon: 'media', title: 'Watch' },
  { id: 'nyy-saved', label: 'Saved', icon: 'saved', title: 'Saved' },
  { id: 'nyy-sources', label: 'Settings', icon: 'sources', title: 'Settings' },
]
// The Snap: the whole NFL, every game's gamecast, narrowed to the fan's teams when picked.
const SNAP_NAV: NavItem[] = [
  { id: 'snap', label: 'Today', icon: 'today', title: 'Today' },
  { id: 'snap-search', label: 'Search', icon: 'search', title: 'Search' },
  { id: 'snap-scores', label: 'Scores', icon: 'grid', title: 'NFL scores' },
  { id: 'snap-game', label: 'Gamecast', short: 'Game', icon: 'football', title: 'Gamecast' },
  { id: 'snap-schedule', label: 'Schedule', icon: 'schedule', title: 'Schedule' },
  { id: 'snap-standings', label: 'Standings', icon: 'trophy', title: 'Standings & playoff picture' },
  { id: 'snap-teams', label: 'Teams', icon: 'team', title: 'Teams' },
  { id: 'snap-stats', label: 'Stats', icon: 'spark', title: 'League stats' },
  { id: 'snap-watch', label: 'Watch', icon: 'media', title: 'Watch' },
  { id: 'snap-fans', label: 'Fans', icon: 'chat', title: 'Fans' },
  { id: 'snap-moves', label: 'Moves', icon: 'rumor', title: 'Moves & rumors' },
  { id: 'snap-saved', label: 'Saved', icon: 'saved', title: 'Saved' },
  { id: 'snap-sources', label: 'Settings', icon: 'sources', title: 'Settings' },
]
// The Handle: every NBA team. Knicks Tape's reader and layout, for the whole league, narrowed by a team picker.
const NBA_NAV: NavItem[] = [
  { id: 'nba', label: 'Today', icon: 'today', title: 'Today' },
  { id: 'nba-scores', label: 'Scores', icon: 'grid', title: 'NBA scores' },
  { id: 'nba-game', label: 'Gamecast', short: 'Game', icon: 'tv', title: 'Gamecast' },
  { id: 'nba-search', label: 'Search', icon: 'search', title: 'Search' },
  { id: 'nba-watch', label: 'Watch', icon: 'media', title: 'Watch' },
  { id: 'nba-standings', label: 'Standings', icon: 'trophy', title: 'NBA standings' },
  { id: 'nba-schedule', label: 'Schedule', icon: 'schedule', title: 'Schedule' },
  { id: 'nba-players', label: 'Players', icon: 'team', title: 'Rosters & player stats' },
  { id: 'nba-stats', label: 'Stats', icon: 'spark', title: 'Leaders & team stats' },
  { id: 'nba-injuries', label: 'Injuries', icon: 'rumor', title: 'Injury report' },
  { id: 'nba-beat', label: 'The beat', icon: 'chat', title: 'The beat' },
  { id: 'nba-rumors', label: 'Rumors', icon: 'rumor', title: 'Trades & rumors' },
  { id: 'nba-saved', label: 'Saved', icon: 'saved', title: 'Saved' },
  { id: 'nba-sources', label: 'Settings', icon: 'sources', title: 'Settings' },
]
// The Register: news, politics and world affairs. Reading first, not video.
const REGISTER_NAV: NavItem[] = [
  { id: 'reg', label: 'Briefing', icon: 'today', title: 'Briefing' },
  { id: 'reg-search', label: 'Search', icon: 'search', title: 'Search' },
  { id: 'reg-wire', label: 'Live wire', short: 'Wire', icon: 'wire', title: 'Live wire' },
  { id: 'reg-opinion', label: 'Opinion', icon: 'quote', title: 'Opinion' },
  { id: 'reg-congress', label: 'Congress', icon: 'capitol', title: 'Congress & White House' },
  { id: 'reg-world', label: 'World', icon: 'globe', title: 'World' },
  { id: 'reg-signals', label: 'Signals', icon: 'pulse', title: 'Signals' },
  { id: 'reg-hearings', label: 'Hearings', icon: 'gavel', title: 'Hearings & testimony' },
  { id: 'reg-elections', label: 'Elections', icon: 'ballot', title: 'Elections' },
  { id: 'reg-saved', label: 'Saved', icon: 'saved', title: 'Saved' },
  { id: 'reg-sources', label: 'Settings', icon: 'sources', title: 'Settings' },
]
// Currents: the electricity industry. Grid operations, FERC, stakeholder processes, planning, Brattle.
const CURRENTS_NAV: NavItem[] = [
  { id: 'cur', label: 'Today', icon: 'today', title: 'Today' },
  { id: 'cur-search', label: 'Search', icon: 'search', title: 'Search' },
  { id: 'cur-map', label: 'Map', icon: 'globe', title: 'Live grid map' },
  { id: 'cur-grid', label: 'Grid', icon: 'bolt', title: 'Grid operations' },
  { id: 'cur-dockets', label: 'FERC dockets', short: 'Dockets', icon: 'gavel', title: 'FERC dockets & deadlines' },
  { id: 'cur-meetings', label: 'Meetings', icon: 'schedule', title: 'Stakeholder meetings' },
  { id: 'cur-brattle', label: 'Brattle', icon: 'briefcase', title: 'Brattle in the news' },
  { id: 'cur-planning', label: 'Planning', icon: 'tower', title: 'Transmission planning' },
  { id: 'cur-baaja', label: 'BAAJA', icon: 'capitol', title: 'What BAAJA requires' },
  { id: 'cur-loads', label: 'Large loads', short: 'Loads', icon: 'plug', title: 'Large loads' },
  { id: 'cur-news', label: 'News', icon: 'wire', title: 'News' },
  { id: 'cur-beat', label: 'The beat', icon: 'chat', title: 'The beat' },
  { id: 'cur-saved', label: 'Saved', icon: 'saved', title: 'Saved' },
  { id: 'cur-sources', label: 'Settings', icon: 'sources', title: 'Settings' },
]
// The Strip: the daily funnies. One refresh a day.
const STRIP_NAV: NavItem[] = [
  { id: 'strip', label: 'Today', icon: 'today', title: 'Today' },
  { id: 'strip-classics', label: 'Classics', icon: 'star', title: 'Classics' },
  { id: 'strip-all', label: 'All strips', icon: 'grid', title: 'All strips' },
  { id: 'strip-news', label: 'News', icon: 'wire', title: 'Funnies news' },
  { id: 'strip-beat', label: 'Cartoonists', icon: 'chat', title: 'Cartoonists' },
  { id: 'strip-saved', label: 'Saved', icon: 'saved', title: 'Saved' },
  { id: 'strip-sources', label: 'Settings', icon: 'sources', title: 'Settings' },
]
// Riptide: tides, gauges and currents for every NOAA station, around the reader's favorites.
const RIPTIDE_NAV: NavItem[] = [
  { id: 'rip', label: 'Tides', icon: 'wave', title: 'Tides' },
  { id: 'rip-mine', label: 'My stations', short: 'Mine', icon: 'star', title: 'My stations' },
  { id: 'rip-find', label: 'Find', icon: 'pin', title: 'Find a station' },
  { id: 'rip-live', label: 'Conditions', short: 'Live', icon: 'wind', title: 'Conditions' },
  { id: 'rip-month', label: 'Month', icon: 'schedule', title: 'Month & king tides' },
  { id: 'rip-plan', label: 'Best times', icon: 'clock', title: 'Best times' },
  { id: 'rip-flow', label: 'Currents', icon: 'swirl', title: 'Tidal currents' },
  { id: 'rip-sources', label: 'Settings', icon: 'sources', title: 'Settings' },
]
// The Byte: technology news, with what computing costs, what is broken and what is under attack.
const BYTE_NAV: NavItem[] = [
  { id: 'byte', label: 'Briefing', icon: 'today', title: 'Briefing' },
  { id: 'byte-search', label: 'Search', icon: 'search', title: 'Search' },
  { id: 'byte-wire', label: 'Live wire', short: 'Wire', icon: 'wire', title: 'Live wire' },
  { id: 'byte-compute', label: 'Compute', icon: 'chip', title: 'Compute prices' },
  { id: 'byte-security', label: 'Security', icon: 'lock', title: 'Security' },
  { id: 'byte-outages', label: 'Outages', icon: 'pulse', title: 'Outages' },
  { id: 'byte-talk', label: 'Discussions', short: 'Talk', icon: 'chat', title: 'Discussions' },
  { id: 'byte-saved', label: 'Saved', icon: 'saved', title: 'Saved' },
  { id: 'byte-sources', label: 'Settings', icon: 'sources', title: 'Settings' },
]
const LAYOUT: Record<Brand, { nav: NavItem[]; tabs: Route[]; reader: Route[]; home: Route }> = {
  knicks: { nav: KNICKS_NAV, tabs: ['today', 'search', 'wire', 'scores', 'beat', 'watch'], reader: ['today', 'search', 'wire', 'saved', 'rumors'], home: 'today' },
  ufc: { nav: UFC_NAV, tabs: ['ufc', 'ufc-search', 'ufc-fight', 'ufc-events', 'ufc-beat', 'ufc-watch'], reader: ['ufc', 'ufc-search', 'ufc-saved', 'ufc-rumors'], home: 'ufc' },
  nba: { nav: NBA_NAV, tabs: ['nba', 'nba-scores', 'nba-game', 'nba-search', 'nba-watch', 'nba-standings'], reader: ['nba', 'nba-search', 'nba-saved', 'nba-rumors'], home: 'nba' },
  nyy: { nav: NYY_NAV, tabs: ['nyy', 'nyy-search', 'nyy-game', 'nyy-schedule', 'nyy-stats', 'nyy-stove'], reader: ['nyy', 'nyy-search', 'nyy-saved', 'nyy-stove'], home: 'nyy' },
  register: { nav: REGISTER_NAV, tabs: ['reg', 'reg-search', 'reg-wire', 'reg-congress', 'reg-world', 'reg-signals'], reader: ['reg', 'reg-search', 'reg-wire', 'reg-opinion', 'reg-congress', 'reg-world', 'reg-signals', 'reg-hearings', 'reg-elections', 'reg-saved'], home: 'reg' },
  currents: { nav: CURRENTS_NAV, tabs: ['cur', 'cur-search', 'cur-map', 'cur-grid', 'cur-dockets', 'cur-brattle'], reader: ['cur', 'cur-search', 'cur-dockets', 'cur-meetings', 'cur-planning', 'cur-baaja', 'cur-brattle', 'cur-news', 'cur-saved'], home: 'cur' },
  strip: { nav: STRIP_NAV, tabs: ['strip', 'strip-classics', 'strip-all', 'strip-news'], reader: ['strip', 'strip-news', 'strip-saved'], home: 'strip' },
  golf: { nav: GOLF_NAV, tabs: ['golf', 'golf-search', 'golf-board', 'golf-gear', 'golf-watch', 'golf-standings'], reader: ['golf', 'golf-search', 'golf-saved', 'golf-gear'], home: 'golf' },
  snap: { nav: SNAP_NAV, tabs: ['snap', 'snap-search', 'snap-scores', 'snap-game', 'snap-schedule', 'snap-standings'], reader: ['snap', 'snap-search', 'snap-saved', 'snap-moves'], home: 'snap' },
  giants: { nav: GIANTS_NAV, tabs: ['nyg', 'nyg-search', 'nyg-game', 'nyg-scores', 'nyg-standings', 'nyg-schedule'], reader: ['nyg', 'nyg-search', 'nyg-saved', 'nyg-rumors'], home: 'nyg' },
  riptide: { nav: RIPTIDE_NAV, tabs: ['rip', 'rip-mine', 'rip-find', 'rip-live', 'rip-month', 'rip-plan'], reader: [], home: 'rip' },
  byte: { nav: BYTE_NAV, tabs: ['byte', 'byte-search', 'byte-wire', 'byte-compute', 'byte-security', 'byte-outages'], reader: ['byte', 'byte-search', 'byte-wire', 'byte-compute', 'byte-security', 'byte-outages', 'byte-saved'], home: 'byte' },
}


// Inner display, landscape. Data-heavy sections use the whole screen until a story is opened beside them.
const FULL_UNTIL_READ: Route[] = ['cur', 'cur-dockets', 'cur-meetings', 'cur-planning', 'cur-baaja', 'cur-brattle', 'reg-opinion', 'reg-congress', 'reg-world', 'reg-signals', 'reg-hearings', 'reg-elections', 'byte-compute', 'byte-security', 'byte-outages']
// Lists keep the reading pane; this is what it shows until a story is picked.
const sideKind = (r: Route): SideKind => (/search$/.test(r) ? 'search' : /wire$/.test(r) ? 'wire' : /saved$/.test(r) ? 'saved' : /(rumors|moves|stove)$/.test(r) ? 'rumors' : 'news')

// Order of the apps in the logo switcher (Joe, 2026-12-20).
const SWITCH_ORDER: Brand[] = ['knicks', 'nba', 'register', 'byte', 'currents', 'golf', 'giants', 'snap', 'nyy', 'ufc', 'strip', 'riptide']

const fromHash = (brand: Brand): Route => {
  // The Register's beat is part of its wire now; old links still land there.
  const h = location.hash.slice(1).replace(/^reg-beat$/, 'reg-wire') as Route
  const L = LAYOUT[brand]
  return L.nav.some((n) => n.id === h) ? h : L.home
}
/** Going back can land on an address left by another app. Give it this app's, or a reload would open that one. */
const settleHash = (brand: Brand) => {
  const h = location.hash.slice(1)
  const u = new URL(location.href)
  u.searchParams.delete('app') // it picked the app to open; from here on the address follows the app on screen
  if (h && h !== 'reg-beat' && !LAYOUT[brand].nav.some((n) => n.id === h)) u.hash = LAYOUT[brand].home
  if (u.href !== location.href) history.replaceState(history.state, '', u)
}

const defaultOrder = (nav: NavItem[], tabs: Route[]) => [...tabs, ...nav.map((n) => n.id).filter((id) => !tabs.includes(id))]
function orderNav(nav: NavItem[], tabs: Route[], saved: Route[]): NavItem[] {
  const ids = defaultOrder(nav, tabs)
  const keep = saved.filter((id) => ids.includes(id))
  return [...keep, ...ids.filter((id) => !keep.includes(id))].map((id) => nav.find((n) => n.id === id)!)
}

function BrandMark({ brand, size }: { brand: Brand; size: number }) {
  return brand === 'ufc' ? <OctagonMark size={size} /> : brand === 'golf' ? <GripMark size={size} /> : brand === 'giants' ? <RoyalMark size={size} /> : brand === 'nyy' ? <PinstripeMark size={size} /> : brand === 'register' ? <RegisterMark size={size} /> : brand === 'strip' ? <StripMark size={size} /> : brand === 'currents' ? <CurrentsMark size={size} /> : brand === 'snap' ? <SnapMark size={size} /> : brand === 'nba' ? <HandleMark size={size} /> : brand === 'byte' ? <ByteMark size={size} /> : brand === 'riptide' ? <RiptideMark size={size} /> : <ParadeMark size={size} />
}

// "Bing bong" – two notes, high then low. Only ever runs from a tap.
function bingBong() {
  try {
    const ctx = new AudioContext()
    ;[
      [880, 0],
      [587, 0.28],
    ].forEach(([f, t]) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'triangle'
      o.frequency.value = f
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t)
      g.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.5)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + t)
      o.stop(ctx.currentTime + t + 0.55)
    })
  } catch {
    /* audio not available */
  }
}

function Shell({ brand, switchTo, going, stuck }: { brand: Brand; switchTo: (b: Brand) => void; going: Brand | null; stuck: Brand | null }) {
  const { posture, tabletop, setTabletop } = usePosture()
  const L = LAYOUT[brand]
  // Section order: Joe can rearrange it in Settings (saved per app on this
  // device). The first few go in the folded tab bar, the rest under More;
  // unfolded, all of them sit in the bottom bar in this order.
  const [saved, setOrder] = usePersistent<Route[]>(BRANDS[brand].keys + 'navOrder', [])
  const NAV = orderNav(L.nav, L.tabs, saved)
  const TABS = NAV.slice(0, L.tabs.length).map((n) => n.id)
  const READER_ROUTES = L.reader
  const [route, setRoute] = useState<Route>(() => fromHash(brand))
  const [picker, setPicker] = useState(false)
  const [story, setStory] = useState<Story | null>(null)
  const [more, setMore] = useState(false)
  // Unfolded: every section sits in a labeled bar along the bottom. When the
  // labels don't all fit it scrolls sideways; keep the current one in view.
  const dockRef = useRef<HTMLElement>(null)
  useEffect(() => {
    dockRef.current?.querySelector<HTMLElement>('.tab.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [route, posture])
  const [bb, setBb] = useState(0)
  const app = useApp()
  const { refresh, feed } = app
  // Pull to refresh also reloads the crowd (fan reactions) on Game Day.
  const pullRefresh = useCallback(() => Promise.all([refresh(), refreshCrowd()]), [refresh])
  useBackToClose(story !== null, () => setStory(null))
  const contentEl = useCallback(() => document.querySelector<HTMLElement>('.content'), [])
  const ptr = usePullToRefresh(contentEl, pullRefresh, !['saved', 'sources', 'ufc-saved', 'ufc-sources', 'ufc-picks', 'golf-saved', 'golf-sources', 'golf-mine', 'nyy-saved', 'nyy-sources', 'nyg-saved', 'nyg-sources', 'reg-saved', 'reg-sources', 'strip-saved', 'strip-sources', 'strip-all', 'cur-saved', 'cur-sources', 'cur-map', 'snap-saved', 'snap-sources', 'nba-saved', 'nba-sources', 'rip-find', 'rip-sources', 'byte-saved', 'byte-sources'].includes(route), tap)
  // The logo: bing bong, then the app switcher.
  const onLogo = () => {
    bingBong()
    thump()
    setBb((n) => n + 1)
    setMore(false)
    setPicker(true)
  }

  useEffect(() => {
    const on = () => {
      settleHash(brand)
      setRoute(fromHash(brand))
    }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [brand])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setStory(null)
        setMore(false)
        setPicker(false)
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  const go = (r: Route) => {
    tap()
    setMore(false)
    if (r !== route) setStory(null)
    location.hash = r
    setRoute(r)
    document.querySelector('.content')?.scrollTo({ top: 0 })
  }

  const [wireBeside] = useWireBeside()
  const fullUntilRead = FULL_UNTIL_READ.includes(route) || (/wire$/.test(route) && !wireBeside)
  const split = posture === 'wide' && READER_ROUTES.includes(route) && !(fullUntilRead && !story)
  const sheet = !split && story !== null
  // Opening the reader beside a full-width section narrows it: keep what was tapped under the finger.
  const tapped = useRef<{ el: Element; y: number } | null>(null)
  const open = (s: Story) => {
    tap()
    setStory(s)
  }
  useEffect(() => {
    const box = document.querySelector<HTMLElement>('.content')
    if (!box || !(FULL_UNTIL_READ.includes(route) || /wire$/.test(route))) return
    const t = tapped.current
    if (t?.el.matches('.wire-view')) return // the switch sits at the top: nothing to keep in place
    // Two frames: columns re-flow to the new width first.
    let f = requestAnimationFrame(() => {
      f = requestAnimationFrame(() => {
        const el = t && box.contains(t.el) ? t.el : split ? box.querySelector('.story.active, .wire-story.on, .lw-story.on') : null
        if (!el) return
        const shift = el.getBoundingClientRect().top - (t?.y ?? 160)
        if (Math.abs(shift) > 4) box.scrollTo({ top: box.scrollTop + shift, behavior: 'instant' })
      })
    })
    return () => cancelAnimationFrame(f)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [split])
  const nav = NAV.find((n) => n.id === route)!
  // Pages that open on their own masthead: the logo floats over it.
  const masthead = route === L.home || route === 'cur-news'

  const screen = (() => {
    switch (route) {
      case 'search':
      case 'ufc-search':
      case 'golf-search':
      case 'nyg-search':
      case 'nyy-search':
      case 'reg-search':
      case 'cur-search':
      case 'snap-search':
      case 'nba-search':
      case 'byte-search':
        return <Search open={open} activeId={story?.id} go={(r) => go(r as Route)} />
      case 'today':
        return <Today open={open} activeId={story?.id} wide={posture === 'wide'} />
      case 'wire':
        return <LiveWire open={open} activeId={story?.id} wide={posture === 'wide' && !story} />
      case 'watch':
        return <Watch />
      case 'beat':
        return <Beat open={open} activeId={story?.id} />
      case 'game':
        return <GameDay tabletop={tabletop} setTabletop={setTabletop} />
      case 'schedule':
        return <Schedule />
      case 'scores':
        return <Scores />
      case 'league':
        return <League />
      case 'team':
        return <Team />
      case 'rumors':
        return <Rumors open={open} activeId={story?.id} />
      case 'saved':
        return <Saved open={open} activeId={story?.id} />
      case 'sources':
      case 'ufc-sources':
      case 'golf-sources':
      case 'nyg-sources':
      case 'nyy-sources':
      case 'reg-sources':
      case 'strip-sources':
      case 'cur-sources':
      case 'snap-sources':
      case 'nba-sources':
      case 'rip-sources':
      case 'byte-sources':
        return (
          <Sources sections={NAV} tabCount={L.tabs.length} onOrder={(ids) => setOrder(ids as Route[])} onReset={() => setOrder([])}>
            {brand === 'riptide' && <RiptidePrefs />}
          </Sources>
        )
      case 'nba':
        return <NbaToday open={open} activeId={story?.id} wide={posture === 'wide'} />
      case 'nba-scores':
        return <NbaScores />
      case 'nba-game':
        return <NbaGame tabletop={tabletop} setTabletop={setTabletop} wide={posture !== 'folded'} />
      case 'nba-schedule':
        return <NbaSchedule />
      case 'nba-standings':
        return <NbaStandings />
      case 'nba-players':
        return <NbaPlayers />
      case 'nba-stats':
        return <NbaStats />
      case 'nba-injuries':
        return <NbaInjuries />
      case 'nba-watch':
        return <NbaWatch />
      case 'nba-beat':
        return <NbaBeat />
      case 'nba-rumors':
        return <Rumors open={open} activeId={story?.id} />
      case 'nba-saved':
        return <Saved open={open} activeId={story?.id} />
      case 'byte':
        return <ByteBriefing open={open} activeId={story?.id} wide={posture === 'wide'} go={(r) => go(r as Route)} />
      case 'byte-wire':
        return <ByteWire open={open} activeId={story?.id} wide={posture === 'wide' && !story} />
      case 'byte-compute':
        return <Compute open={open} activeId={story?.id} />
      case 'byte-security':
        return <ByteSecurity open={open} activeId={story?.id} />
      case 'byte-outages':
        return <Outages open={open} activeId={story?.id} />
      case 'byte-talk':
        return <Talk />
      case 'byte-saved':
        return <Saved open={open} activeId={story?.id} />
      case 'rip':
        return <Tides go={(r) => go(r as Route)} />
      case 'rip-mine':
        return <Mine go={(r) => go(r as Route)} />
      case 'rip-find':
        return <Find go={(r) => go(r as Route)} />
      case 'rip-live':
        return <Live go={(r) => go(r as Route)} />
      case 'rip-month':
        return <Month go={(r) => go(r as Route)} />
      case 'rip-plan':
        return <Plan go={(r) => go(r as Route)} />
      case 'rip-flow':
        return <Flow go={(r) => go(r as Route)} />
      case 'cur':
        return <CurrentsToday open={open} activeId={story?.id} wide={posture === 'wide'} go={(r) => go(r as Route)} />
      case 'cur-map':
        return (
          <Suspense fallback={<p className="empty">Loading the map…</p>}>
            <GridMapScreen go={(r) => go(r as Route)} />
          </Suspense>
        )
      case 'cur-grid':
        return <Grid go={(r) => go(r as Route)} />
      case 'cur-dockets':
        return <Dockets open={open} activeId={story?.id} go={(r) => go(r as Route)} />
      case 'cur-meetings':
        return <Meetings open={open} activeId={story?.id} />
      case 'cur-planning':
        return <Planning open={open} activeId={story?.id} go={(r) => go(r as Route)} />
      case 'cur-baaja':
        return <Baaja open={open} activeId={story?.id} />
      case 'cur-loads':
        return <LargeLoads go={(r) => go(r as Route)} />
      case 'cur-brattle':
        return <Brattle open={open} activeId={story?.id} />
      case 'cur-news':
        return <News open={open} activeId={story?.id} wide={posture === 'wide'} go={(r) => go(r as Route)} />
      case 'cur-beat':
        return <Beat open={open} activeId={story?.id} />
      case 'cur-saved':
        return <Saved open={open} activeId={story?.id} />
      case 'strip':
        return <StripToday open={open} activeId={story?.id} go={(r) => go(r as Route)} wide={posture === 'wide'} />
      case 'strip-classics':
        return <StripClassics />
      case 'strip-all':
        return <StripAll />
      case 'strip-news':
        return <StripNews open={open} activeId={story?.id} />
      case 'strip-beat':
        return <Beat open={open} activeId={story?.id} />
      case 'strip-saved':
        return <Saved open={open} activeId={story?.id} />
      case 'reg':
        return <Briefing open={open} activeId={story?.id} wide={posture === 'wide'} go={(r) => go(r as Route)} />
      case 'reg-wire':
        return <Wire open={open} activeId={story?.id} wide={posture === 'wide' && !story} />
      case 'reg-opinion':
        return <Opinion open={open} activeId={story?.id} />
      case 'reg-congress':
        return <Congress open={open} activeId={story?.id} />
      case 'reg-hearings':
        return <Hearings open={open} activeId={story?.id} />
      case 'reg-elections':
        return <Elections open={open} activeId={story?.id} />
      case 'reg-world':
        return <World open={open} activeId={story?.id} />
      case 'reg-signals':
        return <Signals open={open} activeId={story?.id} />
      case 'reg-saved':
        return <Saved open={open} activeId={story?.id} />
      case 'nyy':
        return <Today open={open} activeId={story?.id} wide={posture === 'wide'} />
      case 'nyy-game':
        return <Ballpark tabletop={tabletop} setTabletop={setTabletop} />
      case 'nyy-schedule':
        return <NyySchedule go={(r) => go(r as Route)} />
      case 'nyy-stats':
        return <NyyStats />
      case 'nyy-stove':
        return <NyyMoves open={open} activeId={story?.id} />
      case 'nyy-standings':
        return <NyyStandings />
      case 'nyy-scores':
        return <NyyScores />
      case 'nyy-beat':
        return <Beat open={open} activeId={story?.id} />
      case 'nyy-watch':
        return <Watch />
      case 'nyy-saved':
        return <Saved open={open} activeId={story?.id} />
      case 'golf':
        return <Today open={open} activeId={story?.id} wide={posture === 'wide'} />
      case 'golf-board':
        return <Leaderboard wide={posture !== 'folded'} />
      case 'golf-schedule':
        return <GolfSchedule go={(r) => go(r as Route)} />
      case 'golf-standings':
        return <GolfStandings />
      case 'golf-tgl':
        return <Tgl />
      case 'golf-gear':
        return <Equipment open={open} activeId={story?.id} />
      case 'golf-watch':
        return <GolfWatch />
      case 'golf-beat':
        return <Beat open={open} activeId={story?.id} />
      case 'golf-mine':
        return <MyPlayers />
      case 'golf-saved':
        return <Saved open={open} activeId={story?.id} />
      case 'nyg':
        return <Today open={open} activeId={story?.id} wide={posture === 'wide'} />
      case 'nyg-game':
        return <GiantsGameDay tabletop={tabletop} setTabletop={setTabletop} />
      case 'nyg-scores':
        return <GiantsScores />
      case 'nyg-standings':
        return <GiantsStandings />
      case 'nyg-schedule':
        return <GiantsSchedule />
      case 'nyg-watch':
        return <Watch />
      case 'nyg-roster':
        return <GiantsRoster />
      case 'nyg-stats':
        return <GiantsStats />
      case 'nyg-office':
        return <GiantsOffice />
      case 'nyg-rumors':
        return <Rumors open={open} activeId={story?.id} />
      case 'nyg-saved':
        return <Saved open={open} activeId={story?.id} />
      case 'snap':
        return <Today open={open} activeId={story?.id} wide={posture === 'wide'} />
      case 'snap-scores':
        return <SnapScores go={(r) => go(r as Route)} />
      case 'snap-game':
        return <SnapGame tabletop={tabletop} setTabletop={setTabletop} />
      case 'snap-schedule':
        return <SnapSchedule go={(r) => go(r as Route)} />
      case 'snap-standings':
        return <SnapStandings />
      case 'snap-teams':
        return <SnapTeams />
      case 'snap-stats':
        return <SnapStats />
      case 'snap-watch':
        return <Watch />
      case 'snap-fans':
        return <SnapFans go={(r) => go(r as Route)} />
      case 'snap-moves':
        return <SnapMoves open={open} activeId={story?.id} />
      case 'snap-saved':
        return <Saved open={open} activeId={story?.id} />
      case 'ufc':
        return <Today open={open} activeId={story?.id} wide={posture === 'wide'} />
      case 'ufc-fight':
        return <FightNight tabletop={tabletop} setTabletop={setTabletop} go={(r) => go(r as Route)} />
      case 'ufc-events':
        return <Events />
      case 'ufc-beat':
        return <Beat open={open} activeId={story?.id} />
      case 'ufc-watch':
        return <Watch />
      case 'ufc-rankings':
        return <Rankings />
      case 'ufc-fighters':
        return <Fighters />
      case 'ufc-picks':
        return <MyPicks go={(r) => go(r as Route)} />
      case 'ufc-rumors':
        return <Rumors open={open} activeId={story?.id} />
      case 'ufc-saved':
        return <Saved open={open} activeId={story?.id} />
    }
  })()

  const goAny = (r: string) => go(r as Route)
  const pick = (q: string) => searchFor(brand, q, app.setSearchQ)
  // The pane beside a list, until a story is opened.
  const aside =
    brand === 'strip' ? (
      <StripRail />
    ) : route === 'cur-news' ? (
      <NewsRail go={goAny} open={open} />
    ) : route !== L.home ? (
      <SidePane kind={sideKind(route)} open={open} pick={pick} />
    ) : brand === 'register' ? (
      <RegisterRail go={goAny} open={open} />
    ) : brand === 'byte' ? (
      <ByteRail go={goAny} open={open} />
    ) : brand === 'nba' ? (
      <NbaRail />
    ) : brand === 'knicks' ? (
      <Rail top={<WirePane go={() => go('wire')} open={open} />} />
    ) : (
      <Rail />
    )

  return (
    <div className={`app ${brand === 'strip' ? 'funnies' : brand} ${posture}${split ? ' split' : ''}${tabletop && (route === 'game' || route === 'ufc-fight' || route === 'nyy-game' || route === 'nyg-game' || route === 'snap-game' || route === 'nba-game') ? ' tt' : ''}`}>
      <main
        className="content"
        onClickCapture={(e) => {
          const el = (e.target as Element).closest('button, a')
          tapped.current = el && { el, y: el.getBoundingClientRect().top }
        }}
      >
        <div className={ptr.busy ? 'ptr busy' : 'ptr'} style={{ height: ptr.pull, opacity: Math.min(1, ptr.pull / 50) }} aria-live="polite">
          <span className="ptr-mark" style={{ transform: `rotate(${ptr.pull * 4}deg)` }}>
            <BrandMark brand={brand} size={26} />
          </span>
          <span>{ptr.busy ? 'Refreshing…' : ptr.armed ? 'Release to refresh' : 'Pull to refresh'}</span>
          {feed.updatedAt && !ptr.busy && <small>Updated {new Date(feed.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</small>}
        </div>
        <header className={masthead ? 'top floating' : 'top'}>
          <h1>{masthead ? '' : nav.title}</h1>
          <button className="bb" aria-label="Bing bong, switch apps" aria-haspopup="dialog" onClick={onLogo}>
            <BrandMark brand={brand} size={36} />
          </button>
        </header>
        <Guard reset={`${brand}:${route}`}>{screen}</Guard>
      </main>

      {split && (
        <aside className="pane">
          <Guard reset={`${brand}:${route}:${story?.id ?? ''}`}>{story ? <Reader story={story} onClose={() => setStory(null)} asSheet={false} /> : aside}</Guard>
        </aside>
      )}

      {sheet && (
        <>
          <div className="scrim" onClick={() => setStory(null)} />
          <Guard reset={story?.id}>
            <Reader story={story} onClose={() => setStory(null)} asSheet />
          </Guard>
        </>
      )}

      {posture === 'folded' && (
        <nav className="tabs" aria-label="Sections">
          {TABS.map((id) => {
            const n = NAV.find((x) => x.id === id)!
            return (
              <button key={id} className={route === id ? 'tab on' : 'tab'} aria-current={route === id ? 'page' : undefined} onClick={() => go(id)}>
                <Icon name={n.icon} />
                <span>{n.short ?? n.label}</span>
              </button>
            )
          })}
          <button className={!TABS.includes(route) ? 'tab on' : 'tab'} onClick={() => setMore(true)} aria-haspopup="dialog">
            <Icon name="more" />
            <span>More</span>
          </button>
        </nav>
      )}

      {posture !== 'folded' && (
        <nav className="tabs dock" aria-label="Sections" ref={dockRef} style={{ '--n': NAV.length } as CSSProperties}>
          {NAV.map((n) => (
            <button key={n.id} className={route === n.id ? 'tab on' : 'tab'} aria-current={route === n.id ? 'page' : undefined} onClick={() => go(n.id)}>
              <Icon name={n.icon} />
              <span>{posture === 'open' ? (n.short ?? n.label) : n.label}</span>
            </button>
          ))}
        </nav>
      )}

      {more && (
        <>
          <div className="scrim" onClick={() => setMore(false)} />
          <div className="more-sheet" role="dialog" aria-label="More sections">
            <div className="grabber" />
            {NAV.filter((n) => !TABS.includes(n.id)).map((n) => (
              <button key={n.id} className="more-btn" onClick={() => go(n.id)}>
                <Icon name={n.icon} />
                {n.label}
              </button>
            ))}
          </div>
        </>
      )}

      {picker && (
        <>
          <div className="scrim" onClick={() => setPicker(false)} />
          <div className="more-sheet switcher" role="dialog" aria-label="Switch apps">
            <div className="grabber" />
            <h2 className="h2">Switch apps</h2>
            {SWITCH_ORDER.map((b) => (
              <button
                key={b}
                className={b === brand ? 'switch-app on' : b === going ? 'switch-app going' : 'switch-app'}
                aria-current={b === brand || undefined}
                aria-busy={b === going || undefined}
                onClick={() => {
                  tap()
                  // The list stays up, showing which app is opening, until that app takes the screen.
                  if (b === brand) setPicker(false)
                  switchTo(b)
                }}
              >
                <BrandMark brand={b} size={44} />
                <span>
                  <strong>{BRANDS[b].name}</strong>
                  {b === going && <small role="status">Opening…</small>}
                  {b === stuck && <small role="status">Didn’t open. Tap to retry.</small>}
                </span>
                {b === brand && <Icon name="check" size={20} />}
              </button>
            ))}
          </div>
        </>
      )}

      {bb > 0 && (
        <div key={bb} className="bingbong" aria-live="polite">
          <span>BING</span>
          <span>BONG</span>
        </div>
      )}
    </div>
  )
}

export default function App() {
  const [brand, setBrand] = useState<Brand>(initialBrand)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<unknown>(null)
  useEffect(() => {
    rememberBrand(brand)
    settleHash(brand)
  }, [brand])
  useEffect(() => {
    apps.openApp(brand).then(() => setReady(true), setError)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => (ready ? apps.loadOtherApps() : undefined), [ready])
  // The app on screen stays until the next one has loaded; the last one tapped wins.
  const wanted = useRef(brand)
  const [going, setGoing] = useState<Brand | null>(null)
  const [stuck, setStuck] = useState<Brand | null>(null)
  const switchTo = (b: Brand) => {
    wanted.current = b
    setStuck(null)
    setGoing(b === brand ? null : b)
    aimAt(b === brand ? null : b)
    if (b === brand) return
    apps.openApp(b).then(
      () => {
        if (wanted.current !== b) return
        history.replaceState(null, '', `#${LAYOUT[b].home}`)
        aimAt(null)
        setGoing(null)
        setBrand(b)
      },
      // No signal: stay here and say so. If the site has moved on instead, main.tsx reloads the page into the wanted app.
      () => {
        if (wanted.current !== b) return
        setGoing(null)
        setStuck(b)
      },
    )
  }
  useEffect(() => {
    if (ready) aimAt(null)
    if (ready || error) document.getElementById('splash')?.remove()
  }, [ready, error])
  if (error) throw error // the Guard in main.tsx offers to try again
  if (!ready) return null
  return (
    <AppProvider key={brand} brand={brand}>
      <Shell brand={brand} switchTo={switchTo} going={going} stuck={stuck} />
    </AppProvider>
  )
}
