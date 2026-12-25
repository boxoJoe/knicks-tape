// Reads the operators' own transmission rate postings: PJM's and CAISO's PDFs, SPP's
// monthly workbooks, NYISO's monthly sheets and New England's yearly rate decks.
// Each reader returns figures only; which files to open is up to the snapshot script.
import { lineText, pdfLines, type PdfLine } from './pdf.ts'
import { readXlsx, type Sheet } from './xlsx.ts'

/** One owner's or zone's figures out of one document. */
export interface Row { id: string; v?: number; r?: number }
export interface Table { d: string; rows: Row[]; pool?: number }

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const monthNo = (s: string) => String(MONTHS.findIndex((m) => m.startsWith(s.slice(0, 3).toLowerCase())) + 1).padStart(2, '0')
const num = (s?: string) => (s === undefined ? NaN : Number(s.replace(/[$,\s*^†]/g, '')))
const pages = (lines: PdfLine[]) => {
  const out = new Map<number, string[]>()
  for (const l of lines) out.set(l.page, [...(out.get(l.page) ?? []), lineText(l).replace(/\$ (?=\d)/g, '$')])
  return [...out.values()]
}

// ---------- PJM ----------
/** PJM's zones. `old` is how the sheets before mid-2022 named them. */
export const PJM_ZONES: { id: string; name: string; old: RegExp }[] = [
  { id: 'AECO', name: 'Atlantic City Electric', old: /\(AECO\)/ },
  { id: 'AEP', name: 'American Electric Power (East)', old: /\(AEP\)/ },
  { id: 'APS', name: 'Allegheny Power (FirstEnergy)', old: /\(APS\)/ },
  { id: 'ATSI', name: 'American Transmission Systems (FirstEnergy Ohio)', old: /\(ATSI\)/ },
  { id: 'BGE', name: 'Baltimore Gas and Electric', old: /\(BGE\)/ },
  { id: 'ComEd', name: 'Commonwealth Edison', old: /ComEd \(CE\)/ },
  { id: 'DAY', name: 'Dayton Power and Light', old: /\(DAY\)/ },
  { id: 'DEOK', name: 'Duke Energy Ohio and Kentucky', old: /\(DEOK\)/ },
  { id: 'DOM', name: 'Dominion Energy Virginia', old: /^Dominion \(DOM\)/ },
  { id: 'DPL', name: 'Delmarva Power', old: /\(DPL\)/ },
  { id: 'DUQ', name: 'Duquesne Light', old: /\(DLCO\)/ },
  { id: 'EKPC', name: 'East Kentucky Power Cooperative', old: /\(EKPC\)/ },
  { id: 'JCPL', name: 'Jersey Central Power and Light', old: /^JCPL/ },
  { id: 'MAIT', name: 'Met-Ed and Penelec (MAIT)', old: /^MAIT/ },
  { id: 'OVEC', name: 'Ohio Valley Electric', old: /^OVEC/ },
  { id: 'PECO', name: 'PECO Energy', old: /\(PECO\)/ },
  { id: 'PEPCO', name: 'Potomac Electric Power', old: /\(PEPCO\)/ },
  { id: 'PPL', name: 'PPL Electric Utilities', old: /\(PPL\)/ },
  { id: 'PSEG', name: 'Public Service Electric and Gas', old: /\(PSEG\)/ },
  { id: 'RECO', name: 'Rockland Electric', old: /\(RECO\)/ },
]
/** Every effective date in one of PJM's sheets. `month` dates the first page when it doesn't say. */
export async function pjmTables(buf: Uint8Array, month?: string): Promise<Table[]> {
  return pages(await pdfLines(buf)).flatMap((ls, n): Table[] => {
    const all = ls.join('\n')
    const slash = all.match(/As of (\d{1,2})\/\d{1,2}\/(\d{4})/)
    const word = [...all.matchAll(new RegExp(`(?:^|\\n)(?:Effective )?(${MONTHS.join('|')})(?: \\d{1,2},)? (20\\d\\d)`, 'gi'))].at(-1)
    const d = slash ? `${slash[2]}-${slash[1].padStart(2, '0')}` : word ? `${word[2]}-${monthNo(word[1])}` : n === 0 ? month : ''
    if (!d) return []
    const rows: Row[] = []
    const add = (id: string, r: number, v: number) => rows.some((x) => x.id === id) || rows.push({ id, r, v: v / 1000 })
    const amounts = (l: string) => [...l.matchAll(/\$([\d,]+(?:\.\d+)?)/g)].map((m) => num(m[1]))
    if (/Total (Annual )?Zonal/.test(all)) {
      // a zone lists its owners, then its total revenue and its rate on one line
      let id = ''
      let mait = 0
      for (const l of ls) {
        const at = PJM_ZONES.find((x) => new RegExp(`^${x.id}\\b`).test(l) || (x.id === 'AECO' && /^AEC /.test(l)))
        if (at) id = at.id
        else if (/^Virginia Electric/.test(l)) id = 'DOM'
        const $ = amounts(l)
        // Met-Ed and Penelec print the rate on their own lines, around the owner's total
        if (/^(ME|PENELEC) /.test(l) && $.length === 1) mait = $[0]
        const [r, v] = $.slice(-2)
        if (/Mid-Atlantic Interstate/.test(l) && $.length > 1) {
          if (mait || $.at(-1)! < 1e6) add('MAIT', $[0], mait || $.at(-1)!)
          id = ''
        } else if ($.length > 1 && v < 1e6) {
          if (id) add(id, r, v)
          id = ''
        }
      }
    } else
      ls.forEach((l, i) => {
        const z = PJM_ZONES.find((x) => x.old.test(l))
        if (!z) return
        // two names wrap, leaving their figures on the next or the previous line
        const wrap = z.id === 'ComEd' ? ls[i + 1] : z.id === 'EKPC' ? ls[i - 1] : ''
        const $ = [amounts(l), amounts(wrap ?? '')].find((x) => x.length > 1)
        if ($) add(z.id, $[0], $[1])
      })
    return rows.length > 15 ? [{ d, rows }] : []
  })
}

// ---------- California ----------
export const CAISO_OWNERS: [string, string, RegExp][] = [
  ['PGE', 'Pacific Gas and Electric', /^PG&E/], ['SCE', 'Southern California Edison', /^SCE/], ['SDGE', 'San Diego Gas & Electric', /^SDG&E/],
  ['ANA', 'Anaheim', /^Anaheim/], ['AZU', 'Azusa', /^Azusa/], ['BAN', 'Banning', /^Banning/], ['PAS', 'Pasadena', /^Pasadena/], ['RIV', 'Riverside', /^Riverside/], ['VER', 'Vernon', /^Vernon/], ['COL', 'Colton', /^Colton/],
  ['TBC', 'Trans Bay Cable', /^Trans Bay/], ['PATH15', 'DATC Path 15', /^(DATC|Atlantic) Path 15/], ['STAR', 'Startrans', /^Startrans/], ['SUN', 'Citizens Sunrise', /^Citizens Sunrise/], ['SLINE', 'Citizens S-Line', /^Citizens S-Line/],
  ['GLW', 'GridLiance West', /^(GLW|GWT)/], ['HZW', 'Horizon West', /^HZWT/], ['DSL', 'DesertLink', /^DSLK/], ['MOR', 'Morongo Transmission', /^Morongo/], ['DCRT', 'DCR Transmission (Ten West Link)', /^DCRT/], ['LSP', 'LS Power Grid California', /^LS Power/],
]
export async function caisoTable(buf: Uint8Array): Promise<Table | null> {
  const ls = pages(await pdfLines(buf, { from: 1, to: 1 }))[0] ?? []
  const when = ls.join(' ').match(/([A-Z][a-z]+) (\d{1,2}),? (20\d\d) TAC Rates/)
  if (!when) return null
  const rows: Row[] = []
  let pool: number | undefined
  for (const l of ls) {
    const o = CAISO_OWNERS.find((x) => x[2].test(l))
    // revenue, load, the owner's own rate, the statewide rate, the amount
    const m = l.match(/ \$?\s?([\d,]+|-) (?:([\d,]+|-) )?\$?\s?([\d.]+|-) \$?\s?([\d.]+)(?: \$?\s?[\d,]+)?$/)
    if (!o || !m) continue
    const [r, v] = [num(m[1]), num(m[3])]
    pool = num(m[4])
    if (r > 0) rows.push({ id: o[0], r, ...(v > 0 ? { v } : {}) })
  }
  return rows.length > 8 && pool ? { d: `${when[3]}-${monthNo(when[1])}`, rows, pool } : null
}

// ---------- New York ----------
export const NYISO_OWNERS: [string, string, RegExp][] = [
  ['CHGE', 'Central Hudson', /central hudson/i], ['CONED', 'Con Edison', /consolidated edison/i], ['LIPA', 'Long Island Power Authority', /long island/i], ['NYSEG', 'New York State Electric & Gas', /state electric/i],
  ['NIMO', 'Niagara Mohawk (National Grid)', /niagara/i], ['ORU', 'Orange and Rockland', /orange/i], ['RGE', 'Rochester Gas and Electric', /rochester/i],
]
/** One month's charge for load inside New York, and the statewide adder for the Power Authority's lines. */
export async function nyisoMonth(buf: Uint8Array): Promise<Row[]> {
  const ls = pages(await pdfLines(buf))[0] ?? []
  return ls.flatMap((l): Row[] => {
    const v = num(l.match(/(?:UNDISCOUNTED|NTAC) \$(-?[\d.]+)/)?.[1])
    if (!Number.isFinite(v)) return []
    if (/NTAC \$/.test(l) && !/RATES/.test(l)) return [{ id: 'NTAC', v }]
    const o = NYISO_OWNERS.find((x) => x[2].test(l))
    return o ? [{ id: o[0], v }] : []
  })
}

// ---------- New England ----------
export const ISONE_OWNERS: [string, string, RegExp][] = [
  ['CLP', 'Connecticut Light and Power (Eversource)', /CL&P|Connecticut Light/], ['NSTARE', 'NSTAR East (Eversource)', /NSTAR.*East/], ['NSTARW', 'NSTAR West (Eversource)', /NSTAR.*West/], ['PSNH', 'Public Service of New Hampshire (Eversource)', /PSNH|Public Service Company of New Hampshire/],
  ['NEP', 'New England Power (National Grid)', /New England Power Co|National Grid/], ['CMP', 'Central Maine Power', /Central Maine/], ['UI', 'United Illuminating', /United Illuminating/], ['VT', 'Vermont Transco', /Vermont Transco|VTransco/],
  ['RIE', 'Rhode Island Energy', /Narragansett|Rhode Island Energy/], ['VERS', 'Versant Power', /Versant|Emera Maine/], ['NHT', 'New Hampshire Transmission', /New Hampshire Transmission|NHT/], ['MEPCO', 'Maine Electric Power', /Maine Electric Power/], ['CTMEEC', 'Connecticut municipals (CTMEEC)', /CTMEEC|(CT|Connecticut) Transmission Municipal/], ['MMWEC', 'Massachusetts municipals (MMWEC)', /MMWEC|(MA|Massachusetts) Municipal/],
]
/** Each yearly deck sets last year's revenue beside this year's, and ends with ten years of the pooled rate. */
export async function isoneDeck(buf: Uint8Array): Promise<{ tables: Table[]; pool: [string, number][] }> {
  const tables: Table[] = []
  const pool: [string, number][] = []
  for (const ls of pages(await pdfLines(buf))) {
    const all = ls.join('\n')
    if (/ATRR Change/.test(all)) {
      const ds = [...all.matchAll(/(\d{1,2})\/1\/(20\d\d)/g)].map((m) => `${m[2]}-${m[1].padStart(2, '0')}`).filter((d, i, a) => a.indexOf(d) === i).slice(0, 2)
      if (ds.length < 2) continue
      const two: Table[] = ds.map((d) => ({ d, rows: [] }))
      for (const l of ls) {
        const o = ISONE_OWNERS.find((x) => x[2].test(l))
        const m = l.replace(/^\d+ /, '').match(/[A-Za-z)] \$?\s?([\d,]+\.\d) \$?\s?([\d,]+\.\d) \$?\s?\(?[\d,.]+\)?/)
        if (o && m) two.forEach((t, i) => t.rows.push({ id: o[0], r: Math.round(num(m[i + 1]) * 1e6) }))
      }
      if (two[0].rows.length > 8) tables.push(...two)
    }
    if (/Historical|RNS Rates/i.test(all)) {
      const at = ls.findIndex((l) => (l.match(/\d\d\/01\/\d\d\b/g) ?? []).length >= 8)
      const vals = at < 0 ? undefined : ls.slice(at, at + 5).map((l) => l.match(/\b\d{2,3}\.\d\d\b/g) ?? []).find((x) => x.length >= 8)
      if (vals) ls[at].match(/\d\d\/01\/\d\d\b/g)!.slice(-vals.length).forEach((x, i) => pool.push([`20${x.slice(6)}-${x.slice(0, 2)}`, num(vals[i])]))
    }
  }
  return { tables, pool }
}

/** Schedule 9 of the owners' yearly filing at FERC: next year's pooled rate, and each owner's part of the revenue. */
export function isoneBook(sheets: Sheet[]): Table | null {
  const list = sheets.find((s) => s.rows.some((r) => /Revenue Req/i.test(r.join(' '))) && s.rows.filter((r) => ISONE_OWNERS.some((o) => o[2].test(r.join(' ')))).length > 6)
  const year = list?.rows.slice(0, 12).join(' ').match(/\b20\d\d\b/)?.[0]
  if (!list || !year) return null
  const rows: Row[] = []
  for (const r of list.rows) {
    const names = r.filter((c) => /[a-z]{4}/i.test(c ?? '') && !/total/i.test(c))
    // Eversource files for three companies under its own name
    const name = /Eversource/.test(names.at(-1) ?? '') ? names[0] : names.at(-1)
    const o = name && ISONE_OWNERS.find((x) => x[2].test(name) && (x[0] !== 'CMP' || !/Maine Electric Power/.test(name)))
    const v = r.map(cell).filter((x) => x > 1e5).at(-1)
    if (o && v && !rows.some((x) => x.id === o[0])) rows.push({ id: o[0], r: Math.round(v) })
  }
  const pool = sheets.flatMap((s) => s.rows).filter((r) => /^RNS Rate per kilowatt-year/i.test(words(r))).map((r) => r.map(cell).find((x) => x > 50 && x < 1000))[0]
  return rows.length > 6 ? { d: `${year}-01`, rows, pool } : null
}

// ---------- SPP ----------
/** SPP's pricing zones: the number in Attachment H and the name on the zone's rate sheet, which has changed over the years. */
export const SPP_ZONES: { id: string; name: string; h: RegExp; sheet: RegExp }[] = [
  { id: '1', name: 'American Electric Power (West)', h: /^1$/, sheet: /^AEP/i },
  { id: '3', name: 'City Utilities of Springfield', h: /^3$/, sheet: /^(SPRM|Springfield)/i },
  { id: '4', name: 'Empire District (Liberty)', h: /^4$/, sheet: /^(EDE|Empire)/i },
  { id: '5', name: 'Grand River Dam Authority', h: /^5$/, sheet: /^GRDA/i },
  { id: '6', name: 'Evergy Metro (Kansas City)', h: /^6$/, sheet: /^(EMe|KCPL PTP|KCPL$)/ },
  { id: '7', name: 'Oklahoma Gas and Electric', h: /^7$/, sheet: /^OGE/i },
  { id: '8', name: 'Midwest Energy', h: /^8$/, sheet: /^(MIDW|Midwest)/i },
  { id: '9', name: 'Evergy Missouri West', h: /^9$/, sheet: /^(EMW|KCPL-GMO|GMO)/i },
  { id: '10', name: 'Southwestern Power Administration', h: /^10$/, sheet: /^SPA\b/i },
  { id: '11', name: 'Southwestern Public Service (Xcel)', h: /^11$/, sheet: /^SPS\b/i },
  { id: '12', name: 'Sunflower Electric', h: /^12$/, sheet: /^(SECI|SECC|Sunflower)/i },
  { id: '13', name: 'Western Farmers Electric Cooperative', h: /^13$/, sheet: /^WFEC/i },
  { id: '14', name: 'Evergy Kansas Central', h: /^14$/, sheet: /^(EKC|Westar|WR)\b/i },
  { id: '16', name: 'Lincoln Electric System', h: /^16$/, sheet: /^LES/i },
  { id: '17', name: 'Nebraska Public Power District', h: /^17$/, sheet: /^NPPD/i },
  { id: '18', name: 'Omaha Public Power District', h: /^18$/, sheet: /^OPPD/i },
  { id: '19', name: 'Upper Missouri Zone (Basin, Western)', h: /^19$/, sheet: /^UMZ/i },
]
const YEARLY = /yearly\s+(rate|delivery|firm|non|point)|firm\s*yearly|annual point.to.point|annual cost|annual deliveries:|\/\s?mw of reserved capacity per year|rate \(\$\/k?w-year|kilowatt \(kw\) \/year/i
/** The zone's yearly firm rate: the largest figure on the first line that gives one is the sum over its owners. */
function yearly(s: Sheet): number | undefined {
  for (const [i, r] of s.rows.entries()) {
    if (!YEARLY.test(r.join(' '))) continue
    // SPP has posted sheets whose other columns slipped a row down: their rates belong to other lines
    const count = (x?: string[]) => (x ?? []).slice(2).filter((c) => Number.isFinite(cell(c))).length
    if (count(r) === 1 && count(s.rows[i + 1]) > 1) return
    const v = Math.max(0, ...r.slice(2).map(num).filter((x) => Number.isFinite(x) && x < 200000))
    // some zones print dollars per kW, most dollars per MW
    if (v > 1) return v > 500 ? v / 1000 : v
  }
}
export function sppTable(buf: Buffer, d: string): Table {
  const sheets = readXlsx(buf)
  const h = sheets.find((s) => /^att(achment)? ?h\b/i.test(s.name))
  const rows: Row[] = []
  for (const z of SPP_ZONES) {
    const at = h?.rows.find((r) => r.slice(0, 2).some((c) => z.h.test(c)) && r.some((c) => /[a-z]{4}/i.test(c)))
    const r = at?.map(num).find((x) => x > 1e6)
    const sheet = sheets.find((s) => z.sheet.test(s.name) && /att ?t|PTP/i.test(s.name) && !/sch(edule)? ?1[15]/i.test(s.name))
    const v = sheet && yearly(sheet)
    if (r || v) rows.push({ id: z.id, r: r && Math.round(r), v: v && Math.round(v * 1000) / 1000 })
  }
  return { d, rows }
}

// ---------- MISO ----------
/** MISO's larger owners: who files, and the file's name where one filing covers several companies.
 *  `ahead` marks those that bill on a projection of the year to come; the rest bill from June on last year's costs. */
export const MISO_OWNERS: { id: string; name: string; by: RegExp; file?: RegExp; ahead?: true }[] = [
  { id: 'MP', name: 'ALLETE (Minnesota Power)', by: /ALLETE/i, ahead: true },
  { id: 'AIC', name: 'Ameren Illinois', by: /Ameren Illinois/i, ahead: true },
  { id: 'UEC', name: 'Ameren Missouri (Union Electric)', by: /Union Electric/i },
  { id: 'ATXI', name: 'Ameren Transmission Company of Illinois', by: /Ameren Transmission/i, ahead: true },
  { id: 'ATC', name: 'American Transmission Company', by: /American Transmission Co/i, ahead: true },
  { id: 'BREC', name: 'Big Rivers Electric', by: /Big Rivers/i },
  { id: 'CLECO', name: 'Cleco Power', by: /Cleco/i },
  { id: 'COOP', name: 'Cooperative Energy (Mississippi)', by: /Cooperative Energy|South Mississippi/i },
  { id: 'DPC', name: 'Dairyland Power Cooperative', by: /Dairyland/i, ahead: true },
  { id: 'DEI', name: 'Duke Energy Indiana', by: /Duke Energy Indiana/i },
  { id: 'EAL', name: 'Entergy Arkansas', by: /Entergy/i, file: /\b(EAL|EAI)[_ ]|_(EAL|EAI)_/ },
  { id: 'ELL', name: 'Entergy Louisiana', by: /Entergy/i, file: /\b(ELL|ELA)[_ ]|_(ELL|ELA)_/ },
  { id: 'EML', name: 'Entergy Mississippi', by: /Entergy/i, file: /\b(EML|EMI)[_ ]|_(EML|EMI)_/ },
  { id: 'ENO', name: 'Entergy New Orleans', by: /Entergy/i, file: /\bENOL?[_ ]|_ENOL?_/ },
  { id: 'ETI', name: 'Entergy Texas', by: /Entergy/i, file: /\bETI[_ ]|_ETI_/ },
  { id: 'GRE', name: 'Great River Energy', by: /Great River/i, ahead: true },
  { id: 'HE', name: 'Hoosier Energy', by: /Hoosier/i },
  { id: 'IPL', name: 'AES Indiana (Indianapolis Power & Light)', by: /Indianapolis Power|AES Indiana/i },
  { id: 'ITCT', name: 'ITC Transmission (Michigan)', by: /International Transmission/i, ahead: true },
  { id: 'ITCM', name: 'ITC Midwest', by: /ITC Midwest/i, ahead: true },
  { id: 'METC', name: 'Michigan Electric Transmission (ITC)', by: /Michigan Electric Trans/i, ahead: true },
  { id: 'MEC', name: 'MidAmerican Energy', by: /MidAmerican/i, ahead: true },
  { id: 'MDU', name: 'Montana-Dakota Utilities', by: /Montana-Dakota/i, ahead: true },
  { id: 'NIPS', name: 'Northern Indiana Public Service', by: /Northern Indiana/i, ahead: true },
  { id: 'NSP', name: 'Northern States Power (Xcel)', by: /Northern States/i, ahead: true },
  { id: 'OTP', name: 'Otter Tail Power', by: /Otter Tail/i, ahead: true },
  { id: 'SIPC', name: 'Southern Illinois Power Cooperative', by: /Southern Illinois Power/i },
  { id: 'SIGE', name: 'Southern Indiana Gas and Electric (CenterPoint)', by: /Southern Indiana/i, ahead: true },
  { id: 'SMMPA', name: 'Southern Minnesota Municipal Power Agency', by: /Southern Minnesota/i },
  { id: 'WOLV', name: 'Wolverine Power Supply', by: /Wolverine/i },
]
const cell = (s?: string) => (s?.trim() ? num(s) : NaN)
/** The year a sheet's "for the 12 months ended" line gives. */
const periodOf = (s: Sheet) => {
  const m = s.rows.slice(0, 60).map((r) => r.join(' ')).join(' ').match(/(?:months|year)\s+end(?:ed|ing):?\s+(?:\d{1,2}[/-]\d{1,2}[/-]|[A-Z][a-z]+\.? \d{1,2},? )(\d{4}|\d\d)(?!\d)/i)
  return m ? +(m[1].length === 2 ? `20${m[1]}` : m[1]) : 0
}
/** Every Attachment O in a workbook: the year its costs cover, the yearly rate and the net revenue requirement. An owner whose lines others bill for states a rate of 0, and has revenue alone. */
export function attachmentO(sheets: Sheet[], file = ''): { year: number; v?: number; r?: number; sheet: string }[] {
  return sheets.flatMap((s) => {
    const label = (r: string[]) => r.find((c, i) => i < 5 && /[a-z]{4}/i.test(c))?.trim() ?? ''
    const at = s.rows.findIndex((r) => /^annual cost\s*\(\$\/kw/i.test(label(r)))
    // some leave the date line empty and name the file for the year end instead
    const year = periodOf(s) || +(file.match(/_YE1231(\d\d)/)?.[1].replace(/^/, '20') ?? 0)
    if (at < 0 || !year) return []
    const all = s.rows[at].slice(2).map(cell).filter((x) => Number.isFinite(x))
    const v = all.find((x) => x > 0.5 && x < 400)
    const net = s.rows.slice(0, at).filter((r) => /^((adjusted )?net|great river.*adjusted) revenue requirement/i.test(label(r)))
    const r = net.map((x) => x.slice(2).map(cell).find((n) => n > 1e5)).filter(Boolean).at(-1)
    if (!v && !(r && all.length && all.every((x) => x === 0))) return []
    return [{ year, v: v && Math.round(v * 1000) / 1000, r: r && Math.round(r), sheet: s.name }]
  })
}

// ---------- outside the markets ----------
interface Outside {
  id: string
  name: string
  region: string
  by: RegExp
  /** the workbook, the sheet and the row that carry the yearly rate, in $/kW or $/MW */
  file: RegExp
  /** workbooks that redo an earlier year or true one up */
  not?: RegExp
  sheet: RegExp
  rate: RegExp
  /** the row with the revenue, on the same sheet unless another is named */
  revenue?: RegExp
  revenueSheet?: RegExp
  /** which year and month the rate starts: from the sheet's period, the filing date or the file's name */
  from: 'period' | 'filed' | 'name' | 'sheet'
  /** left empty when the sheet covers a past year, whose costs set the rate from the next June */
  month: string
  /** the column to read when the first figure is not the one billed */
  col?: number
}
/** Utilities outside the organized markets whose yearly update at FERC includes a workbook that states a yearly rate. */
export const OUTSIDE: Outside[] = [
  { id: 'DEC', name: 'Duke Energy Carolinas', region: 'SERTP', by: /Duke Energy Carolinas/, file: /annual update/i, not: /agreed|corrected|estimated|changes marked|refund/i, sheet: /^summary$/i, rate: /^PTP Trans\. Rev Req't Rate \$\/kW - Year/i, revenue: /^Annual Transmission Revenue Requirement/i, from: 'filed', month: '06' },
  { id: 'DEP', name: 'Duke Energy Progress', region: 'SERTP', by: /Duke Energy Progress/, file: /./, not: /agree|final 0|PBOP|retail/i, sheet: /page 1 summary/i, rate: /^Annual Firm Trans/i, revenue: /^Net Revenue Requirements/i, from: 'filed', month: '06' },
  { id: 'LGEKU', name: 'Louisville Gas and Electric and Kentucky Utilities', region: 'SERTP', by: /Louisville Gas|Kentucky Util/, file: /att o/i, sheet: /^NITS Pg 1/i, rate: /^Annual Cost/i, revenue: /^NET REVENUE REQUIREMENT/, from: 'period', month: '' },
  { id: 'DESC', name: 'Dominion Energy South Carolina', region: 'SCRTP', by: /South Carolina/, file: /est|proj/i, sheet: /^appendix h-1/i, rate: /^Network & Point to Point Services? Rate/i, revenue: /^Annual Transmission Revenue Requirement/i, from: 'filed', month: '06' },
  { id: 'DEF', name: 'Duke Energy Florida', region: 'FRCC', by: /Duke Energy Florida/, file: /update/i, not: /true-?up|for 20(19|2\d)-? ?\(?eff 01|\(01|2019update|stlmt|set[ -]|settle|\(12018|PBOP/i, sheet: /page 1 summary/i, rate: /^Annual Firm Trans/i, revenue: /^Net Revenue Requirements/i, from: 'filed', month: '06' },
  { id: 'TEC', name: 'Tampa Electric', region: 'FRCC', by: /Tampa Electric/, file: /project/i, sheet: /^appendix 1/i, rate: /^Network Integration and Firm Point-to-Point Service Rate/i, revenue: /^Net Revenue Requirement$/i, from: 'filed', month: '06' },
  { id: 'FPL', name: 'Florida Power & Light (northwest Florida, formerly Gulf Power)', region: 'FRCC', by: /Florida Power & Light/, file: /based on|forecast/i, sheet: /^rates non-frm/i, rate: /^Annual Transmission Capacity Charge/i, from: 'name', month: '01' },
  { id: 'IPC', name: 'Idaho Power', region: 'NorthernGrid', by: /Idaho Power/, file: /transmission rate/i, sheet: /^rate calculation/i, rate: /^Annual Rate \$\/kW/i, revenue: /^Net PTP Transmission Revenue/i, from: 'name', month: '10' },
  { id: 'NWMT', name: 'NorthWestern Energy (Montana)', region: 'NorthernGrid', by: /NorthWestern/, file: /projection/i, sheet: /^proj rates/i, rate: /^Annual Cost/i, revenue: /^Estimated Revenue Requirement/i, from: 'period', month: '01', col: 6 },
  { id: 'PAC', name: 'PacifiCorp', region: 'NorthernGrid', by: /PacifiCorp/, file: /^enc(l|losure)? ?1\b/i, sheet: /^summary of rates/i, rate: /^Transmission Rate \(\$\/kW-year/i, revenue: /^Annual Transmission Revenue/i, from: 'filed', month: '06' },
  { id: 'PSE', name: 'Puget Sound Energy', region: 'NorthernGrid', by: /Puget/, file: /\d{4} +Formula Rate PATRR/i, not: /colstrip/i, sheet: /^att h-1/i, rate: /^Annual Point-to-Point and Network/i, revenue: /^Net Adjusted Revenue Requirement$/i, from: 'name', month: '06', col: 9 },
  { id: 'BHP', name: 'Black Hills Power (shared system with Basin and Powder River)', region: 'NorthernGrid', by: /Black Hills Power/, file: /estimate|projection/i, sheet: /^CU AC rate design/i, rate: /^Annual \/kW-year/i, revenue: /^Net Revenue Requirements?/i, from: 'filed', month: '01' },
  { id: 'PSCO', name: 'Public Service Company of Colorado (Xcel)', region: 'WestConnect', by: /Public Service Company of Colorado/, file: /transmission formula/i, sheet: /^est\.? rates/i, rate: /^Annual Cost/i, revenue: /^Estimated Revenue Requirement/i, from: 'period', month: '01' },
  { id: 'PNM', name: 'Public Service Company of New Mexico', region: 'WestConnect', by: /Public Service Company of New Mexico/, file: /formula.rate.\d{4}.run.1/i, sheet: /^schedule 16/i, rate: /^Annual \(line/i, revenue: /^Annual Transmission Revenue/i, revenueSheet: /^summary/i, from: 'name', month: '06' },
  { id: 'TSGT', name: 'Tri-State (Western grid, outside SPP)', region: 'WestConnect', by: /Tri-State/, file: /west|non-?rto/i, sheet: /^rates/i, rate: /^\$ ?\/ ?kW-Year/i, revenue: /^Net (Annual Transmission Revenue|ATRR)/i, from: 'filed', month: 'filed' },
  { id: 'TEP', name: 'Tucson Electric Power (trued up)', region: 'WestConnect', by: /Tucson/, file: /OATT/i, sheet: /^act att-h/i, rate: /^Annual \/kW-year/i, revenue: /^NET REVENUE REQUIREMENT/, from: 'period', month: '01' },
  { id: 'UNSE', name: 'UNS Electric', region: 'WestConnect', by: /UNS Electric/, file: /./, sheet: /^summary/i, rate: /^Annual/i, revenue: /^Revenue Requirements?/i, from: 'sheet', month: '06', col: 7 },
  { id: 'BHCE', name: 'Black Hills Colorado Electric', region: 'WestConnect', by: /Black Hills Colorado/, file: /projection/i, sheet: /^proj att-h/i, rate: /^Annual \/kW-year/i, revenue: /^NET REVENUE REQUIREMENT/, from: 'period', month: '01' },
  { id: 'CLFP', name: 'Cheyenne Light, Fuel and Power', region: 'WestConnect', by: /Cheyenne/, file: /projection/i, sheet: /^proj att-h/i, rate: /^Annual \/kW-year/i, revenue: /^NET REVENUE REQUIREMENT/, from: 'period', month: '01' },
]
/** The first wording in a row, past its line number. */
const words = (r: string[]) => r.filter((c) => /[a-z$]/i.test(c ?? '') && !/^\d+[a-z]?$/i.test(c.trim())).join(' ').replace(/\s+/g, ' ').trim()
export function outsideRate(o: Outside, sheets: Sheet[], filed: string, file: string): { d: string; v: number; r?: number } | null {
  const name = file.replace(/_/g, ' ')
  if (o.not?.test(name) || !o.file.test(name)) return null
  const named = name.match(/(?:^|[^\d])(20\d\d)(?!\d)/)?.[1]
  // a file named for an earlier year redoes that year, unless it is last year's Form 1 costs
  if (o.from === 'filed' && named && named !== filed.slice(0, 4) && !name.includes(`${+filed.slice(0, 4) - 1} FF1`)) return null
  const s = sheets.find((x) => o.sheet.test(x.name.trim()))
  const row = s?.rows.find((r) => o.rate.test(words(r)) && r.slice(2).some((c) => cell(c) > 1))
  if (!s || !row) return null
  const at = o.col ? cell(row[o.col]) : row.slice(2).map(cell).find((x) => x > 1)
  if (!at || (at > 400 && at < 1000) || at > 400e3) return null
  const v = at > 1000 ? at / 1000 : at
  const from = (o.revenueSheet && sheets.find((x) => o.revenueSheet!.test(x.name.trim()))) || s
  // the last such row above the rate is the one it is worked out from
  const rows = from.rows.filter((r) => o.revenue?.test(words(r).replace(/ ?\((note|line|sum|lines)\b.*$/i, '')))
  const above = rows.filter((r) => from !== s || s.rows.indexOf(r) < s.rows.indexOf(row))
  const r = (above.length ? above : rows).map((x) => (o.col && cell(x[o.col])) || x.slice(1).map(cell).find((n) => n > 1e6)).filter((n) => n && n > 1e6).at(-1)
  const year = o.from === 'filed' ? filed.slice(0, 4) : o.from === 'name' ? named : o.from === 'sheet' ? s.rows.slice(0, 6).join(' ').match(/ 1, (20\d\d)/)?.[1] : periodOf(s) || (o.month && named)
  if (!year) return null
  const d = o.month === 'filed' ? filed.slice(0, 7) : o.month ? `${year}-${o.month}` : `${+year + 1}-06`
  return { d, v: Math.round(v * 1000) / 1000, r: r && Math.round(r) }
}
