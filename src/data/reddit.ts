// r/NYKnicks through Reddit's official Data API (OAuth, app-only).
// Runs where the secret is safe: the GitHub Action that builds the web app
// (scripts/snapshot-feeds.ts). Never ship REDDIT_CLIENT_SECRET in the iOS app.
import { parseReddit } from './adapters.ts'
import type { Source, Story } from './types'

export interface RedditCreds {
  clientId: string
  clientSecret: string
  userAgent: string // e.g. "web:knicks-tape:v0.1 (by /u/yourname)"
}

export async function fetchRedditHot(src: Source, creds: RedditCreds, limit = 30): Promise<Story[]> {
  const basic = btoa(`${creds.clientId}:${creds.clientSecret}`)
  const tok = await fetch('https://www.reddit.com/api/v1/access_token', {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': creds.userAgent },
    body: 'grant_type=client_credentials',
  })
  if (!tok.ok) throw new Error(`token HTTP ${tok.status}`)
  const { access_token } = (await tok.json()) as { access_token: string }
  const sub = src.feed?.url.match(/\/r\/([^/]+)/)?.[1] ?? 'NYKnicks'
  const r = await fetch(`https://oauth.reddit.com/r/${sub}/hot?limit=${limit}&raw_json=1`, {
    headers: { Authorization: `Bearer ${access_token}`, 'User-Agent': creds.userAgent },
  })
  if (!r.ok) throw new Error(`hot HTTP ${r.status}`)
  return parseReddit(src, await r.text())
}
