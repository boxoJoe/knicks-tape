// Preferences persist through @capacitor/preferences on iOS (UserDefaults) and
// localStorage on the web. Same API either way.
import { Preferences } from '@capacitor/preferences'
import { useEffect, useState } from 'react'

const PREFIX = 'kt.'

export async function load<T>(key: string, fallback: T): Promise<T> {
  try {
    const { value } = await Preferences.get({ key: PREFIX + key })
    return value == null ? fallback : (JSON.parse(value) as T)
  } catch {
    return fallback
  }
}

export async function save<T>(key: string, value: T) {
  try {
    await Preferences.set({ key: PREFIX + key, value: JSON.stringify(value) })
  } catch {
    /* storage unavailable (private mode, sandboxed preview): keep in memory */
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
