// Reserve (ancillary service) clearing prices for all seven grids: every product, by reserve region, in real
// time and in the day-ahead market. Each reader turns one operator file into AsPrice rows; reserveBoard() lays
// them side by side and leadPrices() picks the headline figures. Used by scripts/snapshot-currents.ts.
//
// Where each comes from (all open, checked against live files 2026-12-24 unless noted):
//   PJM     Data Viewer "mcp" (RTO and Mid-Atlantic/Dominion). Day-ahead: only through Grid Status's free key.
//   MISO    public-api GetAncillaryServicesMcp (real-time and day-ahead, zones 1-8); asm_exante_damcp for the day
//   ERCOT   public reports 24891 (real-time, each dispatch run) and 12329 (day-ahead); one price for the whole grid
//   SPP     rtbm-mcp and da-mcp, two separate balancing areas in one file
//   CAISO   OASIS PRC_INTVL_AS and PRC_AS, six nested regions
//   NYISO   rtasp and damasp, eleven zones
//   ISO-NE  fiveminreserveprice (four reserve zones), fiveminrcp (regulation), daasreservedata (day-ahead)
import { est, gmt, NY, num, pick, round, table, usStamp, zoned, type ReserveBoard, type ReserveBoardRow, type ReservePrice } from './currents.ts'

/** One clearing price: the product, the reserve region it applies to and when its interval starts. */
export type AsPrice = { t: string; area: string; product: string; price: number }
const HOUR = 3600e3
const groupBy = <T,>(list: T[], key: (x: T) => string) => {
  const m = new Map<string, T[]>()
  for (const x of list) m.set(key(x), [...(m.get(key(x)) ?? []), x])
  return m
}
const back = (iso: string, ms: number) => new Date(new Date(iso).getTime() - ms).toISOString()
/** What an operator with a single reserve price for its whole footprint is filed under. */
export const WHOLE = 'Whole grid'

// ---------- PJM ----------
const PJM_MCP: Record<string, string> = { SR: 'Synchronized reserve', NSR: 'Non-synchronized reserve', SECR: 'Secondary (30-minute) reserve', RUC: 'Regulation up', RDC: 'Regulation down' }
const PJM_AREA = { RTO: 'PJM-wide', MAD: 'Mid-Atlantic/Dominion' }
/** The Data Viewer's market clearing price display, newest interval. A series left empty (no separate price) is skipped. */
export function parsePjmReserves(json: string): AsPrice[] {
  const d = JSON.parse(json) as { series?: { name?: string; data?: { x: number; y: number }[] }[] }
  const all: AsPrice[] = []
  for (const s of d.series ?? []) {
    const m = s.name?.match(/^(RTO|MAD)(.+)$/)
    const product = m && PJM_MCP[m[2]]
    const last = [...(s.data ?? [])].sort((a, b) => a.x - b.x).at(-1)
    if (!m || !product || !last || !Number.isFinite(last.y)) continue
    // regulation is bought for the whole footprint
    all.push({ t: new Date(last.x).toISOString(), area: PJM_AREA[m[1] as 'RTO' | 'MAD'], product, price: last.y })
  }
  const at = newest(all)
  return all.filter((r) => new Date(at).getTime() - new Date(r.t).getTime() <= 15 * 60e3).map((r) => ({ ...r, t: at }))
}
/** Grid Status "pjm_as_market_results_dam": hourly, one row per service and locale. */
export function parsePjmDayAheadReserves(json: string): AsPrice[] {
  const rows = (JSON.parse(json) as { data?: Record<string, unknown>[] }).data ?? []
  // the service comes as "PJM_RTO-Synchronized Reserve" or as PJM's own short code
  const product = (s: string) => (/non.?sync|\bNSR\b/i.test(s) ? PJM_MCP.NSR : /sync|\bSR\b/i.test(s) ? PJM_MCP.SR : /primary|\bPR\b/i.test(s) ? 'Primary reserve' : /second|thirty|30.?min/i.test(s) ? PJM_MCP.SECR : '')
  const out = rows.flatMap((r) => {
    const name = product(String(r.ancillary_service ?? ''))
    const locale = String(r.locale ?? '')
    const area = /MAD|mid.?atl/i.test(locale) ? PJM_AREA.MAD : /RTO/i.test(locale) ? PJM_AREA.RTO : ''
    const price = num(r.market_clearing_price as number)
    const t = new Date(String(r.interval_start_utc ?? ''))
    return name && area && Number.isFinite(price) && !Number.isNaN(t.getTime()) ? [{ t: t.toISOString(), area, product: name, price }] : []
  })
  if (rows.length && !out.length) throw new Error(`no known service in ${JSON.stringify(rows[0]).slice(0, 90)}`)
  return out
}

// ---------- MISO ----------
const MISO_COL: [RegExp, string][] = [[/^Gen ?Reg ?MCP$/i, 'Regulation'], [/^Gen ?Spin ?MCP$/i, 'Spinning'], [/^Gen ?Supp ?MCP$/i, 'Supplemental'], [/^STR ?MCP$/i, 'Short-term reserve'], [/^Rcp ?Up ?MCP$/i, 'Ramp up'], [/^Rcp ?Down ?MCP$/i, 'Ramp down']]
const misoProduct = (k: string) => MISO_COL.find(([re]) => re.test(k.trim()))?.[1]
type MisoZone = Record<string, string>
/** GetAncillaryServicesMcp: this five-minute interval's real-time prices and this hour's day-ahead ones, by reserve zone. Times are EST. */
export function parseMisoReserves(json: string): { rt: AsPrice[]; da: AsPrice[] } {
  const d = (JSON.parse(json) as { MCPData?: { MktDay?: string; RealTimeMCP?: { HourAndMin?: string; Zone?: MisoZone[] }; DayAheadMCP?: { HourEnding?: string; Zone?: MisoZone[] } } }).MCPData
  const day = d?.MktDay?.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/)
  if (!d || !day) throw new Error('no market day')
  const at = (h: number, mi: number) => est(+day[3], +day[1], +day[2], h, mi)
  const read = (zones: MisoZone[] | undefined, t: string) =>
    (zones ?? []).flatMap((z) =>
      Object.entries(z).flatMap(([k, v]) => {
        const product = misoProduct(k)
        const price = num(v)
        return product && Number.isFinite(price) ? [{ t, area: `Zone ${z.number}`, product, price }] : []
      }),
    )
  const hm = d.RealTimeMCP?.HourAndMin?.match(/^(\d{1,2}):(\d{2})$/)
  const he = Number(d.DayAheadMCP?.HourEnding)
  return { rt: hm ? read(d.RealTimeMCP?.Zone, at(+hm[1], +hm[2])) : [], da: he >= 1 && he <= 24 ? read(d.DayAheadMCP?.Zone, at(he - 1, 0)) : [] }
}
/** Market report asm_exante_damcp: every hour of the day-ahead market, one row per price node; a zone's nodes share its price. */
export function parseMisoDayAheadReserves(text: string): AsPrice[] {
  const day = text.match(/^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/m)
  const start = text.search(/Pnode\s*,\s*Zone\s*,\s*MCP Type/i)
  if (!day || start < 0) throw new Error('no zone table')
  const out: AsPrice[] = []
  const seen = new Set<string>()
  for (const r of table(text.slice(start))) {
    const product = misoProduct(pick(r, /MCP Type/i) ?? '')
    const zone = (pick(r, /^Zone$/i) ?? '').replace(/\D+/g, '')
    if (!product || !zone || seen.has(`${zone}|${product}`)) continue
    seen.add(`${zone}|${product}`)
    for (const [k, v] of Object.entries(r)) {
      const he = Number(k.match(/^HE\s*(\d{1,2})$/i)?.[1])
      const price = num(v)
      if (he >= 1 && Number.isFinite(price)) out.push({ t: est(+day[3], +day[1], +day[2], he - 1, 0), area: `Zone ${zone}`, product, price })
    }
  }
  return out
}

// ---------- ERCOT ----------
const ERCOT_AS: Record<string, string> = { REGUP: 'Regulation up', REGDN: 'Regulation down', RRS: 'Responsive reserve', ECRS: 'Contingency reserve', NSPIN: 'Non-spinning' }
const CT = 'America/Chicago'
/** Real-time clearing prices for capacity, one row per service, posted after each five-minute dispatch run. */
export function parseErcotReservePrices(text: string): AsPrice[] {
  return table(text).flatMap((r) => {
    const t = usStamp(pick(r, /^SCEDTimestamp$/i) ?? '', CT)
    const product = ERCOT_AS[(pick(r, /^ASType$/i) ?? '').trim().toUpperCase()]
    const price = num(pick(r, /^CappedMCPC$/i, /^MCPC$/i))
    return t && product && Number.isFinite(price) ? [{ t, area: WHOLE, product, price }] : []
  })
}
/** Day-ahead clearing prices for capacity: one row per hour ending and service. */
export function parseErcotDayAheadReserves(text: string): AsPrice[] {
  return table(text).flatMap((r) => {
    const d = (pick(r, /^Delivery ?Date$/i) ?? '').trim()
    const he = Number((pick(r, /^Hour ?Ending$/i) ?? '').split(':')[0])
    const t = he >= 1 ? usStamp(`${d} ${he - 1}:00`, CT) : null
    const product = ERCOT_AS[(pick(r, /^Ancillary ?Type$/i) ?? '').trim().toUpperCase()]
    const price = num(pick(r, /^MCPC$/i))
    return t && product && Number.isFinite(price) ? [{ t, area: WHOLE, product, price }] : []
  })
}

// ---------- SPP ----------
/** SPP runs two balancing areas in one file. They do not share reserves, so a price in one says nothing about the other. */
export const SPP_EAST = 'SPP (east)'
const SPP_WEST = 'SPP West'
const SPP_COL: [RegExp, string][] = [[/^Spin$/i, 'Spinning'], [/^Supp$/i, 'Supplemental'], [/^RegUP(Service)?$/i, 'Regulation up'], [/^RegDN(Service)?$/i, 'Regulation down'], [/^RampUP$/i, 'Ramp up'], [/^RampDN$/i, 'Ramp down'], [/^UncUP$/i, 'Uncertainty']]
/** rtbm-mcp (five-minute) and da-mcp (hourly): one row per reserve zone, plus a row for each balancing area as a whole. */
export function parseSppReserves(text: string, market: 'RT' | 'DA'): AsPrice[] {
  const out: AsPrice[] = []
  for (const r of table(text)) {
    const end = pick(r, /^GMTIntervalEnd$/i)
    const zone = (pick(r, /^Reserve ?Zone$/i) ?? '').trim()
    if (!end || !zone) continue
    // the area rows carry the area's code; numbered zones from 20 up are the western area's
    const area = zone === 'SPP' ? SPP_EAST : zone === 'SWPW' ? SPP_WEST : Number(zone) >= 20 ? `${SPP_WEST} zone ${zone}` : `${SPP_EAST} zone ${zone}`
    const t = back(gmt(end), market === 'RT' ? 300e3 : HOUR)
    for (const [re, product] of SPP_COL) {
      const price = num(pick(r, re))
      if (Number.isFinite(price)) out.push({ t, area, product, price })
    }
  }
  // a numbered zone is worth a line only where its price parts from its area's
  const whole = new Map(out.filter((r) => !/ zone /.test(r.area)).map((r) => [`${r.t}|${r.area}|${r.product}`, r.price]))
  const parted = new Set(out.filter((r) => / zone /.test(r.area) && Math.abs((whole.get(`${r.t}|${r.area.replace(/ zone .*/, '')}|${r.product}`) ?? Infinity) - r.price) > 0.005).map((r) => r.area))
  return out.filter((r) => !/ zone /.test(r.area) || parted.has(r.area))
}

// ---------- CAISO ----------
const CAISO_AS: Record<string, string> = { SR: 'Spinning', NR: 'Non-spinning', RU: 'Regulation up', RD: 'Regulation down' }
const CAISO_AREA: Record<string, string> = { AS_CAISO_EXP: 'California and its ties', AS_CAISO: 'California', AS_NP26_EXP: 'North and its ties', AS_NP26: 'North', AS_SP26_EXP: 'South and its ties', AS_SP26: 'South' }
/** OASIS PRC_AS (day-ahead, hourly) and PRC_INTVL_AS (real-time, fifteen-minute): a price per nested region. */
export function parseCaisoReservePrices(text: string): AsPrice[] {
  return table(text).flatMap((r) => {
    const start = pick(r, /^INTERVALSTARTTIME_GMT$/i, /START.*GMT/i) ?? ''
    const product = CAISO_AS[(pick(r, /^ANC_TYPE$/i) ?? '').trim().toUpperCase()]
    const region = (pick(r, /^ANC_REGION$/i) ?? '').trim()
    const price = num(pick(r, /^MW$/i, /PRC$/i, /PRICE/i))
    if (!start || !product || !Number.isFinite(price)) return []
    return [{ t: new Date(/[zZ]$|[+-]\d{2}:?\d{2}$/.test(start) ? start : `${start}Z`).toISOString(), area: CAISO_AREA[region] ?? region.replace(/^AS_/, ''), product, price }]
  })
}

// ---------- NYISO ----------
const NYISO_AS: [RegExp, string][] = [[/10 Min Spin/i, '10-minute spinning'], [/10 Min Non/i, '10-minute non-spinning'], [/30 Min/i, '30-minute'], [/Regulation Capacity/i, 'Regulation']]
const NYISO_AREA: Record<string, string> = { WEST: 'West', GENESE: 'Genesee', CENTRL: 'Central', NORTH: 'North', 'MHK VL': 'Mohawk Valley', CAPITL: 'Capital', 'HUD VL': 'Hudson Valley', MILLWD: 'Millwood', DUNWOD: 'Dunwoodie', 'N.Y.C.': 'New York City', LONGIL: 'Long Island' }
/** rtasp (five-minute, stamped at the interval's end) and damasp (hourly, stamped at its start): one row per zone. */
export function parseNyisoReserves(text: string, market: 'RT' | 'DA'): AsPrice[] {
  return table(text).flatMap((r) => {
    const stamp = usStamp(pick(r, /^Time Stamp/i) ?? '', NY)
    const name = (pick(r, /^Name$/i) ?? '').trim()
    if (!stamp || !name) return []
    const t = market === 'RT' ? back(stamp, 300e3) : stamp
    return NYISO_AS.flatMap(([re, product]) => {
      const price = num(pick(r, re))
      return Number.isFinite(price) ? [{ t, area: NYISO_AREA[name.toUpperCase()] ?? name, product, price }] : []
    })
  })
}

// ---------- ISO New England ----------
const isoneRows = (text: string) => text.split(/\r?\n/).filter((l) => /^"?D"?,/.test(l)).map((l) => l.split(',').slice(1).map((c) => c.trim().replace(/^"|"$/g, '').trim()))
const ISONE_AS = ['10-minute spinning', '10-minute', '30-minute']
const ISONE_AREA: Record<string, string> = { ROS: 'Rest of system', SWCT: 'Southwest Connecticut', CT: 'Connecticut', NEMABSTN: 'Boston' }
/** Five-minute reserve zone prices, preliminary: zone id, zone, time, three designations, three prices. */
export function parseIsoneReserves(text: string): AsPrice[] {
  return isoneRows(text).flatMap((r) => {
    const m = r[2]?.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})/)
    if (!m) return []
    const t = zoned(+m[1], +m[2], +m[3], +m[4], +m[5], NY)
    return ISONE_AS.flatMap((product, i) => {
      const price = num(r[6 + i])
      return Number.isFinite(price) ? [{ t, area: ISONE_AREA[r[1]] ?? r[1], product, price }] : []
    })
  })
}
/** Five-minute regulation capacity price, preliminary: time, service price, capacity price. */
export function parseIsoneRegulation(text: string): AsPrice[] {
  return isoneRows(text).flatMap((r) => {
    const t = usStamp(r[0] ?? '', NY)
    const price = num(r[2])
    return t && Number.isFinite(price) ? [{ t, area: WHOLE, product: 'Regulation', price }] : []
  })
}
/** Day-ahead ancillary services: date, hour ending, location, five quantities, then the three reserve prices and the energy reserve (FER) price. */
export function parseIsoneDayAheadReserves(text: string): AsPrice[] {
  const first = isoneRows(text)
  // on the two clock-change days hour labels shift, so hours are counted from midnight
  const day = first[0]?.[0]?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!day) return []
  const midnight = new Date(zoned(+day[3], +day[1], +day[2], 0, 0, NY)).getTime()
  return first.flatMap((r, i) =>
    [...ISONE_AS, 'Energy reserve'].flatMap((product, k) => {
      const price = num(r[8 + k])
      return Number.isFinite(price) ? [{ t: new Date(midnight + i * HOUR).toISOString(), area: WHOLE, product, price }] : []
    }),
  )
}

// ---------- one shape for all seven ----------
const newest = (rows: AsPrice[]) => rows.map((r) => r.t).sort().at(-1) ?? ''
/** The day-ahead rows for the hour under way. */
export const thisHour = (rows: AsPrice[], now: number) => rows.filter((r) => new Date(r.t).getTime() <= now && now < new Date(r.t).getTime() + HOUR)

/** Headline figures, newest interval: per product, the highest price across the regions (or within `area` only). */
export function leadPrices(all: AsPrice[], area?: string): { at: string; rows: ReservePrice[] } | undefined {
  const rows = area ? all.filter((r) => r.area === area) : all
  const at = newest(rows)
  if (!at) return undefined
  const by = groupBy(rows.filter((r) => r.t === at), (r) => r.product)
  return {
    at,
    rows: [...by].map(([product, list]) => {
      const top = list.reduce((a, b) => (b.price > a.price ? b : a))
      return { product, price: round(top.price, 2), zone: list.some((r) => Math.abs(r.price - top.price) > 0.005) ? top.area : undefined }
    }),
  }
}

/**
 * Every product by region: the newest real-time price, the day-ahead price for this hour and the day-ahead day's
 * high. A price for the whole grid stands beside each region the other market prices separately.
 * `rt` is each feed's rows; `day` is the day-ahead market's hours, `hour` its current hour where that has a feed of its own.
 */
export function reserveBoard(rt: AsPrice[][], day: AsPrice[], now: number, hour?: AsPrice[]): ReserveBoard | undefined {
  const live = rt.flatMap((feed) => feed.filter((r) => r.t === newest(feed)))
  const da = hour?.length ? hour : thisHour(day, now)
  if (!live.length && !da.length) return undefined
  const at = (rows: AsPrice[], product: string, area: string) => rows.find((r) => r.product === product && r.area === area) ?? rows.find((r) => r.product === product && r.area === WHOLE)
  const high = (product: string, area: string) => {
    const mine = day.filter((r) => r.product === product && r.area === area)
    const use = mine.length ? mine : day.filter((r) => r.product === product && r.area === WHOLE)
    return use.length ? round(Math.max(...use.map((r) => r.price)), 2) : undefined
  }
  const rows: ReserveBoardRow[] = []
  for (const [product, list] of groupBy([...live, ...da], (r) => r.product)) {
    const named = [...new Set(list.map((r) => r.area))]
    const areas = named.some((a) => a !== WHOLE) ? named.filter((a) => a !== WHOLE) : named
    for (const area of areas) {
      const [a, b] = [at(live, product, area), at(da, product, area)]
      rows.push({ product, area, rt: a && round(a.price, 2), da: b && round(b.price, 2), high: high(product, area) })
    }
  }
  return { rtAt: live.length ? newest(live) : undefined, daAt: da.length ? newest(da) : undefined, rows }
}

/** For display: a product's regions that share every price become one line. */
export function boardGroups(rows: ReserveBoardRow[]): { product: string; lines: (ReserveBoardRow & { areas: string[] })[] }[] {
  return [...groupBy(rows, (r) => r.product)].map(([product, list]) => ({
    product,
    lines: [...groupBy(list, (r) => `${r.rt}|${r.da}|${r.high}`).values()]
      .map((g) => ({ ...g[0], areas: g.map((r) => r.area) }))
      .sort((a, b) => (b.rt ?? b.da ?? 0) - (a.rt ?? a.da ?? 0)),
  }))
}
