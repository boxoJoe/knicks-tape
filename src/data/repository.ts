// Single entry point for data. UI code only talks to this module.
import { GAMES, LIVE_SCRIPT, PLAYERS, RUMORS, STANDINGS, STORIES } from './sample'
import { SOURCES } from './sources'
import type { Story } from './types'

// Scores, schedule, roster and rumors are still sample data in this build.
export const isSample = true

export const sampleStories = () => STORIES

export function rankStories(list: Story[], enabled: Set<string>): Story[] {
  return list.filter((s) => enabled.has(s.sourceId)).sort((a, b) => rank(b) - rank(a))
}

// Fresh + hot. A 3-hour-old story at 90 heat beats a 30-minute-old one at 40.
function rank(s: Story) {
  const ageH = (Date.now() - new Date(s.publishedAt).getTime()) / 3600e3
  return (s.hot ?? 50) - ageH * 2.2
}

export const getGames = () => GAMES
export const getPlayers = () => PLAYERS
export const getStandings = () => STANDINGS
export const getRumors = () => RUMORS
export const getLiveGame = () => structuredClone(LIVE_SCRIPT)
export const getSources = () => SOURCES

export const record = () => {
  const row = STANDINGS.find((r) => r.abbr === 'NYK')!
  return { w: row.w, l: row.l, seed: STANDINGS.indexOf(row) + 1, streak: row.streak }
}

export function nextGame(now = Date.now()) {
  return GAMES.find((g) => !g.result && new Date(g.tipoff).getTime() > now - 3 * 3600e3)
}
