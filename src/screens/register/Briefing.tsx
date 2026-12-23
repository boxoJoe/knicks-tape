// The Register's front page: masthead, breaking bar, what every outlet is
// covering, desk filters, then the ranked news (Knicks Tape rows and reader).
import { useEffect, useMemo, useState } from 'react'
import { Cols } from '../../components/Cols'
import { AccessBadge, Chips, Monogram } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { PostRow } from '../../components/Social'
import { SourceBar } from '../../components/SourceBar'
import { BreakingRows, VersionList } from '../../components/Topics'
import { clusterStories, CONFLICTS, REGIONS, type Cluster, type RegisterData } from '../../data/register'
import { longReads } from '../../data/register-quality'
import { sourceById } from '../../data/sources'
import { frontPage } from '../../data/storytools'
import type { Story, StoryTag } from '../../data/types'
import { useApp } from '../../state'
import { ago } from '../../lib/time'
import { searchFor } from '../Search'
import { arrivedAt, Bars, DESK_COLOR, DESKS, fmtDate, fmtTime, hourly, MastArt, matcher, Mod, outletOf, pct, QuoteTile, Spark, StoryList, useRegisterPosts, useRegisterStories, type Desk, askConflict } from './parts'
import { useWire, WireList } from './Wire'
import { REGISTER_REFRESH_MS } from '../../data/register-state'

function useClock(ms = 30000) {
  const [, set] = useState(0)
  useEffect(() => {
    const id = setInterval(() => set((n) => n + 1), ms)
    return () => clearInterval(id)
  }, [ms])
}

function Masthead({ stories }: { stories: Story[] }) {
  const { reg, feed } = useApp()
  useClock()
  const stamp = [feed.updatedAt, reg.updatedAt].filter(Boolean).sort().at(-1) ?? null
  const next = stamp ? Math.max(0, Math.ceil((new Date(stamp).getTime() + REGISTER_REFRESH_MS - Date.now()) / 60000)) : null
  const lastHour = stories.filter((s) => Date.now() - new Date(s.publishedAt).getTime() < 3600e3).length
  const bigQuakes = reg.quakes.filter((q) => q.mag >= 6 && Date.now() - new Date(q.time).getTime() < 864e5).length
  const severe = reg.alerts.filter((a) => a.severity === 'Extreme').length
  const vote = reg.votes[0]
  return (
    <header className="hero reg-hero">
      <MastArt />
      <div className="reg-mast">
        <h1>The Register</h1>
        <p className="reg-edition">
          {new Date().toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
          {stamp ? ` · ${new Date(stamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}
          {next !== null && <span> · next {next || '<1'}m</span>}
        </p>
      </div>
      <div className="strip reg-strip">
        <div>
          <span>Last hour</span>
          <b>{lastHour}</b>
          <small>stories filed</small>
        </div>
        <div>
          <span>Congress</span>
          <b>{vote ? `${vote.yea}–${vote.nay}` : '—'}</b>
          <small>{vote ? `${vote.chamber} · ${vote.result || vote.question}` : 'No recent votes'}</small>
        </div>
        <div>
          <span>Alerts</span>
          <b>{severe + bigQuakes}</b>
          <small>{severe} extreme wx · {bigQuakes} M6+ quakes</small>
        </div>
      </div>
    </header>
  )
}

function Breaking({ topics, open }: { topics: Cluster[]; open: (s: Story) => void }) {
  if (!topics.length) return null
  return (
    <div className="reg-breaking" role="status">
      <b>Breaking</b>
      <div>
        <BreakingRows topics={topics} open={open} outlet={outletOf} />
      </div>
    </div>
  )
}

/** The stories every newsroom is on right now: one row per story, outlets counted.
 *  Tap a row to drop down every outlet covering it; tap an outlet to read its version. */
export function MostCovered({ clusters, open, hours = 12, outlet = outletOf }: { clusters: Cluster[]; open: (s: Story) => void; hours?: number; outlet?: (s: Story) => string }) {
  const [expanded, setExpanded] = useState<string | null>(null)
  if (!clusters.length) return null
  const max = clusters[0].outlets.length
  return (
    <Mod title="Most covered now" note={`Outlets on the same story, last ${hours >= 48 ? `${Math.round(hours / 24)} days` : `${hours} hours`}`}>
      <ol className="reg-clusters">
        {clusters.map((c, i) => {
          const on = expanded === c.lead.id
          return (
            <li key={c.lead.id} className={on ? 'on' : undefined}>
              <button aria-expanded={on} onClick={() => setExpanded(on ? null : c.lead.id)}>
                <span className="rank">{i + 1}</span>
                <span className="body">
                  <strong>{c.lead.title}</strong>
                  <span className="reg-meter">
                    <i style={{ width: `${(c.outlets.length / max) * 100}%` }} />
                  </span>
                  <small>
                    {c.outlets.length} outlets · {on ? 'tap to close' : `${c.outlets.slice(0, 3).join(', ')}${c.outlets.length > 3 ? '…' : ''}`}
                  </small>
                </span>
                <span className="chev" aria-hidden="true">{on ? '▴' : '▾'}</span>
              </button>
              {on && <VersionList stories={c.stories} open={open} outlet={outlet} />}
            </li>
          )
        })}
      </ol>
    </Mod>
  )
}

/** Pieces worth sitting down with: one lead, then a row per outlet, with room to save them for later. */
export function LongReads({ stories, open, activeId, onAll, title = 'Long reads', note = 'Magazine features, last 10 days' }: { stories: Story[]; open: (s: Story) => void; activeId?: string; onAll: () => void; title?: string; note?: string }) {
  const app = useApp()
  if (stories.length < 3) return null
  return (
    <Mod title={title} note={note} className="reg-long" action={<button className="reg-more" onClick={onAll}>See all</button>}>
      <Cols max={2} down>
        {stories.slice(0, 6).map((s, i) => {
          const saved = app.saved.has(s.id)
          return (
            <article key={s.id} className={`reg-long-row${i === 0 ? ' lead' : ''}${s.id === activeId ? ' on' : ''}`}>
              <button className="reg-long-main" onClick={() => open(s)}>
                <span className="reg-long-src">
                  <Monogram sourceId={s.sourceId} size={22} />
                  <b>{outletOf(s)}</b>
                  <span>{s.minutes ? `${s.minutes} min` : ago(s.publishedAt)}</span>
                  <AccessBadge story={s} subscribed={app.subscribed} />
                </span>
                <strong>{s.title}</strong>
                {s.dek && <span className="reg-long-dek">{s.dek}</span>}
              </button>
              <button className={saved ? 'save on' : 'save'} onClick={() => app.toggleSaved(s)} aria-label={saved ? 'Remove from saved' : 'Save for later'} aria-pressed={saved}>
                <Icon name="saved" size={20} />
              </button>
            </article>
          )
        })}
      </Cols>
    </Mod>
  )
}

export function DeskBoard<D extends string = Desk>({ stories, desk, setDesk, desks = DESKS as { id: D; label: string }[], colors = DESK_COLOR, tone = '#c8102e' }: { stories: Story[]; desk: D; setDesk: (d: D) => void; desks?: { id: D; label: string }[]; colors?: Partial<Record<StoryTag, string>>; tone?: string }) {
  const day = stories.filter((s) => Date.now() - new Date(s.publishedAt).getTime() < 864e5)
  const rows = desks.filter((d) => d.id !== 'all' && d.id !== 'feature')
    .map((d) => ({ id: d.id, label: d.label, value: day.filter((s) => s.tags.includes(d.id as StoryTag)).length, color: colors[d.id as StoryTag] }))
    .sort((a, b) => b.value - a.value)
  return (
    <Mod title="Today's news, by desk" note={<span className="reg-vol">Stories per hour <Spark values={hourly(stories)} w={110} h={26} color={tone} /></span>}>
      <Bars rows={rows} active={desk} onPick={(id) => setDesk((id === desk ? 'all' : id) as D)} />
    </Mod>
  )
}

function Conflicts({ stories, go }: { stories: Story[]; go: (r: string) => void }) {
  const { reg } = useApp()
  const day = stories.filter((s) => Date.now() - new Date(s.publishedAt).getTime() < 864e5)
  const rows = CONFLICTS.map((c) => ({ c, n: day.filter((s) => c.re.test(s.title)).length, pulse: reg.pulse[c.id] ?? [] })).sort((a, b) => b.n - a.n)
  return (
    <Mod title="Conflict watch" note="Stories today · share of our coverage, 7 days" action={<button className="reg-more" onClick={() => go('reg-world')}>World desk</button>}>
      <div className="reg-conflicts mini">
        {rows.slice(0, 4).map(({ c, n, pulse }) => (
          <button
            key={c.id}
            className="reg-conflict"
            onClick={() => {
              askConflict(c.id)
              go('reg-world')
            }}
          >
            <span>
              <strong>{c.short}</strong>
              <small>{n} today</small>
            </span>
            <Spark values={pulse} w={90} h={28} color="#c8102e" />
          </button>
        ))}
      </div>
    </Mod>
  )
}

function Odds({ go }: { go: (r: string) => void }) {
  const { reg } = useApp()
  const top = reg.markets.slice(0, 3)
  if (!top.length) return null
  return (
    <Mod title="The odds" note="Prediction markets, live" action={<button className="reg-more" onClick={() => go('reg-signals')}>All signals</button>}>
      <div className="reg-markets">
        {top.map((m) => (
          <a key={m.id} className="reg-market" href={m.url} target="_blank" rel="noopener noreferrer">
            <strong>{m.title}</strong>
            {m.outcomes.slice(0, 2).map((o) => (
              <span key={o.label} className="odds">
                <span className="odds-l">{o.label}</span>
                <span className="odds-t">
                  <i style={{ width: pct(o.p) }} />
                </span>
                <b>{pct(o.p)}</b>
              </span>
            ))}
          </a>
        ))}
      </div>
    </Mod>
  )
}

/** Markets, rates, oil and the next reports, in one scrolling strip. */
export function EconomyStrip({ go }: { go?: (r: string) => void }) {
  const { reg } = useApp()
  const quotes = (reg.quotes ?? []).filter((q) => q.id !== 'us5')
  const next = (reg.econCalendar ?? []).filter((e) => new Date(e.date).getTime() > Date.now() - 3600e3).slice(0, 4)
  if (!quotes.length && !next.length) return null
  return (
    <Mod title="Economy" note="Daily closes: markets, rates, oil" action={go && <button className="reg-more" onClick={() => go('reg-signals')}>All signals</button>}>
      {quotes.length > 0 && <div className="reg-quotes">{quotes.map((q) => <QuoteTile key={q.id} q={q} />)}</div>}
      {next.length > 0 && (
        <ul className="reg-econ-cal">
          {next.map((e) => (
            <li key={e.date + e.label}>
              <b>{fmtDate(e.date, { weekday: 'short', month: 'short', day: 'numeric' })}</b> {e.label} <small>{fmtTime(e.date)}</small>
            </li>
          ))}
        </ul>
      )}
    </Mod>
  )
}

/** What landed while the reader was away: the stories most outlets picked up (minus those already up top), and official actions. */
export function Away({ fresh, shown, since, open, onShow, showing, onDone, also, outlet = outletOf }: { fresh: Story[]; shown: Set<string>; since: string; open: (s: Story) => void; onShow: () => void; showing: boolean; onDone: () => void; also: string[]; outlet?: (s: Story) => string }) {
  const awayH = (Date.now() - new Date(since).getTime()) / 3600e3
  const clusters = useMemo(() => (awayH >= 3 ? clusterStories(fresh.filter((s) => !shown.has(s.id)), Math.min(36, awayH + 1), outlet).slice(0, 5) : []), [fresh, shown, awayH, outlet])
  if (!fresh.length) return null
  const when = new Date(since).toLocaleString([], awayH > 20 ? { weekday: 'short', hour: 'numeric', minute: '2-digit' } : { hour: 'numeric', minute: '2-digit' })
  return (
    <section className="reg-since">
      <div className="reg-since-bar">
        <span>
          <b>{fresh.length} new</b> since you last looked ({when})
        </span>
        <button className={showing ? 'on' : undefined} onClick={onShow}>{showing ? 'Show everything' : 'Show only new'}</button>
        <button onClick={onDone} aria-label="Mark all as seen">Caught up</button>
      </div>
      {clusters.length > 0 && (
        <div className="reg-away">
          <h3 className="reg-h3">{awayH >= 6 ? 'While you were away' : 'Since then'}</h3>
          <ol>
            {clusters.map((c) => (
              <li key={c.lead.id}>
                <button onClick={() => open(c.lead)}>
                  {c.lead.title} <small>{c.outlets.length} outlets · {ago(c.lead.publishedAt)}</small>
                </button>
              </li>
            ))}
          </ol>
          {also.length > 0 && <p className="reg-sub">Also on the record: {also.join(', ')}.</p>}
        </div>
      )}
    </section>
  )
}

/** Official actions since then, for the Away panel. */
function onRecord(reg: RegisterData, since: string): string[] {
  const n = (k: number, w: string) => (k ? [`${k} ${w}${k > 1 ? 's' : ''}`] : [])
  return [
    ...n(reg.votes.filter((v) => v.date > since).length, 'roll call'),
    ...n(reg.docs.filter((d) => d.date > since && !/rule/i.test(d.kind)).length, 'presidential document'),
    ...n(reg.quakes.filter((q) => q.mag >= 6 && q.time > since).length, 'M6+ earthquake'),
  ]
}

/** Followed topics, each with its own row: how much was filed today and the newest headline. */
export function Following({ stories, pick, active = '', follows, toggle }: { stories: Story[]; pick: (q: string) => void; active?: string; follows: string[]; toggle: (q: string) => void }) {
  const rows = useMemo(
    () =>
      follows.map((f) => {
        const hits = stories.filter(matcher(f)).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
        return { f, n: hits.filter((s) => Date.now() - new Date(s.publishedAt).getTime() < 864e5).length, top: hits[0] }
      }),
    [follows, stories],
  )
  if (!rows.length) return null
  return (
    <Mod title="Following" note="Your topics, last 24 hours">
      <ul className="reg-follows">
        {rows.map(({ f, n, top }) => (
          <li key={f} className={active.toLowerCase() === f.toLowerCase() ? 'on' : undefined}>
            <button className="reg-follow" onClick={() => pick(active.toLowerCase() === f.toLowerCase() ? '' : f)}>
              <span>
                <strong>{f}</strong>
                <b>{n}</b>
              </span>
              <small>{top ? `${top.title} · ${outletOf(top)}, ${ago(top.publishedAt)}` : 'Nothing filed yet'}</small>
            </button>
            <button className="reg-unfollow" onClick={() => toggle(f)} aria-label={`Stop following ${f}`}>×</button>
          </li>
        ))}
      </ul>
    </Mod>
  )
}

export function Briefing({ open, activeId, wide, go }: { open: (s: Story) => void; activeId?: string; wide: boolean; go: (r: string) => void }) {
  const app = useApp()
  const all = useRegisterStories()
  const page = useMemo(() => frontPage(all, { outlet: outletOf, coveredLimit: 5 }), [all])
  const [desk, setDesk] = useState<Desk>('all')
  const [src, setSrc] = useState('all')
  // Search has its own tab now (Joe, 2026-12-20); a Following row opens it.
  const q = ''
  const [onlyNew, setOnlyNew] = useState(false)
  const since = app.regSince
  const fresh = useMemo(() => (since ? all.filter((s) => arrivedAt(s) > since && sourceById(s.sourceId).kind !== 'gov') : []), [all, since])
  const query = q.trim()
  const byDesk = useMemo(() => {
    // A search looks through every story on file, newest first.
    if (query.length >= 2) return all.filter(matcher(query)).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    if (onlyNew && since) return fresh
    if (desk === 'all') return all.filter((s) => sourceById(s.sourceId).kind !== 'gov')
    if (desk.startsWith('region:')) {
      const re = REGIONS.find((r) => `region:${r.id}` === desk)!.re
      return all.filter((s) => re.test(`${s.title} ${s.dek ?? ''}`))
    }
    if (desk === 'feature') return longReads(all, outletOf)
    return all.filter((s) => s.tags.includes(desk as StoryTag))
  }, [all, desk, query, onlyNew, since, fresh])
  const top = desk === 'all' && src === 'all' && query.length < 2 && !onlyNew
  const reads = useMemo(() => longReads(all, outletOf).filter((s) => !page.shown.has(s.id)), [all, page])
  const onShelf = useMemo(() => new Set(reads.slice(0, 6).map((s) => s.id)), [reads])
  // The front page leaves out what Breaking, Most covered and Long reads already carry; a chosen desk or source shows all it has.
  const list = top ? byDesk.filter((s) => !page.shown.has(s.id) && !onShelf.has(s.id)) : src === 'all' ? byDesk : byDesk.filter((s) => (s.outlet ? `g:${s.outlet}` : s.sourceId) === src)
  const sourceOpts = useMemo(() => {
    const m = new Map<string, { id: string; label: string; count: number; sourceId: string }>()
    for (const s of byDesk) {
      const id = s.outlet ? `g:${s.outlet}` : s.sourceId
      const cur = m.get(id) ?? { id, label: s.outlet ?? sourceById(s.sourceId).name, count: 0, sourceId: s.sourceId }
      cur.count++
      m.set(id, cur)
    }
    return [...m.values()]
  }, [byDesk])
  const posts = useRegisterPosts().slice(0, 6)
  const beat = posts.length > 0 && (
    <Mod title="On the wire" note="Newsrooms and reporters on Bluesky" action={<button className="reg-more" onClick={() => go('reg-beat')}>The beat</button>}>
      <div className="posts">{posts.map((p) => <PostRow key={p.id} p={p} />)}</div>
    </Mod>
  )
  return (
    <div className="screen today reg-front">
      <Masthead stories={all} />
      <Breaking topics={page.breaking} open={open} />
      {since && query.length < 2 && fresh.length > 0 && <Away fresh={fresh} shown={page.shown} since={since} open={open} showing={onlyNew} onShow={() => setOnlyNew(!onlyNew)} onDone={() => { setOnlyNew(false); app.markSeen() }} also={onRecord(app.reg, since)} />}
      <Following stories={all} pick={(f) => searchFor('register', f, app.setSearchQ)} active={query} follows={app.follows} toggle={app.toggleFollow} />
      {top && <MostCovered clusters={page.covered} open={open} />}
      {top && <LongReads stories={reads} open={open} activeId={activeId} onAll={() => { setDesk('feature'); setSrc('all') }} />}
      <div className="filters">
        {query.length < 2 && <Chips value={desk} options={[...DESKS, ...REGIONS.map((r) => ({ id: `region:${r.id}` as Desk, label: r.label }))]} onChange={(d) => { setDesk(d); setSrc('all'); setOnlyNew(false) }} />}
        <SourceBar value={src} options={sourceOpts} total={byDesk.length} onChange={setSrc} />
      </div>
      <StoryList
        stories={list}
        open={open}
        activeId={activeId}
        limit={query.length >= 2 ? 200 : 120}
        empty={query.length >= 2 ? `Nothing on file mentions “${query}”. Follow it and its row fills in when something is filed.` : undefined}
        interleave={
          top
            ? {
                3: <DeskBoard stories={all} desk={desk} setDesk={setDesk} />,
                7: !wide && beat,
                11: <Conflicts stories={all} go={go} />,
                14: <EconomyStrip go={go} />,
                16: <Odds go={go} />,
              }
            : undefined
        }
      />
    </div>
  )
}

/** Right-hand column on the wide layout, until a story is opened. */
export function RegisterRail({ go, open }: { go: (r: string) => void; open: (s: Story) => void }) {
  const { items } = useWire('all', 40)
  return (
    <div className="rail reg-rail">
      <Mod title="Live wire" note="Newest first" action={<button className="reg-more" onClick={() => go('reg-wire')}>Full wire</button>}>
        {items.length ? <WireList items={items} open={open} /> : <p className="empty sm">Nothing on the wire yet.</p>}
      </Mod>
      <Odds go={go} />
    </div>
  )
}
