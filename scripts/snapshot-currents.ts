// Currents' data snapshot: the grid operators' public data (load against the
// day-ahead and latest forecasts, hub prices, binding constraints, outages,
// operating conditions), FERC's filings, comment deadlines, rules and open
// meeting agenda from the Federal Register, stakeholder meeting calendars,
// nuclear units below full power and grid-straining weather.
// Writes src/data/currents.json. Run by the scheduled GitHub build every 5 minutes.
//   node scripts/snapshot-currents.ts
// Optional repository secrets (Settings > Secrets and variables > Actions):
//   EIA_API_KEY  optional: without it the same hourly EIA data (demand, forecasts, fuel mix, interchange)
//                is read from EIA's public Grid Monitor, which needs no key.
//   GRIDSTATUS_API_KEY  free from gridstatus.io (Settings > API): PJM's five-minute zone and hub prices,
//                day-ahead prices, load and fuel mix. Used in preference to PJM_API_KEY.
//   PJM_API_KEY  free from PJM's Data Miner 2 (accountmanager.pjm.com): PJM's five-minute load, hub prices,
//                binding constraints and generation outages. Without it PJM runs on EIA's hourly data
//                and NYISO's price at the PJM border.
// Every piece keeps its last good copy (.cache/currents-last.json) when a source is down.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'
import {
  CAISO_HUBS, EIA_BAS, EMPTY_CURRENTS, frQuery, frResults, ISOS, localDay, parseCaisoDemand, parseCaisoLmp, parseCaisoNomogram, htmlRows, parseCaisoMeetings, parseCalendarLinks, eia930Rows, parseNyisoPjmBorder, parseCombinedNotice, parseEia, parseErcotCondition, parseErcotDam,
  parseErcotOutages, parseErcotRtPrices, parseErcotSupplyDemand, parseGridWeather, parseIcs, parseIsoneCalendar, parseIsoneCondition, parseIsoneDaLmp, parseIsoneLoad, parseIsoneRtPrices, parseMisoConstraints, parseMisoDaLmp, parseMisoLoad,
  parseMisoRtPrices, parseNyisoConstraints, parseNyisoDaPrices, parseNyisoEvents, parseNyisoForecast, parseNyisoGenOutages, parseNyisoLoad, parseNyisoOutages, parseNyisoRtPrices, parseReactors, parseSppConstraints, parseSppMtlf, parseSppRtPrices,
  frParagraphs, keepTracks, placeAlerts, parseStaffAttendance, parseSunshine, PJM_HUBS, pjmItems, pjmT, round, zoned, type Constraint, type CurrentsData, type FercDoc, type Filing, type IsoId, type IsoSnapshot, type LoadSeries, type MixRow, type Point, type Meeting, type PriceRow, type PriceSeries, type GridStatus, type Reserves,
} from '../src/data/currents.ts'
import { parseCaisoReserves, parseCaisoRtConstraints, parseCaisoStatus, parseCaisoZones, parseErcotConstraints, parseErcotZones, parseIsoneOutages, parseIsoneRenewable, parseMisoRenewable, parseMisoZones, parsePjmEmergency, parsePjmViewerForecast, parseSppDaPrices, parseSppStatus, parseSppZones } from '../src/data/currents-feeds.ts'
import { csvShape, parseCaisoOutages, parseMisoOutages, parseSppOutages, type OutageRead, parseNyisoZonalForecast, parseNyisoZonalLoad, parseIsoneConstraints, parseIsoneZonalForecast, parseIsoneZonalLoad, PJM_VIEWER, PJM_VIEWER_AREAS, parsePjmViewerConstraints, parsePjmHomePrices, parsePjmViewerFuel, parsePjmViewerLmp, parsePjmViewerLoad, parsePjmViewerReserves, parsePjmViewerSnapshots, pjmViewerZone, capacityMargin, keepMix, GS_RESERVE_PRICES, GS_ZONE_LOAD, keepZones, parseGsCatalog, parseGsReservePrices, parseGsZones, parseGsConstraints, pickGsConstraints, type GsDataset, parseGsFuelMix, parseGsLmp, parseGsLoad, parseCaisoFuelMix, parseCaisoRenewables, parseEiaFuel, parseEiaInterchange, parseErcotFuelMix, parseErcotReserves, parseErcotWindSolar, parseIsoneFuelMix, parseIsoneMorning, parseMisoFuelMix, parseNyisoFuelMix, parsePjmFuelMix, parseSppFuelMix, parseSppResourceForecast } from '../src/data/currents-grid.ts'
import { leadPrices, parseCaisoReservePrices, parseErcotDayAheadReserves, parseErcotReservePrices, parseIsoneDayAheadReserves, parseIsoneRegulation, parseIsoneReserves, parseMisoDayAheadReserves, parseMisoReserves, parseNyisoReserves, parsePjmDayAheadReserves, parsePjmReserves, parseSppReserves, reserveBoard, SPP_EAST, thisHour, type AsPrice } from '../src/data/currents-reserves.ts'
import { footprints, parseZone, zoneIn, zoneUrl, type WxShapes, type WxZone } from '../src/data/currents-wx.ts'

const OUT = new URL('../src/data/currents.json', import.meta.url).pathname
const WX_OUT = new URL('../src/data/currents-wx.json', import.meta.url).pathname
const CACHE = new URL('../.cache/', import.meta.url).pathname
mkdirSync(CACHE, { recursive: true })
const cache = <T,>(name: string, fallback: T): T => {
  try {
    return JSON.parse(readFileSync(CACHE + name, 'utf8')) as T
  } catch {
    return fallback
  }
}
const keep = (name: string, v: unknown) => writeFileSync(CACHE + name, JSON.stringify(v))

const UA = 'Currents/0.1 (grid monitor; https://github.com/boxoJoe/knicks-tape)'
async function fetchOk(url: string, init: RequestInit = {}, ms = 25000) {
  const r = await fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: '*/*', ...(init.headers ?? {}) }, signal: AbortSignal.timeout(ms) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r
}
const get = async (url: string, init?: RequestInit, ms?: number) => (await fetchOk(url, init, ms)).text()
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const report: string[] = []
const prev: CurrentsData = { ...EMPTY_CURRENTS, ...cache<Partial<CurrentsData>>('currents-last.json', existsSync(OUT) ? (JSON.parse(readFileSync(OUT, 'utf8')) as CurrentsData) : {}) }
async function step<T>(name: string, fn: () => Promise<T>, fallback: T, emptyOk = false): Promise<T> {
  try {
    const v = await fn()
    const n = Array.isArray(v) ? v.length : v instanceof Map ? v.size : v && typeof v === 'object' ? Object.keys(v).length : 1
    if (!emptyOk && Array.isArray(v) && !v.length) throw new Error('empty')
    report.push(`ok   ${name.padEnd(30)} ${n}`)
    return v
  } catch (e) {
    report.push(`FAIL ${name.padEnd(30)} ${(e as Error).message.slice(0, 120)} (kept last copy)`)
    return fallback
  }
}
const now = new Date()
const iso = (d: Date) => d.toISOString()

// ---------- each grid operator ----------
const blank = (id: IsoId): IsoSnapshot => ({ id, prices: [], series: [], constraints: [], outages: [], outageTotals: [], events: [] })
const before = (id: IsoId): IsoSnapshot => ({ ...blank(id), ...(prev.isos[id] ?? {}) })
/** Fuel mix: this run's rows folded into the day and a half kept so far. */
const mixStep = async (p: IsoSnapshot, name: string, source: string, fn: () => Promise<MixRow[]>) => keepMix(p.mix, await step(name, fn, [] as MixRow[]), source, now.getTime())
/** True until a day of mix history is on file: then yesterday's file is read too, once. */
const needsYesterday = (p: IsoSnapshot) => !p.mix?.rows.length || new Date(p.mix.rows[0].t).getTime() > now.getTime() - 22 * 3600e3
const orNone = (x: Promise<MixRow[]>) => x.catch(() => [] as MixRow[])
const mergeLoad = (a?: LoadSeries, b?: Partial<LoadSeries>): LoadSeries | undefined => (b ? { actual: [], dayAhead: [], latest: [], unit: 'MW', ...(a ?? {}), ...b } : a)

// Generation outage postings change once a day; read them at the top of the hour, or whenever nothing is on file.
const outagesDue = (p: IsoSnapshot) => now.getUTCMinutes() < 12 || !p.outageSeries?.length
const takeOutages = (s: IsoSnapshot, got: OutageRead | null) => {
  if (!got) return
  s.outageTotals = got.totals
  s.outageSeries = got.series
}

// ---------- reserve prices ----------
/** Each operator's day-ahead reserve prices, hour by hour. The market clears once a day, so its file is read once a day. */
const asDay = cache<Partial<Record<IsoId, AsPrice[]>>>('currents-as-da.json', {})
async function dayAheadReserves(id: IsoId, name: string, read: () => Promise<AsPrice[]>): Promise<AsPrice[]> {
  const had = asDay[id] ?? []
  if (thisHour(had, now.getTime()).length) return had
  const got = await step(`${name} reserve prices (day-ahead)`, read, [] as AsPrice[])
  if (!thisHour(got, now.getTime()).length) return []
  asDay[id] = got
  keep('currents-as-da.json', asDay)
  return got
}
/** Put one operator's reserve prices on its snapshot: the headline figures and every product by region. */
function takeReserves(s: IsoSnapshot, rt: AsPrice[][], day: AsPrice[], opt: { area?: string; hour?: AsPrice[] } = {}) {
  const hour = opt.hour?.length ? opt.hour : thisHour(day, now.getTime())
  const live = rt.flatMap((feed) => leadPrices(feed, opt.area) ?? [])
  const da = leadPrices(hour, opt.area)
  if (live.length) s.reservePrices = { at: live[0].at, rows: live.flatMap((x) => x.rows) }
  else if (da) s.reservePrices = { ...da, dayAhead: true }
  const board = reserveBoard(rt, day, now.getTime(), opt.hour)
  if (board) s.reserveBoard = board
}

/**
 * Tomorrow's day-ahead prices, joined to today's once the operator has posted them (from late morning its time).
 * Read once: when the last copy already runs through tomorrow, that is used. Before the market clears there is
 * simply no file yet, so that is a note in the log and not a failure.
 */
async function withTomorrow(p: IsoSnapshot, da: PriceSeries[], tz: string, read: (d: ReturnType<typeof localDay>) => Promise<PriceSeries[]>): Promise<PriceSeries[]> {
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(now))
  const c = localDay(tz)
  const next = new Date(new Date(zoned(c.y, c.m, c.d, 12, 0, tz)).getTime() + 864e5)
  const d = localDay(tz, next)
  const from = zoned(d.y, d.m, d.d, 0, 0, tz)
  let more = (p.daTable ?? []).map((x) => ({ ...x, points: x.points.filter((q) => q.t >= from) })).filter((x) => x.points.length > 20)
  if (!more.length && hour >= 11) {
    try {
      more = (await read(d)).map((x) => ({ ...x, points: x.points.filter((q) => q.t >= from) })).filter((x) => x.points.length)
      report.push(`ok   ${`${p.id} day-ahead prices, tomorrow`.padEnd(30)} ${more.length}`)
    } catch (e) {
      report.push(`note ${p.id} day-ahead prices for tomorrow are not posted yet (${(e as Error).message.slice(0, 60)})`)
    }
  }
  return da.map((x) => ({ ...x, points: [...x.points.filter((q) => q.t < from), ...(more.find((m) => m.label === x.label)?.points ?? [])] }))
}
/** Today's day-ahead prices as last read, for a run in which the file does not answer. */
const lastDa = (p: IsoSnapshot) => (p.daTable?.length ? p.daTable : p.series.filter((x) => x.market === 'DA'))
/** Zone load read once an hour: true when that is due. */
const zonesDue = (p: IsoSnapshot) => now.getUTCMinutes() < 12 || !p.zones?.length
type Zones = Map<string, Point[]>
// ERCOT and MISO post load by zone the day after, so their last posted day is kept two days rather than one
const ZONE_HOURS: Partial<Record<IsoId, number>> = { ERCOT: 50, MISO: 50 }

async function miso(): Promise<IsoSnapshot> {
  const p = before('MISO')
  const s: IsoSnapshot = { ...p, missing: [] }
  const base = 'https://public-api.misoenergy.org/api'
  s.load = await step('MISO load + forecast', async () => parseMisoLoad(await get(`${base}/RealTimeTotalLoad`)), p.load)
  const rt = await step('MISO hub prices', async () => parseMisoRtPrices(await get(`${base}/MarketPricing/GetRealTimeFiveMinExPost/Current`)), [] as PriceRow[])
  // EST market day
  const e = new Date(now.getTime() - 5 * 3600e3)
  const [y, mo, d] = [e.getUTCFullYear(), e.getUTCMonth() + 1, e.getUTCDate()]
  const ymd = `${y}${String(mo).padStart(2, '0')}${String(d).padStart(2, '0')}`
  const daToday = await step('MISO day-ahead hub prices', async () => parseMisoDaLmp(await get(`https://docs.misoenergy.org/marketreports/${ymd}_da_exante_lmp.csv`), y, mo, d), lastDa(p))
  const da = await withTomorrow(p, daToday, 'Etc/GMT+5', async (n) => parseMisoDaLmp(await get(`https://docs.misoenergy.org/marketreports/${n.ymd}_da_exante_lmp.csv`), n.y, n.m, n.d))
  s.daTable = da
  s.prices = rt.length ? withDa(rt, da) : p.prices
  s.series = [...da, ...rtSeries(p.series, rt)]
  s.mix = await mixStep(p, 'MISO fuel mix', 'MISO', async () => [...(needsYesterday(p) ? await orNone(get(`${base}/FuelMix/Yesterday`).then(parseMisoFuelMix)) : []), ...(await orNone(get(`${base}/FuelMix/Today`).then(parseMisoFuelMix))), ...parseMisoFuelMix(await get(`${base}/FuelMix`))])
  // reserve prices for both markets, by reserve zone; the day's report adds the day-ahead market's other hours
  const as = await step('MISO reserve prices', async () => parseMisoReserves(await get(`${base}/MarketPricing/GetAncillaryServicesMcp`)), { rt: [], da: [] } as ReturnType<typeof parseMisoReserves>)
  const asDaMiso = await dayAheadReserves('MISO', 'MISO', async () => parseMisoDayAheadReserves(await get(`https://docs.misoenergy.org/marketreports/${ymd}_asm_exante_damcp.csv`)))
  takeReserves(s, [as.rt], asDaMiso, { hour: thisHour(as.da, now.getTime()) })
  if (outagesDue(p))
    takeOutages(s, await step('MISO generation outages', async () => {
      const yd = new Date(e.getTime() - 864e5)
      const old = `${yd.getUTCFullYear()}${String(yd.getUTCMonth() + 1).padStart(2, '0')}${String(yd.getUTCDate()).padStart(2, '0')}`
      // today's look-ahead is posted during the morning; until then yesterday's still covers today
      const text = await get(`https://docs.misoenergy.org/marketreports/${ymd}_sr_la_rg.csv`).catch(() => get(`https://docs.misoenergy.org/marketreports/${old}_sr_la_rg.csv`))
      return parseMisoOutages(text, now.getTime())
    }, null as OutageRead | null))
  s.windForecast = await step('MISO wind forecast', async () => parseMisoRenewable(await get(`${base}/WindSolar/getwindforecast`)), p.windForecast ?? [])
  s.solarForecast = await step('MISO solar forecast', async () => parseMisoRenewable(await get(`${base}/WindSolar/getSolarForecast`)), p.solarForecast ?? [])
  if (zonesDue(p)) {
    const z = await step('MISO load by zone', async () => {
      const file = async (day: string) => parseMisoZones(new Uint8Array(await (await fetchOk(`https://docs.misoenergy.org/marketreports/${day}_df_al.xls`)).arrayBuffer()))
      // a day's file is posted just after midnight; until then yesterday's still carries today's forecast
      const yd = new Date(e.getTime() - 864e5)
      return file(ymd).catch(() => file(iso(yd).slice(0, 10).replace(/-/g, '')))
    }, null as ReturnType<typeof parseMisoZones> | null)
    if (z) s.zones = keepZones(p.zones, z.actual, z.forecast, now.getTime(), ZONE_HOURS.MISO)
  }
  s.constraints = await step('MISO binding constraints', async () => parseMisoConstraints(await get(`${base}/BindingConstraints/RealTime`)), p.constraints, true)
  s.updatedAt = iso(now)
  return s
}

async function ercot(): Promise<IsoSnapshot> {
  const p = before('ERCOT')
  const s: IsoSnapshot = { ...p, missing: [] }
  const base = 'https://www.ercot.com/api/1/services/read/dashboards'
  s.load = await step('ERCOT demand + forecast', async () => parseErcotSupplyDemand(await get(`${base}/supply-demand.json`)), p.load)
  s.status = await step('ERCOT grid conditions', async () => parseErcotCondition(await get(`${base}/daily-prc.json`)), p.status)
  const rt = await step('ERCOT real-time prices', async () => parseErcotRtPrices(await get('https://www.ercot.com/content/cdr/html/hb_lz.html')), [] as PriceRow[])
  const { ymd } = localDay('America/Chicago')
  const dam = async (day: string) => parseErcotDam(await get(`https://www.ercot.com/content/cdr/html/${day}_dam_spp.html`))
  const daAll = await withTomorrow(p, await step('ERCOT day-ahead prices', () => dam(ymd), lastDa(p)), 'America/Chicago', (n) => dam(n.ymd))
  s.daTable = daAll
  const da = daAll.filter((x) => /^(Houston|North|South|West) hub$/.test(x.label))
  s.prices = rt.length ? withDa(rt, daAll) : p.prices
  s.series = [...da, ...rtSeries(p.series, rt.filter((r) => r.node.startsWith('HB_') && !/AVG/.test(r.node)))]
  s.mix = await mixStep(p, 'ERCOT fuel mix', 'ERCOT', async () => parseErcotFuelMix(await get(`${base}/fuel-mix.json`)))
  // ERCOT's public report list, newest first
  const ercotDocs = async (reportTypeId: number) => {
    const j = JSON.parse(await get(`https://www.ercot.com/misapp/servlets/IceDocListJsonWS?reportTypeId=${reportTypeId}`)) as { ListDocsByRptTypeRes?: { DocumentList?: { Document: { DocID: string; ConstructedName: string; PublishDate: string } }[] } }
    return (j.ListDocsByRptTypeRes?.DocumentList ?? []).map((d) => d.Document).filter((d) => /csv/i.test(d.ConstructedName)).sort((a, b) => b.PublishDate.localeCompare(a.PublishDate))
  }
  const ercotDoc = async (id: string) => {
    const buf = new Uint8Array(await (await fetchOk(`https://www.ercot.com/misdownload/servlets/mirDownload?doclookupId=${id}`, {}, 40000)).arrayBuffer())
    return buf[0] === 0x50 && buf[1] === 0x4b ? unzipFirst(buf) : new TextDecoder().decode(buf)
  }
  const asRt = await step('ERCOT reserve prices (real-time)', async () => {
    const doc = (await ercotDocs(24891))[0]
    if (!doc) throw new Error('no report listed')
    return parseErcotReservePrices(await ercotDoc(doc.DocID))
  }, [] as AsPrice[])
  const asDa = await dayAheadReserves('ERCOT', 'ERCOT', async () => {
    // the newest file is tomorrow's once the day-ahead market clears, so look in the two newest
    for (const doc of (await ercotDocs(12329)).slice(0, 2)) {
      const got = parseErcotDayAheadReserves(await ercotDoc(doc.DocID))
      if (thisHour(got, now.getTime()).length) return got
    }
    return []
  })
  takeReserves(s, [asRt], asDa)
  // binding constraints: every five-minute dispatch run's shadow prices, posted each hour
  s.constraints = await step('ERCOT binding constraints', async () => {
    const doc = (await ercotDocs(12302))[0]
    if (!doc) throw new Error('no report listed')
    return parseErcotConstraints(await ercotDoc(doc.DocID))
  }, p.constraints, true)
  delete s.constraintSource
  if (zonesDue(p)) {
    const read = async (id: number) => {
      const doc = (await ercotDocs(id))[0]
      if (!doc) throw new Error('no report listed')
      const z = parseErcotZones(await ercotDoc(doc.DocID))
      if (!z.size) throw new Error('empty')
      return z
    }
    const actual = await step('ERCOT load by weather zone', () => read(13101), null as Zones | null)
    const forecast = await step('ERCOT forecast by weather zone', () => read(12312), null as Zones | null)
    if (actual || forecast) s.zones = keepZones(p.zones, actual ?? undefined, forecast ?? undefined, now.getTime(), ZONE_HOURS.ERCOT)
  }
  s.reserves = await step('ERCOT reserves', async () => parseErcotReserves(await get(`${base}/daily-prc.json`)), p.reserves)
  const ws = await step('ERCOT wind + solar forecast', async () => parseErcotWindSolar(await get(`${base}/combine-wind-solar.json`)), { wind: p.windForecast ?? [], solar: p.solarForecast ?? [] })
  s.windForecast = ws.wind
  s.solarForecast = ws.solar
  const out = await step('ERCOT generation outages', async () => parseErcotOutages(await get(`${base}/generation-outages.json`)), { totals: p.outageTotals, series: p.outageSeries ?? [] })
  s.outageTotals = out.totals
  s.outageSeries = out.series
  s.updatedAt = iso(now)
  return s
}

async function spp(): Promise<IsoSnapshot> {
  const p = before('SPP')
  const s: IsoSnapshot = { ...p, missing: [] }
  const fb = 'https://portal.spp.org/file-browser-api/download'
  const rt = await step('SPP hub prices', async () => parseSppRtPrices(await get(`${fb}/rtbm-lmp-by-location?path=%2FRTBM-LMP-SL-latestInterval.csv`)), [] as PriceRow[])
  // day-ahead: one large file a day, so it is read only when the copy on file does not cover this hour
  const daFile = async (d: { y: number; m: number; ymd: string }) => {
    const got = parseSppDaPrices(await get(`${fb}/da-lmp-by-settlement-location?path=${encodeURIComponent(`/${d.y}/${String(d.m).padStart(2, '0')}/By_Day/DA-LMP-SL-${d.ymd}0100.csv`)}`, {}, 40000))
    if (!got.length) throw new Error('no hub rows')
    return got
  }
  const covered = p.daTable?.length && p.daTable.every((x) => x.points.some((q) => q.t <= iso(now) && q.t > iso(new Date(now.getTime() - 3600e3))))
  const daToday = covered ? p.daTable! : await step('SPP day-ahead hub prices', () => daFile(localDay('America/Chicago')), lastDa(p))
  const da = await withTomorrow(p, daToday, 'America/Chicago', daFile)
  s.daTable = da
  s.prices = rt.length ? withDa(rt, da) : p.prices
  s.series = [...da, ...rtSeries(p.series, rt)]
  s.status = await step('SPP grid conditions', async () => parseSppStatus(await get('https://www.spp.org/markets-operations/current-grid-conditions/'), iso(now)), p.status)
  // the newest mid-term forecast file (published hourly, Central time)
  let mtlf = ''
  s.load = await step(
    'SPP load + forecast',
    async () => {
      for (let back = 1; back <= 4; back++) {
        const t = new Date(now.getTime() - back * 3600e3)
        const c = localDay('America/Chicago', t)
        const h = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: '2-digit', hourCycle: 'h23' }).format(t)
        const path = `/${c.y}/${String(c.m).padStart(2, '0')}/${String(c.d).padStart(2, '0')}/OP-MTLF-${c.ymd}${h}00.csv`
        try {
          const text = await get(`${fb}/mtlf-vs-actual?path=${encodeURIComponent(path)}`)
          const load = parseSppMtlf(text)
          mtlf = text
          return load
        } catch {
          /* try the hour before */
        }
      }
      throw new Error('no forecast file in the last 4 hours')
    },
    p.load,
  )
  if (mtlf) {
    const z = await step('SPP load by balancing area', async () => parseSppZones(mtlf), null as ReturnType<typeof parseSppZones> | null)
    if (z) s.zones = keepZones(p.zones, z.actual, z.forecast, now.getTime())
  }
  s.mix = await mixStep(p, 'SPP fuel mix', 'SPP', async () => parseSppFuelMix(await get(`${fb}/generation-mix-historical?path=${encodeURIComponent('/SPP/GenMix2Hour_SPP.csv')}`)))
  const rf = await step(
    'SPP wind + solar forecast',
    async () => {
      for (let back = 1; back <= 4; back++) {
        const t = new Date(now.getTime() - back * 3600e3)
        const c = localDay('America/Chicago', t)
        const h = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: '2-digit', hourCycle: 'h23' }).format(t)
        const path = `/${c.y}/${String(c.m).padStart(2, '0')}/${String(c.d).padStart(2, '0')}/OP-MTRF-${c.ymd}${h}00.csv`
        try {
          return parseSppResourceForecast(await get(`${fb}/midterm-resource-forecast?path=${encodeURIComponent(path)}`))
        } catch {
          /* try the hour before */
        }
      }
      throw new Error('no forecast file in the last 4 hours')
    },
    { wind: p.windForecast ?? [], solar: p.solarForecast ?? [] },
  )
  // keep the forecast as first seen for each hour: later files overwrite only hours still ahead
  const firstSeen = (old: Point[] | undefined, fresh: Point[]) => {
    const cut = iso(new Date(now.getTime() - 30 * 3600e3))
    const m = new Map((old ?? []).filter((x) => x.t >= cut && x.t <= iso(now)).map((x) => [x.t, x.v]))
    for (const x of fresh) if (!m.has(x.t) || x.t > iso(now)) m.set(x.t, x.v)
    return [...m].map(([t, v]) => ({ t, v })).sort((a, b) => a.t.localeCompare(b.t))
  }
  // copies saved before SPP's load was split by area had its western area's forecast mixed in, so those are not carried over
  const sound = !!p.zones?.length
  s.windForecast = firstSeen(sound ? p.windForecast : [], rf.wind)
  s.solarForecast = firstSeen(sound ? p.solarForecast : [], rf.solar)
  const rtc = await step('SPP real-time constraints', async () => parseSppConstraints(await get(`${fb}/rtbm-binding-constraints?path=%2FRTBM-BC-latestInterval.csv`), 'RT'), p.constraints.filter((c) => c.market === 'RT'), true)
  const c = localDay('America/Chicago')
  const dac = await step('SPP day-ahead constraints', async () => parseSppConstraints(await get(`${fb}/da-binding-constraints?path=${encodeURIComponent(`/${c.y}/${String(c.m).padStart(2, '0')}/By_Day/DA-BC-${c.ymd}0100.csv`)}`), 'DA'), p.constraints.filter((x) => x.market === 'DA'), true)
  // one file for two balancing areas that do not share reserves: the headline is the eastern one, SPP's main footprint
  const asRt = await step('SPP reserve prices (real-time)', async () => parseSppReserves(await get(`${fb}/rtbm-mcp?path=%2FRTBM-MCP-latestInterval.csv`), 'RT'), [] as AsPrice[])
  const asDa = await dayAheadReserves('SPP', 'SPP', async () => parseSppReserves(await get(`${fb}/da-mcp?path=${encodeURIComponent(`/${c.y}/${String(c.m).padStart(2, '0')}/DA-MCP-${c.ymd}0100.csv`)}`), 'DA'))
  takeReserves(s, [asRt], asDa, { area: SPP_EAST })
  if (outagesDue(p))
    takeOutages(s, await step('SPP generation outages', async () => {
      const file = (d: { y: number; m: number; ymd: string }) => get(`${fb}/capacity-of-generation-on-outage?path=${encodeURIComponent(`/${d.y}/${String(d.m).padStart(2, '0')}/Capacity-Gen-Outage-${d.ymd}.csv`)}`)
      // posted at 8 a.m. Central; before that, yesterday's seven-day file still covers today
      const text = await file(c).catch(() => file(localDay('America/Chicago', new Date(now.getTime() - 864e5))))
      report.push(`note SPP outage file: ${csvShape(text)}`)
      return parseSppOutages(text, now.getTime())
    }, null as OutageRead | null))
  s.constraints = [...rtc, ...dac]
  s.updatedAt = iso(now)
  return s
}

async function caiso(): Promise<IsoSnapshot> {
  const p = before('CAISO')
  const s: IsoSnapshot = { ...p, missing: [] }
  const c = localDay('America/Los_Angeles')
  s.load = await step('CAISO demand + forecasts', async () => parseCaisoDemand(await get('https://www.caiso.com/outlook/current/demand.csv'), c.y, c.m, c.d), p.load)
  s.mix = await mixStep(p, 'CAISO fuel mix', 'CAISO', async () => {
    const yd = localDay('America/Los_Angeles', new Date(now.getTime() - 864e5))
    const old = needsYesterday(p) ? await orNone(get(`https://www.caiso.com/outlook/history/${yd.ymd}/fuelsource.csv`).then((t) => parseCaisoFuelMix(t, yd.y, yd.m, yd.d, zoned))) : []
    return [...old, ...parseCaisoFuelMix(await get('https://www.caiso.com/outlook/current/fuelsource.csv'), c.y, c.m, c.d, zoned)]
  })
  // OASIS: one request every few seconds, CSV inside a zip
  const dayStart = new Date(zoned(c.y, c.m, c.d, 0, 0, 'America/Los_Angeles'))
  const fmt = (d: Date) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}T${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}-0000`
  const oasis = async (q: string, from: Date, to: Date) => {
    const r = await fetchOk(`https://oasis.caiso.com/oasisapi/SingleZip?resultformat=6&${q}&startdatetime=${fmt(from)}&enddatetime=${fmt(to)}`, {}, 40000)
    const text = unzipFirst(new Uint8Array(await r.arrayBuffer()))
    await sleep(5500)
    return text
  }
  const nodes = Object.keys(CAISO_HUBS).join(',')
  const tomorrow = new Date(dayStart.getTime() + 864e5)
  // two days are asked for: tomorrow's hours are in the answer once that market has cleared
  const da = await step('CAISO day-ahead hub prices', async () => parseCaisoLmp(await oasis(`queryname=PRC_LMP&version=12&market_run_id=DAM&node=${nodes}`, dayStart, new Date(tomorrow.getTime() + 864e5)), 'DA'), lastDa(p))
  s.daTable = da
  const outlook = await step('CAISO grid status + reserves', async () => {
    const text = await get('https://www.caiso.com/outlook/current/stats.txt')
    return { status: parseCaisoStatus(text), reserves: parseCaisoReserves(text) }
  }, null as { status: GridStatus; reserves: Reserves | undefined } | null)
  s.status = outlook?.status ?? p.status
  if (outlook?.reserves) s.reserves = outlook.reserves
  // real-time ancillary service prices move slowly and OASIS is paced, so once an hour
  if (now.getUTCMinutes() < 12 || !p.reserveBoard) {
    const from = new Date(Math.floor((now.getTime() - 2 * 3600e3) / 900e3) * 900e3)
    const asRt = await step('CAISO reserve prices (real-time)', async () => parseCaisoReservePrices(await oasis('queryname=PRC_INTVL_AS&version=1&market_run_id=RTM&anc_type=ALL&anc_region=ALL', from, now)), [] as AsPrice[])
    const asDa = await dayAheadReserves('CAISO', 'CAISO', async () => parseCaisoReservePrices(await oasis('queryname=PRC_AS&version=12&market_run_id=DAM&anc_type=ALL&anc_region=ALL', dayStart, tomorrow)))
    takeReserves(s, [asRt], asDa)
  }
  if (outagesDue(p))
    takeOutages(s, await step('CAISO generation outages', async () => {
      // OASIS "Aggregated Generation Outages" (a report group): today and tomorrow, by trading hub and fuel category
      const r = await fetchOk(`https://oasis.caiso.com/oasisapi/GroupZip?resultformat=6&version=1&groupid=AGGR_OUTAGE_SCH_GRP&startdatetime=${fmt(dayStart)}&enddatetime=${fmt(new Date(dayStart.getTime() + 2 * 864e5))}`, {}, 40000)
      const text = unzipFirst(new Uint8Array(await r.arrayBuffer()))
      await sleep(5500)
      report.push(`note CAISO outage file: ${csvShape(text)}`)
      return parseCaisoOutages(text, now.getTime())
    }, null as OutageRead | null))
  const hourAgo = new Date(Math.floor((now.getTime() - 90 * 60e3) / 300e3) * 300e3)
  const rt = await step('CAISO real-time hub prices', async () => parseCaisoLmp(await oasis(`queryname=PRC_INTVL_LMP&version=3&market_run_id=RTM&node=${nodes}`, hourAgo, now), 'RT'), p.series.filter((x) => x.market === 'RT'))
  s.series = [...da, ...rt]
  const daAt = (label: string) => {
    const pts = da.find((x) => x.label === label)?.points ?? []
    return [...pts].reverse().find((pt) => pt.t <= iso(now))?.v
  }
  s.prices = rt.length ? rt.map((x) => ({ node: x.label, label: x.label, rt: x.points.at(-1)?.v, da: daAt(x.label), at: x.points.at(-1)?.t })) : p.prices
  const ren = await step('CAISO wind + solar forecast', async () => parseCaisoRenewables(await oasis('queryname=SLD_REN_FCST&version=1&market_run_id=DAM', dayStart, tomorrow)), { wind: p.windForecast ?? [], solar: p.solarForecast ?? [] })
  s.windForecast = ren.wind
  s.solarForecast = ren.solar
  const dac = await step('CAISO day-ahead constraints', async () => parseCaisoNomogram(await oasis('queryname=PRC_NOMOGRAM&version=1&market_run_id=DAM', dayStart, tomorrow)), p.constraints.filter((x) => x.market === 'DA'), true)
  const rtc = await step('CAISO real-time constraints', async () => {
    // flow limits, then ties to the neighbors; an interval with nothing binding is answered with an error, meaning none
    const none = (e: Error) => {
      if (/no data/i.test(e.message)) return ''
      throw e
    }
    const flows = await oasis('queryname=PRC_RTM_NOMOGRAM&version=1&market_run_id=RTM', hourAgo, now).catch(none)
    const ties = await oasis('queryname=PRC_RTM_FLOWGATE&version=1&market_run_id=RTM', hourAgo, now).catch(none)
    return [...parseCaisoRtConstraints(flows), ...parseCaisoRtConstraints(ties)]
  }, p.constraints.filter((x) => x.market === 'RT'), true)
  s.constraints = [...rtc, ...dac]
  if (zonesDue(p)) {
    const actual = await step('CAISO load by utility', async () => parseCaisoZones(await oasis('queryname=SLD_FCST&version=1&market_run_id=ACTUAL', new Date(dayStart.getTime() - 6 * 3600e3), now)), null as Zones | null)
    const forecast = await step('CAISO forecast by utility', async () => parseCaisoZones(await oasis('queryname=SLD_FCST&version=1&market_run_id=DAM', dayStart, new Date(tomorrow.getTime() + 864e5))), null as Zones | null)
    if (actual || forecast) s.zones = keepZones(p.zones, actual ?? undefined, forecast ?? undefined, now.getTime())
  }
  s.updatedAt = iso(now)
  return s
}

/** The one file inside an OASIS zip (OASIS answers errors with a zipped XML message). */
function unzipFirst(buf: Uint8Array): string {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  if (dv.getUint32(0, true) !== 0x04034b50) throw new Error(`not a zip: ${new TextDecoder().decode(buf.slice(0, 120)).replace(/\s+/g, ' ')}`)
  const method = dv.getUint16(8, true)
  let size = dv.getUint32(18, true)
  const start = 30 + dv.getUint16(26, true) + dv.getUint16(28, true)
  if (!size) {
    const eocd = buf.length - 22
    size = dv.getUint32(dv.getUint32(eocd + 16, true) + 20, true)
  }
  const data = buf.slice(start, start + size)
  const text = new TextDecoder().decode(method === 8 ? inflateRawSync(data) : data)
  if (/^\s*</.test(text) && /ERR_CODE|error/i.test(text)) throw new Error(text.match(/<m:ERR_DESC>([^<]+)/)?.[1] ?? 'OASIS error')
  return text
}

/** NYISO's newest zone price file; its PJM proxy row prices PJM's eastern border when PJM has no key. */
let nyisoRtCsv = ''
async function nyiso(): Promise<IsoSnapshot> {
  const p = before('NYISO')
  const s: IsoSnapshot = { ...p, missing: [] }
  const op = 'https://oasis-postings.prod.nysdi.com'
  const c = localDay('America/New_York')
  const day = `${c.y}/${String(c.m).padStart(2, '0')}/${String(c.d).padStart(2, '0')}`
  const rt = await step('NYISO zone prices', async () => parseNyisoRtPrices((nyisoRtCsv = await get(`${op}/RT_LBMP_ZONE/CSV/current.csv`))), [] as PriceRow[])
  const dam = async (d: { y: number; m: number; d: number; ymd: string }) => parseNyisoDaPrices(await get(`${op}/DAM_LBMP_ZONE/CSV/${d.y}/${String(d.m).padStart(2, '0')}/${String(d.d).padStart(2, '0')}/damlbmp_zone-${d.ymd}.csv`))
  const daAll = await withTomorrow(p, await step('NYISO day-ahead zone prices', () => dam(c), lastDa(p)), 'America/New_York', dam)
  s.daTable = daAll
  const da = daAll.filter((x) => ['New York City', 'Long Island', 'Capital', 'West', 'Hudson Valley'].includes(x.label))
  s.prices = rt.length ? withDa(rt, daAll) : p.prices
  s.series = [...da, ...rtSeries(p.series, rt.filter((r) => ['N.Y.C.', 'LONGIL', 'CAPITL', 'WEST', 'HUD VL'].includes(r.node.toUpperCase())))]
  let palCsv = ''
  let lfCsv = ''
  const actual = await step('NYISO load', async () => parseNyisoLoad((palCsv = await get(`${op}/RT_ACTUAL_LOAD/CSV/${day}/pal-${c.ymd}.csv`))), p.load?.actual ?? [])
  const latest = await step('NYISO load forecast', async () => parseNyisoForecast((lfCsv = await get(`${op}/ISO_LF/CSV/${day}/isolf-${c.ymd}.csv`))), p.load?.latest ?? [])
  // the forecast as published yesterday is today's day-ahead forecast
  const y = localDay('America/New_York', new Date(now.getTime() - 864e5))
  const yday = `${y.y}/${String(y.m).padStart(2, '0')}/${String(y.d).padStart(2, '0')}`
  const dayAhead = await step('NYISO day-ahead forecast', async () => parseNyisoForecast(await get(`${op}/ISO_LF/CSV/${yday}/isolf-${y.ymd}.csv`)), p.load?.dayAhead ?? [])
  s.load = mergeLoad(p.load, { actual, latest, dayAhead })
  // The same two files carry every zone; reserve prices come from NYISO's real-time ancillary price file. No key, no cap.
  const zl = palCsv ? await step('NYISO load by zone', async () => Object.fromEntries(parseNyisoZonalLoad(palCsv)), null as Record<string, { t: string; v: number }[]> | null, true) : null
  const zf = lfCsv ? await step('NYISO load forecast by zone', async () => Object.fromEntries(parseNyisoZonalForecast(lfCsv)), null as Record<string, { t: string; v: number }[]> | null, true) : null
  if (zl || zf) {
    const zones = keepZones(p.zones, zl ? new Map(Object.entries(zl)) : undefined, zf ? new Map(Object.entries(zf)) : undefined, now.getTime())
    if (zones.length) s.zones = zones
  }
  const asRt = await step('NYISO reserve prices (real-time)', async () => parseNyisoReserves(await get(`https://mis.nyiso.com/public/csv/rtasp/${c.ymd}rtasp.csv`), 'RT'), [] as AsPrice[])
  const asDa = await dayAheadReserves('NYISO', 'NYISO', async () => parseNyisoReserves(await get(`${op}/DAM_ASP/CSV/${day}/damasp-${c.ymd}.csv`), 'DA'))
  takeReserves(s, [asRt], asDa)
  s.mix = await mixStep(p, 'NYISO fuel mix', 'NYISO', async () => [...(needsYesterday(p) ? await orNone(get(`${op}/RT_FUEL_MIX/CSV/${yday}/rtfuelmix-${y.ymd}.csv`).then(parseNyisoFuelMix)) : []), ...parseNyisoFuelMix(await get(`${op}/RT_FUEL_MIX/CSV/${day}/rtfuelmix-${c.ymd}.csv`))])
  const rtc = await step('NYISO real-time constraints', async () => parseNyisoConstraints(await get(`${op}/LIMITING_CONSTRAINTS/CSV/current.csv`), 'RT'), p.constraints.filter((x) => x.market === 'RT'), true)
  const dac = await step('NYISO day-ahead constraints', async () => parseNyisoConstraints(await get(`${op}/DAM_LIMITING_CONSTRAINTS/CSV/${day}/DAMLimitingConstraints-${c.ymd}.csv`), 'DA'), p.constraints.filter((x) => x.market === 'DA'), true)
  s.constraints = [...rtc, ...dac]
  s.outages = await step('NYISO transmission outages', async () => parseNyisoOutages(await get('https://mis.nyiso.com/public/csv/os/outage-schedule.csv')), p.outages, true)
  const gen = await step('NYISO generation outage forecast', async () => parseNyisoGenOutages(await get(`${op}/GENERATION_MAINTENANCE_REPORT/CSV/gen_maint_report.csv`)), p.outageSeries?.[0]?.points ?? [])
  s.outageSeries = gen.length ? [{ label: 'Generation on maintenance (MW, forecast)', points: gen }] : p.outageSeries
  s.outageTotals = gen.length ? [{ label: 'Generation on maintenance today', total: gen.find((g) => g.t.slice(0, 10) >= iso(now).slice(0, 10))?.v ?? gen[0].v }] : p.outageTotals
  s.events = await step('NYISO real-time events', async () => parseNyisoEvents(await get(`${op}/REAL_TIME_EVENT/CSV/${day}/RealTimeEvents-${c.ymd}.csv`)), p.events, true)
  const emergency = s.events.find((e) => /emergency|major emergency|load relief|voltage reduction|shed/i.test(e.text) && now.getTime() - new Date(e.t).getTime() < 6 * 3600e3)
  s.status = emergency ? { level: 'emergency', title: 'Emergency procedures', note: emergency.text, at: emergency.t } : { level: 'normal', title: 'No emergency events posted', note: s.events[0] ? `Latest event: ${s.events[0].text}` : undefined, at: iso(now) }
  s.updatedAt = iso(now)
  return s
}

async function isone(): Promise<IsoSnapshot> {
  const p = before('ISONE')
  const s: IsoSnapshot = { ...p, missing: [] }
  // ISO Express hands its CSVs to a browser session: open a report page first, as a visitor would.
  const page = await fetchOk('https://www.iso-ne.com/isoexpress/web/reports/operations/-/tree/gen-fuel-mix').catch(() => null)
  const cookie = page ? page.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') : ''
  const H = { Cookie: cookie }
  const ws = (body: string) => get('https://www.iso-ne.com/ws/wsclient', { method: 'POST', headers: { ...H, 'Content-Type': 'application/x-www-form-urlencoded' }, body })
  s.status = await step('ISO-NE system conditions', async () => parseIsoneCondition(await ws('_nstmp_requestType=systemconditions&_nstmp_requestUrl=/powersystemconditions/current')), p.status)
  const morning = await step('ISO-NE morning report', async () => parseIsoneMorning(await ws('_nstmp_requestType=url&_nstmp_requestUrl=/morningreport/current')), null)
  if (morning) {
    s.reserves = morning.reserves
    s.outageTotals = morning.outages
  }
  const c = localDay('America/New_York')
  const md = `${String(c.m).padStart(2, '0')}/${String(c.d).padStart(2, '0')}/${c.y}`
  s.load = await step('ISO-NE load + forecasts', async () => parseIsoneLoad(await ws(`_nstmp_startDate=${md}&_nstmp_endDate=${md}&_nstmp_twodays=true&_nstmp_twodaysCheckbox=false&_nstmp_requestType=systemload&_nstmp_forecast=true&_nstmp_actual=true&_nstmp_cleared=true&_nstmp_priorDay=true&_nstmp_inclPumpLoad=true&_nstmp_inclBtmPv=true`)), p.load)
  const rt = await step('ISO-NE hub + zone prices', async () => parseIsoneRtPrices(await get('https://www.iso-ne.com/transform/csv/fiveminlmp/current?type=prelim', { headers: H })), [] as PriceRow[])
  const dam = async (d: string) => parseIsoneDaLmp(await get(`https://www.iso-ne.com/static-transform/csv/histRpts/da-lmp/WW_DALMP_ISO_${d}.csv`, { headers: H }))
  const daAll = await withTomorrow(p, await step('ISO-NE day-ahead prices', () => dam(c.ymd), lastDa(p)), 'America/New_York', (n) => dam(n.ymd))
  s.daTable = daAll
  const da = daAll.filter((x) => ['Internal hub', 'Connecticut', 'NE Mass/Boston', 'Maine'].includes(x.label))
  s.prices = rt.length ? withDa(rt, daAll) : p.prices
  s.series = [...da, ...rtSeries(p.series, rt.filter((r) => ['4000', '4004', '4008', '4001'].includes(r.node)))]
  s.mix = await mixStep(p, 'ISO-NE fuel mix', 'ISO-NE', async () => {
    const yd = localDay('America/New_York', new Date(now.getTime() - 864e5))
    const old = needsYesterday(p) ? await orNone(get(`https://www.iso-ne.com/transform/csv/genfuelmix?start=${yd.ymd}`, { headers: H }).then(parseIsoneFuelMix)) : []
    return [...old, ...parseIsoneFuelMix(await get(`https://www.iso-ne.com/transform/csv/genfuelmix?start=${c.ymd}`, { headers: H }))]
  })
  // Load by zone, reserve prices and binding constraints from ISO Express's own open files (no key, no monthly cap).
  const NE = 'https://www.iso-ne.com/transform/csv'
  const zl = await step('ISO-NE load by zone', async () => {
    const yd = localDay('America/New_York', new Date(now.getTime() - 864e5))
    const thin = !(p.zones ?? []).some((z) => z.actual.length > 12)
    const day = (d: string) => get(`${NE}/fiveminuteestimatedzonalload?start=${d}&end=${d}`, { headers: H }).then(parseIsoneZonalLoad)
    const m = new Map<string, { t: string; v: number }[]>()
    for (const part of [thin ? await day(yd.ymd).then((x) => [...x]).catch(() => []) : [], [...(await day(c.ymd))]]) for (const [k, v] of part) m.set(k, [...(m.get(k) ?? []), ...v])
    return Object.fromEntries(m)
  }, null as Record<string, { t: string; v: number }[]> | null, true)
  const zf = await step('ISO-NE load forecast by zone', async () => {
    // one file a day; tomorrow's carries the hours past midnight
    const tm = localDay('America/New_York', new Date(now.getTime() + 864e5))
    const day = (d: string) => get(`${NE}/reliabilityregionloadforecast?start=${d}`, { headers: H }).then(parseIsoneZonalForecast)
    const m = new Map<string, { t: string; v: number }[]>()
    for (const part of [[...(await day(c.ymd))], await day(tm.ymd).then((x) => [...x]).catch(() => [])]) for (const [k, v] of part) m.set(k, [...(m.get(k) ?? []), ...v.filter((x) => !(m.get(k) ?? []).some((y) => y.t === x.t))])
    return Object.fromEntries(m)
  }, null as Record<string, { t: string; v: number }[]> | null, true)
  if (zl || zf) {
    const zones = keepZones(p.zones, zl ? new Map(Object.entries(zl)) : undefined, zf ? new Map(Object.entries(zf)) : undefined, now.getTime())
    if (zones.length) s.zones = zones
  }
  const asRt = await step('ISO-NE reserve prices (real-time)', async () => parseIsoneReserves(await get(`${NE}/fiveminreserveprice?type=prelim&start=${c.ymd}&end=${c.ymd}`, { headers: H })), [] as AsPrice[])
  const asReg = await step('ISO-NE regulation price', async () => parseIsoneRegulation(await get(`${NE}/fiveminrcp?type=prelim&start=${c.ymd}&end=${c.ymd}`, { headers: H })), [] as AsPrice[])
  const asDa = await dayAheadReserves('ISONE', 'ISO-NE', async () => parseIsoneDayAheadReserves(await get(`${NE}/daasreservedata?start=${c.ymd}&end=${c.ymd}`, { headers: H })))
  takeReserves(s, [asRt, asReg], asDa)
  const bc = await step('ISO-NE binding constraints', async () => parseIsoneConstraints(await get(`${NE}/fiveminconstraints?type=prelim&start=${c.ymd}&end=${c.ymd}`, { headers: H }), now.getTime()), null as IsoSnapshot['constraints'] | null, true)
  if (bc) {
    s.constraints = bc
    s.constraintSource = 'ISO New England'
  }
  if (now.getUTCMinutes() < 12 || !p.outages.length) s.outages = await step('ISO-NE transmission outages', async () => parseIsoneOutages(await get(`${NE}/outages?outageType=short-term&start=${c.ymd}`, { headers: H }), now.getTime()), p.outages, true)
  if (now.getUTCMinutes() < 12 || !p.windForecast?.length || !p.solarForecast?.length) {
    // the week's forecast is posted during the morning; until then yesterday's carries today
    const yd = localDay('America/New_York', new Date(now.getTime() - 864e5))
    const week = async (kind: string) => {
      const day = async (d: string) => parseIsoneRenewable(await get(`${NE}/${kind}?start=${d}`, { headers: H }))
      const got = await day(c.ymd).catch(() => [] as Point[])
      return got.length ? got : day(yd.ymd)
    }
    s.windForecast = await step('ISO-NE wind forecast', () => week('wphf'), p.windForecast ?? [])
    s.solarForecast = await step('ISO-NE solar forecast', () => week('sphf'), p.solarForecast ?? [])
  }
  s.updatedAt = iso(now)
  return s
}

/**
 * PJM through Grid Status (api.gridstatus.io) with a free key: five-minute prices for every zone and hub,
 * day-ahead prices, load and fuel mix. The free plan allows 500,000 rows a month, so each run asks only
 * for the newest ten minutes and day-ahead is read only when the table on file runs short.
 */
// Grid Status limits calls per second and per minute. Calls are spaced from the end of the one before,
// and a "too many requests" answer is waited out (as long as the answer says, at most 20 s) and tried twice more.
const GS_KEY = process.env.GRIDSTATUS_API_KEY?.trim() ?? ''
let gsLast = 0
let gsLimited = false
let gsTurn: Promise<unknown> = Promise.resolve()
const gs = (path: string): Promise<string> => {
  const run = async () => {
    for (let tries = 0; ; tries++) {
      await sleep(Math.max(0, 2500 - (Date.now() - gsLast)))
      const r = await fetch(`https://api.gridstatus.io/v1/${path}`, { headers: { 'User-Agent': UA, Accept: 'application/json', 'x-api-key': GS_KEY }, signal: AbortSignal.timeout(25000) })
      const body = await r.text()
      gsLast = Date.now()
      if (r.ok) return body
      if (r.status === 429) gsLimited = true
      if (r.status !== 429 || tries >= 2) throw new Error(`HTTP ${r.status} ${body.replace(/\s+/g, ' ').slice(0, 160)}`)
      const wait = Number(r.headers.get('retry-after'))
      await sleep(Math.min(20, wait > 0 ? wait : 6 * (tries + 1)) * 1000)
    }
  }
  // one call at a time, whoever asks
  const mine = gsTurn.then(run, run)
  gsTurn = mine.catch(() => {})
  return mine
}

// The free plan allows 250 requests a calendar month (seen in /v1/api_usage), so Grid Status is asked for one thing only:
// the day-ahead price of every PJM zone and hub, once a day. Everything else PJM comes from its public Data Viewer.
// Set the repository variable GRIDSTATUS_RICH=1 on a paid plan to turn the every-run and hourly reads back on.
const GS_RICH = process.env.GRIDSTATUS_RICH === '1'
async function pjmGridStatusDayAhead(p: IsoSnapshot): Promise<PriceSeries[]> {
  let daAll = (p.daTable ?? []).filter((x) => x.points.length).map((x) => ({ ...x, label: PJM_HUBS[x.label] ?? x.label }))
  // on file and reaching six hours ahead for more than the Data Viewer's four places: nothing to ask
  const reach = daAll.length > 8 ? (daAll[0]?.points.at(-1)?.t ?? '') : ''
  const asked = cache<{ at?: string }>('currents-gs-da.json', {})
  if (reach >= iso(new Date(now.getTime() + 6 * 3600e3)) || (asked.at ?? '') > iso(new Date(now.getTime() - 3 * 3600e3))) return daAll
  keep('currents-gs-da.json', { at: iso(now) }) // asked: not again for three hours, whatever comes back
  const hour = new Date(Math.floor(now.getTime() / 3600e3) * 3600e3)
  const places = { filter_column: 'location_type', filter_value: 'HUB,ZONE', filter_operator: 'in', columns: 'interval_start_utc,location,location_type,lmp,congestion' }
  const rows = await step('PJM day-ahead zone + hub prices (Grid Status)', async () => parseGsLmp(await gs(`datasets/pjm_lmp_day_ahead_hourly/query?${new URLSearchParams({ start_time: iso(new Date(hour.getTime() - 2 * 3600e3)), end_time: iso(new Date(hour.getTime() + 34 * 3600e3)), return_format: 'json', limit: '2000', ...places })}`)), [])
  const fresh: PriceSeries[] = []
  for (const r of rows) {
    const l = PJM_HUBS[r.location] ?? (r.zone ? `${r.location} zone` : r.location)
    let ser = fresh.find((x) => x.label === l)
    if (!ser) fresh.push((ser = { label: l, market: 'DA', points: [] }))
    ser.points.push({ t: r.t, v: r.lmp })
  }
  if (fresh.length) daAll = fresh
  return daAll
}

/** PJM posts day-ahead reserve prices openly nowhere else: one more Grid Status request a day, never repeated within three hours. */
async function pjmDayAheadReserves(): Promise<AsPrice[]> {
  const had = asDay.PJM ?? []
  const asked = cache<{ at?: string }>('currents-gs-as.json', {})
  if (!GS_KEY || thisHour(had, now.getTime()).length || (asked.at ?? '') > iso(new Date(now.getTime() - 3 * 3600e3))) return had
  keep('currents-gs-as.json', { at: iso(now) })
  const c = localDay('America/New_York')
  const from = new Date(zoned(c.y, c.m, c.d, 0, 0, 'America/New_York'))
  return dayAheadReserves('PJM', 'PJM', async () => parsePjmDayAheadReserves(await gs(`datasets/pjm_as_market_results_dam/query?${new URLSearchParams({ start_time: iso(from), end_time: iso(new Date(from.getTime() + 24 * 3600e3)), columns: 'interval_start_utc,ancillary_service,locale,market_clearing_price', return_format: 'json', limit: '400' })}`)))
}

// ---------- PJM's public Data Viewer: no key, no allowance ----------
// The same small files PJM's own public displays load. Calls are spaced, and the per-area load is read once an hour.
let pjmViewerOk = false
/** The hubs PJM power is mostly traded at; these keep a five-minute history, every other place a 15-minute one. */
const PJM_TRADED = ['WESTERN HUB', 'AEP-DAYTON HUB', 'N ILLINOIS HUB', 'DOMINION HUB', 'EASTERN HUB']
type ViewerPrices = { prices: PriceRow[]; series: PriceSeries[]; daTable: PriceSeries[] }
async function pjmViewer(p: IsoSnapshot): Promise<{ s: IsoSnapshot; own?: ViewerPrices }> {
  const s: IsoSnapshot = { ...p }
  let last = 0
  const dv = async (path: string) => {
    await sleep(Math.max(0, 400 - (Date.now() - last)))
    try {
      return await get(`${PJM_VIEWER}/rest/public/data/${path}`, { headers: { Accept: 'application/json' } })
    } finally {
      last = Date.now()
    }
  }
  const cut = iso(new Date(now.getTime() - 26 * 3600e3))
  // load and forecasts for the whole footprint
  const load = await step('PJM load + forecasts (Data Viewer)', async () => {
    const l = parsePjmViewerLoad(await dv(`load?${new URLSearchParams({ area: 'PJM RTO', timeframe: 'HR24', timeframenext: 'HR36' })}`))
    if (!l.actual.length) throw new Error('empty')
    return l
  }, null as LoadSeries | null)
  if (load) s.load = { ...load, capacity: p.load?.capacity }
  // reserves held against the requirement
  const res = await step('PJM reserves (Data Viewer)', async () => parsePjmViewerReserves(await dv('opreserves'), iso(now)) ?? null, null as IsoSnapshot['reserves'] | null, true)
  if (res) s.reserves = res
  const asRt = await step('PJM reserve prices (Data Viewer)', async () => parsePjmReserves(await dv('mcp?timeframe=HR4')), [] as AsPrice[])
  takeReserves(s, [asRt], await pjmDayAheadReserves())
  s.windForecast = await step('PJM wind forecast', async () => parsePjmViewerForecast(await dv('wind')), p.windForecast ?? [])
  s.solarForecast = await step('PJM solar forecast', async () => parsePjmViewerForecast(await dv('solar')), p.solarForecast ?? [])
  s.status = await step('PJM emergency procedures', async () => parsePjmEmergency(await get('https://emergencyprocedures.pjm.com/ep/pages/dashboard.jsf'), iso(now)), p.status)
  // binding constraints: the page draws this table itself, so the page is opened and asked for its table the way a browser does
  const cons = await step('PJM binding constraints (Data Viewer)', async () => {
    const url = `${PJM_VIEWER}/pages/public/constraints.jsf`
    const page = await fetchOk(url)
    const cookie = (page.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ')
    const html = await page.text()
    const view = html.match(/name="javax\.faces\.ViewState"[^>]*value="([^"]+)"/)?.[1]
    if (!view) throw new Error('page has no form state')
    const body = new URLSearchParams({
      frmFilters: 'frmFilters',
      'frmFilters:selRange_input': 'HR4',
      'javax.faces.partial.ajax': 'true',
      'javax.faces.source': 'frmFilters:rcTableUpdate',
      'javax.faces.partial.execute': 'frmFilters',
      'javax.faces.partial.render': 'frmConstraintsTable:tblConstraints',
      'frmFilters:rcTableUpdate': 'frmFilters:rcTableUpdate',
      'javax.faces.ViewState': view,
      'primefaces.nonce': html.match(/PrimeFaces\.csp\.init\('([^']+)'\)/)?.[1] ?? '',
    })
    const xml = await get(url, { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'Faces-Request': 'partial/ajax', 'X-Requested-With': 'XMLHttpRequest' }, body })
    if (!/tblConstraints/.test(xml)) throw new Error('no table in the answer')
    return parsePjmViewerConstraints(xml, now.getTime())
  }, null as Constraint[] | null, true)
  if (cons) {
    s.constraints = cons
    s.constraintSource = 'PJM Data Viewer'
  }
  // load by area, once an hour: 24 small calls
  const newestZone = (p.zones ?? []).map((z) => z.actual.at(-1)?.t ?? '').sort().at(-1) ?? ''
  if (load && newestZone < iso(new Date(now.getTime() - 115 * 60e3))) {
    const zones = await step('PJM load by zone (Data Viewer)', async () => {
      const out = []
      for (const area of PJM_VIEWER_AREAS) {
        try {
          const z = pjmViewerZone(area, parsePjmViewerLoad(await dv(`load?${new URLSearchParams({ area, timeframe: 'HR24', timeframenext: 'HR36' })}`)))
          if (z.actual.length || z.forecast.length) out.push(z)
        } catch {
          /* that area next hour */
        }
      }
      return out
    }, [] as NonNullable<IsoSnapshot['zones']>)
    if (zones.length) s.zones = zones.map((z) => ({ ...z, actual: z.actual.filter((x) => x.t >= cut) })).sort((a, b) => a.name.localeCompare(b.name))
  }
  // generation by fuel, posted hourly
  const mixLast = p.mix?.rows.at(-1)?.t ?? ''
  if (mixLast < iso(new Date(now.getTime() - 50 * 60e3))) {
    const hour = new Date(Math.floor(now.getTime() / 3600e3) * 3600e3)
    const mixNew = await step('PJM fuel mix (Data Viewer)', async () => parsePjmViewerFuel(await dv('genbyfuel?renewable=false'), iso(hour)), [] as MixRow[], true)
    if (mixNew.length) s.mix = keepMix(p.mix, mixNew, 'PJM Data Viewer', now.getTime())
  }
  // prices: four places with real-time and day-ahead, then every other zone and hub from PJM's home page
  const lmp = await step('PJM prices (Data Viewer)', async () => {
    const l = parsePjmViewerLmp(await dv('lmp?lmpType=BOTH&timeframe=HR36'))
    if (!l.prices.length) throw new Error('empty')
    return l
  }, null as ReturnType<typeof parsePjmViewerLmp> | null)
  let own: ViewerPrices | undefined
  if (lmp) {
    const at = lmp.prices[0].at ?? iso(now)
    let more = await step('PJM zone + hub prices (pjm.com)', async () => parsePjmHomePrices(await get('https://www.pjm.com/', { headers: { Accept: 'text/html' } }), lmp.rt), [] as PriceRow[])
    // without it, the dashboard's snapshot tiles still give four more zones
    if (!more.length) more = await step('PJM price snapshots (Data Viewer)', async () => parsePjmViewerSnapshots(await get(`${PJM_VIEWER}/pages/public/dashboard.jsf`), at), [] as PriceRow[], true)
    // a list that could not be dated this time keeps its last prices, under their own time, for up to 20 minutes
    const recent = iso(new Date(now.getTime() - 20 * 60e3))
    more.push(...p.prices.filter((x) => Number.isFinite(x.rt) && x.at && x.at >= recent && !more.some((y) => y.node === x.node)).map(({ node, label, rt, at }) => ({ node, label, rt, at })))
    more = more.filter((x) => !lmp.prices.some((y) => y.node === x.node))
    const prices = [...lmp.prices, ...more]
    // the traded hubs lead, Western first; then the other hubs, the whole footprint and the zones
    const order = (r: PriceRow) => (PJM_TRADED.includes(r.node) ? PJM_TRADED.indexOf(r.node) : PJM_HUBS[r.node] ? 10 : r.node === 'PJM-RTO' ? 11 : 12)
    prices.sort((a, b) => order(a) - order(b) || a.node.localeCompare(b.node))
    const rt = lmp.rt.map((x) => ({ ...x, points: x.points.filter((q) => q.t >= cut) }))
    own = { prices, series: [...lmp.da, ...rt, ...rtSeries(p.series, more.filter((x) => PJM_TRADED.includes(x.node)))], daTable: lmp.da }
  }
  pjmViewerOk = !!(load && lmp)
  if (pjmViewerOk) s.updatedAt = iso(now)
  return { s, own }
}

async function pjm(): Promise<IsoSnapshot> {
  const p0 = before('PJM')
  // PJM's public displays come first: they need no key and have no allowance to run out.
  const { s: p, own } = await pjmViewer(p0)
  const viewerOnly = (): IsoSnapshot => (own ? { ...p, ...own, missing: [] } : { ...p, missing: ['PJM Data Viewer'] })
  const key = process.env.PJM_API_KEY?.trim()
  // Grid Status adds the day-ahead price of every zone and hub, once a day.
  if (own && !key) {
    const cut = iso(new Date(now.getTime() - 3 * 3600e3))
    const gsDa = process.env.GRIDSTATUS_API_KEY?.trim() ? (await pjmGridStatusDayAhead(p0)).map((x) => ({ ...x, points: x.points.filter((q) => q.t >= cut) })).filter((x) => x.points.length) : []
    // the fuller table wins for a place both have, since it runs through tomorrow
    const daTable = [...gsDa, ...own.daTable.filter((x) => !gsDa.some((y) => y.label === x.label))]
    const live = withDa(own.prices, daTable)
    const rest = withDa(daTable.filter((x) => !live.some((r) => r.label === x.label)).map((x) => ({ node: x.label, label: x.label })), daTable).filter((r) => Number.isFinite(r.da))
    const charted = own.series.filter((x) => x.market === 'RT').map((x) => x.label)
    return { ...p, prices: [...live, ...rest], series: [...daTable.filter((x) => charted.includes(x.label)), ...own.series.filter((x) => x.market === 'RT')], daTable, missing: [] }
  }
  if (!key) {
    report.push('note PJM: the Data Viewer did not answer, so load comes from EIA and the price from NYISO\'s PJM border')
    return viewerOnly()
  }
  const s: IsoSnapshot = { ...p, missing: [] }
  // PJM allows a non-member account six data connections a minute, so calls are paced to five.
  const calls: number[] = []
  const api = async (feed: string, params: Record<string, string>) => {
    const recent = calls.filter((t) => Date.now() - t < 61e3)
    if (recent.length >= 5) await sleep(61e3 - (Date.now() - recent[recent.length - 5]))
    calls.push(Date.now())
    return pjmItems(await get(`https://api.pjm.com/api/v1/${feed}?${new URLSearchParams({ rowCount: '5000', startRow: '1', ...params })}`, { headers: { 'Ocp-Apim-Subscription-Key': key } }))
  }
  // Hourly data (forecast, day-ahead prices, outages) is read once an hour; five-minute data every run.
  const hourly = now.getUTCMinutes() < 12 || !p.daTable?.length || !p.load?.latest.length
  const f = (d: Date) => `${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')}/${d.getUTCFullYear()} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
  const range = (from: Date, to: Date) => `${f(from)}to${f(to)}`
  const day0 = new Date(now.getTime() - 20 * 3600e3)
  const actual = await step('PJM load', async () => (await api('inst_load', { area: 'PJM RTO', datetime_beginning_utc: range(day0, now), fields: 'datetime_beginning_utc,instantaneous_load' })).map((r) => ({ t: pjmT(r.datetime_beginning_utc), v: Number(r.instantaneous_load) })), p.load?.actual ?? [])
  const latest = !hourly
    ? (p.load?.latest ?? [])
    : await step(
    'PJM load forecast',
    async () => {
      const rows = await api('load_frcstd_7_day', { forecast_area: 'RTO_COMBINED', forecast_datetime_beginning_utc: range(day0, new Date(now.getTime() + 36 * 3600e3)), fields: 'evaluated_at_datetime_utc,forecast_datetime_beginning_utc,forecast_load_mw' })
      const newest = rows.map((r) => String(r.evaluated_at_datetime_utc)).sort().at(-1)
      return rows.filter((r) => String(r.evaluated_at_datetime_utc) === newest).map((r) => ({ t: pjmT(r.forecast_datetime_beginning_utc), v: Number(r.forecast_load_mw) }))
    },
    p.load?.latest ?? [],
  )
  s.load = mergeLoad(p.load, { actual: actual.sort((a, b) => a.t.localeCompare(b.t)), latest: latest.sort((a, b) => a.t.localeCompare(b.t)) })
  const rtFor = (type: string) => api('rt_unverified_fivemin_lmps', { type, datetime_beginning_utc: range(new Date(now.getTime() - 40 * 60e3), now), fields: 'datetime_beginning_utc,pnode_name,total_lmp_rt,congestion_price_rt' })
  const rtRows = [...(await step('PJM hub prices', () => rtFor('HUB'), [])), ...(await step('PJM zone prices', () => rtFor('ZONE'), []))]
  const pjmLabel = (n: string) => PJM_HUBS[n] ?? `${n} zone`
  const newestRt = new Map<string, PriceRow>()
  for (const r of rtRows) {
    const n = String(r.pnode_name)
    const at = pjmT(r.datetime_beginning_utc)
    if ((newestRt.get(n)?.at ?? '') < at) newestRt.set(n, { node: n, label: pjmLabel(n), rt: Number(r.total_lmp_rt), congestion: Number(r.congestion_price_rt), at })
  }
  // Day-ahead for every hub and zone (kept in daTable for the price table); the five main hubs are charted.
  let daAll: PriceSeries[] = p.daTable ?? []
  if (hourly) {
    const daFor = (type: string) => api('da_hrl_lmps', { type, datetime_beginning_utc: range(new Date(now.getTime() - 12 * 3600e3), new Date(now.getTime() + 24 * 3600e3)), fields: 'datetime_beginning_utc,pnode_name,total_lmp_da' })
    const daRows = [...(await step('PJM day-ahead hub prices', () => daFor('HUB'), [])), ...(await step('PJM day-ahead zone prices', () => daFor('ZONE'), []))]
    const fresh: PriceSeries[] = []
    for (const r of daRows) {
      const label = pjmLabel(String(r.pnode_name))
      let ser = fresh.find((x) => x.label === label)
      if (!ser) fresh.push((ser = { label, market: 'DA', points: [] }))
      ser.points.push({ t: pjmT(r.datetime_beginning_utc), v: Number(r.total_lmp_da) })
    }
    fresh.forEach((x) => x.points.sort((a, b) => a.t.localeCompare(b.t)))
    if (fresh.length) daAll = fresh
  }
  s.daTable = daAll
  const charted = PJM_TRADED.map((n) => PJM_HUBS[n])
  const da = daAll.filter((x) => charted.includes(x.label))
  // hubs first, then the zones by name
  const rt = [...newestRt.values()].sort((a, b) => Number(!!PJM_HUBS[b.node]) - Number(!!PJM_HUBS[a.node]) || a.node.localeCompare(b.node))
  s.prices = rt.length ? withDa(rt, daAll) : p.prices
  s.series = [...(da.length ? da : p.series.filter((x) => x.market === 'DA')), ...rtSeries(p.series, rt.filter((r) => da.some((x) => x.label === r.label)))]
  s.constraints = await step(
    'PJM binding constraints',
    async () => {
      const rows = await api('rt_marginal_value', { datetime_beginning_utc: range(new Date(now.getTime() - 30 * 60e3), now), fields: 'datetime_beginning_utc,monitored_facility,contingency_facility,shadow_price' })
      const by = new Map<string, Constraint>()
      for (const r of rows) {
        const k = `${r.monitored_facility}|${r.contingency_facility}`
        const c = { name: String(r.monitored_facility), contingency: String(r.contingency_facility ?? '') || undefined, shadow: Number(r.shadow_price), market: 'RT' as const, at: pjmT(r.datetime_beginning_utc) }
        if (!by.has(k) || (by.get(k)!.at ?? '') < (c.at ?? '')) by.set(k, c)
      }
      return [...by.values()]
    },
    p.constraints,
    true,
  )
  s.mix = await mixStep(p, 'PJM fuel mix', 'PJM', async () => parsePjmFuelMix(await api('gen_by_fuel', { datetime_beginning_utc: range(new Date(now.getTime() - 3 * 3600e3), now), fields: 'datetime_beginning_utc,fuel_type,mw' })))
  const outs = !hourly && p.outageTotals.length ? [] : await step('PJM generation outages', async () => api('gen_outages_by_type', { forecast_execution_date_ept: range(new Date(now.getTime() - 3 * 864e5), now).replace(/ \d{2}:\d{2}/g, ''), fields: 'forecast_execution_date_ept,forecast_date,region,planned_outages_mw,maintenance_outages_mw,forced_outages_mw,total_outages_mw' }), [])
  if (outs.length) {
    const newest = outs.map((r) => String(r.forecast_execution_date_ept)).sort().at(-1)
    const rows = outs.filter((r) => String(r.forecast_execution_date_ept) === newest && /PJM RTO/i.test(String(r.region))).sort((a, b) => String(a.forecast_date).localeCompare(String(b.forecast_date)))
    if (rows[0]) {
      s.outageTotals = [{ label: 'Generation on outage today', planned: Number(rows[0].planned_outages_mw) + Number(rows[0].maintenance_outages_mw), unplanned: Number(rows[0].forced_outages_mw), total: Number(rows[0].total_outages_mw), at: pjmT(rows[0].forecast_date) }]
      s.outageSeries = [{ label: 'Generation on outage (MW, forecast)', points: rows.map((r) => ({ t: pjmT(r.forecast_date), v: Number(r.total_outages_mw) })) }]
    }
  }
  s.updatedAt = iso(now)
  return s
}

/** Current real-time rows with the day-ahead price for the same hour. */
function withDa(rt: PriceRow[], da: PriceSeries[]): PriceRow[] {
  const t = iso(now)
  return rt.map((r) => {
    const ser = da.find((x) => x.label === r.label)
    const pt = ser ? [...ser.points].reverse().find((p) => p.t <= t) : undefined
    return { ...r, da: pt?.v }
  })
}
/** Real-time prices build up a day of five-minute points across runs. */
function rtSeries(prevSeries: PriceSeries[], rt: PriceRow[]): PriceSeries[] {
  const cutoff = iso(new Date(now.getTime() - 26 * 3600e3))
  return rt
    .filter((r) => Number.isFinite(r.rt))
    .map((r) => {
      const old = prevSeries.find((x) => x.market === 'RT' && x.label === r.label)?.points ?? []
      const pts = [...old.filter((p) => p.t >= cutoff && p.t !== r.at), { t: r.at ?? iso(now), v: round(r.rt!, 2) }].sort((a, b) => a.t.localeCompare(b.t))
      return { label: r.label, market: 'RT' as const, points: pts }
    })
}

// ---------- run the operators side by side (each one's own requests stay in order) ----------
const [MISO, ERCOT, SPP, CAISO, NYISO, ISONE, PJM] = await Promise.all([miso(), ercot(), spp(), caiso(), nyiso(), isone(), pjm()].map((p) => p.catch((e) => (report.push(`FAIL operator ${(e as Error).message}`), null))))
const isos: CurrentsData['isos'] = { ...prev.isos }
for (const s of [MISO, ERCOT, SPP, CAISO, NYISO, ISONE, PJM]) if (s) isos[s.id] = s

// ---------- EIA: PJM and the utilities outside the markets ----------
const eiaKey = process.env.EIA_API_KEY?.trim()
const EIA_GRID = ['PJM', 'MISO', 'ERCO', 'SWPP', 'CISO', 'NYIS', 'ISNE']
/** One EIA hourly request: the keyed API when a key is set, else the Grid Monitor's public data, reshaped to match. */
async function eiaRows(kind: 'region' | 'fuel', bas: string[], types: string[], hours: number): Promise<string> {
  if (eiaKey) {
    const q = new URLSearchParams({ api_key: eiaKey, frequency: 'hourly', 'data[0]': 'value', start: new Date(now.getTime() - hours * 3600e3).toISOString().slice(0, 13), 'sort[0][column]': 'period', 'sort[0][direction]': 'desc', length: '5000' })
    for (const t of types) q.append('facets[type][]', t)
    for (const b of bas) q.append('facets[respondent][]', b)
    return get(`https://api.eia.gov/v2/electricity/rto/${kind === 'fuel' ? 'fuel-type-data' : 'region-data'}/data/?${q}`)
  }
  const f = (d: Date) => `${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}${d.getUTCFullYear()} ${String(d.getUTCHours()).padStart(2, '0')}:00:00`
  const parts = [...types.map((t, i) => `type[${i}]=${t}`), ...bas.map((b, i) => `respondent[${i}]=${b}`), `start=${encodeURIComponent(f(new Date(now.getTime() - hours * 3600e3)))}`, `end=${encodeURIComponent(f(new Date(now.getTime() + 30 * 3600e3)))}`, 'frequency=hourly', 'timezone=Eastern', 'limit=10000', 'offset=0']
  return eia930Rows(await get(`https://www.eia.gov/electricity/930-api/${kind === 'fuel' ? 'region_data_by_fuel_type' : 'region_data'}/series_data?${parts.join('&')}`))
}
const eia = await step('EIA demand + day-ahead forecasts', async () => parseEia(await eiaRows('region', EIA_BAS.map((b) => b.ba), ['D', 'DF'], 30)), prev.eia)
// Without a PJM key, EIA gives PJM's load and day-ahead forecast, and NYISO prices PJM's eastern border.
const eiaPjm = eia.find((e) => e.ba === 'PJM')
const pjmKeyless = !!isos.PJM?.missing?.length
if (eiaPjm && isos.PJM && (pjmKeyless || !isos.PJM.load?.actual.length)) isos.PJM = { ...isos.PJM, load: { actual: eiaPjm.demand, dayAhead: eiaPjm.forecast, latest: [], unit: 'MW' }, updatedAt: iso(now) }
else if (eiaPjm && isos.PJM?.load) isos.PJM = { ...isos.PJM, load: { ...isos.PJM.load, dayAhead: eiaPjm.forecast } }
if (isos.PJM && pjmKeyless && nyisoRtCsv) {
  const border = parseNyisoPjmBorder(nyisoRtCsv)
  if (border.length) isos.PJM = { ...isos.PJM, prices: border, series: rtSeries(isos.PJM.series, border) }
}

// EIA's hourly grid monitor: the same fuel mix and interchange series for every operator.
{
  const fuel = await step('EIA generation by fuel', async () => parseEiaFuel(await eiaRows('fuel', EIA_GRID, [], 36)), {} as ReturnType<typeof parseEiaFuel>)
  const ti = await step('EIA interchange', async () => parseEiaInterchange(await eiaRows('region', EIA_GRID, ['TI'], 36)), {} as ReturnType<typeof parseEiaInterchange>)
  for (const id of Object.keys(isos) as IsoId[]) {
    const s = isos[id]!
    // The operator's own five-minute mix wins; EIA fills the hours it lacks (and PJM without a key).
    const rows = fuel[id]
    if (rows?.length) {
      const have = new Set((s.mix?.rows ?? []).map((r) => r.t.slice(0, 13)))
      const add = rows.filter((r) => !have.has(r.t.slice(0, 13)))
      s.mix = keepMix(s.mix, add, s.mix?.rows.length ? `${s.mix.source.replace(/ \+ EIA$/, '')} + EIA` : 'EIA (hourly)', now.getTime())
    }
    if (ti[id]?.length) s.interchange = ti[id]
  }
}

// ---------- every priced place keeps a day of real-time history, so any one of them can be charted ----------
for (const id of Object.keys(isos) as IsoId[]) {
  const s = isos[id]!
  s.rtTable = keepTracks(prev.isos[id]?.rtTable, s.prices, s.series, now.getTime())
}

// ---------- Grid Status: binding constraints for the operators whose own feed gives none ----------
if (GS_KEY && GS_RICH) {
  type Cat = { at: string; sets: GsDataset[] }
  let cat = cache<Cat>('currents-gs-catalog.json', { at: '', sets: [] })
  if (!cat.sets.length || cat.at < iso(new Date(now.getTime() - 7 * 86400e3))) {
    const sets = await step('Grid Status catalog', async () => parseGsCatalog(await gs('datasets')), [] as GsDataset[])
    if (sets.length) {
      cat = { at: iso(now), sets }
      keep('currents-gs-catalog.json', cat)
      // what the catalog offers for the pieces not yet read from it, for the build log
      for (const d of sets.filter((x) => /^(pjm|ercot|miso|spp|caiso|nyiso|isone)_/.test(x.id) && /constraint|shadow|marginal|outage|load|reserve|_as_|ancillary|interface|transfer/.test(x.id)))
        report.push(`note Grid Status has ${d.id} [${d.freq ?? '?'}]: ${d.cols.join(',').slice(0, 260)}`)
    }
  }
  const seen = cache<Record<string, string>>('currents-gs-constraints.json', {})
  // MISO, SPP, CAISO and NYISO post their binding constraints openly; these three do not
  for (const id of ['PJM', 'ERCOT', 'ISONE'] as IsoId[]) {
    const s = isos[id]
    const pickSet = pickGsConstraints(cat.sets, id)
    if (!s || !pickSet || (id === 'PJM' && pjmViewerOk) || s.constraintSource === 'ISO New England' || id === 'ERCOT') continue
    // read once an hour: a binding limit rarely comes and goes faster, and every row counts against the plan
    if (seen[id] && seen[id] > iso(new Date(now.getTime() - 55 * 60e3)) && s.constraintSource) continue
    const rows = await step(`${id} binding constraints (Grid Status ${pickSet.id})`, async () => parseGsConstraints(await gs(`datasets/${pickSet.id}/query?${new URLSearchParams({ time: 'latest', return_format: 'json', limit: '30' })}`), pickSet.market), null as Constraint[] | null, true)
    if (rows) {
      s.constraints = rows
      s.constraintSource = 'Grid Status'
      seen[id] = iso(now)
    }
  }
  // zone load and reserve prices are read only here, so carry them over from the last run first
  for (const s of Object.values(isos)) {
    if (!s) continue
    s.zones ??= prev.isos[s.id]?.zones
    s.reservePrices ??= prev.isos[s.id]?.reservePrices
  }
  // Load by zone, hourly: the last day once, then only the hours since; the forecast ahead a few times a day.
  for (const id of Object.keys(GS_ZONE_LOAD) as IsoId[]) {
    const s = isos[id]
    const spec = GS_ZONE_LOAD[id]!
    if (!s || (id === 'PJM' && pjmViewerOk)) continue
    const hourAgo = iso(new Date(now.getTime() - 55 * 60e3))
    let actual: Map<string, Point[]> | undefined
    let forecast: Map<string, Point[]> | undefined
    if (!(seen[`za:${id}`] > hourAgo)) {
      const newest = (s.zones ?? []).map((z) => z.actual.at(-1)?.t ?? '').sort().at(-1)
      const from = new Date(Math.max(now.getTime() - 24 * 3600e3, newest ? new Date(newest).getTime() + 3600e3 : 0))
      if (spec.actual.latest || from.getTime() < now.getTime() - 50 * 60e3) {
        const ask: Record<string, string> = spec.actual.latest ? { time: 'latest', return_format: 'json', limit: '80' } : { start_time: iso(from), end_time: iso(now), return_format: 'json', limit: '600' }
        const got = await step(`${id} load by zone (Grid Status ${spec.actual.id})`, async () => Object.fromEntries(parseGsZones(await gs(`datasets/${spec.actual.id}/query?${new URLSearchParams(ask)}`), spec.actual, id)), null as Record<string, Point[]> | null, true)
        if (got) {
          actual = new Map(Object.entries(got))
          seen[`za:${id}`] = iso(now)
        }
      }
    }
    const reach = (s.zones ?? []).map((z) => z.forecast.at(-1)?.t ?? '').sort().at(-1) ?? ''
    if (spec.forecast && (!(seen[`zf:${id}`] > iso(new Date(now.getTime() - 8 * 3600e3))) || reach < iso(new Date(now.getTime() + 6 * 3600e3))) && !(seen[`zf:${id}`] > hourAgo)) {
      const hour = new Date(Math.floor(now.getTime() / 3600e3) * 3600e3)
      const got = await step(`${id} load forecast by zone (Grid Status ${spec.forecast.id})`, async () => Object.fromEntries(parseGsZones(await gs(`datasets/${spec.forecast!.id}/query?${new URLSearchParams({ start_time: iso(hour), end_time: iso(new Date(hour.getTime() + 30 * 3600e3)), publish_time: 'latest_report', return_format: 'json', limit: spec.forecast!.key ? '400' : '40' })}`), spec.forecast!, id)), null as Record<string, Point[]> | null, true)
      seen[`zf:${id}`] = iso(now) // asked: do not ask again within the hour, whatever came back
      if (got) forecast = new Map(Object.entries(got))
    }
    const zones = keepZones(s.zones, actual, forecast, now.getTime())
    if (zones.length) s.zones = zones
  }
  // Reserve clearing prices, newest interval, once an hour.
  for (const id of Object.keys(GS_RESERVE_PRICES) as IsoId[]) {
    const s = isos[id]
    const spec = GS_RESERVE_PRICES[id]!
    if (!s || (id === 'PJM' && pjmViewerOk) || seen[`rp:${id}`] > iso(new Date(now.getTime() - 55 * 60e3))) continue
    const got = await step(`${id} reserve prices (Grid Status ${spec.id})`, async () => parseGsReservePrices(await gs(`datasets/${spec.id}/query?${new URLSearchParams({ time: 'latest', return_format: 'json', limit: '60' })}`), id) ?? null, null as IsoSnapshot['reservePrices'] | null, true)
    seen[`rp:${id}`] = iso(now)
    if (got) s.reservePrices = got
  }
  keep('currents-gs-constraints.json', seen)
}
// Whatever fed them, readings that have aged out are dropped rather than shown as current.
for (const s of Object.values(isos)) {
  if (!s) continue
  // a reserve price read more than three hours ago is no longer "now"
  const old = iso(new Date(now.getTime() - 3 * 3600e3))
  if (s.reservePrices && s.reservePrices.at < old) delete s.reservePrices
  if (s.reserveBoard && [s.reserveBoard.rtAt, s.reserveBoard.daAt].every((t) => !t || t < old)) delete s.reserveBoard
  if (s.zones && s.id !== 'PJM') {
    const z = keepZones(s.zones, undefined, undefined, now.getTime(), ZONE_HOURS[s.id]).filter((x) => x.actual.length)
    if (z.length) s.zones = z
    else delete s.zones
  }
  // constraints that came from Grid Status are not refreshed without the paid plan's hourly reads
  if (s.constraintSource === 'Grid Status' && !GS_RICH) {
    s.constraints = []
    delete s.constraintSource
  }
}
// Once a day, or whenever a call was turned away, log the plan's allowance.
const usageAsked = cache<{ at?: string }>('currents-gs-usage.json', {})
if (GS_KEY && (gsLimited || (usageAsked.at ?? '') < iso(new Date(now.getTime() - 24 * 3600e3)))) {
  keep('currents-gs-usage.json', { at: iso(now) })
  try {
    const u = JSON.parse(await gs('api_usage')) as { plan_name?: string; limits?: Record<string, number>; current_period_usage?: Record<string, number>; current_usage_period_start?: string; current_usage_period_end?: string }
    const l = u.limits ?? {}
    report.push(`note Grid Status usage (${u.plan_name ?? 'plan'}): ${u.current_period_usage?.total_api_rows_returned ?? '?'} of ${l.api_rows_returned_limit ?? '?'} rows, ${u.current_period_usage?.total_requests ?? '?'} of ${l.api_requests_limit ?? '?'} requests in the period ${u.current_usage_period_start ?? '?'} to ${u.current_usage_period_end ?? '?'}; rate limits ${l.per_second_api_rate_limit ?? '?'}/s, ${l.per_minute_api_rate_limit ?? '?'}/min, ${l.per_hour_api_rate_limit ?? '?'}/h, ${l.api_rows_per_response_limit ?? '?'} rows a response`)
  } catch (e) {
    report.push(`note Grid Status usage: ${(e as Error).message.slice(0, 200)}`)
  }
}
for (const s of Object.values(isos)) {
  const cm = s ? capacityMargin(s) : undefined
  if (s && cm && (!s.reserves || s.reserves.label === cm.label)) s.reserves = cm
}

// ---------- nuclear units and weather ----------
const reactorsRaw = await step('NRC reactor status', async () => parseReactors(await get('https://www.nrc.gov/reading-rm/doc-collections/event-status/reactor-status/powerreactorstatusforlast365days.txt')), { date: prev.reactorDate ?? '', units: prev.reactors })
let alerts = await step('NWS grid weather alerts', async () => parseGridWeather(await get('https://api.weather.gov/alerts/active?status=actual&message_type=alert,update', { headers: { Accept: 'application/geo+json' } })), prev.alerts, true)

// The outlines of the zones under warning, for the weather map. A zone's shape hardly ever changes, so
// each is read once and kept; a storm that lights up hundreds at once is filled in over a few runs.
{
  const wanted = [...new Set(alerts.flatMap((a) => a.zones ?? []))]
  const shapes = cache<Record<string, WxZone & { read: number }>>('currents-wx-zones.json', {})
  const month = 30 * 864e5
  const old = (k: string) => !shapes[k] || now.getTime() - shapes[k].read > month
  const need = wanted.filter(old)
  const stopAt = Date.now() + 45e3
  let got = 0
  let miss = ''
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let k = need.shift(); k && Date.now() < stopAt; k = need.shift()) {
        try {
          const z = parseZone(await get(zoneUrl(k), { headers: { Accept: 'application/geo+json' } }, 10000))
          if (!z) throw new Error('no outline')
          shapes[k] = { ...z, read: now.getTime() }
          got++
        } catch (e) {
          miss = `${k}: ${(e as Error).message.slice(0, 60)}`
        }
      }
    }),
  )
  // zones not under warning for three months are dropped
  keep('currents-wx-zones.json', Object.fromEntries(Object.entries(shapes).filter(([k, z]) => wanted.includes(k) || now.getTime() - z.read < 3 * month)))
  const have = wanted.filter((k) => shapes[k])
  writeFileSync(WX_OUT, JSON.stringify({ updatedAt: iso(now), zones: Object.fromEntries(have.map((k) => [k, { name: shapes[k].name, rings: shapes[k].rings }])) } satisfies WxShapes))
  const prints = footprints(JSON.parse(readFileSync(new URL('../src/data/currents-geo.json', import.meta.url), 'utf8')))
  const at = new Map(have.map((k) => [k, zoneIn(shapes[k], prints)]))
  // the simplified footprints leave out small islands: a zone in none of them goes by its state
  alerts = placeAlerts(alerts, (z) => (at.get(z)?.length ? at.get(z)!.filter((id): id is IsoId => ISOS.some((i) => i.id === id)) : null))
  report.push(`${wanted.length && !have.length ? 'FAIL' : 'ok  '} ${'NWS warning outlines'.padEnd(30)} ${have.length} of ${wanted.length} zones, ${got} read this run${miss ? ` (last miss ${miss})` : ''}`)
}

// ---------- FERC in the Federal Register ----------
// Combined notices of filings: immutable once published, so each is read once and kept.
type NoticeCache = Record<string, Filing[]>
const noticeCache = cache<NoticeCache>('currents-notices.json', {})
const filings = await step(
  'FERC filings + comment dates',
  async () => {
    const docs = frResults(await get(frQuery('"Combined Notice of Filings"', 40)))
    let fresh = 0
    for (const d of docs.filter((x) => /combined notice of filings/i.test(x.title))) {
      if (noticeCache[d.document_number] || !d.raw_text_url || fresh >= 25) continue
      try {
        noticeCache[d.document_number] = parseCombinedNotice(await get(d.raw_text_url), d.html_url, d.publication_date)
        fresh++
      } catch {
        /* next run */
      }
    }
    keep('currents-notices.json', Object.fromEntries(Object.entries(noticeCache).sort((a, b) => (b[1][0]?.published ?? '').localeCompare(a[1][0]?.published ?? '')).slice(0, 120)))
    // Notices cached before page marks were dropped can still carry one in the docket number.
    const all = Object.values(noticeCache)
      .flat()
      .map((f) => ({ ...f, docket: f.docket.replace(/\.?\s*\[\[Page \d+\]\]/g, '') }))
    const cutoff = iso(new Date(now.getTime() - 45 * 864e5))
    return all.filter((f) => f.published >= cutoff.slice(0, 10)).sort((a, b) => (b.filed ?? '').localeCompare(a.filed ?? ''))
  },
  prev.filings,
)
const frRaw = new Map<string, string>()
const fercDocs = await step(
  'FERC rules, orders and notices',
  async () => {
    const [rules, props, notices] = await Promise.all([frQuery('', 15, 'RULE'), frQuery('', 15, 'PRORULE'), frQuery('', 60, 'NOTICE')].map(async (u) => frResults(await get(u))))
    for (const d of [...rules, ...props, ...notices]) if (d.raw_text_url) frRaw.set(d.document_number, d.raw_text_url)
    const docs: FercDoc[] = [...rules, ...props, ...notices]
      .filter((d) => !/combined notice of filings/i.test(d.title))
      .map((d) => ({ id: d.document_number, title: d.title, type: d.type, published: d.publication_date, url: d.html_url, dockets: (d.docket_ids ?? []).filter((x) => /^[A-Z]{2}\d{2}-\d+/.test(x)), abstract: d.abstract ?? undefined, commentsClose: d.comments_close_on ?? undefined, effective: d.effective_on ?? undefined }))
    return docs.sort((a, b) => b.published.localeCompare(a.published))
  },
  prev.ferc,
)
// The rules, proposed rules and notices with comment dates, in full: public-domain text, read once and kept.
const FR_TEXT = new URL('../src/data/currents-ferc-text.json', import.meta.url).pathname
{
  const texts = cache<Record<string, string[]>>('currents-frtext.json', existsSync(FR_TEXT) ? (JSON.parse(readFileSync(FR_TEXT, 'utf8')) as Record<string, string[]>) : {})
  const want = fercDocs.filter((d) => /rule/i.test(d.type) || d.commentsClose).slice(0, 40)
  const need = want.filter((d) => !texts[d.id] && frRaw.has(d.id)).slice(0, 8)
  let got = 0
  for (const d of need) {
    const body = await get(frRaw.get(d.id)!).then((t) => frParagraphs(t)).catch(() => [] as string[])
    if (body.length > 2) {
      texts[d.id] = body
      got++
    }
  }
  const kept = Object.fromEntries(want.filter((d) => texts[d.id]).map((d) => [d.id, texts[d.id]]))
  for (const d of fercDocs) d.text = !!kept[d.id] || undefined
  keep('currents-frtext.json', kept)
  writeFileSync(FR_TEXT, JSON.stringify(kept))
  report.push(`${need.length && !got ? 'FAIL' : 'ok  '} ${'FERC documents in full'.padEnd(30)} ${Object.keys(kept).length} on file, ${got} of ${need.length} read this run`)
}
const openMeeting = await step(
  'FERC open meeting agenda',
  async () => {
    const d = frResults(await get(frQuery('"Sunshine Act"', 5))).find((x) => /sunshine/i.test(x.title) && x.raw_text_url)
    if (!d) throw new Error('no notice')
    const m = parseSunshine(await get(d.raw_text_url!), d.html_url)
    if (!m) throw new Error('unreadable notice')
    return m
  },
  prev.openMeeting,
)

// ---------- stakeholder meetings ----------
const meetings: Meeting[] = []
const add = (list: Meeting[]) => meetings.push(...list)
add(await step('PJM meetings calendar', async () => parseIcs(await get('https://www.pjm.com/pjmfiles/calendar/PJM-Meetings.ics'), 'PJM', 'PJM calendar', 'America/New_York'), prev.meetings.filter((m) => m.source === 'PJM calendar')))
add(await step('ERCOT meetings calendar', async () => parseCalendarLinks(await get('https://www.ercot.com/calendar'), 'ERCOT', 'https://www.ercot.com'), prev.meetings.filter((m) => m.source === 'ERCOT calendar')))
// California ISO draws its full calendar in the browser; the meetings page carries the coming days as plain text.
add(
  await step(
    'CAISO meetings calendar',
    async () => {
      const html = await get('https://www.caiso.com/meetings-events/meetings')
      const list = [...parseCaisoMeetings(html), ...parseCalendarLinks(html, 'CAISO', 'https://www.caiso.com')]
      if (!list.length) throw new Error(`nothing read: ${html.length} bytes, ${(html.match(/\b\d{1,2}\/\d{1,2}\/20\d{2}\b/g) ?? []).length} dates, heading ${/Upcoming meetings/i.test(html) ? 'found' : 'missing'}`)
      // The page lists only the next few days, so meetings read on earlier runs stay until they pass.
      const kept = prev.meetings.filter((m) => m.source === 'CAISO calendar' && m.start > iso(now) && !/["<>]|^(canceled|cancelled|postponed|rescheduled):\s*$/i.test(m.title.trim()) && !list.some((n) => n.id === m.id))
      return [...list, ...kept]
    },
    prev.meetings.filter((m) => m.source === 'CAISO calendar'),
  ),
)
add(await step('SPP meetings calendar', async () => parseCalendarLinks(await get('https://www.spp.org/events/'), 'SPP', 'https://www.spp.org'), prev.meetings.filter((m) => m.source === 'SPP calendar')))
add(
  await step(
    'ISO-NE committee calendars',
    async () => {
      const pages = ['participants/participants-committee', 'markets/markets-committee', 'reliability/reliability-committee', 'transmission/transmission-committee', 'planning/planning-advisory']
      const out: Meeting[] = []
      for (const pg of pages) {
        try {
          out.push(...parseIsoneCalendar(await get(`https://www.iso-ne.com/committees/${pg}/calendar`)))
        } catch {
          /* next page */
        }
      }
      return out
    },
    prev.meetings.filter((m) => m.source === 'ISO-NE calendar'),
  ),
)
add(
  await step(
    'FERC staff attendance notices',
    async () => {
      const docs = frResults(await get(frQuery('"staff attendance" OR "Commission staff attendance" OR "staff may attend"', 25))).filter((d) => d.raw_text_url && /attend/i.test(d.title))
      const out: Meeting[] = []
      for (const d of docs.slice(0, 12)) {
        try {
          out.push(...parseStaffAttendance(await get(d.raw_text_url!), d.html_url))
        } catch {
          /* next */
        }
      }
      return out
    },
    prev.meetings.filter((m) => m.source === 'FERC staff attendance notice'),
  ),
)
if (openMeeting) meetings.push({ id: `ferc-open-${openMeeting.date.slice(0, 10)}`, org: 'FERC', title: 'FERC open meeting', start: openMeeting.date, url: openMeeting.url, source: 'FERC Sunshine Act notice' })
// upcoming (and the last day), no duplicates, soonest first
const horizonStart = iso(new Date(now.getTime() - 864e5))
const horizonEnd = iso(new Date(now.getTime() + 75 * 864e5))
const seen = new Set<string>()
const upcoming = meetings
  .filter((m) => m.start >= horizonStart && m.start <= horizonEnd)
  .filter((m) => {
    const k = `${m.org}|${m.start.slice(0, 10)}|${m.title.toLowerCase().replace(/[^a-z]/g, '').slice(0, 40)}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
  .sort((a, b) => a.start.localeCompare(b.start))
  .slice(0, 400)

const notes: string[] = []
if (!process.env.PJM_API_KEY && !process.env.GRIDSTATUS_API_KEY) notes.push('GRIDSTATUS_API_KEY')
if (!eiaKey && !eia.length) notes.push('EIA_API_KEY')
const data: CurrentsData = {
  updatedAt: iso(now),
  isos,
  filings: filings.slice(0, 900),
  ferc: fercDocs.slice(0, 120),
  openMeeting,
  meetings: upcoming.length ? upcoming : prev.meetings,
  reactors: reactorsRaw.units,
  reactorDate: reactorsRaw.date,
  alerts,
  eia,
  notes,
}
writeFileSync(OUT, JSON.stringify(data))
keep('currents-last.json', data)
console.log(report.join('\n'))
console.log(`\ncurrents: ${ISOS.filter((i) => data.isos[i.id]?.updatedAt === data.updatedAt).length}/7 operators refreshed, ${data.filings.length} filings, ${data.meetings.length} meetings, ${data.ferc.length} FERC documents (${(JSON.stringify(data).length / 1024).toFixed(0)} KB)`)
