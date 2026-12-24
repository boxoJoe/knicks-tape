// The Opinion tab: columns, op-eds and editorials from the key papers, newest first,
// under a heading for each day. Pick one paper, or read them all side by side.
import { useMemo, useState } from 'react'
import { Cols } from '../../components/Cols'
import { Icon } from '../../components/Icon'
import { SourceBar } from '../../components/SourceBar'
import { AccessBadge, Empty, Monogram } from '../../components/ui'
import { OPINION_KEEP_H } from '../../data/register-opinion'
import type { Story } from '../../data/types'
import { dateText } from '../../lib/dates'
import { ago } from '../../lib/time'
import { useApp } from '../../state'
import { outletOf, useRegisterFeed } from './parts'

/** Pieces shown before "Show more". */
const PAGE = 60

function Piece({ s, open, active }: { s: Story; open: (s: Story) => void; active: boolean }) {
  const app = useApp()
  const saved = app.saved.has(s.id)
  return (
    <article className={active ? 'reg-long-row on' : 'reg-long-row'}>
      <button className="reg-long-main" onClick={() => open(s)}>
        <span className="reg-long-src">
          <Monogram sourceId={s.sourceId} size={22} />
          <b>{outletOf(s)}</b>
          <span>{ago(s.publishedAt)}</span>
          <AccessBadge story={s} subscribed={app.subscribed} />
        </span>
        <strong>{s.title}</strong>
        {s.author && <span className="reg-op-by">{s.author}</span>}
        {s.dek && <span className="reg-long-dek">{s.dek}</span>}
      </button>
      <button className={saved ? 'save on' : 'save'} onClick={() => app.toggleSaved(s)} aria-label={saved ? 'Remove from saved' : 'Save for later'} aria-pressed={saved}>
        <Icon name="saved" size={20} />
      </button>
    </article>
  )
}

export function Opinion({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const feed = useRegisterFeed()
  const [paper, setPaper] = useState('all')
  const [shown, setShown] = useState(PAGE)
  const all = useMemo(() => {
    const now = Date.now()
    return feed
      .filter((s) => {
        const age = now - new Date(s.publishedAt).getTime()
        return s.tags.includes('opinion') && age < OPINION_KEEP_H * 3600e3 && age > -5 * 60e3
      })
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  }, [feed])
  const papers = useMemo(() => {
    const m = new Map<string, { id: string; label: string; count: number; sourceId: string }>()
    for (const s of all) {
      const id = outletOf(s)
      const cur = m.get(id) ?? { id, label: id, count: 0, sourceId: s.sourceId }
      cur.count++
      m.set(id, cur)
    }
    return [...m.values()]
  }, [all])
  // A paper with nothing left on file falls back to everyone, as its dropdown does.
  const list = papers.some((p) => p.id === paper) ? all.filter((s) => outletOf(s) === paper) : all
  const days: { day: string; list: Story[] }[] = []
  for (const s of list.slice(0, shown)) {
    const day = dateText(s.publishedAt, { weekday: 'long', month: 'long', day: 'numeric' })
    if (days.at(-1)?.day !== day) days.push({ day, list: [] })
    days.at(-1)!.list.push(s)
  }
  return (
    <div className="screen reg-opinion">
      <p className="reg-sub">Columns, op-eds and editorials from the last four days, newest first.</p>
      {all.length > 0 && (
        <div className="filters">
          <SourceBar value={paper} options={papers} total={all.length} onChange={(p) => { setPaper(p); setShown(PAGE) }} />
        </div>
      )}
      {days.map((d) => (
        <section key={d.day}>
          <h2 className="reg-op-day">{d.day}</h2>
          <Cols max={2}>
            {d.list.map((s) => <Piece key={s.id} s={s} open={open} active={s.id === activeId} />)}
          </Cols>
        </section>
      ))}
      {!all.length && <Empty>No opinion pieces yet. Feeds refresh every 5 minutes.</Empty>}
      {list.length > shown && (
        <button className="crowd-more" onClick={() => setShown((n) => n + PAGE)}>
          Show {Math.min(PAGE, list.length - shown)} more
        </button>
      )}
    </div>
  )
}
