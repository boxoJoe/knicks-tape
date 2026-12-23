// Currents' judgment about news: whose reporting leads, which subjects matter most, and which
// stories belong on the BAAJA board and the analyst notes shelf. Pure functions.
import { CUR_ABROAD, curVoice } from './adapters.ts'
import { sourceById } from './sources.ts'
import type { Story, Voice } from './types.ts'

const name = (s: Story) => s.outlet ?? sourceById(s.sourceId).name

// The desks that cover FERC and the markets for a living, and the national desks with energy reporters.
const LEAD = /^(rto insider|utility dive|e&e news|eenews|politico|energywire|s&p global|platts|argus media|bloomberg|reuters|wall street journal|the wall street journal|wsj|financial times|associated press|law360|natural gas intelligence)/i
// Energy-transition and technology media: good on companies and products, thin on market rules.
const LOW = /latitude ?media|heatmap|canary ?media|pv[ -]magazine|energy-storage\.?news|recharge|grist|electrek|cleantechnica|inside climate|renewable energy world|energytech|solar power world|daily energy insider/i
/** True for the outlets Currents keeps but never leads with. */
export const lowPriority = (s: Story) => LOW.test(name(s)) || /^c-(latitude|heatmap|canary|pvusa|ess)$/.test(s.sourceId)

// What Currents is for: rules, prices, markets and planning.
const SUBSTANCE = /\bferc\b|\bnerc\b|rulemaking|\border\b|tariff|complaint|docket|rehearing|commission|\bpuct?\b|\bpsc\b|rate case|cost allocation|capacity (auction|market|price)|\bbra\b|shortfall|resource adequacy|reserve margin|(power|electricity|energy|wholesale) (prices?|markets?|costs?)|price cap|congestion|transmission|interconnect|large.load|load forecast|market (monitor|design|reform)|governance|\bbaaja\b|permitting|202\(c\)|demand response|integrated resource plan/i
// Company and product news, holiday lists, guest posts.
const TRADE_NEWS = /\b(unveils?|launch(es|ed)?|inks?|partners? (with|on)|partnership|clos(es|ed) (financing|funding|\$)|raises? \$|secures?|acquires?|sells?|supply agreement|breaks ground|completed|deploys?|installs?|manufactur\w*|startup|gratitude|what to read|guest blogs?|year in review|a year in|holiday|most read|heat pumps?|podcast|webinar|sponsored)\b/i

/** Best first. A day of age costs what a poor source does, so a solid report from this morning beats a gadget story from this hour. */
export function rankCurrents(list: Story[], outlet: (s: Story) => string, now = Date.now()): Story[] {
  const scored = list.map((s) => {
    const src = sourceById(s.sourceId)
    const ageH = (now - new Date(s.publishedAt).getTime()) / 3600e3
    const low = lowPriority(s)
    // client alerts and research notes hold up for days
    let h = 50 - ageH * (src.kind === 'blog' ? 0.4 : 1)
    h += low ? -24 : LEAD.test(name(s)) || src.kind === 'blog' ? 10 : 0
    if (SUBSTANCE.test(s.title)) h += 10
    if (TRADE_NEWS.test(s.title)) h -= 14
    if (CUR_ABROAD.test(s.title)) h -= 20
    if (s.tags.includes('breaking') && ageH < 6 && !low) h += 18
    if (s.tags.includes('opinion')) h -= 6
    return { s, h, low }
  })
  scored.sort((a, b) => b.h - a.h)
  // No outlet fills the page by volume.
  const n = new Map<string, number>()
  for (const x of scored) {
    const o = outlet(x.s).toLowerCase().replace(/^the /, '').replace(/^bloomberg\b.*/, 'bloomberg')
    const k = n.get(o) ?? 0
    x.h -= Math.min(k * (x.low ? 6 : 2), 30)
    n.set(o, k + 1)
  }
  return scored.sort((a, b) => b.h - a.h).map((x) => x.s)
}

// ---------- The BAAJA board ----------

/** Where the law is being tracked, by people who keep the page current. */
export const BAAJA_TRACKERS = [
  { label: 'FERC: BAAJA page', url: 'https://www.ferc.gov/BAAJA' },
  { label: 'Holland & Knight hub', url: 'https://www.hklaw.com/en/general-pages/bipartisan-american-affordability-and-jobs-act-baaja' },
  { label: 'Bipartisan Policy Center tracker', url: 'https://bipartisanpolicy.org/explainer/the-bipartisan-american-affordability-and-jobs-act-baaja-implementation-tracker/' },
  { label: 'CRS section summary', url: 'https://www.congress.gov/crs-product/R49506' },
]

// The law also reaches housing, water permits and drilling; the board keeps to the power industry.
const BAAJA_OTHER = /housing|real estate|clean water|section 401|\boil and gas\b|geothermal leasing|\bmining\b|burial|sacred|right-of-way acquisition|endangered|protest|d\.c\. projects/i
const TOPICS: [RegExp, string][] = [
  [/transmission planning|interregional|regional plan|planning process/i, 'Planning'],
  [/large.load|data cent(er|re)|curtail|load growth/i, 'Large loads'],
  [/interconnect|queue/i, 'Interconnection'],
  [/siting|certificate|rights-of-way|backstop/i, 'Siting'],
  [/grid-enhancing|technolog|transparen|distributed resources|existing rights/i, 'Grid technology'],
  [/transmission/i, 'Transmission'],
  [/profit|\broe\b|rates?\b|costs?\b|price|affordab/i, 'Rates & costs'],
  [/hydro|nuclear|licens/i, 'Licensing'],
  [/permit|environmental|judicial/i, 'Permitting'],
  [/\bferc\b/i, 'FERC'],
]
export const baajaTopic = (title: string) => TOPICS.find(([re]) => re.test(title))?.[1] ?? 'Overview'

const newest = (a: Story, b: Story) => b.publishedAt.localeCompare(a.publishedAt)
/** Everything on file about the law and the power business, newest first. */
export const baajaUpdates = (list: Story[]) => list.filter((s) => s.tags.includes('baaja') && !BAAJA_OTHER.test(s.title) && !lowPriority(s)).sort(newest)

/** The board's rows: the newest six, no more than two from one outlet. */
export function boardRows(list: Story[], outlet: (s: Story) => string, rows = 6): Story[] {
  const n = new Map<string, number>()
  return list.filter((s) => {
    const k = (n.get(outlet(s)) ?? 0) + 1
    n.set(outlet(s), k)
    return k <= 2
  }).slice(0, rows)
}

// ---------- The Analysis desk ----------

/** Who is speaking, in the order the desk lists them, and how many days their work stays up. */
export const VOICES: { id: Voice; label: string; note: string; days: number }[] = [
  { id: 'monitor', label: 'Market monitors', note: 'Monitoring Analytics, Potomac Economics and the in-house monitors', days: 90 },
  { id: 'state', label: 'State commissions', note: 'OPSI, OMS, the SPP Regional State Committee, NESCOE, NECPUC, WIEB, NARUC', days: 90 },
  { id: 'advocate', label: 'Consumer advocates', note: "State advocate and people's counsel offices, CUB, TURN, NASUCA", days: 90 },
  { id: 'consult', label: 'Consulting firms', note: 'Brattle, E3, Synapse, ICF, Grid Strategies, CRA, NERA, LEI, GridLab, RAP, McKinsey, BCG', days: 90 },
  { id: 'street', label: 'Research & banks', note: 'Grid Status, Enverus, Wood Mackenzie, Aurora, Capstone, bank research', days: 45 },
  { id: 'law', label: 'Law firms', note: 'Client alerts from the firms that practice before FERC', days: 30 },
  { id: 'academic', label: 'Labs & institutes', note: 'LBNL, EIA, Harvard, Haas, policy institutes', days: 45 },
]
/** A source that publishes its own analysis, or a news story whose headline carries one of these voices. */
export function voiceOf(s: Story): Voice | undefined {
  // EIA writes about oil and gas as often as power.
  if (lowPriority(s) || (s.sourceId === 'c-eia' && !/electric|power|\bgrid|generat|nuclear|solar|wind|batter|coal|utilit/i.test(s.title))) return undefined
  return sourceById(s.sourceId).voice ?? (CUR_ABROAD.test(s.title) ? undefined : curVoice(s.title))
}

/** Every voice's work on file, newest first, one from each outlet before anyone's second. */
export function analysisBy(list: Story[], outlet: (s: Story) => string, now = Date.now()): Record<Voice, Story[]> {
  const out = Object.fromEntries(VOICES.map((v) => [v.id, []])) as unknown as Record<Voice, Story[]>
  const days = Object.fromEntries(VOICES.map((v) => [v.id, v.days]))
  for (const s of list) {
    const v = voiceOf(s)
    if (v && now - new Date(s.publishedAt).getTime() < days[v] * 864e5 && s.title.trim().split(/\s+/).length > 2) out[v].push(s)
  }
  for (const v of VOICES) out[v.id] = inTurns(out[v.id].sort(newest), outlet)
  return out
}

/** One story from each outlet, then everyone's second, keeping the order given. */
function inTurns(list: Story[], outlet: (s: Story) => string): Story[] {
  const by = new Map<string, Story[]>()
  for (const s of list) by.set(outlet(s), [...(by.get(outlet(s)) ?? []), s])
  const rows = [...by.values()]
  return Array.from({ length: Math.max(0, ...rows.map((r) => r.length)) }, (_, i) => rows.flatMap((r) => (r[i] ? [r[i]] : []))).flat()
}
