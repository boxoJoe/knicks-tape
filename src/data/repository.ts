// Story ranking and the source registry. Scores, schedule, standings and stats
// live in ./sports.ts; everything in the app comes from live feeds.
import { SOURCES } from './sources'
import type { Story } from './types'

export function rankStories(list: Story[], enabled: Set<string>): Story[] {
  return list
    .filter((s) => enabled.has(s.sourceId))
    .map((s) => ({ s, r: rank(s) }))
    .sort((a, b) => b.r - a.r)
    .map((x) => x.s)
}

// Fresh + hot. A 3-hour-old story at 90 heat beats a 30-minute-old one at 40.
function rank(s: Story) {
  const ageH = (Date.now() - new Date(s.publishedAt).getTime()) / 3600e3
  return (s.hot ?? 50) - ageH * 2.2
}

export const getSources = () => SOURCES
