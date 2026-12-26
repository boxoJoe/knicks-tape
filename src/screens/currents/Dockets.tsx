// Currents' FERC desk: the dockets drawing the most comments, comment and intervention deadlines from FERC's notices
// of filings, the dockets the wholesale markets are watching (and any the
// reader follows), the monthly open meeting agenda, rules and proposed rules
// with their comment dates, the newest RTO/ISO filings, and FERC coverage.
import { useMemo, useState } from 'react'
import { Block, Cols } from '../../components/Cols'
import { baseDocket, DOCKETS, DOCKETS_READ, docketUrl, isoById, type CurrentsData, type Filing } from '../../data/currents'
import type { Story } from '../../data/types'
import { useApp } from '../../state'
import { readRule } from '../../data/currents-read'
import { ago } from '../../lib/time'
import { handoff, useRates } from '../../data/planning-state'
import { ExtLink, Mod, outletOf, StoryList } from '../register/parts'
import { useHot } from '../../data/currents-hot-state'
import { documentUrl, hotOf, type HotData } from '../../data/currents-hot'
import { HotBadge, HotFilings } from './HotFilings'
import { CaseRow, RateWatch } from './RateCases'
import { fmtClock, fmtDay, isoColor, untilLabel, useCurrentsStories } from './parts'
import { byHand } from './planning-parts'

type Scope = 'rto' | 'rules' | 'hot' | 'all'
type DocketSort = 'active' | 'news' | 'due' | 'list'
const inScope = (f: Filing, scope: Scope, hot: HotData) => (scope === 'all' ? true : scope === 'hot' ? hotOf(hot, f.docket) > 0 : scope === 'rto' ? !!f.iso : /^(RM|AD|EL|PL)/.test(f.docket))

function Deadlines({ followed, hot }: { followed: Set<string>; hot: HotData }) {
  const { cur } = useApp()
  const [scope, setScope] = useState<Scope>('rto')
  const [q, setQ] = useState('')
  const query = q.trim().toLowerCase()
  const rows = useMemo(() => {
    const now = new Date().toISOString()
    return cur.filings
      .filter((f) => f.comment && f.comment >= now)
      .filter((f) => (query ? `${f.docket} ${f.applicant} ${f.description}`.toLowerCase().includes(query) : inScope(f, scope, hot) || (scope !== 'hot' && followed.has(baseDocket(f.docket)))))
      .sort((a, b) => a.comment!.localeCompare(b.comment!))
  }, [cur.filings, scope, query, followed, hot])
  // comments mostly land on the due date, so a hot docket often has no open deadline left
  const anyHot = useMemo(() => cur.filings.some((f) => f.comment && f.comment >= new Date().toISOString() && hotOf(hot, f.docket)), [cur.filings, hot])
  const byDay = useMemo(() => {
    const m = new Map<string, Filing[]>()
    for (const f of rows.slice(0, 160)) {
      const k = new Date(f.comment!).toDateString()
      if (!m.has(k)) m.set(k, [])
      m.get(k)!.push(f)
    }
    return [...m]
  }, [rows])
  return (
    <Mod title="Comment deadlines" note="Interventions, protests and comments due at FERC (5 p.m. ET), from its notices of filings">
      <div className="cur-row">
        <div className="chips sm">
          {([['rto', 'RTO/ISO filings'], ['rules', 'Rulemakings & complaints'], ...(anyHot ? [['hot', 'Hot']] : []), ['all', 'All electric']] as [Scope, string][]).map(([id, l]) => (
            <button key={id} className={scope === id && !query ? 'chip on' : 'chip'} onClick={() => { setScope(id); setQ('') }}>
              {l}
            </button>
          ))}
        </div>
        <input className="cur-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Docket, company or topic" aria-label="Search filings" />
      </div>
      {!cur.filings.length ? (
        <p className="empty sm">Waiting for FERC’s notices from the Federal Register.</p>
      ) : !rows.length ? (
        <p className="empty sm">No open deadlines match.</p>
      ) : (
        <div className="cur-days">
          <Cols min={280} max={2} className="gap" down>
          {byDay.map(([day, list]) => (
            <Block key={day} w={list.length + 0.5}>
            <section>
              <h3 className="cur-day">
                {fmtDay(list[0].comment!, { weekday: 'long', month: 'short', day: 'numeric' })} <small>{untilLabel(list[0].comment!)}</small>
              </h3>
              <ul className="cur-filings">
                {list.map((f) => (
                  <FilingRow key={`${f.docket}|${f.accession}`} f={f} hot={hotOf(hot, f.docket)} followed={followed.has(baseDocket(f.docket))} />
                ))}
              </ul>
            </section>
            </Block>
          ))}
          </Cols>
          {rows.length > 160 && <p className="cur-note">{rows.length - 160} more later; search to narrow.</p>}
        </div>
      )}
    </Mod>
  )
}

function FilingRow({ f, followed, hot = 0, showDue = false }: { f: Filing; hot?: number; followed?: boolean; showDue?: boolean }) {
  const { toggleDocket } = useApp()
  return (
    <li className={followed ? 'followed' : undefined}>
      <span className="cur-dk">
        <ExtLink href={docketUrl(f.docket)}>{f.docket}</ExtLink>
        {f.iso && (
          <i className="cur-tag" style={{ background: isoColor(f.iso) }}>
            {isoById(f.iso)?.short}
          </i>
        )}
        <HotBadge n={hot} />
      </span>
      <span className="cur-fl">
        <strong>{f.applicant}</strong>
        <small>{f.description}</small>
        <small className="cur-meta">
          Filed {f.filed ? fmtDay(f.filed, { month: 'short', day: 'numeric' }) : '—'}
          {showDue && f.comment ? ` · comments ${fmtDay(f.comment, { month: 'short', day: 'numeric' })} (${untilLabel(f.comment)})` : ''} · <ExtLink href={f.url}>notice</ExtLink>
        </small>
      </span>
      <button className={followed ? 'cur-follow on' : 'cur-follow'} onClick={() => toggleDocket(f.docket)} aria-pressed={followed}>
        {followed ? 'Following' : 'Follow'}
      </button>
    </li>
  )
}

type DocketView = ReturnType<typeof docketView>
/** Everything on file about one docket. */
function docketView(d: { docket: string; title: string; note: string }, cur: CurrentsData, stories: Story[]) {
  const nowIso = new Date().toISOString()
  const filings = cur.filings.filter((f) => baseDocket(f.docket) === d.docket).sort((a, b) => (b.filed ?? '').localeCompare(a.filed ?? ''))
  const docs = cur.ferc.filter((x) => x.dockets.some((k) => baseDocket(k) === d.docket))
  const re = new RegExp(`\\b${d.docket.replace('-', '\\W?')}\\b`, 'i')
  const news = stories.filter((s) => re.test(`${s.title} ${s.dek ?? ''}`))
  const agenda = cur.openMeeting?.items.filter((x) => x.dockets.some((k) => baseDocket(k) === d.docket)) ?? []
  const next = filings.filter((f) => f.comment && f.comment > nowIso).sort((a, b) => a.comment!.localeCompare(b.comment!))[0]
  // popularity: how much is being written and filed. Coverage counts most, then filings, notices and a place on the agenda.
  const outlets = new Set(news.map((s) => outletOf(s))).size
  const heat = news.length * 3 + outlets * 2 + filings.length * 2 + docs.length * 2 + agenda.length * 4
  return { d, filings, docs, news, agenda, next, heat }
}

function DocketCard({ v, hot, open, heat = false, full = false }: { v: DocketView; hot: HotData; open: (s: Story) => void; heat?: boolean; /** every document on file, not the newest few */ full?: boolean }) {
  const { cur, followedDockets, toggleDocket } = useApp()
  const { d, agenda, next } = v
  const mine = followedDockets.includes(d.docket)
  const [filings, docs, news] = full ? [v.filings.slice(0, 12), v.docs.slice(0, 8), v.news.slice(0, 10)] : [v.filings.slice(0, 3), v.docs.slice(0, 2), v.news.slice(0, 3)]
  const library = full ? (hot.dockets.find((h) => h.docket === d.docket)?.recent ?? []).filter((x) => !filings.some((f) => f.accession === x.id)) : []
  return (
    <article className={mine ? 'cur-docket mine' : 'cur-docket'}>
      <header>
        {heat && v.heat > 0 && <i className="cur-heat" title="Activity in the last six weeks">{v.heat}</i>}
        <ExtLink href={docketUrl(d.docket)} className="cur-dk-n">
          {d.docket}
        </ExtLink>
        <strong>{d.title}</strong>
        <HotBadge n={hotOf(hot, d.docket)} />
        {/^[A-Z]{2}\d{2}-/.test(d.docket) && (
          <button className={mine ? 'cur-follow on' : 'cur-follow'} onClick={() => toggleDocket(d.docket)} aria-pressed={mine}>
            {mine ? 'Following' : 'Follow'}
          </button>
        )}
      </header>
      {d.note && <p>{d.note}</p>}
      {agenda.length > 0 && cur.openMeeting && (
        <p className="cur-flag">
          On the {fmtDay(cur.openMeeting.date, { month: 'long', day: 'numeric' })} open meeting agenda ({agenda.map((a) => a.item).join(', ')})
        </p>
      )}
      {next && <p className="cur-flag due">Comments due {fmtDay(next.comment!, { weekday: 'short', month: 'short', day: 'numeric' })}, {untilLabel(next.comment!)}</p>}
      <ul className="cur-mini">
        {filings.map((f) => (
          <li key={f.accession ?? f.docket}>
            <small>{f.filed ? fmtDay(f.filed, { month: 'short', day: 'numeric' }) : ''} · {f.docket}</small> {f.applicant}: {f.description}{full && <> <small><ExtLink href={f.url}>notice</ExtLink></small></>}
          </li>
        ))}
        {library.map((x) => (
          <li key={x.id}>
            <small>{fmtDay(`${x.date}T17:00:00Z`, { month: 'short', day: 'numeric' })} · eLibrary</small> <ExtLink href={documentUrl(x.id)}>{x.text}</ExtLink>
          </li>
        ))}
        {docs.map((x) => (
          <li key={x.id}>
            <small>{fmtDay(`${x.published}T12:00:00Z`, { month: 'short', day: 'numeric' })} · Federal Register</small> <ExtLink href={x.url}>{x.title}</ExtLink>
          </li>
        ))}
        {news.map((s) => (
          <li key={s.id}>
            <small>{ago(s.publishedAt)} · {outletOf(s)}</small>{' '}
            <button className="cur-linkbtn" onClick={() => open(s)}>
              {s.title}
            </button>
          </li>
        ))}
        {!filings.length && !docs.length && !news.length && !library.length && <li className="empty-li">No new filings, notices or coverage in the last six weeks.</li>}
      </ul>
    </article>
  )
}

/** One docket on its own, when search sends the reader here for it. */
function DocketFocus({ docket, stories, hot, open, close }: { docket: string; stories: Story[]; hot: HotData; open: (s: Story) => void; close: () => void }) {
  const { cur } = useApp()
  const rate = useRates().cases.find((c) => c.docket === docket)
  const v = useMemo(() => {
    const known = DOCKETS.find((x) => x.docket === docket)
    const h = hot.dockets.find((x) => x.docket === docket)
    const f = cur.filings.find((x) => baseDocket(x.docket) === docket)
    return docketView(known ?? { docket, title: h?.title ?? rate?.title ?? (f ? `${f.applicant}: ${f.description}` : 'Docket'), note: '' }, cur, stories)
  }, [docket, cur, stories, hot, rate])
  return (
    <Mod title={docket} note="Everything here on this docket" action={<button className="reg-more" onClick={close}>Close</button>}>
      <DocketCard v={v} hot={hot} open={open} full />
      {DOCKETS.some((x) => x.docket === docket) && <p className="cur-note">{byHand(DOCKETS_READ, 'Description written')}.</p>}
      {rate && <ul className="cur-rates"><CaseRow c={rate} /></ul>}
    </Mod>
  )
}

function DocketCards({ stories, open, hot }: { stories: Story[]; hot: HotData; open: (s: Story) => void }) {
  const { cur, followedDockets, toggleDocket } = useApp()
  const [add, setAdd] = useState('')
  const extra = followedDockets.filter((d) => !DOCKETS.some((x) => x.docket === d)).map((d) => ({ docket: d, title: 'Followed docket', note: '', tags: [] as string[] }))
  const cards = [...extra, ...DOCKETS]
  const [sort, setSort] = useState<DocketSort>('active')
  const ranked = useMemo(() => {
    const rows = cards.map((d, i) => ({ ...docketView(d, cur, stories), i }))
    const by: Record<DocketSort, (a: (typeof rows)[number], b: (typeof rows)[number]) => number> = {
      active: (a, b) => b.heat - a.heat || a.i - b.i,
      news: (a, b) => b.news.length - a.news.length || b.heat - a.heat || a.i - b.i,
      due: (a, b) => (a.next?.comment ?? '9').localeCompare(b.next?.comment ?? '9') || b.heat - a.heat || a.i - b.i,
      list: (a, b) => a.i - b.i,
    }
    return [...rows].sort(by[sort])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur, stories, followedDockets.join(','), sort])
  return (
    <Mod title="Dockets to watch" note="The newest filings, notices and coverage in each">
      <form
        className="cur-row"
        onSubmit={(e) => {
          e.preventDefault()
          toggleDocket(add)
          setAdd('')
        }}
      >
        <input className="cur-search" value={add} onChange={(e) => setAdd(e.target.value)} placeholder="Follow a docket, e.g. ER27-531" aria-label="Docket number to follow" />
        <button className="primary sm" type="submit" disabled={!/^[A-Za-z]{2}\d{2}-\d+/.test(add.trim())}>
          Follow
        </button>
      </form>
      <div className="cur-row cur-sortrow">
        <label className="cur-pick">
          Sort
          <select value={sort} onChange={(e) => setSort(e.target.value as DocketSort)} aria-label="Sort dockets by">
            <option value="active">Most active</option>
            <option value="news">Most covered</option>
            <option value="due">Next deadline</option>
            <option value="list">Editor’s order</option>
          </select>
        </label>
        <small className="cur-note">{sort === 'active' ? 'Coverage, filings, notices and open-meeting items in the last six weeks.' : sort === 'news' ? 'Stories that name the docket.' : sort === 'due' ? 'Soonest comment date first.' : ''}</small>
      </div>
      <div className="cur-dockets">
        {ranked.map((v) => <DocketCard key={v.d.docket} v={v} hot={hot} open={open} heat={sort !== 'list'} />)}
      </div>
      <p className="cur-note">{byHand(DOCKETS_READ, 'Docket descriptions written')}. Filings, notices and coverage refresh on their own.</p>
    </Mod>
  )
}

function OpenMeeting() {
  const { cur } = useApp()
  const m = cur.openMeeting
  if (!m) return null
  const past = new Date(m.date).getTime() < Date.now() - 864e5
  const electric = m.items.filter((i) => /^E-/.test(i.item))
  return (
    <Mod title={`FERC open meeting, ${fmtDay(m.date, { weekday: 'long', month: 'long', day: 'numeric' })}`} note={past ? 'Most recent agenda' : `${untilLabel(m.date)} · ${fmtClock(m.date)}`} action={<ExtLink href={m.url} className="reg-more">Sunshine notice</ExtLink>}>
      {electric.length ? (
        <Cols className="cur-agenda-items" min={280} max={2} down>
          {electric.map((i) => (
            <div className="ag" key={i.item}>
              <b>{i.item}</b>
              <span>
                {i.dockets.map((d) => (
                  <ExtLink key={d} href={docketUrl(d)} className="cur-dk-n">
                    {d}
                  </ExtLink>
                ))}
                <small>{i.title}</small>
              </span>
            </div>
          ))}
        </Cols>
      ) : (
        <p className="empty sm">The agenda’s electric items will appear here when FERC posts them.</p>
      )}
      {m.items.length > electric.length && <p className="cur-note">Plus {m.items.length - electric.length} gas, hydro and other items.</p>}
    </Mod>
  )
}

function Rules({ open }: { open: (s: Story) => void }) {
  const { cur } = useApp()
  const [busy, setBusy] = useState('')
  const read = async (d: (typeof cur.ferc)[number]) => {
    setBusy(d.id)
    const s = await readRule(d)
    setBusy('')
    if (!s) return window.open(d.url, '_blank', 'noopener')
    open(s)
  }
  const rules = cur.ferc.filter((d) => /rule/i.test(d.type) || d.commentsClose).slice(0, 20)
  if (!rules.length) return null
  return (
    <Mod title="Rules, proposed rules and notices with comment dates" note="Federal Register: the official text, readable here in full">
      <ul className="cur-mini big two">
        {rules.map((d) => (
          <li key={d.id}>
            <small>
              {d.type} · {fmtDay(`${d.published}T12:00:00Z`, { month: 'short', day: 'numeric' })}
              {d.dockets.length ? ` · ${d.dockets.slice(0, 3).join(', ')}` : ''}
              {d.commentsClose ? ` · comments close ${fmtDay(`${d.commentsClose}T12:00:00Z`, { month: 'short', day: 'numeric' })}` : ''}
              {d.effective ? ` · effective ${fmtDay(`${d.effective}T12:00:00Z`, { month: 'short', day: 'numeric' })}` : ''}
            </small>
            {d.text ? (
              <button className="cur-linkbtn" onClick={() => read(d)} disabled={busy === d.id}>
                {d.title}
              </button>
            ) : (
              <ExtLink href={d.url}>{d.title}</ExtLink>
            )}
            {d.text && <small className="cur-inapp">{busy === d.id ? 'Opening…' : 'Full text in the app'}</small>}
          </li>
        ))}
      </ul>
    </Mod>
  )
}

function RtoFilings({ followed, hot }: { followed: Set<string>; hot: HotData }) {
  const { cur } = useApp()
  const [iso, setIso] = useState('all')
  const list = cur.filings.filter((f) => f.iso && (iso === 'all' || f.iso === iso)).slice(0, 40)
  const isos = [...new Set(cur.filings.map((f) => f.iso).filter(Boolean))] as string[]
  if (!isos.length) return null
  return (
    <Mod title="Newest RTO/ISO filings" note="Tariff changes, agreements and compliance filings">
      <div className="chips sm">
        <button className={iso === 'all' ? 'chip on' : 'chip'} onClick={() => setIso('all')}>
          All
        </button>
        {isos.map((i) => (
          <button key={i} className={iso === i ? 'chip on' : 'chip'} onClick={() => setIso(i)}>
            {isoById(i)?.short ?? i} ({cur.filings.filter((f) => f.iso === i).length})
          </button>
        ))}
      </div>
      <ul className="cur-filings two">
        {list.map((f) => (
          <FilingRow key={`${f.docket}|${f.accession}`} f={f} hot={hotOf(hot, f.docket)} followed={followed.has(baseDocket(f.docket))} showDue />
        ))}
      </ul>
    </Mod>
  )
}

export function Dockets({ open, activeId, go }: { open: (s: Story) => void; activeId?: string; go: (r: string) => void }) {
  const { followedDockets } = useApp()
  const followed = useMemo(() => new Set(followedDockets), [followedDockets])
  const stories = useCurrentsStories()
  const hot = useHot()
  const [asked, setAsked] = useState(() => {
    const d = handoff.ferc ?? ''
    delete handoff.ferc
    return d
  })
  const ferc = useMemo(() => stories.filter((s) => s.tags.includes('ferc')), [stories])
  return (
    <div className="screen cur-dockets-screen">
      {asked && <DocketFocus docket={asked} stories={stories} hot={hot} open={open} close={() => setAsked('')} />}
      <HotFilings hot={hot} />
      <OpenMeeting />
      <RateWatch go={go} />
      <Deadlines followed={followed} hot={hot} />
      <DocketCards stories={stories} open={open} hot={hot} />
      <Rules open={open} />
      <RtoFilings followed={followed} hot={hot} />
      <Mod title="FERC in the news">
        <StoryList stories={ferc} open={open} activeId={activeId} limit={30} empty="No FERC coverage on file yet." />
      </Mod>
    </div>
  )
}
