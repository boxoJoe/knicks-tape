// Currents' front page: how every grid is running right now, what is due or
// meeting today, what the trade press is covering, then the ranked news.
import { useEffect, useMemo, useState } from 'react'
import { Chips } from '../../components/ui'
import { PostRow } from '../../components/Social'
import { SourceBar } from '../../components/SourceBar'
import { ISOS, ISO_WORDS, type IsoId } from '../../data/currents'
import { CURRENTS_REFRESH_MS } from '../../data/currents-state'
import { sourceById } from '../../data/sources'
import type { Story, StoryTag } from '../../data/types'
import { ago } from '../../lib/time'
import { useApp } from '../../state'
import { MostCovered } from '../register/Briefing'
import { burstIds, ExtLink, Mod, outletOf, StoryList } from '../register/parts'
import { searchFor } from '../Search'
import { STRESS_COLOR } from '../../data/currents-grid'
import { useDiagnosis } from './Diagnosis'
import { fmtClock, fmtDay, fmtGW, fmtPrice, MastArt, nowValue, untilLabel, useCurrentsStories, valueAt } from './parts'

export const CUR_DESKS: { id: 'all' | StoryTag; label: string }[] = [
  { id: 'all', label: 'Top' },
  { id: 'breaking', label: 'Breaking' },
  { id: 'ferc', label: 'FERC' },
  { id: 'rto', label: 'RTOs & ISOs' },
  { id: 'reliability', label: 'Reliability' },
  { id: 'markets', label: 'Markets & prices' },
  { id: 'transmission', label: 'Transmission' },
  { id: 'loads', label: 'Data centers & load' },
  { id: 'planning', label: 'Planning' },
  { id: 'gas', label: 'Gas & fuel' },
  { id: 'policy', label: 'Policy & states' },
]

function useClock(ms = 30000) {
  const [, set] = useState(0)
  useEffect(() => {
    const id = setInterval(() => set((n) => n + 1), ms)
    return () => clearInterval(id)
  }, [ms])
}

/** One tile per grid operator: condition, load against the day-ahead forecast, the lead hub price. */
export function GridBoard({ go }: { go: (r: string) => void }) {
  const { cur, setIsoPick } = useApp()
  const diag = useDiagnosis()
  return (
    <div className="cur-board" role="list">
      {ISOS.map((i) => {
        const s = cur.isos[i.id]
        const load = nowValue(s?.load?.actual)
        const t = s?.load?.actual.at(-1)?.t
        const fc = t ? valueAt(s?.load?.dayAhead?.length ? s.load.dayAhead : s?.load?.latest, t) : undefined
        const miss = load && fc ? ((load - fc) / fc) * 100 : undefined
        const hub = s?.prices[0]
        const has = !!s && (s.prices.length > 0 || !!s.load?.actual.length)
        const score = diag[i.id].score
        const level = has ? (['normal', 'watch', 'alert', 'emergency'] as const)[score] : undefined
        return (
          <button
            key={i.id}
            role="listitem"
            className={`cur-tile ${level ?? 'none'}`}
            style={{ ['--iso' as string]: i.color }}
            onClick={() => {
              setIsoPick(i.id)
              go('cur-grid')
            }}
          >
            <span className="cur-tile-h">
              <b>{i.short}</b>
              <i style={{ background: has ? STRESS_COLOR[score] : 'transparent' }} title={diag[i.id].lead?.why ?? s?.status?.title} />
            </span>
            <strong>{fmtGW(load)}</strong>
            <small>{has && diag[i.id].lead ? `${diag[i.id].lead!.label}: ${diag[i.id].lead!.value}` : miss !== undefined ? `${miss >= 0 ? '+' : '−'}${Math.abs(miss).toFixed(1)}% vs forecast` : load ? 'load now' : 'load —'}</small>
            <small className="cur-tile-p">{hub ? `${hub.label.replace(/ hub$/, '')} ${fmtPrice(hub.rt)}` : ''}</small>
          </button>
        )
      })}
    </div>
  )
}

function Masthead() {
  const { cur, feed } = useApp()
  useClock()
  const stamp = [feed.updatedAt, cur.updatedAt].filter(Boolean).sort().at(-1) ?? null
  const next = stamp ? Math.max(0, Math.ceil((new Date(stamp).getTime() + CURRENTS_REFRESH_MS - Date.now()) / 60000)) : null
  const diag = useDiagnosis()
  const stressed = ISOS.filter((i) => diag[i.id].score >= 2 && (cur.isos[i.id]?.prices.length || cur.isos[i.id]?.load?.actual.length))
  const due = cur.filings.filter((f) => f.comment && new Date(f.comment).getTime() > Date.now() && new Date(f.comment).getTime() < Date.now() + 7 * 864e5).length
  const meetings = cur.meetings.filter((m) => new Date(m.start).toDateString() === new Date().toDateString()).length
  return (
    <header className="hero cur-hero">
      <MastArt />
      <div className="cur-mast">
        <p className="cur-dateline">{new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p>
        <h1>Currents</h1>
        <p className="cur-edition">
          Grid · FERC · Markets{stamp ? ` · Updated ${fmtClock(stamp)}` : ''}
          {next !== null && <span> · next in {next || '<1'} min</span>}
        </p>
      </div>
      <div className="strip cur-strip">
        <div>
          <span>Grid conditions</span>
          <b>{stressed.length ? `${stressed.length} strained` : 'All calm'}</b>
          <small>{stressed.length ? stressed.map((i) => i.short).join(', ') : `${ISOS.filter((i) => cur.isos[i.id]?.prices.length || cur.isos[i.id]?.load?.actual.length).length} of 7 operators reporting`}</small>
        </div>
        <div>
          <span>FERC deadlines</span>
          <b>{due}</b>
          <small>comment dates this week</small>
        </div>
        <div>
          <span>Meetings</span>
          <b>{meetings}</b>
          <small>stakeholder meetings today</small>
        </div>
      </div>
    </header>
  )
}

function Breaking({ stories, open }: { stories: Story[]; open: (s: Story) => void }) {
  const { cur } = useApp()
  const hot = stories.filter((s) => s.tags.includes('breaking') && Date.now() - new Date(s.publishedAt).getTime() < 3 * 3600e3).slice(0, 2)
  const emergencies = ISOS.map((i) => ({ i, s: cur.isos[i.id]?.status })).filter((x) => x.s && (x.s.level === 'emergency' || x.s.level === 'alert'))
  if (!hot.length && !emergencies.length) return null
  return (
    <div className="reg-breaking cur-breaking" role="status">
      <b>{emergencies.length ? 'Grid alert' : 'Breaking'}</b>
      <div>
        {emergencies.map(({ i, s }) => (
          <span key={i.id} className="cur-alert-line">
            <strong>{i.short}: {s!.title}</strong> {s!.note && <small>{s!.note}</small>}
          </span>
        ))}
        {hot.map((s) => (
          <button key={s.id} onClick={() => open(s)}>
            {s.title} <small>{outletOf(s)} · {ago(s.publishedAt)}</small>
          </button>
        ))}
      </div>
    </div>
  )
}

/** Today and the days just ahead: comment deadlines, meetings, the open meeting. */
export function Agenda({ go, days = 3, limit = 8 }: { go: (r: string) => void; days?: number; limit?: number }) {
  const { cur } = useApp()
  const end = Date.now() + days * 864e5
  const items = useMemo(() => {
    const out: { t: string; kind: 'deadline' | 'meeting' | 'ferc'; title: string; sub: string; url?: string; org?: string }[] = []
    // the dockets the market follows most: anything filed by an RTO/ISO, and rulemakings
    for (const f of cur.filings) {
      if (!f.comment) continue
      const t = new Date(f.comment).getTime()
      if (t < Date.now() || t > end) continue
      if (!f.iso && !/^(RM|AD|EL)/.test(f.docket)) continue
      out.push({ t: f.comment, kind: 'deadline', title: `${f.docket}: ${f.applicant}`, sub: f.description, url: f.url, org: f.iso })
    }
    for (const d of cur.ferc) if (d.commentsClose && new Date(`${d.commentsClose}T22:00:00Z`).getTime() > Date.now() && new Date(`${d.commentsClose}T22:00:00Z`).getTime() < end) out.push({ t: `${d.commentsClose}T22:00:00Z`, kind: 'deadline', title: `Comments due: ${d.title}`, sub: d.dockets.join(', '), url: d.url })
    for (const m of cur.meetings) {
      const t = new Date(m.start).getTime()
      if (t < Date.now() - 3 * 3600e3 || t > end) continue
      out.push({ t: m.start, kind: m.org === 'FERC' ? 'ferc' : 'meeting', title: m.title, sub: `${m.org === 'ISONE' ? 'ISO-NE' : m.org}${m.allDay ? '' : ` · ${fmtClock(m.start)}`}${m.location ? ` · ${m.location}` : ''}`, url: m.url, org: m.org })
    }
    return out.sort((a, b) => a.t.localeCompare(b.t))
  }, [cur, end])
  if (!items.length) return null
  return (
    <Mod title="On the calendar" note={`Deadlines and meetings, next ${days} days`} action={<button className="reg-more" onClick={() => go('cur-dockets')}>All deadlines</button>}>
      <ul className="cur-agenda">
        {items.slice(0, limit).map((x, i) => (
          <li key={i} className={x.kind}>
            <span className="cur-when">
              <b>{fmtDay(x.t, { weekday: 'short' })}</b>
              <small>{x.kind === 'deadline' ? untilLabel(x.t) : x.title.length && !/T12:00/.test(x.t) ? fmtClock(x.t) : ''}</small>
            </span>
            <span className="cur-what">
              <i className="cur-kind">{x.kind === 'deadline' ? 'Due' : x.kind === 'ferc' ? 'FERC' : 'Meeting'}</i>
              {x.url ? <ExtLink href={x.url}>{x.title}</ExtLink> : <strong>{x.title}</strong>}
              <small>{x.sub}</small>
            </span>
          </li>
        ))}
      </ul>
      {items.length > limit && <button className="reg-more" onClick={() => go('cur-meetings')}>{items.length - limit} more on the calendar</button>}
    </Mod>
  )
}

/** Which grid operators the news is about today. */
function IsoCoverage({ stories }: { stories: Story[] }) {
  const day = stories.filter((s) => Date.now() - new Date(s.publishedAt).getTime() < 2 * 864e5)
  const rows = ISOS.map((i) => ({ i, n: day.filter((s) => ISO_WORDS[i.id as IsoId].test(`${s.title} ${s.dek ?? ''}`)).length })).sort((a, b) => b.n - a.n)
  const max = Math.max(1, ...rows.map((r) => r.n))
  return (
    <Mod title="Who's in the news" note="Stories naming each operator, last 48 hours">
      <div className="bars">
        {rows.map(({ i, n }) => (
          <div key={i.id} className="bar">
            <span className="bar-l">{i.short}</span>
            <span className="bar-t">
              <i style={{ width: `${(n / max) * 100}%`, background: i.color }} />
            </span>
            <b>{n}</b>
          </div>
        ))}
      </div>
    </Mod>
  )
}

function Following({ stories, pick }: { stories: Story[]; pick: (q: string) => void }) {
  const { teamFollows, toggleTeamFollow } = useApp()
  const rows = teamFollows.map((f) => {
    const terms = f.toLowerCase().split(/\s+/)
    const hits = stories.filter((s) => terms.every((t) => `${s.title} ${s.dek ?? ''} ${outletOf(s)}`.toLowerCase().includes(t)))
    return { f, n: hits.filter((s) => Date.now() - new Date(s.publishedAt).getTime() < 864e5).length, top: hits[0] }
  })
  if (!rows.length) return null
  return (
    <Mod title="Following" note="Your topics, last 24 hours">
      <ul className="reg-follows">
        {rows.map(({ f, n, top }) => (
          <li key={f}>
            <button className="reg-follow" onClick={() => pick(f)}>
              <span>
                <strong>{f}</strong>
                <b>{n}</b>
              </span>
              <small>{top ? `${top.title} · ${outletOf(top)}, ${ago(top.publishedAt)}` : 'Nothing filed yet'}</small>
            </button>
            <button className="reg-unfollow" onClick={() => toggleTeamFollow(f)} aria-label={`Stop following ${f}`}>×</button>
          </li>
        ))}
      </ul>
    </Mod>
  )
}

export function CurrentsToday({ open, activeId, wide, go }: { open: (s: Story) => void; activeId?: string; wide: boolean; go: (r: string) => void }) {
  const app = useApp()
  const raw = useCurrentsStories()
  // Brattle has its own tab; the front page is the industry's news.
  const all = useMemo(() => raw.filter((s) => !(s.tags.includes('brattle') && s.tags.length === 1)), [raw])
  const [desk, setDesk] = useState<'all' | StoryTag>('all')
  const [src, setSrc] = useState('all')
  const byDesk = useMemo(() => (desk === 'all' ? all : all.filter((s) => s.tags.includes(desk))), [all, desk])
  const list = src === 'all' ? byDesk : byDesk.filter((s) => (s.outlet ? `g:${s.outlet}` : s.sourceId) === src)
  const sourceOpts = useMemo(() => {
    const m = new Map<string, { id: string; label: string; count: number; sourceId: string }>()
    for (const s of byDesk) {
      const id = s.outlet ? `g:${s.outlet}` : s.sourceId
      const c = m.get(id) ?? { id, label: s.outlet ?? sourceById(s.sourceId).name, count: 0, sourceId: s.sourceId }
      c.count++
      m.set(id, c)
    }
    return [...m.values()]
  }, [byDesk])
  const posts = app.feed.posts.slice(0, 5)
  const beat = posts.length > 0 && (
    <Mod title="The beat" note="Reporters and analysts on Bluesky" action={<button className="reg-more" onClick={() => go('cur-beat')}>All posts</button>}>
      <div className="posts">{posts.map((p) => <PostRow key={p.id} p={p} />)}</div>
    </Mod>
  )
  const top = desk === 'all' && src === 'all'
  return (
    <div className="screen today cur-front">
      <Masthead />
      <GridBoard go={go} />
      <Breaking stories={all} open={open} />
      <Agenda go={go} />
      <Following stories={all} pick={(f) => searchFor('currents', f, app.setSearchQ)} />
      {top && <MostCovered stories={all} open={open} />}
      <div className="filters">
        <Chips value={desk} options={CUR_DESKS} onChange={(d) => { setDesk(d); setSrc('all') }} />
        <SourceBar value={src} options={sourceOpts} total={byDesk.length} onChange={setSrc} />
      </div>
      <StoryList stories={list} open={open} activeId={activeId} limit={120} empty="Nothing on this desk yet. Feeds refresh every 5 minutes." interleave={top ? { 4: <IsoCoverage stories={all} />, 8: !wide && beat } : undefined} />
    </div>
  )
}

/** Right-hand column on the wide layout: the calendar and the beat. */
export function CurrentsRail({ go, open }: { go: (r: string) => void; open: (s: Story) => void }) {
  const app = useApp()
  const stories = useCurrentsStories()
  const latest = useMemo(() => [...stories].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 10), [stories])
  const burst = burstIds(stories, outletOf)
  return (
    <div className="rail reg-rail cur-rail">
      <Agenda go={go} days={7} limit={12} />
      <Mod title="Latest" note="Newest first" action={<button className="reg-more" onClick={() => go('cur-news')}>All news</button>}>
        <ul className="cur-latest">
          {latest.map((s) => (
            <li key={s.id}>
              <button onClick={() => open(s)}>
                <small>
                  {fmtClock(s.publishedAt)} · {outletOf(s)}
                  {burst.has(s.id) ? ' · breaking' : ''}
                </small>
                {s.title}
              </button>
            </li>
          ))}
        </ul>
      </Mod>
      {app.feed.posts.length > 0 && (
        <Mod title="The beat" action={<button className="reg-more" onClick={() => go('cur-beat')}>All posts</button>}>
          <div className="posts">{app.feed.posts.slice(0, 4).map((p) => <PostRow key={p.id} p={p} />)}</div>
        </Mod>
      )}
    </div>
  )
}
