// Preferences persist through @capacitor/preferences on iOS (UserDefaults) and
// localStorage on the web. Same API either way.
//
// On the web this talks to localStorage directly, NOT through the plugin. The plugin
// downloads its web half as a separate file whose name changes with every push, so a
// phone holding the previous page asked for a file that was gone, got the defaults,
// and could then save those defaults over the real settings.
// Two rules keep settings safe across updates:
//   1. reading a setting never depends on a download;
//   2. a setting is written only when the reader changes it, never because it was read.
import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

const PREFIX = 'kt.'
// The plugin's own prefix on the web. Settings saved by earlier versions live here: don't change it.
const WEB_PREFIX = 'CapacitorStorage.'
const native = Capacitor.isNativePlatform()

const store = {
  set: (key: string, value: string): void | Promise<void> => (native ? Preferences.set({ key, value }) : localStorage.setItem(WEB_PREFIX + key, value)),
  remove: (key: string): void | Promise<void> => (native ? Preferences.remove({ key }) : localStorage.removeItem(WEB_PREFIX + key)),
  keys: async (): Promise<string[]> =>
    native
      ? (await Preferences.keys()).keys
      : Object.keys(localStorage)
          .filter((k) => k.startsWith(WEB_PREFIX))
          .map((k) => k.slice(WEB_PREFIX.length)),
}

const parse = <T,>(raw: string | null, fallback: T): T => (raw == null ? fallback : (JSON.parse(raw) as T))

/** Web only: the saved value, available on the very first paint. */
function readNow<T>(key: string, fallback: T): T {
  try {
    return parse(localStorage.getItem(WEB_PREFIX + PREFIX + key), fallback)
  } catch {
    return fallback
  }
}

export async function load<T>(key: string, fallback: T): Promise<T> {
  if (!native) return readNow(key, fallback)
  try {
    return parse((await Preferences.get({ key: PREFIX + key })).value, fallback)
  } catch {
    return fallback
  }
}

// Ask the browser not to clear this site's storage when the device runs low. Best effort, once,
// and only after the reader has changed a setting worth keeping.
let asked = false
function keepStorage() {
  if (asked || native) return
  asked = true
  navigator.storage?.persist?.().catch(() => {})
}

// Copies of data the app can download again: safe to drop when the browser's storage is full.
const REFETCHABLE = /^kt\.(.*cache|article\..*|snap\.team\..*)$/i
const SMALL = 20_000
// Saved posts and stories exist nowhere else once the feeds move on, so they count as settings at any size.
const KEEPSAKE = /^kt\.(.*\.)?savedItems$/

export async function save<T>(key: string, value: T) {
  const item = { key: PREFIX + key, value: JSON.stringify(value) }
  try {
    await store.set(item.key, item.value)
  } catch {
    // Storage is full (every app keeps a copy of its data in the same 5 MB) or unavailable.
    // A setting matters more than those copies, so clear them and try once more.
    if (REFETCHABLE.test(item.key) || (item.value.length > SMALL && !KEEPSAKE.test(item.key))) return
    try {
      for (const k of await store.keys()) if (REFETCHABLE.test(k)) await store.remove(k)
      await store.set(item.key, item.value)
    } catch {
      /* private mode, sandboxed preview: keep in memory */
    }
  }
}

/** A setting or list saved on this device. `key` must not change while mounted (App remounts per brand). */
export function usePersistent<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => (native ? initial : readNow(key, initial)))
  const latest = useRef(value)
  const ready = useRef(!native)
  useEffect(() => {
    if (!native) return
    let alive = true
    load(key, initial).then((v) => {
      if (!alive) return
      ready.current = true
      latest.current = v
      setValue(v)
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  const set = useCallback(
    (next: T | ((cur: T) => T)) => {
      // iOS reads take a moment; a change based on the default list must not replace the saved one.
      if (!ready.current) return
      const v = typeof next === 'function' ? (next as (cur: T) => T)(latest.current) : next
      latest.current = v
      setValue(v)
      save(key, v)
      keepStorage()
    },
    [key],
  )
  return [value, set] as const
}

// Settings shared by every app on this device. One copy lives here, outside React, so
// switching apps (which rebuilds the whole screen) finds the value already in place.
interface Shared {
  value: unknown
  ready: boolean
  subs: Set<() => void>
  set: (v: unknown) => void
}
const shared = new Map<string, Shared>()

function sharedEntry(key: string, initial: unknown): Shared {
  let e = shared.get(key)
  if (!e) {
    let edits = 0
    const put = (value: unknown) => {
      entry.value = value
      entry.ready = true
      entry.subs.forEach((f) => f())
    }
    const entry: Shared = {
      value: native ? initial : readNow(key, initial),
      ready: !native,
      subs: new Set(),
      set: (v) => {
        edits++
        put(v)
        save(key, v)
        keepStorage()
      },
    }
    e = entry
    shared.set(key, e)
    // a change made while this is reading wins
    if (native) load<unknown>(key, initial).then((v) => edits || put(v))
  }
  return e
}

/** Like usePersistent, for a setting that is the same in every app. For plain values (text, on/off). */
export function useShared<T extends string | number | boolean>(key: string, initial: T) {
  const e = sharedEntry(key, initial)
  const sub = useCallback((f: () => void) => {
    e.subs.add(f)
    return () => void e.subs.delete(f)
  }, [e])
  const value = useSyncExternalStore(sub, () => e.value as T)
  const ready = useSyncExternalStore(sub, () => e.ready)
  return [value, e.set as (v: T) => void, ready] as const
}
