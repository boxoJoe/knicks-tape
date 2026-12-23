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

/** The newest copy on the website, or null if it can't be read. Never throws. */
export const published = <T,>(name: string) => (onSite ? read<T>(name, 'no-cache') : Promise.resolve(null))

/**
 * What an app shows first on the website: the copy this device already has if it is recent, else a
 * download, else (offline) whatever copy is left. Callers refresh with `published` right after.
 */
export const firstCopy = async <T,>(name: string) => (await read<T>(name, 'default')) ?? (await read<T>(name, 'force-cache'))
