import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { readFileSync } from 'node:fs'

// Dev-only proxy so `npm run dev` can read RSS feeds that block browser CORS.
// Only hosts in the source registry are allowed through. (The iOS app uses
// native HTTP and never needs this.)
const registry = ['sources', 'ufc-sources', 'golf-sources', 'giants-sources', 'nyy-sources', 'register-sources', 'byte-sources'].map((f) => readFileSync(new URL(`./src/data/${f}.ts`, import.meta.url), 'utf8')).join('\n')
const feedHosts = new Set([...registry.matchAll(/feed: \{[^}]*url: '([^']+)'/g)].map((m) => new URL(m[1]).host))
const feedProxy = (): Plugin => ({
  name: 'feed-proxy',
  configureServer(server) {
    server.middlewares.use('/feed-proxy', async (req, res) => {
      try {
        const target = new URL(new URL(req.url!, 'http://x').searchParams.get('url')!)
        if (!feedHosts.has(target.host)) {
          res.statusCode = 403
          return res.end('host not in source registry')
        }
        const r = await fetch(target, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; KnicksTape/0.1; RSS reader)' } })
        res.statusCode = r.status
        res.setHeader('content-type', r.headers.get('content-type') ?? 'text/plain')
        res.end(await r.text())
      } catch (e) {
        res.statusCode = 502
        res.end(String(e))
      }
    })
  },
})

// `npm run build`         -> dist/ for Capacitor (native iOS shell)
// `npm run build:preview` -> one self-contained HTML file for the web preview
export default defineConfig(({ mode }) => ({
  plugins: [react(), feedProxy(), ...(mode === 'preview' ? [viteSingleFile()] : [])],
  base: './',
  build: { outDir: mode === 'preview' ? 'preview-dist' : 'dist' },
}))
