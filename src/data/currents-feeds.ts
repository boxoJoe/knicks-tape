// Readers for the operators' own open files that fill the gaps between grids: day-ahead prices for SPP,
// binding constraints and load by zone for ERCOT, real-time constraints, load by utility and grid status
// for California, load forecasts by zone for MISO, transmission outages for New England, wind and solar
// forecasts for MISO, PJM and New England, and what SPP and PJM have declared. No keys anywhere.
// Checked against live files on 2026-12-23. Used by scripts/snapshot-currents.ts.
import { clean, gmt, htmlRows, isoExpress, NY, num, pick, round, SPP_HUBS, table, usStamp, zoned, type Constraint, type GridStatus, type Outage, type Point, type PriceSeries, type Reserves } from './currents.ts'

type Zones = Map<string, Point[]>
const CT = 'America/Chicago'
const add = (z: Zones, name: string, t: string, v: number) => {
  if (!t || !Number.isFinite(v) || v <= 0) return
  if (!z.has(name)) z.set(name, [])
  z.get(name)!.push({ t, v: round(v, 0) })
}
const tidy = (z: Zones): Zones => new Map([...z].map(([k, v]) => [k, clean(v)]))

// ---------- SPP ----------
/** DA-LMP-SL-YYYYMMDD0100.csv: every settlement location by hour; only the two hubs are kept. */
export function parseSppDaPrices(text: string): PriceSeries[] {
  const by = new Map<string, Point[]>()
  // four megabytes, so only the hub lines are split
  const lines = text.split(/\r?\n/)
  const rows = table([lines[0], ...lines.filter((l) => /,SPP(NORTH|SOUTH)_HUB,/.test(l))].join('\n'))
  for (const r of rows) {
    const label = SPP_HUBS[pick(r, /^Settlement Location/i) ?? '']
    const end = pick(r, /^GMTIntervalEnd/i)
    if (!label || !end) continue
    if (!by.has(label)) by.set(label, [])
    by.get(label)!.push({ t: new Date(new Date(gmt(end)).getTime() - 3600e3).toISOString(), v: round(num(pick(r, /^LMP$/i)), 2) })
  }
  return [...by].map(([label, points]) => ({ label, market: 'DA' as const, points: clean(points) }))
}
/** Load and forecast for SPP's two balancing areas, from the same hourly mid-term forecast file as its load. */
export function parseSppZones(text: string): { actual: Zones; forecast: Zones } {
  const NAMES: Record<string, string> = { SPP: 'Eastern balancing area', SWPW: 'Western balancing area' }
  const actual: Zones = new Map()
  const forecast: Zones = new Map()
  for (const r of table(text)) {
    const name = NAMES[pick(r, /^BAA$/i) ?? '']
    const end = pick(r, /^GMTIntervalEnd/i)
    if (!name || !end) continue
    const t = new Date(new Date(gmt(end)).getTime() - 3600e3).toISOString()
    add(actual, name, t, num(pick(r, /^Averaged Actual$/i)))
    add(forecast, name, t, num(pick(r, /^MTLF$/i)))
  }
  return { actual: tidy(actual), forecast: tidy(forecast) }
}
/** SPP's Current Grid Conditions page: one line for each of its two balancing areas. */
export function parseSppStatus(html: string, at: string): GridStatus {
  const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ')
  const m = text.match(/East BAA:\s*(.{3,80}?)\s+West BAA:\s*(.{3,80}?)\s+(?:Find a map|Recent Advisories|Below)/i)
  if (!m) throw new Error('no conditions line')
  const level = (s: string) => (/normal/i.test(s) ? 0 : /emergency|EEA/i.test(s) ? 3 : /conservative/i.test(s) ? 2 : 1)
  const worst = Math.max(level(m[1]), level(m[2]))
  return { level: (['normal', 'watch', 'alert', 'emergency'] as const)[worst], title: worst ? (level(m[1]) >= level(m[2]) ? m[1] : m[2]) : 'Normal operating conditions', note: `East: ${m[1]}. West: ${m[2]}.`, at }
}

// ---------- ERCOT ----------
/** SCED shadow prices (report 12302): the newest run's constraints that cost something, with the stations at each end. */
export function parseErcotConstraints(text: string): Constraint[] {
  const rows = table(text)
  const newest = rows.map((r) => usStamp(pick(r, /^SCEDTimeStamp$/i) ?? '', CT) ?? '').sort().at(-1) ?? ''
  const out: Constraint[] = []
  for (const r of rows) {
    const shadow = num(pick(r, /^ShadowPrice$/i))
    if (usStamp(pick(r, /^SCEDTimeStamp$/i) ?? '', CT) !== newest || !(Math.abs(shadow) >= 0.01)) continue
    const [from, to, kv] = [pick(r, /^FromStation$/i), pick(r, /^ToStation$/i), num(pick(r, /^FromStationkV$/i))]
    const where = from ? `${from}${to && to !== from ? ` - ${to}` : ''}${kv ? ` ${kv} kV` : ''}` : ''
    const id = pick(r, /^ConstraintName$/i) ?? ''
    const contingency = pick(r, /^ContingencyName$/i)
    out.push({ name: where ? `${where} (${id})` : id, contingency: contingency && !/^base case$/i.test(contingency) ? contingency : undefined, shadow: round(shadow, 2), market: 'RT', at: newest })
  }
  return out.sort((a, b) => Math.abs(b.shadow) - Math.abs(a.shadow))
}
const ERCOT_ZONES: [RegExp, string][] = [[/^coast$/i, 'Coast (Houston)'], [/^east$/i, 'East'], [/^far_?west$/i, 'Far West'], [/^north$/i, 'North'], [/^north_?c(entral)?$/i, 'North Central (Dallas)'], [/^south_?c(entral)?$/i, 'South Central (Austin, San Antonio)'], [/^southern$/i, 'Southern'], [/^west$/i, 'West']]
/** Load by weather zone: the day-after actuals (13101) and the hourly forecast (12312) share this shape. */
export function parseErcotZones(text: string): Zones {
  const z: Zones = new Map()
  for (const r of table(text)) {
    const d = pick(r, /^(OperDay|DeliveryDate)$/i)?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
    const he = Number((pick(r, /^HourEnding$/i) ?? '').split(':')[0])
    if (!d || !he) continue
    const t = zoned(+d[3], +d[1], +d[2], he - 1, 0, CT)
    for (const [k, v] of Object.entries(r)) {
      const name = ERCOT_ZONES.find(([re]) => re.test(k.trim()))?.[1]
      if (name) add(z, name, t, num(v))
    }
  }
  return tidy(z)
}

// ---------- California ISO ----------
const CAISO_TAC: Record<string, string> = { 'PGE-TAC': 'PG&E', 'SCE-TAC': 'Southern California Edison', 'SDGE-TAC': 'San Diego Gas & Electric', 'VEA-TAC': 'Valley Electric', 'MWD-TAC': 'Metropolitan Water District' }
/** OASIS SLD_FCST: the ISO's own utility areas, leaving out the other Western utilities in the same file. */
export function parseCaisoZones(text: string): Zones {
  const z: Zones = new Map()
  for (const r of table(text)) {
    const name = CAISO_TAC[pick(r, /^TAC_AREA_NAME$/i) ?? '']
    const t = pick(r, /^INTERVALSTARTTIME_GMT$/i)
    if (name && t) add(z, name, new Date(t).toISOString(), num(pick(r, /^MW$/i)))
  }
  return tidy(z)
}
/** OASIS real-time shadow prices for flow limits (PRC_RTM_NOMOGRAM) and interties (PRC_RTM_FLOWGATE): the newest interval. */
export function parseCaisoRtConstraints(text: string): Constraint[] {
  const rows = table(text).map((r) => ({ t: pick(r, /^INTERVALSTARTTIME_GMT$/i) ?? '', name: pick(r, /^NOMOGRAM_ID$/i, /^TI_ID$/i) ?? '', dir: pick(r, /^TI_DIRECTION$/i), why: pick(r, /^CONSTRAINT_CAUSE$/i), v: num(pick(r, /^PRC$/i)) }))
  const newest = rows.map((r) => r.t).sort().at(-1)
  return rows
    .filter((r) => r.t === newest && r.name && Math.abs(r.v) >= 0.01)
    .map((r) => ({ name: r.name, contingency: r.why && !/^base case$/i.test(r.why) ? r.why : undefined, shadow: round(r.v, 2), market: 'RT' as const, at: new Date(r.t).toISOString() }))
}
/** Today's Outlook stats.txt: the declared grid status, and operating reserves against what is required. */
export function parseCaisoStatus(json: string): GridStatus {
  const j = JSON.parse(json) as { gridstatus?: string[]; slotDate?: string; Current_reserve?: number; Required_reserve?: number }
  const said = (j.gridstatus ?? []).join(', ').trim()
  if (!said) throw new Error('no status')
  const level = /^normal$/i.test(said) ? 'normal' : /emergency|EEA ?[123]|load interruption|stage/i.test(said) ? 'emergency' : /EEA|alert|warning/i.test(said) ? 'alert' : 'watch'
  const mw = (v?: number) => `${Math.round(v!).toLocaleString('en-US')} MW`
  return { level, title: level === 'normal' ? 'Normal' : said, note: j.Current_reserve && j.Required_reserve ? `Operating reserves ${mw(j.Current_reserve)}, against ${mw(j.Required_reserve)} required.` : undefined, at: usStamp(j.slotDate ?? '', 'America/Los_Angeles') ?? undefined }
}

/** The same file's operating reserves: what is held against what the rules require at this moment. */
export function parseCaisoReserves(json: string): Reserves | undefined {
  const j = JSON.parse(json) as { slotDate?: string; Current_reserve?: number; Required_reserve?: number }
  if (!j.Current_reserve || !j.Required_reserve) return undefined
  return { mw: j.Current_reserve, required: j.Required_reserve, label: 'Operating reserves', at: usStamp(j.slotDate ?? '', 'America/Los_Angeles') ?? undefined }
}

// ---------- MISO ----------
/** public-api WindSolar forecasts: hour-ending rows in Eastern Standard Time, all year. */
export function parseMisoRenewable(json: string): Point[] {
  const rows = (JSON.parse(json) as { Forecast?: { DateTimeEST: string; Value: string }[] }).Forecast ?? []
  return clean(
    rows.flatMap((r) => {
      const m = r.DateTimeEST.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{1,2}):(\d{2}):\d{2} (AM|PM)$/)
      if (!m) return []
      const h = (+m[4] % 12) + (m[6] === 'PM' ? 12 : 0)
      return [{ t: new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], h + 5, +m[5])).toISOString(), v: round(num(r.Value), 0) }]
    }),
    200,
  )
}
/** The cells of an old-format Excel sheet (.xls, BIFF8): enough of the format for a plain table of text and numbers. */
export function readXls(buf: Uint8Array): (string | number)[][] {
  const d = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  if (d.getUint32(0, true) !== 0xe011cfd0) throw new Error('not an .xls file')
  const size = 1 << d.getUint16(30, true)
  const at = (sector: number) => (sector + 1) * size
  // the file is a chain of sectors; the allocation table says which follows which
  const fat: number[] = []
  for (let i = 0; i < Math.min(109, d.getUint32(44, true)); i++) {
    const s = d.getUint32(76 + i * 4, true)
    for (let k = 0; k < size / 4; k++) fat.push(d.getUint32(at(s) + k * 4, true))
  }
  const chain = (first: number) => {
    const parts: Uint8Array[] = []
    for (let s = first; s < 0xfffffffa && parts.length <= fat.length; s = fat[s]) parts.push(buf.subarray(at(s), at(s) + size))
    const out = new Uint8Array(parts.length * size)
    parts.forEach((p, i) => out.set(p, i * size))
    return out
  }
  const dir = chain(d.getUint32(48, true))
  let book: Uint8Array | undefined
  for (let i = 0; i + 128 <= dir.length; i += 128) {
    const e = new DataView(dir.buffer, i, 128)
    const name = new TextDecoder('utf-16le').decode(dir.subarray(i, i + Math.max(0, e.getUint16(64, true) - 2)))
    if (name === 'Workbook' || name === 'Book') book = chain(e.getUint32(116, true)).subarray(0, e.getUint32(120, true))
  }
  if (!book) throw new Error('no workbook inside')
  const b = new DataView(book.buffer, book.byteOffset, book.byteLength)
  const strings: string[] = []
  const rows: (string | number)[][] = []
  const put = (r: number, c: number, v: string | number) => ((rows[r] ??= [])[c] = v)
  const rk = (n: number) => {
    let v: number
    if (n & 2) v = n >> 2
    else {
      const f = new DataView(new ArrayBuffer(8))
      f.setUint32(4, n & 0xfffffffc, true)
      v = f.getFloat64(0, true)
    }
    return n & 1 ? v / 100 : v
  }
  for (let p = 0; p + 4 <= book.length; ) {
    const type = b.getUint16(p, true)
    const len = b.getUint16(p + 2, true)
    const o = p + 4
    if (type === 0xfc) {
      // shared strings; a table too long for one record is cut short, which only loses labels at its end
      let q = o + 8
      while (q + 3 <= o + len) {
        const n = b.getUint16(q, true)
        const flags = book[q + 2]
        q += 3
        const runs = flags & 8 ? b.getUint16(q, true) : 0
        if (flags & 8) q += 2
        const extra = flags & 4 ? b.getUint32(q, true) : 0
        if (flags & 4) q += 4
        const bytes = flags & 1 ? n * 2 : n
        strings.push(new TextDecoder(flags & 1 ? 'utf-16le' : 'latin1').decode(book.subarray(q, Math.min(q + bytes, o + len))))
        q += bytes + runs * 4 + extra
      }
    } else if (type === 0xfd) put(b.getUint16(o, true), b.getUint16(o + 2, true), strings[b.getUint32(o + 6, true)] ?? '')
    else if (type === 0x203) put(b.getUint16(o, true), b.getUint16(o + 2, true), b.getFloat64(o + 6, true))
    else if (type === 0x27e) put(b.getUint16(o, true), b.getUint16(o + 2, true), rk(b.getInt32(o + 6, true)))
    else if (type === 0xbd) for (let i = 0; i < (len - 6) / 6; i++) put(b.getUint16(o, true), b.getUint16(o + 2, true) + i, rk(b.getInt32(o + 6 + i * 6, true)))
    p = o + len
  }
  return Array.from(rows, (r) => Array.from(r ?? [], (c) => c ?? ''))
}
const MISO_ZONES: Record<string, string> = { LRZ1: 'Zone 1 (Minnesota, Dakotas, W. Wisconsin)', LRZ2_7: 'Zones 2 and 7 (E. Wisconsin, Michigan)', LRZ3_5: 'Zones 3 and 5 (Iowa, Missouri)', LRZ4: 'Zone 4 (Illinois)', LRZ6: 'Zone 6 (Indiana, Kentucky)', LRZ8_9_10: 'Zones 8, 9 and 10 (Arkansas, Louisiana, Texas, Mississippi)' }
/** YYYYMMDD_df_al.xls: load by local resource zone, yesterday's actuals and a week of forecast. Hours ending, EST. */
export function parseMisoZones(buf: Uint8Array): { actual: Zones; forecast: Zones } {
  const rows = readXls(buf)
  const h = rows.findIndex((r) => /market day/i.test(String(r[0])) && /hour/i.test(String(r[1])))
  if (h < 0) throw new Error('no header row')
  const actual: Zones = new Map()
  const forecast: Zones = new Map()
  for (const r of rows.slice(h + 1)) {
    if (typeof r[0] !== 'number' || typeof r[1] !== 'number') continue
    // Excel counts days from 1899-12-30
    const t = new Date(Date.UTC(1899, 11, 30) + r[0] * 864e5 + (r[1] - 1 + 5) * 3600e3).toISOString()
    rows[h].forEach((name, c) => {
      const m = String(name).match(/^(LRZ[\d_]+)\s+(MTLF|Actual)/i)
      const label = m && MISO_ZONES[m[1].toUpperCase()]
      if (label && typeof r[c] === 'number') add(/^a/i.test(m[2]) ? actual : forecast, label, t, r[c])
    })
  }
  if (!forecast.size) throw new Error('no zone columns')
  return { actual: tidy(actual), forecast: tidy(forecast) }
}

// ---------- ISO New England ----------
/** Short-term transmission outages: lines and transformers out now or due out within a week, widest voltage first. */
export function parseIsoneOutages(text: string, now: number): Outage[] {
  const COMPANY: Record<string, string> = { CONVEX: 'Eversource (CT, W. Mass.)', REMVEC: 'National Grid, R.I. and E. Mass.', NSTAR: 'Eversource (E. Mass.)', PSNH: 'Eversource (NH)', CMP: 'Central Maine Power', VELCO: 'VELCO', BHE: 'Versant Power', RIE: 'Rhode Island Energy', NGRID: 'National Grid' }
  const by = new Map<string, Outage>()
  for (const r of isoExpress(text)) {
    const kind = pick(r, /^Equipment Type$/i) ?? ''
    const status = pick(r, /^Status$/i) ?? ''
    // single breakers open for work leave the line in service
    if (!/line|transformer|cable|phase/i.test(kind) || /cancel|denied|withdrawn|completed|study|submitted/i.test(status)) continue
    const start = usStamp(pick(r, /^Actual Start$/i) || pick(r, /^Planned Start$/i) || '', NY)
    const end = usStamp(pick(r, /^Actual End$/i) || pick(r, /^Planned End$/i) || '', NY)
    if (!start || new Date(start).getTime() > now + 7 * 864e5 || (end && new Date(end).getTime() < now)) continue
    // approved but not yet switched out: the plan has slipped, so it is not shown as out
    if (!pick(r, /^Actual Start$/i) && new Date(start).getTime() < now) continue
    const code = (pick(r, /^Company 1$/i) ?? '').replace(/_CC$/, '')
    const kv = num(pick(r, /^Voltage$/i))
    const name = `${pick(r, /^Station$/i) ?? ''} ${(pick(r, /^Equipment Description$/i) ?? '').replace(/:\s*/, ' to ')}`.trim()
    by.set(`${name}|${start}`, { name, kind: kind.toUpperCase(), start, end: end ?? undefined, status, owner: COMPANY[code] ?? code, kv: Number.isFinite(kv) && kv > 0 ? kv : undefined })
  }
  return [...by.values()].sort((a, b) => (b.kv ?? 0) - (a.kv ?? 0) || (a.start ?? '').localeCompare(b.start ?? '')).slice(0, 400)
}
/** Seven-day wind (wphf) and solar (sphf) power forecasts: hours down, days across. */
export function parseIsoneRenewable(text: string): Point[] {
  const rows = text.split(/\r?\n/).map((l) => l.split(',').map((c) => c.replace(/"/g, '').trim())).filter((r) => r[0] === 'D')
  const head = rows.find((r) => r[1] === 'Date')
  if (!head) return []
  const out: Point[] = []
  for (const r of rows) {
    const he = Number(r[2])
    if (!he) continue
    for (let c = 3; c < head.length; c++) {
      const d = head[c]?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
      if (d && r[c]) out.push({ t: zoned(+d[3], +d[1], +d[2], he - 1, 0, NY), v: num(r[c]) })
    }
  }
  return clean(out, 200)
}

// ---------- PJM ----------
/** Data Viewer wind and solar displays: the forecast line. */
export function parsePjmViewerForecast(json: string): Point[] {
  const s = (JSON.parse(json) as { series?: { name: string; data: { x: number; y: number }[] }[] }).series?.find((x) => /forecast/i.test(x.name))
  return clean((s?.data ?? []).map((p) => ({ t: new Date(p.x).toISOString(), v: round(p.y, 0) })), 200)
}
/** PJM's public Emergency Procedures page: the messages in effect. An empty table is PJM saying there are none. */
export function parsePjmEmergency(html: string, at: string): GridStatus {
  const body = html.match(/tblPostings_data"[^>]*>([\s\S]*?)<\/tbody>/)?.[1]
  if (body === undefined) throw new Error('no postings table')
  if (/No records found/i.test(body)) return { level: 'normal', title: 'No emergency messages in effect', at }
  const rows = htmlRows(`<table>${body}</table>`).map((r) => r.join(' ').replace(/\s+/g, ' ').trim()).filter((r) => r.length > 8)
  if (!rows.length) throw new Error('unreadable postings')
  const rank = (s: string) => (/load shed|manual load dump|voltage reduction action|deploy all resources|load management reduction action|EEA ?[23]/i.test(s) ? 3 : /maximum (emergency )?generation|load management alert|voltage reduction (alert|warning)|primary reserve (alert|warning)|EEA ?1/i.test(s) ? 2 : /post contingency local|informational|high system voltage|geomagnetic/i.test(s) ? 0 : 1)
  const top = [...rows].sort((a, b) => rank(b) - rank(a))[0]
  const name = top.match(/[A-Z][A-Za-z()/ -]*(?:Alert|Warning|Action|Watch|Advisory|Reduction|Disturbance|Voltage)\b/)?.[0]?.trim()
  const n = rank(top)
  return { level: (['normal', 'watch', 'alert', 'emergency'] as const)[n], title: n ? (name ?? 'Emergency procedure in effect') : 'Local messages only', note: `${rows.length} message${rows.length === 1 ? '' : 's'} in effect${name ? `: ${name}` : ''}.`, at }
}
