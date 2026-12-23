// Currents' planning desk, in four parts: each region's planning process (its newest
// study documents, next meeting, and Order No. 1920 filings against FERC's schedule),
// the planned transmission projects, the formula rate cases, and the news.
import { useMemo, useState } from 'react'
import { Block, Cols } from '../../components/Cols'
import { ORDER_1920_SCHEDULE_URL, PLANNING_REGIONS, type PlanningRegion } from '../../data/currents'
import { documentUrl } from '../../data/currents-hot'
import { openCase } from '../../data/currents-rates'
import type { PlanDoc, PlanningData, PlanRegion } from '../../data/planning'
import { handoff, usePlanning, useRates, type PlanView } from '../../data/planning-state'
import type { Story } from '../../data/types'
import { useApp } from '../../state'
import { ago } from '../../lib/time'
import { ExtLink, Mod, outletOf, StoryList } from '../register/parts'
import { fmtDay, untilLabel, useCurrentsStories, useWidth } from './parts'
import { useArrive } from './arrive'
import { dayText } from './planning-parts'
import { PlanProjects } from './PlanProjects'
import { RateDesk } from './RateCases'

const day = (d: string) => new Date(`${d}T17:00:00Z`)
/** The regions under Order No. 1920, and ERCOT, which plans under Texas rules. */
const TIMED = PLANNING_REGIONS
const REGIONS: PlanningRegion[] = [...PLANNING_REGIONS, { id: 'ERCOT', name: 'ERCOT', market: true, area: 'Most of Texas, planned under the Texas commission’s rules rather than FERC’s Order No. 1920', site: 'https://www.ercot.com/gridinfo/planning', words: /\bercot\b/i }]
/** Regions whose own pages turn away or cannot serve an automatic reader. */
const NO_PAGE: Record<string, string> = {
  MISO: 'MISO’s site turns away automatic reading, so its study documents are a tap away on the planning site.',
  NYISO: 'NYISO draws its meeting pages in the browser, so its study documents are a tap away on the planning site.',
  FRCC: 'Florida’s council posts no study documents that can be read automatically.',
  WestConnect: 'WestConnect’s document library cannot be read automatically.',
}
/** Meetings about transmission planning, by the names operators give the committees that do it. */
const PLAN_MEETING = /planning|transmission|TEAC|\bPAC\b|\bRPG\b|\bESPWG\b|\bTPAS\b|interregional|long.?range|expansion/i

function Timeline({ pick, value }: { pick: (id: string) => void; value: string }) {
  const dates = TIMED.flatMap((r) => [r.first, r.second].filter(Boolean) as string[]).map((d) => day(d).getTime())
  const t0 = Math.min(...dates, Date.now()) - 30 * 864e5
  const t1 = Math.max(...dates) + 30 * 864e5
  const [box, boxW] = useWidth<HTMLElement>()
  const W = Math.max(300, boxW)
  const L = W < 480 ? 112 : 140
  const rowH = 26
  const x = (t: number) => L + ((t - t0) / (t1 - t0)) * (W - L - 10)
  const H = TIMED.length * rowH + 30
  const months: number[] = []
  const m = new Date(t0)
  m.setUTCDate(1)
  for (let t = m.getTime(); t < t1; ) {
    months.push(t)
    const d = new Date(t)
    d.setUTCMonth(d.getUTCMonth() + (W < 480 ? 6 : 3))
    t = d.getTime()
  }
  return (
    <figure className="cur-timeline" ref={box}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Order No. 1920 compliance deadlines by planning region">
        {months.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={0} y2={H - 22} className="grid" />
            <text x={x(t)} y={H - 6} textAnchor="middle" className="tick">
              {new Date(t).toLocaleDateString([], { month: 'short', year: '2-digit', timeZone: 'UTC' })}
            </text>
          </g>
        ))}
        <line x1={x(Date.now())} x2={x(Date.now())} y1={0} y2={H - 22} className="now" />
        {TIMED.map((r, i) => {
          const y = 8 + i * rowH
          const a = r.first ? day(r.first).getTime() : undefined
          const b = r.second ? day(r.second).getTime() : undefined
          return (
            <g key={r.id} onClick={() => pick(r.id)} style={{ cursor: 'pointer' }} className={value === r.id ? 'on' : undefined}>
              <text x={4} y={y + 12} className={`tl-name ${r.market ? '' : 'nm'}`}>
                {r.name.replace(/ \(.*\)$/, '')}
              </text>
              {a && b && <line x1={x(a)} x2={x(b)} y1={y + 8} y2={y + 8} className="tl-span" />}
              {a && <circle cx={x(a)} cy={y + 8} r="6" className={a < Date.now() ? 'tl-pt done' : 'tl-pt'} />}
              {b && b !== a && <rect x={x(b) - 5} y={y + 3} width="10" height="10" className={b < Date.now() ? 'tl-pt done' : 'tl-pt'} />}
            </g>
          )
        })}
      </svg>
      <figcaption className="cur-legend">
        <span>
          <i className="tl-key c" /> First compliance filing
        </span>
        <span>
          <i className="tl-key s" /> Second filing
        </span>
        <span>
          <i className="tl-key nm" /> Non-market region
        </span>
        <ExtLink href={ORDER_1920_SCHEDULE_URL}>FERC’s schedule</ExtLink>
      </figcaption>
    </figure>
  )
}

function Docs({ docs }: { docs: PlanDoc[] }) {
  const [all, setAll] = useState(false)
  // one heading per meeting or study, its documents beneath
  const groups: { key: string; d: string; g?: string; docs: PlanDoc[] }[] = []
  for (const x of all ? docs : docs.slice(0, 4)) {
    const last = groups.at(-1)
    if (last && last.d === x.d && last.g === x.g) last.docs.push(x)
    else groups.push({ key: `${x.d}|${x.u}`, d: x.d, g: x.g, docs: [x] })
  }
  return (
    <div className="cur-plan-docs">
      {groups.map((g) => (
        <div key={g.key}>
          <small>{dayText(g.d)}{g.g ? ` · ${g.g}` : ''}</small>
          {g.docs.map((x) => <ExtLink key={x.u} href={x.u}>{x.t}</ExtLink>)}
        </div>
      ))}
      {docs.length > 4 && <button className="reg-more" onClick={() => setAll(!all)}>{all ? 'Fewer' : `${docs.length - 4} more documents`}</button>}
    </div>
  )
}

function RegionCard({ r, plan, projects, rates, stories, open, show, start = false }: { r: PlanningRegion; start?: boolean; plan?: PlanRegion; projects: boolean; rates: number; stories: Story[]; open: (s: Story) => void; show: (v: PlanView, region: string) => void }) {
  const { cur } = useApp()
  const [cases, setCases] = useState(start)
  const news = stories.filter((s) => Date.now() - Date.parse(s.publishedAt) < 90 * 864e5 && r.words.test(`${s.title} ${s.dek ?? ''}`) && (s.tags.includes('transmission') || s.tags.includes('planning'))).slice(0, 2)
  const now = new Date().toISOString()
  const meeting = cur.meetings.filter((m) => m.org === r.id && m.start > now && PLAN_MEETING.test(m.title)).sort((a, b) => a.start.localeCompare(b.start))[0]
  const next = [r.first, r.second].filter((d): d is string => !!d && day(d).getTime() > Date.now()).sort()[0]
  const filed = plan?.cases ?? []
  const waiting = filed.filter((c) => /awaiting/i.test(c.status)).length
  return (
    <article className={`cur-region ${r.market ? 'mkt' : 'nm'}`} id={`region-${r.id}`}>
      <header>
        <strong>{r.name}</strong>
        <i className="cur-tag">{r.market ? 'RTO/ISO' : 'Non-market'}</i>
        <ExtLink href={r.site} className="reg-more">Planning site</ExtLink>
      </header>
      <p>{r.area}</p>
      {!!plan?.studies?.length && (
        <div className="cur-plan-now">
          <small>Latest studies posted</small>
          {plan.studies.map((s) => <ExtLink key={s.t} href={s.u}>{s.t}</ExtLink>)}
        </div>
      )}
      {r.id === 'SCRTP' && <p>Its own site says it merges into SERTP on January 1, 2027.</p>}
      <dl className="cur-dl">
        {meeting && (
          <div className="wide">
            <dt>Next planning meeting</dt>
            <dd>{meeting.url ? <ExtLink href={meeting.url}>{meeting.title}</ExtLink> : meeting.title}, {fmtDay(meeting.start, { month: 'short', day: 'numeric' })}</dd>
          </div>
        )}
        {next && (
          <div>
            <dt>Order 1920 filing due</dt>
            <dd className="due">{dayText(next)}, {untilLabel(`${next}T17:00:00Z`)}</dd>
          </div>
        )}
        {filed.length > 0 && (
          <div>
            <dt>Order 1920 at FERC</dt>
            <dd><button className="cur-linkbtn" aria-expanded={cases} onClick={() => setCases(!cases)}>{filed.length} filing{filed.length === 1 ? '' : 's'}, {waiting === filed.length ? 'all waiting' : `${waiting} waiting`}</button></dd>
          </div>
        )}
      </dl>
      {r.secondNote && <p className="cur-note">Second filing: {r.secondNote}.</p>}
      {cases && (
        <ul className="cur-mini">
          {filed.map((c) => (
            <li key={c.docket}>
              <small>{dayText(c.filed)} · {c.docket} · {c.status}{c.on ? ` ${dayText(c.on)}` : ''}</small> <ExtLink href={documentUrl(c.id)}>{c.utility}: {c.title}</ExtLink>
            </li>
          ))}
        </ul>
      )}
      {plan?.docs.length ? <Docs docs={plan.docs} /> : NO_PAGE[r.id] && <p className="cur-note">{NO_PAGE[r.id]}</p>}
      {(projects || rates > 0) && (
        <div className="cur-row">
          {projects && <button className="cur-follow" onClick={() => show('projects', r.id)}>Planned projects</button>}
          {rates > 0 && <button className="cur-follow" onClick={() => show('rates', r.id)}>{rates} open rate case{rates === 1 ? '' : 's'}</button>}
        </div>
      )}
      {news.length > 0 && (
        <ul className="cur-mini">
          {news.map((s) => (
            <li key={s.id}>
              <small>{ago(s.publishedAt)} · {outletOf(s)}</small> <button className="cur-linkbtn" onClick={() => open(s)}>{s.title}</button>
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}

function Regions({ planning, stories, open, show }: { planning: PlanningData; stories: Story[]; open: (s: Story) => void; show: (v: PlanView, region: string) => void }) {
  const rates = useRates()
  const [asked] = useState(() => {
    const c = handoff.card
    delete handoff.card
    return c
  })
  useArrive(asked && `region-${asked.region}`)
  const [sel, setSel] = useState('')
  const [kind, setKind] = useState<'all' | 'nm' | 'mkt'>('all')
  const regions = REGIONS.filter((r) => kind === 'all' || (kind === 'nm' ? !r.market : r.market))
  // the region with the newest document first: that is where planning is moving
  const newest = (r: PlanningRegion) => planning.regions[r.id]?.docs[0]?.d ?? planning.regions[r.id]?.cases[0]?.filed ?? ''
  const latest = Object.entries(planning.regions).flatMap(([id, r]) => r.docs.filter((x) => !/minutes|agenda/i.test(x.t)).slice(0, 6).map((x) => ({ ...x, id }))).sort((a, b) => b.d.localeCompare(a.d)).filter((x, i, a) => a.slice(0, i).filter((y) => y.id === x.id).length < 2).slice(0, 8)
  return (
    <>
      <div className="pair w">
        <Mod title="Just posted" note={planning.updatedAt ? `Study documents from ${Object.values(planning.regions).filter((r) => r.docs.length).length} regions’ own pages · read ${ago(planning.updatedAt)} ago` : 'Loading…'}>
          <ul className="cur-mini big">
            {latest.map((x) => (
              <li key={x.u}>
                <small>{dayText(x.d)} · {x.id === 'ISONE' ? 'ISO-NE' : x.id}{x.g ? ` · ${x.g}` : ''}</small>
                <br />
                <ExtLink href={x.u}>{x.t}</ExtLink>
              </li>
            ))}
          </ul>
        </Mod>
        <Mod title="Order No. 1920 deadlines" note="When each region owes FERC its long-term planning rules">
          <Timeline
            value={sel}
            pick={(id) => {
              setSel(id)
              setKind('all')
              requestAnimationFrame(() => document.getElementById(`region-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
            }}
          />
        </Mod>
      </div>
      <div className="chips sm">
        {([['all', 'All regions'], ['mkt', 'RTOs & ISOs'], ['nm', 'Non-market regions']] as const).map(([id, l]) => (
          <button key={id} className={kind === id ? 'chip on' : 'chip'} onClick={() => setKind(id)}>{l}</button>
        ))}
      </div>
      <Cols min={300} max={3} className="cur-regions rowgap">
        {[...regions].sort((a, b) => newest(b).localeCompare(newest(a))).map((r) => (
          <Block key={r.id} w={planning.regions[r.id]?.docs.length ? 4 : 2}>
            <RegionCard r={r} plan={planning.regions[r.id]} projects={planning.lists.some((l) => l.region === r.id)} rates={rates.cases.filter((c) => c.region === r.id && openCase(c.status)).length} stories={stories} open={open} show={show} start={asked?.region === r.id && asked.cases} />
          </Block>
        ))}
      </Cols>
      <p className="cur-note">Dates are FERC’s schedule as of its last update; extensions are granted from time to time, so check the docket. Filing status comes from FERC’s eLibrary.</p>
    </>
  )
}

const VIEWS: [PlanView, string][] = [['regions', 'Regions'], ['projects', 'Planned projects'], ['rates', 'Formula rates'], ['news', 'News']]
export function Planning({ open, activeId, go }: { open: (s: Story) => void; activeId?: string; go: (r: string) => void }) {
  const stories = useCurrentsStories()
  const planning = usePlanning()
  const [view, setView] = useState<PlanView>(() => {
    const v = handoff.view ?? 'regions'
    delete handoff.view
    return v
  })
  const news = useMemo(() => stories.filter((s) => s.tags.includes('planning') || s.tags.includes('transmission')), [stories])
  const show = (v: PlanView, region: string) => {
    handoff.region = region
    setView(v)
    document.querySelector('.cur-planning')?.scrollIntoView({ block: 'start' })
  }
  return (
    <div className="screen cur-planning">
      <div className="chips" role="tablist" aria-label="Planning">
        {VIEWS.map(([id, l]) => (
          <button key={id} role="tab" aria-selected={view === id} className={view === id ? 'chip on' : 'chip'} onClick={() => setView(id)}>{l}</button>
        ))}
      </div>
      {view === 'regions' && <Regions planning={planning} stories={stories} open={open} show={show} />}
      {view === 'projects' && <PlanProjects planning={planning} go={go} />}
      {view === 'rates' && <RateDesk />}
      {view === 'news' && (
        <Mod title="Planning and interconnection news">
          <StoryList stories={news} open={open} activeId={activeId} limit={40} />
        </Mod>
      )}
    </div>
  )
}
