// Loads the planning desk's files: regions and lists, the project list (about 430 KB over
// the wire, so only when a screen shows it) and the formula rate cases. Each is the
// website's published copy; nothing is shown until it arrives.
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { useEffect, useMemo, useState } from 'react'
import { EMPTY_BAAJA, type BaajaData, type LawText } from './baaja'
import { loadAtlas, withPlants, type Atlas, type Kind } from './currents-atlas'
import type { GridAsk } from './currents-search'
import { EMPTY_DOCS, type DocIndex } from './currents-docs'
import { EMPTY_LOADS, type LoadsData } from './currents-loads'
import { EMPTY_LOAD_TERMS, type LoadTerms } from './load-terms'
import { EMPTY_LOAD_DATES, liveCycles, type LoadDates } from './load-dates'
import { unpackFleet, type FleetFile, type FleetPlant, type MapFacts } from './currents-units'
import { CYCLES } from './planning-cycles'
import { EMPTY_RATES, type RatesData } from './currents-rates'
import { EMPTY_TARIFFS, type TariffsData } from './currents-tariffs'
import { EMPTY_PLANNING, type BuiltFile, unpackProjects, type PlacedProject, type PlanningData, type ProjectsFile } from './planning'

const SITE = 'https://boxojoe.github.io/knicks-tape/'
async function published<T>(name: string): Promise<T | null> {
  if (Capacitor.isNativePlatform()) {
    const r = await CapacitorHttp.get({ url: `${SITE}${name}?t=${Date.now()}`, responseType: 'json', connectTimeout: 10000, readTimeout: 30000 }).catch(() => null)
    if (!r || r.status >= 400) return null
    return (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as T
  }
  const r = await fetch(`${new URL('./', location.href)}${name}`, { cache: 'no-cache' }).catch(() => null)
  return r?.ok ? ((await r.json().catch(() => null)) as T | null) : null
}
/** A document the website keeps for the app, as bytes. */
export async function docFile(f: string): Promise<ArrayBuffer | null> {
  if (Capacitor.isNativePlatform()) {
    const r = await CapacitorHttp.get({ url: `${SITE}currents-docs/${f}`, responseType: 'arraybuffer', connectTimeout: 10000, readTimeout: 60000 }).catch(() => null)
    if (!r || r.status >= 400 || typeof r.data !== 'string') return null
    // the phone hands bytes over as base64
    return Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0)).buffer
  }
  const r = await fetch(`${new URL('./', location.href)}currents-docs/${f}`).catch(() => null)
  return r?.ok ? r.arrayBuffer() : null
}
/** One copy per visit, shared by every screen that asks and read again after half an hour. */
function shared<T>(load: () => Promise<T | null>) {
  let at = 0
  let had: T | null = null
  let going: Promise<T | null> | null = null
  return () => {
    if (had && Date.now() - at < 30 * 60e3) return Promise.resolve(had)
    going ??= load().then((r) => {
      going = null
      if (r) {
        had = r
        at = Date.now()
      }
      return had
    }, () => ((going = null), had))
    return going
  }
}
const planning = shared<PlanningData>(async () => (import.meta.env.DEV ? ((await import('./currents-planning.json')).default as unknown as PlanningData) : published<PlanningData>('currents-planning.json')))
const rates = shared<RatesData>(async () => (import.meta.env.DEV ? ((await import('./currents-rates.json')).default as unknown as RatesData) : published<RatesData>('currents-rates.json')))
const tariffs = shared<TariffsData>(async () => (import.meta.env.DEV ? ((await import('./currents-tariffs.json')).default as unknown as TariffsData) : published<TariffsData>('currents-tariffs.json')))
const loads = shared<LoadsData>(async () => (import.meta.env.DEV ? ((await import('./currents-loads.json')).default as unknown as LoadsData) : published<LoadsData>('currents-loads.json')))
const loadDates = shared<LoadDates>(async () => (import.meta.env.DEV ? ((await import('./currents-load-dates.json')).default as unknown as LoadDates) : published<LoadDates>('currents-load-dates.json')))
const loadTerms = shared<LoadTerms>(async () => (import.meta.env.DEV ? ((await import('./currents-load-terms.json')).default as unknown as LoadTerms) : published<LoadTerms>('currents-load-terms.json')))
const baaja = shared<BaajaData>(async () => (import.meta.env.DEV ? ((await import('./currents-baaja.json')).default as unknown as BaajaData) : published<BaajaData>('currents-baaja.json')))
// the law's text ships with the app and does not change
const law = shared<LawText>(async () => {
  const r = await fetch(`${new URL('./', location.href)}baaja/law.json`).catch(() => null)
  return r?.ok ? ((await r.json().catch(() => null)) as LawText | null) : null
})
const docs = shared<DocIndex>(async () => (import.meta.env.DEV ? ((await import('./currents-docs.json')).default as unknown as DocIndex) : published<DocIndex>('currents-docs.json')))
const projects = shared<{ at: string; list: PlacedProject[] }>(async () => {
  const f = import.meta.env.DEV ? ((await import('./currents-projects.json')).default as unknown as ProjectsFile) : await published<ProjectsFile>('currents-projects.json')
  return f?.rows?.length ? { at: f.updatedAt, list: unpackProjects(f) } : null
})
const built = shared<BuiltFile>(async () => (import.meta.env.DEV ? ((await import('./currents-built.json')).default as unknown as BuiltFile) : published<BuiltFile>('currents-built.json')))
const mapFacts = shared<MapFacts>(async () => (import.meta.env.DEV ? ((await import('./currents-mapfacts.json')).default as unknown as MapFacts) : published<MapFacts>('currents-mapfacts.json')))
/** The map's index with EIA's list filling its gaps; the index alone when that list does not load. */
export async function loadFullAtlas(): Promise<Atlas> {
  const [a, m] = await Promise.all([loadAtlas(), mapFacts().catch(() => null)])
  full ??= m?.more ? withPlants(a, m.more, m.numbers) : null
  return full ?? a
}
let full: Atlas | null = null
export interface Fleet { month: string; url: string; plants: FleetPlant[]; byId: Map<string, FleetPlant>; output: Record<string, Record<string, number>> }
const fleet = shared<Fleet>(async () => {
  const f = import.meta.env.DEV ? ((await import('./currents-fleet.json')).default as unknown as FleetFile) : await published<FleetFile>('currents-fleet.json')
  if (!f?.plants?.length) return null
  const plants = unpackFleet(f)
  return { month: f.month, url: f.url, plants, byId: new Map(plants.map((p) => [p.id, p])), output: f.output ?? {} }
})

function useShared<T>(get: () => Promise<T | null>, on = true): { data: T | null; failed: boolean } {
  const [s, set] = useState<{ data: T | null; failed: boolean }>({ data: null, failed: false })
  useEffect(() => {
    if (!on) return
    let alive = true
    get().then((data) => alive && set({ data, failed: !data }))
    return () => {
      alive = false
    }
  }, [get, on])
  return s
}
/** Finished transmission work, by the substations it was placed at. */
export const useBuilt = (on = true) => useShared(built, on)
export const useMapFacts = (on = true) => useShared(mapFacts, on)
/** EIA's list of every generating unit (about 1.2 MB over the wire, so only when a card or layer needs it). */
export const useFleet = (on = true) => useShared(fleet, on)
export const usePlanning = () => useShared(planning).data ?? EMPTY_PLANNING
export const useRates = () => useShared(rates).data ?? EMPTY_RATES
/** Transmission rates by utility and region, `failed` when the file could not be read. */
export const useTariffs = () => useShared(tariffs)
export const NO_TARIFFS = EMPTY_TARIFFS
export const useLoads = () => useShared(loads).data ?? EMPTY_LOADS
export const useLoadDates = () => useShared(loadDates).data ?? EMPTY_LOAD_DATES
/** Which glossary terms each open filing uses. */
export const useLoadTerms = () => useShared(loadTerms).data ?? EMPTY_LOAD_TERMS
/** News and FERC papers about each part of BAAJA. */
export const useBaaja = () => useShared(baaja).data ?? EMPTY_BAAJA
/** The words of the law, asked for when a date is opened. */
export const useLawText = () => useShared(law)
export const useDocs = () => useShared(docs).data ?? EMPTY_DOCS
/** Every region's planning cycle, with the ERCOT dates that are re-read from its newest schedule. */
export function useCycles() {
  const dates = useLoadDates()
  return useMemo(() => liveCycles(CYCLES, dates), [dates])
}
export const useProjects = (on = true) => useShared(projects, on)

// ---------- one screen handing another a place to start ----------
export type PlanView = 'regions' | 'projects' | 'rates' | 'news'
/** Set just before going to another screen, and read once when it opens. */
export const handoff: {
  view?: PlanView
  region?: string
  docket?: string
  /** a utility's transmission rate, with `region` */
  rate?: string
  project?: PlacedProject
  /** a planned project by name, for the list */
  find?: string
  /** a region's card on the planning desk, with its filings open */
  card?: { region: string; cases?: boolean }
  grid?: GridAsk
  /** a docket for the FERC tab to gather */
  ferc?: string
  /** a track or a docket on the Large Loads tab */
  load?: { item: string } | { docket: string }
  /** a date to pick on the BAAJA pane */
  baaja?: string
  meeting?: string
  facility?: { kind: Kind; osm: string; name: string }
  reactor?: string
} = {}
