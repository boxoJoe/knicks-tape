// Shared pieces of The Register: the brand mark, the masthead, sparklines,
// bars, desk filters and the story list (same rows and reader as Knicks Tape).
import { useMemo, type ReactNode } from 'react'
import { StoryRow, Empty } from '../../components/ui'
import { sourceById } from '../../data/sources'
import { isRoundup, offbeat, socialOutlet } from '../../data/adapters'
import { isByteLongRead, rankByte } from '../../data/byte-quality'
import { rankCurrents } from '../../data/currents-quality'
import { isLongRead, magFiller, rankRegister } from '../../data/register-quality'
import { clusterStories, type Quote } from '../../data/register'
import { sortOpinion } from '../../data/register-opinion'
import { markTwins, once } from '../../data/register-twins'
import { oneWsj, wsjName } from '../../data/register-wsj'
import type { Story, StoryTag } from '../../data/types'
import { Block, Cols } from '../../components/Cols'
import { useApp } from '../../state'
import { useFeed } from '../Today'
import { ago } from '../../lib/time'
import { clockText, dateText } from '../../lib/dates'
import { lastAnswer } from '../../lib/lastAnswer'
import '../../register.css'

export function RegisterMark({ size = 40 }: { size?: number }) {
  return (
    <svg className="reg-mark" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="23" fill="#0f1d33" />
      <circle cx="24" cy="24" r="19.5" fill="none" stroke="#efe6d2" strokeWidth="1.2" />
      {/* ledger rules */}
      <path d="M10 33.5h28M12 36.5h24" stroke="#c8102e" strokeWidth="2" strokeLinecap="round" />
      <text x="24" y="30.5" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontWeight="700" fontSize="22" fill="#efe6d2">R</text>
      <circle cx="24" cy="10.5" r="1.6" fill="#c8102e" />
    </svg>
  )
}

/** Masthead art: the Capitol dome over a globe's meridians, on newsprint. */
export function MastArt() {
  const meridians = [-60, -30, 0, 30, 60].map((x) => <ellipse key={x} cx="640" cy="230" rx={Math.abs(Math.cos((x * Math.PI) / 180)) * 150 + 1} ry="150" />)
  return (
    <svg className="mast-art" viewBox="0 0 800 170" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1" opacity="0.22">
        {meridians}
        {[0, 40, 80, 120].map((y) => <line key={y} x1="480" x2="800" y1={230 - y} y2={230 - y} />)}
      </g>
      <g fill="currentColor" opacity="0.9">
        {/* Capitol: wings, drum, colonnade, dome, lantern, statue */}
        <rect x="40" y="150" width="380" height="20" />
        <rect x="60" y="128" width="110" height="22" />
        <rect x="290" y="128" width="110" height="22" />
        <rect x="150" y="116" width="160" height="34" />
        <rect x="175" y="98" width="110" height="18" />
        {Array.from({ length: 12 }, (_, i) => <rect key={i} x={182 + i * 8.6} y="78" width="3" height="20" />)}
        <rect x="178" y="74" width="104" height="6" />
        <path d="M184 74 Q230 6 276 74 Z" />
        <rect x="222" y="22" width="16" height="14" />
        <rect x="228" y="8" width="4" height="14" />
        {Array.from({ length: 9 }, (_, i) => <rect key={`c${i}`} x={160 + i * 17} y="120" width="4" height="30" opacity="0.35" fill="#000" />)}
      </g>
    </svg>
  )
}

export function Spark({ values, w = 120, h = 32, color = 'currentColor', fill = true }: { values: number[]; w?: number; h?: number; color?: string; fill?: boolean }) {
  if (values.length < 2) return <svg width={w} height={h} aria-hidden="true" />
  const max = Math.max(...values, 0.0001)
  const min = Math.min(...values)
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 2 - ((v - min) / (max - min || 1)) * (h - 4)])
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')
  return (
    <svg className="spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {fill && <path d={`${d}L${w} ${h}L0 ${h}Z`} fill={color} opacity="0.14" />}
      <path d={d} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r="2.6" fill={color} />
    </svg>
  )
}

/** Horizontal bars: label, value, share of the largest. */
export function Bars({ rows, onPick, active }: { rows: { id: string; label: string; value: number; color?: string; note?: string }[]; onPick?: (id: string) => void; active?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <div className="bars">
      {rows.map((r) => (
        <button key={r.id} className={active === r.id ? 'bar on' : 'bar'} onClick={() => onPick?.(r.id)} disabled={!onPick}>
          <span className="bar-l">{r.label}</span>
          <span className="bar-t">
            <i style={{ width: `${(r.value / max) * 100}%`, background: r.color }} />
          </span>
          <b>{r.value}</b>
          {r.note && <small>{r.note}</small>}
        </button>
      ))}
    </div>
  )
}

/** Stories filed in the last N hours, in N buckets (for the volume sparkline). */
export function hourly(stories: Story[], hours = 24) {
  const now = Date.now()
  const b = new Array(hours).fill(0)
  for (const s of stories) {
    const h = Math.floor((now - new Date(s.publishedAt).getTime()) / 3600e3)
    if (h >= 0 && h < hours) b[hours - 1 - h]++
  }
  return b
}

export type Desk = 'all' | StoryTag | 'region:europe' | 'region:mideast' | 'region:asia' | 'region:africa' | 'region:americas'
export const DESKS: { id: Desk; label: string }[] = [
  { id: 'all', label: 'Top' },
  { id: 'breaking', label: 'Breaking' },
  { id: 'feature', label: 'Long reads' },
  { id: 'us', label: 'U.S.' },
  { id: 'world', label: 'World' },
  { id: 'congress', label: 'Congress' },
  { id: 'whitehouse', label: 'White House' },
  { id: 'courts', label: 'Courts' },
  { id: 'election', label: 'Elections' },
  { id: 'war', label: 'War & security' },
  { id: 'economy', label: 'Economy' },
  { id: 'tech', label: 'Tech & cyber' },
  { id: 'testimony', label: 'Testimony' },
]
export const DESK_COLOR: Partial<Record<StoryTag, string>> = { breaking: '#c8102e', us: '#1d4ed8', world: '#0e7490', congress: '#7c3aed', whitehouse: '#334155', courts: '#a16207', election: '#be185d', war: '#b91c1c', economy: '#15803d', tech: '#0369a1', testimony: '#9333ea' }

/** Outlets that all published the same story inside 45 minutes: that is breaking news, whatever the headline says. */
export function burstIds(list: Story[], outlet: (s: Story) => string) {
  const ids = new Map<string, number>()
  for (const c of clusterStories(list.filter((s) => !isRoundup(s.title)), 3, outlet)) {
    if (c.outlets.length < 4) continue
    const by = [...c.stories].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt))
    const t = by.map((s) => new Date(s.publishedAt).getTime())
    let hit = false
    for (let i = 0; i < by.length && !hit; i++) {
      const o = new Set<string>()
      for (let k = i; k < by.length && t[k] - t[i] <= 45 * 60e3; k++) o.add(outlet(by[k]))
      hit = o.size >= 4
    }
    if (hit && Date.now() - t.at(-1)! < 2 * 3600e3) for (const s of by) ids.set(s.id, c.outlets.length)
  }
  return ids
}

const registerFeed = lastAnswer((list: Story[]) => {
  // (morning newsletters have their own pane: MorningSheets.tsx)
  const clean = sortOpinion(oneWsj(list.filter((s) => !sourceById(s.sourceId).sheet)), outletOf)
    .filter((s) => !offbeat(s.title, s.tags) && !socialOutlet(s.outlet) && !magFiller(s))
    .map((s) => (isLongRead(s) ? { ...s, tags: [...s.tags, 'feature' as StoryTag] } : s))
  const burst = burstIds(clean.filter((s) => !s.tags.includes('opinion')), outletOf)
  return burst.size ? clean.map((s) => (burst.has(s.id) && !s.tags.includes('breaking') ? { ...s, tags: [...s.tags, 'breaking' as StoryTag] } : s)) : clean
})
// The Register lists an article once, however many headlines it ran under (Currents keeps its own rules).
const registerTwins = lastAnswer((list: Story[]) => markTwins(registerFeed(list), outletOf))
const registerOnce = lastAnswer((list: Story[]) => once(list))
const registerRanked = lastAnswer((list: Story[]) => rankRegister(list, outletOf))
// The front page and the desks are reporting. Magazine features keep their place on the Long reads shelf.
const reporting = lastAnswer((list: Story[]) => list.filter((s) => !s.tags.includes('opinion') || s.tags.includes('feature')))
const coverageRanked = lastAnswer((list: Story[]) => rankRegister(list, outletOf))
const reportingAll = lastAnswer((list: Story[]) => list.filter((s) => !s.tags.includes('opinion') || s.tags.includes('feature')))
const currentsRanked = lastAnswer((list: Story[]) => rankCurrents(list, outletOf))
// The Byte: the same steps with its own idea of a long read and its own ranking (byte-quality.ts). Its stories were cleaned at the feed.
const byteFeed = lastAnswer((list: Story[]) => {
  const clean = list.filter((s) => !socialOutlet(s.outlet)).map((s) => (isByteLongRead(s) ? { ...s, tags: [...s.tags, 'feature' as StoryTag] } : s))
  // Companies repeating their own news are not outlets covering it.
  const burst = burstIds(clean.filter((s) => !s.tags.includes('company')), outletOf)
  return burst.size ? clean.map((s) => (burst.has(s.id) && !s.tags.includes('breaking') ? { ...s, tags: [...s.tags, 'breaking' as StoryTag] } : s)) : clean
})
const byteTwins = lastAnswer((list: Story[]) => markTwins(byteFeed(list), outletOf))
const byteOnce = lastAnswer((list: Story[]) => once(list))
const byteRanked = lastAnswer((list: Story[]) => rankByte(list, outletOf))
const byteCoverage = lastAnswer((list: Story[]) => rankByte(list, outletOf))
/** Panes shared with the sports apps ask for these lists too, and there never use them. */
const useOwnDesk = () => {
  const { brand } = useApp()
  return brand === 'register' || brand === 'currents' || brand === 'byte'
}

/** The Register's stories, opinion included and tagged: sports and lifestyle items out, bursts of coverage flagged as breaking. */
export function useRegisterFeed() {
  const list = useFeed('all')
  const { brand } = useApp()
  return useMemo(() => (brand === 'register' ? registerOnce(registerTwins(list)) : brand === 'currents' ? registerFeed(list) : brand === 'byte' ? byteOnce(byteTwins(list)) : list), [list, brand])
}

/** The ranked stories with other outlets' copies of an article still in, for counting who is covering what. Never list these. */
export function useRegisterCoverage() {
  const list = useFeed('all')
  const { brand } = useApp()
  return useMemo(() => (brand === 'byte' ? byteCoverage(byteTwins(list)) : reportingAll(coverageRanked(registerTwins(list)))), [list, brand])
}

/** The Register's ranked stories: fresh, breaking first, the most reliable newsrooms boosted (register-quality.ts).
 *  Opinion pieces have their own tab and stay out, unless asked for (Search).
 *  Currents has its own ranking, by outlet and by subject (currents-quality.ts). */
export function useRegisterStories(withOpinion = false) {
  const list = useRegisterFeed()
  const on = useOwnDesk()
  const { brand } = useApp()
  return useMemo(() => (!on ? list : brand === 'currents' ? currentsRanked(list) : brand === 'byte' ? byteRanked(list) : withOpinion ? registerRanked(list) : reporting(registerRanked(list))), [list, on, brand, withOpinion])
}

/** Newsroom posts, minus the sports and lifestyle ones. */
export function useRegisterPosts() {
  const { feed, brand } = useApp()
  // (The Byte's reporters were already narrowed to posts about technology, robots playing soccer included)
  return useMemo(() => (brand === 'byte' ? feed.posts : feed.posts.filter((p) => !offbeat(p.text))), [feed.posts, brand])
}

/** Congress.gov's feed of bill numbers belongs on the Congress tab, not among the headlines. */
export const notCongressGov = (s: Story) => s.sourceId !== 'r-congress-floor' && !/\/\/(www\.)?congress\.gov\//.test(s.url) && !/congress\.gov/i.test(outletOf(s))

/** When a story reached the app: the build's first sighting, or its own timestamp. */
export const arrivedAt = (s: Story) => s.seenAt ?? s.publishedAt

/** Every word of the query appears in the headline, summary or outlet. "Quoted words" stay together. */
export function matcher(q: string) {
  const terms = (q.toLowerCase().match(/"[^"]+"|\S+/g) ?? []).map((t) => t.replace(/"/g, '')).filter(Boolean)
  return (s: Story) => {
    const hay = `${s.title} ${s.headlines?.join(' ') ?? ''} ${s.dek ?? ''} ${outletOf(s)}`.toLowerCase()
    return terms.length > 0 && terms.every((t) => hay.includes(t))
  }
}

const num = (q: Quote) => {
  const v = q.value
  const body = v >= 1000 ? v.toLocaleString(undefined, { maximumFractionDigits: v >= 10000 ? 0 : 1 }) : v.toFixed(2)
  return q.unit === '%' ? `${body}%` : q.unit === '$' ? `$${body}` : body
}
const move = (q: Quote) => {
  if (q.change === undefined) return ''
  const sign = q.change > 0 ? '+' : q.change < 0 ? '−' : ''
  // yields and rates move in points; prices in percent
  return q.unit === '%' ? `${sign}${Math.abs(q.change).toFixed(2)} pt` : `${sign}${Math.abs(q.pct ?? 0).toFixed(2)}%`
}
/** One reading on the economy strip: name, level, move and a month of closes. */
export function QuoteTile({ q }: { q: Quote }) {
  const dir = !q.change ? 'flat' : q.change > 0 ? 'up' : 'down'
  return (
    <div className={`reg-quote ${dir}`}>
      <span>{q.label}</span>
      <b>{num(q)}</b>
      <small>{move(q) || fmtDate(q.asOf)}</small>
      {q.spark && q.spark.length > 2 && <Spark values={q.spark} w={84} h={22} fill={false} />}
    </div>
  )
}

export const outletOf = (s: Story) => wsjName(s.outlet ?? sourceById(s.sourceId).name.replace(/: .*$/, '').replace(/ (Politics|World|Congress|News)$/, ''))

export function StoryList({ stories, open, activeId, limit, interleave, empty }: { stories: Story[]; open: (s: Story) => void; activeId?: string; limit?: number; interleave?: Record<number, ReactNode>; empty?: string }) {
  const app = useApp()
  const list = limit ? stories.slice(0, limit) : stories
  if (!list.length) return <Empty>{empty ?? 'Nothing here yet. Feeds refresh every 5 minutes.'}</Empty>
  return (
    <Cols className="feed" max={2}>
      {list.flatMap((s, i) => [
        <StoryRow key={s.id} story={s} subscribed={app.subscribed} saved={app.saved.has(s.id)} active={s.id === activeId} onOpen={() => open(s)} onSave={() => app.toggleSaved(s)} />,
        interleave?.[i] && (
          <Block key={`m${i}`} w={5}>
            {interleave[i]}
          </Block>
        ),
      ])}
    </Cols>
  )
}

export function Mod({ title, note, children, action, className }: { title: string; note?: ReactNode; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <section className={`module reg-mod${className ? ' ' + className : ''}`}>
      <header className="reg-mod-h">
        <h2 className="h2">{title}</h2>
        {note && <small>{note}</small>}
        {action}
      </header>
      {children}
    </section>
  )
}

export const updated = (iso?: string | null) => (iso ? `Updated ${ago(iso) === 'now' ? 'just now' : ago(iso) + ' ago'}` : 'Waiting for first update')

export function ExtLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a className={className ?? 'reg-link'} href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) => (iso ? dateText(iso, opts) : '')
export const fmtTime = (iso: string) => (iso ? clockText(iso) : '')
export const pct = (p: number) => `${Math.round(p * 100)}%`

// A conflict tapped on the front page opens the World desk on that conflict's stories.
let conflictAsk: string | null = null
export function askConflict(id: string) {
  conflictAsk = id
}
export function takeConflict(): string | null {
  const id = conflictAsk
  conflictAsk = null
  return id
}

// "All posts" on the front page opens the live wire on its Bluesky filter.
export type WireFilter = 'all' | 'breaking' | 'stories' | 'posts' | 'official'
let wireAsk: WireFilter | null = null
export function askWire(f: WireFilter) {
  wireAsk = f
}
export function takeWire(): WireFilter | null {
  const f = wireAsk
  wireAsk = null
  return f
}

// A reading in the top line opens Signals on the tab that holds it.
export type SignalsTab = 'ledger' | 'economy' | 'markets' | 'hazards' | 'cyber'
let signalsAsk: SignalsTab | null = null
export function askSignals(t: SignalsTab) {
  signalsAsk = t
}
export function takeSignals(): SignalsTab | null {
  const t = signalsAsk
  signalsAsk = null
  return t
}
