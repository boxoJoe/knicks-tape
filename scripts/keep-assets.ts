// Last step of every website build. Each build gives its code files new names, and
// publishing it takes the old ones away. A phone or GitHub's own cache can hold the
// previous page for 20 minutes, and that page would ask for files that are gone and
// show nothing. So the files of the last 45 minutes' builds are published as well.
// Never fails the build.
//   node scripts/keep-assets.ts
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'

const root = new URL('../', import.meta.url).pathname
const dist = `${root}dist/assets/`
const kept = `${root}.cache/site-assets/`
const KEEP = 45 * 60e3
const now = new Date()

const mine = new Set(readdirSync(dist))
mkdirSync(kept, { recursive: true })

// The page that is live now, in case the build cache was lost.
const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? '').split('/')
const base = process.env.SITE_URL ?? (owner && repo ? `https://${owner.toLowerCase()}.github.io/${repo}/` : '')
if (base) {
  try {
    const get = async (u: string) => {
      const r = await fetch(u, { cache: 'no-store', signal: AbortSignal.timeout(20000) })
      if (!r.ok) throw new Error(`${u}: HTTP ${r.status}`)
      return Buffer.from(await r.arrayBuffer())
    }
    const page = (await get(`${base}?t=${Date.now()}`)).toString('utf8')
    const names = (s: string) => new Set([...s.matchAll(/(?:assets\/|[\"'`]\.\/)([\w.-]+-[\w-]{8}\.(?:js|css))/g)].map((m) => m[1]))
    // The page names its main script and styles, that script names the apps' files, and those name the rest.
    const seen = new Set<string>()
    for (let list = [...names(page)]; list.length; ) {
      for (const n of list) seen.add(n)
      const found = await Promise.all(
        list.map(async (n) => {
          const had = mine.has(n) ? dist + n : existsSync(kept + n) ? kept + n : ''
          try {
            const code = had ? readFileSync(had) : await get(`${base}assets/${n}`)
            if (!had) writeFileSync(kept + n, code)
            return n.endsWith('.js') ? [...names(code.toString('utf8'))] : []
          } catch (e) {
            console.log(`keep-assets: ${(e as Error).message}`)
            return []
          }
        }),
      )
      list = [...new Set(found.flat())].filter((n) => !seen.has(n))
    }
  } catch (e) {
    console.log(`keep-assets: live page not read (${(e as Error).message})`)
  }
}

let n = 0
for (const f of readdirSync(kept)) {
  if (mine.has(f)) continue
  if (now.getTime() - statSync(kept + f).mtimeMs > KEEP) rmSync(kept + f)
  else {
    copyFileSync(kept + f, dist + f)
    n++
  }
}
// This build's files count as current until the next one replaces them.
for (const f of mine) {
  copyFileSync(dist + f, kept + f)
  utimesSync(kept + f, now, now)
}
console.log(`keep-assets: ${mine.size} files in this build, ${n} kept from earlier ones`)
