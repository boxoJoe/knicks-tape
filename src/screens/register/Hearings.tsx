// Hearings and testimony: the committee schedule (with witnesses and their
// written testimony where Congress.gov has it), published transcripts, and
// the news about who testified and what they said.
import { useMemo, useState } from 'react'
import { Chips } from '../../components/ui'
import type { Hearing } from '../../data/register'
import type { Story } from '../../data/types'
import { useApp } from '../../state'
import { ExtLink, fmtDate, fmtTime, Mod, StoryList, useRegisterStories } from './parts'

function HearingCard({ h }: { h: Hearing }) {
  const d = h.date ? new Date(h.date) : null
  return (
    <article className="hearing">
      <div className="hearing-date">
        {d ? (
          <>
            <b>{d.toLocaleDateString([], { day: 'numeric' })}</b>
            <small>{d.toLocaleDateString([], { month: 'short' })}</small>
          </>
        ) : (
          <small>TBA</small>
        )}
      </div>
      <div className="hearing-body">
        <small>
          <span className={`chamber ${h.chamber.toLowerCase()}`}>{h.chamber}</span> {h.committee}
          {d ? ` · ${fmtDate(h.date, { weekday: 'short' })} ${fmtTime(h.date)}` : ''}
          {h.room ? ` · ${h.room}` : ''}
        </small>
        {h.url ? <ExtLink href={h.url}>{h.title}</ExtLink> : <strong>{h.title}</strong>}
        {h.witnesses && h.witnesses.length > 0 && (
          <details>
            <summary>{h.witnesses.length} witness{h.witnesses.length > 1 ? 'es' : ''}</summary>
            <ul>{h.witnesses.map((w) => <li key={w}>{w}</li>)}</ul>
          </details>
        )}
        {h.docs && h.docs.length > 0 && (
          <div className="hearing-docs">
            {h.docs.map((d, i) => (
              <ExtLink key={i} href={d.url}>
                {d.label}
              </ExtLink>
            ))}
          </div>
        )}
      </div>
    </article>
  )
}

export function Hearings({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const { reg } = useApp()
  const [when, setWhen] = useState<'upcoming' | 'recent'>('upcoming')
  const stories = useRegisterStories()
  const news = useMemo(() => stories.filter((s) => s.tags.includes('testimony')), [stories])
  const today = new Date(new Date().toDateString()).toISOString()
  const list = when === 'upcoming' ? reg.hearings.filter((h) => !h.date || h.date >= today) : reg.hearings.filter((h) => h.date && h.date < today).reverse()
  return (
    <div className="screen reg-hearings">
      <Mod title="Committee schedule" note="House and Senate">
        <Chips value={when} onChange={setWhen} options={[{ id: 'upcoming', label: 'Upcoming' }, { id: 'recent', label: 'Recent' }]} />
        <div className="hearings">{list.length ? list.slice(0, 30).map((h) => <HearingCard key={h.id} h={h} />) : <p className="empty sm">No {when} hearings listed. Congress may be in recess.</p>}</div>
      </Mod>
      <h2 className="h2">Testimony in the news</h2>
      <StoryList stories={news} open={open} activeId={activeId} limit={40} empty="No testimony stories in the last few days." />
      {reg.transcripts.length > 0 && (
        <Mod title="Published transcripts" note="GovInfo">
          <ul className="docs">
            {reg.transcripts.slice(0, 15).map((d) => (
              <li key={d.id}>
                <a href={d.url} target="_blank" rel="noopener noreferrer">
                  <small>{fmtDate(d.date)}</small>
                  <strong>{d.title}</strong>
                </a>
              </li>
            ))}
          </ul>
        </Mod>
      )}
    </div>
  )
}
