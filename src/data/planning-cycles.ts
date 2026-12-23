// Each planning region's current study cycle, and what federal law asks of it: the dates
// behind the planning desk's timelines. Every date was read from the document linked beside
// it on CYCLES_READ. These schedules sit in slide decks and tariffs that have no common
// format, so they are kept by hand; the desk says when they were read, and says so plainly
// when a region's published dates have run out.
import { PLANNING_REGIONS } from './currents.ts'

export const CYCLES_READ = '2026-12-23'

/** study: the planners' own work. input: others can propose, comment or attend. decide: a plan is issued or voted on. */
export type StepKind = 'study' | 'input' | 'decide'
export const STEP_LABEL: Record<StepKind, string> = { study: 'Studies', input: 'Open for input', decide: 'Plan or vote' }
/** A date as precise as the source gives it: 2027-03-17, or 2027-03 for "March 2027". */
export type LooseDay = string
export interface Step {
  from: LooseDay
  to?: LooseDay
  /** what happens, short enough for a chart */
  t: string
  k: StepKind
  /** more, where the short name is not enough */
  note?: string
  /** the source calls it tentative, or gives a general rule rather than this cycle's date */
  soft?: boolean
  /** worth showing among the next dates across the country */
  key?: boolean
  /** another document than the cycle's own */
  u?: string
}
export interface Cycle {
  region: string
  /** the study's name */
  name: string
  sources: { t: string; u: string }[]
  steps: Step[]
}

const ERCOT_RPG = 'https://www.ercot.com/committees/other/rpg'
const NYISO_PSC = 'https://www.iso-ne.com/static-assets/documents/100042/2026-12-11_a2.3_nyiso_updates_on_comprehensive_system_planning_process.pdf'

export const CYCLES: Cycle[] = [
  {
    region: 'PJM',
    name: '2026 RTEP, Window 1',
    sources: [{ t: 'PJM: 2026 RTEP Window 1 update, Dec 21, 2026', u: 'https://www.pjm.com/-/media/DotCom/committees-groups/committees/teac/2026/20261221/20261221-item-01---2026-rtep-window-1-update.pdf' }],
    steps: [
      { from: '2026-03', to: '2026-06', t: 'Baseline studies', k: 'study' },
      { from: '2026-07-20', to: '2026-10-12', t: 'Proposal window', k: 'input' },
      { from: '2026-10', to: '2026-11', t: 'Proposals evaluated', k: 'study' },
      { from: '2026-12', to: '2027-02', t: 'Picks go to stakeholders', k: 'input', note: 'First reads in December and January, second reads in January and February, at the Transmission Expansion Advisory Committee.' },
      { from: '2027-01', to: '2027-03', t: 'Board approval', k: 'decide', note: 'PJM says the first quarter of 2027.', key: true },
    ],
  },
  {
    region: 'MISO',
    name: 'MTEP27',
    sources: [
      { t: 'MISO: MTEP cycle and yearly dates', u: 'https://www.misoenergy.org/planning/transmission-planning/mtep/' },
      { t: 'MISO: MTEP26 review, Nov 2, 2026', u: 'https://cdn.misoenergy.org/20261102%20PAC%20Item%2002a%20MTEP26%20Presentation791379.pdf' },
    ],
    steps: [
      { from: '2026-09-15', t: 'Projects due for MTEP27', k: 'input' },
      { from: '2026-12-03', t: 'Board vote on MTEP26 scheduled', k: 'decide', note: 'The plan sent to the board lists 532 projects at $14.74 billion. No page confirming the vote was found.', u: 'https://cdn.misoenergy.org/20261102%20PAC%20Item%2002a%20MTEP26%20Presentation791379.pdf' },
      { from: '2027-02', t: 'First subregional meetings', k: 'input', soft: true, key: true },
      { from: '2027-05-31', t: 'Alternatives due', k: 'input', soft: true, note: 'The last day to propose an alternative to a submitted project.', key: true },
      { from: '2027-06', t: 'Second subregional meetings', k: 'input', soft: true },
      { from: '2027-09', t: 'Third subregional meetings', k: 'input', soft: true },
      { from: '2027-12', t: 'Board vote on MTEP27', k: 'decide', soft: true, key: true },
    ],
  },
  {
    region: 'SPP',
    name: '2027 ITP',
    sources: [
      { t: 'SPP: 2027 ITP scope, table 7.1', u: 'https://www.spp.org/documents/75714/2027%20itp%20sunset%20&%20rtoe%20cpp%20transition%20assessment%20scope%20v1.0.pdf' },
      { t: 'RTO Insider: 2026 ITP approved, Nov 19, 2026', u: 'https://www.rtoinsider.com/151794-spp-board-members-approve-itp/' },
    ],
    steps: [
      { from: '2026-11', t: '2026 ITP approved, $23.7 billion', k: 'decide', u: 'https://www.rtoinsider.com/151794-spp-board-members-approve-itp/' },
      { from: '2026-10', to: '2027-02', t: 'Needs assessment', k: 'study' },
      { from: '2027-02', to: '2027-03', t: 'Project proposal window', k: 'input', key: true },
      { from: '2027-02', to: '2027-05', t: 'Solutions tested and grouped', k: 'study' },
      { from: '2027-05', to: '2027-07', t: 'Cost estimates', k: 'study' },
      { from: '2027-07', to: '2027-08', t: 'Final portfolio', k: 'study' },
      { from: '2027-09', t: 'Final report', k: 'decide' },
      { from: '2027-10', t: 'State committee, members and board vote', k: 'decide', key: true },
    ],
  },
  {
    region: 'CAISO',
    name: '2026-2027 Transmission Plan',
    sources: [{ t: 'CAISO: 2026-2027 process page', u: 'https://stakeholdercenter.caiso.com/RecurringStakeholderProcesses/2026-2027-Transmission-planning-process' }],
    steps: [
      { from: '2026-06-15', t: 'Study plan final', k: 'study' },
      { from: '2026-08-14', to: '2026-10-30', t: 'Reliability results', k: 'study' },
      { from: '2026-11-16', t: 'Policy and economic results', k: 'study' },
      { from: '2026-11-16', to: '2026-12-21', t: 'Comment period', k: 'input' },
      { from: '2027-03-31', t: 'Draft plan', k: 'decide', soft: true, key: true },
      { from: '2027-04-07', t: 'Meeting on the draft', k: 'input', soft: true },
      { from: '2027-05', t: 'Board vote', k: 'decide', soft: true, key: true },
    ],
  },
  {
    region: 'NYISO',
    name: '2027-2036 Comprehensive Reliability Plan',
    sources: [
      { t: 'NYISO: 2026 Reliability Needs Assessment', u: 'https://www.nyiso.com/documents/20142/2248793/2026RNA-Report-Final.pdf' },
      { t: 'NYISO: projected schedule, Jul 16, 2026', u: 'https://www.nyiso.com/documents/20142/58534496/RPP_Reform_ESPWG_071626.pdf' },
      { t: 'NYISO: planning update, Dec 11, 2026', u: NYISO_PSC },
    ],
    steps: [
      { from: '2026-07', t: '20-year outlook finished', k: 'study', u: NYISO_PSC },
      { from: '2026-10-30', t: 'Public policy needs sent to state regulators', k: 'input', u: NYISO_PSC },
      { from: '2026-11-17', t: 'Reliability needs report', k: 'decide' },
      { from: '2026-12', t: 'Needs rechecked against system updates', k: 'study' },
      { from: '2027-01', to: '2027-03', t: 'Solutions sought if needs remain', k: 'input', note: 'NYISO’s July schedule has it weigh system updates first, and ask for solutions in the first quarter of 2027 if the needs are not resolved. It gives no month for the finished plan.', key: true },
    ],
  },
  {
    region: 'ISONE',
    name: 'Regional studies and the 2025 longer-term solicitation',
    sources: [{ t: 'ISO-NE: planning needs and solutions, Dec 11, 2026', u: 'https://www.iso-ne.com/static-assets/documents/100042/2026-12-11_a2.2_iso-ne_regional_planning_needs_and_solutions.pdf' }],
    steps: [
      { from: '2026-09', t: 'Longer-term project selected', k: 'decide', note: 'The project, called TIDE, was picked from the 2025 request for proposals.' },
      { from: '2026-10', to: '2027-03', t: 'Impact study of the selected project', k: 'study' },
      { from: '2027-01', t: 'Economic study: policy results', k: 'study' },
      { from: '2027-01', to: '2027-03', t: 'Connecticut 2034 solution picked', k: 'decide', key: true },
      { from: '2027-04', to: '2027-06', t: 'Economic study: efficiency needs begin', k: 'study' },
    ],
  },
  {
    region: 'ERCOT',
    name: 'Yearly studies and Regional Planning Group',
    sources: [
      { t: 'ERCOT: Regional Planning Group', u: ERCOT_RPG },
      { t: 'ERCOT: planning update to its board, Nov 30, 2026', u: 'https://www.ercot.com/files/docs/2026/11/30/10-System-Planning-and-Weatherization-Update.pdf' },
    ],
    steps: [
      { from: '2026-12-18', t: 'Long-term assessment posted', k: 'decide' },
      { from: '2026-12-21', t: 'Constraints and needs report posted', k: 'decide' },
      ...['2027-01-14', '2027-02-15', '2027-03-16', '2027-04-20', '2027-05-18', '2027-06-15', '2027-07-20', '2027-08-17', '2027-09-07', '2027-10-14', '2027-11-11', '2027-12-15'].map((from): Step => ({ from, t: 'Planning group meets', k: 'input', u: ERCOT_RPG })),
    ],
  },
  {
    region: 'SERTP',
    name: '2027 cycle',
    sources: [{ t: 'SERTP: fourth quarter meeting, Dec 2026', u: 'https://www.southeasternrtp.com/docs/general/2026/2026_SERTP_4th_Qtr_Presentation.pdf' }],
    steps: [
      { from: '2026-12', t: '2026 plan presented', k: 'decide' },
      { from: '2027-01-01', t: 'South Carolina’s region merges in', k: 'decide', u: 'https://www.scrtp.com', key: true },
      { from: '2027-02-12', t: 'Public policy requests due', k: 'input', key: true },
      { from: '2027-03-17', t: 'First meeting: economic studies chosen', k: 'input', soft: true },
      { from: '2027-06', t: 'Draft 10-year plan', k: 'study', note: 'Alternatives to the 2026 plan are due by this meeting.', key: true },
      { from: '2027-09', t: 'Draft economic results', k: 'study' },
      { from: '2027-12', t: 'Regional plan presented', k: 'decide', key: true },
    ],
  },
  {
    region: 'FRCC',
    name: '2027-2028 regional process',
    sources: [
      { t: 'FPL tariff, Attachment K, filed Jun 12, 2026 (ER26-2798)', u: 'https://elibrary.ferc.gov/eLibrary/filelist?accession_number=20260612-5041' },
    ],
    steps: [
      { from: '2027-01-01', t: 'Two-year process starts', k: 'study', key: true },
      { from: '2027-02', to: '2027-04', t: 'Search for better regional projects', k: 'study', note: 'The council looks for projects that would do the job of several local ones for less.' },
      { from: '2027-04-01', t: 'Utilities’ ten-year plans filed', k: 'decide' },
      { from: '2027-05-01', t: 'Candidate projects posted', k: 'input' },
      { from: '2027-06-01', t: 'Project proposals due', k: 'input', key: true },
      { from: '2028-01-01', t: 'First long-term cycle, if FERC approves', k: 'study', soft: true },
    ],
  },
  {
    region: 'NorthernGrid',
    name: '2026-2027 Regional Plan',
    sources: [{ t: 'NorthernGrid: 2026-2027 study scope', u: 'https://www.northerngrid.net/private-media/documents/NG_Study_Scope_2026_2027_yAcCvCa.pdf' }],
    steps: [
      { from: '2026-03-31', t: 'Member data due', k: 'input' },
      { from: '2026-07-15', t: 'Study scope approved', k: 'decide' },
      { from: '2026-07-15', to: '2027-02-10', t: 'Regional studies', k: 'study' },
      { from: '2027-02-10', t: 'Draft plan', k: 'decide', key: true },
      { from: '2027-03-31', t: 'Economic study requests due', k: 'input', key: true },
      { from: '2027-08-11', t: 'Draft final plan', k: 'decide', note: 'Must be posted by September 30.' },
      { from: '2027-09-29', t: 'Final plan', k: 'decide', note: 'Must be posted by December 31.', key: true },
    ],
  },
  {
    region: 'WestConnect',
    name: '2026-27 cycle',
    sources: [{ t: 'WestConnect: interregional meeting, Mar 26, 2026', u: 'https://www.caiso.com/documents/presentation-westconnect-annual-interregional-coordination-meeting-mar-26-2026.pdf' }],
    steps: [
      { from: '2026-03-18', t: 'Study plan approved', k: 'decide' },
      { from: '2026-03', to: '2026-09', t: 'Models built', k: 'study' },
      { from: '2026-12', t: 'Regional needs posted', k: 'decide' },
      { from: '2027-01', t: 'Project window opens', k: 'input', note: 'It stays open at least 30 days.', key: true },
      { from: '2027-09', t: 'Projects picked for cost sharing', k: 'decide', key: true },
      { from: '2027-11', t: 'Draft plan', k: 'decide' },
      { from: '2027-12', t: 'Final plan', k: 'decide', key: true },
    ],
  },
]
export const cycleOf = (region: string) => CYCLES.find((c) => c.region === region)

// ---------- the Bipartisan American Affordability and Jobs Act ----------
export const BAAJA_SIGNED = '2026-12-03'
export const BAAJA_LAW_URL = 'https://www.ferc.gov/sites/default/files/2026-12/BILLS-119hr2347eas.pdf'
export const BAAJA_FERC_URL = 'https://www.ferc.gov/BAAJA'
/** region: every planning region FERC oversees (all but ERCOT). operator: the grid operators among them. nation: agencies only. */
export type LawScope = 'region' | 'operator' | 'nation'
export interface LawDate {
  d: LooseDay
  t: string
  /** shorter still, for the chart */
  s: string
  who: string
  what: string
  sec: string
  scope: LawScope
  u?: string
}
export const BAAJA: LawDate[] = [
  { d: '2027-01-15', t: 'Comments on FERC’s priorities due', s: 'Comments due', who: 'Anyone', what: 'FERC wants comments, five pages at most, on what to do first under the law.', sec: 'FERC notice', scope: 'nation', u: BAAJA_FERC_URL },
  { d: '2027-06-01', t: 'Interregional planning rule', s: 'Joint planning rule', who: 'FERC', what: 'A rule making every region plan jointly with each neighbor. Regions already under Order No. 1920 are covered for their own regional plans, but not for the joint ones.', sec: 'Sec. 2103', scope: 'region' },
  { d: '2027-12-03', t: 'Congestion study, local planning and grid technology rules', s: 'Study and rules', who: 'DOE and FERC', what: 'DOE’s national study of transmission constraints, repeated every three years. FERC rules letting states send local transmission plans for investigation, and on advanced grid technology and data access.', sec: 'Secs. 2103, 2104, 2109, 2111', scope: 'nation' },
  { d: '2028-06-03', t: 'One process for plans and hookups', s: 'Combined process rule', who: 'FERC', what: 'A rule making grid operators combine generator interconnection with regional planning, looking 20 years out at least every two years.', sec: 'Sec. 2106', scope: 'operator' },
  { d: '2028-12-03', t: 'Regions file their processes', s: 'Regions file', who: 'Every region', what: 'Regional and joint interregional processes are due at FERC, which can add up to six months. Grid operators also file their combined process. First plans start within a year of approval.', sec: 'Secs. 2103, 2106', scope: 'region' },
]

// ---------- reading the dates ----------
const DAY = 864e5
export const startOf = (d: LooseDay) => Date.parse(`${d.length === 7 ? `${d}-01` : d}T05:00:00Z`)
/** The end of the day or month a date names. */
export function endOf(d: LooseDay) {
  if (d.length > 7) return startOf(d) + DAY
  const [y, m] = d.split('-').map(Number)
  return Date.UTC(y, m, 1, 5)
}
export const stepEnd = (s: Step) => endOf(s.to ?? s.from)
/** Where a region stands: what is under way, and what comes next. */
export function standing(c: Cycle | undefined, now: number) {
  const steps = c?.steps ?? []
  // of several things under way, the one that ends soonest is where the work is
  const on = steps.filter((s) => startOf(s.from) <= now && stepEnd(s) > now).sort((a, b) => stepEnd(a) - stepEnd(b))
  const next = steps.filter((s) => startOf(s.from) > now).sort((a, b) => startOf(a.from) - startOf(b.from))[0] as Step | undefined
  return { on, next, over: !!steps.length && !on.length && !next }
}
/** The federal dates that put a duty on one region. */
export const lawFor = (region: string): LawDate[] => {
  const r = PLANNING_REGIONS.find((x) => x.id === region)
  return r ? BAAJA.filter((b) => b.scope === 'region' || (b.scope === 'operator' && r.market)) : []
}
export const order1920For = (region: string): { d: string; t: string }[] => {
  const r = PLANNING_REGIONS.find((x) => x.id === region)
  if (!r?.first) return []
  return r.second && r.second !== r.first
    ? [{ d: r.first, t: 'First Order No. 1920 filing due' }, { d: r.second, t: 'Second Order No. 1920 filing due' }]
    : [{ d: r.first, t: 'Order No. 1920 filing due' }]
}
