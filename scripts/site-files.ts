// The data files each app publishes on the website, and where the build keeps them.
// Shared by restore-last.ts (start of a build) and build-web.ts (end of a build).
//   site:  the file's name on the website (https://<owner>.github.io/<repo>/<site>)
//   local: where the build reads and writes it, relative to the repo root
//   seed:  the website can stand in for the local copy before the data steps run
//          (only files the steps read back as "the last copy"; the rest are rebuilt each run)
//   optional: may be missing (a step that has nothing to say for it writes no file)
export interface SiteFile { site: string; local: string; seed?: boolean; optional?: boolean }

export const SITE_FILES: SiteFile[] = [
  // Knicks Tape
  { site: 'data.json', local: 'src/data/snapshot.json', seed: true },
  { site: 'sports.json', local: 'src/data/sports.json', seed: true },
  { site: 'more.json', local: 'src/data/more.json', optional: true },
  { site: 'full.enc.json', local: 'full.enc.json', optional: true },
  // UFCTape
  { site: 'ufc-data.json', local: 'src/data/ufc-snapshot.json', seed: true },
  { site: 'ufc.json', local: 'src/data/ufc.json', seed: true },
  { site: 'ufc-more.json', local: 'src/data/ufc-more.json', optional: true },
  { site: 'ufc-full.enc.json', local: 'ufc-full.enc.json', optional: true },
  // GolfGrip
  { site: 'golf-data.json', local: 'src/data/golf-snapshot.json', seed: true },
  { site: 'golf.json', local: 'src/data/golf.json', seed: true },
  { site: 'golf-more.json', local: 'src/data/golf-more.json', optional: true },
  { site: 'golf-full.enc.json', local: 'golf-full.enc.json', optional: true },
  // Royal Blue
  { site: 'giants-data.json', local: 'src/data/giants-snapshot.json', seed: true },
  { site: 'giants.json', local: 'src/data/giants.json', seed: true },
  { site: 'giants-more.json', local: 'src/data/giants-more.json', optional: true },
  { site: 'giants-full.enc.json', local: 'giants-full.enc.json', optional: true },
  // The Snap
  { site: 'snap-data.json', local: 'src/data/snap-snapshot.json', seed: true },
  { site: 'snap.json', local: 'src/data/snap.json', seed: true },
  { site: 'snap-more.json', local: 'src/data/snap-more.json', optional: true },
  { site: 'snap-full.enc.json', local: 'snap-full.enc.json', optional: true },
  // The Pinstripe
  { site: 'nyy-data.json', local: 'src/data/nyy-snapshot.json', seed: true },
  { site: 'nyy.json', local: 'src/data/nyy.json', seed: true },
  { site: 'nyy-more.json', local: 'src/data/nyy-more.json', optional: true },
  { site: 'nyy-full.enc.json', local: 'nyy-full.enc.json', optional: true },
  // The Register
  { site: 'register-data.json', local: 'src/data/register-snapshot.json', seed: true },
  { site: 'register.json', local: 'src/data/register.json', seed: true },
  { site: 'register-more.json', local: 'src/data/register-more.json', optional: true },
  { site: 'register-full.enc.json', local: 'register-full.enc.json', optional: true },
  // The Strip
  { site: 'strip-data.json', local: 'src/data/strip-snapshot.json', seed: true },
  { site: 'strip.json', local: 'src/data/strip.json', seed: true },
  { site: 'strip-full.enc.json', local: 'strip-full.enc.json', optional: true },
  // The Handle (every NBA team)
  { site: 'nba-data.json', local: 'src/data/nba-snapshot.json', seed: true },
  { site: 'nba.json', local: 'src/data/nba.json', seed: true },
  { site: 'nba-teams.json', local: 'src/data/nba-teams.json', seed: true },
  { site: 'nba-more.json', local: 'src/data/nba-more.json', optional: true },
  { site: 'nba-full.enc.json', local: 'nba-full.enc.json', optional: true },
  // Currents
  { site: 'currents-data.json', local: 'src/data/currents-snapshot.json', seed: true },
  { site: 'currents.json', local: 'src/data/currents.json', seed: true },
  { site: 'currents-ferc.json', local: 'src/data/currents-ferc-text.json', seed: true, optional: true },
  { site: 'currents-wx.json', local: 'src/data/currents-wx.json', seed: true, optional: true },
  { site: 'currents-hot.json', local: 'src/data/currents-hot.json', seed: true, optional: true },
  { site: 'currents-loads.json', local: 'src/data/currents-loads.json', seed: true, optional: true },
  { site: 'currents-load-dates.json', local: 'src/data/currents-load-dates.json', seed: true, optional: true },
  { site: 'currents-baaja.json', local: 'src/data/currents-baaja.json', seed: true, optional: true },
  { site: 'currents-docs.json', local: 'src/data/currents-docs.json', seed: true, optional: true },
  { site: 'currents-load-terms.json', local: 'src/data/currents-load-terms.json', seed: true, optional: true },
  { site: 'currents-rates.json', local: 'src/data/currents-rates.json', seed: true, optional: true },
  { site: 'currents-tariffs.json', local: 'src/data/currents-tariffs.json', seed: true, optional: true },
  { site: 'currents-planning.json', local: 'src/data/currents-planning.json', seed: true, optional: true },
  { site: 'currents-projects.json', local: 'src/data/currents-projects.json', seed: true, optional: true },
  { site: 'currents-more.json', local: 'src/data/currents-more.json', optional: true },
  { site: 'currents-full.enc.json', local: 'currents-full.enc.json', optional: true },
  // The Byte
  { site: 'byte-data.json', local: 'src/data/byte-snapshot.json', seed: true },
  { site: 'byte.json', local: 'src/data/byte.json', seed: true },
  { site: 'byte-more.json', local: 'src/data/byte-more.json', optional: true },
  { site: 'byte-full.enc.json', local: 'byte-full.enc.json', optional: true },
  // Riptide (its ZIP code files sit beside these in public/ and never change)
  { site: 'riptide/stations.json', local: 'public/riptide/stations.json', seed: true },
  { site: 'riptide/currents.json', local: 'public/riptide/currents.json', seed: true },
]

/** The time a data file says it was made (feeds use generatedAt, the rest updatedAt). */
export const stamp = (j: unknown) => {
  const o = (j ?? {}) as { generatedAt?: unknown; updatedAt?: unknown }
  const t = typeof o.generatedAt === 'string' ? o.generatedAt : typeof o.updatedAt === 'string' ? o.updatedAt : ''
  return Number.isFinite(Date.parse(t)) ? t : ''
}

/** Is this a data file worth keeping: JSON, an object or list, and (for news files) with stories in it? */
export function usable(text: string): boolean {
  try {
    const j = JSON.parse(text) as unknown
    if (!j || typeof j !== 'object') return false
    const s = (j as { stories?: unknown }).stories
    if (s !== undefined) return Array.isArray(s) && s.length > 0
    return Array.isArray(j) || Object.keys(j).length > 0
  } catch {
    return false
  }
}
