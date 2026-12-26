// The Large Loads tab: every region's rules for connecting data centers and other big new
// customers on one time axis, how long each study takes, and the FERC cases open now. Every
// bar, date and docket opens a card with the dates in order, the documents and what FERC last did.
// Dates start from src/data/large-loads.ts (read by hand) and move when currents-load-dates.json has
// newer ones; dockets come from currents-loads.json. Both files are refreshed by the build.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { docketUrl } from '../../data/currents'
import { documentUrl } from '../../data/currents-hot'
import { LOAD_STATUS, undecided, type LoadDocket } from '../../data/currents-loads'
import { areaName, FERC_DAYS, LOAD_AREAS, LOAD_DOCKETS, LOAD_STATE, LOAD_TOPICS, loadStanding, LOADS_READ, loadStepEnd, STUDY_ROWS, type LoadArea, type LoadTopic } from '../../data/large-loads'
import { EPR_AS_OF, EPR_LARGE, EPR_ROUNDS, MISO_EPR, SPP_DONE, SPP_NOV, SPP_PORTAL, SPP_READ, STUDIES_READ, type SppStudies } from '../../data/load-studies'
import { FILINGS_READ, LOAD_FILINGS } from '../../data/load-filings'
import { changes, dead, liveItems, standing, watched, type LiveItem, type LiveStep, type LoadDates, type Standing } from '../../data/load-dates'
import { endOf, startOf, type StepKind } from '../../data/planning-cycles'
import { handoff, useLoadDates, useLoads, useLoadTerms } from '../../data/planning-state'
import { useBackToClose } from '../../lib/backSwipe'
import { ago } from '../../lib/time'
import { useApp } from '../../state'
import { Mod } from '../register/parts'
import { DocLink, DocsProvider } from './DocView'
import { Glossary } from './LoadGlossary'
import { useWidth } from './parts'
import { byHand, dayText } from './planning-parts'

/** The planning board's hues, checked for color-blind separation on both themes. */
const KIND: Record<StepKind, string> = { study: 'light-dark(#0891b2, #0e9bbd)', input: 'light-dark(#c2570c, #e07b1f)', decide: 'light-dark(#7c5cd6, #8f74e8)' }
const DAY = 864e5
const daysTo = (d: string) => Math.max(0, Math.ceil((startOf(d) - Date.now()) / DAY))
const span = (s: { from: string; to?: string; open?: boolean }) => {
  if (s.open) return `Since ${dayText(s.from)}`
  if (!s.to) return dayText(s.from)
  const [a, b] = [dayText(s.from), dayText(s.to)]
  return `${a.slice(-4) === b.slice(-4) ? a.slice(0, -5).replace(/,$/, '') : a} to ${b}`
}
const plural = (n: number, w: string) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`

/** What the card shows: a hand-read item or one docket. */
type Pick = { item: string } | { docket: string }
type Open = (p: Pick) => void

// ---------- dates that come from the dockets themselves ----------
interface DocketDate { d: string; k: 'due' | 'eff'; dockets: string[] }
function docketDates(ids: string[], by: Map<string, LoadDocket>, now: number): DocketDate[] {
  const out = new Map<string, DocketDate>()
  for (const id of ids) {
    const x = by.get(id)
    if (!x || !undecided(x.status)) continue
    for (const [k, d] of [['due', x.due], ['eff', x.eff]] as const) {
      if (!d || endOf(d) <= now) continue
      const had = out.get(k + d)
      if (had) had.dockets.push(id)
      else out.set(k + d, { d, k, dockets: [id] })
    }
  }
  return [...out.values()].sort((a, b) => a.d.localeCompare(b.d))
}
/** FERC has to answer a rate filing by the start date it asks for, unless its questions stopped the clock. */
const dateLabel = (d: DocketDate, by: Map<string, LoadDocket>) => (d.k === 'due' ? 'Comments due' : d.dockets.every((x) => /^ER/.test(x) && by.get(x)?.status === 'pending') ? 'FERC ruling needed' : 'Asked to start')

// ---------- where a step stands ----------
/** Purple, orange and cyan are the board's checked trio; what is not filed yet has no color of its own. */
const STAND: Record<Standing, string> = { reg: KIND.decide, asked: KIND.input, force: KIND.study, ahead: 'var(--muted)', done: 'var(--muted)', dead: 'var(--muted)' }
const standText = (k: Standing, i: LiveItem, meet?: boolean) =>
  meet ? 'Meeting'
  : k === 'reg' ? (i.area === 'ERCOT' ? 'Texas PUC step' : 'FERC step')
  : k === 'asked' ? (i.id === 'duke-nc' ? 'Proposed to the state' : 'Proposed at FERC')
  : k === 'force' ? (i.area === 'ERCOT' ? 'Approved by the PUC' : i.dockets?.length ? 'Approved by FERC' : 'In force')
  : k === 'ahead' ? 'Planned, not filed' : k === 'done' ? 'Done' : 'Not going ahead'
function Stand({ k, i, meet }: { k: Standing; i: LiveItem; meet?: boolean }) {
  return <span className={`cur-ll-k ${k}`} style={{ '--c': STAND[k] } as React.CSSProperties}>{standText(k, i, meet)}</span>
}
function StandKey() {
  return (
    <div className="cur-ll-key">
      <span><i className="mk reg" /><b>FERC step</b><small>Filing, brief or ruling</small></span>
      <span><i className="mk due" /><b>Comments due</b><small>At FERC</small></span>
      <span><i className="mk eff" /><b>FERC ruling needed</b><small>By requested start date</small></span>
      <span><i className="mk asked" /><b>Proposed</b><small>Waiting on FERC</small></span>
      <span><i className="mk force" /><b>Approved</b><small>In force</small></span>
      <span><i className="mk ahead" /><b>Planned</b><small>Not filed yet</small></span>
    </div>
  )
}

const since = (at: string) => (ago(at) === 'now' ? 'just now' : `${ago(at)} ago`)
const NEWS = { accepted: 'FERC accepted this', partly: 'FERC accepted part of this', rejected: 'FERC rejected this', withdrawn: 'This filing was withdrawn', answered: 'FERC’s questions were answered', deficient: 'FERC asked for more' }
const stateOf = (i: LiveItem) => (i.news?.status === 'rejected' ? 'Rejected' : i.news?.status === 'withdrawn' ? 'Withdrawn' : i.news?.status === 'accepted' ? 'Accepted' : i.news?.status === 'partly' ? 'Accepted in part' : LOAD_STATE[i.state])

// ---------- what has changed ----------
/** Moved dates, FERC's rulings and new documents, or a line saying nothing has moved. */
function Changes({ items, dates, open }: { items: LiveItem[]; dates: LoadDates; open: Open }) {
  const [more, setMore] = useState(false)
  const list = changes(items, dates).filter((c) => startOf(c.d) > Date.now() - 60 * DAY)
  const seen = [dates.checked.ercot && `ERCOT ${since(dates.checked.ercot)}`, dates.checked.ferc && `FERC filings ${since(dates.checked.ferc)}`, dates.checked.bpa && `Bonneville ${since(dates.checked.bpa)}`].filter(Boolean).join(', ')
  if (!seen) return null
  if (!list.length) return <p className="cur-note cur-ll-calm">No date has moved since {dayText(LOADS_READ)}. Checked {seen}.</p>
  return (
    <section className="cur-ll-changes" aria-label="What changed">
      <h3>What changed<small>Checked {seen}</small></h3>
      <ul>
        {list.slice(0, more ? 20 : 4).map((c) => (
          <li key={c.item + c.u + c.t}>
            <button onClick={() => open({ item: c.item })}>
              <small>{dayText(c.d)}</small>
              <span><b>{items.find((i) => i.id === c.item)!.name}</b> {c.t}{c.was && c.now && <em><s>{span(c.was)}</s> {span(c.now)}</em>}</span>
            </button>
          </li>
        ))}
      </ul>
      {list.length > 4 && <button className="cur-follow" onClick={() => setMore(!more)}>{more ? 'Fewer' : `${Math.min(20, list.length) - 4} more`}</button>}
    </section>
  )
}

// ---------- next up ----------
interface Due { key: string; d: string; when: string; area: LoadArea; t: string; sub?: string; to: Pick; soft?: boolean; k: string }
function nextDates(items: LiveItem[], dockets: LoadDocket[], now: number): Due[] {
  const out: Due[] = []
  for (const i of items) for (const s of i.steps) if (s.key && startOf(s.from) > now) out.push({ key: i.id + s.t, d: s.from, when: span(s), area: i.area, t: s.t, sub: i.name, to: { item: i.id }, soft: s.soft, k: standText(standing(i, s, now), i, s.meet) })
  // one operator's cases with the same deadline make one entry
  const due = new Map<string, LoadDocket[]>()
  for (const x of dockets) if (x.due && undecided(x.status) && endOf(x.due) > now) due.set(`${x.due}|${x.area}`, [...(due.get(`${x.due}|${x.area}`) ?? []), x])
  for (const [key, list] of due) out.push({ key, d: list[0].due!, when: dayText(list[0].due!), area: list[0].area, t: `Comments due${list.length > 1 ? ` in ${list.length} cases` : ''}`, sub: list.length > 1 ? list.map((x) => x.docket).join(', ') : (LOAD_DOCKETS[list[0].docket]?.name ?? list[0].docket), to: { docket: list[0].docket }, k: 'FERC step' })
  // an exact day before a month that starts then
  return out.sort((a, b) => startOf(a.d) - startOf(b.d) || b.d.length - a.d.length)
}
function NextUp({ list, open }: { list: Due[]; open: Open }) {
  if (!list.length) return null
  return (
    <section className="cur-ll-next" aria-label="Next dates">
      {list.slice(0, 8).map((x) => (
        <button key={x.key} onClick={() => open(x.to)}>
          <small>{x.when}{x.soft && ' (target)'}</small>
          <b>{x.t}</b>
          <span>{areaName(x.area)}: {x.sub}</span>
          <em>{x.k}</em>
          {x.d.length > 7 && <i>{daysTo(x.d) === 0 ? 'Today' : daysTo(x.d) === 1 ? '1 day' : `${daysTo(x.d)} days`}</i>}
        </button>
      ))}
    </section>
  )
}

// ---------- the board ----------
interface Mark { key: string; a: number; b: number; t: string; title: string; past?: boolean; shape: 'bar' | 'pt' | 'due' | 'eff'; k: Standing }
const CHAR = 6.2
/** Puts marks on as few lines as they fit, three at most for the sake of a name; a name with no room is left to the card. */
function place(marks: Mark[], W: number) {
  const ends: number[] = []
  const free = (from: number, to: number, most: number) => {
    for (let k = 0; k < Math.max(ends.length, 1) + 1 && k < most; k++) if ((ends[k] ?? -1) <= from && to <= W) return k
    return -1
  }
  return marks.sort((x, y) => x.a - y.a || y.b - x.b).map((m) => {
    const wide = m.t.length * CHAR + 8
    if (m.shape === 'bar' && m.b - m.a >= wide) {
      let k = free(m.a, m.b, 9)
      if (k < 0) k = ends.length
      ends[k] = m.b + 3
      return { m, k, label: 'in' as const }
    }
    // a name beside the mark, if the next mark leaves room or a second line is open
    if (!m.past) {
      const k = free(m.a, m.b + wide, 3)
      if (k >= 0) {
        ends[k] = m.b + wide
        return { m, k, label: 'after' as const }
      }
      // near the right edge a name reads back toward the middle
      const back = free(m.a - wide, m.b, 3)
      if (back >= 0 && m.a > wide) {
        ends[back] = m.b + 3
        return { m, k: back, label: 'before' as const }
      }
    }
    let k = free(m.a, m.b, 9)
    if (k < 0) k = ends.length
    ends[k] = m.b + 3
    return { m, k, label: undefined }
  })
}

function Board({ items, every: whole, all, by, sel, open, only }: { items: LiveItem[]; every: LiveItem[]; all: boolean; by: Map<string, LoadDocket>; sel?: string; open: Open; only: (a: LoadArea) => void }) {
  const [box, w] = useWidth<HTMLDivElement>()
  const wide = w >= 520
  const side = wide ? 176 : 0
  const W = Math.max(200, w - side)
  const now = Date.now()
  const d0 = new Date(now)
  const month = (n: number) => Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + n, 1, 5)
  const t0 = month(-1)
  // far enough to take in the latest date anyone has given
  const t1 = Math.max(month(18), ...whole.flatMap((i) => i.steps.map(loadStepEnd))) + 30 * DAY
  const x = (t: number) => ((Math.min(t1, Math.max(t0, t)) - t0) / (t1 - t0)) * W
  const every = Math.max(1, Math.ceil(46 / (W / ((t1 - t0) / (30.4 * DAY)))))
  const step = every > 6 ? 12 : every > 4 ? 6 : every === 4 ? 4 : every
  const ticks: number[] = []
  for (let n = -1; month(n) < t1; n++) if (new Date(month(n)).getUTCMonth() % step === 0) ticks.push(month(n))
  const ahead = (i: LiveItem) => i.steps.filter((s) => loadStepEnd(s) > now)
  const marks = (i: LiveItem): Mark[] => [
    ...i.steps.filter((s) => loadStepEnd(s) > t0 && startOf(s.from) < t1).map((s): Mark => {
      const a = x(startOf(s.from))
      const pt = !s.to && !s.open
      return { key: s.from + s.t, a: pt ? Math.max(0, a - 6) : a, b: pt ? Math.max(0, a - 6) + 12 : Math.max(a + 7, x(loadStepEnd(s)) - 2), t: s.t, title: `${span(s)}${s.soft ? ' (target)' : ''}: ${s.t}. ${standText(standing(i, s, now), i, s.meet)}`, past: loadStepEnd(s) <= now, shape: pt ? 'pt' : 'bar', k: standing(i, s, now) }
    }),
    ...docketDates(i.dockets ?? [], by, now).filter((d) => startOf(d.d) < t1).map((d): Mark => ({ key: d.k + d.d, a: Math.max(0, x(startOf(d.d)) - 6), b: Math.max(0, x(startOf(d.d)) - 6) + 12, t: dateLabel(d, by), title: `${dayText(d.d)}: ${dateLabel(d, by)}, ${d.dockets.join(', ')}`, shape: d.k, k: 'reg' })),
  ]
  /** For a track with nothing left on the chart: its first date past the edge, or who it waits on. */
  const quiet = (i: LiveItem) => {
    const next = ahead(i)[0]
    const at = by.get(i.dockets?.[0] ?? '')
    return next ? `${span(next)}: ${next.t}` : at && undecided(at.status) && i.state === 'asked' ? LOAD_STATUS[at.status] : i.state === 'force' ? 'In force, no dates ahead' : 'No dates ahead'
  }
  return (
    <div className={wide ? 'cur-ll-board' : 'cur-ll-board narrow'} ref={box}>
      <div className="ctl">
        <StandKey />
      </div>
      <div className="field">
      <div className="axis" aria-hidden="true">
        <div style={{ marginInlineStart: side }}>
          {ticks.map((t, n) => x(t) < W - 26 && (t < now ? x(now) - x(t) > 50 : x(t) - x(now) > 40) && (
            <span key={t} style={{ left: x(t) }}>
              {new Date(t).toLocaleDateString([], { month: 'short', timeZone: 'UTC' })}
              {(new Date(t).getUTCMonth() === 0 || n === 0) && ` ’${String(new Date(t).getUTCFullYear()).slice(2)}`}
            </span>
          ))}
          <span className="today" style={{ left: x(now) }}>Today</span>
        </div>
      </div>
      <div className="months" aria-hidden="true" style={{ insetInlineStart: side }}>
        {ticks.map((t) => <i key={t} className={new Date(t).getUTCMonth() === 0 ? 'year' : ''} style={{ left: x(t) }} />)}
        <i className="now" style={{ left: x(now) }} />
      </div>
      {LOAD_AREAS.map(([a, name]) => {
        const mine = items.filter((i) => i.area === a)
        if (!mine.length) return null
        // folded and showing everyone, each region leads with its two main tracks
        const shown = all && !wide ? mine.slice(0, 2) : mine
        return (
          <section key={a} aria-label={name}>
            <h3>
              <span>{name}</span>
              {shown.length < mine.length && <button onClick={() => only(a)}>{mine.length - shown.length} more</button>}
            </h3>
            {shown.map((i) => {
              const placed = place(marks(i), W)
              const h = Math.max(1, ...placed.map((p) => p.k + 1)) * 17 + 5
              return (
                <button key={i.id} className={sel === i.id ? 'row on' : 'row'} onClick={() => open({ item: i.id })} aria-haspopup="dialog">
                  <span className="who" style={wide ? { width: side } : undefined}>
                    <b>{i.name}</b>
                    <small className={dead(i) ? 'dead' : i.state}>{stateOf(i)}</small>
                  </span>
                  <span className="track" style={{ height: h }}>
                    {placed.map(({ m, k, label }) => (
                      <span key={m.key} title={m.title} className={`${m.shape} ${m.k}${m.past ? ' past' : ''}`} style={{ top: k * 17 + (m.shape === 'bar' ? 3 : 4), left: m.a, width: m.b - m.a, '--c': STAND[m.k] } as React.CSSProperties}>
                        {label === 'in' && m.t}
                      </span>
                    ))}
                    {placed.map(({ m, k, label }) => (label === 'after' || label === 'before') && <em key={m.key} style={{ top: k * 17 + 3, ...(label === 'after' ? { left: m.b + 4 } : { right: W - m.a + 4 }) }}>{m.t}</em>)}
                    {placed.every((p) => p.m.past) && <em style={{ top: 3, left: x(now) + 8 }}>{quiet(i)}</em>}
                  </span>
                </button>
              )
            })}
          </section>
        )
      })}
      </div>
    </div>
  )
}

// ---------- the same dates in order, down the page ----------
interface Stop { key: string; a: number; b: number; when: string; t: string; sub: string; area: LoadArea; soft?: boolean; shape: 'pt' | 'due' | 'eff'; k: Standing; stand: string; to: Pick }
function ByDate({ items, dockets, by, open, sel }: { items: LiveItem[]; dockets: LoadDocket[]; by: Map<string, LoadDocket>; open: Open; sel?: string }) {
  const now = Date.now()
  const list: Stop[] = items.flatMap((i) => i.steps.filter((s) => loadStepEnd(s) > now).map((s): Stop => {
    const k = standing(i, s, now)
    return { key: i.id + s.t, a: startOf(s.from), b: loadStepEnd(s), when: span(s), t: s.t, sub: i.name, area: i.area, soft: s.soft, shape: 'pt', k, stand: standText(k, i, s.meet), to: { item: i.id } }
  }))
  // one operator's cases with the same date make one entry
  for (const a of new Set(dockets.map((x) => x.area)))
    for (const d of docketDates(dockets.filter((x) => x.area === a).map((x) => x.docket), by, now))
      list.push({ key: a + d.k + d.d, a: startOf(d.d), b: endOf(d.d), when: dayText(d.d), t: `${dateLabel(d, by)}${d.dockets.length > 1 ? ` in ${d.dockets.length} cases` : ''}`, sub: d.dockets.map((x) => (d.dockets.length > 1 ? x : (LOAD_DOCKETS[x]?.name ?? x))).join(', '), area: a, shape: d.k, k: 'reg', stand: 'FERC step', to: { docket: d.dockets[0] } })
  const months = new Map<string, Stop[]>()
  for (const x of list.sort((p, q) => p.a - q.a || p.b - q.b)) {
    const m = x.a <= now ? 'Under way' : new Date(x.a).toLocaleDateString([], { month: 'long', year: 'numeric', timeZone: 'America/New_York' })
    months.set(m, [...(months.get(m) ?? []), x])
  }
  return (
    <div className="cur-ll-down">
      <StandKey />
      {[...months].map(([m, mine]) => (
        <section key={m} aria-label={m}>
          <h3>{m}</h3>
          <ol>
            {mine.map((x) => (
              <li key={x.key}>
                <i className={`mk ${x.shape === 'pt' ? x.k : x.shape}`} />
                <button className={'item' in x.to && x.to.item === sel ? 'on' : ''} onClick={() => open(x.to)} aria-haspopup="dialog">
                  <small>{x.when}{x.soft && ' (target)'}</small>
                  <b>{x.t}</b>
                  <span>{areaName(x.area)}: {x.sub}</span>
                  <span className={`cur-ll-k ${x.k}`} style={{ '--c': STAND[x.k] } as React.CSSProperties}>{x.stand}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}

// ---------- studies already running ----------
const roundOf = (r: (typeof EPR_ROUNDS)[number]) => [[r.approved, 'approved', 'a'], [r.shown, 'with results ready', 'b'], [r.study, 'in study', 'c']] as const
/** The two regions that say how their studies are going: MISO by round, SPP by month. */
function Running({ area, spp, checked, open }: { area: LoadArea | ''; spp?: SppStudies; checked?: string; open: Open }) {
  const most = Math.max(...EPR_ROUNDS.map((r) => r.asked))
  const months = spp?.months.slice(-12) ?? []
  const high = months.reduce((n, m) => n + m.high, 0)
  const peak = Math.max(1, ...months.map((m) => m.high))
  const label = (m: string) => new Date(`${m}-01T12:00Z`).toLocaleDateString([], { month: 'short', timeZone: 'UTC' })
  return (
    <div className="cur-ll-run">
      {area !== 'SPP' && (
        <section aria-label="MISO">
          <h3>MISO <small>Expedited reviews, as of {dayText(EPR_AS_OF)}</small></h3>
          <button className="rounds" onClick={() => open({ item: 'miso-epr' })} aria-haspopup="dialog">
            {EPR_ROUNDS.map((r) => (
              <span key={r.name} className="round">
                <b>{r.name}</b>
                <span className="n">{plural(r.asked, 'request')}, {r.mw.toLocaleString()} MW</span>
                <span className="share" style={{ width: `${(r.asked / most) * 100}%` }}>{roundOf(r).map(([n, t, c]) => n > 0 && <i key={t} className={c} style={{ flexGrow: n }} />)}</span>
                <small>{roundOf(r).filter(([n]) => n > 0).map(([n, t]) => `${n} ${t}`).join(', ')}</small>
              </span>
            ))}
          </button>
          <p className="key"><span><i className="a" />Approved</span><span><i className="b" />Results ready</span><span><i className="c" />In study</span></p>
          <button className="cur-follow" onClick={() => open({ item: 'miso-epr' })}>See the {EPR_LARGE.length} largest loads</button>
          <p className="cur-note">Counted from <DocLink href={MISO_EPR} title="MISO’s review statistics">MISO’s Nov 3 slides</DocLink>, read by hand on {dayText(STUDIES_READ)}. MISO also met on December 8, but no slides from that meeting were found. Two newer study tracks, for all large loads and for loads paired with generation, wait on FERC.</p>
        </section>
      )}
      {area !== 'MISO' && (
        <section aria-label="SPP">
          <h3>SPP <small>High impact load studies</small></h3>
          <button className="stats" onClick={() => open({ item: 'spp-hill' })} aria-haspopup="dialog">
            <span><b>{SPP_DONE.n}</b><small>studies finished by {dayText(SPP_DONE.d)}</small></span>
            <span><b>{SPP_DONE.days} days</b><small>on average, against a {SPP_DONE.goal}-day goal</small></span>
          </button>
          {months.length > 0 && (
            <>
              <p className="cap"><b>{high} new requests</b> since {dayText(months[0].m)}, by month</p>
              <div className="cols" role="img" aria-label={months.map((m) => `${dayText(m.m)}: ${m.high}`).join(', ')}>
                {months.map((m) => <span key={m.m} title={`${dayText(m.m)}: ${m.high} high impact of ${m.asked} requests, ${m.study} sent to a full study`}><em>{m.high}</em><i style={{ height: m.high ? `${(m.high / peak) * 52}px` : 2 }} className={m.high ? '' : 'none'} /><small>{label(m.m)}</small></span>)}
              </div>
            </>
          )}
          <button className="cur-follow" onClick={() => open({ item: 'spp-hill' })}>See finished reports and dates</button>
          <p className="cur-note">SPP studies each request on its own, not in rounds, and does not publish how many are still going. Study times are from <DocLink href={SPP_NOV} title="SPP’s large load meeting">its Nov 19 meeting</DocLink>, read by hand on {dayText(STUDIES_READ)}. Requests are from <DocLink href={SPP_PORTAL} title="SPP’s study portal">its study portal</DocLink>, posted a month at a time{checked ? `, last checked ${since(checked)}` : ''}. They leave out loads studied before their power supply is lined up, which SPP lists only once a report is done.</p>
        </section>
      )}
    </div>
  )
}
function EprList() {
  const [all, setAll] = useState(false)
  return (
    <div className="cur-ll-big">
      <h4>Largest loads in review</h4>
      <ul>
        {EPR_LARGE.slice(0, all ? undefined : 6).map((p) => (
          <li key={p.name}>
            <span><b>{p.name}</b><small>{p.where}, wanted by {dayText(p.on)}</small></span>
            <span className="r"><b>{p.mw.toLocaleString()} MW</b><small>{p.at}, {p.round} round</small></span>
          </li>
        ))}
      </ul>
      <button className="cur-follow" onClick={() => setAll(!all)}>{all ? 'Fewer' : `All ${EPR_LARGE.length} of 500 MW or more`}</button>
      <p className="cur-note">MISO’s figures as of {dayText(EPR_AS_OF)}, read by hand on {dayText(STUDIES_READ)}. Places are the states or zones MISO lists.</p>
    </div>
  )
}
function SppReports({ spp }: { spp?: SppStudies }) {
  if (!spp?.reports.length) return null
  return (
    <div className="cur-ll-big">
      <h4>Reports on SPP’s portal</h4>
      <ul>
        {spp.reports.map((r) => {
          const x = SPP_READ[r.id]
          return (
            <li key={r.id}>
              <span><DocLink href={r.u} title={x?.name ?? r.id}>{x?.name ?? r.name}</DocLink><small>{r.id}</small></span>
              {x && <span className="r"><b>{x.mw} MW</b><small>wanted by {dayText(x.on)}</small></span>}
            </li>
          )
        })}
      </ul>
      <p className="cur-note">SPP has said 12 studies are finished, so most reports are not posted here. Names and sizes were read by hand on {dayText(STUDIES_READ)}.</p>
    </div>
  )
}

// ---------- how long a study takes ----------
/** Batch Zero's row is measured from its own dates, so it moves when they do. */
function studyRows(items: LiveItem[]) {
  const z = items.find((i) => i.id === 'batch-zero')
  const days = (t: string) => {
    const s = z?.steps.find((x) => x.t === t)
    return s?.to ? Math.round((startOf(s.to) - startOf(s.from)) / DAY) : 0
  }
  const [study, commit, refine] = [days('Batch study'), days('Commit or leave'), days('Refinement study')]
  if (!study || !commit || !refine) return STUDY_ROWS
  const at = (t: string) => z!.steps.find((x) => x.t === t)!
  return STUDY_ROWS.map((r) => (r.item !== 'batch-zero' ? r : {
    ...r,
    parts: r.parts.map((p, n) => ({ ...p, days: [study, commit, refine][n] })),
    total: `About ${Math.round((study + commit + refine) / 30.4)} months`,
    note: `Batch Zero: ${dayText(at('Batch study').from)} to ${dayText(at('Refinement study').to!)}`,
  }))
}
function Studies({ area, items, open }: { area: LoadArea | ''; items: LiveItem[]; open: Open }) {
  const rows = studyRows(items)
  const full = Math.max(...rows.map((r) => r.parts.reduce((n, p) => n + (p.most ?? p.days), 0)))
  const pct = (d: number) => `${(d / full) * 100}%`
  return (
    <div className="cur-ll-study">
      <div className="scale" aria-hidden="true">
        <span />
        <div>
          <i style={{ left: pct(FERC_DAYS[0]), width: pct(FERC_DAYS[1] - FERC_DAYS[0]) }} />
          {[182.5, 365, 547.5].map((d, n) => <small key={d} style={{ left: pct(d) }}>{(n + 1) * 6} mo.</small>)}
        </div>
      </div>
      {rows.map((r) => (
        <button key={r.area} className={area && r.area !== area ? 'row dim' : 'row'} onClick={() => open({ item: r.item })} title={r.note}>
          <span className="who">
            <b>{r.note === 'Bonneville' ? 'Bonneville' : areaName(r.area)}</b>
            <small>{r.size}</small>
          </span>
          <span className="bars">
            <i className="ferc" style={{ left: pct(FERC_DAYS[0]), width: pct(FERC_DAYS[1] - FERC_DAYS[0]) }} />
            <span>
              {r.parts.map((p) => (
                <span key={p.t} className="part" style={{ width: pct(p.most ?? p.days), '--c': KIND[p.k] } as React.CSSProperties}>
                  <i style={{ width: `${(p.days / (p.most ?? p.days)) * 100}%` }} />
                </span>
              ))}
            </span>
            <em>{r.total}<small> · {LOAD_STATE[r.state].toLowerCase()}</small></em>
          </span>
        </button>
      ))}
      <p className="cur-ll-key"><span><i style={{ background: KIND.study }} />Study</span><span><i style={{ background: KIND.input }} />Customer decides</span></p>
      <p className="cur-note"><i className="ferc" /> FERC suggested {FERC_DAYS[0]} to {FERC_DAYS[1]} days. The size under each name is the smallest load the process covers. A faded end is the longest the source allows. Months are drawn as 30.4 days.</p>
    </div>
  )
}

// ---------- FERC cases ----------
function Status({ x }: { x: LoadDocket }) {
  return <span className={`cur-ll-st ${undecided(x.status) ? 'wait' : x.status}`}>{LOAD_STATUS[x.status]}</span>
}
const nameOf = (x: LoadDocket) => LOAD_DOCKETS[x.docket]?.name ?? x.title
const dueSoon = (x: LoadDocket) => (undecided(x.status) && x.due && endOf(x.due) > Date.now() ? x.due : undefined)
/** One case. With `children` it opens in place; without, it opens the card. */
function DocketRow({ x, open, children, on = false }: { x: LoadDocket; open: (x: LoadDocket) => void; on?: boolean; children?: ReactNode }) {
  const due = dueSoon(x)
  const said = x.comments + x.protests
  const inPlace = children !== undefined
  return (
    <li id={inPlace ? `ll-${x.docket}` : undefined} className={on ? 'open' : ''}>
      <button className="case" onClick={() => open(x)} {...(inPlace ? { 'aria-expanded': on } : { 'aria-haspopup': 'dialog' as const })}>
        <span>
          <b>{nameOf(x)}</b>
          <small>{x.docket}{x.found && x.who ? ` · ${x.who}` : ''}{said ? ` · ${plural(said, 'comment')}` : ''}</small>
        </span>
        <span className="r">
          <Status x={x} />
          {due ? <small className="due">Comments due {dayText(due).slice(0, -6)}</small> : undecided(x.status) && x.eff && endOf(x.eff) > Date.now() ? <small>Asked to start {dayText(x.eff).slice(0, -6)}</small> : <small>{x.by ? `FERC, ${dayText(x.by.d)}` : `Filed ${dayText(x.filed)}`}</small>}
        </span>
        {inPlace && <i className="chev" aria-hidden="true" />}
      </button>
      {on && children}
    </li>
  )
}
function Cases({ dockets, area, all, open, go }: { dockets: LoadDocket[]; area: LoadArea | ''; all: LiveItem[]; open: Open; go: (r: string) => void }) {
  const [settled, setSettled] = useState(false)
  const [more, setMore] = useState<LoadArea[]>([])
  const [shown, setShown] = useState<string[]>([])
  const [find, setFind] = useState<string>()
  const terms = useLoadTerms()
  const list = dockets.filter((x) => settled || undecided(x.status))
  const rank = (x: LoadDocket) => (dueSoon(x) ? `0${x.due}` : undecided(x.status) ? (x.status === 'open' ? '2' : '1') : '3')
  const done = dockets.length - dockets.filter((x) => undecided(x.status)).length
  const areas = LOAD_AREAS.filter(([a]) => (!area || a === area) && list.some((x) => x.area === a))
  const to = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }))
  const toggle = (x: LoadDocket) => setShown((s) => (s.includes(x.docket) ? s.filter((d) => d !== x.docket) : [...s, x.docket]))
  /** From the glossary: opens a case where it is listed. */
  const show = (x: LoadDocket) => {
    setMore((m) => (m.includes(x.area) ? m : [...m, x.area]))
    setShown((s) => (s.includes(x.docket) ? s : [...s, x.docket]))
    to(`ll-${x.docket}`)
  }
  return (
    <>
      {list.length > 0 && <button className="cur-follow cur-ll-jump" onClick={() => { setFind(find ?? ''); to('ll-glossary') }}>Glossary of terms and acronyms</button>}
      <div className="cur-ll-cases">
        {areas.map(([a, name]) => {
          const mine = list.filter((x) => x.area === a).sort((p, q) => rank(p).localeCompare(rank(q)) || q.filed.localeCompare(p.filed))
          const first = area || more.includes(a) || mine.length <= 5 ? mine : mine.slice(0, 4)
          return (
            <section key={a}>
              <h3>{name}{mine.length > 0 && <small>{mine.length}</small>}</h3>
              <ul>
                {first.map((x) => (
                  <DocketRow key={x.docket} x={x} open={toggle} on={shown.includes(x.docket)}>
                    <div className="cur-ll-card">
                      <DocketBody x={x} all={all} open={open} go={go} />
                      {terms.dockets[x.docket] && <button className="cur-follow" onClick={() => { setFind(x.docket); to('ll-glossary') }}>Explain the {terms.dockets[x.docket].terms.length} terms in this filing</button>}
                    </div>
                  </DocketRow>
                ))}
              </ul>
              {first.length < mine.length && <button className="cur-follow" onClick={() => setMore([...more, a])}>{mine.length - first.length} more</button>}
            </section>
          )
        })}
      </div>
      {(!area || area === 'ERCOT') && <p className="cur-note">ERCOT is not here because FERC does not regulate its rules. The Texas PUC decides, in Project 59142. <button className="cur-linkbtn" onClick={() => open({ item: 'batch-zero' })}>See Batch Zero</button></p>}
      {done > 0 && <button className="cur-follow" aria-pressed={settled} onClick={() => setSettled(!settled)}>{settled ? 'Hide decided cases' : `Show ${plural(done, 'decided case')}`}</button>}
      <Glossary dockets={list} area={area} terms={terms} find={find} setFind={setFind} show={show} />
    </>
  )
}

// ---------- the card ----------
function Split({ s }: { s: NonNullable<LiveItem['split']> }) {
  const most = Math.max(...s.rows.map((r) => r[1]))
  return (
    <div className="cur-ll-split">
      <h4>{s.title}</h4>
      {s.rows.map(([t, n, sub]) => (
        <div key={t}>
          <span>{t}{sub && <small> {sub}</small>}</span>
          <b>{n.toLocaleString()} {s.unit}</b>
          <i style={{ width: `${(n / most) * 100}%` }} />
        </div>
      ))}
    </div>
  )
}
/** A date the ways documents write it, for finding its place in them. */
const spoken = (d: string) => {
  const [y, m, day] = d.split('-').map(Number)
  const at = new Date(Date.UTC(y, m - 1, day || 1))
  return ['long', 'short'].map((month) => at.toLocaleDateString('en-US', { month: month as 'long', ...(day && { day: 'numeric' }), year: 'numeric', timeZone: 'UTC' }))
}
function Dates({ i, by }: { i: LiveItem; by: Map<string, LoadDocket> }) {
  const [all, setAll] = useState(false)
  const now = Date.now()
  const rows = [
    ...i.steps.map((s: LiveStep) => ({ key: s.from + s.t, at: startOf(s.from), end: loadStepEnd(s), when: span(s), t: s.t, note: s.note, soft: s.soft, u: s.u, meet: s.meet, k: standing(i, s, now), shape: '', was: s.was, auto: s.auto, find: [...(s.find ? [s.find] : []), ...(s.auto?.u === s.u ? [s.auto.quote] : []), ...spoken(s.from)] })),
    ...docketDates(i.dockets ?? [], by, now).map((d) => ({ key: d.k + d.d, at: startOf(d.d), end: endOf(d.d), when: dayText(d.d), t: `${dateLabel(d, by)}: ${d.dockets.join(', ')}`, note: undefined, soft: false, u: documentUrl((d.k === 'due' ? by.get(d.dockets[0])!.dueBy : by.get(d.dockets[0])!.id) ?? by.get(d.dockets[0])!.id), meet: false, k: 'reg' as Standing, shape: d.k, was: undefined, auto: undefined, find: spoken(d.d) })),
  ].sort((a, b) => a.at - b.at || a.end - b.end)
  const past = rows.filter((r) => r.end <= now)
  const ahead = rows.filter((r) => r.end > now)
  if (!rows.length) return <p className="cur-note">No dates given yet.</p>
  const few = past.length <= 2
  return (
    <div className="cur-ll-dates">
      {!few && <button className="reg-more" onClick={() => setAll(!all)}>{all ? 'Hide finished steps' : `Show ${past.length} finished steps`}</button>}
      <ol>
        {[...(few || all ? past : []), ...ahead].map((r) => (
          <li key={r.key} className={r.end <= now ? 'past' : r.at <= now ? 'live' : ''}>
            <i className={`mk ${r.shape || (r.k === 'done' ? 'past' : r.k)}`} />
            <div>
              <small>{r.when}{r.soft ? (r.end <= now ? ' (target, now past)' : ' (target)') : ''}{r.at <= now && r.end > now ? ' · under way' : ''}</small>
              <DocLink href={r.u} title={`${i.name}: ${r.t}`} find={r.find}>{r.t}</DocLink>
              {r.k !== 'done' && <Stand k={r.k} i={i} meet={r.meet} />}
              {r.note && <p>{r.note}</p>}
              {r.was && <p className="was">Moved from <s>{span(r.was)}</s> by “{r.auto!.t}”, {dayText(r.auto!.d)}: “{r.auto!.quote}”</p>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
function ItemCard({ i, all, by, dates, open }: { i: LiveItem; all: LiveItem[]; by: Map<string, LoadDocket>; dates: LoadDates; open: Open }) {
  const see = all.find((x) => x.id === i.see)
  const w = watched(i, Date.now())
  const checked = i.area === 'ERCOT' ? dates.checked.ercot : i.id === 'bpa' ? dates.checked.bpa : dates.checked.ferc
  const cases = (i.dockets ?? []).map((d) => by.get(d)).filter((x): x is LoadDocket => !!x)
  const now = loadStanding(i, Date.now())
  // with several rounds going at once, no single one is where it stands
  const lead = i.steps.filter((s) => s.open).length > 1 ? undefined : (now.on ?? now.next)
  return (
    <>
      <p className="tags"><span className={`cur-ll-state ${dead(i) ? 'dead' : i.state}`}>{stateOf(i)}</span>{areaName(i.area)} · {LOAD_TOPICS[i.topic]}</p>
      <h2>{i.name}</h2>
      {i.news && <p className="news"><DocLink href={i.news.u} title={`${i.name}: ${NEWS[i.news.status]}`}>{NEWS[i.news.status]} on {dayText(i.news.d)}</DocLink>{dead(i) ? '. Its later dates are unlikely to hold.' : '.'} The text below was written before that.</p>}
      <p>{i.what}</p>
      {lead && <p className="lead"><i className={`mk ${standing(i, lead as LiveStep, Date.now())}`} /><span><b>{now.on ? 'Now' : `Next, ${span(lead)}`}</b> {lead.t}{now.on?.to && `, through ${dayText(now.on.to)}`}</span></p>}
      {i.facts && <dl>{i.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      <h4>Dates</h4>
      <Dates key={i.id} i={i} by={by} />
      {i.split && <Split s={i.split} />}
      {i.id === 'miso-epr' && <EprList />}
      {i.id === 'spp-hill' && <SppReports spp={dates.spp} />}
      {i.docs.length > 0 && (
        <>
          <h4>Posted since {dayText(LOADS_READ)}</h4>
          <ul className="cur-mini">{i.docs.map((d) => <li key={d.u}><small>{dayText(d.d)}</small> <DocLink href={d.u} title={d.t}>{d.t}</DocLink></li>)}</ul>
        </>
      )}
      {cases.length > 0 && (
        <div className="cur-ll-cases one">
          <h4>At FERC</h4>
          <ul>{cases.map((x) => <DocketRow key={x.docket} x={x} open={() => open({ docket: x.docket })} />)}</ul>
        </div>
      )}
      {see && <button className="cur-follow" onClick={() => open({ item: see.id })}>See also: {see.name}</button>}
      <p className="cur-note">From {i.sources.map((s, n) => <span key={s.u}>{n > 0 && '; '}<DocLink href={s.u} title={s.t}>{s.t}</DocLink></span>)}. {byHand(i.read ?? LOADS_READ)}. {w.auto > 0 ? `${w.auto === w.ahead ? (w.auto === 1 ? 'Its coming date updates' : 'All its coming dates update') : `${w.auto} of its ${w.ahead} coming dates update`} when ${i.area === 'ERCOT' ? 'ERCOT posts a new schedule' : i.id === 'bpa' ? 'Bonneville posts new workshop slides' : 'the operator files a new one'}${checked ? `, last checked ${since(checked)}` : ''}.` : w.ahead > 0 ? 'Its dates do not update on their own.' : ''}</p>
    </>
  )
}
/** What the case is about, in plain words, or in the filing's own until someone has read it. */
function Summary({ x }: { x: LoadDocket }) {
  const f = LOAD_FILINGS[x.docket]
  const says = useLoadTerms().dockets[x.docket]?.says
  if (!f) return says ? <blockquote><p>“{says}”</p><small>From the filing itself. No summary has been written for this new case yet.</small></blockquote> : null
  return (
    <>
      <p className="what">{f.what}</p>
      <ul className="points">{f.points.map((p) => <li key={p}>{p}</li>)}</ul>
      <p className="asks"><b>{undecided(x.status) ? 'What FERC has to decide' : 'What FERC was asked'}</b> {f.asks}</p>
    </>
  )
}
function DocketCard({ x, all, open, go }: { x: LoadDocket; all: LiveItem[]; open: Open; go: (r: string) => void }) {
  return (
    <>
      <p className="tags"><Status x={x} />{areaName(x.area)}{x.topic && ` · ${LOAD_TOPICS[x.topic]}`}</p>
      <h2>{nameOf(x)}</h2>
      <DocketBody x={x} all={all} open={open} go={go} />
    </>
  )
}
function DocketBody({ x, all, open, go }: { x: LoadDocket; all: LiveItem[]; open: Open; go: (r: string) => void }) {
  const { followedDockets, toggleDocket } = useApp()
  const mine = followedDockets.includes(x.docket)
  const items = all.filter((i) => i.dockets?.includes(x.docket) && i.id !== 'show-cause')
  return (
    <>
      <Summary x={x} />
      <p><DocLink href={docketUrl(x.docket)} title={x.docket}>{x.docket}</DocLink>{x.who && ` · ${x.who}`}</p>
      <dl>
        <div><dt>Opened</dt><dd>{dayText(x.filed)}</dd></div>
        {x.eff && <div><dt>Asked to start</dt><dd>{dayText(x.eff)}</dd></div>}
        {x.due && <div><dt>{endOf(x.due) > Date.now() ? 'Comments due' : 'Comments were due'}</dt><dd>{x.dueBy ? <DocLink href={documentUrl(x.dueBy)} title={`Comment deadline, ${x.docket}`} find={spoken(x.due)}>{dayText(x.due)}</DocLink> : dayText(x.due)}</dd></div>}
        <div><dt>On file</dt><dd>{plural(x.comments, 'comment')}, {plural(x.protests, 'protest')}, {plural(x.interventions, 'intervention')}</dd></div>
      </dl>
      <h4>What was filed</h4>
      <p><DocLink href={documentUrl(x.id)} title={x.title}>{x.title}</DocLink></p>
      {x.by && <><h4>What decides its status</h4><p><small>{dayText(x.by.d)}</small><br /><DocLink href={documentUrl(x.by.id)} title={x.by.t}>{x.by.t}</DocLink></p></>}
      {items.length > 0 && <div className="cur-row">{items.map((i) => <button key={i.id} className="cur-follow" onClick={() => open({ item: i.id })}>{i.name}</button>)}</div>}
      <h4>Newest documents</h4>
      <ul className="cur-mini">
        {x.recent.map((d) => <li key={d.id}><small>{dayText(d.d)}</small> <DocLink href={documentUrl(d.id)} title={d.t}>{d.t}</DocLink></li>)}
      </ul>
      <div className="cur-row">
        <button className={mine ? 'cur-follow on' : 'cur-follow'} aria-pressed={mine} onClick={() => toggleDocket(x.docket)}>{mine ? 'Following' : 'Follow docket'}</button>
        <button className="cur-follow" onClick={() => { handoff.ferc = x.docket; go('cur-dockets') }}>Open in FERC dockets</button>
      </div>
      <p className="cur-note">{LOAD_FILINGS[x.docket] && `${byHand(FILINGS_READ, 'Summary written')}. `}Status, deadlines and counts are read from FERC’s eLibrary.</p>
    </>
  )
}

/** The card over the page on a small screen. */
function Sheet({ label, close, children }: { label: string; close: () => void; children: ReactNode }) {
  useBackToClose(true, close)
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const had = document.activeElement as HTMLElement | null
    el.current?.focus({ preventScroll: true })
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close()
    addEventListener('keydown', key)
    return () => {
      removeEventListener('keydown', key)
      had?.focus?.({ preventScroll: true })
    }
    // once, when it opens
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <>
      <div className="scrim" onClick={close} />
      <div className="more-sheet cur-ll-sheet" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} ref={el}>
        <div className="grabber" />
        {children}
      </div>
    </>
  )
}

let lastView: 'region' | 'date' = 'region'
export function LargeLoads({ go }: { go: (r: string) => void }) {
  const loads = useLoads()
  const dates = useLoadDates()
  const every = useMemo(() => liveItems(dates, loads, documentUrl), [dates, loads])
  const [asked] = useState(() => {
    const c = handoff.load
    delete handoff.load
    return c
  })
  const [area, setArea] = useState<LoadArea | ''>('')
  const [topic, setTopic] = useState<LoadTopic | ''>('')
  const [view, setView] = useState(lastView)
  // each card opened from another can go back to it
  const [trail, setTrail] = useState<Pick[]>(asked ? [asked] : [])
  const [box, width] = useWidth<HTMLDivElement>(0)
  const beside = width >= 860
  const by = useMemo(() => new Map(loads.dockets.map((x) => [x.docket, x])), [loads])
  const items = every.filter((i) => (!area || i.area === area) && (!topic || i.topic === topic))
  const dockets = loads.dockets.filter((x) => (!area || x.area === area) && (!topic || x.topic === topic))
  const next = nextDates(items, dockets, Date.now())
  // with room, a card is always open beside the board
  const cur: Pick | undefined = trail.at(-1) ?? (beside && items[0] ? { item: items[0].id } : undefined)
  const item = cur && 'item' in cur ? every.find((i) => i.id === cur.item) : undefined
  const docket = cur && 'docket' in cur ? by.get(cur.docket) : undefined
  const pane = useRef<HTMLDivElement>(null)
  const top = () => requestAnimationFrame(() => (pane.current ?? document.querySelector('.cur-ll-sheet'))?.scrollTo({ top: 0 }))
  const open: Open = (p) => {
    setTrail([p])
    top()
  }
  /** From below the board: with room, the card is up beside it. */
  const openAbove: Open = (p) => {
    open(p)
    if (beside) requestAnimationFrame(() => pane.current?.parentElement?.scrollIntoView({ block: 'start' }))
  }
  const deeper: Open = (p) => {
    setTrail((t) => [...(t.length ? t : cur ? [cur] : []), p])
    top()
  }
  const back = () => {
    setTrail((t) => t.slice(0, -1))
    top()
  }
  const card = (item || docket) && (
    <div className="cur-ll-card">
      {(trail.length > 1 || !beside) && (
        <div className="nav">
          {trail.length > 1 ? <button onClick={back}>Back</button> : <span />}
          {!beside && <button onClick={() => setTrail([])}>Close</button>}
        </div>
      )}
      {item ? <ItemCard i={item} all={every} by={by} dates={dates} open={deeper} /> : <DocketCard x={docket!} all={every} open={deeper} go={go} />}
    </div>
  )
  const board = (
    <Mod title="Every region on one timeline" note={view === 'region' ? 'Tap a track for its dates, study steps and documents' : 'Every coming date in order. Tap one for its documents'}>
      <div className="cur-seg cur-ll-view" role="group" aria-label="Arrange by">
        {([['region', 'By region'], ['date', 'By date']] as const).map(([v, l]) => <button key={v} aria-pressed={view === v} onClick={() => setView((lastView = v))}>{l}</button>)}
      </div>
      {!items.length ? <p className="cur-note">Nothing on file for this pairing. Try all topics.</p>
        : view === 'region' ? <Board items={items} every={every} all={!area} by={by} sel={item?.id} open={open} only={setArea} />
        : <ByDate items={items} dockets={dockets} by={by} open={open} sel={item?.id} />}
      <p className="cur-note">FERC’s answer to a filing is needed by the start date it asks for. When FERC accepts or rejects one, its dates change here on their own. ERCOT answers to the Texas PUC instead. ERCOT’s and Bonneville’s slide decks and the operators’ FERC filings are checked for new dates several times a day. The rest was read by hand and is current as of {dayText(LOADS_READ)}.</p>
    </Mod>
  )
  const studies = (
    <Mod title="How long a study takes" note={`Shortest first. ${byHand(LOADS_READ)}`}>
      <Studies area={area} items={every} open={open} />
    </Mod>
  )
  const running = (!area || area === 'MISO' || area === 'SPP') && (!topic || topic === 'connect') && (
    <Mod title={`Studies running now${area ? '' : ' in MISO and SPP'}`} note="How many loads are in study and how far along they are">
      <Running area={area} spp={dates.spp} checked={dates.checked.spp} open={openAbove} />
    </Mod>
  )
  const waiting = dockets.filter((x) => undecided(x.status)).length
  const cases = (
    <Mod title="Open at FERC now" note={loads.updatedAt ? `${plural(waiting, 'undecided case')}, read from FERC ${ago(loads.updatedAt) === 'now' ? 'just now' : `${ago(loads.updatedAt)} ago`}` : 'Loading…'}>
      <Cases key={topic} dockets={dockets} area={area} all={every} open={openAbove} go={go} />
    </Mod>
  )
  return (
    <DocsProvider>
    <div className="screen cur-loads" ref={box}>
      <div className="cur-ll-filters">
        <div className="chips" role="group" aria-label="Region">
          <button className={area ? 'chip' : 'chip on'} aria-pressed={!area} onClick={() => { setArea(''); setTrail([]) }}>All regions</button>
          {LOAD_AREAS.map(([a, l]) => <button key={a} className={area === a ? 'chip on' : 'chip'} aria-pressed={area === a} onClick={() => { setArea(area === a ? '' : a); setTrail([]) }}>{l}</button>)}
        </div>
        <div className="chips sm" role="group" aria-label="Topic">
          <button className={topic ? 'chip' : 'chip on'} aria-pressed={!topic} onClick={() => { setTopic(''); setTrail([]) }}>All topics</button>
          {(Object.keys(LOAD_TOPICS) as LoadTopic[]).map((t) => <button key={t} className={topic === t ? 'chip on' : 'chip'} aria-pressed={topic === t} onClick={() => { setTopic(topic === t ? '' : t); setTrail([]) }}>{LOAD_TOPICS[t]}</button>)}
        </div>
      </div>
      <NextUp list={next} open={open} />
      <Changes items={items} dates={dates} open={open} />
      {beside ? (
        <div className="cur-ll-main">
          <div>
            {board}
            {running}
            {studies}
          </div>
          <aside className="cur-ll-pane" ref={pane} aria-label="Details">{card}</aside>
        </div>
      ) : (
        <>
          {board}
          {running}
          {studies}
        </>
      )}
      {cases}
      {width > 0 && !beside && trail.length > 0 && card && <Sheet label={item?.name ?? docket?.docket ?? ''} close={() => setTrail([])}>{card}</Sheet>}
    </div>
    </DocsProvider>
  )
}
