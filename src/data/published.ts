// The website's own data files (data.json, golf.json, …), which GitHub rebuilds every few
// minutes. Every read goes through here, so a file the phone already holds is not downloaded
// again: the server answers "not changed" in a few bytes. GitHub's servers ignore anything
// after a ? in the address, so a time stamp there never made a read any fresher.
import { Capacitor } from '@capacitor/core'

/** True on the website; the iOS app, the dev server and the one-file preview have no files beside them. */
export const onSite = !Capacitor.isNativePlatform() && !import.meta.env.DEV && import.meta.env.MODE !== 'preview'

const at = (name: string) => `${new URL('./', location.href)}${name}`
const read = async <T,>(name: string, cache: RequestCache): Promise<T | null> => {
  try {
    const r = await fetch(at(name), { cache })
    return r.ok ? ((await r.json()) as T) : null
  } catch {
    return null
  }
}

// index.html asks for the opening app's files while the code is still on its way.
const early = (window as { __early?: Record<string, Promise<Response> | undefined> }).__early ?? {}
const first = <T,>(name: string): Promise<T | null> => {
  const p = early[name]
  delete early[name]
  return p ? p.then((r) => (r.ok ? (r.json() as Promise<T>) : null)).catch(() => null).then((j) => j ?? read<T>(name, 'default')) : read<T>(name, 'default')
}

/** The newest copy on the website, or null if it can't be read. Never throws. */
export const published = <T,>(name: string) => (onSite ? read<T>(name, 'no-cache') : Promise.resolve(null))

/**
 * What an app shows first on the website: the copy this device already has if it is recent, else a
 * download. On a slow connection, or none, an older copy on the device goes up after a second
 * instead. Callers refresh with `published` right after.
 */
export async function firstCopy<T>(name: string): Promise<T | null> {
  const live = first<T>(name)
  const quick = await Promise.race([live, new Promise<undefined>((r) => setTimeout(r, FIRST_WAIT_MS))])
  // 'only-if-cached' answers from the device or not at all
  return quick ?? (await kept<T>(name)) ?? (await live)
}
const FIRST_WAIT_MS = 1000
const kept = async <T,>(name: string): Promise<T | null> => {
  try {
    const r = await fetch(at(name), { cache: 'only-if-cached', mode: 'same-origin' })
    return r.ok ? ((await r.json()) as T) : null
  } catch {
    return null
  }
}
