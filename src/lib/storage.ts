// Preferences persist through @capacitor/preferences on iOS (UserDefaults) and
// localStorage on the web. Same API either way.
import { Preferences } from '@capacitor/preferences'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

const PREFIX = 'kt.'

export async function load<T>(key: string, fallback: T): Promise<T> {
  try {
    const { value } = await Preferences.get({ key: PREFIX + key })
    return value == null ? fallback : (JSON.parse(value) as T)
  } catch {
    return fallback
  }
}

// Copies of data the app can download again: safe to drop when the browser's storage is full.
const REFETCHABLE = /^kt\.(.*cache|article\..*|snap\.team\..*)$/i
const SMALL = 20_000

export async function save<T>(key: string, value: T) {
  const item = { key: PREFIX + key, value: JSON.stringify(value) }
  try {
    await Preferences.set(item)
  } catch {
    // Storage is full (every app keeps a copy of its data in the same 5 MB) or unavailable.
    // A setting matters more than those copies, so clear them and try once more.
    if (item.value.length > SMALL || REFETCHABLE.test(item.key)) return
    try {
      const { keys } = await Preferences.keys()
      for (const k of keys) if (REFETCHABLE.test(k)) await Preferences.remove({ key: k })
      await Preferences.set(item)
    } catch {
      /* private mode, sandboxed preview: keep in memory */
    }
  }
}

export function usePersistent<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    load(key, initial).then((v) => {
      setValue(v)
      setReady(true)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  useEffect(() => {
    if (ready) save(key, value)
  }, [key, value, ready])
  return [value, setValue] as const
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
      value: initial,
      ready: false,
      subs: new Set(),
      set: (v) => {
        edits++
        put(v)
        save(key, v)
      },
    }
    e = entry
    shared.set(key, e)
    // a change made while this is reading wins
    load<unknown>(key, initial).then((v) => edits || put(v))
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
