// Transmission formula rates at FERC: who has filed, what they asked for and where the
// case stands. The full desk sits on the planning tab; RateWatch is its short form for
// the FERC tab. Every figure opens to the sentence it was read from.
import { useMemo, useState } from 'react'
import { docketUrl } from '../../data/currents'
import { documentUrl } from '../../data/currents-hot'
import { ASK_LABEL, openCase, RATE_KIND, RATE_STATUS, type RateCase, type RateKind, type RatesData, type RateStatus } from '../../data/currents-rates'
import { handoff, useRates } from '../../data/planning-state'
import { useApp } from '../../state'
import { ago } from '../../lib/time'
import { ExtLink, Mod } from '../register/parts'
import { useArrive } from './arrive'
import { dayText, moneyShort, regionName } from './planning-parts'

const TONE: Record<RateStatus, string> = { pending: 'wait', answered: 'wait', deficient: 'warn', hearing: 'warn', ruled: 'done', accepted: 'ok', settled: 'ok', denied: 'bad', withdrawn: 'bad', info: 'done' }
const ICON: Record<string, string> = { wait: '…', warn: '!', ok: '✓', bad: '×', done: '•' }
export function RatePill({ s }: { s: RateStatus }) {
  return (
    <span className={`cur-rpill ${TONE[s]}`}>
      <i aria-hidden="true">{ICON[TONE[s]]}</i>
      {RATE_STATUS[s]}
    </span>
  )
}
const strip = (t: string) => t.replace(/ under (ER|EL)\d.*$/, '')
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

export function CaseRow({ c, start = false }: { c: RateCase; start?: boolean }) {
  const { followedDockets, toggleDocket } = useApp()
  const [open, setOpen] = useState(start)
  const mine = followedDockets.includes(c.docket)
  const figures = c.asks.filter((a) => a.k !== 'incentive')
  const extra = c.asks.find((a) => a.k === 'incentive')
  return (
    <li className={open ? 'open' : undefined} id={`rate-${c.docket}`}>
      <button className="cur-rate" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="hd">
          <b>{c.utility}</b>
          <RatePill s={c.status} />
        </span>
        <span className="t">{c.title}</span>
        {(figures.length > 0 || extra) && (
          <span className="asks">
            {figures.map((a) => <span key={a.k}><small>{ASK_LABEL[a.k]}</small><b>{a.v}</b></span>)}
            {extra && <span className="wide"><small>Asked for</small>{extra.v}</span>}
          </span>
        )}
        <small>
          {[c.docket, regionName(c.region), RATE_KIND[c.kind], `filed ${dayText(c.filed)}`, c.by && `${c.status === 'withdrawn' ? 'withdrawn' : 'FERC acted'} ${dayText(c.by.d)}`, c.protests && plural(c.protests, 'protest')].filter(Boolean).join(' · ')}
        </small>
      </button>
      {open && (
        <div className="cur-rate-open">
          {c.effective && <p>Asked to take effect {dayText(c.effective)}.</p>}
          {c.ruling && (
            <blockquote>
              {c.ruling}
              <cite>{c.by ? <ExtLink href={documentUrl(c.by.id)}>FERC, {dayText(c.by.d)}</ExtLink> : 'FERC'}</cite>
            </blockquote>
          )}
          {!c.ruling && c.by && <p><ExtLink href={documentUrl(c.by.id)}>{strip(c.by.t)}</ExtLink> <small>{dayText(c.by.d)}</small></p>}
          {c.asks.map((a) => (
            <blockquote key={a.k}>
              {a.q}
              <cite>{ASK_LABEL[a.k]}, from <ExtLink href={documentUrl(c.id)}>the filing</ExtLink></cite>
            </blockquote>
          ))}
          <ul className="cur-mini">
            {c.events.map((e) => (
              <li key={e.id}>
                <small>{dayText(e.d)} · {e.k === 'order' ? 'FERC' : e.k === 'protest' ? 'Protest' : 'Filing'}</small> <ExtLink href={documentUrl(e.id)}>{strip(e.t)}</ExtLink>
              </li>
            ))}
          </ul>
          <div className="cur-row">
            <button className={mine ? 'cur-follow on' : 'cur-follow'} onClick={() => toggleDocket(c.docket)} aria-pressed={mine}>{mine ? 'Following' : 'Follow docket'}</button>
            <ExtLink href={docketUrl(c.docket)} className="reg-more">Docket sheet</ExtLink>
          </div>
        </div>
      )}
    </li>
  )
}

/** Return on equity asked for, by filing: base as a ring, total with adders as a dot. */
function RoeChart({ cases, pick }: { cases: RateCase[]; pick: (docket: string) => void }) {
  const rows = cases.flatMap((c) => {
    const n = (k: 'base' | 'roe') => parseFloat(c.asks.find((a) => a.k === k)?.v ?? '')
    const [base, all] = [n('base'), n('roe')]
    return base || all ? [{ c, base: base || undefined, all: all || undefined }] : []
  }).sort((a, b) => (b.all ?? b.base!) - (a.all ?? a.base!))
  if (rows.length < 3) return null
  const v = rows.flatMap((r) => [r.base, r.all]).filter((x): x is number => !!x)
  const [lo, hi] = [Math.floor(Math.min(...v)), Math.ceil(Math.max(...v))]
  const x = (n: number) => `${((n - lo) / (hi - lo)) * 100}%`
  return (
    <figure className="cur-roe">
      <figcaption>
        <span>Return on equity asked for</span>
        <span className="cur-legend"><span><i className="ring" />Base</span><span><i className="dot" />With adders</span></span>
      </figcaption>
      {rows.map(({ c, base, all }) => (
        <button key={c.docket} onClick={() => pick(c.docket)} title={`${c.docket}: ${[base && `base ${base}%`, all && `total ${all}%`].filter(Boolean).join(', ')}`}>
          <span>{c.utility}</span>
          <span className="track">
            {base && all && <i className="bar" style={{ insetInlineStart: x(base), width: `calc(${x(all)} - ${x(base)})` }} />}
            {base && <i className="ring" style={{ insetInlineStart: x(base) }} />}
            {all && <i className="dot" style={{ insetInlineStart: x(all) }} />}
          </span>
          <b>{(all ?? base)!.toFixed(2)}%</b>
        </button>
      ))}
      <div className="axis" aria-hidden="true"><span /><span><small>{lo}%</small><small>{hi}%</small></span><span /></div>
    </figure>
  )
}

function PjmTable({ pjm, start = false }: { pjm: NonNullable<RatesData['pjm']>; start?: boolean }) {
  const [all, setAll] = useState(start)
  const rows = all ? pjm.rows : pjm.rows.slice(0, 10)
  const max = pjm.rows[0].atrr
  return (
    <Mod title="What PJM’s owners collect a year" note={<ExtLink href={pjm.url}>{pjm.title}</ExtLink>}>
      <div className="cur-bars one">
        {rows.map((r) => (
          <div key={r.owner}>
            <span>{r.owner}</span>
            <span className="track"><span className="fill" style={{ width: `${Math.max(0.5, (r.atrr / max) * 100)}%` }}><i style={{ flexGrow: 1, background: 'light-dark(#0891b2, #0e9bbd)' }} /></span></span>
            <b>{moneyShort(r.atrr)}</b>
          </div>
        ))}
      </div>
      <div className="cur-row">
        <button className="reg-more" onClick={() => setAll(!all)}>{all ? 'Show the ten largest' : `All ${pjm.rows.length} owners`}</button>
        <small className="cur-note">Annual transmission revenue requirement, {moneyShort(pjm.rows.reduce((a, r) => a + r.atrr, 0))} in all. No other operator publishes one like it that can be read here.</small>
      </div>
    </Mod>
  )
}

type Tab = 'open' | 'decided' | 'update'
const inTab = (c: RateCase, t: Tab) => (t === 'open' ? openCase(c.status) : t === 'update' ? c.kind === 'update' && !openCase(c.status) : c.kind !== 'update' && !openCase(c.status))

export function RateDesk() {
  const rates = useRates()
  const [asked] = useState(() => {
    const d = handoff.docket
    delete handoff.docket
    return d
  })
  const [focus, setFocus] = useState(asked ?? '')
  useArrive(asked && (asked === 'atrr' ? 'cur-atrr' : 'cur-rate-picked'))
  const [tab, setTab] = useState<Tab>('open')
  const [region, setRegion] = useState(() => {
    const r = handoff.region ?? ''
    delete handoff.region
    return r
  })
  const [kind, setKind] = useState<RateKind | ''>('')
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(20)
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const match = useMemo(
    () => rates.cases.filter((c) => (!region || c.region === region) && (!kind || c.kind === kind) && words.every((w) => `${c.utility} ${c.docket} ${c.title} ${regionName(c.region)}`.toLowerCase().includes(w))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rates, region, kind, q],
  )
  if (!rates.cases.length) return <p className="empty">Loading the rate cases…</p>
  const picked = focus ? rates.cases.find((c) => c.docket === focus) : undefined
  const rows = match.filter((c) => inTab(c, tab)).sort((a, b) => (tab === 'decided' ? (b.by?.d ?? b.filed).localeCompare(a.by?.d ?? a.filed) : b.filed.localeCompare(a.filed)))
  const n = (t: Tab) => match.filter((c) => inTab(c, t)).length
  const regions = [...new Set(rates.cases.map((c) => c.region).filter((r): r is string => !!r))].sort((a, b) => regionName(a).localeCompare(regionName(b)))
  const pick = (d: string) => {
    setFocus(d)
    requestAnimationFrame(() => document.getElementById('cur-rate-picked')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  return (
    <>
      <Mod title="Transmission formula rates" note={`${new Set(rates.cases.map((c) => c.utility)).size} utilities with a filing since ${dayText(rates.from)}, from FERC’s eLibrary · checked ${ago(rates.updatedAt)} ago`}>
        <div className="cur-row">
          <input className="cur-search" type="search" value={q} onChange={(e) => { setQ(e.target.value); setLimit(20) }} placeholder="Utility, docket or topic" aria-label="Search rate cases" />
          <label className="cur-pick"><span>Region</span>
            <select value={region} onChange={(e) => { setRegion(e.target.value); setLimit(20) }}>
              <option value="">All</option>
              {regions.map((r) => <option key={r} value={r}>{regionName(r)}</option>)}
            </select>
          </label>
          <label className="cur-pick"><span>Type</span>
            <select value={kind} onChange={(e) => { setKind(e.target.value as RateKind | ''); setLimit(20) }}>
              <option value="">All</option>
              {(Object.keys(RATE_KIND) as RateKind[]).filter((k) => rates.cases.some((c) => c.kind === k)).map((k) => <option key={k} value={k}>{RATE_KIND[k]}</option>)}
            </select>
          </label>
        </div>
        <div className="chips sm" role="tablist">
          {([['open', 'Open cases'], ['decided', 'Decided'], ['update', 'Annual updates']] as [Tab, string][]).map(([t, l]) => (
            <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'chip on' : 'chip'} onClick={() => { setTab(t); setLimit(20) }}>{l} <small>{n(t)}</small></button>
          ))}
        </div>
        {picked && (
          <div id="cur-rate-picked" className="cur-rate-picked">
            <ul className="cur-rates"><CaseRow key={picked.docket} c={picked} start /></ul>
            <button className="reg-more" onClick={() => setFocus('')}>Close {picked.docket}</button>
          </div>
        )}
        {!rows.length ? <p className="empty sm">No case matches.</p> : <ul className="cur-rates two">{rows.slice(0, limit).map((c) => <CaseRow key={c.docket} c={c} />)}</ul>}
        {rows.length > limit && <button className="reg-more" onClick={() => setLimit(limit + 40)}>Show more ({rows.length - limit} left)</button>}
      </Mod>
      <Mod title="Returns utilities are asking for" note="Cases active in the past year whose cover letter states a figure">
        <RoeChart cases={rates.cases} pick={pick} />
      </Mod>
      {rates.pjm && <div id="cur-atrr" className="cur-sec"><PjmTable pjm={rates.pjm} start={asked === 'atrr'} /></div>}
      <p className="cur-note">
        Figures come only from a sentence in the filing’s cover letter that states them; open a case to read it. Many annual updates put their numbers in attached spreadsheets, so those show the filing without a figure. Annual updates are filed for information and FERC does not normally rule on them.
      </p>
    </>
  )
}

/** The FERC tab's short list: open rate cases, newest first, with the rest a tap away. */
export function RateWatch({ go }: { go: (r: string) => void }) {
  const rates = useRates()
  const { followedDockets } = useApp()
  const open = rates.cases.filter((c) => openCase(c.status))
  if (!open.length) return null
  const rows = [...open].sort((a, b) => Number(followedDockets.includes(b.docket)) - Number(followedDockets.includes(a.docket)) || Number(b.asks.length > 0) - Number(a.asks.length > 0) || b.filed.localeCompare(a.filed)).slice(0, 6)
  const all = () => {
    handoff.view = 'rates'
    go('cur-planning')
  }
  return (
    <Mod title="Transmission rate cases" note={`${open.length} formula rate, ROE and incentive cases open`} action={<button className="reg-more" onClick={all}>All rate cases</button>}>
      <ul className="cur-rates two">{rows.map((c) => <CaseRow key={c.docket} c={c} />)}</ul>
    </Mod>
  )
}
