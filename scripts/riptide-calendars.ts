// Riptide's tide calendars: one .ics file per NOAA tide station, holding every
// high and low from last week to about eight and a half months ahead. Phones subscribe to
// them, so a file that is replaced here updates itself in the calendar app.
// Run by .github/workflows/tide-calendars.yml, which publishes the folder on the
// tide-calendars branch (they are too many to rebuild with the site every five minutes).
//   node scripts/riptide-calendars.ts <folder>
//     FORCE=1  rebuild even if the folder's calendars are recent
//     ONLY=8518750,8510560  just these stations, for testing
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { icsFile, tideEvents } from '../src/lib/ics.ts'

const root = new URL('../', import.meta.url).pathname
const out = process.argv[2]
if (!out) throw new Error('say which folder to write to')
mkdirSync(out, { recursive: true })

const DAY = 864e5
const AHEAD = 260 // days. Rebuilt monthly, so a calendar never holds less than seven months ahead.
const FRESH = 24 * DAY
const now = Date.now()
const only = (process.env.ONLY ?? '').split(',').filter(Boolean)

const indexFile = `${out}/index.json`
// Each calendar says when it was made (DTSTAMP), so a run that is cut short is finished by the next one.
const stamp = /DTSTAMP:(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)/
const recent = (id: string) => {
  const f = `${out}/${id}.ics`
  const m = !process.env.FORCE && existsSync(f) && stamp.exec(readFileSync(f, 'utf8'))
  return !!m && now - Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) < FRESH
}

type Row = [id: string, name: string, state: string, ...unknown[]]
const all = (JSON.parse(readFileSync(`${root}public/riptide/stations.json`, 'utf8')) as { stations: Row[] }).stations
const stations = all.filter((s) => (only.length ? only.includes(s[0]) : !recent(s[0])))
if (!stations.length) {
  console.log('every calendar is recent: nothing to do')
  process.exit(0)
}

const ymd = (t: number) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '')
const from = now - 7 * DAY
const to = now + AHEAD * DAY

// NOAA stops answering after about 500 quick requests, so they go out one at a time at a
// steady pace, and everything waits when it asks for a break.
const PACE = 850
const STOP = now + 80 * 60e3
let next = 0
const turn = async () => {
  const at = Math.max(next, Date.now())
  next = at + PACE
  await new Promise((ok) => setTimeout(ok, at - Date.now()))
}
const rest = (ms: number) => {
  next = Math.max(next, Date.now() + ms)
}
let said = 0

async function tides(id: string) {
  const u = `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?application=riptide&format=json&units=english&datum=MLLW&time_zone=gmt&product=predictions&interval=hilo&station=${id}&begin_date=${ymd(from)}&end_date=${ymd(to)}`
  for (let i = 0; ; i++) {
    let why = ''
    try {
      await turn()
      const r = await fetch(u, { signal: AbortSignal.timeout(45000) })
      const text = await r.text()
      why = `HTTP ${r.status} ${text.slice(0, 160).replace(/\s+/g, ' ')}`
      const j = JSON.parse(text) as { predictions?: { t: string; v: string; type: string }[]; error?: { message: string } }
      if (j.predictions) {
        const list = j.predictions.map((p) => ({ t: Date.parse(`${p.t.replace(' ', 'T')}Z`), v: Number(p.v), hi: p.type.startsWith('H') })).filter((x) => Number.isFinite(x.t) && Number.isFinite(x.v))
        return { list, problem: list.length < 100 ? `only ${list.length} tides` : '' }
      }
      if (r.ok && j.error) return { list: [], problem: j.error.message.trim() }
      // Neither tides nor an explanation: being told to slow down.
      const after = Number(r.headers.get('retry-after'))
      rest(after > 0 ? Math.min(after, 600) * 1000 : 60e3 * (i + 1))
    } catch (e) {
      why ||= (e as Error).message
      rest(5000 * (i + 1))
    }
    if (said++ < 20) console.log(`  waiting: ${id} ${why}`)
    if (i >= 5) return { list: [], problem: why }
  }
}

let ok = 0
const bad: string[] = []
const queue = [...stations]
await Promise.all(
  Array.from({ length: 5 }, async () => {
    for (let s = queue.shift(); s && Date.now() < STOP; s = queue.shift()) {
      const [id, name, state] = s
      const { list, problem } = await tides(id)
      if (problem) {
        // Its last calendar, if there is one, stays in place.
        bad.push(`${id} ${name}: ${problem}`)
        continue
      }
      const label = state ? `${name}, ${state}` : name
      writeFileSync(`${out}/${id}.ics`, icsFile(`Tides: ${name}`, `High and low tides at ${label}. NOAA station ${id}, heights in feet above mean lower low water. Predictions only: wind and storms change the real water level. Not for navigation.`, tideEvents(id, list), now))
      if (++ok % 250 === 0) console.log(`${ok} of ${stations.length}`)
    }
  }),
)
console.log(`${ok} calendars written, ${bad.length} not`)
for (const b of bad.slice(0, 60)) console.log(`  ${b}`)
const left = stations.length - ok - bad.length
if (left) console.log(`::warning::${left} calendars left for the next run`)
if (!ok) {
  console.error('No calendars could be made: the published ones stay as they are')
  process.exit(1)
}
writeFileSync(indexFile, JSON.stringify({ updatedAt: new Date(now).toISOString(), through: new Date(to).toISOString().slice(0, 10), calendars: all.filter((s) => existsSync(`${out}/${s[0]}.ics`)).length }))
writeFileSync(`${out}/README.md`, '# Tide calendars\n\nMade by `scripts/riptide-calendars.ts` for the Riptide app and replaced about once a month. One `.ics` file per NOAA station; subscribe to a file and it keeps itself up to date.\n')
