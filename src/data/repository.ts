// Single entry point for data. UI code only talks to this module.
import { PLAYERS, RUMORS, STORIES } from './sample'
import { SOURCES } from './sources'
import type { Story } from './types'

// Rumors are still a hand-built sample. Scores, schedule, standings and stats
// are real and live in ./sports.ts.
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

export const getPlayers = () => PLAYERS
export const getRumors = () => RUMORS
export const getSources = () => SOURCES

