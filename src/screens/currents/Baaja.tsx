// The BAAJA pane: every electricity deadline in the Bipartisan American Affordability and Jobs
// Act on one timeline, then the dates as a list. Each opens to the law's own words, the news about
// that part of the law, and FERC's papers and other people's filings there that cite it.
// The dates are in planning-cycles.ts, the wording in public/baaja/law.json, and the news and
// papers in currents-baaja.json, which the build refreshes.
import { useMemo, useState, type ReactNode } from 'react'
import { forDate, LAW_PARTS, passageOf, sectionsOf, type BaajaData, type LawDoc, type LawPara, type LawStory, type LawText, type Passage } from '../../data/baaja'
import { docketUrl, PLANNING_REGIONS } from '../../data/currents'
import { documentUrl } from '../../data/currents-hot'
import { BAAJA_TRACKERS } from '../../data/currents-quality'
import { BAAJA, BAAJA_FERC_URL, BAAJA_LAW_URL, BAAJA_READ, BAAJA_SIGNED, endOf, LAW_ACTORS, LAW_NOW, LAW_TOPICS, lawAction, lawChain, lawDate, order1920For, startOf, type LawActor, type LawDate, type LawTopic } from '../../data/planning-cycles'
import { handoff, useBaaja, useLawText } from '../../data/planning-state'
import type { Story } from '../../data/types'
import { ago } from '../../lib/time'
import { ExtLink, Mod } from '../register/parts'
import { useCurrentsStories, useWidth } from './parts'
import { ActorPill, ACTORS, daysTo, GROUPS, lanes, PLACE, type Mark } from './PlanBoard'
import { byHand, dayText, regionName } from './planning-parts'

const DAY = 864e5
// ---------- the timeline ----------
const TOPICS = Object.keys(LAW_TOPICS) as LawTopic[]
/** One chip at a time: a subject, or whoever has to act. */
type Pick = LawTopic | LawActor | ''
const hits = (b: LawDate, p: Pick) => !p || b.topic === p || b.by === p
const howFar = (d: LawDate) => {
  if (endOf(d.d) <= Date.now()) return 'passed'
  const n = daysTo(startOf(d.d))
  return n > 90 ? `in ${Math.round(n / 30.4)} months` : n === 0 ? 'today' : `in ${n} day${n === 1 ? '' : 's'}`
}
/** What one date means for one region. */
function covers(b: LawDate, region: string) {
  const name = PLACE[region] ?? regionName(region)
  if (b.scope === 'nation') return `This one is for ${b.who === 'Anyone' ? 'anyone who wants to comment' : b.by === 'ferc' ? 'FERC' : 'other federal agencies'}, not for ${name}.`
  const r = PLANNING_REGIONS.find((x) => x.id === region)
  if (!r) return `${name} is outside this part of the law, because it runs under Texas rules.`
  if (b.scope === 'operator' && !r.market) return `${name} is not covered. This part is for RTOs, and it has none.`
  // on FERC's own dates, say when the region's turn comes
  const own = b.by === 'rto' ? undefined : lawDate(b.next)
  const turn = b.by === 'rto' ? '' : ` FERC acts on this date, not ${name}.${own?.by === 'rto' && own.id === 'file' ? ` ${name}’s own filing is due ${dayText(own.d)}.` : ''}`
  if (b.scope === 'operator') return `${name} is covered.${turn}`
  const filing = order1920For(region).find((f) => endOf(f.d) > Date.now())
  return `${name} is covered.${turn}${b.topic === 'plan' && filing ? ` Its Order No. 1920 filing due ${dayText(filing.d)} counts toward its regional plan.` : ''}`
}

/** Every electricity deadline in the law on one line per subject. Tap one for what it requires and what it leads to. */
function LawBoard({ value, pick, topic, setTopic, region, setRegion, read }: { value: string; pick: (id: string) => void; topic: Pick; setTopic: (t: Pick) => void; region: string; setRegion: (id: string) => void; read: (id: string) => void }) {
  const [box, w] = useWidth<HTMLDivElement>()
  const now = Date.now()
  const shown = BAAJA.filter((b) => hits(b, topic))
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
  const choose = (t: Pick) => {
    setTopic(t)
    const first = BAAJA.find((b) => hits(b, t) && endOf(b.d) > now)
    if (!hits(sel, t) && first) pick(first.id)
  }
  return (
    <div className="cur-lb">
      <div className="chips sm" role="group" aria-label="Dates shown">
        <button className={topic ? 'chip' : 'chip on'} aria-pressed={!topic} onClick={() => choose('')}>All {BAAJA.length}</button>
        {ACTORS.map((t) => <button key={t} className={topic === t ? 'chip on' : 'chip'} aria-pressed={topic === t} onClick={() => choose(t)}><i className={`di ${t}`} />{LAW_ACTORS[t]} ({BAAJA.filter((b) => b.by === t).length})</button>)}
        {TOPICS.map((t) => <button key={t} className={topic === t ? 'chip on' : 'chip'} aria-pressed={topic === t} onClick={() => choose(t)}>{LAW_TOPICS[t]}</button>)}
      </div>
      <div className="cur-lb-chart" ref={box}>
        {TOPICS.filter((t) => shown.some((b) => b.topic === t)).map((t) => {
          const placed = lanes(shown.filter((b) => b.topic === t).map((b): Mark => ({ key: b.id, a: x(startOf(b.d)) - 9, b: x(startOf(b.d)) + 9, t: b.s, when: dayText(b.d), past: false, shape: 'pt' })), W, 9)
          return (
            <section key={t} aria-label={LAW_TOPICS[t]}>
              <h4>{LAW_TOPICS[t]}</h4>
              <div className="track" style={{ height: Math.max(...placed.map((p) => p.k + 1)) * ROW }}>
                {ticks.map((k) => <i key={k} className="grid" style={{ left: x(k) }} />)}
                {now < t1 && <i className="now" style={{ left: x(now) }} />}
                {placed.map(({ m, k, label }) => {
                  const b = lawDate(m.key)!
                  const cls = [b.by, b.id === sel.id ? 'on' : chain.length > 1 && chain.includes(b) ? 'linked' : '', endOf(b.d) <= now ? 'past' : '', label === 'before' ? 'back' : ''].join(' ')
                  return (
                    <button key={m.key} className={cls} aria-pressed={b.id === sel.id} aria-label={`${m.when}, ${lawAction(b)}: ${b.t}`} onClick={() => pick(b.id)} style={{ top: k * ROW, height: ROW, ...(label === 'before' ? { right: W - m.b } : { left: m.a }) }}>
                      <i className={`di ${b.by}`} />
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
          {ACTORS.map((a) => <span key={a}><i className={`di ${a}`} />{LAW_ACTORS[a]}</span>)}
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
        <p className={`cur-duty ${sel.by}`}><ActorPill b={sel} />{sel.duty}</p>
        <p>{sel.what}</p>
        {sel.has && <ul>{sel.has.map((h) => <li key={h}>{h}</li>)}</ul>}
        {sel.then && <p>{sel.then}</p>}
        {chain.length > 1 && (
          <ol className="chain" aria-label="What leads to what">
            {chain.map((b) => (
              <li key={b.id}>
                <button aria-current={b.id === sel.id} onClick={() => { if (!hits(b, topic)) setTopic(''); pick(b.id) }}><small>{dayText(b.d)} · {lawAction(b)}</small>{b.s}</button>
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
        <small>{sel.who} · {sel.sec}</small>
        <button className="cur-bj-read" onClick={() => read(sel.id)}>{LAW_PARTS[sel.id]?.at.length ? 'Read the law, news and FERC papers' : 'News and FERC papers'}</button>
      </article>
    </div>
  )
}

// ---------- the words of the law ----------
/** The words that set a deadline, marked where they stand. */
const DEADLINE = /(\d+ months after the date of enactment of the Bipartisan American Affordability and Jobs Act of 2026|(?:Not later than|not later than|Effective on the date that is|Not less frequently than|not less frequently than)\b.*?(?:enactment of (?:this (?:Act|section)|the Bipartisan American Affordability and Jobs Act of 2026)|is issued|every \d years?|\d+ days after (?:receiving the request|the filing of a proposal under paragraph \(1\))|for not more than 6 months)|for not more than 6 months after the deadline)/
function Para({ x, dim, on }: { x: LawPara; dim?: boolean; on?: boolean }) {
  if (x.h) return <h6>{x.act && `Section ${x.act}. `}{x.t}</h6>
  const m = x.t.match(/^(\(\w+\) (?:\(\w+\) )?)?((?:[A-Z0-9][A-Z0-9 ,;’'()&-]+[A-Z)])\.—)?([\s\S]*)$/)
  const parts = (m?.[3] ?? x.t).split(DEADLINE)
  return (
    <p className={[dim ? 'lead' : '', on ? 'on' : ''].join(' ').trim() || undefined} style={{ marginInlineStart: `${Math.max(0, x.l - 1) * 14}px` }}>
      {m?.[1]}{m?.[2] && <b>{m[2].replace(/\.—$/, '. ').toLowerCase().replace(/^./, (c) => c.toUpperCase()).replace(/\b(ferc|btm|des|ercot|nepa|ero)\b/gi, (w) => w.toUpperCase()).replace(/\b(state|tribal|american|federal|commission)\b/g, (w) => w[0].toUpperCase() + w.slice(1))}</b>}
      {parts.map((t, i) => (i % 2 ? <mark key={i}>{t}</mark> : t))}
    </p>
  )
}
/** How much of a long passage shows at first: through its last deadline, and at least this many paragraphs. */
const FIRST = 7
/** The passages behind one date, with the rest of the section a tap away. */
function Section({ law, sec, at }: { law: LawText; sec: string; at: Passage[] }) {
  const [all, setAll] = useState(false)
  const [whole, setWhole] = useState(false)
  const s = law.sections[sec]
  const picked = useMemo(() => passageOf(law, sec, at), [law, sec, at])
  if (!s) return null
  const on = new Set(picked.filter((x) => !x.lead).map((x) => x.para))
  const last = picked.reduce((n, x, i) => (x.para.t.search(DEADLINE) >= 0 ? Math.max(n, i + 1) : n), FIRST)
  const first = whole || picked.length <= last + 2 ? picked : picked.slice(0, last)
  const acts = [...new Set(at.filter((x) => x[0] === sec && x[1]).map((x) => x[1]))]
  return (
    <div className="cur-bj-sec">
      <h5><ExtLink href={`${BAAJA_LAW_URL}#page=${s.page}`}>Section {sec}. {s.title}</ExtLink></h5>
      {acts.length > 0 && <small>Adds section {acts.join(' and ')} to the Federal Power Act</small>}
      <blockquote>{all ? s.paras.map((x, i) => <Para key={i} x={x} on={on.has(x)} />) : first.map((x, i) => <Para key={i} x={x.para} dim={x.lead} />)}</blockquote>
      {!all && first.length < picked.length && <button className="reg-more" onClick={() => setWhole(true)}>Rest of this passage</button>}
      <button className="reg-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Only the part behind this date' : `Read all of section ${sec}`}</button>
    </div>
  )
}
function Words({ id }: { id: string }) {
  const { data: law, failed } = useLawText()
  const part = LAW_PARTS[id]
  if (!part?.at.length)
    return (
      <div className="cur-bj-sec">
        <p>The law does not set this date. FERC did, when it asked the public what to do first. Ideas go in by email, five pages at most, and should name the section of the law they are about. <ExtLink href={BAAJA_FERC_URL}>FERC’s instructions</ExtLink></p>
      </div>
    )
  if (!law) return <p className="cur-note">{failed ? <>The text could not be loaded. <ExtLink href={BAAJA_LAW_URL}>Read it on FERC’s site</ExtLink></> : 'Loading the text…'}</p>
  return <>{sectionsOf(id).map((sec) => <Section key={sec} law={law} sec={sec} at={part.at} />)}</>
}

// ---------- news ----------
type OpenStory = (s: Story) => void
function useStory() {
  const all = useCurrentsStories()
  const by = useMemo(() => new Map(all.map((s) => [s.url, s])), [all])
  return (s: LawStory): Story => by.get(s.u) ?? { id: `baaja-${s.u.slice(-40)}`, sourceId: s.s ?? 'c-g-baaja', title: s.t, url: s.u, publishedAt: s.d, tags: ['baaja'], outlet: s.o }
}
function News({ news, near, open, activeId }: { news: LawStory[]; near: LawStory[]; open: OpenStory; activeId?: string }) {
  const [more, setMore] = useState(false)
  const story = useStory()
  const row = (s: LawStory) => {
    const full = story(s)
    return (
      <li key={s.u} className={full.id === activeId ? 'on' : undefined}>
        <button onClick={() => open(full)}><small>{dayText(s.d.slice(0, 10))} · {s.o}</small>{s.t}</button>
      </li>
    )
  }
  const wide = near.slice(0, more ? 8 : news.length ? 0 : 3)
  return (
    <>
      {news.length > 0 ? <ul className="cur-bj-news">{news.slice(0, more ? 40 : 4).map(row)}</ul> : <p className="cur-note">No headline has been about this part yet.</p>}
      {wide.length > 0 && <><h6>Wider stories that touch on it</h6><ul className="cur-bj-news">{wide.map(row)}</ul></>}
      {(news.length > 4 || near.length > wide.length || more) && <button className="reg-more" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Fewer stories' : 'More stories'}</button>}
    </>
  )
}

// ---------- at FERC ----------
const KIND: Record<LawDoc['k'], string> = { issuance: 'FERC', comment: 'Comments', protest: 'Protest', answer: 'Answer', intervention: 'Intervention', filing: 'Filing' }
interface Paper { d: LawDoc; quote: string; same: LawDoc[] }
/** One party often files the same words in several cases: those make one entry. */
function papers(docs: LawDoc[], id: string): Paper[] {
  const on = LAW_PARTS[id]?.on ?? []
  const out: Paper[] = []
  for (const d of docs) {
    const quote = on.map((x) => d.says[x]).find(Boolean) ?? ''
    const twin = out.find((p) => p.quote.replace(/\W/g, '').slice(0, 90) === quote.replace(/\W/g, '').slice(0, 90))
    if (twin) twin.same.push(d)
    else out.push({ d, quote, same: [] })
  }
  return out
}
function PaperRow({ p }: { p: Paper }) {
  const { d } = p
  const dockets = [...new Set([d, ...p.same].flatMap((x) => x.dockets.slice(0, 1)))]
  return (
    <li>
      <small><b className={d.k === 'issuance' ? 'own' : undefined}>{d.k === 'issuance' ? (d.u ? (d.by ?? 'Agency') : 'FERC') : KIND[d.k]}</b> {dayText(d.d)}{d.k !== 'issuance' && d.by ? ` · ${d.by}` : ''}</small>
      <ExtLink href={d.u ?? documentUrl(d.id)}>{d.t.replace(/ under [A-Z]{2}\d{2}-\d+.*$/, '')}</ExtLink>
      <q>{p.quote}</q>
      {dockets.length > 0 && <small>{dockets.slice(0, 6).map((x, i) => <span key={x}>{i > 0 && ', '}<ExtLink href={docketUrl(x)}>{x}</ExtLink></span>)}{p.same.length > 0 && ` · the same words in ${p.same.length + 1} filings`}</small>}
    </li>
  )
}
function Papers({ own, filed, id }: { own: LawDoc[]; filed: LawDoc[]; id: string }) {
  const [more, setMore] = useState(false)
  const [a, b] = [useMemo(() => papers(own, id), [own, id]), useMemo(() => papers(filed, id), [filed, id])]
  return (
    <>
      {a.length > 0 ? <ul className="cur-bj-papers">{a.map((p) => <PaperRow key={p.d.id} p={p} />)}</ul> : <p className="cur-note">FERC has issued nothing on this part yet.</p>}
      {b.length > 0 && (
        <>
          <h6>Others’ filings at FERC that cite it</h6>
          <ul className="cur-bj-papers">{b.slice(0, more ? 30 : 2).map((p) => <PaperRow key={p.d.id} p={p} />)}</ul>
          {b.length > 2 && <button className="reg-more" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Fewer filings' : `${Math.min(30, b.length) - 2} more filing${b.length === 3 ? '' : 's'}`}</button>}
        </>
      )}
    </>
  )
}

// ---------- the list ----------
const count = (n: number, one: string, many = `${one}s`) => (n ? `${n} ${n === 1 ? one : many}` : '')
function Item({ id, law, when, sub, title, text, meta, past, open, toggle, data, story, activeId }: { id: string; law?: LawDate; when: string; sub: string; title: string; text: string; meta: string; past?: boolean; open: boolean; toggle: () => void; data: BaajaData; story: OpenStory; activeId?: string }) {
  const { news, near, own, filed } = useMemo(() => forDate(data, id), [data, id])
  const has = [count(news.length, 'story', 'stories'), count(own.length, 'FERC paper'), count(filed.length, 'filing')].filter(Boolean).join(', ')
  return (
    <li id={`baaja-${id}`} className={[past ? 'past' : '', open ? 'open' : ''].join(' ').trim() || undefined}>
      <button className="cur-bj-top" aria-expanded={open} onClick={toggle}>
        <span className="d"><b>{when}</b><small>{sub}</small></span>
        <span className="w"><strong>{title}</strong>{law && <span><ActorPill b={law} /></span>}<span>{text}</span><small>{meta}{has && ` · ${has}`}</small></span>
        <i aria-hidden="true" />
      </button>
      {open && (
        <div className="in">
          <section><h4>In the law</h4><Words id={id} /></section>
          <div>
            <section><h4>In the news</h4><News news={news} near={near} open={story} activeId={activeId} /></section>
            <section><h4>At FERC</h4><Papers own={own} filed={filed} id={id} /></section>
          </div>
        </div>
      )}
    </li>
  )
}

export function Baaja({ open, activeId }: { open: OpenStory; activeId?: string }) {
  const [asked] = useState(() => {
    const id = handoff.baaja
    delete handoff.baaja
    return id
  })
  const data = useBaaja()
  const [picked, pick] = useState(asked ?? '')
  const [topic, setTopic] = useState<Pick>('')
  const [region, setRegion] = useState('PJM')
  const [opened, setOpened] = useState<string[]>([])
  const toggle = (id: string) => setOpened((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]))
  const read = (id: string) => {
    setOpened((o) => (o.includes(id) ? o : [...o, id]))
    requestAnimationFrame(() => document.getElementById(`baaja-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  const now = Date.now()
  const shown = BAAJA.filter((b) => hits(b, topic))
  const item = (id: string, x: { law?: LawDate; when: string; sub: string; title: string; text: string; meta: string; past?: boolean }): ReactNode => <Item key={id} id={id} {...x} open={opened.includes(id)} toggle={() => toggle(id)} data={data} story={open} activeId={activeId} />
  return (
    <div className="screen cur-bj">
      <Mod title="Every date on one timeline" note={<>Its planning, interconnection, permit, rate and market deadlines. The law is the Bipartisan American Affordability and Jobs Act, signed December 3, 2026. <ExtLink href={BAAJA_FERC_URL}>FERC’s page</ExtLink>. {byHand(BAAJA_READ)}.</>}>
        <LawBoard value={picked} pick={pick} topic={topic} setTopic={setTopic} region={region} setRegion={setRegion} read={read} />
      </Mod>
      <Mod title={topic ? `${{ ...LAW_TOPICS, ...LAW_ACTORS }[topic]}: ${shown.length} dates` : `All ${shown.length} dates`} note="Open one for the law’s own words, the news about it and what has been filed at FERC." action={topic && <button className="reg-more" onClick={() => setTopic('')}>Show all {BAAJA.length}</button>}>
        <ol className="cur-bj-list">
          {shown.map((b) => item(b.id, { law: b, when: dayText(b.d), sub: howFar(b), title: b.t, text: b.what, meta: `${b.who} · ${b.sec}`, past: endOf(b.d) <= now }))}
        </ol>
      </Mod>
      <Mod title="Already in force" note={`These took effect when the law was signed on ${dayText(BAAJA_SIGNED)}.`}>
        <ol className="cur-bj-list">{LAW_NOW.map((l) => item(l.id, { when: 'In force', sub: '', title: l.h, text: l.t, meta: l.sec }))}</ol>
      </Mod>
      <p className="cur-note">
        The wording is the enrolled law’s, from <ExtLink href={BAAJA_LAW_URL}>FERC’s copy</ExtLink>. Filings come from FERC’s eLibrary, which is searched for documents that name the law{data.ferc ? ` (last searched ${ago(data.ferc) === 'now' ? 'just now' : `${ago(data.ferc)} ago`})` : ''}; each is listed under the section it cites, with the sentence that cites it. A filing gives the filer’s view, not FERC’s. Trackers kept by others: {BAAJA_TRACKERS.slice(1).map((t, i) => <span key={t.url}>{i > 0 && ', '}<ExtLink href={t.url}>{t.label}</ExtLink></span>)}.
      </p>
    </div>
  )
}
