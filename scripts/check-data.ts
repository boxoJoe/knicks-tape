// Checks that every data file the website serves is valid JSON with something in it.
// Run by .github/workflows/check.yml on pull requests.   node scripts/check-data.ts
import { existsSync, readFileSync } from 'node:fs'
import { SITE_FILES, usable } from './site-files.ts'

const root = new URL('../', import.meta.url).pathname
const bad = SITE_FILES.filter((f) => !f.optional || existsSync(root + f.local)).filter((f) => {
  if (!existsSync(root + f.local)) return true
  const text = readFileSync(root + f.local, 'utf8')
  if (f.local.endsWith('.enc.json') || f.optional) {
    try {
      JSON.parse(text)
      return false
    } catch {
      return true
    }
  }
  return !usable(text)
})
for (const f of bad) console.log(`::error file=${f.local}::${f.local} is missing, empty or not valid JSON`)
console.log(bad.length ? `${bad.length} data file(s) broken` : `${SITE_FILES.length} data files checked, all good`)
process.exit(bad.length ? 1 : 0)
