// The Strip: once a day, collect the funnies news (BRAND=strip feeds) and the
// latest strip from each webcomic's own feed, and write src/data/strip.json.
//   node scripts/snapshot-strip.ts           (FORCE=1 fetches again today)
//
// The website rebuilds every 10 minutes for the other apps; The Strip asks its
// sources only once per New York day. The day's files are kept in .cache
// (restored between GitHub runs) and reused until the date turns over.
//
// Nothing from GoComics or Comics Kingdom is fetched: the app links to each
// day's strip on the publisher's site (see src/data/strip-catalog.ts).
// Webcomics: the public file holds the latest strip's title and link; the image
// is public only for xkcd (CC BY-NC). With READER_KEY the other images go into
// the owner's encrypted file, like full article text.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { open, seal } from '../src/data/vault.ts'
import { stripDay } from '../src/data/strip-catalog.ts'

const root = new URL('../', import.meta.url).pathname
const CACHE = `${root}.cache`
const OUT = `${root}src/data/strip.json`
const SNAP = `${root}src/data/strip-snapshot.json`
const VAULT = `${root}strip-full.enc.json`
const PUBLIC = process.env.PUBLIC === '1'
const READER_KEY = (process.env.READER_KEY ?? '').trim()
const day = stripDay()
mkdirSync(CACHE, { recursive: true })

const cached = (f: string) => `${CACHE}/strip-${f}`
if (process.env.FORCE !== '1' && existsSync(cached('day.txt')) && readFileSync(cached('day.txt'), 'utf8').trim() === day && existsSync(cached('strip.json')) && existsSync(cached('snapshot.json'))) {
  copyFileSync(cached('strip.json'), OUT)
  copyFileSync(cached('snapshot.json'), SNAP)
  if (existsSync(cached('full.enc.json'))) copyFileSync(cached('full.enc.json'), VAULT)
  console.log(`The Strip: already fetched for ${day}; reusing that copy (next fetch after midnight New York time).`)
  process.exit(0)
}

// 1. The funnies news (Daily Cartoonist, The Comics Journal, news searches, cartoonists on Bluesky).
try {
  execFileSync(process.execPath, [`${root}scripts/snapshot-feeds.ts`], { stdio: 'inherit', env: { ...process.env, BRAND: 'strip' } })
} catch {
  console.log('The Strip: news feeds failed, keeping the last copy')
  if (existsSync(cached('snapshot.json'))) copyFileSync(cached('snapshot.json'), SNAP)
}

// 2. Webcomics, from their own feeds.
const UA = 'Mozilla/5.0 (compatible; TheStrip/0.1; RSS reader)'
const get = async (url: string) => {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, application/json, */*' }, signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.text()
}
const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&')
const tag = (xml: string, t: string) => {
  const m = xml.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`, 'i'))
  return m ? decode(m[1]).trim() : ''
}
function firstItem(xml: string) {
  const item = xml.match(/<item[\s>][\s\S]*?<\/item>/i)?.[0] ?? xml.match(/<entry[\s>][\s\S]*?<\/entry>/i)?.[0]
  if (!item) throw new Error('no items')
  const link = tag(item, 'link') || item.match(/<link[^>]*href="([^"]+)"/i)?.[1] || ''
  const html = tag(item, 'description') || tag(item, 'content:encoded') || tag(item, 'content') || tag(item, 'summary')
  const img = html.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1]
  const date = tag(item, 'pubDate') || tag(item, 'published') || tag(item, 'updated') || tag(item, 'dc:date')
  return { title: tag(item, 'title').replace(/<[^>]+>/g, ''), url: link, img: img ? new URL(img, link || undefined).href : undefined, date: date ? new Date(date).toISOString() : undefined }
}

type Web = { title: string; url: string; date?: string; img?: string; alt?: string }
const web: Record<string, Web> = {}
const privateImgs: Record<string, string[]> = {}
const report: string[] = []

try {
  const x = JSON.parse(await get('https://xkcd.com/info.0.json'))
  web.xkcd = { title: `#${x.num}: ${x.safe_title ?? x.title}`, url: `https://xkcd.com/${x.num}/`, img: x.img, alt: x.alt, date: new Date(Date.UTC(+x.year, +x.month - 1, +x.day, 12)).toISOString() }
  report.push(`ok   xkcd         #${x.num}`)
} catch (e) {
  report.push(`FAIL xkcd         ${(e as Error).message}`)
}

const FEEDS: [string, string][] = [
  ['smbc', 'https://www.smbc-comics.com/comic/rss'],
  ['oatmeal', 'https://theoatmeal.com/feed/rss'],
  ['qwantz', 'https://www.qwantz.com/rssfeed.php'],
  ['qc', 'https://www.questionablecontent.net/QCRSS.xml'],
  ['newyorker', 'https://www.newyorker.com/feed/cartoons/daily-cartoon'],
]
for (const [id, url] of FEEDS) {
  try {
    const it = firstItem(await get(url))
    const title = it.title.replace(/^(Saturday Morning Breakfast Cereal|Questionable Content|Dinosaur Comics)\s*[-–:]\s*/i, '')
    web[id] = { title, url: it.url, date: it.date }
    if (it.img) privateImgs[`wc:${id}`] = [it.img, title]
    report.push(`ok   ${id.padEnd(12)} ${title.slice(0, 50)}${it.img ? ' (image)' : ''}`)
  } catch (e) {
    report.push(`FAIL ${id.padEnd(12)} ${(e as Error).message}`)
  }
}

// Keep yesterday's entry for any webcomic that failed today.
if (existsSync(cached('strip.json'))) {
  try {
    const last = JSON.parse(readFileSync(cached('strip.json'), 'utf8'))
    for (const [id, w] of Object.entries(last.web ?? {})) if (!web[id]) web[id] = w as Web
  } catch {
    /* ignore a broken cache */
  }
}

writeFileSync(OUT, JSON.stringify({ updatedAt: new Date().toISOString(), day, web }))

// 3. Owner's private file: the feeds step's full text plus the webcomic images.
if (PUBLIC && READER_KEY && Object.keys(privateImgs).length) {
  let full: Record<string, string[]> = {}
  if (existsSync(VAULT)) full = await open(READER_KEY, JSON.parse(readFileSync(VAULT, 'utf8'))).catch(() => ({}))
  writeFileSync(VAULT, JSON.stringify(await seal(READER_KEY, { ...full, ...privateImgs })))
  report.push(`private file: ${Object.keys(privateImgs).length} webcomic images, encrypted`)
}

// Save the day's copy for the rest of today's runs.
copyFileSync(OUT, cached('strip.json'))
if (existsSync(SNAP)) copyFileSync(SNAP, cached('snapshot.json'))
rmSync(cached('full.enc.json'), { force: true })
if (existsSync(VAULT)) copyFileSync(VAULT, cached('full.enc.json'))
writeFileSync(cached('day.txt'), day)
console.log(report.join('\n'))
console.log(`The Strip: ${Object.keys(web).length} webcomics for ${day}`)
