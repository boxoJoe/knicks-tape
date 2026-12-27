// Builds the public website (npm run build:web): every app's data steps, then the site.
//
// One app's trouble never stops the others or the deploy. Each data step runs on
// its own with a time limit. If it fails, hangs, or leaves a file that is empty or
// not JSON, the files it was meant to write are put back the way they were before
// it ran, so that app keeps showing its last good copy (restore-last.ts has
// already brought in the copy the website shows right now). Only a broken build
// of the site itself (a type error, say) fails the run, and then GitHub Pages
// keeps serving the last site that built.
//   node scripts/build-web.ts            (ONLY=ufc,golf runs just those apps' steps, for testing)
import { spawn, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { SITE_FILES, usable } from './site-files.ts'
import { VAULT_DIR } from './vault-files.ts'

const root = new URL('../', import.meta.url).pathname
const onActions = process.env.GITHUB_ACTIONS === 'true'
const warn = (title: string, msg: string) => console.log(onActions ? `::warning title=${title}::${msg}` : `WARNING ${title}: ${msg}`)

interface Step {
  app: string
  name: string
  script: string
  env?: Record<string, string>
  /** files the step writes; put back as they were if it fails */
  writes: string[]
  /** minutes before the step is stopped */
  limit?: number
}

const feeds = (app: string, brand: string, name: string): Step => {
  const pre = brand ? `${brand}-` : ''
  return { app, name: `${name} feeds`, script: 'snapshot-feeds.ts', env: { PUBLIC: '1', BRAND: brand }, writes: [`src/data/${pre}snapshot.json`] }
}
const keep = (app: string, brand: string, name: string): Step => {
  const pre = brand ? `${brand}-` : ''
  return { app, name: `${name} story file`, script: 'keep-stories.ts', env: { BRAND: brand }, writes: [`src/data/${pre}snapshot.json`, `src/data/${pre}more.json`] }
}

const STEPS: Step[] = [
  feeds('knicks', '', 'Knicks'),
  keep('knicks', '', 'Knicks'),
  { app: 'knicks', name: 'Knicks scores and stats', script: 'snapshot-sports.ts', writes: ['src/data/sports.json'] },
  feeds('ufc', 'ufc', 'UFC'),
  keep('ufc', 'ufc', 'UFC'),
  { app: 'ufc', name: 'UFC data', script: 'snapshot-ufc.ts', writes: ['src/data/ufc.json'] },
  feeds('golf', 'golf', 'Golf'),
  keep('golf', 'golf', 'Golf'),
  { app: 'golf', name: 'Golf data', script: 'snapshot-golf.ts', writes: ['src/data/golf.json'] },
  feeds('giants', 'giants', 'Giants'),
  keep('giants', 'giants', 'Giants'),
  { app: 'giants', name: 'Giants data', script: 'snapshot-giants.ts', writes: ['src/data/giants.json'] },
  feeds('snap', 'snap', 'Snap'),
  keep('snap', 'snap', 'Snap'),
  { app: 'snap', name: 'Snap data', script: 'snapshot-snap.ts', writes: ['src/data/snap.json'] },
  feeds('nyy', 'nyy', 'Pinstripe'),
  keep('nyy', 'nyy', 'Pinstripe'),
  { app: 'nyy', name: 'Pinstripe data', script: 'snapshot-nyy.ts', writes: ['src/data/nyy.json'] },
  feeds('register', 'register', 'Register'),
  { app: 'register', name: 'Register data', script: 'snapshot-register.ts', writes: ['src/data/register.json'], limit: 6 },
  { app: 'register', name: 'Register story file', script: 'register-post.ts', writes: ['src/data/register-snapshot.json', 'src/data/register-more.json', 'src/data/register.json'] },
  // The Handle: ~75 feeds (league, plus a news feed, blog and channel per team), then ESPN's league and team data.
  { ...feeds('nba', 'nba', 'Handle'), limit: 6 },
  keep('nba', 'nba', 'Handle'),
  { app: 'nba', name: 'Handle data', script: 'snapshot-nba.ts', writes: ['src/data/nba.json', 'src/data/nba-teams.json'], limit: 5 },
  feeds('currents', 'currents', 'Currents'),
  keep('currents', 'currents', 'Currents'),
  { app: 'currents', name: 'Currents data', script: 'snapshot-currents.ts', writes: ['src/data/currents.json', 'src/data/currents-ferc-text.json', 'src/data/currents-wx.json'], limit: 8 },
  { app: 'currents', name: 'Currents hot filings', script: 'snapshot-currents-hot.ts', writes: ['src/data/currents-hot.json'], limit: 3 },
  { app: 'currents', name: 'Currents large loads', script: 'snapshot-currents-loads.ts', writes: ['src/data/currents-loads.json'], limit: 4 },
  { app: 'currents', name: 'Currents large load dates', script: 'snapshot-load-dates.ts', writes: ['src/data/currents-load-dates.json'], limit: 4 },
  { app: 'currents', name: 'Currents BAAJA', script: 'snapshot-currents-baaja.ts', writes: ['src/data/currents-baaja.json'], limit: 4 },
  { app: 'currents', name: 'Currents large load documents', script: 'snapshot-load-docs.ts', writes: ['src/data/currents-docs.json'], limit: 4 },
  // reads the copies the step before keeps, and no website
  { app: 'currents', name: 'Currents large load glossary', script: 'snapshot-load-terms.ts', writes: ['src/data/currents-load-terms.json'], limit: 1 },
  { app: 'currents', name: 'Currents rate cases', script: 'snapshot-currents-rates.ts', writes: ['src/data/currents-rates.json'], limit: 4 },
  { app: 'currents', name: 'Currents transmission rates', script: 'snapshot-currents-tariffs.ts', writes: ['src/data/currents-tariffs.json'], limit: 4 },
  { app: 'currents', name: 'Currents planning', script: 'snapshot-currents-planning.ts', writes: ['src/data/currents-planning.json', 'src/data/currents-projects.json', 'src/data/currents-built.json'], limit: 5 },
  { app: 'currents', name: 'Currents map facts', script: 'snapshot-currents-map.ts', writes: ['src/data/currents-mapfacts.json', 'src/data/currents-fleet.json'], limit: 5 },
  feeds('byte', 'byte', 'Byte'),
  keep('byte', 'byte', 'Byte'),
  { app: 'byte', name: 'Byte data', script: 'snapshot-byte.ts', writes: ['src/data/byte.json'], limit: 3 },
  { app: 'strip', name: 'Strip data', script: 'snapshot-strip.ts', env: { PUBLIC: '1' }, writes: ['src/data/strip.json', 'src/data/strip-snapshot.json'], limit: 6 },
  // Riptide: NOAA's station lists, refreshed weekly. The app reads tides from NOAA itself.
  { app: 'riptide', name: 'Riptide stations', script: 'snapshot-riptide.ts', writes: ['public/riptide/stations.json', 'public/riptide/currents.json'] },
]

const only = (process.env.ONLY ?? '').split(',').filter(Boolean)
const failed: string[] = []
const t0 = Date.now()

/** Runs one step to its end or its time limit; its output is printed in one piece, since two steps run at a time. */
function runStep(step: Step): Promise<{ out: string; problem: string }> {
  return new Promise((done) => {
    const out: Buffer[] = []
    let problem = ''
    const child = spawn(process.execPath, [`${root}scripts/${step.script}`], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...step.env } })
    const timer = setTimeout(() => {
      problem = `stopped after ${step.limit ?? 4} minutes`
      child.kill('SIGKILL')
    }, (step.limit ?? 4) * 60e3)
    child.stdout.on('data', (d: Buffer) => out.push(d))
    child.stderr.on('data', (d: Buffer) => out.push(d))
    child.on('error', (e) => (problem ||= e.message))
    child.on('close', (code, signal) => {
      clearTimeout(timer)
      if (code !== 0) problem ||= `exited with ${signal ?? `code ${code}`}`
      done({ out: Buffer.concat(out).toString('utf8'), problem })
    })
  })
}

async function doStep(step: Step) {
  const before = new Map(step.writes.map((f) => [f, existsSync(root + f) ? readFileSync(root + f) : null]))
  const started = Date.now()
  const r = await runStep(step)
  let { problem } = r
  const secs = Math.round((Date.now() - started) / 1000)
  console.log(`\n=== ${step.name} (scripts/${step.script}) ===\n${r.out.trimEnd()}`)
  if (!problem) {
    // A file that was there before must still be good JSON with something in it.
    const bad = step.writes.filter((f) => f.endsWith('.json') && existsSync(root + f) && before.get(f) && !usable(readFileSync(root + f, 'utf8')) && usable(before.get(f)!.toString('utf8')))
    if (bad.length) problem = `left ${bad.join(', ')} empty or broken`
  }
  if (problem) {
    for (const [f, buf] of before) {
      if (buf) writeFileSync(root + f, buf)
      else rmSync(root + f, { force: true })
    }
    failed.push(step.name)
    warn(`${step.name} failed`, `${problem}; kept the last good copy`)
  } else console.log(`=== ${step.name}: done in ${secs}s ===`)
}

// Two lines of steps side by side. Currents reads grid operators and FERC, which nothing else
// does, and takes about as long as all the other apps together. The rest stay one after
// another on purpose: they share Google News, YouTube and ESPN, which refuse bursts. No step
// in one line reads or writes a file of the other's.
const steps = STEPS.filter((s) => !only.length || only.includes(s.app))
const line = async (list: Step[]) => {
  for (const s of list) await doStep(s)
}
await Promise.all([line(steps.filter((s) => s.app === 'currents')), line(steps.filter((s) => s.app !== 'currents'))])

console.log(`\nData steps finished in ${Math.round((Date.now() - t0) / 1000)}s${failed.length ? `; kept last copies for: ${failed.join(', ')}` : ', all fresh'}`)

// The site itself. These must work: if they don't, the run fails and the last good site stays up.
const run = (cmd: string, args: string[]) => {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', env: process.env })
  if (r.status !== 0) {
    console.error(`\n${cmd} ${args.join(' ')} failed; the website keeps its last good build`)
    process.exit(r.status ?? 1)
  }
}
const bin = (name: string) => `${root}node_modules/.bin/${name}`
run(bin('tsc'), ['-b'])
run(bin('vite'), ['build', '--mode', 'web'])
if (spawnSync(process.execPath, [`${root}scripts/keep-assets.ts`], { cwd: root, stdio: 'inherit', env: process.env, timeout: 90e3, killSignal: 'SIGKILL' }).status !== 0) warn('Earlier code files not kept', 'pages opened just before this update may need a reload')

mkdirSync(root + 'dist', { recursive: true })
for (const f of SITE_FILES) {
  if (existsSync(root + f.local)) copyFileSync(root + f.local, `${root}dist/${f.site}`)
  else if (!f.optional) warn('Missing data file', `${f.local} is missing, so ${f.site} is not on the site`)
}
// the documents Currents opens inside the app (snapshot-load-docs.ts keeps them in the cache)
const docs = `${root}.cache/currents-docs/`
if (existsSync(docs)) {
  mkdirSync(`${root}dist/currents-docs`, { recursive: true })
  for (const f of readdirSync(docs)) if (f !== 'state.json') copyFileSync(docs + f, `${root}dist/currents-docs/${f}`)
}
// the private reader's encrypted files
if (existsSync(VAULT_DIR)) {
  mkdirSync(`${root}dist/vault`, { recursive: true })
  for (const f of readdirSync(VAULT_DIR)) if (f.endsWith('.bin')) copyFileSync(VAULT_DIR + f, `${root}dist/vault/${f}`)
}
console.log(`\nWebsite built in ${Math.round((Date.now() - t0) / 1000)}s`)
