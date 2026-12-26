// Where the studies already running for large loads stand, in the two regions that publish it:
// MISO's rounds of expedited reviews, and SPP's high impact load studies. MISO's counts come from
// slides whose addresses cannot be guessed, so they are read by hand; SPP's monthly requests come
// from its study portal, which scripts/snapshot-load-dates.ts reads twice a day.

export const MISO_EPR = 'https://cdn.misoenergy.org/20261103%20EPR-TSTF%20Item%2003%20MISO%20EPR%20Statistics_UPDATED792865.pdf'
export const MISO_EPR_RULES = 'https://cdn.misoenergy.org/PSC%20BPM-020r31%20Section%204.1.4%20Expedited%20Project%20Review%20Final%20Proposal684230.pdf'
export const MISO_ERAS = 'https://cdn.misoenergy.org/20260715%20PAC%20Item%2006%20ERAS%20Process%20Update768443.pdf'
export const SPP_PORTAL = 'https://opsportal.spp.org/Studies/Delivery'
export const SPP_NOV = 'https://www.spp.org/documents/78411/spp%20large%20load%20presentation%20november%202026.pptx'
export const SPP_STAGES = 'https://www.spp.org/documents/78088/ba%20high%20impact%20large%20load%20detailed%20202609.pptx'
export const SPP_MISSOURI = 'https://psc.mo.gov/CMSInternetData/Agenda%20Presentations/2026%20Presentations/8-19-26%20SPP%20Status%20Update.pdf'

// ---------- MISO ----------
export interface Round { name: string; asked: number; mw: number; approved: number; shown: number; study: number }
/** When MISO's slides and SPP's meeting deck and reports were read. */
export const STUDIES_READ = '2026-12-25'
/** Read from MISO's statistics of November 3, 2026, which list every request. */
export const EPR_AS_OF = '2026-11-03'
export const EPR_ROUNDS: Round[] = [
  { name: 'June', asked: 9, mw: 3452, approved: 4, shown: 4, study: 1 },
  { name: 'August', asked: 13, mw: 6825, approved: 1, shown: 0, study: 12 },
  { name: 'October', asked: 24, mw: 8379, approved: 0, shown: 1, study: 23 },
]
export interface LoadProject { name: string; where: string; mw: number; on: string; round: string; at: 'Approved' | 'Results shown' | 'In study' }
/** Requests of 500 MW or more in those rounds. States are as MISO lists them. */
export const EPR_LARGE: LoadProject[] = [
  { name: 'Paducah Load Interconnection, phase 2', where: 'IL and KY', mw: 1525, on: '2031-06-01', round: 'August', at: 'In study' },
  { name: 'Project Bison Data Center', where: 'IN', mw: 1500, on: '2032-10-01', round: 'October', at: 'In study' },
  { name: 'Big Black River 500/230 kV Substation', where: 'TX zone', mw: 1250, on: '2031-06-01', round: 'October', at: 'In study' },
  { name: 'Zeuber 500/230 kV Substation', where: 'AR', mw: 1100, on: '2029-12-01', round: 'August', at: 'In study' },
  { name: 'Jenkins 500/230 kV Substation', where: 'AR', mw: 1000, on: '2030-12-01', round: 'August', at: 'In study' },
  { name: 'Nina Plantation', where: 'LA', mw: 1000, on: '2028-07-01', round: 'October', at: 'In study' },
  { name: 'Sheridan North Load Addition', where: 'AR', mw: 800, on: '2028-03-31', round: 'June', at: 'Results shown' },
  { name: 'Project Atom, 800 MW increase', where: 'IA', mw: 800, on: '2031-12-31', round: 'October', at: 'In study' },
  { name: 'New Mt Comfort Technology Campus', where: 'IN', mw: 798, on: '2029-12-31', round: 'October', at: 'In study' },
  { name: 'Substation D Load Addition', where: 'IN', mw: 788, on: '2027-12-31', round: 'October', at: 'In study' },
  { name: 'Project Skyway', where: 'MN', mw: 780, on: '2028-06-01', round: 'June', at: 'Approved' },
  { name: 'Rebel East and Westwood 345 kV Substations', where: 'IA', mw: 700, on: '2030-12-31', round: 'August', at: 'In study' },
  { name: 'Thunderbolt Load', where: 'IN', mw: 700, on: '2029-10-01', round: 'October', at: 'In study' },
  { name: 'New Project Point 345 kV Temporary Tap', where: 'MO', mw: 600, on: '2028-06-01', round: 'June', at: 'Approved' },
  { name: 'Rebel West 345 kV Substation', where: 'IA', mw: 600, on: '2027-12-31', round: 'August', at: 'In study' },
  { name: 'Temporary Tap for Truett', where: 'IL', mw: 500, on: '2029-06-01', round: 'June', at: 'Approved' },
]

// ---------- SPP ----------
/** From SPP's large load meeting of November 19, 2026: scoping call to report. */
export const SPP_DONE = { n: 12, days: 111, goal: 90, d: '2026-11-19' }
/** One month of requests on SPP's portal. SPP ends a high impact load's number with -H. */
export interface SppMonth { m: string; asked: number; high: number; study: number; u: string }
export interface SppReport { id: string; name: string; u: string }
export interface SppStudies { months: SppMonth[]; reports: SppReport[] }
/** What two finished reports say, for the ones read by hand. */
export const SPP_READ: Record<string, { name: string; mw: number; on: string }> = {
  'PLP-2026-January-0004-H': { name: 'Data center near Clarksville, Arkansas', mw: 816, on: '2027-12-01' },
  'PLP-2026-March-0017-H': { name: 'Quindaro data center, Kansas City', mw: 300, on: '2027-07-01' },
}
