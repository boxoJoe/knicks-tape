// Congress and the White House: what's on the floor, the latest roll calls
// (with party splits), bills on the move, new laws, executive orders and
// major rules, then the news from the Congress desk.
import { useMemo, useState } from 'react'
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

/** Bills furthest along first, each with its progress, its roll calls and the news about it. */
function Bills({ stories, open }: { stories: Story[]; open: (s: Story) => void }) {
  const { reg } = useApp()
  const [scope, setScope] = useState<'moving' | 'all'>('moving')
  const rows = useMemo(() => {
    const votes = new Map<string, Vote[]>()
    for (const v of reg.votes) if (v.bill) votes.set(billKey(v.bill), [...(votes.get(billKey(v.bill)) ?? []), v])
    return reg.bills
      .map((b: Bill) => {
        const name = billName(b.title)
        const numRe = new RegExp(`\\b${b.number.replace(/[.\s]+/g, '\\.?\\s?')}\\b`, 'i')
        const news = stories.filter((s) => numRe.test(`${s.title} ${s.dek ?? ''}`) || (name ? `${s.title} ${s.dek ?? ''}`.toLowerCase().includes(name.toLowerCase()) : false)).slice(0, 3)
        return { b, stage: billStage(b.latest), votes: votes.get(billKey(b.number)) ?? [], news }
      })
      .sort((x, y) => y.stage - x.stage || y.b.date.localeCompare(x.b.date))
  }, [reg.bills, reg.votes, stories])
  const moving = rows.filter((r) => r.stage >= 1 || r.votes.length > 0)
  const list = scope === 'moving' && moving.length ? moving : rows
  if (!rows.length) return <p className="empty sm">The bill tracker fills in after the next build. It reads Congress.gov's free API.</p>
  return (
    <>
      <Chips value={scope} onChange={setScope} options={[{ id: 'moving', label: `Moving (${moving.length})` }, { id: 'all', label: `All recent (${rows.length})` }]} />
      <ul className="docs reg-bills">
        {list.slice(0, 80).map(({ b, stage, votes, news }) => (
          <li key={b.id}>
            <a href={b.url} target="_blank" rel="noopener noreferrer">
              <small>
                <b>{b.number}</b> · {fmtDate(b.date)} · <em className={`stage s${stage}`}>{BILL_STAGES[stage]}</em>
              </small>
              <strong>{b.title}</strong>
              <span className="reg-stage" role="img" aria-label={`Stage ${stage + 1} of ${BILL_STAGES.length}: ${BILL_STAGES[stage]}`}>
                {BILL_STAGES.map((_, i) => <i key={i} className={i <= stage ? 'on' : undefined} />)}
              </span>
              {b.latest && <span>{b.latest}</span>}
            </a>
            {(votes.length > 0 || news.length > 0) && (
              <div className="reg-bill-links">
                {votes.slice(0, 3).map((v) => (
                  <a key={v.id} href={v.url} target="_blank" rel="noopener noreferrer">
                    {v.chamber} roll {v.num}: {v.yea}–{v.nay}{v.result ? `, ${v.result.toLowerCase()}` : ''}
                  </a>
                ))}
                {news.map((s) => (
                  <button key={s.id} onClick={() => open(s)}>
                    {s.title} <small>{outletOf(s)}</small>
                  </button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

export function Congress({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const { reg } = useApp()
  const [tab, setTab] = useState<Tab>('votes')
  const [chamber, setChamber] = useState<'all' | 'House' | 'Senate'>('all')
  const stories = useRegisterStories()
  const news = useMemo(() => stories.filter((s) => s.tags.includes('congress') || s.tags.includes('whitehouse')), [stories])
  const votes = reg.votes.filter((v) => chamber === 'all' || v.chamber === chamber)
  const pres = reg.docs.filter((d) => !/rule/i.test(d.kind))
  const rules = reg.docs.filter((d) => /rule/i.test(d.kind))
  return (
    <div className="screen reg-congress">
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
      <Chips value={tab} onChange={setTab} options={[{ id: 'votes', label: 'Roll calls' }, { id: 'bills', label: 'Bills moving' }, { id: 'exec', label: 'White House & rules' }, { id: 'laws', label: 'New laws' }]} />
      {tab === 'votes' && (
        <>
          <Chips value={chamber} onChange={setChamber} options={[{ id: 'all', label: 'Both' }, { id: 'House', label: 'House' }, { id: 'Senate', label: 'Senate' }]} />
          <div className="votes">{votes.length ? votes.slice(0, 20).map((v) => <VoteCard key={v.id} v={v} />) : <p className="empty sm">No recorded votes yet. {updated(reg.updatedAt)}.</p>}</div>
        </>
      )}
      {tab === 'bills' && <Bills stories={stories} open={open} />}
      {tab === 'exec' && (
        <>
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
        </>
      )}
      {tab === 'laws' && (
        <ul className="docs">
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
      <h2 className="h2">Congress & White House news</h2>
      <StoryList stories={news} open={open} activeId={activeId} limit={60} />
    </div>
  )
}
