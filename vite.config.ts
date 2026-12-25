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

// The website only. A phone used to read the page, then the main script, and only then learn which
// app to open and ask for its code and news, one after another. This puts a small script in the page
// that works out the app (as brand.ts does) and asks for all of it at once.
const early = (): Plugin => ({
  name: 'early',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle }) {
      const config = readFileSync(new URL('./src/brand.ts', import.meta.url), 'utf8')
      const chunks = Object.values(bundle ?? {}).flatMap((c) => (c.type === 'chunk' ? [c] : []))
      const main = chunks.find((c) => c.isEntry)
      const apps: Record<string, { n: string; js: string[]; data: string[] }> = {}
      for (const [, id, name, dataFile] of config.matchAll(/^ {2}(\w+): \{ id: '\1', name: '([^']+)'.*? dataFile: '([^']*)'/gm)) {
        const entry = chunks.find((c) => c.isDynamicEntry && new RegExp(`/src/screens/${id}/(index\\.ts|Strip\\.tsx)$`).test(c.facadeModuleId ?? ''))
        if (!entry || !main) this.error(`early: no code file found for the app "${id}"`)
        const files = new Set([entry.fileName])
        for (const f of files) for (const i of chunks.find((c) => c.fileName === f)?.imports ?? []) if (i !== main.fileName && !main.imports.includes(i)) files.add(i)
        // only what openApp() in apps.ts waits for: more would compete with the main script for the connection
        apps[id] = { n: name, js: [...files], data: dataFile ? [dataFile, ...(id === 'knicks' ? ['sports.json'] : [])] : [] }
      }
      if (Object.keys(apps).length < 12) this.error('early: could not read the apps from src/brand.ts')
      const script = readFileSync(new URL('./src/early.js', import.meta.url), 'utf8').replace(/^\s*\/\/.*\n/gm, '')
      return html.replace('<!--early-->', () => `<script>\n${script.replace('(APPS)', () => `(${JSON.stringify(apps)})`)}</script>`)
    },
  },
})

// `npm run build`         -> dist/ for Capacitor (native iOS shell)
// `npm run build:preview` -> one self-contained HTML file for the web preview
export default defineConfig(({ mode }) => ({
  plugins: [react(), feedProxy(), ...(mode === 'preview' ? [viteSingleFile()] : []), ...(mode === 'web' ? [early()] : [])],
  base: './',
  build: { outDir: mode === 'preview' ? 'preview-dist' : 'dist' },
}))
