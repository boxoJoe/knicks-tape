// Congress and the White House: what's on the floor, the latest roll calls
// (with party splits), bills on the move, new laws, executive orders and
// major rules, then the news from the Congress desk.
import { useMemo, useState } from 'react'
import { Cols } from '../../components/Cols'
import { Chips } from '../../components/ui'
import { BILL_STAGES, billKey, billName, billStage, type Bill, type Vote } from '../../data/register'
import type { Story } from '../../data/types'
import { useApp } from '../../state'
import { ExtLink, fmtDate, fmtTime, Mod, outletOf, StoryList, updated, useRegisterStories } from './parts'

const PARTY: Record<string, string> = { Republican: '#c8102e', Democratic: '#1d4ed8', Independent: '#7c3aed' }

export function VoteCard({ v }: { v: Vote }) {
  const total = Math.max(1, v.yea + v.nay)
  const passed = /pass|agreed|confirmed|adopted/i.test(v.result)
  return (
    <a className="reg-vote" href={v.url} target="_blank" rel="noopener noreferrer">
      <div className="reg-vote-h">
        <span className={`chamber ${v.chamber.toLowerCase()}`}>{v.chamber}</span>
        <small>
          Roll {v.num} · {fmtDate(v.date, { weekday: 'short', month: 'short', day: 'numeric' })}
          {v.chamber === 'House' ? ` · ${fmtTime(v.date)}` : ''}
        </small>
        <b className={passed ? 'res ok' : 'res no'}>{v.result || '—'}</b>
      </div>
      <strong>
        {v.bill ? `${v.bill}: ` : ''}
        {v.title || v.question}
      </strong>
      {v.title && <small className="reg-vote-q">{v.question}</small>}
      <div className="tally" aria-label={`${v.yea} yea, ${v.nay} nay`}>
        <i className="yea" style={{ width: `${(v.yea / total) * 100}%` }} />
        <i className="nay" style={{ width: `${(v.nay / total) * 100}%` }} />
      </div>
      <div className="tally-n">
        <span>Yea {v.yea}</span>
        <span>Nay {v.nay}</span>
        {v.nv ? <span>Not voting {v.nv}</span> : null}
      </div>
      {v.parties && v.parties.length > 0 && (
        <div className="parties">
          {v.parties.map((p) => (
            <span key={p.party}>
              <i style={{ background: PARTY[p.party] ?? '#64748b' }} />
              {p.party.slice(0, 3)}. {p.yea}–{p.nay}
            </span>
          ))}
        </div>
      )}
    </a>
  )
}

type Tab = 'votes' | 'bills' | 'exec' | 'laws'

const short = (full?: string) => (full ?? '').replace(/^(Rep\.|Sen\.|Del\.|Resident Commissioner)\s+([^,]+),\s*([^[]+?)\s*\[(\w+)-(\w+)(?:-[^\]]*)?\]$/, '$1 $3 $2 ($4-$5)')

type BillSort = 'stage' | 'recent' | 'cosponsors' | 'news' | 'subject' | 'chamber'
const SORTS: { id: BillSort; label: string }[] = [
  { id: 'stage', label: 'Furthest along' },
  { id: 'recent', label: 'Latest action' },
  { id: 'cosponsors', label: 'Most cosponsors' },
  { id: 'news', label: 'Most in the news' },
  { id: 'subject', label: 'Subject' },
  { id: 'chamber', label: 'House, then Senate' },
]

/** Bills furthest along first. Each row carries the key facts; tap it to unfold the summary, the people behind it and its path so far. */
function Bills({ stories, open }: { stories: Story[]; open: (s: Story) => void }) {
  const { reg } = useApp()
  const [scope, setScope] = useState<'moving' | 'all'>('moving')
  const [openId, setOpenId] = useState<string | null>(null)
  const [sort, setSort] = useState<BillSort>('stage')
  const [all, setAll] = useState(false)
  const [only, setOnly] = useState<number | null>(null)
  const rows = useMemo(() => {
    const votes = new Map<string, Vote[]>()
    for (const v of reg.votes) if (v.bill) votes.set(billKey(v.bill), [...(votes.get(billKey(v.bill)) ?? []), v])
    const texts = stories.map((s) => ({ s, text: `${s.title} ${s.dek ?? ''}`, low: `${s.title} ${s.dek ?? ''}`.toLowerCase() }))
    return reg.bills
      .map((b: Bill) => {
        const name = billName(b.title)?.toLowerCase()
        const digits = b.number.match(/\d+/)?.[0] ?? '' // cheap to look for, so the full pattern runs on few stories
        const numRe = new RegExp(`\\b${b.number.replace(/[.\s]+/g, '\\.?\\s?')}\\b`, 'i')
        const hits = texts.filter((t) => (t.text.includes(digits) && numRe.test(t.text)) || (name ? t.low.includes(name) : false)).map((t) => t.s)
        return { b, stage: b.detail?.law ? 5 : billStage(b.latest), votes: votes.get(billKey(b.number)) ?? [], news: hits.slice(0, 3), newsCount: hits.length }
      })
      .sort((x, y) => y.stage - x.stage || y.b.date.localeCompare(x.b.date))
  }, [reg.bills, reg.votes, stories])
  const moving = rows.filter((r) => r.stage >= 1 || r.votes.length > 0)
  const list = useMemo(() => {
    const base = (scope === 'moving' && moving.length ? moving : rows).filter((r) => only === null || r.stage === only)
    const recent = (x: (typeof rows)[number], y: (typeof rows)[number]) => y.b.date.localeCompare(x.b.date)
    if (sort === 'recent') base.sort(recent)
    if (sort === 'cosponsors') base.sort((x, y) => (y.b.detail?.cosponsors ?? -1) - (x.b.detail?.cosponsors ?? -1) || y.stage - x.stage)
    if (sort === 'news') base.sort((x, y) => y.newsCount - x.newsCount || y.votes.length - x.votes.length || y.stage - x.stage)
    if (sort === 'subject') base.sort((x, y) => (x.b.detail?.area ?? '~').localeCompare(y.b.detail?.area ?? '~') || y.stage - x.stage)
    if (sort === 'chamber') base.sort((x, y) => Number(/^S/.test(x.b.number)) - Number(/^S/.test(y.b.number)) || y.stage - x.stage || recent(x, y))
    return base
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, scope, sort, only])
  const most = Math.max(1, ...BILL_STAGES.map((_, i) => rows.filter((r) => r.stage === i).length))
  if (!rows.length) return <p className="empty sm">The bill tracker fills in after the next build. It reads Congress.gov's free API.</p>
  return (
    <>
      <div className="reg-pipe" role="group" aria-label="Bills at each stage">
        {BILL_STAGES.map((label, i) => {
          const n = rows.filter((r) => r.stage === i).length
          return (
            <button key={label} className={only === i ? 'on' : undefined} aria-pressed={only === i} disabled={!n} onClick={() => { setOnly(only === i ? null : i); setScope('all') }}>
              <b>{n}</b>
              <i style={{ height: `${Math.max(4, Math.sqrt(n / most) * 44)}px` }} />
              <small>{label}</small>
            </button>
          )
        })}
      </div>
      <div className="reg-bill-bar">
        <Chips value={scope} onChange={(s) => { setScope(s); setOnly(null) }} options={[{ id: 'moving', label: `Moving (${moving.length})` }, { id: 'all', label: `All recent (${rows.length})` }]} />
        <label className="reg-sort">
          <span>Sort</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as BillSort)} aria-label="Sort bills by">
            {SORTS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </label>
      </div>
      <p className="reg-sub">Tap a bill for its summary, sponsors and path. {updated(reg.updatedAt)}.</p>
      <Cols className="reg-bills" min={285} max={2}>
        {list.slice(0, all ? 150 : 20).map(({ b, stage, votes, news }) => {
          const d = b.detail
          const on = openId === b.id
          const facts = [d?.sponsor && short(d.sponsor), d?.cosponsors ? `${d.cosponsors} cosponsor${d.cosponsors > 1 ? 's' : ''}` : null, d?.area].filter(Boolean)
          return (
            <article key={b.id} className={on ? 'on' : undefined}>
              <button className="reg-bill" aria-expanded={on} onClick={() => setOpenId(on ? null : b.id)}>
                <small>
                  <b>{b.number}</b> · <em className={`stage s${stage}`}>{BILL_STAGES[stage]}</em> · {fmtDate(b.date)}
                  <span className="chev" aria-hidden="true">{on ? '▴' : '▾'}</span>
                </small>
                <strong>{b.title}</strong>
                <span className="reg-stage" role="img" aria-label={`Stage ${stage + 1} of ${BILL_STAGES.length}: ${BILL_STAGES[stage]}`}>
                  {BILL_STAGES.map((_, i) => <i key={i} className={i <= stage ? 'on' : undefined} />)}
                </span>
                {facts.length > 0 && <span className="reg-bill-facts">{facts.join(' · ')}</span>}
                {!on && b.latest && <span className="reg-bill-latest">{b.latest}</span>}
              </button>
              {on && (
                <div className="reg-bill-open">
                  <h4>Where it stands</h4>
                  <ol className="reg-bill-path">
                    {BILL_STAGES.map((label, i) => (
                      <li key={label} className={i < stage ? 'done' : i === stage ? 'now' : undefined}>{label}</li>
                    ))}
                  </ol>
                  {d?.law && <p className="reg-bill-law">Signed into law: {d.law}</p>}
                  {d?.steps?.length ? (
                    <ul className="reg-bill-steps">
                      {d.steps.map((st, i) => (
                        <li key={i}>
                          <time>{fmtDate(`${st.date}T12:00:00`)}</time>
                          <span>{st.text}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    b.latest && <p className="reg-bill-p">{b.latest}</p>
                  )}
                  {votes.length > 0 && (
                    <div className="reg-bill-links">
                      {votes.slice(0, 3).map((v) => (
                        <a key={v.id} href={v.url} target="_blank" rel="noopener noreferrer">
                          {v.chamber} roll call {v.num}: {v.yea}–{v.nay}{v.result ? `, ${v.result.toLowerCase()}` : ''}
                        </a>
                      ))}
                    </div>
                  )}
                  {d?.summary && (
                    <>
                      <h4>What it does{d.summaryAs ? <small> · summary as {d.summaryAs.toLowerCase()}</small> : null}</h4>
                      <p className="reg-bill-p">{d.summary}</p>
                    </>
                  )}
                  {(d?.sponsor || d?.committees?.length) && (
                    <>
                      <h4>Who is behind it</h4>
                      <dl className="reg-bill-who">
                        {d?.sponsor && (
                          <>
                            <dt>Sponsor</dt>
                            <dd>{short(d.sponsor)}{d.introduced ? `, introduced ${fmtDate(`${d.introduced}T12:00:00`, { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}</dd>
                          </>
                        )}
                        {d?.cosponsors ? (
                          <>
                            <dt>Cosponsors</dt>
                            <dd>
                              {d.cosponsors}{d.parties ? ` (${d.parties})` : ''}
                              {d.cosponsorNames?.length ? `: ${d.cosponsorNames.map(short).join('; ')}${d.cosponsors > d.cosponsorNames.length ? '; and others' : ''}` : ''}
                            </dd>
                          </>
                        ) : null}
                        {d?.committees?.length ? (
                          <>
                            <dt>Committees</dt>
                            <dd>{d.committees.join('; ')}</dd>
                          </>
                        ) : null}
                        {d?.area && (
                          <>
                            <dt>Subject</dt>
                            <dd>{d.area}</dd>
                          </>
                        )}
                      </dl>
                    </>
                  )}
                  {!d && <p className="reg-sub">Summary and sponsors are read from Congress.gov a few bills at a time and appear here once this one is reached.</p>}
                  {news.length > 0 && (
                    <>
                      <h4>In the news</h4>
                      <div className="reg-bill-links">
                        {news.map((s) => (
                          <button key={s.id} onClick={() => open(s)}>
                            {s.title} <small>{outletOf(s)}</small>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  <div className="reg-bill-links row">
                    <a href={b.url} target="_blank" rel="noopener noreferrer">Full bill on Congress.gov</a>
                    {d?.cbo && <a href={d.cbo.url} target="_blank" rel="noopener noreferrer">CBO cost estimate</a>}
                  </div>
                </div>
              )}
            </article>
          )
        })}
      </Cols>
      {!all && list.length > 20 && (
        <button className="crowd-more" onClick={() => setAll(true)}>
          Show all {list.length} bills
        </button>
      )}
    </>
  )
}

export function Congress({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const { reg } = useApp()
  const [tab, setTab] = useState<Tab>('bills')
  const [chamber, setChamber] = useState<'all' | 'House' | 'Senate'>('all')
  const stories = useRegisterStories()
  const news = useMemo(() => stories.filter((s) => s.tags.includes('congress') || s.tags.includes('whitehouse')), [stories])
  const votes = reg.votes.filter((v) => chamber === 'all' || v.chamber === chamber)
  const pres = reg.docs.filter((d) => !/rule/i.test(d.kind))
  const rules = reg.docs.filter((d) => /rule/i.test(d.kind))
  return (
    <div className="screen reg-congress">
      <Chips value={tab} onChange={setTab} options={[{ id: 'bills', label: 'Bills moving' }, { id: 'votes', label: 'Roll calls' }, { id: 'exec', label: 'White House & rules' }, { id: 'laws', label: 'New laws' }]} />
      {tab === 'votes' && (
        <>
          <Chips value={chamber} onChange={setChamber} options={[{ id: 'all', label: 'Both' }, { id: 'House', label: 'House' }, { id: 'Senate', label: 'Senate' }]} />
          <div className="votes">{votes.length ? votes.slice(0, 20).map((v) => <VoteCard key={v.id} v={v} />) : <p className="empty sm">No recorded votes yet. {updated(reg.updatedAt)}.</p>}</div>
        </>
      )}
      {tab === 'bills' && <Bills stories={stories} open={open} />}
      {tab === 'exec' && (
        <div className="pair">
          <div>
          <h3 className="reg-h3">Presidential documents</h3>
          <ul className="docs">
            {pres.slice(0, 25).map((d) => (
              <li key={d.id}>
                <a href={d.url} target="_blank" rel="noopener noreferrer">
                  <small>
                    <b>{d.number ?? d.kind}</b> · {fmtDate(d.date)}
                  </small>
                  <strong>{d.title}</strong>
                  {d.abstract && <span>{d.abstract}</span>}
                </a>
              </li>
            ))}
            {!pres.length && <p className="empty sm">Loading the Federal Register…</p>}
          </ul>
          </div>
          <div>
          <h3 className="reg-h3">Major rules</h3>
          <ul className="docs">
            {rules.slice(0, 20).map((d) => (
              <li key={d.id}>
                <a href={d.url} target="_blank" rel="noopener noreferrer">
                  <small>
                    <b>{d.kind}</b> · {d.agency} · {fmtDate(d.date)}
                  </small>
                  <strong>{d.title}</strong>
                </a>
              </li>
            ))}
          </ul>
          </div>
        </div>
      )}
      {tab === 'laws' && (
        <ul className="docs two">
          {reg.laws.length ? (
            reg.laws.map((d) => (
              <li key={d.id}>
                <a href={d.url} target="_blank" rel="noopener noreferrer">
                  <small>
                    <b>Public law</b> · {fmtDate(d.date)}
                  </small>
                  <strong>{d.title}</strong>
                </a>
              </li>
            ))
          ) : (
            <p className="empty sm">New public laws from GovInfo appear here.</p>
          )}
        </ul>
      )}
      <div className={reg.floor.length > 0 ? 'pair w' : undefined}>
      {reg.floor.length > 0 && (
        <Mod title="On the floor" note="Congress.gov, today">
          <ul className="reg-floor">
            {reg.floor.slice(0, 10).map((f, i) => (
              <li key={i}>
                <span className={`chamber ${f.chamber.toLowerCase()}`}>{f.chamber}</span>
                <ExtLink href={f.url}>{f.text}</ExtLink>
              </li>
            ))}
          </ul>
        </Mod>
      )}
      <Mod title="Watch live" note="Floor and hearing video">
        <div className="reg-live">
          <ExtLink href="https://www.c-span.org/networks/?channel=c-span">C-SPAN · House</ExtLink>
          <ExtLink href="https://www.c-span.org/networks/?channel=c-span-2">C-SPAN2 · Senate</ExtLink>
          <ExtLink href="https://www.c-span.org/networks/?channel=c-span-3">C-SPAN3 · Hearings</ExtLink>
          <ExtLink href="https://live.house.gov">House floor</ExtLink>
          <ExtLink href="https://www.senate.gov/floor/">Senate floor</ExtLink>
        </div>
      </Mod>
      </div>
      <h2 className="h2">Congress & White House news</h2>
      <StoryList stories={news} open={open} activeId={activeId} limit={60} />
    </div>
  )
}
