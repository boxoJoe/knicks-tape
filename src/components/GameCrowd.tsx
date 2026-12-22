// The Game Day comments for the apps that show them in two places, Game Day and
// The beat. Both tabs ask for the same game and window, so they share one cache.
import { currentGame, lastGame, nextGame } from '../data/sports'
import { currentGame as nyyCurrent, lastGame as nyyLast } from '../data/nyy'
import type { Brand } from '../brand'
import { useApp } from '../state'
import { Crowd } from './Crowd'

/** The Knicks game on now (once its live data is in), or undefined. */
export function useKnicksGame() {
  const { sports } = useApp()
  const g = currentGame(sports)
  const d = g ? sports.games[g.id] : undefined
  return g && d && d.state !== 'pre' ? { g, d } : undefined
}

export function KnicksCrowd() {
  const { sports } = useApp()
  const now = useKnicksGame()
  if (now) return <Crowd brand="knicks" live={now.d.state !== 'post'} start={now.g.tipoff} words={[now.d.them.name]} />
  const last = lastGame(sports)
  const names = [nextGame(sports)?.opp.name, last?.opp.name].filter((n) => n !== undefined)
  return <Crowd brand="knicks" live={false} start={last?.tipoff} words={[...new Set(names)]} />
}

function YankeesCrowd() {
  const { nyy } = useApp()
  const cur = nyyCurrent(nyy)
  const live = cur?.state === 'in'
  return <Crowd brand="nyy" live={live} start={live ? cur.date : nyyLast(nyy)?.date} />
}

/** Apps whose beat tab carries the Game Day comments. */
export const hasBeatCrowd = (brand: Brand) => brand === 'knicks' || brand === 'nyy'
export const BeatCrowd = ({ brand }: { brand: Brand }) => (brand === 'nyy' ? <YankeesCrowd /> : <KnicksCrowd />)

/** Is this app's game being played right now? */
export function useGameOn(brand: Brand) {
  const { nyy } = useApp()
  const knicks = useKnicksGame()
  return brand === 'knicks' ? knicks?.d.state === 'in' : brand === 'nyy' ? nyyCurrent(nyy)?.state === 'in' : false
}
