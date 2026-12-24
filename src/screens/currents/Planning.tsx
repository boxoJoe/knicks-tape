// Currents' planning desk, in four parts: the overview (what is due next, every region's
// cycle on one timeline with the federal dates, and one region in detail), the planned
// transmission projects, the formula rate cases, and the news.
import { useMemo, useState } from 'react'
import { ORDER_1920_SCHEDULE_URL, PLANNING_REGIONS, type PlanningRegion } from '../../data/currents'
import { documentUrl } from '../../data/currents-hot'
import { openCase } from '../../data/currents-rates'
import type { PlanDoc, PlanningData } from '../../data/planning'
import { BAAJA_FERC_URL } from '../../data/planning-cycles'
import { handoff, usePlanning, useRates, type PlanView } from '../../data/planning-state'
import type { Story } from '../../data/types'
import { useApp } from '../../state'
import { ago } from '../../lib/time'
import { ExtLink, Mod, outletOf, StoryList } from '../register/parts'
import { fmtDay, useCurrentsStories, useWidth } from './parts'
import { useArrive } from './arrive'
import { Board, LawBoard, NextUp, PLACE, Steps } from './PlanBoard'
import { dayText, regionName } from './planning-parts'
import { PlanProjects } from './PlanProjects'
import { RateDesk } from './RateCases'

/** FERC's planning regions, and ERCOT, which plans under Texas rules. */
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

function RegionDetail({ r, law, planning, stories, open, show, start = false }: { r: PlanningRegion; law: (id: string) => void; start?: boolean; planning: PlanningData; stories: Story[]; open: (s: Story) => void; show: (v: PlanView, region: string) => void }) {
  const { cur } = useApp()
  const rates = useRates()
  const [cases, setCases] = useState(start)
  // South Carolina's region merges into the Southeast's on January 1, 2027, so they share a row
  const ids = r.id === 'SERTP' ? ['SERTP', 'SCRTP'] : [r.id]
  const plans = ids.flatMap((id) => planning.regions[id] ?? [])
  const docs = plans.flatMap((p) => p.docs).sort((a, b) => b.d.localeCompare(a.d))
  const filed = plans.flatMap((p) => p.cases).sort((a, b) => b.filed.localeCompare(a.filed))
  const words = REGIONS.filter((x) => ids.includes(x.id)).map((x) => x.words)
  const news = stories.filter((s) => Date.now() - Date.parse(s.publishedAt) < 90 * 864e5 && words.some((w) => w.test(`${s.title} ${s.dek ?? ''}`)) && (s.tags.includes('transmission') || s.tags.includes('planning'))).slice(0, 3)
  const now = new Date().toISOString()
  const meeting = cur.meetings.filter((m) => ids.includes(m.org) && m.start > now && PLAN_MEETING.test(m.title)).sort((a, b) => a.start.localeCompare(b.start))[0]
  const waiting = filed.filter((c) => /awaiting/i.test(c.status)).length
  const lists = ids.filter((id) => planning.lists.some((l) => l.region === id))
  const openRates = ids.map((id) => ({ id, n: rates.cases.filter((c) => c.region === id && openCase(c.status)).length })).filter((x) => x.n)
  return (
    <div className="cur-pd">
      <div className="hd">
        <p>{r.area}</p>
        <ExtLink href={r.site} className="reg-more">Planning site</ExtLink>
      </div>
      {(lists.length > 0 || openRates.length > 0) && (
        <div className="cur-row">
          {lists.map((id) => <button key={id} className="cur-follow" onClick={() => show('projects', id)}>{ids.length > 1 ? `${id} planned projects` : 'Planned projects'}</button>)}
          {openRates.map((x) => <button key={x.id} className="cur-follow" onClick={() => show('rates', x.id)}>{x.n} open rate case{x.n === 1 ? '' : 's'}</button>)}
        </div>
      )}
      <Steps key={r.id} region={r.id} law={law} />
      {meeting && (
        <div className="cur-pd-s">
          <h4>Next planning meeting</h4>
          <p>{meeting.url ? <ExtLink href={meeting.url}>{meeting.title}</ExtLink> : meeting.title}, {fmtDay(meeting.start, { month: 'short', day: 'numeric' })}</p>
        </div>
      )}
      {(docs.length > 0 || NO_PAGE[r.id]) && (
        <div className="cur-pd-s">
          <h4>Newest documents</h4>
          {docs.length ? <Docs docs={docs} /> : <p className="cur-note">{NO_PAGE[r.id]}</p>}
        </div>
      )}
      {filed.length > 0 && (
        <div className="cur-pd-s">
          <h4>Order No. 1920 at FERC</h4>
          <button className="cur-linkbtn" aria-expanded={cases} onClick={() => setCases(!cases)}>{filed.length} filing{filed.length === 1 ? '' : 's'}, {waiting === filed.length ? 'all waiting on FERC' : `${waiting} waiting on FERC`}</button>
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
        </div>
      )}
      {news.length > 0 && (
        <div className="cur-pd-s">
          <h4>In the news</h4>
          <ul className="cur-mini">
            {news.map((s) => (
              <li key={s.id}>
                <small>{ago(s.publishedAt)} · {outletOf(s)}</small> <button className="cur-linkbtn" onClick={() => open(s)}>{s.title}</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function Overview({ planning, stories, open, show }: { planning: PlanningData; stories: Story[]; open: (s: Story) => void; show: (v: PlanView, region: string) => void }) {
  const rates = useRates()
  const [asked] = useState(() => {
    const c = handoff.card
    delete handoff.card
    return c && { ...c, region: c.region === 'SCRTP' ? 'SERTP' : c.region }
  })
  useArrive(asked && `region-${asked.region}`)
  const [box, width] = useWidth<HTMLDivElement>(0)
  // with room, the picked region opens beside the board, so one is always open
  const beside = width >= 860
  const [picked, setSel] = useState(asked?.region ?? '')
  const [lawId, setLawId] = useState('')
  const [lawFor, setLawFor] = useState('')
  const showLaw = (id: string) => {
    setLawId(id)
    document.getElementById('cur-baaja')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const sel = picked || (beside ? 'PJM' : '')
  const detail = (id: string) => {
    const r = REGIONS.find((x) => x.id === id)
    return r && <RegionDetail key={id} r={r} law={showLaw} planning={planning} stories={stories} open={open} show={show} start={asked?.region === id && asked.cases} />
  }
  const pick = (id: string) => {
    setSel(id)
    requestAnimationFrame(() => document.getElementById(`region-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  const openRates = rates.cases.filter((c) => openCase(c.status))
  const latest = Object.entries(planning.regions).flatMap(([id, r]) => r.docs.filter((x) => !/minutes|agenda/i.test(x.t)).slice(0, 6).map((x) => ({ ...x, id }))).sort((a, b) => b.d.localeCompare(a.d)).filter((x, i, a) => a.slice(0, i).filter((y) => y.id === x.id).length < 2).slice(0, 8)
  const law = (
    <div id="cur-baaja"><Mod title="What BAAJA requires" note={<>Its planning, interconnection, permit, rate and market deadlines. The law is the Bipartisan American Affordability and Jobs Act, signed December 3, 2026. <ExtLink href={BAAJA_FERC_URL}>FERC’s page</ExtLink></>}>
      <LawBoard value={lawId} pick={setLawId} region={lawFor || sel || 'PJM'} setRegion={setLawFor} />
    </Mod></div>
  )
  return (
    <div ref={box} className="cur-ov">
      <NextUp pick={pick} />
      {beside ? (
        <div className="cur-pbx">
          <div>
            <Mod title="Where each region stands"><Board value={sel} pick={(id) => id && setSel(id)} law={showLaw} /></Mod>
            {law}
          </div>
          <Mod title={PLACE[sel] ?? regionName(sel)}>{detail(sel)}</Mod>
        </div>
      ) : (
        <Mod title="Where each region stands"><Board value={sel} pick={setSel} law={showLaw} detail={detail} /></Mod>
      )}
      {!beside && law}
      <div>
        <Mod title="Just posted" note={planning.updatedAt ? `Study documents from the regions’ own pages, read ${ago(planning.updatedAt)} ago` : 'Loading…'}>
          <ul className="cur-mini big cur-posted">
            {latest.map((x) => (
              <li key={x.u}>
                <small>{dayText(x.d)} · {regionName(x.id)}{x.g ? ` · ${x.g}` : ''}</small>
                <br />
                <ExtLink href={x.u}>{x.t}</ExtLink>
              </li>
            ))}
          </ul>
          <div className="cur-row">
              <button className="cur-follow" onClick={() => show('projects', '')}>All planned projects</button>
              {openRates.length > 0 && <button className="cur-follow" onClick={() => show('rates', '')}>{openRates.length} open rate cases</button>}
          </div>
        </Mod>
      </div>
      <p className="cur-note">Order No. 1920 dates are <ExtLink href={ORDER_1920_SCHEDULE_URL}>FERC’s schedule</ExtLink>; extensions are granted from time to time, so check the docket. Filing status comes from FERC’s eLibrary.</p>
    </div>
  )
}

const VIEWS: [PlanView, string][] = [['regions', 'Overview'], ['projects', 'Planned projects'], ['rates', 'Formula rates'], ['news', 'News']]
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
    if (region) handoff.region = region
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
      {view === 'regions' && <Overview planning={planning} stories={stories} open={open} show={show} />}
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
