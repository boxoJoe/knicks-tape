import './lib/net'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { Guard } from './components/Guard'
import './theme.css'
import './panes.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Guard whole>
      <App />
    </Guard>
  </StrictMode>,
)

// The website is rebuilt every few minutes, but a page that stays open (or a Home
// Screen app that is only put in the background) keeps running the code it loaded.
// When the app comes back to the front, see whether the site has newer code and
// load it. Only on the public website: not in the iOS app, the preview or dev.
if (import.meta.env.MODE === 'web' && location.protocol.startsWith('http')) {
  // VITE_SHA is the commit the site was built from (set by the deploy workflow), so data-only rebuilds don't count.
  const mine = (import.meta.env.VITE_SHA as string | undefined) || ''
  let checking = false
  const check = async () => {
    if (checking || !mine || document.visibilityState !== 'visible') return
    checking = true
    try {
      const html = await (await fetch(`${location.pathname}?v=${Date.now()}`, { cache: 'no-store' })).text()
      const latest = html.match(/<meta name="build" content="([0-9a-f]{7,40})"/)?.[1]
      if (latest && latest !== mine) location.reload()
    } catch {
      /* offline: keep what we have */
    } finally {
      checking = false
    }
  }
  document.addEventListener('visibilitychange', check)
  window.addEventListener('pageshow', check)
}
