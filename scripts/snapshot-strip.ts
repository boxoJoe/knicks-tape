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
// Bump when the list of sources changes, so the next build fetches again instead of waiting for midnight.
const STAMP = `${day} v2`
mkdirSync(CACHE, { recursive: true })

const cached = (f: string) => `${CACHE}/strip-${f}`
if (process.env.FORCE !== '1' && existsSync(cached('day.txt')) && readFileSync(cached('day.txt'), 'utf8').trim() === STAMP && existsSync(cached('strip.json')) && existsSync(cached('snapshot.json'))) {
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
/** The newest item in a feed that is a strip: its link matches `match` (when given) and, where
 *  one is asked for, it carries a picture. Blog posts and shop news are passed over. */
function newestStrip(xml: string, match?: RegExp) {
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ?? []
  if (!items.length) throw new Error('no items')
  const parsed = items.slice(0, 20).map((item) => {
    const link = tag(item, 'link') || item.match(/<link[^>]*href="([^"]+)"/i)?.[1] || ''
    const html = [tag(item, 'content:encoded'), tag(item, 'description'), tag(item, 'content'), tag(item, 'summary')].join(' ')
    const src = html.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] ?? item.match(/<media:(?:content|thumbnail)[^>]+url="([^"]+)"/i)?.[1] ?? item.match(/<enclosure[^>]+url="([^"]+\.(?:png|jpe?g|gif|webp)[^"]*)"/i)?.[1]
    const date = tag(item, 'pubDate') || tag(item, 'published') || tag(item, 'updated') || tag(item, 'dc:date')
    let img: string | undefined
    try {
      img = src ? new URL(decode(src), link || undefined).href : undefined
    } catch {
      img = undefined
    }
    return { title: tag(item, 'title').replace(/<[^>]+>/g, ''), url: link, img, date: date && !Number.isNaN(Date.parse(date)) ? new Date(date).toISOString() : undefined }
  })
  return parsed.find((it) => !match || match.test(it.url)) ?? parsed[0]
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

// Webcomics' own feeds. [id in strip-catalog.ts, feed, links that are strips (optional)].
// Pictures go only into the owner's encrypted file; the public site gets the title and link.
const FEEDS: [string, string, RegExp?][] = [
  ['smbc', 'https://www.smbc-comics.com/comic/rss'],
  // The Oatmeal's feed mixes blog posts and shop news in with the comics.
  ['oatmeal', 'https://theoatmeal.com/feed/rss', /\/comics\//],
  ['qwantz', 'https://www.qwantz.com/rssfeed.php'],
  ['qc', 'https://www.questionablecontent.net/QCRSS.xml'],
  ['newyorker', 'https://www.newyorker.com/feed/cartoons/daily-cartoon'],
  ['wondermark', 'https://wondermark.com/feed/'],
  ['catandgirl', 'https://catandgirl.com/feed/'],
  ['loadingartist', 'https://loadingartist.com/index.xml', /\/comic\//],
  ['phd', 'https://phdcomics.com/gradfeed.php'],
  ['lovenstein', 'https://www.mrlovenstein.com/rss.xml'],
  ['warandpeas', 'https://warandpeas.com/feed/'],
  ['buttersafe', 'https://www.buttersafe.com/feed/'],
  ['savagechickens', 'https://www.savagechickens.com/feed'],
  ['monkeyuser', 'https://www.monkeyuser.com/index.xml'],
  ['commitstrip', 'https://www.commitstrip.com/en/feed/'],
  ['pbf', 'https://pbfcomics.com/feed/feed.xml'],
  ['lunarbaboon', 'http://www.lunarbaboon.com/comics/rss.xml'],
  // Strips the app opens on GoComics; their cartoonists' own feeds give the latest picture.
  ['pdl', 'https://poorlydrawnlines.com/feed/', /\/comic\//],
  ['yeti', 'https://theawkwardyeti.com/feed/', /\/comic\//],
  ['fowl', 'https://www.fowllanguagecomics.com/feed/', /\/comic\//],
]
const queue = [...FEEDS]
const one = async () => {
  for (let f = queue.shift(); f; f = queue.shift()) {
    const [id, url, match] = f
    try {
      const it = newestStrip(await get(url), match)
      const title = it.title.replace(/^(Saturday Morning Breakfast Cereal|Questionable Content|Dinosaur Comics|Wondermark|Cat and Girl|PHD Comics|War and Peas|CommitStrip)\s*[-–:|]\s*/i, '')
      web[id] = { title, url: it.url, date: it.date }
      if (it.img) privateImgs[`wc:${id}`] = [it.img, title]
      report.push(`ok   ${id.padEnd(14)} ${title.slice(0, 50)}${it.img ? ' (image)' : ' (no image)'}`)
    } catch (e) {
      report.push(`FAIL ${id.padEnd(14)} ${(e as Error).message}`)
    }
  }
}
await Promise.all([one(), one(), one(), one()])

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
writeFileSync(cached('day.txt'), STAMP)
console.log(report.join('\n'))
console.log(`The Strip: ${Object.keys(web).length} webcomics for ${day}`)
