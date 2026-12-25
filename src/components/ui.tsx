import type { ReactNode } from 'react'
import { sourceById } from '../data/sources'
import type { Story } from '../data/types'
import { ago } from '../lib/time'
import { Icon } from './Icon'

export function Monogram({ sourceId, size = 34 }: { sourceId: string; size?: number }) {
  const s = sourceById(sourceId)
  return (
    <span className="mono" style={{ background: s.color, width: size, height: size, fontSize: size * (s.short.length > 2 ? 0.3 : 0.38) }}>
      {s.short}
    </span>
  )
}

export function Chips<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="chips" role="tablist">
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={value === o.id} className={value === o.id ? 'chip on' : 'chip'} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="sec">
      <header className="sec-h">
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  )
}

export function AccessBadge({ story, subscribed }: { story: Story; subscribed: Set<string> }) {
  const s = sourceById(story.sourceId)
  if (s.access === 'free') return null
  if (subscribed.has(s.id)) return <span className="badge sub">Subscribed</span>
  return (
    <span className="badge lock">
      <Icon name="lock" size={12} /> {s.access === 'paid' ? 'Subscribers' : 'Metered'}
    </span>
  )
}

const KIND_VERB: Record<string, string> = { video: 'watch', podcast: 'listen' }

export function StoryRow({ story, subscribed, saved, active, onOpen, onSave, big, noDek }: {
  story: Story
  subscribed: Set<string>
  saved: boolean
  active?: boolean
  onOpen: () => void
  onSave: () => void
  big?: boolean
  noDek?: boolean // headline only
}) {
  const s = sourceById(story.sourceId)
  const brand = typeof document === 'undefined' ? '' : document.documentElement.dataset.brand
  return (
    <article className={`story${big ? ' big' : ''}${active ? ' active' : ''}`}>
      <button className="story-main" onClick={onOpen}>
        <div className="story-meta">
          <Monogram sourceId={s.id} size={big ? 30 : 24} />
          <span className="src">{story.outlet ?? s.name}</span>
          <span className="dot">·</span>
          <span>{ago(story.publishedAt)}</span>
          {story.minutes ? (
            <>
              <span className="dot">·</span>
              <span>
                {story.minutes} min {KIND_VERB[s.kind] ?? 'read'}
              </span>
            </>
          ) : null}
        </div>
        <h3>{story.title}</h3>
        {story.dek && !noDek && <p className="dek">{story.dek}</p>}
        <div className="story-tags">
          <AccessBadge story={story} subscribed={subscribed} />
          {story.full && <span className="badge full">Read in app</span>}
          {story.tags.includes('breaking') && brand !== 'register' && brand !== 'byte' && <span className="badge breaking">Breaking</span>}
          {story.tags.includes('rumor') && <span className="badge rumor-tag">Rumor</span>}
          {story.tags.includes('injury') && <span className="badge injury">Injury</span>}
        </div>
      </button>
      <button className={saved ? 'save on' : 'save'} onClick={onSave} aria-label={saved ? 'Remove from saved' : 'Save for later'} aria-pressed={saved}>
        <Icon name="saved" size={20} />
      </button>
    </article>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>
}
