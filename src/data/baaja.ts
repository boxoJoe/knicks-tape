// The Bipartisan American Affordability and Jobs Act, part by part: which words of the law sit
// behind each date on the BAAJA pane, and how news stories and FERC filings are matched to them.
//
// The wording comes from public/baaja/law.json (scripts/baaja-law.ts, from the text FERC posts).
// News and filings come from currents-baaja.json (scripts/snapshot-currents-baaja.ts), which files
// each one under the parts of the law it names. Pure functions, shared by the build and the app.
import type { DocKind } from './currents-hot.ts'

// ---------- the law's own words ----------
/** One paragraph of the law as enacted. */
export interface LawPara {
  /** its place in the section, e.g. (c)(1)(A) */
  p: string
  /** the section of the Federal Power Act it writes, when it adds one */
  act?: string
  /** words put into another law by amendment, which count their own (a), (1), (A) */
  q?: true
  /** how deep it is set: 1 for (a), 2 for (1), 3 for (A)… */
  l: number
  /** a heading */
  h?: true
  t: string
}
export interface LawSection { title: string; page: number; paras: LawPara[] }
export interface LawText { sections: Record<string, LawSection> }
/** A passage: section of the law, section of the Federal Power Act it adds ('' for none), and the paragraph. */
export type Passage = [sec: string, act: string, path: string]

/** The paragraphs of a section that passages point at, with the lead-in sentence each one hangs from. */
export function passageOf(law: LawText, sec: string, at: Passage[]): { para: LawPara; lead: boolean }[] {
  const paras = law.sections[sec]?.paras ?? []
  const mine = at.filter((x) => x[0] === sec)
  const on = new Set<number>()
  const lead = new Set<number>()
  for (const [, act, path] of mine)
    paras.forEach((x, i) => {
      if (x.h || x.q || (x.act ?? '') !== act) return
      if (x.p.startsWith(path)) {
        on.add(i)
        // the words it inserts elsewhere follow it
        for (let k = i + 1; paras[k]?.q; k++) on.add(k)
      } else if (x.p && path.startsWith(x.p)) lead.add(i)
    })
  return paras.flatMap((para, i): { para: LawPara; lead: boolean }[] => (on.has(i) ? [{ para, lead: false }] : lead.has(i) ? [{ para, lead: true }] : []))
}

// ---------- the parts of the law ----------
export type ProvisionId =
  | 'siting' | 'row' | 'study' | 'planning' | 'local' | 'rofr' | 'combined' | 'pricing' | 'btm' | 'gets' | 'queues' | 'data' | 'survey' | 'governance' | 'community' | 'lands' | 'offshore'
  | 'ferc'
export interface Provision {
  name: string
  sec: string
  /** sections of the Federal Power Act this part adds */
  act?: string[]
  /** the subject in a headline */
  about: RegExp
  /** the subject in a filing's sentence that names the law but cites no section: narrower, since filings are long */
  say: RegExp
  /** what to ask news search for, beside the law's name */
  ask: string
}
export const PROVISIONS: Record<ProvisionId, Provision> = {
  siting: { name: 'Federal permits for lines', sec: '2101', about: /siting|backstop|construction permit|certificate authority|national.interest|(transmission|line).{0,20}permit|permit.{0,20}transmission|lead agency/i, say: /transmission (siting|permitting)|backstop|construction permit|lead agency/i, ask: '("transmission siting" OR "backstop siting" OR "FERC certificate" OR "transmission permitting")' },
  row: { name: 'Work in existing rights-of-way', sec: '2102', act: ['216A'], about: /reconductor|existing rights?.of.way|rights?.of.way/i, say: /^(?!.*(pipeline|\bNGA\b|natural gas)).*existing rights?.of.way/i, ask: '(reconductoring OR "existing rights-of-way")' },
  study: { name: 'National congestion study', sec: '2103', act: ['224'], about: /congestion study|(transmission|needs|constraints?) study|national transmission/i, say: /congestion study|study of (electric )?transmission/i, ask: '("congestion study" OR "transmission study") DOE' },
  planning: { name: 'Regional and interregional planning', sec: '2103', act: ['225'], about: /inter-?regional|regional (transmission )?plan|transmission plan|order (no\. )?1920|planning (rule|process|regions?)|cost allocation/i, say: /inter-?regional (transmission )?plan|regional (transmission )?planning|transmission.planning/i, ask: '("interregional" OR "transmission planning" OR "cost allocation")' },
  local: { name: 'State challenges to local plans', sec: '2104', act: ['226'], about: /local transmission|local (project|plan)|supplemental project/i, say: /local transmission|local\W+(project|plan)/i, ask: '("local transmission" OR "supplemental projects")' },
  rofr: { name: 'Right of first refusal', sec: '2105', act: ['227'], about: /first refusal|\brofrs?\b|competitive (transmission|bidding)|transmission compet|who builds/i, say: /first refusal|\brofrs?\b/i, ask: '("right of first refusal" OR ROFR)' },
  combined: { name: 'One process for plans and hookups', sec: '2106', act: ['228'], about: /consolidated (planning|interconnection|process)|combined process|interconnection.{0,30}planning|planning.{0,30}interconnection/i, say: /consolidated (interconnection|planning)|interconnection and (regional )?(transmission )?planning/i, ask: '("consolidated planning" OR "interconnection reform")' },
  pricing: { name: 'Data centers and rates', sec: '2107', act: ['229'], about: /data cent(er|re)s?|large.loads?|computational load|ratepayer|cost.shift|transmission (pricing|rates?)|pricing policy|who pays/i, say: /data.cent(er|re)|large.loads?\b|computational|ratepayer|transmission pricing|pricing policy|incremental (transmission )?cost|cost.shift/i, ask: '("data centers" OR "large loads" OR "ratepayer protection") transmission' },
  btm: { name: 'Behind-the-meter power in the markets', sec: '2108', act: ['230', '231'], about: /behind.the.meter|distributed (energy|resources?|generation)|\bders?\b|\bdes\b|virtual power|\bvpps?\b|aggregat|order (no\. )?2222/i, say: /behind.the.meter|distributed (energy|resource|generation)|\baggregat(ion|or)/i, ask: '("behind-the-meter" OR "distributed energy" OR "virtual power plants" OR "Order 2222")' },
  gets: { name: 'Grid-enhancing technology', sec: '2109', act: ['232'], about: /grid.enhancing|advanced (transmission|conductor)|high-performance conductor|\bgets\b|line ratings?|reconductor/i, say: /grid.enhancing|advanced (transmission )?(technolog|conductor)/i, ask: '("grid-enhancing technologies" OR "advanced conductors")' },
  queues: { name: 'Faster interconnection studies', sec: '2110', about: /interconnection|queues?\b/i, say: /interconnection (queue|stud|procedure|request)|\bqueue/i, ask: '("interconnection queue" OR "interconnection queues" OR "interconnection studies")' },
  data: { name: 'Grid data', sec: '2111', act: ['233'], about: /grid.data|data access|meter.data|(grid|transmission|queue|interconnection).{0,20}transparen|automated stud|reference specification/i, say: /grid.data|automated? (interconnection )?stud|automation of/i, ask: '("grid data" OR "data access" OR transparency) interconnection' },
  survey: { name: 'Data center power survey', sec: '2114', about: /form (eia-?)?861|\beia\b.{0,60}(data cent|computational)|(data cent|computational).{0,60}\beia\b|energy information administration/i, say: /form 861|energy information administration/i, ask: '("Energy Information Administration" OR "Form 861") "data centers"' },
  governance: { name: 'Grid operators’ governance', sec: '2116', about: /governance|(rto|iso|pjm|operator).{0,20}board/i, say: /governance/i, ask: '(governance OR board) (RTO OR PJM OR "transmission organization")' },
  community: { name: 'Help for communities', sec: '2117', about: /community (assistance|toolkit|benefit)|toolkit|(local|town|count(y|ies)|communit(y|ies)).{0,40}data cent|data cent.{0,40}(local|town|count(y|ies)|communit)/i, say: /community (assistance|toolkit)/i, ask: '("community assistance" OR toolkit OR "local governments") "data centers"' },
  lands: { name: 'Lines on federal land', sec: '2214', about: /federal lands?|public lands?|categorical exclusions?|\bblm\b|forest service|bureau of land/i, say: /categorical exclusion|public lands/i, ask: '("categorical exclusion" OR "public lands" OR "federal lands") (transmission OR grid)' },
  offshore: { name: 'Offshore transmission', sec: '2252', about: /offshore/i, say: /offshore (transmission|energy transmission)/i, ask: '"offshore" (transmission OR wind)' },
  // not a section: how FERC is going about the law as a whole
  ferc: { name: 'FERC’s work on the law', sec: '', about: /\bferc\b/i, say: /(?!)/, ask: 'FERC implementation' },
}
export const PROVISION_IDS = Object.keys(PROVISIONS) as ProvisionId[]

/** Where each date, and each part already in force, stands in the law. A date with no passage was set by FERC, not the law. */
export const LAW_PARTS: Record<string, { on: ProvisionId[]; at: Passage[] }> = {
  eia: { on: ['survey'], at: [['2114', '', '(b)']] },
  comments: { on: ['ferc'], at: [] },
  pricing: { on: ['pricing'], at: [['2107', '', '(a)(3)(A)']] },
  interregional: { on: ['planning'], at: [['2103', '225', '(c)'], ['2103', '225', '(d)'], ['2103', '225', '(g)(4)'], ['2103', '225', '(h)'], ['2103', '225', '(i)']] },
  forests: { on: ['lands'], at: [['2214', '', '(b)']] },
  community: { on: ['community'], at: [['2117', '', '(b)(1)'], ['2117', '', '(c)']] },
  btm: { on: ['btm'], at: [['2108', '230', '(d)(1)'], ['2108', '230', '(f)(3)(A)']] },
  'btm-ferc': { on: ['btm'], at: [['2108', '230', '(d)(2)']] },
  doe: { on: ['study'], at: [['2103', '224', '(a)'], ['2103', '224', '(b)'], ['2103', '224', '(c)']] },
  local: { on: ['local'], at: [['2104', '226', '(b)'], ['2104', '226', '(c)(1)'], ['2104', '226', '(c)(3)(A)']] },
  queues: { on: ['queues'], at: [['2110', '', '(a)'], ['2110', '', '(b)']] },
  data: { on: ['data'], at: [['2111', '233', '(b)(3)'], ['2111', '233', '(c)(3)'], ['2111', '233', '(d)'], ['2111', '', '(b)(1)']] },
  gets: { on: ['gets'], at: [['2109', '232', '(b)'], ['2109', '232', '(e)']] },
  'pricing-final': { on: ['pricing'], at: [['2107', '', '(a)(3)(B)'], ['2107', '', '(a)(3)(C)']] },
  combined: { on: ['combined'], at: [['2106', '228', '(a)']] },
  permits: { on: ['siting'], at: [['2101', '', '(f)(2)'], ['2101', '', '(f)(6)']] },
  'btm-law': { on: ['btm'], at: [['2108', '230', '(b)'], ['2108', '230', '(c)']] },
  file: { on: ['planning', 'combined'], at: [['2103', '225', '(c)(3)'], ['2103', '225', '(e)'], ['2106', '228', '(b)']] },
  offshore: { on: ['offshore'], at: [['2252', '', '(b)(1)'], ['2252', '', '(c)(2)(A)']] },
  late: { on: ['planning'], at: [['2103', '225', '(j)']] },
  'now-siting': { on: ['siting'], at: [['2101', '', '(b)']] },
  'now-row': { on: ['row'], at: [['2102', '216A', '(b)']] },
  'now-rofr': { on: ['rofr'], at: [['2105', '227', '']] },
  'now-governance': { on: ['governance'], at: [['2116', '', '(a)'], ['2116', '', '(b)']] },
}
export const sectionsOf = (id: string) => [...new Set((LAW_PARTS[id]?.at ?? []).map((x) => x[0]))]

// ---------- what the build publishes ----------
export interface LawDoc {
  /** accession number, or the Federal Register's document number */
  id: string
  d: string
  k: DocKind
  t: string
  by?: string
  dockets: string[]
  /** set for a Federal Register document */
  u?: string
  /** for each part of the law it names, the sentence that names it */
  says: Partial<Record<ProvisionId, string>>
}
export interface LawStory { t: string; u: string; o: string; d: string; /** the source, when it came through Currents' own feeds */ s?: string; on: ProvisionId[]; /** parts whose search turned it up, though its headline does not name them */ near?: ProvisionId[] }
export interface BaajaData {
  updatedAt: string
  /** when eLibrary was last searched, and news last asked about each part */
  ferc: string
  asked: Partial<Record<ProvisionId, string>>
  /** the version of the matching rules that read these documents */
  v: number
  /** accession numbers already read, whether or not they named a part of the law shown here */
  seen: string[]
  docs: LawDoc[]
  news: LawStory[]
}
export const EMPTY_BAAJA: BaajaData = { updatedAt: '', ferc: '', asked: {}, v: 0, seen: [], docs: [], news: [] }

// ---------- matching ----------
export const LAW_NAME = /\bBAAJA\b|Affordability and Jobs Act/
const LAW_TITLE = /\bbaaja\b|affordability and jobs act|gridmas/i
/** The parts of the law a headline is about. */
export const headlineParts = (title: string): ProvisionId[] => PROVISION_IDS.filter((id) => id !== 'ferc' && PROVISIONS[id].about.test(title))
/** A headline about how FERC is carrying out the law. */
export const fercHeadline = (title: string) => /\bferc\b/i.test(title) && (LAW_TITLE.test(title) || /implement|new (powers?|authority|mandates?)|permitting law/i.test(title))
export const namesLaw = (title: string) => LAW_TITLE.test(title)

const ABBR = /(?:\b(?:Nos?|Inc|Co|Corp|Ltd|v|vs|Pub|Stat|Secs?|Ind|Indep|Sys|Fed|Reg|Dec|Nov|Oct|Sept?|Jan|Feb|Ann|tit|Cong|Id|al|Dr|Mr|Ms|e\.g|i\.e|cf|See|Exh?|Att|art|pt|pp?|[A-Z])|U\.S|U\.S\.C|C\.F\.R|L\.L\.C|D\.C)\.$/
export function sentences(text: string): string[] {
  const out: string[] = []
  let from = 0
  for (const m of text.matchAll(/[.?!][”"’)]*\s+(?=[“"(]?[A-Z])/g)) {
    const end = m.index + m[0].trimEnd().length
    if (ABBR.test(text.slice(Math.max(0, m.index - 12), m.index + 1))) continue
    out.push(text.slice(from, end).trim())
    from = m.index + m[0].length
  }
  out.push(text.slice(from).trim())
  return out.filter(Boolean)
}
const CITED = '(?:[Ss]ections?|SECTIONS?|[Ss]ecs?\\.|§§?) ?'
/** "section 2107(a)(1)", "sections 2103 and 2106", "§ 2109" */
const citesLaw = (s: string, sec: string) => new RegExp(`${CITED}(?:\\d{4}(?:\\([^)]{1,4}\\))*(?:,? (?:and|or|through) |, ))*${sec}\\b`).test(s)
/** a section this law adds to the Federal Power Act; those numbers did not exist before it */
const citesAct = (s: string, act: string) => new RegExp(`(?:FPA|Federal Power Act|new)[^.;]{0,24}${CITED}${act}\\b|${CITED}${act}\\b[^.;]{0,40}(?:FPA|Federal Power Act|BAAJA)`).test(s)
const DUTY = /\b(requir(?:es?|ed|ing)|direct(?:s|ed|ing)?|directives?|prohibit(?:s|ed|ing)?|authoriz(?:es?|ed|ing)|mandates?|tasked|amends?|adds?|establish\w*|provides?|makes?|recognizes?|declares?|states?|confirms?|instructs?|addresses|finds?)\b/

/** For each part of the law a document names, the clearest sentence that names it. `notes` is its small print, where many only cite a section. */
export function saysOf(body: string, notes = ''): Partial<Record<ProvisionId, string>> {
  const out: Partial<Record<ProvisionId, string>> = {}
  if (!LAW_NAME.test(body) && !LAW_NAME.test(notes)) return out
  // tables of contents, captions and bare citations say nothing about the law
  const list = sentences(body).filter((s) => s.length > 50 && s.length < 1200 && !/\.{4}|(\. ){4}|\) \)|BEFORE THE|; (and )?\(\d\) .*; (and )?\(\d\) |; [B-H]\. .*; [B-H]\. /.test(s) && DUTY.test(s))
  for (const id of PROVISION_IDS) {
    const p = PROVISIONS[id]
    if (!p.sec) continue
    // section 2103 is two parts: the congestion study only when it is the subject
    const sub = (s: string) => (id === 'study' ? p.say.test(s) : id === 'planning' ? !PROVISIONS.study.say.test(s) : true)
    const cites = (s: string) => (citesLaw(s, p.sec) && sub(s)) || (p.act ?? []).some((a) => citesAct(s, a))
    let best: { s: string; n: number } | undefined
    for (const s of list) {
      const law = LAW_NAME.test(s)
      const cite = cites(s)
      if (!cite && !(law && p.say.test(s) && s.length < 700)) continue
      const n = (cite ? 3 : 0) + (law ? 2 : 0) + (p.say.test(s) ? 2 : 0) - (/Pub\. ?L\.|\d+ Stat\.|¶|https?:/.test(s) ? 3 : 0) - (/^[a-z\d]/.test(s) ? 2 : 0) - (s.length > 500 ? 1 : 0) - (/\b(Pursuant to Rule|respectfully submits?|requests that)\b/.test(s) ? 1 : 0)
      if (!best || n > best.n) best = { s, n }
    }
    // a section cited only in the small print hangs on a sentence of the body that names the law
    if (!best && cites(notes)) {
      const s = list.find((x) => p.say.test(x) && LAW_NAME.test(x))
      if (s) best = { s, n: 0 }
    }
    if (best) out[id] = trimQuote(best.s, p)
  }
  return out
}
/** What a document says of the law when it names no part shown here. */
export const lawSentence = (body: string) => {
  const s = sentences(body).find((x) => LAW_NAME.test(x) && x.length > 50 && x.length < 1200 && !/\.{4}|BEFORE THE/.test(x))
  return s && trimQuote(s, PROVISIONS.ferc)
}
const MOST = 380
/** Keeps a long sentence's words around the point, marked where they are cut. */
function trimQuote(s: string, p: Provision): string {
  const t = s.replace(/^(?:[IVX]+|[A-Z]|\d+)\. (?=[A-Z])/, '').replace(/\s+/g, ' ').trim()
  if (t.length <= MOST) return t
  const at = [t.search(LAW_NAME), t.search(new RegExp(CITED + (p.sec || '\\d'))), t.search(p.say)].filter((x) => x >= 0)
  const from = Math.max(0, Math.min(...at) - 90)
  const start = from && t.length - from > MOST / 2 ? t.indexOf(' ', from) + 1 : 0
  const cut = t.slice(start, start + MOST)
  return `${start ? '…' : ''}${start + MOST < t.length ? `${cut.replace(/\s+\S*$/, '')}…` : cut}`
}

/** What is on file for one date: its news, and FERC's own papers before other people's filings. */
export function forDate(data: BaajaData, id: string) {
  const on = LAW_PARTS[id]?.on ?? []
  const news = data.news.filter((s) => s.on.some((x) => on.includes(x)))
  const near = data.news.filter((s) => !news.includes(s) && s.near?.some((x) => on.includes(x)))
  const docs = data.docs.filter((d) => on.some((x) => d.says[x] !== undefined))
  return { news, near, own: docs.filter((d) => d.k === 'issuance'), filed: docs.filter((d) => d.k !== 'issuance') }
}
