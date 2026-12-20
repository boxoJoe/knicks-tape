// One app, three fan apps: Knicks Tape, UFCTape and GolfGrip. Tapping the logo switches.
// Each brand has its own sources, beat accounts, data files and saved lists.
import { BLUESKY, SOURCES } from './data/sources'
import { UFC_BLUESKY, UFC_SOURCES } from './data/ufc-sources'
import { GOLF_BLUESKY, GOLF_SOURCES } from './data/golf-sources'
import { NYY_BLUESKY, NYY_SOURCES } from './data/nyy-sources'
import { GIANTS_BLUESKY, GIANTS_SOURCES } from './data/giants-sources'
import { REGISTER_BLUESKY, REGISTER_SOURCES } from './data/register-sources'
import type { Account, Source } from './data/types'

export type Brand = 'knicks' | 'ufc' | 'golf' | 'nyy' | 'giants' | 'register'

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
  /** Older stories, loaded after the front file so the first screen paints sooner. */
  moreFile?: string
}

export const BRANDS: Record<Brand, BrandConfig> = {
  knicks: { id: 'knicks', name: 'Knicks Tape', sources: SOURCES, accounts: BLUESKY, keys: '', dataFile: 'data.json', vaultFile: 'full.enc.json', moreFile: 'more.json' },
  ufc: { id: 'ufc', name: 'UFCTape', sources: UFC_SOURCES, accounts: UFC_BLUESKY, keys: 'ufc.', dataFile: 'ufc-data.json', vaultFile: 'ufc-full.enc.json', moreFile: 'ufc-more.json' },
  golf: { id: 'golf', name: 'GolfGrip', sources: GOLF_SOURCES, accounts: GOLF_BLUESKY, keys: 'golf.', dataFile: 'golf-data.json', vaultFile: 'golf-full.enc.json', moreFile: 'golf-more.json' },
  giants: { id: 'giants', name: 'Royal Blue', sources: GIANTS_SOURCES, accounts: GIANTS_BLUESKY, keys: 'nyg.', dataFile: 'giants-data.json', vaultFile: 'giants-full.enc.json', moreFile: 'giants-more.json' },
  register: { id: 'register', name: 'The Register', sources: REGISTER_SOURCES, accounts: REGISTER_BLUESKY, keys: 'register.', dataFile: 'register-data.json', vaultFile: 'register-full.enc.json', moreFile: 'register-more.json' },
  nyy: { id: 'nyy', name: 'The Pinstripe', sources: NYY_SOURCES, accounts: NYY_BLUESKY, keys: 'nyy.', dataFile: 'nyy-data.json', vaultFile: 'nyy-full.enc.json', moreFile: 'nyy-more.json' },
}

// Remember the last app synchronously on the web so the first paint is right.
const LS = 'kt.brand'
export function initialBrand(): Brand {
  try {
    for (const b of ['ufc', 'golf', 'nyy', 'giants', 'register'] as const) {
      if (location.search.includes(`app=${b}`)) return b
      if (location.hash.startsWith(`#${b}`)) return b
    }
    const saved = localStorage.getItem(LS)
    return saved === 'ufc' || saved === 'golf' || saved === 'nyy' || saved === 'giants' || saved === 'register' ? saved : 'knicks'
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
