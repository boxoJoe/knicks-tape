// Every upcoming UFC event with its full card, and recent results.
import { useState } from 'react'
import { Chips } from '../../components/ui'
import { mainEvent, pastEvents, resultLine, upcoming, winnerName, type UfcEvent } from '../../data/ufc'
import { tap } from '../../lib/haptics'
import { gameDay, gameTime } from '../../lib/time'
import { useApp } from '../../state'
import { Card } from './parts'

type Tab = 'upcoming' | 'results'

function EventItem({ e, open, onToggle }: { e: UfcEvent; open: boolean; onToggle: () => void }) {
  const m = mainEvent(e)
  const w = m && winnerName(m)
  return (
    <article className={open ? 'event open' : 'event'}>
      <button className="event-h" onClick={onToggle} aria-expanded={open}>
        <span className="event-date">
          <b>{new Date(e.date).toLocaleDateString([], { month: 'short' })}</b>
          <span>{new Date(e.date).getDate()}</span>
        </span>
        <span className="event-b">
          <strong>{e.short}</strong>
          {m && (
            <span className="event-m">
              {e.state === 'post' && w ? (
                <>
                  <b>{w}</b> def. {m.result?.winner === 'a' ? m.b.name : m.a.name} · {resultLine(m)}
                </>
              ) : (
                <>
                  {m.a.name} vs {m.b.name}
                </>
              )}
            </span>
          )}
          <small>
            {e.state === 'post' ? '' : `${gameDay(e.date)} ${gameTime(e.date)} · `}
            {[e.venue, e.city].filter(Boolean).join(', ')}
            {e.tv && e.state !== 'post' ? ` · ${e.tv}` : ''} · {e.bouts.length} fights
          </small>
        </span>
      </button>
      {open && <Card bouts={e.bouts} />}
    </article>
  )
}

export function Events() {
  const { ufc } = useApp()
  const [tab, setTab] = useState<Tab>('upcoming')
  const [open, setOpen] = useState<string | null>(null)
  const list = tab === 'upcoming' ? upcoming(ufc) : pastEvents(ufc)
  return (
    <div className="screen">
      <Chips
        value={tab}
        options={[
          { id: 'upcoming', label: `Upcoming (${upcoming(ufc).length})` },
          { id: 'results', label: 'Results' },
        ]}
        onChange={(t) => {
          setTab(t)
          setOpen(null)
        }}
      />
      {list.length === 0 ? (
        <p className="empty">{ufc.events.length ? 'Nothing here right now.' : 'Loading events…'}</p>
      ) : (
        <div className="events">
          {list.map((e) => (
            <EventItem
              key={e.id}
              e={e}
              open={open === e.id}
              onToggle={() => {
                tap()
                setOpen(open === e.id ? null : e.id)
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}
