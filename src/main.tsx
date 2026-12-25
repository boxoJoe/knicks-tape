import './lib/net'
import './styles'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { Guard } from './components/Guard'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Guard whole>
      <App />
    </Guard>
  </StrictMode>,
)

// The page loaded: index.html's retry is done (later files are handled below), its counter
// starts over, and its cache-busting mark goes.
document.documentElement.dataset.started = '1'
try {
  sessionStorage.removeItem('kt.retry')
  const u = new URL(location.href)
  if (u.searchParams.has('v')) {
    u.searchParams.delete('v')
    history.replaceState(history.state, '', u)
  }
} catch {
  /* storage off */
}

// The website is rebuilt every few minutes, but a page that stays open (or a Home
// Screen app that is only put in the background) keeps running the code it loaded.
// When the app comes back to the front, see whether the site has newer code and
// load it. Only on the public website: not in the iOS app, the preview or dev.
if (import.meta.env.MODE === 'web' && location.protocol.startsWith('http')) {
  // VITE_SHA is the commit the site was built from (set by the deploy workflow), so data-only rebuilds don't count.
  const mine = (import.meta.env.VITE_SHA as string | undefined) || ''
  let checking = false
  // Someone already tapping or scrolling isn't interrupted: the update waits until they next come back.
  let busy = false
  addEventListener('pointerdown', () => (busy = true), { capture: true, passive: true })
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && (busy = false))
  const check = async () => {
    if (checking || !mine || document.visibilityState !== 'visible') return
    checking = true
    try {
      const html = await (await fetch(`${location.pathname}?v=${Date.now()}`, { cache: 'no-store' })).text()
      const latest = html.match(/<meta name="build" content="([0-9a-f]{7,40})"/)?.[1]
      if (latest && latest !== mine && !busy) location.reload()
    } catch {
      /* offline: keep what we have */
    } finally {
      checking = false
    }
  }
  // A page open for a long time can ask for a screen's code after an update replaced it.
  // Load the new version then, but only when there is one (not when the phone is offline).
  const entry = document.querySelector<HTMLScriptElement>('script[type=module][src*="assets/"]')?.src.split('/').pop()
  window.addEventListener('vite:preloadError', async () => {
    const last = Number(sessionStorage.getItem('kt.reloaded')) || 0
    if (!entry || Date.now() - last < 60e3) return
    const html = await fetch(`${location.pathname}?v=${Date.now()}`, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''), () => '')
    if (!html.includes('assets/') || html.includes(entry)) return
    sessionStorage.setItem('kt.reloaded', String(Date.now()))
    location.reload()
  })
  document.addEventListener('visibilitychange', check)
  window.addEventListener('pageshow', check)
  // Keeps the code on the phone (public/sw.js). The app works the same without it.
  if ('serviceWorker' in navigator) addEventListener('load', () => void navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {}))
}
