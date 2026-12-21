// Elections: the worldwide calendar with countdowns, live market odds on
// races, and the election desk's news.
import { useMemo, useState } from 'react'
import { Block, Cols } from '../../components/Cols'
import { Chips } from '../../components/ui'
import { mapName } from '../../data/register'
import type { Story } from '../../data/types'
import { useApp } from '../../state'
import { WorldMap } from './WorldMap'
import { Mod, pct, StoryList, useRegisterStories } from './parts'

const ELECTION_RE = /election|primary|governor|senate race|house race|mayor|parliament|president(ial)?|vote|referendum|nominee|party control|win the/i

export function Elections({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const { reg } = useApp()
  const [range, setRange] = useState<'90' | '365' | 'past'>('90')
  const [scope, setScope] = useState<'world' | 'us'>('world')
  const [picked, setPicked] = useState<string | null>(null)
  const stories = useRegisterStories()
  const news = useMemo(() => stories.filter((s) => s.tags.includes('election')), [stories])
  const today = new Date().toISOString().slice(0, 10)
  const us = scope === 'us'
  const cal = [...reg.elections].sort((a, b) => a.date.localeCompare(b.date)).filter((e) => {
    if (Boolean(e.us) !== us) return false
    const d = e.date.length === 7 ? `${e.date}-28` : e.date
    if (range === 'past') return d < today
    const days = (new Date(d).getTime() - Date.now()) / 864e5
    return d >= today && days <= (us ? 800 : Number(range))
  })
  const markets = reg.markets.filter((m) => m.tags.includes('elections') || ELECTION_RE.test(m.title)).slice(0, 8)
  const months = new Map<string, typeof cal>()
  for (const e of range === 'past' ? [...cal].reverse() : cal) {
    const k = e.date.slice(0, 7)
    months.set(k, [...(months.get(k) ?? []), e])
  }
  const when = (d: string) => (d.length === 10 ? new Date(`${d}T12:00:00`).toLocaleDateString([], { month: 'long', day: 'numeric' }) : new Date(`${d}-15`).toLocaleDateString([], { month: 'long', year: 'numeric' }))
  const fills: Record<string, string> = {}
  cal.forEach((e, i) => {
    fills[mapName(e.country ?? '')] ??= `color-mix(in srgb, #c8102e ${Math.round(90 - (i / Math.max(1, cal.length)) * 62)}%, var(--map-land))`
  })
  const pickedMap = picked && fills[picked] ? picked : null
  return (
    <div className="screen reg-elections">
      <Mod title="Election calendar" note={us ? 'Election Day, primaries, specials and runoffs' : 'National elections worldwide, from Wikipedia'}>
        <Chips value={scope} onChange={setScope} options={[{ id: 'world', label: 'World' }, { id: 'us', label: 'United States' }]} />
        {!us && <Chips value={range} onChange={setRange} options={[{ id: '90', label: 'Next 90 days' }, { id: '365', label: 'Next year' }, { id: 'past', label: 'Just held' }]} />}
        <div className={us ? undefined : 'elec-two'}>
        {!us && cal.length > 0 && (
          <div className="elec-map">
            <WorldMap label="Countries with national elections in this period" fills={fills} picked={pickedMap} onPick={(c) => setPicked(c === picked || !fills[c] ? null : c)} />
            <p className="reg-sub">{picked ? `${picked}: ${cal.filter((e) => mapName(e.country ?? '') === picked).map((e) => `${e.text.replace(/^[^,]*,\s*/, '')}, ${when(e.date)}`).join('; ')}` : 'The stronger the red, the sooner they vote. Tap a country.'}</p>
          </div>
        )}
        {cal.length ? (
          <Cols min={280} max={3} className="gap" down>
          {[...months.entries()].map(([m, list]) => (
            <Block key={m} w={list.length + 1}>
            <div className="cal-month">
              <h3 className="reg-h3">{new Date(`${m}-15`).toLocaleDateString([], { month: 'long', year: 'numeric' })}</h3>
              <ul className="cal">
                {list.map((e, i) => {
                  const days = e.date.length === 10 ? Math.round((new Date(`${e.date}T12:00:00`).getTime() - Date.now()) / 864e5) : null
                  return (
                    <li key={i}>
                      <span className="cal-day">{e.date.length === 10 ? Number(e.date.slice(8)) : '—'}</span>
                      <span className="cal-text">
                        {e.us && e.country && e.country !== 'United States' && <small>{e.country}</small>}
                        {e.text}
                      </span>
                      {days !== null && days >= 0 && <small className="cal-in">{days === 0 ? 'today' : `in ${days}d`}</small>}
                    </li>
                  )
                })}
              </ul>
            </div>
            </Block>
          ))}
          </Cols>
        ) : (
          <p className="empty sm">The calendar fills in after the next build.</p>
        )}
        </div>
        {us && cal.length > 0 && (
          <p className="reg-sub">Election Day follows federal law. Primary, special and runoff dates are read from Wikipedia's election pages and fill in as states set them.</p>
        )}
      </Mod>
      {markets.length > 0 && (
        <Mod title="Race odds" note="Prediction markets (Polymarket), not polls">
          <div className="reg-markets grid">
            {markets.map((m) => (
              <a key={m.id} className="reg-market" href={m.url} target="_blank" rel="noopener noreferrer">
                <strong>{m.title}</strong>
                {m.outcomes.map((o) => (
                  <span key={o.label} className="odds">
                    <span className="odds-l">{o.label}</span>
                    <span className="odds-t">
                      <i style={{ width: pct(o.p) }} />
                    </span>
                    <b>{pct(o.p)}</b>
                  </span>
                ))}
              </a>
            ))}
          </div>
        </Mod>
      )}
      <h2 className="h2">Election news</h2>
      <StoryList stories={news} open={open} activeId={activeId} limit={60} />
    </div>
  )
}
