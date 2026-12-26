// Currents' news page, built like The Register's front page: breaking, what is new since the
// last visit, followed topics, what every outlet is covering, analysis worth the time, then the
// ranked news with the industry's own panels between the stories. Desk, operator and source
// filters sit above the list.
import { useMemo, useState } from 'react'
import { PostRow } from '../../components/Social'
import { SourceBar } from '../../components/SourceBar'
import { Chips } from '../../components/ui'
import { ISOS, isoById, ISO_WORDS, type IsoId } from '../../data/currents'
import { leadHub } from '../../data/currents-grid'
import { hotCount } from '../../data/currents-hot'
import { analysisBy, BAAJA_TRACKERS, baajaTopic, baajaUpdates, boardRows, VOICES } from '../../data/currents-quality'
import { useHot } from '../../data/currents-hot-state'
import { CURRENTS_REFRESH_MS } from '../../data/currents-state'
import { frontPage } from '../../data/storytools'
import type { Story, StoryTag, Voice } from '../../data/types'
import { usePersistent } from '../../lib/storage'
import { ago } from '../../lib/time'
import { useApp } from '../../state'
import { Away, DeskBoard, Following, LongReads, MostCovered } from '../register/Briefing'
import { arrivedAt, hourly, Mod, outletOf, Spark, StoryList } from '../register/parts'
import { useWire, WireList } from '../register/Wire'
import { searchFor } from '../Search'
import { Breaking, CUR_DESKS, oneOutlet, usd, useClock } from './Today'
import { fmtClock, isoColor, MastArt, trackSeries, useCurrentsStories } from './parts'

type NewsDesk = 'all' | 'depth' | StoryTag
const NEWS_DESKS: { id: NewsDesk; label: string }[] = [...CUR_DESKS.slice(0, 2), { id: 'depth', label: 'Analysis' }, ...CUR_DESKS.slice(2), { id: 'brattle', label: 'Brattle' }]
const DESK_TONE: Partial<Record<StoryTag, string>> = { breaking: '#dc2626', baaja: '#4338ca', rules: '#7c3aed', ferc: '#1d4ed8', rto: '#0891b2', reliability: '#ea580c', markets: '#15803d', transmission: '#0e7490', loads: '#be185d', planning: '#4d7c0f', gas: '#a16207', policy: '#475569', brattle: '#00658f' }

const DAY = 864e5
const age = (s: Story) => Date.now() - new Date(s.publishedAt).getTime()
const inIso = (s: Story, id: IsoId) => ISO_WORDS[id].test(`${s.title} ${s.dek ?? ''}`)

function Masthead({ stories }: { stories: Story[] }) {
  const { cur, feed } = useApp()
  useClock()
  const stamp = [feed.updatedAt, cur.updatedAt].filter(Boolean).sort().at(-1) ?? null
  const next = stamp ? Math.max(0, Math.ceil((new Date(stamp).getTime() + CURRENTS_REFRESH_MS - Date.now()) / 60000)) : null
  const day = stories.filter((s) => age(s) < DAY)
  const hour = day.filter((s) => age(s) < 3600e3).length
  const now = new Date().toISOString()
  const week = new Date(Date.now() + 7 * DAY).toISOString()
  const due = new Set(cur.filings.filter((f) => f.comment && f.comment > now && f.comment < week).map((f) => f.docket)).size
  const flagged = ISOS.filter((i) => {
    const l = cur.isos[i.id]?.status?.level
    return l && l !== 'normal'
  })
  const posting = ISOS.filter((i) => cur.isos[i.id]?.status).length
  return (
    <header className="hero cur-hero cur-hero-slim cur-news-hero">
      <MastArt />
      <div className="cur-mast">
        <h1>Power news</h1>
        <p className="cur-edition">
          {new Date().toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
          {stamp ? ` · ${fmtClock(stamp)}` : ''}
          {next !== null && <span> · next {next || '<1'}m</span>}
        </p>
      </div>
      <div className="strip cur-strip">
        <div>
          <span>Last day</span>
          <b>{day.length}</b>
          <small>{hour ? `stories · ${hour} this hour` : 'stories filed'}</small>
        </div>
        <div>
          <span>FERC due</span>
          <b>{cur.filings.length ? due : '—'}</b>
          <small>filings, 7 days</small>
        </div>
        <div>
          <span>Grid alerts</span>
          <b>{posting ? flagged.length : '—'}</b>
          <small>{flagged.length ? flagged.map((i) => i.short).join(', ') : posting ? `${posting} grids normal` : 'Waiting for status'}</small>
        </div>
      </div>
    </header>
  )
}

/** Dated rows: when, what, and from whom. */
function Board({ stories, open, activeId, label }: { stories: Story[]; open: (s: Story) => void; activeId?: string; label?: (s: Story) => string }) {
  return (
    <ol className="cur-board">
      {stories.map((s) => (
        <li key={s.id}>
          <button onClick={() => open(s)} className={s.id === activeId ? 'on' : undefined}>
            <time dateTime={s.publishedAt}>{new Date(s.publishedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}</time>
            <span>
              <strong>{s.title}</strong>
              <small>
                {label && <><b>{label(s)}</b> · </>}
                {outletOf(s)}
              </small>
            </span>
          </button>
        </li>
      ))}
    </ol>
  )
}

/** The Analysis desk: what monitors, state commissions, advocates, consultants and the rest have published, by who wrote it. */
function AnalysisDesk({ by, voice, setVoice, open, activeId }: { by: Record<Voice, Story[]>; voice: 'all' | Voice; setVoice: (v: 'all' | Voice) => void; open: (s: Story) => void; activeId?: string }) {
  const have = VOICES.filter((v) => by[v.id].length)
  const shown = voice === 'all' ? have : have.filter((v) => v.id === voice)
  return (
    <>
      <Chips value={voice} options={[{ id: 'all' as 'all' | Voice, label: 'Everyone' }, ...have.map((v) => ({ id: v.id, label: `${v.label} ${by[v.id].length}` }))]} onChange={setVoice} />
      {shown.length === 0 && <p className="empty">Nothing on file for this pick.</p>}
      {shown.map((v) => {
        const rows = voice === 'all' ? by[v.id].slice(0, 4) : [...by[v.id]].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
        return (
          <Mod key={v.id} title={v.label} note={v.note} action={voice === 'all' && by[v.id].length > 4 && <button className="reg-more" onClick={() => setVoice(v.id)}>All {by[v.id].length}</button>}>
            <Board stories={rows} open={open} activeId={activeId} />
          </Mod>
        )
      })}
    </>
  )
}

/** The new law as it is carried out: dated updates from FERC, the firms that practice before it, and the press. */
function BaajaBoard({ stories, open, activeId, onAll }: { stories: Story[]; open: (s: Story) => void; activeId?: string; onAll: () => void }) {
  return (
    <Mod title="BAAJA updates" note="Bipartisan American Affordability and Jobs Act of 2026" action={stories.length > 6 && <button className="reg-more" onClick={onAll}>All {stories.length}</button>}>
      {stories.length > 0 && (
        <Board stories={boardRows(stories, outletOf)} open={open} activeId={activeId} label={(s) => baajaTopic(s.title)} />
      )}
      <p className="cur-board-links">
        <span>Trackers</span>
        {BAAJA_TRACKERS.map((t) => (
          <a key={t.url} href={t.url} target="_blank" rel="noreferrer">{t.label}</a>
        ))}
      </p>
    </Mod>
  )
}

/** The Register's conflict watch, for the grid: who is in the news, and on what. */
function OperatorWatch({ stories, pick }: { stories: Story[]; pick: (id: IsoId) => void }) {
  const rows = useMemo(
    () =>
      ISOS.map((i) => {
        const hits = stories.filter((s) => age(s) < 14 * DAY && inIso(s, i.id)).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
        return { i, top: hits[0], n: hits.filter((s) => age(s) < DAY).length, line: hourly(hits, 48).reduce<number[]>((a, v, k) => ((a[Math.floor(k / 4)] = (a[Math.floor(k / 4)] ?? 0) + v), a), []) }
      })
        .filter((r) => r.top)
        .sort((a, b) => b.n - a.n || b.top.publishedAt.localeCompare(a.top.publishedAt)),
    [stories],
  )
  if (!rows.length) return null
  return (
    <Mod title="Operator watch" note="Stories in the last day · line covers two days">
      <div className="cur-opwatch">
        {rows.map(({ i, top, n, line }) => (
          <button key={i.id} onClick={() => pick(i.id)} style={{ ['--iso' as string]: i.color }}>
            <span className="h">
              <strong>{i.short}</strong>
              <b>{n}</b>
              <Spark values={line} w={72} h={22} color={i.color} />
            </span>
            <small>
              {top.title} <em>{ago(top.publishedAt)}</em>
            </small>
          </button>
        ))}
      </div>
    </Mod>
  )
}

/** Each operator's main hub: price now, against day-ahead, and its last day. */
function PriceStrip({ go }: { go: (r: string) => void }) {
  const { cur, setIsoPick } = useApp()
  const tiles = ISOS.flatMap((i) => {
    const s = cur.isos[i.id]
    const hub = leadHub(s)
    if (!s || !hub || hub.rt === undefined || !Number.isFinite(hub.rt)) return []
    const line = trackSeries(s, hub.label).rt.filter((p) => Date.now() - new Date(p.t).getTime() < DAY).map((p) => p.v)
    const gap = hub.da !== undefined && Number.isFinite(hub.da) ? hub.rt - hub.da : undefined
    return [{ i, hub, rt: hub.rt, line, gap }]
  })
  if (!tiles.length) return null
  return (
    <Mod title="Power prices" note="Main hub, $/MWh, against day-ahead" action={<button className="reg-more" onClick={() => go('cur-grid')}>All prices</button>}>
      <div className="reg-quotes">
        {tiles.map(({ i, hub, rt, line, gap }) => (
          <button key={i.id} className="reg-quote cur-quote" onClick={() => { setIsoPick(i.id); go('cur-grid') }} aria-label={`${i.short} prices`}>
            <span>{i.short}</span>
            <b>{usd(rt)}</b>
            <small>{gap === undefined ? hub.label : Math.abs(gap) < 0.5 ? 'at day-ahead' : `${usd(Math.abs(gap))} ${gap > 0 ? 'over' : 'under'}`}</small>
            {line.length > 2 && <Spark values={line} w={84} h={22} color={i.color} fill={false} />}
          </button>
        ))}
      </div>
    </Mod>
  )
}

/** The Register's odds, for FERC: the dockets drawing the most comments and protests this week. */
function Contested({ go }: { go: (r: string) => void }) {
  const hot = useHot()
  const top = hot.dockets
    .filter((h) => h.group === 'electric')
    .map((h) => ({ h, n: hotCount(h, 7) }))
    .filter((x) => x.n.said > 0)
    .sort((a, b) => b.n.said - a.n.said)
    .slice(0, 3)
  if (!top.length) return null
  const max = top[0].n.said
  return (
    <Mod title="Hot at FERC" note="Comments and protests, last 7 days" action={<button className="reg-more" onClick={() => go('cur-dockets')}>All dockets</button>}>
      <div className="reg-markets">
        {top.map(({ h, n }) => (
          <button key={h.docket} className="reg-market cur-contest" onClick={() => go('cur-dockets')}>
            <small>
              {h.docket}
              {h.iso && <i className="cur-tag" style={{ background: isoColor(h.iso) }}>{isoById(h.iso)?.short}</i>}
            </small>
            <strong>{h.title ?? h.recent[0]?.text}</strong>
            <span className="cur-contest-bar">
              <i style={{ width: `${(n.said / max) * 100}%` }} />
              <b>{n.said}</b>
            </span>
          </button>
        ))}
      </div>
    </Mod>
  )
}

export function News({ open, activeId, wide, go }: { open: (s: Story) => void; activeId?: string; wide: boolean; go: (r: string) => void }) {
  const app = useApp()
  const everything = useCurrentsStories()
  // Brattle's own coverage has its tab and its desk here; the front of the page is the industry's news.
  const all = useMemo(() => everything.filter((s) => !(s.tags.includes('brattle') && s.tags.length === 1)), [everything])
  const page = useMemo(() => frontPage(all, { outlet: oneOutlet, hours: 96, minOutlets: 2, coveredLimit: 5 }), [all])
  const [desk, setDesk] = useState<NewsDesk>('all')
  const [iso, setIso] = useState<'all' | IsoId>('all')
  const [src, setSrc] = useState('all')
  const [order, setOrder] = usePersistent<'top' | 'new'>('cur.newsOrder', 'top')
  const [onlyNew, setOnlyNew] = useState(false)
  const since = app.curSince
  const fresh = useMemo(() => (since ? all.filter((s) => arrivedAt(s) > since) : []), [all, since])
  const [voice, setVoice] = useState<'all' | Voice>('all')
  const baaja = useMemo(() => baajaUpdates(all), [all])
  // Brattle's own work counts here, though its news has a tab of its own.
  const voices = useMemo(() => analysisBy(iso === 'all' ? everything : everything.filter((s) => inIso(s, iso)), outletOf), [everything, iso])
  const depth = useMemo(() => VOICES.flatMap((v) => voices[v.id]), [voices])
  // Each pane leaves out what the ones above it already carry.
  const board = useMemo(() => baaja.filter((s) => !page.shown.has(s.id)), [baaja, page])
  const shelf = useMemo(() => {
    const above = new Set(boardRows(board, outletOf).map((s) => s.id))
    // One from each kind of author.
    const rows = VOICES.map((v) => voices[v.id].filter((s) => !page.shown.has(s.id) && !above.has(s.id)))
    return Array.from({ length: 2 }, (_, i) => rows.flatMap((r) => (r[i] ? [r[i]] : []))).flat().slice(0, 6)
  }, [voices, board, page])
  const top = desk === 'all' && iso === 'all' && src === 'all' && !onlyNew
  const byDesk = useMemo(() => {
    const from = onlyNew ? fresh : desk === 'all' ? (iso === 'all' ? all : everything) : desk === 'depth' ? depth : desk === 'baaja' ? baaja : everything.filter((s) => s.tags.includes(desk))
    return iso === 'all' ? from : from.filter((s) => inIso(s, iso))
  }, [all, everything, depth, baaja, fresh, onlyNew, desk, iso])
  const list = useMemo(() => {
    // The front of the page leaves out what the panes above already carry; a filter shows all it has.
    const onShelf = new Set([...boardRows(board, outletOf), ...(shelf.length >= 3 ? shelf : [])].map((s) => s.id))
    const l = top ? byDesk.filter((s) => !page.shown.has(s.id) && !onShelf.has(s.id)) : src === 'all' ? byDesk : byDesk.filter((s) => (s.outlet ? `g:${s.outlet}` : s.sourceId) === src)
    return order === 'new' ? [...l].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)) : l
  }, [byDesk, top, src, order, page, board, shelf])
  const sourceOpts = useMemo(() => {
    const m = new Map<string, { id: string; label: string; count: number; sourceId: string }>()
    for (const s of byDesk) {
      const id = s.outlet ? `g:${s.outlet}` : s.sourceId
      const o = m.get(id) ?? { id, label: outletOf(s), count: 0, sourceId: s.sourceId }
      o.count++
      m.set(id, o)
    }
    return [...m.values()]
  }, [byDesk])
  const also = useMemo(() => {
    if (!since) return []
    const n = (k: number, w: string) => (k ? [`${k} ${w}${k > 1 ? 's' : ''}`] : [])
    return [...n(app.cur.filings.filter((f) => f.filed && f.filed > since).length, 'FERC filing'), ...n(app.cur.ferc.filter((d) => d.published > since).length, 'FERC notice or rule')]
  }, [app.cur, since])
  const pickDesk = (d: NewsDesk) => { setDesk(d); setVoice('all'); setSrc('all'); setOnlyNew(false) }
  const pickIso = (i: 'all' | IsoId) => { setIso(i); setSrc('all'); setOnlyNew(false) }
  const posts = app.feed.posts.slice(0, 6)
  const beat = posts.length > 0 && (
    <Mod title="On the wire" note="Reporters and analysts on Bluesky" action={<button className="reg-more" onClick={() => go('cur-beat')}>All posts</button>}>
      <div className="posts">{posts.map((p) => <PostRow key={p.id} p={p} />)}</div>
    </Mod>
  )
  return (
    <div className="screen today cur-news">
      <Masthead stories={all} />
      <Breaking topics={page.breaking} open={open} />
      {since && fresh.length > 0 && <Away fresh={fresh} shown={page.shown} since={since} open={open} showing={onlyNew} onShow={() => { setOnlyNew(!onlyNew); setDesk('all'); setIso('all'); setSrc('all') }} onDone={() => { setOnlyNew(false); app.markCurSeen() }} also={also} outlet={oneOutlet} />}
      <Following stories={all} pick={(f) => searchFor('currents', f, app.setSearchQ)} follows={app.teamFollows} toggle={app.toggleTeamFollow} />
      {top && <MostCovered clusters={page.covered} open={open} hours={96} outlet={oneOutlet} />}
      {top && <BaajaBoard stories={board} open={open} activeId={activeId} onAll={() => pickDesk('baaja')} />}
      {top && <LongReads title="Analysis" note="Monitors, state commissions, advocates, consultants, analysts and law firms" stories={shelf} open={open} activeId={activeId} onAll={() => pickDesk('depth')} />}
      <div className="filters">
        <Chips value={desk} options={NEWS_DESKS} onChange={pickDesk} />
        <Chips value={iso} options={[{ id: 'all' as 'all' | IsoId, label: 'Every operator' }, ...ISOS.map((i) => ({ id: i.id, label: i.short }))]} onChange={pickIso} />
        {desk !== 'depth' && (
        <div className="cur-news-pick">
          <SourceBar value={src} options={sourceOpts} total={byDesk.length} onChange={setSrc} />
          <label className="cur-pick">
            Order
            <select value={order} onChange={(e) => setOrder(e.target.value as 'top' | 'new')} aria-label="Order the stories">
              <option value="top">Top stories</option>
              <option value="new">Newest first</option>
            </select>
          </label>
        </div>
        )}
      </div>
      {desk === 'depth' ? <AnalysisDesk by={voices} voice={voice} setVoice={setVoice} open={open} activeId={activeId} /> : (
      <StoryList
        stories={list}
        open={open}
        activeId={activeId}
        limit={200}
        interleave={
          top
            ? {
                3: <DeskBoard stories={all} desk={desk} setDesk={pickDesk} desks={NEWS_DESKS.filter((d) => d.id !== 'depth')} colors={DESK_TONE} tone="#0891b2" />,
                7: !wide && beat,
                11: <OperatorWatch stories={all} pick={pickIso} />,
                14: <PriceStrip go={go} />,
                16: !wide && <Contested go={go} />,
              }
            : undefined
        }
      />
      )}
    </div>
  )
}

/** Beside the news on the wide layout, until a story is opened: everything as it lands. */
export function NewsRail({ go, open }: { go: (r: string) => void; open: (s: Story) => void }) {
  const { items } = useWire('all', 40)
  return (
    <div className="rail reg-rail cur-rail">
      <Contested go={go} />
      <Mod title="Live wire" note="Stories and posts, newest first" action={<button className="reg-more" onClick={() => go('cur-beat')}>All posts</button>}>
        {items.length ? <WireList items={items} open={open} /> : <p className="empty sm">Nothing on the wire yet.</p>}
      </Mod>
    </div>
  )
}
