// The morning sheets: each newsroom's morning newsletter, on the Briefing. A sheet is the
// newest morning edition (when the outlet publishes one on the web) plus the headlines the
// outlet filed overnight and that morning. A newsletter that no
// program may read has no edition here: its sheet is the headlines and a link to its own page.
// Pure functions, shared by the app and the build.
import { zoneDay, zoneFormat } from '../lib/dates.ts'
import type { Source, Story } from './types.ts'

export interface Sheet {
  id: string
  /** The newsletter's name, and the short one for its tab. */
  name: string
  tab: string
  outlet: string
  /** The newsletter's page (past issues or sign-up), or the outlet's. */
  url: string
  /** The source that carries the editions themselves. */
  edition?: string
  /** What marks an edition among the outlet's own stories (headline or address): its link and summary beat a news search's. */
  pick?: RegExp
  /** Editions come out overnight, or are updated through the day: any hour counts. */
  eve?: boolean
  /** `url` always shows the newest edition, but only to a person in a browser (Axios turns programs away). */
  live?: boolean
  /** Editions go out before this hour, New York time; later search hits are other stories that mention the newsletter. */
  before?: number
  /** Sources whose headlines fill the sheet. */
  from: string[]
}

/** FT, WSJ, Politico and AP lead, in the order Joe asked for (2026-12-24). */
export const SHEETS: Sheet[] = [
  { id: 'ft', name: 'FirstFT', tab: 'FT', outlet: 'Financial Times', url: 'https://www.ft.com', edition: 'r-sheet-ft', pick: /^FirstFT:/, from: ['r-ft'] },
  { id: 'wsj', name: 'WSJ Politics', tab: 'WSJ Politics', outlet: 'The Wall Street Journal', url: 'https://www.wsj.com/politics', edition: 'r-sheet-wsj', pick: /WSJ Politics Newsletter/i, before: 9, from: ['r-wsj-pol'] },
  { id: 'politico', name: 'Playbook', tab: 'Politico', outlet: 'Politico', url: 'https://www.politico.com/newsletters/playbook', edition: 'r-sheet-playbook', from: ['r-politico', 'r-politico-hill'] },
  { id: 'ap', name: 'Morning Wire', tab: 'AP', outlet: 'The Associated Press', url: 'https://apnews.com/newsletters', pick: /\/newsletter\/morning-wire\//, eve: true, from: ['r-ap'] },
  { id: 'economist', name: 'The World in Brief', tab: 'Economist', outlet: 'The Economist', url: 'https://www.economist.com/the-world-in-brief', edition: 'r-sheet-economist', eve: true, from: ['r-economist', 'r-econ-us', 'r-econ-fin', 'r-econ-leaders', 'r-econ-briefing'] },
  { id: 'axios', name: 'Axios AM', tab: 'Axios', outlet: 'Axios', url: 'https://www.axios.com/newsletters/axios-am', live: true, from: ['r-axios'] },
  { id: 'nyt', name: 'The Morning', tab: 'NYT', outlet: 'The New York Times', url: 'https://www.nytimes.com/newsletters', edition: 'r-sheet-nyt', from: ['r-nyt-pol'] },
  { id: 'punchbowl', name: 'Punchbowl News AM', tab: 'Punchbowl', outlet: 'Punchbowl News', url: 'https://punchbowl.news', from: ['r-punchbowl'] },
  { id: 'hill', name: 'Morning Report', tab: 'The Hill', outlet: 'The Hill', url: 'https://thehill.com/newsletters/morning-report/', edition: 'r-sheet-hill', from: ['r-hill'] },
  { id: 'npr', name: 'Up First', tab: 'NPR', outlet: 'NPR', url: 'https://www.npr.org/about-npr/471757314/newsletters', edition: 'r-sheet-npr', from: ['r-npr-pol', 'r-npr'] },
  { id: 'dispatch', name: 'The Morning Dispatch', tab: 'The Dispatch', outlet: 'The Dispatch', url: 'https://thedispatch.com/newsletter/morning/', edition: 'r-sheet-dispatch', from: [] },
  { id: 'guardian', name: 'First Thing', tab: 'Guardian', outlet: 'The Guardian', url: 'https://www.theguardian.com/us-news', edition: 'r-sheet-guardian', pick: /^First Thing:|\| First Thing$/, from: ['r-guardian-us'] },
]

/** Days an edition stays on file, so a sheet that skips weekends or holidays still has its last one. */
export const SHEET_KEEP_H = 5 * 24
const NY = 'America/New_York'
const HOUR = 3600e3

const hourNY = (t: number) => Number(zoneFormat('en-US', NY, { hour: 'numeric', hourCycle: 'h23' }).format(t))
/** Morning editions go out before noon in New York; the same newsletters' evening editions don't count. */
const isMorning = (t: number) => hourNY(t) >= 3 && hourNY(t) < 12
/** The morning a headline belongs to: noon to noon, New York time. */
const paperDay = (t: number) => zoneDay(NY, t + 12 * HOUR)
/** The morning on show: today's from 4 AM, the day before's until then. */
export const sheetDay = (now: number) => zoneDay(NY, now - 4 * HOUR)

export interface FilledSheet {
  sheet: Sheet
  edition?: Story
  /** The edition came out this morning, not on an earlier day. */
  today: boolean
  headlines: Story[]
}

const plain = (title: string) => title.toLowerCase().replace(/[^a-z0-9]/g, '')
/** An edition as it reads on its sheet: without the newsletter's own sign-up lines. */
const tidy = (s: Story): Story => ({
  ...s,
  title: s.title.replace(/\s*Read more in today.s .*newsletter:?\s*$/i, '').replace(/^(FirstFT|First Thing):\s*|\s*\| First Thing$/g, ''),
  dek: s.dek && /subscribe here|straight to your inbox/i.test(s.dek) ? undefined : s.dek,
})

/** Every sheet that has something to show, in the order above. */
export function fillSheets(stories: Story[], now = Date.now(), limit = 5): FilledSheet[] {
  const wanted = new Set(SHEETS.flatMap((s) => [...s.from, ...(s.edition ? [s.edition] : [])]))
  const by = new Map<string, Story[]>()
  for (const s of stories) if (wanted.has(s.sourceId)) by.set(s.sourceId, [...(by.get(s.sourceId) ?? []), s])
  const newest = (list: Story[]) => [...list].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  const time = (s: Story) => new Date(s.publishedAt).getTime()
  const day = sheetDay(now)
  return SHEETS.flatMap((sheet) => {
    const own = sheet.from.flatMap((id) => by.get(id) ?? [])
    const editions = newest([...(sheet.edition ? (by.get(sheet.edition) ?? []) : []), ...(sheet.pick ? own.filter((s) => sheet.pick!.test(`${s.title} ${s.url}`)) : [])])
      .filter((s) => now - time(s) < SHEET_KEEP_H * HOUR && (sheet.eve || isMorning(time(s))) && (!sheet.before || hourNY(time(s)) < sheet.before))
    // The same edition through both routes: the outlet's own listing wins.
    const last = editions[0] && editions.filter((s) => paperDay(time(s)) === paperDay(time(editions[0])))
    const found = last?.find((s) => s.sourceId !== sheet.edition) ?? last?.[0]
    const edition = found && tidy(found)
    const seen = new Set<string>([...editions, ...(edition ? [edition] : [])].map((s) => plain(s.title)))
    const headlines = newest(own)
      .filter((s) => {
        const k = plain(s.title)
        // (two or three words: an index page, not a headline)
        return s.title.trim().split(/\s+/).length > 3 && !/today.s .*newsletter/i.test(s.title) && !sheet.pick?.test(`${s.title} ${s.url}`) && paperDay(time(s)) === day && !seen.has(k) && seen.add(k)
      })
      .slice(0, limit)
    if (!edition && !headlines.length) return []
    return [{ sheet, edition, today: !!edition && paperDay(time(edition)) >= day, headlines }]
  })
}

// Index pages and bare names that news search lists as editions.
const NOT_EDITION = /^(most read|firstft|morning report|first thing|up first|playbook|the morning dispatch|the world in brief)?$/i

/** A sheet source's items: real editions only, each under its own headline. */
export function sheetStories(src: Source, list: Story[]): Story[] {
  const want = src.feed?.match ? new RegExp(src.feed.match, 'i') : null
  return list
    .map((s) => ({ ...s, outlet: undefined, title: s.title.replace(/\s*\|\s*First Thing$/i, '').replace(/^(First Thing|FirstFT|The World in Brief):\s*/i, '').trim() }))
    .filter((s) => !src.sheet?.hours || (hourNY(new Date(s.publishedAt).getTime()) >= src.sheet.hours[0] && hourNY(new Date(s.publishedAt).getTime()) < src.sheet.hours[1]))
    .filter((s) => !NOT_EDITION.test(s.title) && (!want || want.test(s.title)))
    .map((s) => ({ ...s, tags: s.tags.filter((t) => t !== 'breaking') }))
}
/** A newsletter's own feed is used only if it carries recent editions; some old feeds still answer with stale ones. */
export const freshEditions = (src: Source, list: Story[], now = Date.now()) =>
  list.filter((s) => (!src.sheet?.path || s.url.includes(src.sheet.path)) && now - new Date(s.publishedAt).getTime() < SHEET_KEEP_H * HOUR)

/** A search address with {day} in it, filled in with today and yesterday: outlets that date their addresses (2026/12/24). */
export const datedUrl = (url: string, now = Date.now()) =>
  url.replace('%7Bday%7D', encodeURIComponent(zoneDay(NY, now).replace(/-/g, '/'))).replace('%7Byesterday%7D', encodeURIComponent(zoneDay(NY, now - 24 * HOUR).replace(/-/g, '/')))
