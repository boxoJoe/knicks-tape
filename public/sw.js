// Keeps the app's code on the phone, so it opens at once and still opens with a weak or missing signal.
//   - code and fonts (assets/): their names change whenever they do, so a copy on the phone is always right
//   - the page itself: from the site when it answers within 2.5 seconds, else the last copy
// Everything else (news, scores, the reader's files) goes straight to the network, as if this weren't here.
// To switch it off for everyone: publish a sw.js that calls registration.unregister() when it activates.
const CODE = 'kt-code-1'
const PAGE = 'kt-page-1'
const PAGE_WAIT_MS = 2500
const MOST = 160 // code files kept; a build has about 45, and the oldest go first
const base = new URL('./', self.location.href)

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const n of await caches.keys()) if (n.startsWith('kt-') && n !== CODE && n !== PAGE) await caches.delete(n)
      await self.clients.claim()
    })(),
  ),
)

async function code(e) {
  const cache = await caches.open(CODE).catch(() => null)
  const had = await cache?.match(e.request.url).catch(() => null)
  if (had) return had
  const r = await fetch(e.request)
  if (r.ok && cache) {
    const copy = r.clone()
    e.waitUntil(
      (async () => {
        await cache.put(e.request.url, copy)
        const all = await cache.keys()
        for (const k of all.slice(0, Math.max(0, all.length - MOST))) await cache.delete(k)
      })().catch(() => {}), // storage full: the file still went to the page
    )
  }
  return r
}

async function page(e) {
  const cache = await caches.open(PAGE).catch(() => null)
  const live = fetch(e.request).then((r) => {
    if (r.ok && cache) e.waitUntil(cache.put(base.href, r.clone()).catch(() => {}))
    return r
  })
  e.waitUntil(live.catch(() => {}))
  const had = await cache?.match(base.href).catch(() => null)
  if (!had) return live
  return Promise.race([live.then((r) => (r.ok ? r : had), () => had), new Promise((res) => setTimeout(() => res(had), PAGE_WAIT_MS))])
}

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== base.origin || !u.pathname.startsWith(base.pathname)) return
  const path = u.pathname.slice(base.pathname.length)
  if (path.startsWith('assets/')) e.respondWith(code(e))
  // ?v= is the page asking for a fresh copy of itself (index.html, main.tsx): never answer that from the phone
  else if (e.request.mode === 'navigate' && (path === '' || path === 'index.html') && !u.searchParams.has('v')) e.respondWith(page(e))
})
