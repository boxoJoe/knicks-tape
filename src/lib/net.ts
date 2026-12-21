// A browser request that never answers (a stalled phone connection, a server that
// accepts and then goes quiet) would otherwise hang forever, and the app's refresh
// loops wait for one request to finish before starting the next, so a single stuck
// call could freeze an app's scores or news until it is reopened. Every request
// that doesn't set its own limit gets one: 45 seconds, long enough for the biggest
// data file on a slow connection. Imported first, in main.tsx.
const LIMIT_MS = 45_000

if (typeof window !== 'undefined' && typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
  const nativeFetch = window.fetch.bind(window)
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) =>
    init?.signal || (input instanceof Request && input.signal) ? nativeFetch(input, init) : nativeFetch(input, { ...init, signal: AbortSignal.timeout(LIMIT_MS) })
}

export {}
