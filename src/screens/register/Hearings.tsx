// Hearings and testimony: the committee schedule (with witnesses and their
// written testimony where Congress.gov has it), published transcripts, and
// the news about who testified and what they said.
import { useMemo, useState } from 'react'
import { Cols } from '../../components/Cols'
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
  const [asked, setWhen] = useState<'upcoming' | 'recent' | null>(null)
  const stories = useRegisterStories()
  const news = useMemo(() => stories.filter((s) => s.tags.includes('testimony')), [stories])
  const today = new Date(new Date().toDateString()).toISOString()
  // In a recess there is nothing ahead, so the pane opens on the hearings just held.
  const ahead = reg.hearings.some((h) => !h.date || h.date >= today)
  const when = asked ?? (ahead || !reg.hearings.length ? 'upcoming' : 'recent')
  const list = when === 'upcoming' ? reg.hearings.filter((h) => !h.date || h.date >= today) : reg.hearings.filter((h) => h.date && h.date < today).reverse()
  return (
    <div className="screen reg-hearings">
      <Mod title="Committee schedule" note={ahead || !reg.hearings.length ? 'House and Senate' : 'House and Senate · nothing scheduled ahead right now'}>
        <Chips value={when} onChange={setWhen} options={[{ id: 'upcoming', label: 'Upcoming' }, { id: 'recent', label: 'Recent' }]} />
        {list.length ? (
          <Cols className="hearings" min={280} max={2}>
            {list.slice(0, 30).map((h) => (
              <HearingCard key={h.id} h={h} />
            ))}
          </Cols>
        ) : (
          <p className="empty sm">No {when} hearings listed. Congress may be in recess.</p>
        )}
      </Mod>
      <h2 className="h2">Testimony in the news</h2>
      <StoryList stories={news} open={open} activeId={activeId} limit={40} empty="No testimony stories in the last few days." />
      {reg.transcripts.length > 0 && (
        <Mod title="Published transcripts" note="GovInfo">
          <ul className="docs two">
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
