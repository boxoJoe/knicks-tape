// Live feed loading. Picks the right way to fetch for where the app runs:
//   iOS app (Capacitor)  -> CapacitorHttp: native networking, no CORS limits
//   npm run dev          -> the Vite dev server's /feed-proxy (see vite.config.ts)
//   static preview       -> no live fetch; uses the bundled snapshot.json
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { fetchSource, type Fetcher } from './adapters'
import { firstCopy, onSite, published } from './published'
import { sourceById } from './sources'
import type { Brand, BrandConfig } from '../brand'
import { fetchAuthorPosts, fetchVideos } from './social'
import type { Post, Story, Video } from './types'
import { load, save } from '../lib/storage'

export type FeedMode = 'live' | 'cached' | 'snapshot'
export interface FeedResult {
  stories: Story[]
  videos: Video[]
  posts: Post[]
  mode: FeedMode
  updatedAt: string | null
  failed: string[] // source ids that could not be read this time
}

const UA = 'KnicksTape/0.1 (iOS; RSS reader)'

const nativeGet: Fetcher = async (url) => {
  const r = await CapacitorHttp.get({ url, responseType: 'text', headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, application/json, */*' }, connectTimeout: 10000, readTimeout: 10000 })
  if (r.status >= 400) throw new Error(`${r.status}`)
  return typeof r.data === 'string' ? r.data : JSON.stringify(r.data)
}

const devGet: Fetcher = async (url) => {
  const r = await fetch(`/feed-proxy?url=${encodeURIComponent(url)}`)
  if (!r.ok) throw new Error(`${r.status}`)
  return r.text()
}

export function fetcher(): Fetcher | null {
  if (Capacitor.isNativePlatform()) return nativeGet
  if (import.meta.env.DEV) return devGet
  return null
}

const withTimeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))])

// Same story from a direct feed and from Google News: keep the direct one.
export function dedupe(list: Story[]) {
  const seen = new Set<string>()
  const agg = (s: Story) => {
    const a = sourceById(s.sourceId).agg
    return a === 'gnews' ? 2 : a === 'bing' ? 1 : 0
  }
  const ordered = [...list].sort((a, b) => agg(a) - agg(b))
  return ordered.filter((s) => {
    const key = s.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

type Snap = { generatedAt: string | null; stories: Story[]; videos?: Video[]; posts?: Post[] }

// The copy of each app's news that shipped with the build. The website reads its own published
// file instead (published.ts), so there these are never part of the code people download.
const BUNDLED: Partial<Record<Brand, () => Promise<{ default: unknown }>>> =
  import.meta.env.MODE === 'web'
    ? {}
    : {
        knicks: () => import('./snapshot.json'),
        ufc: () => import('./ufc-snapshot.json'),
        golf: () => import('./golf-snapshot.json'),
        giants: () => import('./giants-snapshot.json'),
        nyy: () => import('./nyy-snapshot.json'),
        register: () => import('./register-snapshot.json'),
        strip: () => import('./strip-snapshot.json'),
        currents: () => import('./currents-snapshot.json'),
        snap: () => import('./snap-snapshot.json'),
        nba: () => import('./nba-snapshot.json'),
        byte: () => import('./byte-snapshot.json'),
      }

const asResult = (j: Snap | null): FeedResult | null =>
  j?.stories?.length ? { stories: dedupe(j.stories), videos: j.videos ?? [], posts: j.posts ?? [], mode: 'snapshot', updatedAt: j.generatedAt, failed: [] } : null

/** The last file read for each app this visit, so going back to an app starts from it. */
const news: Partial<Record<Brand, FeedResult>> = {}
const remember = (b: BrandConfig, r: FeedResult | null) => {
  if (r) news[b.id] = r
  return r
}

/** Reads the news an app opens with (see apps.ts). Never throws. */
export async function loadFirstNews(b: BrandConfig): Promise<void> {
  if (!b.dataFile || news[b.id]) return
  const j = import.meta.env.MODE === 'web' ? await firstCopy<Snap>(b.dataFile) : await BUNDLED[b.id]?.().then((m) => m.default as Snap, () => null)
  remember(b, asResult(j ?? null))
}
export const snapshotResult = (b: BrandConfig): FeedResult | null => news[b.id] ?? null

export async function cachedResult(b: BrandConfig): Promise<FeedResult | null> {
  const c = await load<{ stories: Story[]; videos?: Video[]; posts?: Post[]; updatedAt: string } | null>(`${b.keys}feedCache`, null)
  return c?.stories.length ? { stories: c.stories, videos: c.videos ?? [], posts: c.posts ?? [], mode: 'cached', updatedAt: c.updatedAt, failed: [] } : null
}

// Web build: the scheduled GitHub Action rebuilds ./data.json every few minutes.
const webResult = async (b: BrandConfig) => remember(b, asResult(await published<Snap>(b.dataFile)))

/** The rest of a brand's stories (older than the front file), fetched once the first screen is up. */
const MORE_FRESH_MS = 30 * 60e3
const moreCache: Partial<Record<Brand, { at: number; stories: Story[] }>> = {}
export const moreInHand = (b: BrandConfig): Story[] | null => moreCache[b.id]?.stories ?? null
/** Null when there is nothing newer to add. */
export async function fetchMore(b: BrandConfig): Promise<Story[] | null> {
  const had = moreCache[b.id]
  if (!b.moreFile || !onSite || (had && Date.now() - had.at < MORE_FRESH_MS)) return null
  const j = await published<{ stories: Story[] }>(b.moreFile)
  if (!j?.stories?.length) return null
  moreCache[b.id] = { at: Date.now(), stories: j.stories }
  return j.stories
}

/** Fetch every enabled source in parallel. Never throws. */
export async function refreshFeeds(enabled: Set<string>, b: BrandConfig): Promise<FeedResult | null> {
  if (!b.dataFile) return null
  const get = fetcher()
  if (!get) return webResult(b)
  const SOURCES = b.sources
  const failed: string[] = []
  const soft = <T,>(id: string, p: Promise<T[]>) =>
    withTimeout(p, 12000).catch(() => {
      failed.push(id)
      return [] as T[]
    })

  const newsSources = SOURCES.filter((s) => s.feed && s.feed.type !== 'youtube' && enabled.has(s.id))
  const ytSources = SOURCES.filter((s) => s.feed?.type === 'youtube' && enabled.has(s.id))
  const ytIds = await load<Record<string, string>>('ytChannelIds', {})

  const [news, vids, posts] = await Promise.all([
    Promise.all(newsSources.map((s) => soft(s.id, fetchSource(s, get)))),
    Promise.all(
      ytSources.map((s) =>
        soft(
          s.id,
          fetchVideos(s, get, ytIds[s.id]).then((r) => {
            if (r.channelId) ytIds[s.id] = r.channelId
            return r.videos
          }),
        ),
      ),
    ),
    Promise.all(b.accounts.map((a) => soft(`bsky:${a.handle}`, fetchAuthorPosts(a, get)))),
  ])
  save('ytChannelIds', ytIds)

  const stories = dedupe(news.flat())
  if (!stories.length) return null
  const videos = vids.flat().sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  const allPosts = posts.flat().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const updatedAt = new Date().toISOString()
  save(`${b.keys}feedCache`, { stories, videos, posts: allPosts, updatedAt })
  return { stories, videos, posts: allPosts, mode: 'live', updatedAt, failed }
}
