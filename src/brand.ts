// One app, several apps inside: Knicks Tape, The Register, Currents, GolfGrip, Royal Blue, The Pinstripe,
// UFCTape, The Strip, The Handle (every NBA team), Riptide (tides) and The Byte (technology). Tapping the logo switches.
// Each brand has its own sources, beat accounts, data files and saved lists.
import { BLUESKY, SOURCES } from './data/sources'
import { UFC_BLUESKY, UFC_SOURCES } from './data/ufc-sources'
import { GOLF_BLUESKY, GOLF_SOURCES } from './data/golf-sources'
import { NYY_BLUESKY, NYY_SOURCES } from './data/nyy-sources'
import { GIANTS_BLUESKY, GIANTS_SOURCES } from './data/giants-sources'
import { REGISTER_BLUESKY, REGISTER_SOURCES } from './data/register-sources'
import { STRIP_BLUESKY, STRIP_SOURCES } from './data/strip-sources'
import { CURRENTS_BLUESKY, CURRENTS_SOURCES } from './data/currents-sources'
import { SNAP_BLUESKY, SNAP_SOURCES } from './data/snap-sources'
import { NBA_BLUESKY, NBA_SOURCES } from './data/nba-sources'
import { BYTE_BLUESKY, BYTE_SOURCES } from './data/byte-sources'
import type { ReadOnRoute } from './lib/readOn'
import type { Account, Source } from './data/types'

export type Brand = 'knicks' | 'ufc' | 'golf' | 'nyy' | 'giants' | 'register' | 'strip' | 'currents' | 'snap' | 'nba' | 'riptide' | 'byte'

export interface BrandConfig {
  id: Brand
  name: string
  sources: Source[]
  accounts: Account[]
  /** Prefix for this brand's saved settings ('' keeps the Knicks keys as they were). */
  keys: string
  /** Files the scheduled GitHub build publishes next to the web app ('' = this app has no news feed). */
  dataFile: string
  vaultFile: string
  /** Older stories, loaded after the front file so the first screen paints sooner. */
  moreFile?: string
  /** Refresh once a day (when the New York date turns over) instead of every few minutes. */
  daily?: boolean
  /** Where "Read on" links go in this app until the reader makes a choice of their own in Settings (default: the publisher). */
  readOn?: ReadOnRoute
}

export const BRANDS: Record<Brand, BrandConfig> = {
  knicks: { id: 'knicks', name: 'Knicks Tape', sources: SOURCES, accounts: BLUESKY, keys: '', dataFile: 'data.json', vaultFile: 'full.enc.json', moreFile: 'more.json' },
  ufc: { id: 'ufc', name: 'UFCTape', sources: UFC_SOURCES, accounts: UFC_BLUESKY, keys: 'ufc.', dataFile: 'ufc-data.json', vaultFile: 'ufc-full.enc.json', moreFile: 'ufc-more.json' },
  golf: { id: 'golf', name: 'GolfGrip', sources: GOLF_SOURCES, accounts: GOLF_BLUESKY, keys: 'golf.', dataFile: 'golf-data.json', vaultFile: 'golf-full.enc.json', moreFile: 'golf-more.json' },
  giants: { id: 'giants', name: 'Royal Blue', sources: GIANTS_SOURCES, accounts: GIANTS_BLUESKY, keys: 'nyg.', dataFile: 'giants-data.json', vaultFile: 'giants-full.enc.json', moreFile: 'giants-more.json' },
  register: { id: 'register', name: 'The Register', sources: REGISTER_SOURCES, accounts: REGISTER_BLUESKY, keys: 'register.', dataFile: 'register-data.json', vaultFile: 'register-full.enc.json', moreFile: 'register-more.json' },
  currents: { id: 'currents', name: 'Currents', sources: CURRENTS_SOURCES, accounts: CURRENTS_BLUESKY, keys: 'cur.', dataFile: 'currents-data.json', vaultFile: 'currents-full.enc.json', moreFile: 'currents-more.json' },
  // Technology news. Its links go through Unwall from the start (Joe, 2026-12-25); Settings changes that.
  byte: { id: 'byte', name: 'The Byte', sources: BYTE_SOURCES, accounts: BYTE_BLUESKY, keys: 'byte.', dataFile: 'byte-data.json', vaultFile: 'byte-full.enc.json', moreFile: 'byte-more.json', readOn: 'unwall' },
  strip: { id: 'strip', name: 'The Strip', sources: STRIP_SOURCES, accounts: STRIP_BLUESKY, keys: 'strip.', dataFile: 'strip-data.json', vaultFile: 'strip-full.enc.json', daily: true },
  snap: { id: 'snap', name: 'The Snap', sources: SNAP_SOURCES, accounts: SNAP_BLUESKY, keys: 'snap.', dataFile: 'snap-data.json', vaultFile: 'snap-full.enc.json', moreFile: 'snap-more.json' },
  nba: { id: 'nba', name: 'The Handle', sources: NBA_SOURCES, accounts: NBA_BLUESKY, keys: 'nba.', dataFile: 'nba-data.json', vaultFile: 'nba-full.enc.json', moreFile: 'nba-more.json' },
  nyy: { id: 'nyy', name: 'The Pinstripe', sources: NYY_SOURCES, accounts: NYY_BLUESKY, keys: 'nyy.', dataFile: 'nyy-data.json', vaultFile: 'nyy-full.enc.json', moreFile: 'nyy-more.json' },
  // Tides, not news: no feeds and no reader. Its data comes straight from NOAA (data/riptide.ts).
  riptide: { id: 'riptide', name: 'Riptide', sources: [], accounts: [], keys: 'rip.', dataFile: '', vaultFile: '' },
}

// Remember the last app synchronously on the web so the first paint is right.
const LS = 'kt.brand'
export function initialBrand(): Brand {
  try {
    for (const b of ['ufc', 'golf', 'nyy', 'giants', 'register', 'strip', 'currents', 'snap', 'nba', 'riptide', 'byte'] as const) {
      if (location.search.includes(`app=${b}`)) return b
      if (location.hash.startsWith(`#${b}`)) return b
    }
    const saved = localStorage.getItem(LS)
    return saved === 'ufc' || saved === 'golf' || saved === 'nyy' || saved === 'giants' || saved === 'register' || saved === 'strip' || saved === 'currents' || saved === 'snap' || saved === 'nba' || saved === 'riptide' || saved === 'byte' ? saved : 'knicks'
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
