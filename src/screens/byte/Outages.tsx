// Outages: what the big services say about themselves on their own status pages, trouble first.
import { useMemo } from 'react'
import { Cols } from '../../components/Cols'
import { SERVICES, type ServiceStatus } from '../../data/byte'
import type { Story } from '../../data/types'
import { useApp } from '../../state'
import { ago } from '../../lib/time'
import { Mod, StoryList, useRegisterStories } from '../register/parts'
import { Credit, Out } from './parts'

const WORD: Record<ServiceStatus['level'], string> = { ok: 'Normal', minor: 'Some trouble', major: 'Major trouble', critical: 'Down', maintenance: 'Maintenance' }
const SIGN: Record<ServiceStatus['level'], string> = { ok: '✓', minor: '!', major: '!!', critical: '✕', maintenance: '⚙' }
const ORDER = ['critical', 'major', 'minor', 'maintenance', 'ok']
export const Level = ({ s }: { s: ServiceStatus }) => <span className={`byte-level ${s.level}`}><i aria-hidden="true">{SIGN[s.level]}</i>{WORD[s.level]}</span>

export function Trouble({ list }: { list: ServiceStatus[] }) {
  return (
    <ul className="byte-trouble">
      {list.map((s) => (
        <li key={s.id}>
          <header><strong>{s.name}</strong><Level s={s} /></header>
          {s.incidents.length ? s.incidents.map((i) => (
            <p key={i.name + i.since}>
              <Out href={i.url ?? s.url}>{i.name}</Out>
              {i.note && <span>{i.note}</span>}
              {i.since && <small>Began {ago(i.since)} ago</small>}
            </p>
          )) : <p><Out href={s.url}>{s.text}</Out></p>}
        </li>
      ))}
    </ul>
  )
}

export function Outages({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const { byte } = useApp()
  const all = useRegisterStories()
  const list = useMemo(() => [...byte.status].sort((a, b) => ORDER.indexOf(a.level) - ORDER.indexOf(b.level) || a.name.localeCompare(b.name)), [byte.status])
  const bad = list.filter((s) => s.level !== 'ok')
  const fine = list.filter((s) => s.level === 'ok')
  const missing = SERVICES.filter((s) => !list.some((x) => x.id === s.id))
  const news = useMemo(() => all.filter((s) => /\boutages?\b|\bdown for\b|goes down|went down|is down\b|service disruption|knocked offline/i.test(s.title)).slice(0, 20), [all])
  return (
    <div className="screen byte-page">
      {bad.length > 0 && <Mod title="Reporting trouble" note="In the services’ own words"><Trouble list={bad} /></Mod>}
      {fine.length > 0 && (
        <Mod title={bad.length ? 'Everything else is normal' : 'Everything is normal'} note="Tap for the service’s own page">
          <Cols max={3} min={200}>{fine.map((s) => <a key={s.id} className="byte-fine" href={s.url} target="_blank" rel="noopener noreferrer"><strong>{s.name}</strong><Level s={s} /></a>)}</Cols>
        </Mod>
      )}
      {missing.length > 0 && <p className="reg-sub">Not read yet: {missing.map((s, i) => <span key={s.id}>{i > 0 && ', '}<Out href={s.url}>{s.name}</Out></span>)}.</p>}
      <Credit>Read from each company’s public status page every few minutes. Companies are sometimes slow to admit an outage.</Credit>
      {news.length > 0 && <Mod title="Outages in the news"><StoryList stories={news} open={open} activeId={activeId} /></Mod>}
    </div>
  )
}
