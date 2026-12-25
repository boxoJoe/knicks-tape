// The Byte's front page: compute prices in the masthead, breaking news, what every outlet is
// covering, then the ranked news. Laid out like The Register's Briefing, on its own data.
import { useMemo, useState } from 'react'
import { Chips } from '../../components/ui'
import { PostRow } from '../../components/Social'
import { SourceBar } from '../../components/SourceBar'
import { BreakingRows } from '../../components/Topics'
import { byteLongReads } from '../../data/byte-quality'
import { byteTopLine, troubled } from '../../data/byte-topline'
import { BYTE_REFRESH_MS } from '../../data/byte-state'
import { frontPage } from '../../data/storytools'
import type { Story } from '../../data/types'
import { usePersistent } from '../../lib/storage'
import { useApp } from '../../state'
import { searchFor } from '../Search'
import { Away, DeskBoard, Following, LongReads, MostCovered } from '../register/Briefing'
import { arrivedAt, askWire, Mod, outletOf, StoryList, useRegisterCoverage, useRegisterPosts, useRegisterStories } from '../register/parts'
import { useWire, WireList } from '../register/Wire'
import { sourceById } from '../../data/sources'
import { ChipBoard } from './Compute'
import { BYTE_DESKS, BYTE_TONE, ByteArt, type ByteDesk } from './parts'
import { ExploitRow } from './Security'
import { Trouble } from './Outages'
import { TalkRow } from './Talk'

function Masthead({ go }: { go: (r: string) => void }) {
  const { byte, byteChip, feed } = useApp()
  const stamp = [feed.updatedAt, byte.updatedAt].filter(Boolean).sort().at(-1)
  const next = stamp ? Math.max(0, Math.ceil((new Date(stamp).getTime() + BYTE_REFRESH_MS - Date.now()) / 60000)) : null
  const line = byteTopLine(byte, byteChip)
  return (
    <header className="hero byte-hero">
      <ByteArt />
      <div className="byte-mast">
        <h1>The Byte</h1>
        <p>
          {new Date().toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
          {stamp ? ` · ${new Date(stamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}
          {next !== null && ` · next ${next || '<1'}m`}
        </p>
      </div>
      {line.length > 0 && (
        <div className="strip byte-strip">
          {line.map((r) => (
            <button key={r.id} onClick={() => go(r.to)}>
              <span>{r.label}</span>
              <b>{r.value}</b>
              <small>{r.note}</small>
            </button>
          ))}
        </div>
      )}
    </header>
  )
}

function ComputeMod({ go }: { go: (r: string) => void }) {
  const { byte, setByteChip } = useApp()
  if (!byte.chips.list.length) return null
  return (
    <Mod title="Renting a chip" note="Price an hour, change in a month" action={<button className="reg-more" onClick={() => go('byte-compute')}>All prices</button>}>
      <ChipBoard chips={byte.chips.list} limit={4} pick={(s) => { setByteChip(s); go('byte-compute') }} />
      <p className="byte-credit">Data: <a href="https://getdeploying.com/gpus" target="_blank" rel="noopener noreferrer">GetDeploying</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a></p>
    </Mod>
  )
}

export function ByteBriefing({ open, activeId, wide, go }: { open: (s: Story) => void; activeId?: string; wide: boolean; go: (r: string) => void }) {
  const app = useApp()
  const { byte, byteSince: since } = app
  const all = useRegisterStories()
  const coverage = useRegisterCoverage()
  const news = useMemo(() => all.filter((s) => !s.tags.includes('company') && sourceById(s.sourceId).kind !== 'gov'), [all])
  const page = useMemo(() => {
    const list = coverage.filter((s) => !s.tags.includes('company'))
    const p = frontPage(list, { outlet: outletOf, hours: 24, coveredLimit: 5 })
    // An article is on the page if any outlet's copy of it is.
    return { ...p, shown: new Set([...p.shown, ...list.flatMap((s) => (s.copyOf && p.shown.has(s.id) ? [s.copyOf] : []))]) }
  }, [coverage])
  const [desk, setDesk] = useState<ByteDesk>('all')
  const [src, setSrc] = useState('all')
  const [order, setOrder] = usePersistent<'top' | 'new'>('byte.order', 'top')
  const [onlyNew, setOnlyNew] = useState(false)
  const fresh = useMemo(() => (since ? news.filter((s) => arrivedAt(s) > since) : []), [news, since])
  const reads = useMemo(() => byteLongReads(all, outletOf).filter((s) => !page.shown.has(s.id)), [all, page])
  const byDesk = useMemo(() => {
    if (onlyNew) return fresh
    if (desk === 'all') return news
    if (desk === 'feature') return byteLongReads(all, outletOf)
    return all.filter((s) => s.tags.includes(desk) && (desk === 'company' || !s.tags.includes('company')))
  }, [all, news, fresh, onlyNew, desk])
  const top = desk === 'all' && src === 'all' && !onlyNew
  const list = useMemo(() => {
    const shelf = new Set(reads.slice(0, 6).map((s) => s.id))
    const l = top ? byDesk.filter((s) => !page.shown.has(s.id) && !(reads.length >= 3 && shelf.has(s.id))) : src === 'all' ? byDesk : byDesk.filter((s) => (s.outlet ? `g:${s.outlet}` : s.sourceId) === src)
    return order === 'new' ? [...l].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)) : l
  }, [byDesk, top, src, order, page, reads])
  const sources = useMemo(() => {
    const m = new Map<string, { id: string; label: string; count: number; sourceId: string }>()
    for (const s of byDesk) {
      const id = s.outlet ? `g:${s.outlet}` : s.sourceId
      const o = m.get(id) ?? { id, label: outletOf(s), count: 0, sourceId: s.sourceId }
      o.count++
      m.set(id, o)
    }
    return [...m.values()]
  }, [byDesk])
  const pick = (d: ByteDesk) => { setDesk(d); setSrc('all'); setOnlyNew(false) }
  const posts = useRegisterPosts().slice(0, 5)
  const bad = troubled(byte.status)
  const holes = byte.exploits.list.slice(0, 4)
  const talk = byte.talk.list.slice(0, 5)
  const beat = posts.length > 0 && (
    <Mod title="Reporters’ notes" note="Newsrooms and reporters on Bluesky" action={<button className="reg-more" onClick={() => { askWire('posts'); go('byte-wire') }}>All posts</button>}>
      <div className="posts">{posts.map((p) => <PostRow key={p.id} p={p} />)}</div>
    </Mod>
  )
  return (
    <div className="screen today byte-front">
      <Masthead go={go} />
      {page.breaking.length > 0 && (
        <div className="reg-breaking" role="status">
          <b>Breaking</b>
          <div><BreakingRows topics={page.breaking} open={open} outlet={outletOf} /></div>
        </div>
      )}
      {since && fresh.length > 0 && <Away fresh={fresh} shown={page.shown} since={since} open={open} showing={onlyNew} onShow={() => { setOnlyNew(!onlyNew); setDesk('all'); setSrc('all') }} onDone={() => { setOnlyNew(false); app.markByteSeen() }} also={[]} />}
      <Following stories={all} pick={(f) => searchFor('byte', f, app.setSearchQ)} follows={app.teamFollows} toggle={app.toggleTeamFollow} />
      {top && bad.some((s) => s.level !== 'minor') && <Mod title="Down now" action={<button className="reg-more" onClick={() => go('byte-outages')}>All services</button>}><Trouble list={bad.filter((s) => s.level !== 'minor').slice(0, 3)} /></Mod>}
      {top && <MostCovered clusters={page.covered} open={open} hours={24} />}
      {top && !wide && <ComputeMod go={go} />}
      {top && <LongReads stories={reads} open={open} activeId={activeId} onAll={() => pick('feature')} note="Features and analysis" />}
      <div className="filters">
        <Chips value={desk} options={BYTE_DESKS} onChange={pick} />
        <div className="byte-pick">
          <SourceBar value={src} options={sources} total={byDesk.length} onChange={setSrc} />
          <label className="reg-sort">
            Order
            <select value={order} onChange={(e) => setOrder(e.target.value as 'top' | 'new')} aria-label="Order the stories">
              <option value="top">Top stories</option>
              <option value="new">Newest first</option>
            </select>
          </label>
        </div>
      </div>
      <StoryList
        stories={list}
        open={open}
        activeId={activeId}
        limit={160}
        interleave={
          top
            ? {
                3: holes.length > 0 && <Mod title="Being exploited now" note="Security holes in active use" action={<button className="reg-more" onClick={() => go('byte-security')}>Security</button>}><ul className="byte-kev">{holes.map((e) => <ExploitRow key={e.cve} e={e} />)}</ul></Mod>,
                7: talk.length > 0 && <Mod title="What engineers are discussing" action={<button className="reg-more" onClick={() => go('byte-talk')}>All discussions</button>}>{talk.map((t) => <TalkRow key={t.id} t={t} />)}</Mod>,
                11: <DeskBoard stories={news} desk={desk} setDesk={pick} desks={BYTE_DESKS.filter((d) => d.id !== 'company')} colors={BYTE_TONE} tone="var(--byte-bar)" />,
                15: !wide && beat,
              }
            : undefined
        }
      />
    </div>
  )
}

/** Right-hand column on the wide layout, until a story is opened: prices, then everything as it lands. */
export function ByteRail({ go, open }: { go: (r: string) => void; open: (s: Story) => void }) {
  const { items } = useWire('all', 40)
  return (
    <div className="rail reg-rail">
      <ComputeMod go={go} />
      <Mod title="Live wire" note="Newest first" action={<button className="reg-more" onClick={() => go('byte-wire')}>Full wire</button>}>
        {items.length ? <WireList items={items} open={open} /> : <p className="empty sm">Nothing on the wire yet.</p>}
      </Mod>
    </div>
  )
}
