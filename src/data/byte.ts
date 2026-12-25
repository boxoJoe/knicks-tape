// The Byte's own data: what it costs to rent AI chips and to buy tokens, which big services
// are down, which security holes are being used right now, and what engineers are discussing.
// Pure parsers (no DOM, no Node), shared by scripts/snapshot-byte.ts and the app.
//
// Every number is somebody's published price, and each block carries its source and date:
//   GetDeploying's open dataset (CC BY 4.0): the market's rental price per chip, week by week
//   the SkyPilot project's catalog: what each cloud lists, on demand and spot
//   OpenRouter's model list: what each AI model charges per million tokens
// Ornn, Silicon Data and CF Benchmarks publish H100 indexes too, but their terms rule out
// showing them in an app like this one, so they are not read.

export type Term = 'od' | 'spot' | 'r12' // on demand, spot (can be taken back), reserved for a year

/** One week of one chip: the middle provider's price per chip-hour for each kind of rental. */
export interface ChipWeek { w: string; od?: number; spot?: number; r12?: number }
export interface Chip {
  slug: string
  /** Newest week. low/high are the cheapest and dearest listed; providers is how many list it on demand. */
  od?: number
  spot?: number
  r12?: number
  low?: number
  high?: number
  providers?: number
  weeks: ChipWeek[]
}
export interface CloudPrice { cloud: string; chip: string; od?: number; spot?: number; regions: number }
export interface Model {
  id: string
  name: string
  maker: string
  created: string
  /** dollars per million tokens */
  in: number
  out: number
  ctx: number
  /** place among the most used on OpenRouter this week, from 1 */
  rank?: number
}
export interface PriceMove { t: string; id: string; name: string; from: [number, number]; to: [number, number] }
export interface OpenModel { id: string; likes: number; downloads: number; task?: string; created?: string }
export interface ServiceStatus {
  id: string
  name: string
  url: string
  level: 'ok' | 'minor' | 'major' | 'critical' | 'maintenance'
  text: string
  incidents: { name: string; since?: string; url?: string; note?: string }[]
  /** when this page was last read successfully */
  at: string
}
export interface Exploit { cve: string; vendor: string; product: string; name: string; what: string; added: string; due: string; ransomware: boolean }
export interface Talk { id: string; site: 'hn' | 'lobsters'; title: string; url: string; talk: string; points: number; comments: number; at: string; host: string }

export interface ByteData {
  updatedAt: string
  report?: string[]
  chips: { asOf: string; readAt: string; list: Chip[]; /** one reading a day, kept by the build */ daily: Record<string, [string, number][]> }
  clouds: { readAt: string; list: CloudPrice[] }
  models: { readAt: string; list: Model[]; /** the token gauge, one reading a day */ daily: [string, number][]; moves: PriceMove[] }
  open: { readAt: string; list: OpenModel[] }
  status: ServiceStatus[]
  exploits: { asOf: string; total: number; list: Exploit[]; months: [string, number][]; vendors: [string, number][] }
  talk: { readAt: string; list: Talk[] }
}
export const EMPTY_BYTE: ByteData = {
  updatedAt: '',
  chips: { asOf: '', readAt: '', list: [], daily: {} },
  clouds: { readAt: '', list: [] },
  models: { readAt: '', list: [], daily: [], moves: [] },
  open: { readAt: '', list: [] },
  status: [],
  exploits: { asOf: '', total: 0, list: [], months: [], vendors: [] },
  talk: { readAt: '', list: [] },
}

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN
  return Number.isFinite(n) ? n : undefined
}
const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d
export const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y)
  return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}

// ---------- chips ----------

/** The chips the Compute page follows, newest generation first after the benchmark. */
export const CHIPS: { slug: string; name: string; maker: string; note: string; /** its name in the clouds' catalog */ sky?: RegExp }[] = [
  { slug: 'nvidia-h100', name: 'H100', maker: 'Nvidia', note: 'The benchmark: 80 GB, 2022', sky: /^H100(-SXM|-MEGA|-NVLINK)?$/ },
  { slug: 'nvidia-h200', name: 'H200', maker: 'Nvidia', note: '141 GB, 2024', sky: /^H200(-SXM)?$/ },
  { slug: 'nvidia-b200', name: 'B200', maker: 'Nvidia', note: 'Blackwell, 180 GB, 2025', sky: /^B200(-SXM)?$/ },
  { slug: 'nvidia-b300', name: 'B300', maker: 'Nvidia', note: 'Blackwell Ultra, 288 GB', sky: /^B300( 288 GB)?$/ },
  { slug: 'nvidia-a100', name: 'A100', maker: 'Nvidia', note: 'The older workhorse, 2020', sky: /^A100-80GB(-SXM)?$/ },
  { slug: 'nvidia-l40s', name: 'L40S', maker: 'Nvidia', note: 'For running models, 48 GB', sky: /^L40S$/ },
  { slug: 'nvidia-rtx-pro-6000', name: 'RTX PRO 6000', maker: 'Nvidia', note: 'Workstation card, 96 GB' },
  { slug: 'amd-mi300x', name: 'MI300X', maker: 'AMD', note: 'AMD’s answer, 192 GB', sky: /^MI300X$/ },
]
export const chipName = (slug: string) => CHIPS.find((c) => c.slug === slug)?.name ?? slug

interface DeployRow { gpu_slug?: string; date: string; billing_type: string; reservation_months: number | null; min_price: number; max_price: number; median_price: number; provider_median_price: number; provider_count: number }
/** GetDeploying's weekly price file. The price is the middle provider's, so one shop with fifty listings can't move it. */
export function parseChipWeeks(raw: string, weeks = 60): { asOf: string; list: Chip[] } {
  const j = JSON.parse(raw) as { meta?: { last_snapshot?: string; latest_week?: string }; data?: DeployRow[] }
  const by = new Map<string, Map<string, ChipWeek>>()
  const newest = new Map<string, DeployRow>()
  const want = new Set(CHIPS.map((c) => c.slug))
  for (const r of j.data ?? []) {
    const slug = r.gpu_slug ?? ''
    if (!want.has(slug)) continue
    const term: Term | null = r.billing_type === 'ON_DEMAND' ? 'od' : r.billing_type === 'SPOT' ? 'spot' : /^RESERVATION/.test(r.billing_type) && (r.reservation_months === 12 || r.billing_type === 'RESERVATION_12_MONTH') ? 'r12' : null
    const p = num(r.provider_median_price) ?? num(r.median_price)
    if (!term || !p || p <= 0) continue
    const m = by.get(slug) ?? new Map<string, ChipWeek>()
    by.set(slug, m)
    const w = m.get(r.date) ?? { w: r.date }
    w[term] = round(p)
    m.set(r.date, w)
    if (term === 'od' && r.date >= (newest.get(slug)?.date ?? '')) newest.set(slug, r)
  }
  const latest = j.meta?.latest_week ?? [...by.values()].flatMap((m) => [...m.keys()]).sort().at(-1) ?? ''
  const list = CHIPS.flatMap(({ slug }) => {
    const m = by.get(slug)
    if (!m) return []
    const all = [...m.values()].sort((a, b) => a.w.localeCompare(b.w)).slice(-weeks)
    const now = all.at(-1)!
    const row = newest.get(slug)
    // A chip nobody has priced for a month is not a current price.
    if (latest && new Date(latest).getTime() - new Date(now.w).getTime() > 28 * 864e5) return []
    const fresh = row?.date === now.w ? row : undefined
    return [{ slug, od: now.od, spot: now.spot, r12: now.r12, low: fresh && round(fresh.min_price), high: fresh && round(fresh.max_price), providers: fresh?.provider_count, weeks: all }]
  })
  return { asOf: j.meta?.last_snapshot ?? latest, list }
}

/** Splits CSV text into rows, minding quoted commas. */
export function csvRows(t: string): string[][] {
  const rows: string[][] = []
  let r: string[] = []
  let f = ''
  let q = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (q) {
      if (c !== '"') f += c
      else if (t[i + 1] === '"') (f += c), i++
      else q = false
    } else if (c === '"') q = true
    else if (c === ',') (r.push(f), (f = ''))
    else if (c === '\n') {
      r.push(f.replace(/\r$/, ''))
      rows.push(r)
      r = []
      f = ''
    } else f += c
  }
  if (f || r.length) rows.push([...r, f])
  return rows
}

/** The clouds read from the catalog: the big three, Oracle, and the AI clouds and marketplaces that undercut them. */
export const CLOUDS: { id: string; name: string; big?: boolean }[] = [
  { id: 'aws', name: 'Amazon AWS', big: true },
  { id: 'azure', name: 'Microsoft Azure', big: true },
  { id: 'gcp', name: 'Google Cloud', big: true },
  { id: 'oci', name: 'Oracle Cloud', big: true },
  { id: 'lambda', name: 'Lambda' },
  { id: 'nebius', name: 'Nebius' },
  { id: 'runpod', name: 'RunPod' },
  { id: 'do', name: 'DigitalOcean' },
  { id: 'verda', name: 'Verda' },
  { id: 'vast', name: 'Vast.ai' },
  { id: 'cudo', name: 'Cudo Compute' },
  { id: 'seeweb', name: 'Seeweb' },
]
/** One cloud's list prices, per single chip: the middle one across its regions and machine sizes. */
export function parseCloud(cloud: string, raw: string): CloudPrice[] {
  const [head, ...rows] = csvRows(raw)
  if (!head) return []
  const at = (n: string) => head.indexOf(n)
  const [a, c, p, s, g] = [at('AcceleratorName'), at('AcceleratorCount'), at('Price'), at('SpotPrice'), at('Region')]
  if (a < 0 || p < 0) return []
  return CHIPS.flatMap(({ slug, sky }) => {
    if (!sky) return []
    const mine = rows.filter((r) => sky.test(r[a] ?? ''))
    const each = (i: number) => (i < 0 ? [] : mine.map((r) => (num(r[i]) ?? 0) / (num(r[c]) || 1)).filter((x) => x > 0.05))
    const od = each(p)
    const spot = each(s)
    if (!od.length) return []
    const o = round(median(od))
    const sp = spot.length ? round(median(spot)) : undefined
    // Some catalogs fill the spot column with the full price where there is no spot market.
    return [{ cloud, chip: slug, od: o, spot: sp !== undefined && sp < o * 0.98 ? sp : undefined, regions: new Set(mine.map((r) => r[g] ?? '')).size }]
  })
}

/** Keeps one reading per day, newest last. Today's is replaced as the day goes on. */
export function logDay(log: [string, number][], day: string, v: number | undefined, keep = 400): [string, number][] {
  if (v === undefined || !Number.isFinite(v)) return log
  return [...log.filter(([d]) => d !== day), [day, v] as [string, number]].sort((a, b) => a[0].localeCompare(b[0])).slice(-keep)
}

// ---------- tokens ----------

interface OrModel { id: string; name?: string; created?: number; context_length?: number; pricing?: { prompt?: string; completion?: string }; architecture?: { output_modalities?: string[] } }
/** OpenRouter's list, most used first. Free, batch and preview-router entries are other prices for the same model. */
export function parseModels(raw: string): Model[] {
  const { data = [] } = JSON.parse(raw) as { data?: OrModel[] }
  const out: Model[] = []
  let rank = 0
  for (const m of data) {
    if (/^~|:|^openrouter\//.test(m.id)) continue
    const i = num(m.pricing?.prompt)
    const o = num(m.pricing?.completion)
    if (i === undefined || o === undefined || i <= 0 || o <= 0) continue
    const outs = m.architecture?.output_modalities
    if (outs && (!outs.includes('text') || outs.includes('image') || outs.includes('audio'))) continue
    const [maker, ...rest] = (m.name ?? m.id).split(': ')
    out.push({ id: m.id, name: rest.join(': ') || m.id.split('/').at(-1)!, maker: rest.length ? maker : m.id.split('/')[0], created: m.created ? new Date(m.created * 1000).toISOString() : '', in: round(i * 1e6, 4), out: round(o * 1e6, 4), ctx: m.context_length ?? 0, rank: ++rank })
  }
  return out
}
/** One price for a model: three tokens read for each one written, the usual way to blend the two. */
export const blended = (m: Pick<Model, 'in' | 'out'>) => (m.in * 3 + m.out) / 4
export const GAUGE_SIZE = 20
/** The token gauge: the middle blended price of the 20 most used models. */
export function tokenGauge(list: Model[]): number | undefined {
  const top = list.filter((m) => m.rank).sort((a, b) => a.rank! - b.rank!).slice(0, GAUGE_SIZE)
  return top.length >= GAUGE_SIZE / 2 ? round(median(top.map(blended)), 3) : undefined
}
/** Models whose price is not what it was at the last read. */
export function priceMoves(before: Model[], now: Model[], t: string): PriceMove[] {
  const old = new Map(before.map((m) => [m.id, m]))
  return now.flatMap((m) => {
    const o = old.get(m.id)
    return o && (Math.abs(o.in - m.in) / o.in > 0.01 || Math.abs(o.out - m.out) / o.out > 0.01) ? [{ t, id: m.id, name: `${m.maker} ${m.name}`, from: [o.in, o.out] as [number, number], to: [m.in, m.out] as [number, number] }] : []
  })
}
/** Hugging Face's trending list. */
export function parseOpenModels(raw: string): OpenModel[] {
  const list = JSON.parse(raw) as { id?: string; modelId?: string; likes?: number; downloads?: number; pipeline_tag?: string; createdAt?: string; private?: boolean }[]
  if (!Array.isArray(list)) return []
  return list.filter((m) => (m.id ?? m.modelId) && !m.private).map((m) => ({ id: (m.id ?? m.modelId)!, likes: m.likes ?? 0, downloads: m.downloads ?? 0, task: m.pipeline_tag, created: m.createdAt }))
}

// ---------- outages ----------

/** Services with a public status page. Most use the same page maker, so one reader covers them. */
export const SERVICES: { id: string; name: string; url: string; kind?: 'gcp' | 'slack' | 'rss' }[] = [
  { id: 'aws', name: 'Amazon AWS', url: 'https://status.aws.amazon.com', kind: 'rss' },
  { id: 'azure', name: 'Microsoft Azure', url: 'https://azure.status.microsoft', kind: 'rss' },
  { id: 'gcp', name: 'Google Cloud', url: 'https://status.cloud.google.com', kind: 'gcp' },
  { id: 'cloudflare', name: 'Cloudflare', url: 'https://www.cloudflarestatus.com' },
  { id: 'github', name: 'GitHub', url: 'https://www.githubstatus.com' },
  { id: 'openai', name: 'OpenAI', url: 'https://status.openai.com' },
  { id: 'claude', name: 'Claude', url: 'https://status.claude.com' },
  { id: 'slack', name: 'Slack', url: 'https://slack-status.com', kind: 'slack' },
  { id: 'zoom', name: 'Zoom', url: 'https://www.zoomstatus.com' },
  { id: 'discord', name: 'Discord', url: 'https://discordstatus.com' },
  { id: 'reddit', name: 'Reddit', url: 'https://www.redditstatus.com' },
  { id: 'dropbox', name: 'Dropbox', url: 'https://status.dropbox.com' },
  { id: 'atlassian', name: 'Atlassian', url: 'https://status.atlassian.com' },
  { id: 'notion', name: 'Notion', url: 'https://www.notion-status.com' },
  { id: 'figma', name: 'Figma', url: 'https://status.figma.com' },
  { id: 'vercel', name: 'Vercel', url: 'https://www.vercel-status.com' },
  { id: 'digitalocean', name: 'DigitalOcean', url: 'https://status.digitalocean.com' },
  { id: 'twilio', name: 'Twilio', url: 'https://status.twilio.com' },
]
export const statusFeed = (s: (typeof SERVICES)[number]) =>
  s.kind === 'gcp' ? `${s.url}/incidents.json` : s.kind === 'slack' ? `${s.url}/api/v2.0.0/current` : s.id === 'aws' ? `${s.url}/rss/all.rss` : s.id === 'azure' ? `${s.url}/en-us/status/feed/` : `${s.url}/api/v2/summary.json`

const plain = (s: string) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim()
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : s)

export function parseStatus(s: (typeof SERVICES)[number], raw: string, now = new Date()): ServiceStatus {
  const base = { id: s.id, name: s.name, url: s.url, at: now.toISOString() }
  const made = (level: ServiceStatus['level'], incidents: ServiceStatus['incidents'], text?: string): ServiceStatus => ({ ...base, level, incidents: incidents.slice(0, 4), text: text || (level === 'ok' ? 'All systems normal' : incidents[0]?.name ?? 'Reporting a problem') })
  if (s.kind === 'gcp') {
    const open = (JSON.parse(raw) as { external_desc?: string; begin?: string; end?: string; severity?: string; uri?: string; most_recent_update?: { text?: string } }[]).filter((i) => i.begin && !i.end)
    return made(!open.length ? 'ok' : open.some((i) => i.severity === 'high') ? 'major' : 'minor', open.map((i) => ({ name: clip(plain(i.external_desc ?? 'Incident'), 160), since: i.begin, url: i.uri ? `${s.url}/${i.uri}` : s.url })))
  }
  if (s.kind === 'slack') {
    const j = JSON.parse(raw) as { status?: string; active_incidents?: { title?: string; type?: string; date_created?: string; url?: string }[] }
    const open = j.active_incidents ?? []
    return made(!open.length ? 'ok' : open.some((i) => i.type === 'outage') ? 'major' : open.every((i) => i.type === 'notice' || i.type === 'maintenance') ? 'maintenance' : 'minor', open.map((i) => ({ name: i.title ?? 'Incident', since: i.date_created, url: i.url })))
  }
  if (s.kind === 'rss') {
    if (!/<(rss|feed|channel)\b/i.test(raw)) throw new Error('not a status feed')
    const items = (raw.match(/<item\b[\s\S]*?<\/item>/gi) ?? []).map((x) => ({ name: plain(x.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? ''), t: new Date(plain(x.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] ?? '')), note: clip(plain(plain(x.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] ?? '')), 240) }))
    // These feeds list an event until it is marked resolved, and keep old ones below it.
    const open = items.filter((i) => i.name && +now - +i.t < 24 * 3600e3 && !/resolved|operating normally|mitigated/i.test(i.name))
    return made(open.length ? 'minor' : 'ok', open.map((i) => ({ name: clip(i.name, 160), since: i.t.toISOString(), url: s.url, note: i.note })))
  }
  const j = JSON.parse(raw) as { status?: { indicator?: string; description?: string }; incidents?: { name?: string; status?: string; impact?: string; started_at?: string; created_at?: string; shortlink?: string; incident_updates?: { body?: string }[] }[] }
  if (!j.status) throw new Error('no status in the page')
  const open = (j.incidents ?? []).filter((i) => i.status !== 'resolved' && i.status !== 'postmortem')
  const ind = j.status.indicator ?? 'none'
  const level: ServiceStatus['level'] = ind === 'critical' ? 'critical' : ind === 'major' ? 'major' : ind === 'maintenance' ? 'maintenance' : ind === 'minor' || open.some((i) => i.impact && i.impact !== 'none') ? 'minor' : 'ok'
  return made(level, open.map((i) => ({ name: clip(plain(i.name ?? 'Incident'), 160), since: i.started_at ?? i.created_at, url: i.shortlink, note: i.incident_updates?.[0]?.body ? clip(plain(i.incident_updates[0].body), 240) : undefined })), level === 'ok' ? undefined : j.status.description)
}

// ---------- security ----------

interface KevRow { cveID: string; vendorProject: string; product: string; vulnerabilityName: string; dateAdded: string; shortDescription: string; dueDate: string; knownRansomwareCampaignUse?: string }
/** CISA's list of security holes known to be in use by attackers, with the date federal agencies must patch by. */
export function parseExploits(raw: string, now = new Date()): ByteData['exploits'] {
  const j = JSON.parse(raw) as { dateReleased?: string; count?: number; vulnerabilities?: KevRow[] }
  const all = [...(j.vulnerabilities ?? [])].sort((a, b) => b.dateAdded.localeCompare(a.dateAdded))
  const months: [string, number][] = Array.from({ length: 12 }, (_, i) => [new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1)).toISOString().slice(0, 7), 0])
  for (const v of all) {
    const m = months.find(([k]) => k === v.dateAdded.slice(0, 7))
    if (m) m[1]++
  }
  const from = new Date(+now - 90 * 864e5).toISOString().slice(0, 10)
  const by = new Map<string, number>()
  for (const v of all) if (v.dateAdded >= from) by.set(v.vendorProject, (by.get(v.vendorProject) ?? 0) + 1)
  return {
    asOf: j.dateReleased ?? '',
    total: j.count ?? all.length,
    months,
    vendors: [...by].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10),
    list: all.slice(0, 60).map((v) => ({ cve: v.cveID, vendor: v.vendorProject, product: v.product, name: v.vulnerabilityName, what: clip(v.shortDescription, 420), added: v.dateAdded, due: v.dueDate, ransomware: v.knownRansomwareCampaignUse === 'Known' })),
  }
}

// ---------- discussions ----------

const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}
export function parseHN(raw: string): Talk[] {
  const { hits = [] } = JSON.parse(raw) as { hits?: { objectID: string; title?: string; url?: string; points?: number; num_comments?: number; created_at?: string }[] }
  return hits.filter((h) => h.title && h.created_at).map((h) => {
    const talk = `https://news.ycombinator.com/item?id=${h.objectID}`
    return { id: `hn-${h.objectID}`, site: 'hn', title: h.title!, url: h.url || talk, talk, points: h.points ?? 0, comments: h.num_comments ?? 0, at: new Date(h.created_at!).toISOString(), host: h.url ? host(h.url) : 'news.ycombinator.com' }
  })
}
export function parseLobsters(raw: string): Talk[] {
  const list = JSON.parse(raw) as { short_id: string; title: string; url?: string; score?: number; comment_count?: number; created_at: string; comments_url?: string; short_id_url?: string }[]
  if (!Array.isArray(list)) return []
  return list.map((h) => {
    const talk = h.comments_url ?? h.short_id_url ?? `https://lobste.rs/s/${h.short_id}`
    return { id: `lo-${h.short_id}`, site: 'lobsters', title: h.title, url: h.url || talk, talk, points: h.score ?? 0, comments: h.comment_count ?? 0, at: new Date(h.created_at).toISOString(), host: h.url ? host(h.url) : 'lobste.rs' }
  })
}
