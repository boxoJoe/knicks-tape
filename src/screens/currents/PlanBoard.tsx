// The top of the planning desk: what is due next across the country, every region's study
// cycle on one time axis with the federal dates over it. The dates of the new law open its own pane.
import { useState, type ReactNode } from 'react'
import { PLANNING_REGIONS } from '../../data/currents'
import { BAAJA, LAW_ACTORS, LAW_BOARD, lawAction, type LawActor, type LawDate, type Cycle, CYCLES_READ, endOf, lawFor, order1920For, standing, startOf, STEP_LABEL, stepEnd, type Step, type StepKind } from '../../data/planning-cycles'
import { useCycles } from '../../data/planning-state'
import { ExtLink } from '../register/parts'
import { useWidth } from './parts'
import { dayText, regionName } from './planning-parts'

/** Same three hues as the project colors, checked for color-blind separation on both themes. */
const KIND_COLOR: Record<StepKind, string> = { study: 'light-dark(#0891b2, #0e9bbd)', input: 'light-dark(#c2570c, #e07b1f)', decide: 'light-dark(#7c5cd6, #8f74e8)' }
const DAY = 864e5
export const ACTORS = Object.keys(LAW_ACTORS) as LawActor[]
/** Who has to act on a BAAJA date. */
export const ActorPill = ({ b }: { b: LawDate }) => <i className={`cur-act ${b.by}`}>{lawAction(b)}</i>
export const daysTo = (t: number) => Math.max(0, Math.ceil((t - Date.now()) / DAY))
export const span = (s: Step) => {
  if (!s.to) return dayText(s.from)
  const [a, b] = [dayText(s.from), dayText(s.to)]
  return `${a.slice(-4) === b.slice(-4) ? a.slice(0, -5).replace(/,$/, '') : a} to ${b}`
}

// ---------- next up ----------
interface Due { key: string; at: number; when: string; t: string; who: string; region?: string; law?: string; b?: LawDate; tag?: 'BAAJA' | 'Order 1920'; kind?: StepKind; note?: string; u?: string; exact: boolean }
function dues(cycles: Cycle[], now: number): Due[] {
  const out: Due[] = []
  for (const c of cycles)
    for (const s of c.steps)
      if (s.key && startOf(s.from) > now)
        out.push({ key: `${c.region}${s.t}`, at: startOf(s.from), when: span(s), t: s.t, who: PLACE[c.region] ?? regionName(c.region), region: c.region, kind: s.k, note: s.note, u: s.u ?? c.sources[0].u, exact: s.from.length > 7 })
  for (const b of BAAJA) if ((b.board || b.id === 'pricing') && endOf(b.d) > now) out.push({ key: `baaja-${b.id}`, at: startOf(b.d), when: dayText(b.d), t: b.t, who: b.by === 'other' && b.who !== 'Anyone' ? b.who : '', tag: 'BAAJA', law: b.id, b, note: b.duty, exact: true })
  // regions that share a filing date share a row
  const filings = new Map<string, string[]>()
  for (const r of PLANNING_REGIONS) for (const f of order1920For(r.id)) if (endOf(f.d) > now) filings.set(f.d, [...new Set([...(filings.get(f.d) ?? []), regionName(r.id)])])
  for (const [d, who] of filings) out.push({ key: `1920${d}`, at: startOf(d), when: dayText(d), t: 'Order No. 1920 filings due at FERC', who: who.join(', '), tag: 'Order 1920', exact: true })
  return out.sort((a, b) => a.at - b.at || Number(b.exact) - Number(a.exact))
}

type Want = 'all' | 'input' | 'law'
export function NextUp({ pick, law }: { pick: (region: string) => void; law: (id: string) => void }) {
  const [want, setWant] = useState<Want>('all')
  const [more, setMore] = useState(false)
  const now = Date.now()
  const cycles = useCycles()
  const all = dues(cycles, now)
  const list = all.filter((d) => want === 'all' || (want === 'law' ? !!d.tag : d.kind === 'input' || d.key === 'baaja-comments'))
  const open = cycles.flatMap((c) => c.steps.filter((s) => s.k === 'input' && startOf(s.from) <= now && stepEnd(s) > now).map((s) => ({ c, s })))
  // the big one: the nearest federal date, or the nearest exact one when none is close
  const lead = list.find((d) => d.tag && daysTo(d.at) < 60) ?? list.find((d) => d.exact) ?? list[0]
  const rest = list.filter((d) => d !== lead).slice(0, more ? 14 : 5)
  return (
    <section className="cur-next" aria-label="Next up">
      <header>
        <h2>Next up</h2>
        <div role="group" aria-label="Show">
          {([['all', 'All'], ['input', 'You can weigh in'], ['law', 'Federal']] as const).map(([id, l]) => (
            <button key={id} aria-pressed={want === id} onClick={() => setWant(id)}>{l}</button>
          ))}
        </div>
      </header>
      {lead ? (
        <div className="body">
          <div className="first">
            <div className="lead">
              <div className="count">
                <b>{daysTo(lead.at)}</b>
                <span>{daysTo(lead.at) === 1 ? 'day' : 'days'}</span>
              </div>
              <div>
                <small>{lead.tag && <i className={lead.tag === 'BAAJA' ? 'law' : 'rule'}>{lead.tag}</i>}{lead.b && <ActorPill b={lead.b} />}{lead.when}{lead.who && ` · ${lead.who}`}</small>
                <strong>{lead.law ? <button className="cur-linkbtn" onClick={() => law(lead.law!)}>{lead.t}</button> : lead.u ? <ExtLink href={lead.u}>{lead.t}</ExtLink> : lead.t}</strong>
                {lead.note && <p>{lead.note}</p>}
              </div>
            </div>
            {want !== 'law' && open.length > 0 && (
              <div className="open">
                <h3>Open for input now</h3>
                {open.map(({ c, s }) => (
                  <button key={c.region + s.t} onClick={() => pick(c.region)}><b>{PLACE[c.region] ?? regionName(c.region)}</b> {s.t}<small> through {dayText(s.to ?? s.from)}</small></button>
                ))}
              </div>
            )}
          </div>
          <ol>
            {rest.map((d) => (
              <li key={d.key}>
                <time>{d.when}</time>
                <span>
                  <small>{d.tag && <i className={d.tag === 'BAAJA' ? 'law' : 'rule'}>{d.tag}</i>}{d.b && <ActorPill b={d.b} />}{d.who}</small>
                  {d.region ? <button onClick={() => pick(d.region!)}>{d.t}</button> : d.law ? <button onClick={() => law(d.law!)}>{d.t}</button> : d.u ? <ExtLink href={d.u}>{d.t}</ExtLink> : <b>{d.t}</b>}
                </span>
              </li>
            ))}
            {list.length > 6 && <li><button className="more" onClick={() => setMore(!more)}>{more ? 'Fewer dates' : 'More dates'}</button></li>}
          </ol>
        </div>
      ) : (
        <p>No later dates have been published.</p>
      )}
    </section>
  )
}

// ---------- every region on one axis ----------
export interface Mark { key: string; a: number; b: number; t: string; when: string; past: boolean; shape: 'bar' | 'pt' | 'sq'; k?: StepKind }
const TEXT = 6.1
/** Marks that overlap go on separate lines, and a name goes beside its mark wherever that costs no more than `most` lines. */
export function lanes(marks: Mark[], W: number, most: number) {
  const ends: number[] = []
  const named = new Set<string>()
  const line = (from: number) => {
    const k = ends.findIndex((e) => e <= from)
    return k < 0 ? ends.length : k
  }
  const out: { m: Mark; k: number; label?: 'in' | 'after' | 'before' }[] = []
  for (const m of marks.sort((a, b) => a.a - b.a || b.b - a.b)) {
    const wide = m.t.length * TEXT + 8
    const want = m.shape !== 'sq' && !m.past && !named.has(m.t)
    let label: 'in' | 'after' | 'before' | undefined
    if (m.shape === 'bar' && m.b - m.a > wide) label = 'in'
    else if (want && m.b + wide < W && line(m.a) < most) label = 'after'
    else if (want && line(m.a - wide) < most && m.a > wide) label = 'before'
    const k = line(label === 'before' ? m.a - wide : m.a)
    ends[k] = m.b + (label === 'after' ? wide : 3)
    if (label) named.add(m.t)
    out.push({ m, k, label })
  }
  return out
}
export const GROUPS = [
  ['Grid operators', ['PJM', 'MISO', 'SPP', 'CAISO', 'NYISO', 'ISONE', 'ERCOT']],
  ['Regions without a market', ['SERTP', 'FRCC', 'NorthernGrid', 'WestConnect']],
] as const
export const PLACE: Record<string, string> = { SERTP: 'Southeast (SERTP)', FRCC: 'Florida (FRCC)' }

export function Board({ value, pick, law, detail }: { value: string; pick: (id: string) => void; law: (id: string) => void; detail?: (id: string) => ReactNode }) {
  const cycles = useCycles()
  const [far, setFar] = useState(false)
  const [box, w] = useWidth<HTMLDivElement>()
  const wide = w >= 520
  const side = wide ? 172 : 0
  const W = Math.max(200, w - side)
  const now = Date.now()
  const d0 = new Date(now)
  const t0 = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() - 1, 1, 5)
  // twelve months ahead, or out to the last date the law sets
  const t1 = far ? Math.max(endOf(LAW_BOARD.at(-1)!.d), now + 366 * DAY) + 28 * DAY : Date.UTC(d0.getUTCFullYear() + 1, d0.getUTCMonth() + 1, 1, 5)
  const x = (t: number) => ((Math.min(t1, Math.max(t0, t)) - t0) / (t1 - t0)) * W
  const inside = (d: string) => startOf(d) >= t0 && startOf(d) < t1
  const every = far ? (W < 480 ? 6 : 3) : W < 480 ? 2 : 1
  const months: number[] = []
  for (let i = 0; ; i++) {
    const t = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() - 1 + i, 1, 5)
    if (t >= t1) break
    const m = new Date(t).getUTCMonth()
    if (m % every === 0) months.push(t)
  }
  const axis = (
    <div className="axis" style={{ marginInlineStart: side }}>
      {months.map((t) => x(t) < W - 18 && (
        <span key={t} style={{ left: x(t) }}>
          {new Date(t).toLocaleDateString([], { month: 'short', timeZone: 'UTC' })}
          {(new Date(t).getUTCMonth() === 0 || t === months[0]) && ` ’${String(new Date(t).getUTCFullYear()).slice(2)}`}
        </span>
      ))}
    </div>
  )
  const lines = (region: string) => (
    <>
      {months.map((t) => <i key={t} className="grid" style={{ left: x(t) }} />)}
      <i className="now" style={{ left: x(now) }} />
      {lawFor(region).filter((b) => inside(b.d)).map((b) => <i key={b.d} className={`lawline ${b.by}`} style={{ left: x(startOf(b.d)) }} title={`${dayText(b.d)}, ${lawAction(b)}: ${b.t}`} />)}
    </>
  )
  return (
    <div className={wide ? 'cur-pb' : 'cur-pb narrow'} ref={box}>
      <div className="cur-pb-top">
        <div className="key">
          {(Object.keys(STEP_LABEL) as StepKind[]).map((k) => <span key={k}><i style={{ background: KIND_COLOR[k] }} />{STEP_LABEL[k]}</span>)}
          <span><i className="sq" />Order 1920 filing</span>
          <span><i className="di ferc" />BAAJA: FERC acts</span>
          <span><i className="di rto" />BAAJA: RTOs and regions act</span>
          <span><i className="today" />Today</span>
        </div>
        <div className="cur-seg" role="group" aria-label="Time shown">
          <button aria-pressed={!far} onClick={() => setFar(false)}>12 months</button>
          <button aria-pressed={far} onClick={() => setFar(true)}>To {new Date(LAW_BOARD.at(-1)!.d).getUTCFullYear()}</button>
        </div>
      </div>
      {axis}
      <div className="cur-pb-row law">
        <button className="who" style={wide ? { width: side } : undefined} onClick={() => law('')}>
          <b>BAAJA</b>
          <small>All {BAAJA.length} dates ›</small>
        </button>
        <div className="cur-pb-acts">
          {ACTORS.map((who) => {
            const all = LAW_BOARD.filter((b) => b.by === who && endOf(b.d) > now)
            if (!all.length) return null
            const placed = lanes(all.filter((b) => inside(b.d)).map((b): Mark => ({ key: b.id, a: x(startOf(b.d)) - 6, b: x(startOf(b.d)) + 10, t: b.s, when: dayText(b.d), past: false, shape: 'pt' })), W, 3)
            return (
              <section key={who} aria-label={LAW_ACTORS[who]}>
                <h4>{LAW_ACTORS[who]}</h4>
                {placed.length ? (
                  <div className="track" style={{ height: Math.max(...placed.map((p) => p.k + 1)) * 21 }}>
                    {months.map((t) => <i key={t} className="grid" style={{ left: x(t) }} />)}
                    <i className="now" style={{ left: x(now) }} />
                    {placed.map(({ m, k, label }) => {
                      const b = all.find((y) => y.id === m.key)!
                      return (
                        <button key={b.id} onClick={() => law(b.id)} className={label === 'before' ? 'lawpt back' : 'lawpt'} style={{ top: k * 21, ...(label === 'before' ? { right: W - m.a - 12 } : { left: m.a }) }} title={`${m.when}: ${b.t}`}>
                          <i className={`di ${who}`} />
                          {label && <em>{b.s}</em>}
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <button className="later" onClick={() => law(all[0].id)}><i className={`di ${who}`} />First planning deadline {dayText(all[0].d)}: {all[0].s}</button>
                )}
              </section>
            )
          })}
        </div>
      </div>
      {GROUPS.map(([title, ids]) => (
        <section key={title} aria-label={title}>
          <h3>{title}</h3>
          {ids.map((id) => {
            const c = cycles.find((x) => x.region === id)!
            const st = standing(c, now)
            const marks: Mark[] = [
              ...c.steps.filter((s) => stepEnd(s) > t0 && startOf(s.from) < t1).map((s): Mark => {
                const at = x(startOf(s.from))
                const pt = !s.to && s.from.length > 7
                return { key: s.from + s.t, a: pt ? at - 6 : at, b: pt ? at + 7 : Math.max(at + 6, x(stepEnd(s)) - 2), t: s.t, when: span(s), past: stepEnd(s) <= now, shape: pt ? 'pt' : 'bar', k: s.k }
              }),
              ...order1920For(id).filter((f) => inside(f.d)).map((f): Mark => ({ key: f.d, a: x(startOf(f.d)) - 6, b: x(startOf(f.d)) + 6, t: 'Order 1920 filing', when: dayText(f.d), past: endOf(f.d) <= now, shape: 'sq' })),
            ]
            const placed = lanes(marks, W, 4)
            const h = Math.max(1, ...placed.map((p) => p.k + 1)) * 18 + 4
            const on = value === id
            const lead = st.on[0] ?? st.next
            return (
              <div key={id} id={`region-${id}`} className={`cur-pb-item${on ? ' on' : ''}`}>
                <button className="cur-pb-row" aria-expanded={on} onClick={() => pick(on ? '' : id)}>
                  <span className="who" style={wide ? { width: side } : undefined}>
                    <b>{PLACE[id] ?? regionName(id)}</b>
                    <small>
                      {st.over ? 'Published dates have passed' : lead && (
                        <>
                          <i style={{ background: KIND_COLOR[lead.k] }} />
                          {st.on[0] ? <>Now: {lead.t}</> : <>{dayText(lead.from)}: {lead.t}</>}
                        </>
                      )}
                    </small>
                  </span>
                  <span className="track" style={{ height: h }}>
                    {lines(id)}
                    {placed.map(({ m, k, label }) => (
                      <span key={m.key} title={`${m.when}: ${m.t}`} className={`${m.shape}${m.past ? ' past' : ''}`} style={{ top: k * 18 + (m.shape === 'bar' ? 3 : 4), left: m.a, width: m.b - m.a, background: m.k && KIND_COLOR[m.k] }}>
                        {label === 'in' && m.t}
                      </span>
                    ))}
                    {placed.map(({ m, k, label }) => (label === 'after' || label === 'before') && <em key={m.key} style={{ top: k * 18 + 3, ...(label === 'after' ? { left: m.b + 5 } : { right: W - m.a + 5 }) }}>{m.t}</em>)}
                  </span>
                </button>
                {on && detail?.(id)}
              </div>
            )
          })}
        </section>
      ))}
      <p className="cur-note">Tap a region for its dates, documents and filings, or a BAAJA date for what the law requires. A red line across a region is a date for FERC to act, and a blue one is a date for the region itself. Each one says when its dates were read and links the source. A month with no day is as exact as the source.</p>
    </div>
  )
}

// ---------- one region's dates, in order ----------
export function Steps({ region, law }: { region: string; law: (id: string) => void }) {
  const [all, setAll] = useState(false)
  const c = useCycles().find((x) => x.region === region)
  if (!c) return null
  const now = Date.now()
  const rows = [
    ...c.steps.map((s) => ({ at: startOf(s.from), end: stepEnd(s), when: span(s), t: s.t, note: s.note, soft: s.soft, u: s.u, color: KIND_COLOR[s.k], tag: '' as const, id: '', b: undefined })),
    ...order1920For(region).map((f) => ({ at: startOf(f.d), end: endOf(f.d), when: dayText(f.d), t: f.t, note: undefined, soft: false, u: undefined, color: '', tag: 'Order 1920' as const, id: '', b: undefined })),
    ...lawFor(region).map((b) => ({ at: startOf(b.d), end: endOf(b.d), when: dayText(b.d), t: b.t, note: b.duty, soft: false, u: undefined, color: '', tag: 'BAAJA' as const, id: b.id, b })),
  ].sort((a, b) => a.at - b.at || a.end - b.end)
  const past = rows.filter((r) => r.end <= now)
  const ahead = rows.filter((r) => r.end > now)
  const shown = all ? rows : ahead
  const meeting = c.meets?.d.find((d) => endOf(d) > now)
  return (
    <div className="cur-steps">
      <h4>{c.name}</h4>
      {c.lead && <p>{c.lead}</p>}
      {past.length > 0 && <button className="reg-more" onClick={() => setAll(!all)}>{all ? 'Hide finished steps' : `Show ${past.length} finished step${past.length === 1 ? '' : 's'}`}</button>}
      {!ahead.some((r) => !r.tag) && <p className="cur-note">Every published date in this cycle has passed. The planning site has the next one.</p>}
      <ol>
        {shown.map((r) => (
          <li key={r.when + r.t} className={r.end <= now ? 'past' : r.at <= now ? 'live' : ''}>
            <i className={r.b ? `di ${r.b.by}` : r.tag ? 'sq' : ''} style={r.color ? { background: r.color } : undefined} />
            <div>
              <small>{r.when}{r.soft ? ' (tentative)' : ''}{r.at <= now && r.end > now ? ' · under way' : ''}{r.tag ? ` · ${r.tag}` : ''}{r.b && <> <ActorPill b={r.b} /></>}</small>
              <strong>{r.id ? <button className="cur-linkbtn" onClick={() => law(r.id)}>{r.t}</button> : r.u ? <ExtLink href={r.u}>{r.t}</ExtLink> : r.t}</strong>
              {r.note && <p>{r.note}</p>}
            </div>
          </li>
        ))}
      </ol>
      {c.after && <div className="cur-after"><strong>After that: <ExtLink href={c.after.u}>{c.after.t}</ExtLink></strong><p>{c.after.what}</p></div>}
      {c.meets && meeting && <p>The <ExtLink href={c.meets.u}>{c.meets.t}</ExtLink> meets next on {dayText(meeting)}, then about once a month.</p>}
      {region === 'ERCOT' && <p className="cur-note">FERC’s Order No. 1920 and BAAJA’s planning sections do not cover ERCOT.</p>}
      <p className="cur-note">Read on {dayText(c.read ?? CYCLES_READ)} from {c.sources.map((s, i) => <span key={s.u}>{i > 0 && '; '}<ExtLink href={s.u}>{s.t}</ExtLink></span>)}.{region === 'ERCOT' && ' The Batch Zero and Batch 1 dates update when ERCOT posts new ones.'}</p>
    </div>
  )
}
