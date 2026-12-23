// Currents' stakeholder calendar: RTO/ISO committee meetings (PJM, ISO-NE,
// ERCOT, CAISO, SPP calendars, plus the MISO, PJM and SPP meetings FERC staff
// say they will attend), FERC's open meeting, grouped by day; and what the
// operators themselves are putting out.
import { useMemo, useState } from 'react'
import { Block, Cols } from '../../components/Cols'
import { ISOS, isoById, type Meeting } from '../../data/currents'
import type { Story } from '../../data/types'
import { handoff } from '../../data/planning-state'
import { useApp } from '../../state'
import { ExtLink, Mod, StoryList } from '../register/parts'
import { useArrive } from './arrive'
import { fmtClock, fmtDay, isoColor, untilLabel, useCurrentsStories } from './parts'

const ORGS = [...ISOS.map((i) => ({ id: i.id, label: i.short })), { id: 'FERC', label: 'FERC' }, { id: 'NERC', label: 'NERC' }]
const BIG = /board|members committee|markets? committee|markets and reliability|\bmrc\b|\bmc\b|participants committee|planning advisory|\bpac\b|teac|tac\b|\bmopc\b|regional state committee|\brsc\b|operating committee|transmission (expansion|committee)|reliability committee|open meeting|technical conference|stakeholder symposium|ipsac/i

/** The next eight weeks, one stacked bar a week, in each operator's color. */
function Weeks({ meetings }: { meetings: Meeting[] }) {
  const now = new Date()
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)).getTime()
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const from = new Date(monday + i * 7 * 864e5)
    const list = meetings.filter((m) => new Date(m.start).getTime() >= monday + i * 7 * 864e5 && new Date(m.start).getTime() < monday + (i + 1) * 7 * 864e5)
    return { from, n: list.length, orgs: ORGS.map((o) => ({ ...o, n: list.filter((m) => m.org === o.id).length })).filter((o) => o.n) }
  })
  const max = Math.max(...weeks.map((w) => w.n))
  if (max < 4) return null
  return (
    <figure className="cur-wk" aria-label="Meetings per week">
      {weeks.map((w, i) => (
        <div key={i} title={w.orgs.map((o) => `${o.label} ${o.n}`).join(', ')}>
          <b>{w.n || ''}</b>
          <span style={{ height: `${(w.n / max) * 60}px` }}>
            {w.orgs.map((o) => (
              <i key={o.id} style={{ flexGrow: o.n, background: isoColor(o.id) }} />
            ))}
          </span>
          <small>{i === 0 ? 'This week' : w.from.toLocaleDateString([], { month: 'short', day: 'numeric' })}</small>
        </div>
      ))}
    </figure>
  )
}

export function Meetings({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const { cur } = useApp()
  const [asked] = useState(() => {
    const m = cur.meetings.find((x) => x.id === handoff.meeting)
    delete handoff.meeting
    return m
  })
  useArrive(asked && `meet-${asked.id}`)
  const [org, setOrg] = useState(asked?.org ?? 'all')
  const [major, setMajor] = useState(false)
  const [all, setAll] = useState(!!asked)
  const list = useMemo(() => cur.meetings.filter((m) => (org === 'all' || m.org === org) && (!major || BIG.test(m.title)) && new Date(m.start).getTime() > Date.now() - 12 * 3600e3), [cur.meetings, org, major])
  const byDay = useMemo(() => {
    const m = new Map<string, typeof list>()
    for (const x of list.slice(0, 250)) {
      const k = new Date(x.start).toDateString()
      if (!m.has(k)) m.set(k, [])
      m.get(k)!.push(x)
    }
    return [...m]
  }, [list])
  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const m of cur.meetings) c[m.org] = (c[m.org] ?? 0) + 1
    return c
  }, [cur.meetings])
  const week = cur.meetings.filter((m) => new Date(m.start).getTime() < Date.now() + 7 * 864e5 && new Date(m.start).getTime() > Date.now() - 12 * 3600e3)
  const stories = useCurrentsStories()
  const rtoNews = useMemo(() => stories.filter((s) => s.tags.includes('rto')), [stories])
  return (
    <div className="screen cur-meetings">
      <Mod title="Stakeholder meetings" note={`${week.length} in the next 7 days · ${cur.meetings.length} on the calendar`}>
        <div className="chips sm">
          <button className={org === 'all' ? 'chip on' : 'chip'} onClick={() => setOrg('all')}>
            All
          </button>
          {ORGS.filter((o) => counts[o.id]).map((o) => (
            <button key={o.id} className={org === o.id ? 'chip on' : 'chip'} onClick={() => setOrg(o.id)}>
              <i className="dot" style={{ background: isoColor(o.id) }} />
              {o.label} ({counts[o.id]})
            </button>
          ))}
          <button className={major ? 'chip on' : 'chip'} onClick={() => setMajor(!major)} aria-pressed={major}>
            Boards & senior committees only
          </button>
        </div>
        <Weeks meetings={cur.meetings} />
        {!byDay.length ? (
          <p className="empty sm">{cur.meetings.length ? 'Nothing matches.' : 'Waiting for the operators’ calendars.'}</p>
        ) : (
          <Cols min={280} max={2} className="gap" down={byDay.length > 40}>
            {byDay.slice(0, all ? undefined : 24).map(([day, ms]) => (
              <Block key={day} w={ms.length + 0.5}>
              <section>
                <h3 className="cur-day">
                  {fmtDay(ms[0].start, { weekday: 'long', month: 'short', day: 'numeric' })} <small>{new Date(ms[0].start).toDateString() === new Date().toDateString() ? 'today' : untilLabel(ms[0].start)}</small>
                </h3>
                <ul className="cur-meets">
                  {ms.map((m) => (
                    <li key={m.id} id={`meet-${m.id}`} className={BIG.test(m.title) ? 'big' : undefined}>
                      <span className="cur-when">{m.allDay ? <small>all day</small> : <b>{fmtClock(m.start)}</b>}</span>
                      <i className="cur-tag" style={{ background: isoColor(m.org) }}>
                        {isoById(m.org)?.short ?? m.org}
                      </i>
                      <span className="cur-what">
                        {m.url ? <ExtLink href={m.url}>{m.title}</ExtLink> : <strong>{m.title}</strong>}
                        <small>
                          {m.location ? `${m.location} · ` : ''}
                          {m.source}
                        </small>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
              </Block>
            ))}
          </Cols>
        )}
        {!all && byDay.length > 24 && (
          <button className="crowd-more" onClick={() => setAll(true)}>
            Show {byDay.length - 24} later days
          </button>
        )}
        <p className="cur-note">Sources: PJM’s published meetings calendar, ISO-NE committee calendars, ERCOT, CAISO and SPP calendar pages, FERC staff-attendance notices (MISO, SPP, PJM and others) and FERC’s Sunshine Act notices. Times are shown in your time zone.</p>
      </Mod>
      <Mod title="From the operators" note="RTO/ISO news and the coverage of their stakeholder processes">
        <StoryList stories={rtoNews} open={open} activeId={activeId} limit={30} />
      </Mod>
    </div>
  )
}
