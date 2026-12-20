// One app, two fan apps: Knicks Tape and UFCTape. Tapping the logo switches.
// Each brand has its own sources, beat accounts, data files and saved lists.
import { BLUESKY, SOURCES } from './data/sources'
import { UFC_BLUESKY, UFC_SOURCES } from './data/ufc-sources'
import type { Account, Source } from './data/types'

export type Brand = 'knicks' | 'ufc'

export interface BrandConfig {
  id: Brand
  name: string
  sources: Source[]
  accounts: Account[]
  /** Prefix for this brand's saved settings ('' keeps the Knicks keys as they were). */
  keys: string
  /** Files the scheduled GitHub build publishes next to the web app. */
  dataFile: string
  vaultFile: string
}

export const BRANDS: Record<Brand, BrandConfig> = {
  knicks: { id: 'knicks', name: 'Knicks Tape', sources: SOURCES, accounts: BLUESKY, keys: '', dataFile: 'data.json', vaultFile: 'full.enc.json' },
  ufc: { id: 'ufc', name: 'UFCTape', sources: UFC_SOURCES, accounts: UFC_BLUESKY, keys: 'ufc.', dataFile: 'ufc-data.json', vaultFile: 'ufc-full.enc.json' },
}

// Remember the last app synchronously on the web so the first paint is right.
const LS = 'kt.brand'
export function initialBrand(): Brand {
  try {
    if (location.search.includes('app=ufc')) return 'ufc'
    if (location.hash.startsWith('#ufc')) return 'ufc'
    return localStorage.getItem(LS) === 'ufc' ? 'ufc' : 'knicks'
  } catch {
    return 'knicks'
  }
}
export function rememberBrand(b: Brand) {
  try {
    localStorage.setItem(LS, b)
  } catch {
    /* private mode */
  }
  document.documentElement.dataset.brand = b
  document.title = BRANDS[b].name
}
