// The Register's front page: masthead, breaking bar, what every outlet is
// covering, desk filters, then the ranked news (Knicks Tape rows and reader).
import { useEffect, useMemo, useState } from 'react'
import { Chips } from '../../components/ui'
import { PostRow } from '../../components/Social'
import { SourceBar } from '../../components/SourceBar'
import { clusterStories, CONFLICTS, REGIONS } from '../../data/register'
import { sourceById } from '../../data/sources'
import type { Story, StoryTag } from '../../data/types'
import { useApp } from '../../state'
import { ago } from '../../lib/time'
import { Monogram } from '../../components/ui'
import { Bars, DESK_COLOR, DESKS, hourly, MastArt, Mod, outletOf, pct, Spark, StoryList, useRegisterStories, type Desk } from './parts'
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
        <p className="reg-dateline">{new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p>
        <h1>The Register</h1>
        <p className="reg-edition">
          News · Politics · World{stamp ? ` · Edition ${new Date(stamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}
          {next !== null && <span> · next in {next || '<1'} min</span>}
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

function Breaking({ stories, open }: { stories: Story[]; open: (s: Story) => void }) {
  const hot = stories.filter((s) => s.tags.includes('breaking') && Date.now() - new Date(s.publishedAt).getTime() < 3 * 3600e3).slice(0, 3)
  if (!hot.length) return null
  return (
    <div className="reg-breaking" role="status">
      <b>Breaking</b>
      <div>
        {hot.map((s) => (
          <button key={s.id} onClick={() => open(s)}>
            {s.title} <small>{outletOf(s)} · {ago(s.publishedAt)}</small>
          </button>
        ))}
      </div>
    </div>
  )
}

function Ticker({ items }: { items: Story[] }) {
  if (!items.length) return null
  const line = items.map((s) => (
    <span key={s.id}>
      <b>{outletOf(s).toUpperCase()}</b> {s.title}
    </span>
  ))
  return (
    <div className="ticker reg-ticker" aria-label="Latest headlines">
      <div className="ticker-run">
        {line}
        {line}
      </div>
    </div>
  )
}

/** The stories every newsroom is on right now: one row per story, outlets counted.
 *  Tap a row to drop down every outlet covering it; tap an outlet to read its version. */
export function MostCovered({ stories, open, limit = 5 }: { stories: Story[]; open: (s: Story) => void; limit?: number }) {
  const clusters = useMemo(() => clusterStories(stories, 12, outletOf).slice(0, limit), [stories, limit])
  const [expanded, setExpanded] = useState<string | null>(null)
  if (!clusters.length) return null
  const max = clusters[0].outlets.length
  return (
    <Mod title="Most covered now" note="Outlets on the same story, last 12 hours">
      <ol className="reg-clusters">
        {clusters.map((c, i) => {
          const on = expanded === c.lead.id
          // One row per outlet: its newest take on the story.
          const byOutlet = new Map<string, Story>()
          for (const s of [...c.stories].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))) if (!byOutlet.has(outletOf(s))) byOutlet.set(outletOf(s), s)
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
              {on && (
                <ul className="reg-outlets">
                  {[...byOutlet.entries()].map(([outlet, s]) => (
                    <li key={s.id}>
                      <button onClick={() => open(s)}>
                        <Monogram sourceId={s.sourceId} size={22} />
                        <span>
                          <small>
                            <b>{outlet}</b> · {ago(s.publishedAt)}
                          </small>
                          {s.title}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ol>
    </Mod>
  )
}

function DeskBoard({ stories, desk, setDesk }: { stories: Story[]; desk: Desk; setDesk: (d: Desk) => void }) {
  const day = stories.filter((s) => Date.now() - new Date(s.publishedAt).getTime() < 864e5)
  const rows = DESKS.filter((d) => d.id !== 'all')
    .map((d) => ({ id: d.id, label: d.label, value: day.filter((s) => s.tags.includes(d.id as StoryTag)).length, color: DESK_COLOR[d.id as StoryTag] }))
    .sort((a, b) => b.value - a.value)
  return (
    <Mod title="Today's news, by desk" note={<span className="reg-vol">Stories per hour <Spark values={hourly(stories)} w={110} h={26} color="#c8102e" /></span>}>
      <Bars rows={rows} active={desk} onPick={(id) => setDesk(id === desk ? 'all' : (id as Desk))} />
    </Mod>
  )
}

function Conflicts({ stories, go }: { stories: Story[]; go: (r: string) => void }) {
  const { reg } = useApp()
  const day = stories.filter((s) => Date.now() - new Date(s.publishedAt).getTime() < 864e5)
  const rows = CONFLICTS.map((c) => ({ c, n: day.filter((s) => c.re.test(s.title)).length, pulse: reg.pulse[c.id] ?? [] })).sort((a, b) => b.n - a.n)
  return (
    <Mod title="Conflict watch" note="Stories today · share of world coverage, 7 days" action={<button className="reg-more" onClick={() => go('reg-world')}>World desk</button>}>
      <div className="reg-conflicts mini">
        {rows.slice(0, 4).map(({ c, n, pulse }) => (
          <button key={c.id} className="reg-conflict" onClick={() => go('reg-world')}>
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

export function Briefing({ open, activeId, wide, go }: { open: (s: Story) => void; activeId?: string; wide: boolean; go: (r: string) => void }) {
  const app = useApp()
  const all = useRegisterStories()
  const [desk, setDesk] = useState<Desk>('all')
  const [src, setSrc] = useState('all')
  const byDesk = useMemo(() => {
    if (desk === 'all') return all.filter((s) => sourceById(s.sourceId).kind !== 'gov')
    if (desk.startsWith('region:')) {
      const re = REGIONS.find((r) => `region:${r.id}` === desk)!.re
      return all.filter((s) => re.test(`${s.title} ${s.dek ?? ''}`))
    }
    return all.filter((s) => s.tags.includes(desk as StoryTag))
  }, [all, desk])
  const list = src === 'all' ? byDesk : byDesk.filter((s) => (s.outlet ? `g:${s.outlet}` : s.sourceId) === src)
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
  const latest = useMemo(() => [...all].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 12), [all])
  const posts = app.feed.posts.slice(0, 6)
  const beat = posts.length > 0 && (
    <Mod title="On the wire" note="Newsrooms and reporters on Bluesky" action={<button className="reg-more" onClick={() => go('reg-beat')}>The beat</button>}>
      <div className="posts">{posts.map((p) => <PostRow key={p.id} p={p} />)}</div>
    </Mod>
  )
  const top = desk === 'all' && src === 'all'
  return (
    <div className="screen today reg-front">
      <Masthead stories={all} />
      <Ticker items={latest} />
      <Breaking stories={all} open={open} />
      {top && <MostCovered stories={all} open={open} />}
      <div className="filters">
        <Chips value={desk} options={[...DESKS, ...REGIONS.map((r) => ({ id: `region:${r.id}` as Desk, label: r.label }))]} onChange={(d) => { setDesk(d); setSrc('all') }} />
        <SourceBar value={src} options={sourceOpts} total={byDesk.length} onChange={setSrc} />
      </div>
      <StoryList
        stories={list}
        open={open}
        activeId={activeId}
        limit={120}
        interleave={
          top
            ? {
                3: <DeskBoard stories={all} desk={desk} setDesk={setDesk} />,
                7: !wide && beat,
                11: <Conflicts stories={all} go={go} />,
                16: <Odds go={go} />,
              }
            : undefined
        }
      />
    </div>
  )
}

/** Right-hand column on the wide layout, until a story is opened. */
export function RegisterRail({ go }: { go: (r: string) => void }) {
  const app = useApp()
  const latest = useMemo(() => [...app.feed.stories].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 8), [app.feed.stories])
  return (
    <div className="rail">
      <Mod title="Latest">
        <ul className="reg-latest">
          {latest.map((s) => (
            <li key={s.id}>
              <Monogram sourceId={s.sourceId} size={20} />
              <span>
                {s.title} <small>{ago(s.publishedAt)}</small>
              </span>
            </li>
          ))}
        </ul>
      </Mod>
      <Mod title="On the wire" action={<button className="reg-more" onClick={() => go('reg-beat')}>The beat</button>}>
        {app.feed.posts.length ? <div className="posts">{app.feed.posts.slice(0, 10).map((p) => <PostRow key={p.id} p={p} />)}</div> : <p className="empty sm">Bluesky posts load in the app.</p>}
      </Mod>
      <Odds go={go} />
    </div>
  )
}
