// The top of the planning desk: what is due next across the country, every region's study
// cycle on one time axis with the federal dates over it, and what the new law requires.
import { useState, type ReactNode } from 'react'
import { PLANNING_REGIONS } from '../../data/currents'
import { BAAJA, BAAJA_LAW_URL, BAAJA_SIGNED, LAW_BOARD, LAW_NOW, LAW_TOPICS, lawChain, lawDate, type LawDate, type LawTopic, type Cycle, CYCLES_READ, endOf, lawFor, order1920For, standing, startOf, STEP_LABEL, stepEnd, type Step, type StepKind } from '../../data/planning-cycles'
import { useCycles } from '../../data/planning-state'
import { ExtLink } from '../register/parts'
import { useWidth } from './parts'
import { dayText, regionName } from './planning-parts'

/** Same three hues as the project colors, checked for color-blind separation on both themes. */
const KIND_COLOR: Record<StepKind, string> = { study: 'light-dark(#0891b2, #0e9bbd)', input: 'light-dark(#c2570c, #e07b1f)', decide: 'light-dark(#7c5cd6, #8f74e8)' }
const DAY = 864e5
const daysTo = (t: number) => Math.max(0, Math.ceil((t - Date.now()) / DAY))
export const span = (s: Step) => {
  if (!s.to) return dayText(s.from)
  const [a, b] = [dayText(s.from), dayText(s.to)]
  return `${a.slice(-4) === b.slice(-4) ? a.slice(0, -5).replace(/,$/, '') : a} to ${b}`
}

// ---------- next up ----------
interface Due { key: string; at: number; when: string; t: string; who: string; region?: string; tag?: 'BAAJA' | 'Order 1920'; kind?: StepKind; note?: string; u?: string; exact: boolean }
function dues(cycles: Cycle[], now: number): Due[] {
  const out: Due[] = []
  for (const c of cycles)
    for (const s of c.steps)
      if (s.key && startOf(s.from) > now)
        out.push({ key: `${c.region}${s.t}`, at: startOf(s.from), when: span(s), t: s.t, who: PLACE[c.region] ?? regionName(c.region), region: c.region, kind: s.k, note: s.note, u: s.u ?? c.sources[0].u, exact: s.from.length > 7 })
  for (const b of BAAJA) if ((b.board || b.id === 'pricing') && endOf(b.d) > now) out.push({ key: `baaja-${b.id}`, at: startOf(b.d), when: dayText(b.d), t: b.t, who: b.who, tag: 'BAAJA', note: b.what, u: b.u ?? BAAJA_LAW_URL, exact: true })
  // regions that share a filing date share a row
  const filings = new Map<string, string[]>()
  for (const r of PLANNING_REGIONS) for (const f of order1920For(r.id)) if (endOf(f.d) > now) filings.set(f.d, [...new Set([...(filings.get(f.d) ?? []), regionName(r.id)])])
  for (const [d, who] of filings) out.push({ key: `1920${d}`, at: startOf(d), when: dayText(d), t: 'Order No. 1920 filings due at FERC', who: who.join(', '), tag: 'Order 1920', exact: true })
  return out.sort((a, b) => a.at - b.at || Number(b.exact) - Number(a.exact))
}

type Want = 'all' | 'input' | 'law'
export function NextUp({ pick }: { pick: (region: string) => void }) {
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
                <small>{lead.tag && <i className={lead.tag === 'BAAJA' ? 'law' : 'rule'}>{lead.tag}</i>}{lead.when} · {lead.who}</small>
                <strong>{lead.u ? <ExtLink href={lead.u}>{lead.t}</ExtLink> : lead.t}</strong>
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
                  <small>{d.tag && <i className={d.tag === 'BAAJA' ? 'law' : 'rule'}>{d.tag}</i>}{d.who}</small>
                  {d.region ? <button onClick={() => pick(d.region!)}>{d.t}</button> : d.u ? <ExtLink href={d.u}>{d.t}</ExtLink> : <b>{d.t}</b>}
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
interface Mark { key: string; a: number; b: number; t: string; when: string; past: boolean; shape: 'bar' | 'pt' | 'sq'; k?: StepKind }
const TEXT = 6.1
/** Marks that overlap go on separate lines, and a name goes beside its mark wherever that costs no more than `most` lines. */
function lanes(marks: Mark[], W: number, most: number) {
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
  const laws = LAW_BOARD.filter((b) => inside(b.d))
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
      {lawFor(region).filter((b) => inside(b.d)).map((b) => <i key={b.d} className="lawline" style={{ left: x(startOf(b.d)) }} title={`${dayText(b.d)}: ${b.t}`} />)}
    </>
  )
  return (
    <div className={wide ? 'cur-pb' : 'cur-pb narrow'} ref={box}>
      <div className="cur-pb-top">
        <div className="key">
          {(Object.keys(STEP_LABEL) as StepKind[]).map((k) => <span key={k}><i style={{ background: KIND_COLOR[k] }} />{STEP_LABEL[k]}</span>)}
          <span><i className="sq" />Order 1920 filing</span>
          <span><i className="di" />BAAJA date</span>
          <span><i className="today" />Today</span>
        </div>
        <div className="cur-seg" role="group" aria-label="Time shown">
          <button aria-pressed={!far} onClick={() => setFar(false)}>12 months</button>
          <button aria-pressed={far} onClick={() => setFar(true)}>To {new Date(LAW_BOARD.at(-1)!.d).getUTCFullYear()}</button>
        </div>
      </div>
      {axis}
      <div className="cur-pb-row law">
        <div className="who" style={wide ? { width: side } : undefined}>
          <b>BAAJA</b>
          <small>Signed Dec 3, 2026</small>
        </div>
        <div className="track" style={{ height: 40 }}>
          {months.map((t) => <i key={t} className="grid" style={{ left: x(t) }} />)}
          <i className="now" style={{ left: x(now) }} />
          {laws.map((b, i) => {
            const at = x(startOf(b.d))
            const wide = b.s.length * TEXT + 8
            const next = laws[i + 1] ? x(startOf(laws[i + 1].d)) - 8 : W
            // near the right edge a name reads back toward the middle
            const back = at + 8 + wide > next && !laws[i + 1]
            return (
              <button key={b.id} onClick={() => law(b.id)} className={back ? 'lawpt back' : 'lawpt'} style={back ? { right: W - at - 6, top: 21 } : { left: at - 6 }} title={`${dayText(b.d)}: ${b.t}`}>
                <i className="di" />
                {(back || at + 8 + wide <= next) && <em>{b.s}</em>}
              </button>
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
      <p className="cur-note">Tap a region for its dates, documents and filings. Each one says when its dates were read and links the source. A month with no day is as exact as the source.</p>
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
    ...c.steps.map((s) => ({ at: startOf(s.from), end: stepEnd(s), when: span(s), t: s.t, note: s.note, soft: s.soft, u: s.u, color: KIND_COLOR[s.k], tag: '' as const, id: '' })),
    ...order1920For(region).map((f) => ({ at: startOf(f.d), end: endOf(f.d), when: dayText(f.d), t: f.t, note: undefined, soft: false, u: undefined, color: '', tag: 'Order 1920' as const, id: '' })),
    ...lawFor(region).map((b) => ({ at: startOf(b.d), end: endOf(b.d), when: dayText(b.d), t: b.t, note: b.what, soft: false, u: undefined, color: '', tag: 'BAAJA' as const, id: b.id })),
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
            <i className={r.tag === 'BAAJA' ? 'di' : r.tag ? 'sq' : ''} style={r.color ? { background: r.color } : undefined} />
            <div>
              <small>{r.when}{r.soft ? ' (tentative)' : ''}{r.at <= now && r.end > now ? ' · under way' : ''}{r.tag ? ` · ${r.tag}` : ''}</small>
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

// ---------- the law ----------
const TOPICS = Object.keys(LAW_TOPICS) as LawTopic[]
const howFar = (d: LawDate) => {
  if (endOf(d.d) <= Date.now()) return 'passed'
  const n = daysTo(startOf(d.d))
  return n > 90 ? `in ${Math.round(n / 30.4)} months` : n === 0 ? 'today' : `in ${n} day${n === 1 ? '' : 's'}`
}
/** What one date means for one region. */
function covers(b: LawDate, region: string) {
  const name = PLACE[region] ?? regionName(region)
  if (b.scope === 'nation') return `This one is for ${b.who === 'Anyone' ? 'anyone who wants to comment' : 'the federal agencies'}, not for ${name} in particular.`
  const r = PLANNING_REGIONS.find((x) => x.id === region)
  if (!r) return `${name} is outside this part of the law, because it runs under Texas rules.`
  if (b.scope === 'operator') return r.market ? `${name} is covered.` : `${name} is not covered. This part is for grid operators, and it has none.`
  const filing = order1920For(region).find((f) => endOf(f.d) > Date.now())
  return `${name} is covered.${b.topic === 'plan' && filing ? ` Its Order No. 1920 filing due ${dayText(filing.d)} counts toward its regional plan.` : ''}`
}

/** Every electricity deadline in the law on one line per subject. Tap one for what it requires and what it leads to. */
export function LawBoard({ value, pick, region, setRegion }: { value: string; pick: (id: string) => void; region: string; setRegion: (id: string) => void }) {
  const [topic, setTopic] = useState<LawTopic | ''>('')
  const [list, setList] = useState(false)
  const [box, w] = useWidth<HTMLDivElement>()
  const now = Date.now()
  const shown = BAAJA.filter((b) => !topic || b.topic === topic)
  const sel = shown.find((b) => b.id === value) ?? shown.find((b) => endOf(b.d) > now) ?? shown.at(-1)!
  const at = shown.indexOf(sel)
  const chain = lawChain(sel.id)
  const W = Math.max(240, w)
  const t0 = startOf(BAAJA_SIGNED) - 10 * DAY
  const t1 = endOf(BAAJA.at(-1)!.d) + 40 * DAY
  const x = (t: number) => ((t - t0) / (t1 - t0)) * W
  const ticks: number[] = []
  for (let t = Date.UTC(2027, 0, 1, 5); t < t1; ) {
    ticks.push(t)
    const d = new Date(t)
    t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + (W < 760 ? 6 : 3), 1, 5)
  }
  const ROW = 27
  const quarter = (t: number) => {
    const d = new Date(t)
    return `${d.toLocaleDateString([], { month: 'short', timeZone: 'UTC' })}${d.getUTCMonth() === 0 ? ` ${d.getUTCFullYear()}` : ''}`
  }
  const choose = (t: LawTopic | '') => {
    setTopic(t)
    const first = BAAJA.find((b) => (!t || b.topic === t) && endOf(b.d) > now)
    if (t && sel.topic !== t && first) pick(first.id)
  }
  return (
    <div className="cur-lb" ref={box}>
      <div className="chips sm" role="group" aria-label="Subject">
        <button className={topic ? 'chip' : 'chip on'} aria-pressed={!topic} onClick={() => choose('')}>All {BAAJA.length}</button>
        {TOPICS.map((t) => <button key={t} className={topic === t ? 'chip on' : 'chip'} aria-pressed={topic === t} onClick={() => choose(t)}>{LAW_TOPICS[t]}</button>)}
      </div>
      <div className="cur-lb-chart">
        {(topic ? [topic] : TOPICS).map((t) => {
          const placed = lanes(BAAJA.filter((b) => b.topic === t).map((b): Mark => ({ key: b.id, a: x(startOf(b.d)) - 9, b: x(startOf(b.d)) + 9, t: b.s, when: dayText(b.d), past: false, shape: 'pt' })), W, 9)
          return (
            <section key={t} aria-label={LAW_TOPICS[t]}>
              <h4>{LAW_TOPICS[t]}</h4>
              <div className="track" style={{ height: Math.max(...placed.map((p) => p.k + 1)) * ROW }}>
                {ticks.map((k) => <i key={k} className="grid" style={{ left: x(k) }} />)}
                {now < t1 && <i className="now" style={{ left: x(now) }} />}
                {placed.map(({ m, k, label }) => {
                  const b = lawDate(m.key)!
                  const cls = [b.id === sel.id ? 'on' : chain.length > 1 && chain.includes(b) ? 'linked' : '', endOf(b.d) <= now ? 'past' : '', label === 'before' ? 'back' : ''].join(' ')
                  return (
                    <button key={m.key} className={cls} aria-pressed={b.id === sel.id} aria-label={`${m.when}: ${b.t}`} onClick={() => pick(b.id)} style={{ top: k * ROW, height: ROW, ...(label === 'before' ? { right: W - m.b } : { left: m.a }) }}>
                      <i className={b.files ? 'di open' : 'di'} />
                      {label && <em>{m.t}</em>}
                    </button>
                  )
                })}
              </div>
            </section>
          )
        })}
        <div className="axis">{ticks.map((k) => x(k) < W - 30 && <span key={k} style={{ left: x(k) }}>{quarter(k)}</span>)}</div>
        <div className="key">
          <span><i className="di" />An agency has to act</span>
          <span><i className="di open" />Operators or regions have to file</span>
          <span><i className="today" />Today</span>
        </div>
      </div>
      <article className="cur-lb-card" aria-live="polite">
        <div className="hd">
          <div>
            <small>{sel.soft ? 'By about ' : ''}{dayText(sel.d)}, {howFar(sel)}</small>
            <h4>{sel.t}</h4>
          </div>
          <div className="step">
            <button aria-label="Earlier date" disabled={at <= 0} onClick={() => pick(shown[at - 1].id)}>‹</button>
            <button aria-label="Later date" disabled={at >= shown.length - 1} onClick={() => pick(shown[at + 1].id)}>›</button>
          </div>
        </div>
        <p>{sel.what}</p>
        {sel.has && <ul>{sel.has.map((h) => <li key={h}>{h}</li>)}</ul>}
        {sel.then && <p>{sel.then}</p>}
        {chain.length > 1 && (
          <ol className="chain" aria-label="What leads to what">
            {chain.map((b) => (
              <li key={b.id}>
                <button aria-current={b.id === sel.id} onClick={() => { if (topic && b.topic !== topic) setTopic(''); pick(b.id) }}><small>{dayText(b.d)}</small>{b.s}</button>
              </li>
            ))}
          </ol>
        )}
        <div className="me">
          <label className="cur-pick">
            <span>For</span>
            <select value={region} onChange={(e) => setRegion(e.target.value)}>
              {GROUPS.flatMap(([, ids]) => ids.map((id) => <option key={id} value={id}>{PLACE[id] ?? regionName(id)}</option>))}
            </select>
          </label>
          <p>{covers(sel, region)}</p>
        </div>
        <small>{sel.who} · <ExtLink href={sel.u ?? BAAJA_LAW_URL}>{sel.sec}</ExtLink></small>
      </article>
      <button className="reg-more" aria-expanded={list} onClick={() => setList(!list)}>{list ? 'Hide the list' : `List ${topic ? 'these' : 'all'} ${shown.length} dates and what is already in force`}</button>
      {list && (
        <>
          <ol className="cur-law">
            {shown.map((b) => (
              <li key={b.id} className={endOf(b.d) <= now ? 'past' : ''}>
                <div className="d"><b>{dayText(b.d)}</b><small>{howFar(b)}</small></div>
                <div>
                  <strong>{b.t}</strong>
                  <p>{b.what}</p>
                  <small>{b.who} · <ExtLink href={b.u ?? BAAJA_LAW_URL}>{b.sec}</ExtLink></small>
                </div>
              </li>
            ))}
          </ol>
          <h4>In force since the signing on {dayText(BAAJA_SIGNED)}</h4>
          <ul className="cur-lb-now">{LAW_NOW.map((l) => <li key={l.sec}>{l.t} <small><ExtLink href={BAAJA_LAW_URL}>{l.sec}</ExtLink></small></li>)}</ul>
        </>
      )}
    </div>
  )
}
