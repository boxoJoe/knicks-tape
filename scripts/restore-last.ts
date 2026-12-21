// First step of every website build: copy what the website shows right now into
// the build, so each app's "last good copy" is the one from five minutes ago and
// not the much older one saved in the repository. A data step that fails this
// run then leaves the site exactly as it was instead of rolling it back.
// Never fails the build: without the website (first deploy, GitHub hiccup) the
// repository's copies are used, as before.
//   node scripts/restore-last.ts   (needs GITHUB_REPOSITORY=owner/repo, set on GitHub Actions)
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { SITE_FILES, stamp, usable } from './site-files.ts'

const root = new URL('../', import.meta.url).pathname
const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? '').split('/')
const base = process.env.SITE_URL ?? (owner && repo ? `https://${owner.toLowerCase()}.github.io/${repo}/` : '')
if (!base) {
  console.log('restore-last: no website address (not on GitHub Actions); using the repository copies')
  process.exit(0)
}

const results = await Promise.all(
  SITE_FILES.filter((f) => f.seed).map(async (f) => {
    try {
      const r = await fetch(`${base}${f.site}?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(20000) })
      if (!r.ok) return `skip ${f.site} (HTTP ${r.status})`
      const live = await r.text()
      if (!usable(live)) return `skip ${f.site} (empty or not JSON)`
      const path = root + f.local
      const mine = existsSync(path) ? readFileSync(path, 'utf8') : ''
      if (usable(mine)) {
        const [a, b] = [stamp(JSON.parse(live)), stamp(JSON.parse(mine))]
        if (a && b && a < b) return `keep ${f.local} (repository copy is newer)`
      }
      writeFileSync(path, live)
      return `ok   ${f.site} -> ${f.local}`
    } catch (e) {
      return `skip ${f.site} (${(e as Error).message})`
    }
  }),
)
console.log(`restore-last: last good copies from ${base}\n${results.join('\n')}`)
