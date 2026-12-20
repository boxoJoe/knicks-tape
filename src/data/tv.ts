// Which channel a game is on, from ESPN's broadcast lists. ESPN spells them two
// ways: the team schedule gives { media.shortName, market.type, type.shortName },
// the scoreboard gives { market: 'national' | 'home' | 'away', names: [...] }.
// Order: national TV or streaming first; otherwise the local channel for our
// side; otherwise our team's usual local channel (ESPN often leaves it out).
/* eslint-disable @typescript-eslint/no-explicit-any */

interface Cast {
  name: string
  market: string // national | home | away | ''
  radio: boolean
}

// Out-of-market packages, and team sites ESPN lists beside the real channel.
const SKIP = /league pass|mlb\.?tv|espn unlmtd|nfl sunday ticket|nhl power play|subscription package|\.com$/i

function flatten(list: any[] | undefined): Cast[] {
  const out: Cast[] = []
  for (const b of list ?? []) {
    const market = String((typeof b?.market === 'object' ? b.market?.type : b?.market) ?? '').toLowerCase()
    const kind = String(b?.type?.shortName ?? '')
    const radio = /radio/i.test(kind)
    const names: string[] = b?.names?.length ? b.names : [b?.media?.shortName ?? b?.media?.name ?? b?.station ?? b?.name].filter(Boolean)
    for (const name of names) if (name && !SKIP.test(name) && !/subscription/i.test(kind)) out.push({ name: String(name), market, radio })
  }
  return out.filter((c) => !c.radio)
}

const SHARED = /^(nba ?tv|mlb ?net(work)?)$/i

const uniq = (xs: string[]) => [...new Set(xs)]

export interface TvOptions {
  /** Our side in this game, when the game is ours. */
  side?: 'home' | 'away'
  /** The channel that carries our team's local games (MSG for the Knicks, YES for the Yankees). */
  local?: string
  /** Our team's own channels by name. ESPN's home/away labels are sometimes swapped, so a name match wins. */
  ours?: RegExp
  /** Most names to return. */
  max?: number
}

/** The channels to show for a game, best first. Empty when nothing is known. */
export function pickTv(list: any[] | undefined, o: TvOptions = {}): string[] {
  const max = o.max ?? 2
  const all = flatten(list)
  const national = all.filter((c) => c.market === 'national').map((c) => c.name)
  const local = (): string[] => {
    if (!o.side) return []
    const named = o.ours ? uniq(all.filter((c) => o.ours!.test(c.name)).map((c) => c.name)) : []
    if (named.length) return named
    const ours = uniq(all.filter((c) => c.market === o.side).map((c) => c.name))
    if (ours.length) return ours
    return o.local ? [o.local] : []
  }
  // NBA TV and MLB Network share their games with the teams' local channels.
  if (national.length) return uniq(national.every((n) => SHARED.test(n)) ? [...national, ...local()] : national).slice(0, max)
  if (o.side) return local().slice(0, max)
  // Neither side is ours: one local channel for each team.
  const away = all.find((c) => c.market === 'away')?.name
  const home = all.find((c) => c.market === 'home')?.name
  const both = [away, home].filter(Boolean) as string[]
  return uniq(both.length ? both : all.map((c) => c.name)).slice(0, max)
}
