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
  /** what a reader has to know before the dates make sense */
  lead?: string
  sources: { t: string; u: string }[]
  /** when the dates were read, if later than the rest */
  read?: string
  steps: Step[]
  /** a standing meeting, too frequent to chart */
  meets?: { t: string; u: string; d: string[] }
  /** the process that follows this one, when it has no dates yet */
  after?: { t: string; what: string; u: string }
}

const ERCOT_RPG = 'https://www.ercot.com/committees/other/rpg'
const ERCOT_NEEDS = 'https://www.ercot.com/files/docs/2026/12/21/2026-Report-on-Existing-and-Potential-Electric-System-Constraints-and-Needs.pptx'
const ERCOT_STATUS = 'https://www.ercot.com/files/docs/2026/12/14/3.-Ongoing-Regional-Planning-Group-RPG-Submission-Status-Updates-2026-Economic-Study.pdf'
const ERCOT_BATCH = 'https://www.ercot.com/files/docs/2026/12/17/ERCOT_Batch_Zero_Verification_PUC_OM_2026-12-17.pdf'
const ERCOT_RULES = 'https://www.ercot.com/files/docs/2026/11/30/11-Interconnection-and-Grid-Analysis-Update.pdf'
const ERCOT_CTP = 'https://www.ercot.com/files/docs/2026/11/30/10-System-Planning-and-Weatherization-Update.pdf'
const NYISO_PSC = 'https://www.iso-ne.com/static-assets/documents/100042/2026-12-11_a2.3_nyiso_updates_on_comprehensive_system_planning_process.pdf'

export const CYCLES: Cycle[] = [
  {
    region: 'PJM',
    name: '2026 RTEP, Window 1',
    read: '2026-12-27',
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
    read: '2026-12-27',
    sources: [
      { t: 'SPP: 2027 ITP scope, table 7.1', u: 'https://www.spp.org/documents/75714/2027%20itp%20sunset%20&%20rtoe%20cpp%20transition%20assessment%20scope%20v1.0.pdf' },
      { t: 'Public Power: 2026 ITP approved, Nov 19, 2026', u: 'https://www.publicpower.org/periodical/article/spp-board-approves-2026-integrated-transmission-plan' },
    ],
    steps: [
      { from: '2026-11-17', t: '2026 ITP approved, $23.7 billion', k: 'decide', u: 'https://www.publicpower.org/periodical/article/spp-board-approves-2026-integrated-transmission-plan' },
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
    read: '2026-12-27',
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
    read: '2026-12-27',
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
    name: 'Batch Zero in place of the 2026 regional plan',
    read: '2026-12-27',
    lead: 'Texas regulators excused ERCOT from its usual yearly Regional Transmission Plan on June 18, 2026. The Batch Zero study of large loads will produce the next transmission plan instead, and a new yearly process is being written to follow it. Projects that large loads do not drive are still reviewed one at a time.',
    sources: [
      { t: 'ERCOT: constraints and needs report, Dec 21, 2026', u: ERCOT_NEEDS },
      { t: 'ERCOT: project status update, Dec 15, 2026', u: ERCOT_STATUS },
      { t: 'ERCOT: Batch Zero schedule given to regulators, Dec 17, 2026', u: ERCOT_BATCH },
      { t: 'ERCOT: large load rule changes, Dec 2026', u: ERCOT_RULES },
    ],
    steps: [
      { from: '2026-06-18', t: '2026 regional plan excused', k: 'decide', note: 'The state commission also approved the Batch Zero rules that day.', u: ERCOT_NEEDS },
      { from: '2026-12-10', t: 'Batch Zero audit posted', k: 'decide', note: 'ERCOT qualified 344 large loads, 180,072 MW at peak, and disqualified 18. It had paused the study on the governor’s August 3 order.', u: ERCOT_NEEDS },
      { from: '2026-12-15', t: '2026 economic study dropped', k: 'decide', note: 'ERCOT will take no more projects based on savings alone until it has new cases built from Batch Zero.', u: ERCOT_STATUS },
      { from: '2026-12-18', t: 'Long-term assessment posted', k: 'decide', note: 'Done every other year, looking up to 15 years out. The next is due in 2028.', u: 'https://www.ercot.com/gridinfo/planning' },
      { from: '2026-12-21', t: 'Constraints and needs report posted', k: 'decide', u: ERCOT_NEEDS },
      { from: '2027-01-15', to: '2027-01-22', t: 'Batch Zero cases posted', k: 'study', note: 'The starting grid models go up on ERCOT’s secure site.', u: ERCOT_BATCH, key: true },
      { from: '2027-01-29', t: 'Load changes due', k: 'input', note: 'The last day for utilities to tell ERCOT a large load is withdrawing, shrinking or changing its use.', u: ERCOT_BATCH },
      { from: '2027-01', to: '2027-03', t: 'Last separate project reviews', k: 'study', note: 'ERCOT plans to name its preferred options for the Muscovy and Voss Lake, San Antonio area and Rockhound to Longshore projects, then hand them to Batch Zero. Newer large-load projects go straight into the batch study.', u: ERCOT_STATUS },
      { from: '2027-01', to: '2027-03', t: 'Rules for later batches posted', k: 'input', soft: true, note: 'They cover Batch 1 onward and how batches fit the Comprehensive Transmission Plan. ERCOT says early 2027. In September it had aimed for board approval by spring.', u: ERCOT_RULES, key: true },
      { from: '2027-02', t: 'Request to move the April 9 deadline', k: 'decide', note: 'The current rules call for Batch Zero results by April 9, 2027, so ERCOT needs an exemption.', u: ERCOT_BATCH },
      { from: '2027-03-31', t: 'Rulings on disputed loads expected', k: 'decide', soft: true, note: 'ERCOT’s schedule assumes the state commission decides contested cases by then. Later rulings would likely push the study back.', u: ERCOT_BATCH },
      { from: '2027-04-15', to: '2027-04-22', t: 'Utilities’ projects due', k: 'input', note: 'Transmission owners submit the lines that would fix 2032 reliability problems.', u: ERCOT_BATCH },
      { from: '2027-04', to: '2027-10-08', t: 'Batch Zero study', k: 'study', u: ERCOT_BATCH },
      { from: '2027-10-08', t: 'Batch Zero results', k: 'decide', note: 'How much power each load can have, and when.', u: ERCOT_BATCH, key: true },
      { from: '2027-12-07', t: 'Loads must commit', k: 'input', note: 'Developers sign and post money to keep their share.', u: ERCOT_BATCH, key: true },
      { from: '2028-03-06', t: 'Batch Zero transmission plan', k: 'decide', note: 'The final list of lines. Comments open the next day.', u: ERCOT_BATCH, key: true },
      { from: '2028-04-10', to: '2028-04-11', t: 'ERCOT board vote on the lines', k: 'decide', u: ERCOT_BATCH, key: true },
    ],
    meets: { t: 'Regional Planning Group', u: ERCOT_RPG, d: ['2027-01-14', '2027-02-15', '2027-03-16', '2027-04-20', '2027-05-18', '2027-06-15', '2027-07-20', '2027-08-17', '2027-09-07', '2027-10-14', '2027-11-11', '2027-12-15'] },
    after: { t: 'Comprehensive Transmission Plan', what: 'ERCOT’s design starts a cycle every 12 months. Each runs about 20 months: a 6-month batch study, 2 months for loads to commit, then a 12-month reliability study, ending in one transmission plan a year. No start date is set.', u: ERCOT_CTP },
  },
  {
    region: 'SERTP',
    name: '2027 cycle',
    read: '2026-12-27',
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
    read: '2026-12-27',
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
    read: '2026-12-27',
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
    read: '2026-12-27',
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

// ---------- the Bipartisan American Affordability and Jobs Act ----------
export const BAAJA_SIGNED = '2026-12-03'
/** When the dates below, and who has to act on each, were last read against the law's text. */
export const BAAJA_READ = '2026-12-25'
export const BAAJA_LAW_URL = 'https://www.ferc.gov/sites/default/files/2026-12/BILLS-119hr2347eas.pdf'
export const BAAJA_FERC_URL = 'https://www.ferc.gov/BAAJA'
/** region: every planning region FERC oversees (all but ERCOT). operator: the grid operators among them. nation: agencies only. */
export type LawScope = 'region' | 'operator' | 'nation'
export type LawTopic = 'plan' | 'connect' | 'permit' | 'cost' | 'market'
export const LAW_TOPICS: Record<LawTopic, string> = { plan: 'Planning', connect: 'Interconnection', permit: 'Permits', cost: 'Data centers and rates', market: 'Markets and technology' }
export type LawActor = 'ferc' | 'rto' | 'other'
export const LAW_ACTORS: Record<LawActor, string> = { ferc: 'FERC acts', rto: 'RTOs and regions act', other: 'Others act' }
export interface LawDate {
  id: string
  d: LooseDay
  topic: LawTopic
  t: string
  /** shorter still, for the chart */
  s: string
  who: string
  what: string
  /** what the law says it has to contain */
  has?: string[]
  /** what follows, where no date can be given */
  then?: string
  sec: string
  scope: LawScope
  /** who has to act by this date: FERC, the grid operators and planning regions, or somebody else */
  by: LawActor
  /** exactly what they have to do by then, and who comes after them */
  duty: string
  /** counted from another deadline, so it moves if that one is met early */
  soft?: boolean
  /** the date that comes after this one in the same chain */
  next?: string
  /** a planning date for the regions' own timelines */
  board?: boolean
  u?: string
}
/** Days and months are counted from the signing on December 3, 2026, in the law's own words. */
export const BAAJA: LawDate[] = [
  { id: 'eia', d: '2027-01-01', topic: 'cost', by: 'other', duty: 'The Energy Information Administration changes its survey. Nothing is due from FERC or the RTOs.', t: 'Data center power use on the federal utility survey', s: 'Data center survey', who: 'Energy Information Administration', what: 'The yearly survey of utilities, Form 861, has to count data centers and other computing sites separately. The law sets this 90 days before April 1.', sec: 'Sec. 2114', scope: 'nation' },
  { id: 'comments', d: '2027-01-15', topic: 'plan', by: 'other', duty: 'Anyone may send FERC comments. This is not a deadline for FERC or the RTOs.', t: 'Comments on FERC’s priorities due', s: 'Comments due', who: 'Anyone', what: 'FERC wants comments, five pages at most, on what to do first under the law.', sec: 'FERC notice', scope: 'nation', next: 'interregional', board: true, u: BAAJA_FERC_URL },
  { id: 'pricing', d: '2027-03-03', topic: 'cost', by: 'ferc', duty: 'FERC revises its policy and proposes a rule. Utilities set new rates only after the final rule.', t: 'New transmission pricing policy for data centers', s: 'Data center pricing', who: 'FERC', what: 'FERC has to rewrite its 1994 pricing policy and propose a rule to match.', has: ['Data centers pay the average cost of the grid plus a share of the new cost they cause', 'What they pay comes off other customers’ transmission bill', 'A lower rate for data centers that accept service that can be cut'], sec: 'Sec. 2107', scope: 'nation', next: 'pricing-final' },
  { id: 'interregional', d: '2027-06-01', topic: 'plan', by: 'ferc', duty: 'FERC issues the rule. RTOs and the other planning regions then file their processes by December 3, 2028.', t: 'Interregional planning rule', s: 'Joint planning rule', who: 'FERC', what: 'A rule making every region plan jointly with each neighbor. Regions already under Order No. 1920 are covered for their own regional plans, but not for the joint ones.', has: ['Neighbors share one set of assumptions and models, on one schedule', 'One list of benefits, from reliability to lower losses, for choosing lines and splitting costs', 'Customers who get little or no benefit cannot be made to pay', 'A line picked this way meets most of the tests for a federal construction permit'], sec: 'Sec. 2103', scope: 'region', next: 'file', board: true },
  { id: 'forests', d: '2027-06-01', topic: 'permit', by: 'other', duty: 'The Interior and Agriculture departments each adopt the exemptions.', t: 'Quicker review for lines on federal land', s: 'Federal land reviews', who: 'Interior and Agriculture', what: 'Each department has to exempt some grid work from full environmental review.', has: ['Lines in approved corridors', 'Upgrades and new wire in existing rights-of-way', 'Batteries on land that was already disturbed'], sec: 'Sec. 2214', scope: 'nation' },
  { id: 'community', d: '2027-06-01', topic: 'cost', by: 'other', duty: 'DOE opens the program and publishes the toolkit.', t: 'Data center help for local governments', s: 'Local toolkit', who: 'DOE', what: 'DOE has to open an assistance program and publish a plain-English toolkit for towns, counties and tribes weighing data centers.', sec: 'Sec. 2117', scope: 'nation' },
  { id: 'btm', d: '2027-06-01', topic: 'market', by: 'rto', duty: 'Each RTO files its market rule changes at FERC.', t: 'RTOs file rules for behind-the-meter power', s: 'Behind-the-meter filings', who: 'RTOs with FERC markets', what: 'Batteries, fuel cells and generators from 5 kW to 5 MW on customers’ sites, once pooled to 100 kW, get a way into the wholesale markets.', sec: 'Sec. 2108', scope: 'operator', next: 'btm-ferc' },
  { id: 'btm-ferc', d: '2027-11-28', topic: 'market', by: 'ferc', duty: 'FERC approves each RTO’s filing or orders changes.', t: 'FERC rules on the behind-the-meter filings', s: 'FERC decides', who: 'FERC', what: 'FERC has 180 days from each filing to approve it or order changes. This date assumes a filing on the last day.', sec: 'Sec. 2108', scope: 'operator', soft: true, next: 'btm-law' },
  { id: 'doe', d: '2027-12-03', topic: 'plan', by: 'other', duty: 'DOE completes the study.', t: 'DOE’s national congestion study', s: 'DOE congestion study', who: 'DOE', what: 'A study of where the grid is short of capacity, done with states, tribes and the planning regions.', has: ['It may name areas where shortages hurt customers', 'States and tribes comment before the report'], then: 'Repeated every three years, so again by December 2030.', sec: 'Sec. 2103', scope: 'nation', board: true },
  { id: 'local', d: '2027-12-03', topic: 'plan', by: 'ferc', duty: 'FERC sets the procedure by rule. State commissions can then use it.', t: 'State challenges to local transmission plans', s: 'Local plan challenges', who: 'FERC', what: 'A rule letting state commissions send a utility’s local transmission planning to FERC for investigation.', has: ['FERC either dismisses the referral with reasons or opens an investigation', 'The state can put up to three people on the team', 'First findings within 120 days of the public notice'], sec: 'Sec. 2104', scope: 'nation' },
  { id: 'queues', d: '2027-12-03', topic: 'connect', by: 'ferc', duty: 'FERC opens the rulemaking. Transmission providers have nothing due on this date.', t: 'FERC opens a rule on faster interconnection studies', s: 'Queue automation', who: 'FERC', what: 'The proposal has to get transmission providers using automation and AI to study generator requests.', then: 'FERC has to return to it at least every four years.', sec: 'Sec. 2110', scope: 'nation' },
  { id: 'data', d: '2027-12-03', topic: 'connect', by: 'ferc', duty: 'FERC issues the rule or order, and publishes the study standard with DOE.', t: 'Grid data opened to developers', s: 'Grid data rule', who: 'FERC, with DOE', what: 'At least one rule or order on sharing grid data, and a published standard for running interconnection studies automatically.', has: ['Requested grid data comes within 15 days unless FERC sets another limit', 'Complaints decided within 60 days when FERC finds a violation'], sec: 'Sec. 2111', scope: 'nation' },
  { id: 'gets', d: '2027-12-03', topic: 'market', by: 'ferc', duty: 'FERC issues the rule or order. Utilities then evaluate their systems on the schedule it sets.', t: 'Rule on grid-enhancing technology', s: 'Grid technology rule', who: 'FERC', what: 'Utilities have to check their systems for places where better wire and controls pay for themselves.', has: ['Where benefits beat costs, the utility has to install them', 'Decisions are reported to FERC', 'FERC sets a penalty for utilities that do not'], sec: 'Sec. 2109', scope: 'nation' },
  { id: 'pricing-final', d: '2028-03-03', topic: 'cost', by: 'ferc', duty: 'FERC issues the final rule. Utilities then set or revise their rates.', t: 'Final data center transmission rate rule', s: 'Final rate rule', who: 'FERC', what: 'Due one year after FERC proposes it. This date assumes the proposal comes on its last day.', sec: 'Sec. 2107', scope: 'nation', soft: true },
  { id: 'combined', d: '2028-06-03', topic: 'plan', by: 'ferc', duty: 'FERC issues the rule. RTOs then file their combined process by December 3, 2028.', t: 'One process for plans and hookups', s: 'Combined process rule', who: 'FERC', what: 'A rule making RTOs combine generator interconnection with regional planning.', has: ['Looks 20 years out at demand and generation', 'Publishes places to connect, with a fixed fee per megawatt set in advance', 'One decision point, nonrefundable security and penalties for dropping out late'], sec: 'Sec. 2106', scope: 'operator', next: 'file', board: true },
  { id: 'permits', d: '2028-06-03', topic: 'permit', by: 'other', duty: 'The federal agencies update their rules and agreements.', t: 'Rules for one federal lead on line permits', s: 'Lead agency rules', who: 'Federal agencies', what: 'The deadline to update the rules and agreements for coordinating federal permits on transmission lines. FERC leads for lines it permits, Interior for lines on its offshore leases.', sec: 'Sec. 2101', scope: 'nation' },
  { id: 'btm-law', d: '2028-06-03', topic: 'market', by: 'rto', duty: 'RTOs’ market rules have to comply from this date.', t: 'Old behind-the-meter limits become unlawful', s: 'Old limits end', who: 'RTOs with FERC markets', what: 'From this date, market rules that shut out qualifying customer-sited power are treated as unjust and unreasonable.', sec: 'Sec. 2108', scope: 'operator' },
  { id: 'file', d: '2028-12-03', topic: 'plan', by: 'rto', duty: 'RTOs and the other planning regions file at FERC. FERC then decides whether to approve.', t: 'Regions file their processes', s: 'Regions file', who: 'RTOs and other planning regions', what: 'Regional and joint interregional processes are due at FERC. RTOs also file their combined process.', then: 'Once FERC approves, the first cycle starts within a year and repeats at least every four years. The RTOs’ combined process runs at least every two.', sec: 'Secs. 2103, 2106', scope: 'region', next: 'late', board: true },
  { id: 'offshore', d: '2028-12-03', topic: 'permit', by: 'other', duty: 'Interior and DOE name the routes, and Interior issues the rule.', t: 'Offshore cable routes and permit rule', s: 'Offshore routes', who: 'Interior and DOE', what: 'Preferred routes for offshore transmission cables, and a final rule on federal approvals for them.', then: 'Routes are reviewed at least every three years.', sec: 'Sec. 2252', scope: 'nation' },
  { id: 'late', d: '2029-06-03', topic: 'plan', by: 'rto', duty: 'A region that was given more time files at FERC.', t: 'Latest date for a region that missed the filing', s: 'Last extension', who: 'RTOs and other planning regions', what: 'FERC can give a region that did not file up to six more months.', sec: 'Sec. 2103', scope: 'region', soft: true },
]
/** The same in two or three words, for a label beside the date. */
export const lawAction = (b: LawDate) => (b.by === 'ferc' ? 'FERC action' : b.by === 'rto' ? (b.scope === 'region' ? 'RTO and region action' : 'RTO action') : b.who === 'Anyone' ? 'Public comment' : b.who === 'DOE' ? 'DOE action' : 'Other agency action')
export const lawDate = (id?: string) => BAAJA.find((b) => b.id === id)
/** The dates that lead to one date and follow from it, in order. */
export function lawChain(id: string): LawDate[] {
  const ids = new Set([id])
  // everything upstream, then everything downstream
  for (let grew = true; grew; ) {
    const n = ids.size
    for (const b of BAAJA) if (b.next && ids.has(b.next)) ids.add(b.id)
    grew = ids.size > n
  }
  for (let b = lawDate(id)?.next; b; b = lawDate(b)?.next) ids.add(b)
  return BAAJA.filter((b) => ids.has(b.id))
}
/** Parts of the law with no deadline, because they took effect when it was signed. */
export const LAW_NOW: { id: string; h: string; t: string; sec: string }[] = [
  { id: 'now-siting', h: 'Federal permits for the biggest lines', t: 'FERC can permit lines of 230 kV and up that it finds in the national interest, with the state’s year to act counted from the day the state application is filed.', sec: 'Sec. 2101' },
  { id: 'now-row', h: 'Upgrades in existing rights-of-way', t: 'Work that keeps or adds capacity in an existing right-of-way needs no federal environmental review.', sec: 'Sec. 2102' },
  { id: 'now-rofr', h: 'No federal right of first refusal', t: 'Incumbent utilities have no federal right of first refusal on lines picked in regional plans, unless a FERC rule in force at signing says otherwise.', sec: 'Sec. 2105' },
  { id: 'now-governance', h: 'FERC’s say over grid operators’ boards', t: 'FERC has clear authority over how grid operators are governed.', sec: 'Sec. 2116' },
]
/** The dates shown over the regions' own timelines. */
export const LAW_BOARD = BAAJA.filter((b) => b.board)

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
  return r ? LAW_BOARD.filter((b) => b.scope === 'region' || (b.scope === 'operator' && r.market)) : []
}
export const order1920For = (region: string): { d: string; t: string }[] => {
  const r = PLANNING_REGIONS.find((x) => x.id === region)
  if (!r?.first) return []
  return r.second && r.second !== r.first
    ? [{ d: r.first, t: 'First Order No. 1920 filing due' }, { d: r.second, t: 'Second Order No. 1920 filing due' }]
    : [{ d: r.first, t: 'Order No. 1920 filing due' }]
}
