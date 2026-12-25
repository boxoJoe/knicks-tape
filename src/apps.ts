// Each app's screens, loaded only when that app is opened, so opening one app doesn't
// download the other ten. openApp() brings in an app's code and its first news before it is
// drawn; the screens then draw at once, with no loading flash of their own.
import { createElement, type ComponentType } from 'react'
import { BRANDS, type Brand } from './brand'
import { loadFirstNews } from './data/feeds'
import { loadFirstSports } from './data/sports'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Screens = Record<string, ComponentType<any>>

function pack<M extends Screens>(load: () => Promise<M>) {
  let got: M | null = null
  let job: Promise<unknown> | null = null
  return {
    ready: () => (job ??= load().then((m) => (got = m), (e) => ((job = null), Promise.reject(e)))),
    /** Stand-ins for the app's screens. An app is always open (loaded) by the time one is drawn. */
    screens: new Proxy({} as M, { get: (_, name: string) => (props: object) => createElement(got![name], props) }),
  }
}

export const knicks = pack(() => import('./screens/knicks'))
export const ufc = pack(() => import('./screens/ufc'))
export const golf = pack(() => import('./screens/golf'))
export const giants = pack(() => import('./screens/giants'))
export const nyy = pack(() => import('./screens/nyy'))
export const register = pack(() => import('./screens/register'))
export const strip = pack(() => import('./screens/strip/Strip'))
export const currents = pack(() => import('./screens/currents'))
export const snap = pack(() => import('./screens/snap'))
export const nba = pack(() => import('./screens/nba'))
export const riptide = pack(() => import('./screens/riptide'))
export const byte = pack(() => import('./screens/byte'))
const PACKS: Record<Brand, { ready: () => Promise<unknown> }> = { knicks, ufc, golf, giants, nyy, register, strip, currents, snap, nba, riptide, byte }

/** Slow news doesn't hold an app back: it opens after this long and the news fills in. */
const NEWS_WAIT_MS = 4000

/** Everything an app needs before it is drawn. Rejects only if its code can't be loaded. */
export async function openApp(brand: Brand) {
  const data = Promise.all([loadFirstNews(BRANDS[brand]), brand === 'knicks' ? loadFirstSports() : null])
  await Promise.all([PACKS[brand].ready(), Promise.race([data, new Promise((r) => setTimeout(r, NEWS_WAIT_MS))])])
}

/** With an app on screen and the phone idle, bring in the other apps' code, so switching is instant and works offline. */
export function loadOtherApps() {
  const next = async () => {
    for (const p of Object.values(PACKS)) await p.ready().catch(() => {})
  }
  const id = setTimeout(next, 3000)
  return () => clearTimeout(id)
}
