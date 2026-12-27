// Large loads (data centers and other big new customers): how each region studies and connects
// them, on what service, and what is due next. Two layers feed the tab.
//
// This file is the hand-read one. Every date, size and study length was read on LOADS_READ from
// the document linked beside it: tariff filings at FERC, operators' slide decks, the statute.
// Where a source gives only a month or calls a date a target, the date is a month or marked soft.
// Most dates are then looked after by load-dates.ts, which finds the same sentence in the source's
// newer documents; the wording, sizes and study lengths change only by hand.
//
// The other layer refreshes: scripts/snapshot-currents-loads.ts reads each docket from FERC's
// eLibrary into currents-loads.json (see currents-loads.ts). Comment deadlines, requested start
// dates and what FERC has done come from there, never from here.
import { documentUrl } from './currents-hot.ts'
import { MISO_EPR, MISO_EPR_RULES, MISO_ERAS, SPP_MISSOURI, SPP_NOV, SPP_PORTAL, SPP_STAGES, STUDIES_READ } from './load-studies.ts'
import { BAAJA_LAW_URL, endOf, startOf, type LooseDay, type StepKind } from './planning-cycles.ts'

export const LOADS_READ = '2026-12-27'

export type LoadArea = 'ERCOT' | 'PJM' | 'MISO' | 'SPP' | 'CAISO' | 'NYISO' | 'ISONE' | 'US' | 'OUT'
export const LOAD_AREAS: [LoadArea, string][] = [['ERCOT', 'ERCOT'], ['PJM', 'PJM'], ['MISO', 'MISO'], ['SPP', 'SPP'], ['CAISO', 'CAISO'], ['NYISO', 'NYISO'], ['ISONE', 'ISO-NE'], ['OUT', 'Outside the markets'], ['US', 'National']]
export const areaName = (a: LoadArea) => LOAD_AREAS.find(([id]) => id === a)![1]

export type LoadTopic = 'connect' | 'service' | 'adequacy' | 'reliability'
export const LOAD_TOPICS: Record<LoadTopic, string> = { connect: 'Interconnection', service: 'Service and cost', adequacy: 'Resource adequacy', reliability: 'Reliability' }
/** The three kinds of step, named for this tab: applying is what a customer does, not a comment window. */
export const LOAD_STEP: Record<StepKind, string> = { study: 'Study', input: 'Apply or respond', decide: 'Decision or start' }

/** law: enacted or in force. asked: filed and waiting. ahead: announced, rules not written yet. */
export type LoadState = 'force' | 'asked' | 'ahead'
export const LOAD_STATE: Record<LoadState, string> = { force: 'In force', asked: 'Proposed', ahead: 'Not written yet' }

export interface LoadStep {
  from: LooseDay
  to?: LooseDay
  /** still going when its source was written, with no end date given */
  open?: boolean
  t: string
  k: StepKind
  note?: string
  /** a target, an estimate, or a span worked out from the source's own numbers */
  soft?: boolean
  /** worth listing among the next dates across the country */
  key?: boolean
  /** a step in the regulator's own process (FERC, or the Texas PUC in ERCOT): a filing, a deadline, a ruling */
  reg?: boolean
  /** a meeting anyone can join, not a step in a rule */
  meet?: boolean
  /** words that mark the place in a long source */
  find?: string
  /** where this step stands, when it differs from its item: a later version not filed yet */
  state?: LoadState
  /** only true while the item's own docket has this status */
  until?: 'deficient'
  u: string
}
export interface LoadItem {
  id: string
  area: LoadArea
  topic: LoadTopic
  name: string
  state: LoadState
  /** one or two sentences: what it is and where it stands */
  what: string
  facts?: [string, string][]
  /** a breakdown worth drawing: megawatts by group */
  split?: { title: string; unit: string; rows: [string, number, string?][] }
  steps: LoadStep[]
  dockets?: string[]
  /** another item to read beside this one */
  see?: string
  sources: { t: string; u: string }[]
  /** when it was read, if later than the rest */
  read?: string
}

// ---------- sources used more than once ----------
const PUC_DECK = 'https://www.ercot.com/files/docs/2026/12/17/ERCOT_Batch_Zero_Verification_PUC_OM_2026-12-17.pdf'
const PUC_AUDIT = 'https://www.ercot.com/files/docs/2026/12/10/Batch_Zero_Verification_and_Audit_Report_2026-12-10-.pdf'
const ERCOT_TRENDING = 'https://www.ercot.com/files/docs/2026/06/18/Trending-Topics-ERCOT-s-New-Batch-Connection-Process-for-Large-Electricity-Users-v2.pdf'
const ERCOT_ITEM7 = 'https://www.ercot.com/files/docs/2026/12/02/7-High-Impact-Policy-Discussions-in-the-Stakeholder-Process.pdf'
const ERCOT_ITEM10 = 'https://www.ercot.com/files/docs/2026/11/30/10-System-Planning-and-Weatherization-Update.pdf'
const ERCOT_ITEM11 = 'https://www.ercot.com/files/docs/2026/11/30/11-Interconnection-and-Grid-Analysis-Update.pdf'
const ERCOT_PAGE = 'https://www.ercot.com/services/rq/large-load-integration'
const PJM_FEP = documentUrl('20261116-5340')
const PJM_TOS = documentUrl('20261116-5300')
const PJM_OPS = documentUrl('20261116-5309')
const PJM_BACKSTOP = documentUrl('20261109-5216')
const PJM_BACKSTOP_ORDER = documentUrl('20260929-3099')
const PJM_BRIEFS = documentUrl('20261023-3114')
const PJM_REGISTRY_ORDER = documentUrl('20261009-3055')
const PJM_AUCTION = 'https://www.pjm.com/-/media/DotCom/markets-ops/rpm/rpm-auction-info/2029-2030/2029-2030-bra-results-report.pdf'
const MISO_LLPR = documentUrl('20261116-5323')
const MISO_GRITS = documentUrl('20261116-5326')
const MISO_LARS = documentUrl('20261002-5074')
const MISO_LARS_LETTER = documentUrl('20261130-3027')
const MISO_ZERO = documentUrl('20260818-5152')
const MISO_IRR = documentUrl('20260828-5278')
const MISO_ERAS_FILING = documentUrl('20260916-5117')
const MISO_ERAS_ORDER = documentUrl('20261026-3030')
const SPP_HILL_ORDER = documentUrl('20260114-3109')
const SPP_CHILLS_ORDER = documentUrl('20260605-3090')
const SPP_PALS = documentUrl('20261119-5243')
const SPP_LIMIT = documentUrl('20261119-5227')
const SPP_SERVICE = documentUrl('20261118-5252')
const CAISO_FILING = documentUrl('20261116-5343')
const CAISO_BOARD = 'https://www.caiso.com/documents/decision-on-large-load-enhancements-presentation-oct-2026.pdf'
const NYISO_FILING = documentUrl('20261116-5282')
const NYISO_OWNERS = documentUrl('20261214-5309')
const ISONE_FILING = documentUrl('20261113-5007')
const SHOW_CAUSE = documentUrl('20260618-3110')
const NERC_ORDER = documentUrl('20260716-3041')
const NERC_STANDARDS = documentUrl('20261117-5143')
const NERC_REGISTRY = documentUrl('20261021-5204')
const TRISTATE_ORDER = documentUrl('20260814-3083')
const BPA_NOV = 'https://www.bpa.gov/-/media/Aep/transmission/grid-access-transformation/Nov-18-Workshop-Presentation.pdf'
const BPA_DEC = 'https://www.bpa.gov/-/media/Aep/transmission/grid-access-transformation/Dec16-17-Workshop-Presentation.pdf'
const DUKE_NC = 'https://www.selc.org/wp-content/uploads/2026/10/2026-10-06-Duke-Energy-LLT-Settlement.pdf'
const DUKE_ORDER = 'https://gcn.com/north-carolina-duke-energy-rate-hikes/23418/'
const DUKE_WUNC = 'https://www.wunc.org/2026-11-18/nc-regulators-approve-new-rates-for-data-centers-in-rate-hike-plan'
const DUKE_WLOS = 'https://wlos.com/news/local/nc-regulators-approve-duke-energy-rate-increases-data-center-protections'

export const LOAD_ITEMS: LoadItem[] = [
  // ---------- ERCOT: the Texas PUC decides here, not FERC ----------
  {
    id: 'batch-zero', area: 'ERCOT', topic: 'connect', name: 'Batch Zero', state: 'force',
    what: 'ERCOT’s first study of large loads as one group instead of one at a time. 344 projects qualified in the December audit. Loads that were already far along are the base case; the rest are studied together and told how many megawatts they can have, and when.',
    facts: [['Who is in it', 'Loads of 75 MW or more'], ['Qualified', '344 projects, 180,072 MW'], ['Studied', '136 projects, 107,296 MW'], ['Left out', '18 disqualified, 11,237 MW'], ['Decided by', 'Texas PUC, Project 59142'], ['Rules', 'PGRR145 and NPRR1325']],
    split: {
      title: 'What the 344 projects are', unit: 'MW',
      rows: [
        ['Studied: firm', 88353, '112 projects'], ['Studied: flexible', 11665, '15 projects that can be curtailed'], ['Studied: brings its own generation', 7278, '9 projects'],
        ['Base: advancing', 31215, '57 projects'], ['Base: energized since Mar 25, 2022', 15496, '59 projects'], ['Base: energized earlier', 9022, '51 projects'], ['Base: interim reviews done', 6604, '17 projects'], ['Base: committed', 6183, '14 projects'], ['Base: Permian plan', 3056, '9 projects'], ['Base: net metering', 1200, '1 project'],
      ],
    },
    steps: [
      { from: '2026-06-18', t: 'PUC approves the process', reg: true, k: 'decide', u: ERCOT_TRENDING },
      { from: '2026-08-03', to: '2026-12-10', t: 'Paused for an audit', k: 'decide', note: 'The Governor’s directive stopped the study until ERCOT verified the projects. Results had been due April 9, 2027.', u: PUC_AUDIT },
      { from: '2027-01-15', to: '2027-01-22', t: 'Starting cases posted', k: 'study', key: true, u: PUC_DECK },
      { from: '2027-01-29', t: 'Last day to shrink or withdraw', k: 'input', note: 'By 5 p.m. Central: reduce megawatts, withdraw, or change the mix of firm and flexible load.', key: true, u: PUC_DECK },
      { from: '2027-02', t: 'PUC asked to move an April 9 deadline', reg: true, k: 'decide', note: 'A good cause exception, so transmission companies get 30 more days for their project lists.', u: PUC_DECK },
      { from: '2027-03-31', t: 'PUC rulings on disputed projects', reg: true, k: 'decide', note: 'The schedule assumes contested eligibility cases are settled by then.', soft: true, u: PUC_DECK },
      { from: '2027-04-15', to: '2027-04-22', t: 'Transmission projects due', k: 'input', note: 'Transmission companies propose the lines and stations the new load needs.', u: PUC_DECK },
      { from: '2027-04-22', to: '2027-10-08', t: 'Batch study', k: 'study', note: 'ERCOT gives April to October 2027.', u: PUC_DECK },
      { from: '2027-10-08', t: 'Study results', k: 'decide', note: 'Each project learns the megawatts it can have, by year.', key: true, u: PUC_DECK },
      { from: '2027-10-08', to: '2027-12-07', t: 'Commit or leave', k: 'input', note: 'A 60-day window ending December 7, 2027.', u: PUC_DECK },
      { from: '2027-12-07', to: '2028-03-06', t: 'Refinement study', k: 'study', note: 'A 90-day study of the loads that committed. It ends in the final transmission plan.', u: PUC_DECK },
      { from: '2028-03-07', to: '2028-04', t: 'Planning group comments', k: 'input', note: 'Three to seven weeks.', soft: true, u: PUC_DECK },
      { from: '2028-04-10', to: '2028-04-11', t: 'ERCOT board votes on the plan', k: 'decide', u: PUC_DECK },
    ],
    see: 'batch-one',
    sources: [{ t: 'ERCOT to the PUC, Dec 17, 2026 (slides)', u: PUC_DECK }, { t: 'Verification and audit report, Dec 10, 2026', u: PUC_AUDIT }, { t: 'ERCOT large load page', u: ERCOT_PAGE }, { t: 'Rule PGRR145', u: 'https://www.ercot.com/mktrules/issues/PGRR145' }],
  },
  {
    id: 'batch-one', area: 'ERCOT', topic: 'connect', name: 'Batch 1 and after', state: 'ahead',
    what: 'The next group, for loads that missed or were cut from Batch Zero. The study becomes the first step of a yearly transmission plan. Its rules are not written yet, and ERCOT has given no newer opening date since Batch Zero slipped six months.',
    facts: [['Applications', 'Summer 2027, as ERCOT said on Jun 18, 2026'], ['How often', 'A new cycle every 12 months'], ['One cycle', 'About 20 months, start to plan'], ['Rules', 'Not posted yet']],
    steps: [
      { from: '2027-01', to: '2027-03', t: 'Rules for Batch 1 posted', k: 'input', note: 'ERCOT’s December board slides say “early 2027” for the intake and study rules.', soft: true, key: true, u: ERCOT_ITEM11 },
      { from: '2027-04', t: 'Board considers the rules', k: 'decide', note: 'The batch study rules and the Comprehensive Transmission Plan together, “expected in April 2027”.', soft: true, key: true, u: ERCOT_ITEM7 },
      { from: '2027-06', to: '2027-09', t: 'Applications open', k: 'input', note: 'ERCOT said “beginning in Summer 2027” on June 18, 2026, before the audit moved Batch Zero back six months. No later statement was found.', soft: true, key: true, u: ERCOT_TRENDING },
    ],
    see: 'batch-zero',
    split: { title: 'One yearly cycle, in months', unit: 'months', rows: [['Batch study', 6], ['Commit', 2], ['Reliability study and plan', 12]] },
    sources: [{ t: 'ERCOT on the new batch process, Jun 18, 2026', u: ERCOT_TRENDING }, { t: 'Board item 7, Dec 2026', u: ERCOT_ITEM7 }, { t: 'Board item 10, Dec 2026', u: ERCOT_ITEM10 }, { t: 'Board item 11, Dec 2026', u: ERCOT_ITEM11 }],
  },
  {
    id: 'ercot-sb6', area: 'ERCOT', topic: 'reliability', name: 'Curtailment and ride-through', state: 'ahead',
    what: 'Rules under Texas’s Senate Bill 6 for cutting large loads in an emergency, plus a new large load definition to match the national computing load standards.',
    facts: [['Curtailable loads', 'Net metered, or backed by their own supply'], ['Computing loads', 'Study rules from 50 MW'], ['Exemptions from ride-through', 'NOGRR291']],
    steps: [
      { from: '2026-10', to: '2026-11', t: 'Curtailment workshops', k: 'input', u: ERCOT_ITEM7 },
      { from: '2026-12', t: 'First curtailment rule posted', k: 'input', note: 'ERCOT’s target. Whether it has been posted was not confirmed.', soft: true, u: ERCOT_ITEM7 },
      { from: '2026-12', to: '2027-03', t: 'New large load definition posted', k: 'input', note: 'ERCOT says late 2026 or early 2027.', soft: true, u: ERCOT_ITEM11 },
    ],
    see: 'nerc',
    sources: [{ t: 'Board item 7, Dec 2026', u: ERCOT_ITEM7 }, { t: 'Board item 11, Dec 2026', u: ERCOT_ITEM11 }],
  },
  // ---------- PJM ----------
  {
    id: 'pjm-fast', area: 'PJM', topic: 'connect', name: 'Fast Energization Process', state: 'asked',
    what: 'One 12-month study for new generation and new large loads together, in place of separate tracks. PJM says it takes half the time of today’s cycle.',
    facts: [['Who must use it', 'Loads of 50 MW or more'], ['Study', '12 months, one cluster'], ['First cycle ends', '2029'], ['PJM asked FERC to rule', 'Within 120 days of Nov 16, 2026']],
    steps: [
      { from: '2027-11', to: '2028-05', t: 'First window open', k: 'input', note: 'Late November 2027 to a soft close in early May 2028.', soft: true, key: true, u: PJM_FEP },
      { from: '2028-05', to: '2028-08', t: 'Early engagement', k: 'input', note: '14 weeks, then the application deadline in August 2028.', soft: true, u: PJM_FEP },
      { from: '2028-08', to: '2029-08', t: '12-month study', k: 'study', note: 'Twelve months counted from the August 2028 deadline. PJM itself says only that the first cycle would finish in 2029.', soft: true, u: PJM_FEP },
    ],
    dockets: ['ER27-531', 'EL26-67', 'ER27-520'],
    see: 'pjm-service',
    sources: [{ t: 'PJM’s filing, ER27-531', u: PJM_FEP }],
  },
  {
    id: 'pjm-service', area: 'PJM', topic: 'service', name: 'New services and co-location', state: 'asked',
    what: 'New kinds of service for loads that share a site with a generator or can live with less than full firm supply, and the contracts that make the customer cover its transmission costs.',
    facts: [['New services', 'Interim, firm contract demand, non-firm contract demand'], ['Interim rights start', 'In 2029, PJM estimates'], ['Cost contracts', 'From the transmission owners, ER27-520']],
    steps: [
      { from: '2026-06-18', t: 'FERC order on co-location', reg: true, k: 'decide', u: documentUrl('20260618-3103') },
      { from: '2026-12-17', t: 'FERC order on rehearing and compliance', reg: true, k: 'decide', u: documentUrl('20261217-3080') },
      { from: '2029-01', to: '2029-12', t: 'Interim rights begin', k: 'decide', note: 'PJM estimates it can start granting them in 2029, with no month.', soft: true, u: PJM_FEP },
    ],
    dockets: ['ER27-531', 'ER27-520', 'EL25-49', 'ER26-1479'],
    see: 'pjm-fast',
    sources: [{ t: 'PJM’s filing, ER27-531', u: PJM_FEP }, { t: 'Transmission owners’ filing, ER27-520', u: PJM_TOS }],
  },
  {
    id: 'pjm-backstop', area: 'PJM', topic: 'adequacy', name: 'Backstop procurement', state: 'asked',
    what: 'A one-time purchase of new supply outside the capacity auction, driven by large load growth. FERC accepted the first version in September and asked for more on who pays; PJM filed revised rules in November.',
    facts: [['Latest auction', '16,313 MW short of the 2029/30 requirement'], ['Offers', 'Four-week window'], ['PJM asked for an order', 'By Jan 29, 2027'], ['Still argued', 'Cost split, exit rules, collateral']],
    steps: [
      { from: '2026-09-29', t: 'FERC accepts, suspends to Feb 28', reg: true, k: 'decide', u: PJM_BACKSTOP_ORDER },
      { from: '2026-12-22', t: '2029/30 auction falls short', k: 'decide', u: PJM_AUCTION },
      { from: '2027-01-11', t: 'Opening briefs due', reg: true, k: 'input', note: 'On cost allocation, owner exit rules and collateral, by 5 p.m. in EL26-108.', key: true, u: PJM_BRIEFS },
      { from: '2027-01-26', t: 'Reply briefs due', reg: true, k: 'input', key: true, u: PJM_BRIEFS },
      { from: '2027-03-01', to: '2027-03-28', t: 'Offer window', k: 'input', note: 'PJM anticipates starting March 1, for four weeks, if FERC accepts the revised rules.', soft: true, key: true, u: PJM_BACKSTOP },
      { from: '2027-05', t: 'Winners committed', k: 'decide', note: 'Early May 2027.', soft: true, key: true, u: PJM_BACKSTOP },
    ],
    dockets: ['ER27-454', 'ER26-3380', 'EL26-108'],
    see: 'pjm-registry',
    sources: [{ t: 'Revised rules, ER27-454', u: PJM_BACKSTOP }, { t: 'FERC’s Sep 29 order', u: PJM_BACKSTOP_ORDER }, { t: '2029/30 auction report', u: PJM_AUCTION }],
  },
  {
    id: 'pjm-registry', area: 'PJM', topic: 'adequacy', name: 'Large load registry', state: 'force',
    what: 'FERC let PJM define and register large loads from October 12, 2026, but rejected Interim Resource Adequacy Service, which would have curtailed loads that arrive without their own supply. PJM is working on another version.',
    facts: [['Accepted', 'Definition and registry'], ['Rejected', 'Interim Resource Adequacy Service'], ['Next', 'A revised proposal, no filing date given']],
    steps: [
      { from: '2026-10-09', t: 'FERC splits the proposal', reg: true, k: 'decide', u: PJM_REGISTRY_ORDER },
      { from: '2026-11-09', t: 'PJM files the registry rules', reg: true, k: 'input', u: documentUrl('20261109-5217') },
    ],
    dockets: ['ER26-3515'],
    see: 'pjm-backstop',
    sources: [{ t: 'FERC’s Oct 9 order', u: PJM_REGISTRY_ORDER }],
  },
  {
    id: 'pjm-ops', area: 'PJM', topic: 'reliability', name: 'Computing load operating rules', state: 'asked',
    what: 'Operating requirements for sites whose load runs through power electronics, so that they do not all drop off at once when voltage dips.',
    facts: [['Who is covered', '25 MW or more of computing load'], ['Sites already agreed, being built or running', 'Covered, with at least a year to comply']],
    steps: [],
    dockets: ['ER27-522'],
    see: 'nerc',
    sources: [{ t: 'PJM’s filing, ER27-522', u: PJM_OPS }],
  },
  // ---------- MISO ----------
  {
    id: 'miso-epr', read: STUDIES_READ, area: 'MISO', topic: 'connect', name: 'Expedited reviews running now (EPR)', state: 'force',
    what: 'How MISO studies the grid work for new large loads today. Utilities send requests in rounds, and a round starts at least every other month. MISO checks each one for reliability problems, shows the results at a public meeting, and approves it after five business days for comments.',
    facts: [['In the three latest rounds', '46 requests, 18,656 MW of new load'], ['As of Nov 3, 2026', '5 approved, 5 with results ready, 36 in study'], ['Who can ask', 'Transmission owners only'], ['What follows it', 'The Large Load Project Review, if FERC accepts it']],
    steps: [
      { from: '2026-06', open: true, t: 'June round: 4 of 9 approved', k: 'study', note: '3,452 MW. As of November 3, four more had results ready and one was in study.', u: MISO_EPR },
      { from: '2026-08', open: true, t: 'August round: 1 of 13 approved', k: 'study', note: '6,825 MW. As of November 3, the other twelve were in study.', u: MISO_EPR },
      { from: '2026-10', open: true, t: 'October round: 23 of 24 in study', k: 'study', note: '8,379 MW. As of November 3, one had results ready.', u: MISO_EPR },
    ],
    see: 'miso-review',
    sources: [{ t: 'MISO’s review statistics, Nov 3, 2026', u: MISO_EPR }, { t: 'MISO’s rules for these reviews', u: MISO_EPR_RULES }, { t: 'MISO’s filing, ER27-526', u: MISO_LLPR }],
  },
  {
    id: 'miso-review', area: 'MISO', topic: 'connect', name: 'Large Load Project Review', state: 'asked',
    what: 'A new study track run three times a year, with a cost contract for the upgrades each load causes and interim service while they are built.',
    facts: [['Who must use it', '50 MW or more, or 25 MW added'], ['Cycles', 'Three every 365 days'], ['Fee and deposit', '$250,000 and $100,000'], ['Later deadlines', 'Posted 90 days ahead']],
    steps: [{ from: '2027-03-01', t: 'First application deadline', k: 'input', note: 'If FERC accepts the filing.', key: true, u: MISO_LLPR }],
    dockets: ['ER27-526', 'EL26-70'],
    see: 'miso-pair',
    sources: [{ t: 'MISO’s filing, ER27-526', u: MISO_LLPR }],
  },
  {
    id: 'miso-eras', read: STUDIES_READ, area: 'MISO', topic: 'adequacy', name: 'Fast generator studies (ERAS)', state: 'force',
    what: 'A temporary fast lane for power plants that MISO’s utilities need soon, with one study period a quarter. It studies generation, not the loads themselves. FERC let MISO run it four months longer, through 2027.',
    facts: [['Applications by Jul 8, 2026', '64 projects, 31 GW, 70% gas'], ['Agreements done or nearly done', '40 projects, 19 GW'], ['Most it will take', '68 projects, 15 a quarter'], ['Places left', '8, for areas with retail choice']],
    steps: [
      { from: '2026-09-01', to: '2026-11-30', t: 'Fifth study period', k: 'study', note: 'Nine projects were lined up for it in July.', u: MISO_ERAS_FILING },
      { from: '2026-10-26', t: 'FERC extends the program', reg: true, k: 'decide', note: 'From August 31 to December 31, 2027.', u: MISO_ERAS_ORDER },
      { from: '2026-12-01', to: '2027-02-26', t: 'Sixth study period', k: 'study', note: 'Five projects were lined up for it in July.', u: MISO_ERAS_FILING },
      { from: '2027-03-01', to: '2027-05-28', t: 'Seventh study period', k: 'study', note: 'One project was lined up for it in July. The tariff sets each quarter’s first and last business day.', u: MISO_ERAS },
      { from: '2027-12-31', t: 'Program ends', k: 'decide', u: MISO_ERAS_ORDER },
    ],
    dockets: ['ER26-3777'],
    see: 'miso-pair',
    sources: [{ t: 'MISO’s update, Jul 15, 2026', u: MISO_ERAS }, { t: 'MISO’s filing, ER26-3777', u: MISO_ERAS_FILING }, { t: 'FERC’s Oct 26 letter order', u: MISO_ERAS_ORDER }],
  },
  {
    id: 'miso-pair', area: 'MISO', topic: 'connect', name: 'Load and generation pairs (LARS)', state: 'asked',
    what: 'A load and the generation that will serve it, studied side by side in about 120 days. FERC found the filing incomplete on November 30.',
    facts: [['Size', '200 MW or more, with new generation'], ['Study', 'About 120 days'], ['Room for', '10 applications a period, three periods a year']],
    steps: [
      { from: '2026-11-30', t: 'FERC asks for more', reg: true, k: 'decide', u: MISO_LARS_LETTER },
      { from: '2027-01-29', t: 'MISO’s answer due', reg: true, k: 'input', note: '60 days from the November 30 letter, by our count.', key: true, until: 'deficient', u: MISO_LARS_LETTER },
      { from: '2027-01', to: '2027-03', t: 'First period planned', k: 'study', note: 'MISO planned the first quarter of 2027, before FERC’s letter.', soft: true, u: MISO_LARS },
    ],
    dockets: ['ER27-25'],
    see: 'miso-zero',
    sources: [{ t: 'MISO’s filing, ER27-25', u: MISO_LARS }, { t: 'FERC’s letter', u: MISO_LARS_LETTER }],
  },
  {
    id: 'miso-zero', area: 'MISO', topic: 'connect', name: 'Zero-injection generators', state: 'asked',
    what: 'A faster agreement for generation that serves a load on site and never sends power to the grid. MISO answered FERC’s questions on November 23.',
    facts: [['Assessment', '90 days'], ['Power to the grid', 'None']],
    steps: [{ from: '2026-11-23', t: 'MISO answers FERC’s questions', reg: true, k: 'input', u: documentUrl('20261123-5262') }],
    dockets: ['ER26-3552'],
    see: 'miso-pair',
    sources: [{ t: 'MISO’s filing, ER26-3552', u: MISO_ZERO }],
  },
  {
    id: 'miso-grits', area: 'MISO', topic: 'service', name: 'Contract demand service (GRITS)', state: 'asked',
    what: 'A permanent choice of firm and non-firm service for loads willing to limit what they draw when prices or conditions call for it.',
    facts: [['Earliest start', 'Jan 1, 2029'], ['Why so late', 'Market system changes']],
    steps: [{ from: '2029-01-01', t: 'Earliest start', k: 'decide', soft: true, u: MISO_GRITS }],
    dockets: ['ER27-527'],
    see: 'miso-review',
    sources: [{ t: 'MISO’s filing, ER27-527', u: MISO_GRITS }],
  },
  {
    id: 'miso-reliability', area: 'MISO', topic: 'reliability', name: 'Reliability requirements', state: 'asked',
    what: 'What a large load must prove before it connects, including how it rides through disturbances. MISO answered FERC’s December 1 questions on December 18.',
    facts: [['Who is covered', 'Loads of 50 MW or more']],
    steps: [{ from: '2026-12-18', t: 'MISO answers FERC’s questions', reg: true, k: 'input', u: documentUrl('20261218-5230') }],
    dockets: ['ER26-3650'],
    see: 'nerc',
    sources: [{ t: 'MISO’s filing, ER26-3650', u: MISO_IRR }],
  },
  // ---------- SPP ----------
  {
    id: 'spp-hill', read: '2026-12-25', area: 'SPP', topic: 'connect', name: 'High impact load study (HILL)', state: 'force',
    what: 'A large load gets its study within 90 days, and generation built to serve it goes through its own process within 150.',
    facts: [['Finished by Nov 19, 2026', '12 studies, 111 days on average'], ['What slowed them', 'Changes of scope, and bad or missing stability data'], ['If a study fails the electrical transient screen', '4 to 6 more months'], ['In Missouri by August', '11 requests, 3,871 MW'], ['Who must use it', '10 MW at 69 kV or below, 50 MW above'], ['Load study', '90 days'], ['With generation', '150 days in all'], ['Requests', 'Taken at any time, with no rounds']],
    steps: [
      { from: '2026-01-15', t: 'In force', k: 'decide', u: SPP_HILL_ORDER },
      { from: '2026-02', open: true, t: 'Load studies running, 12 finished', k: 'study', note: 'Each request gets its own study. SPP gave the count of 12 on November 19. It does not publish how many are still going.', find: 'completed 12 HILL studies', u: SPP_NOV },
      { from: '2027-01-14', t: 'SPP’s next large load Q&A', k: 'input', meet: true, note: 'SPP gave its study times at the last one.', key: true, u: SPP_NOV },
    ],
    dockets: ['ER26-247', 'ER27-559', 'EL26-68'],
    see: 'spp-chills',
    sources: [{ t: 'FERC’s Jan 14 order', u: SPP_HILL_ORDER }, { t: 'SPP’s large load meeting, Nov 19, 2026', u: SPP_NOV }, { t: 'SPP’s study portal', u: SPP_PORTAL }, { t: 'SPP’s study steps, Sep 2026', u: SPP_STAGES }, { t: 'SPP’s update to Missouri regulators, Aug 19, 2026', u: SPP_MISSOURI }],
  },
  {
    id: 'spp-chills', area: 'SPP', topic: 'service', name: 'Conditional service (CHILLS)', state: 'force',
    what: 'Non-firm service that lets a large load connect sooner in exchange for being curtailed when the system is short.',
    facts: [['Started', 'Jul 1, 2026']],
    steps: [{ from: '2026-07-01', t: 'In force', k: 'decide', u: SPP_CHILLS_ORDER }],
    dockets: ['ER26-1323', 'ER26-3685'],
    see: 'spp-pals',
    sources: [{ t: 'FERC’s Jun 5 order', u: SPP_CHILLS_ORDER }],
  },
  {
    id: 'spp-pals', area: 'SPP', topic: 'service', name: 'Price adaptive service (PALS)', state: 'asked',
    what: 'Non-firm service for loads that agree to back off when prices climb, on renewable terms of one to ten years.',
    facts: [['Terms', '1 to 10 years'], ['Launch target', 'Second quarter of 2028']],
    steps: [{ from: '2028-04', to: '2028-06', t: 'Launch target', k: 'decide', soft: true, key: true, u: SPP_PALS }],
    dockets: ['ER27-578'],
    see: 'spp-chills',
    sources: [{ t: 'SPP’s filing, ER27-578', u: SPP_PALS }],
  },
  {
    id: 'spp-cost', area: 'SPP', topic: 'service', name: 'Upgrade cost limit', state: 'asked',
    what: 'How much of a new load’s upgrades everyone shares. Anything above the limit would be billed to the customer that asked for the service.',
    facts: [['Shared up to', 'The lesser of $25 million or $500,000 per MW'], ['Above that', 'The requesting customer pays']],
    steps: [],
    dockets: ['ER27-577', 'ER27-559'],
    see: 'spp-hill',
    sources: [{ t: 'SPP’s filing, ER27-577', u: SPP_LIMIT }, { t: 'Service revisions, ER27-559', u: SPP_SERVICE }],
  },
  // ---------- CAISO ----------
  {
    id: 'caiso-load', area: 'CAISO', topic: 'connect', name: 'Large load tariff', state: 'asked',
    what: 'California’s utilities keep doing the studies, within 60 to 90 days, and the ISO reviews the results every month. The utilities filed matching changes to their own tariffs.',
    facts: [['Who is covered', 'Loads of 50 MW or more'], ['Study', '60 to 90 days, by the utility'], ['ISO review', 'Monthly']],
    steps: [
      { from: '2026-10-28', t: 'ISO board approves', k: 'decide', u: CAISO_BOARD },
      { from: '2027-11-01', t: 'Scheduling rules start', k: 'decide', u: CAISO_FILING },
      { from: '2028-04-30', t: 'Settlement rules start', k: 'decide', u: CAISO_FILING },
    ],
    dockets: ['ER27-532', 'EL26-71', 'ER27-513', 'ER27-508', 'ER27-521'],
    see: 'caiso-flex',
    sources: [{ t: 'CAISO’s filing, ER27-532', u: CAISO_FILING }, { t: 'Board slides, Oct 2026', u: CAISO_BOARD }],
  },
  {
    id: 'caiso-flex', area: 'CAISO', topic: 'service', name: 'Flexible interconnection', state: 'asked',
    what: 'FILI would let a load connect before its upgrades are done if it can be curtailed. A permanent version, FLIP, would let it skip some upgrades altogether, and that policy work starts in 2027.',
    facts: [['Interim (FILI)', 'In the pending filing'], ['Permanent (FLIP)', 'Policy work in 2027']],
    steps: [{ from: '2027-01', to: '2027-03', t: 'Permanent version: policy work begins', state: 'ahead', k: 'input', note: 'CAISO says 2027 for the permanent version and early 2027 for its policy on loads near generators.', soft: true, key: true, u: CAISO_FILING }],
    dockets: ['ER27-532'],
    see: 'caiso-load',
    sources: [{ t: 'CAISO’s filing, ER27-532', u: CAISO_FILING }],
  },
  // ---------- NYISO ----------
  {
    id: 'nyiso-load', area: 'NYISO', topic: 'connect', name: 'Large Load Integration Process', state: 'asked',
    what: 'A yearly cluster study for large loads. Projects already in line get a transition study first. NYISO says a full cycle takes a year and a half to two years.',
    facts: [['Who must use it', 'Loads of 50 MW or more'], ['Full cycle', 'About 18 to 24 months'], ['Impact study inside it', '90 days'], ['Then', 'A new cycle every year']],
    steps: [
      { from: '2027-03-01', to: '2027-05-31', t: 'Transition window', k: 'input', note: 'For projects already being studied. March 1 is also the cutoff for the furthest along to finish their old study and post security.', key: true, u: NYISO_FILING },
      { from: '2027-04-01', t: 'New requests accepted', k: 'input', key: true, u: NYISO_FILING },
      { from: '2027-06-01', t: 'Transition study starts', k: 'study', u: NYISO_FILING },
      { from: '2027-07-01', to: '2029-06', t: 'First regular cycle', k: 'study', note: 'Drawn at two years from July 1, 2027, the long end of NYISO’s 18 to 24 months.', soft: true, key: true, u: NYISO_FILING },
    ],
    dockets: ['ER27-517', 'ER27-529', 'EL26-69', 'ER27-518'],
    see: 'nyiso-market',
    sources: [{ t: 'NYISO’s filing, ER27-517', u: NYISO_FILING }, { t: 'Transmission owners’ amendment, ER27-529', u: NYISO_OWNERS }],
  },
  {
    id: 'nyiso-market', area: 'NYISO', topic: 'service', name: 'Market rules for large loads', state: 'asked',
    what: 'How large loads and the generators beside them take part in New York’s markets. The older program for generation behind the meter would close.',
    facts: [['Market rules start', 'Jun 1, 2028'], ['Old program ends', 'May 1, 2029']],
    steps: [
      { from: '2028-06-01', t: 'Market rules start', k: 'decide', u: NYISO_FILING },
      { from: '2029-05-01', t: 'Old behind-the-meter program ends', k: 'decide', u: NYISO_FILING },
    ],
    dockets: ['ER27-517'],
    see: 'nyiso-load',
    sources: [{ t: 'NYISO’s filing, ER27-517', u: NYISO_FILING }],
  },
  // ---------- ISO-NE ----------
  {
    id: 'isone-load', area: 'ISONE', topic: 'connect', name: 'Large load study process', state: 'asked',
    what: 'A regional process: apply to the ISO, meet within weeks, then a 90-day impact study. Loads with a utility study agreement before June 2027 stay under the old rules.',
    facts: [['Who must use it', '50 MW or more above 60 kV'], ['Impact study', '90 days'], ['Extra analysis, if needed', '120 days'], ['Facilities study, optional', '90 days']],
    steps: [{ from: '2027-06-01', t: 'Applications start', k: 'input', key: true, u: ISONE_FILING }],
    dockets: ['ER27-484', 'EL26-72'],
    see: 'isone-service',
    sources: [{ t: 'ISO-NE’s filing, ER27-484', u: ISONE_FILING }],
  },
  {
    id: 'isone-service', area: 'ISONE', topic: 'service', name: 'Interim and contract demand service', state: 'asked',
    what: 'Interim, firm and non-firm contract demand service for large loads, a year after applications open.',
    facts: [['Start', 'Jun 1, 2028']],
    steps: [{ from: '2028-06-01', t: 'New services start', k: 'decide', u: ISONE_FILING }],
    dockets: ['ER27-484'],
    see: 'isone-load',
    sources: [{ t: 'ISO-NE’s filing, ER27-484', u: ISONE_FILING }],
  },
  // ---------- outside the markets ----------
  {
    id: 'bpa', area: 'OUT', topic: 'connect', name: 'Bonneville large load process', state: 'ahead',
    what: 'The Northwest’s federal transmission agency is rewriting its tariff for loads over 50 MW. The first step is SPRINT, a one-time open season for interim, non-firm service at a few substations. The tariff case slipped two months in November, and Bonneville calls every date approximate.',
    facts: [['Who it covers', 'Loads over 50 MW'], ['First round', 'Five winning projects'], ['Impact study', '90 days'], ['Facilities study', '120 days']],
    steps: [
      { from: '2027-01', t: 'Next workshop', k: 'input', note: 'Two days in late January, with complete draft tariff and rate language.', soft: true, key: true, u: BPA_DEC },
      { from: '2027-02', to: '2027-05', t: 'Tariff case argued', k: 'input', note: 'Notice and first proposal in February, direct cases in March, rebuttal in April, recommended decision in May.', soft: true, key: true, u: BPA_NOV },
      { from: '2027-06', t: 'Final decision', k: 'decide', soft: true, key: true, u: BPA_NOV },
      { from: '2027-06', to: '2027-07', t: 'SPRINT proposals taken', k: 'input', note: '30 business days, read from a chart. The November slides had said July and August.', soft: true, key: true, u: BPA_DEC },
      { from: '2027-08', to: '2027-09', t: 'Proposals scored', k: 'study', note: '60 days.', soft: true, u: BPA_DEC },
      { from: '2027-10', t: 'Five winners offered interim service', k: 'decide', note: 'Preliminary agreements, around the start of the month.', soft: true, key: true, u: BPA_DEC },
      { from: '2027-10', to: '2028-06', t: 'Interim load studies', k: 'study', note: 'Six to nine months.', soft: true, u: BPA_DEC },
    ],
    see: 'tristate',
    sources: [{ t: 'Bonneville workshop slides, Dec 16 and 17, 2026', u: BPA_DEC }, { t: 'Nov 18, 2026', u: BPA_NOV }, { t: 'Bonneville’s tariff case page', u: 'https://www.bpa.gov/energy-and-services/rate-and-tariff-proceedings/bp-27r-rate-case-and-tc-27r-tariff-proceeding' }],
  },
  {
    id: 'tristate', area: 'OUT', topic: 'service', name: 'Tri-State high impact tariff', state: 'force',
    what: 'The West’s Tri-State cooperative studies very large member loads together every two years, under a tariff FERC accepted in August.',
    facts: [['Who must use it', 'Over 45 MW within four years'], ['Study cycle', 'Every two years']],
    steps: [{ from: '2026-08-14', t: 'FERC accepts, effective Jul 16', reg: true, k: 'decide', u: TRISTATE_ORDER }],
    dockets: ['ER26-1929'],
    see: 'bpa',
    sources: [{ t: 'FERC’s Aug 14 order', u: TRISTATE_ORDER }],
  },
  {
    id: 'duke-nc', area: 'OUT', topic: 'service', name: 'Duke’s North Carolina tariff', state: 'force',
    what: 'North Carolina’s regulators, not FERC, approved a separate rate schedule for data centers in Duke’s two rate cases. How to assign some transmission costs, and how to work out the charge for power plants left without a customer, are still to be settled.',
    facts: [['Who is covered', 'Data centers over 50 MW'], ['Shortest contract', '10 to 15 years, and 15 above 100 MW'], ['Minimum bill', '75% of contracted demand'], ['Dockets', 'E-7 Sub 1329, E-2 Sub 1380']],
    steps: [
      { from: '2026-10-06', t: 'Settlement signed', k: 'decide', u: DUKE_NC },
      { from: '2026-11-16', t: 'State commission approves the rates', k: 'decide', u: DUKE_ORDER },
      { from: '2027-01-01', t: 'Duke’s new rates start', k: 'decide', note: 'The reports give this date for Duke’s new rates as a whole, not for the data center schedule by itself.', key: true, u: DUKE_WLOS },
    ],
    see: 'tristate',
    sources: [{ t: 'GCN on the Nov 16 orders', u: DUKE_ORDER }, { t: 'WUNC, Nov 18, 2026', u: DUKE_WUNC }, { t: 'WLOS on the start date', u: DUKE_WLOS }, { t: 'The settlement, Oct 6, 2026', u: DUKE_NC }],
  },
  // ---------- national ----------
  {
    id: 'show-cause', area: 'US', topic: 'connect', name: 'FERC’s orders to the six operators', state: 'force',
    what: 'On June 18, 2026 FERC told every operator under its authority to justify its large load rules or change them. It suggested a study should take 60 to 90 days. The November filings are the answers.',
    facts: [['FERC’s suggested study', '60 to 90 days'], ['Answers', 'Filed in November 2026'], ['Not covered', 'ERCOT'], ['The wider rulemaking', 'RM26-4, no final rule yet']],
    steps: [
      { from: '2026-06-18', t: 'Orders issued', reg: true, k: 'decide', u: SHOW_CAUSE },
      { from: '2026-08-14', to: '2026-11-16', t: 'Cases on hold for filings', reg: true, k: 'input', note: 'SPP had until November 20.', u: documentUrl('20260814-3058') },
    ],
    dockets: ['RM26-4', 'EL26-67', 'EL26-68', 'EL26-69', 'EL26-70', 'EL26-71', 'EL26-72'],
    see: 'law',
    sources: [{ t: 'One of the six orders (SPP)', u: SHOW_CAUSE }],
  },
  {
    id: 'law', area: 'US', topic: 'service', name: 'BAAJA: computing loads pay in full', state: 'force',
    what: 'Section 2107 of the new federal law makes computing sites that connect from December 3, 2026 pay the full added cost of serving them, with financial assurance before anything is built for them.',
    facts: [['Applies to', 'Sites connecting on or after Dec 3, 2026'], ['Before building', 'Financial assurance'], ['States may', 'Hold open seasons']],
    steps: [{ from: '2026-12-03', t: 'Signed into law', find: 'FERC pricing policy for transmission', k: 'decide', u: BAAJA_LAW_URL }],
    see: 'show-cause',
    sources: [{ t: 'The law, sections 2107 and 2117', u: BAAJA_LAW_URL }],
  },
  {
    id: 'nerc', area: 'US', topic: 'reliability', name: 'Computing load standards', state: 'asked',
    what: 'Proposed mandatory standards for computing sites: studies before connecting, communication with operators and riding through disturbances. NERC sent them to FERC ahead of the year-end deadline.',
    facts: [['Who is covered', '50 MW or more at 100 kV or above'], ['Standards', 'CLO-001, CLO-002, CLO-003'], ['Start', 'The quarter after FERC approves, then in phases']],
    steps: [
      { from: '2026-07-16', t: 'FERC orders the standards', reg: true, k: 'decide', u: NERC_ORDER },
      { from: '2026-10-21', t: 'Registration rules filed', reg: true, k: 'input', u: NERC_REGISTRY },
      { from: '2026-11-17', t: 'Standards filed', reg: true, k: 'input', u: NERC_STANDARDS },
      { from: '2026-12-31', t: 'FERC’s deadline for the standards', reg: true, k: 'decide', note: 'Met: NERC filed on November 17.', u: NERC_ORDER },
    ],
    dockets: ['RD27-3', 'RR27-1', 'RD26-7'],
    see: 'pjm-ops',
    sources: [{ t: 'NERC’s petition, RD27-3', u: NERC_STANDARDS }, { t: 'FERC’s Jul 16 order', u: NERC_ORDER }],
  },
]
export const loadItem = (id: string) => LOAD_ITEMS.find((i) => i.id === id)

// ---------- how long a study takes ----------
/** What FERC suggested to the six operators, in days. */
export const FERC_DAYS: [number, number] = [60, 90]
export interface StudyRow {
  area: LoadArea
  item: string
  /** smallest load the process covers */
  size: string
  /** stages in order; days are the source's own, months counted as 30.4 */
  parts: { t: string; days: number; k: StepKind; most?: number }[]
  /** the whole thing in words */
  total: string
  state: LoadState
  note?: string
  u: string
}
export const STUDY_ROWS: StudyRow[] = [
  { area: 'SPP', item: 'spp-hill', size: '10 or 50 MW', parts: [{ t: 'Load study', days: 90, k: 'study' }], total: '90-day goal, 111 so far', state: 'force', note: '50 MW above 69 kV, 10 MW below. The 12 studies finished by Nov 19, 2026 took 111 days on average.', u: SPP_NOV },
  { area: 'CAISO', item: 'caiso-load', size: '50 MW', parts: [{ t: 'Utility study', days: 60, most: 90, k: 'study' }], total: '60 to 90 days', state: 'asked', u: CAISO_FILING },
  { area: 'MISO', item: 'miso-pair', size: '200 MW', parts: [{ t: 'Load and generation', days: 120, k: 'study' }], total: 'About 120 days', state: 'asked', note: 'LARS, for load paired with generation. The review for other loads runs three times a year; its letter gives no single length.', u: MISO_LARS },
  { area: 'ISONE', item: 'isone-load', size: '50 MW', parts: [{ t: 'Impact', days: 90, k: 'study' }, { t: 'Facilities', days: 90, k: 'study' }], total: '90 to 180 days', state: 'asked', note: 'The facilities study is optional. Another 120 days when extra analysis is needed', u: ISONE_FILING },
  { area: 'OUT', item: 'bpa', size: 'Over 50 MW', parts: [{ t: 'Impact', days: 90, k: 'study' }, { t: 'Facilities', days: 120, k: 'study' }], total: '90, then 120 days', state: 'ahead', note: 'Bonneville', u: BPA_NOV },
  { area: 'ERCOT', item: 'batch-zero', size: '75 MW', parts: [{ t: 'Batch study', days: 169, k: 'study' }, { t: 'Commit', days: 60, k: 'input' }, { t: 'Refine', days: 90, k: 'study' }], total: 'About 10 months', state: 'force', note: 'Batch Zero: Apr 22, 2027 to Mar 6, 2028', u: PUC_DECK },
  { area: 'PJM', item: 'pjm-fast', size: '50 MW', parts: [{ t: 'One cluster, with generation', days: 365, k: 'study' }], total: '12 months', state: 'asked', u: PJM_FEP },
  { area: 'NYISO', item: 'nyiso-load', size: '50 MW', parts: [{ t: 'Initial study, one or two rounds', days: 182, most: 365, k: 'study' }, { t: 'Assessment and facilities', days: 365, k: 'study' }], total: '18 to 24 months', state: 'asked', u: NYISO_FILING },
]

// ---------- FERC dockets worth following from the start ----------
/** Named by hand; the reader adds others it finds by their descriptions. */
export const LOAD_DOCKETS: Record<string, { area: LoadArea; topic: LoadTopic; name: string }> = {
  'ER27-531': { area: 'PJM', topic: 'connect', name: 'Fast Energization Process and new services' },
  'ER27-520': { area: 'PJM', topic: 'service', name: 'Transmission owners’ cost contracts' },
  'ER27-522': { area: 'PJM', topic: 'reliability', name: 'Computing load operating rules' },
  'ER27-454': { area: 'PJM', topic: 'adequacy', name: 'Revised backstop procurement' },
  'ER26-3380': { area: 'PJM', topic: 'adequacy', name: 'Backstop procurement, first version' },
  'EL26-108': { area: 'PJM', topic: 'adequacy', name: 'Paper hearing on who pays for the backstop' },
  'ER26-3515': { area: 'PJM', topic: 'adequacy', name: 'Large load registry and interim service' },
  'EL25-49': { area: 'PJM', topic: 'service', name: 'Co-location complaint and orders' },
  'ER26-1479': { area: 'PJM', topic: 'service', name: 'Co-location compliance' },
  'EL26-67': { area: 'PJM', topic: 'connect', name: 'FERC’s show cause order' },
  'ER27-526': { area: 'MISO', topic: 'connect', name: 'Large Load Project Review' },
  'ER27-25': { area: 'MISO', topic: 'connect', name: 'Load and generation pairs (LARS)' },
  'ER26-3552': { area: 'MISO', topic: 'connect', name: 'Zero-injection generators' },
  'ER27-527': { area: 'MISO', topic: 'service', name: 'Contract demand service (GRITS)' },
  'ER26-3650': { area: 'MISO', topic: 'reliability', name: 'Reliability requirements' },
  'EL26-70': { area: 'MISO', topic: 'connect', name: 'FERC’s show cause order' },
  'ER27-559': { area: 'SPP', topic: 'service', name: 'Service for high impact loads' },
  'ER27-577': { area: 'SPP', topic: 'service', name: 'Upgrade cost limit' },
  'ER27-578': { area: 'SPP', topic: 'service', name: 'Price adaptive service (PALS)' },
  'ER26-247': { area: 'SPP', topic: 'connect', name: 'High impact load study (HILL)' },
  'ER26-1323': { area: 'SPP', topic: 'service', name: 'Conditional service (CHILLS)' },
  'ER26-3685': { area: 'SPP', topic: 'service', name: 'Conditional service, clarified' },
  'EL26-68': { area: 'SPP', topic: 'connect', name: 'FERC’s show cause order' },
  'ER27-517': { area: 'NYISO', topic: 'connect', name: 'Large Load Integration Process' },
  'ER27-529': { area: 'NYISO', topic: 'service', name: 'Transmission owners’ agreements' },
  'ER27-518': { area: 'NYISO', topic: 'service', name: 'LS Power upgrade cost recovery' },
  'EL26-69': { area: 'NYISO', topic: 'connect', name: 'FERC’s show cause order' },
  'ER27-532': { area: 'CAISO', topic: 'connect', name: 'Large load tariff' },
  'ER27-513': { area: 'CAISO', topic: 'connect', name: 'Pacific Gas and Electric’s changes' },
  'ER27-508': { area: 'CAISO', topic: 'connect', name: 'Southern California Edison’s changes' },
  'ER27-521': { area: 'CAISO', topic: 'connect', name: 'San Diego Gas & Electric’s changes' },
  'EL26-71': { area: 'CAISO', topic: 'connect', name: 'FERC’s show cause order' },
  'ER27-484': { area: 'ISONE', topic: 'connect', name: 'Large load study process and services' },
  'EL26-72': { area: 'ISONE', topic: 'connect', name: 'FERC’s show cause order' },
  'ER26-1929': { area: 'OUT', topic: 'service', name: 'Tri-State high impact tariff' },
  'RM26-4': { area: 'US', topic: 'connect', name: 'Large load interconnection rulemaking' },
  'RD27-3': { area: 'US', topic: 'reliability', name: 'NERC computing load standards' },
  'RR27-1': { area: 'US', topic: 'reliability', name: 'NERC registration of computing loads' },
  'RD26-7': { area: 'US', topic: 'reliability', name: 'FERC’s order to write the standards' },
}

export const loadStepEnd = (s: LoadStep) => (s.open ? Date.now() + 864e5 : endOf(s.to ?? s.from))
/** What an item is doing now, and what comes next. */
export function loadStanding(i: LoadItem, now: number): { on?: LoadStep; next?: LoadStep } {
  return { on: i.steps.find((s) => (s.to || s.open) && startOf(s.from) <= now && loadStepEnd(s) > now), next: i.steps.filter((s) => startOf(s.from) > now).sort((a, b) => startOf(a.from) - startOf(b.from))[0] }
}
