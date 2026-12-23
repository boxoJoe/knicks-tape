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
if (!process.env.FORCE && existsSync(indexFile)) {
  const last = Date.parse((JSON.parse(readFileSync(indexFile, 'utf8')) as { updatedAt?: string }).updatedAt ?? '')
  if (now - last < FRESH) {
    console.log(`calendars are ${Math.round((now - last) / DAY)} days old: nothing to do`)
    process.exit(0)
  }
}

type Row = [id: string, name: string, state: string, ...unknown[]]
const all = (JSON.parse(readFileSync(`${root}public/riptide/stations.json`, 'utf8')) as { stations: Row[] }).stations
const stations = only.length ? all.filter((s) => only.includes(s[0])) : all

const ymd = (t: number) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '')
const from = now - 7 * DAY
const to = now + AHEAD * DAY

async function tides(id: string) {
  const u = `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?application=riptide&format=json&units=english&datum=MLLW&time_zone=gmt&product=predictions&interval=hilo&station=${id}&begin_date=${ymd(from)}&end_date=${ymd(to)}`
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(45000) })
      const j = (await r.json()) as { predictions?: { t: string; v: string; type: string }[]; error?: { message: string } }
      if (j.error) return { list: [], problem: j.error.message.trim() }
      const list = (j.predictions ?? []).map((p) => ({ t: Date.parse(`${p.t.replace(' ', 'T')}Z`), v: Number(p.v), hi: p.type.startsWith('H') })).filter((x) => Number.isFinite(x.t) && Number.isFinite(x.v))
      return { list, problem: list.length < 100 ? `only ${list.length} tides` : '' }
    } catch (e) {
      if (i >= 3) return { list: [], problem: (e as Error).message }
      await new Promise((ok) => setTimeout(ok, 4000 * (i + 1)))
    }
  }
}

let ok = 0
const bad: string[] = []
const queue = [...stations]
await Promise.all(
  Array.from({ length: 5 }, async () => {
    for (let s = queue.shift(); s; s = queue.shift()) {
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
if (!only.length && ok < stations.length * 0.8) {
  console.error('Too many stations failed: keeping the published calendars as they are')
  process.exit(1)
}
writeFileSync(indexFile, JSON.stringify({ updatedAt: new Date(now).toISOString(), through: new Date(to).toISOString().slice(0, 10), calendars: ok }))
writeFileSync(`${out}/README.md`, '# Tide calendars\n\nMade by `scripts/riptide-calendars.ts` for the Riptide app and replaced about once a month. One `.ics` file per NOAA station; subscribe to a file and it keeps itself up to date.\n')
