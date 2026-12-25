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
import { AREAS, Tariffs } from './Tariffs'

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
  const won = !!c.roe?.base && (c.roe.how === 'accepted' || c.roe.how === 'settled')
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
            {figures.map((a) => <span key={a.k}><small>{ASK_LABEL[a.k]}{/ROE/.test(ASK_LABEL[a.k]) ? ' asked for' : ''}</small><b>{a.v}</b></span>)}
            {won && <span className="won"><small>ROE granted by FERC</small><b>{c.roe!.base}{c.roe!.total ? ` (${c.roe!.total} with adders)` : ''}</b></span>}
            {!won && figures.some((a) => a.k === 'base' || a.k === 'roe') && <span className="wide"><small>ROE granted by FERC</small>{roeState(c).t}</span>}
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
          {c.roe && c.roe.q !== c.ruling && (
            <blockquote>
              {c.roe.q}
              <cite>
                {won ? 'The return granted' : 'On the return'}, from <ExtLink href={documentUrl(c.roe.id)}>{c.roe.how === 'settled' || c.roe.how === 'offered' ? 'the settlement papers' : 'FERC’s order'}, {dayText(c.roe.d)}</ExtLink>
                {c.roe.ok && <>, approved in <ExtLink href={documentUrl(c.roe.ok.id)}>FERC’s order of {dayText(c.roe.ok.d)}</ExtLink></>}
              </cite>
            </blockquote>
          )}
          {c.asks.map((a) => (
            <blockquote key={a.k}>
              {a.q}
              <cite>{ASK_LABEL[a.k]} the utility asked for, from <ExtLink href={documentUrl(c.id)}>the filing</ExtLink></cite>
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

const share = (v?: string) => parseFloat(v ?? '') || undefined
/** What a utility asked for as its base return and what FERC has let it have. */
function roeOf(c: RateCase) {
  const ask = c.asks.find((a) => a.k === 'base') ?? c.asks.find((a) => a.k === 'roe')
  const granted = c.roe && (c.roe.how === 'accepted' || c.roe.how === 'settled') ? c.roe : undefined
  return ask && { c, asked: share(ask.v)!, total: ask.k === 'roe', granted: granted && share(granted.base) }
}
/** Where the return stands, in words that keep "asked for" and "granted" apart. */
export function roeState(c: RateCase): { t: string; tone: string } {
  const r = c.roe
  if (r?.how === 'accepted') return { t: `FERC accepted it ${dayText(r.d)}`, tone: 'ok' }
  if (r?.how === 'settled') return { t: `FERC approved a settlement${r.ok ? ` ${dayText(r.ok.d)}` : ''}`, tone: 'ok' }
  if (r?.how === 'offered') return { t: 'Not granted yet: settlement awaits FERC', tone: 'wait' }
  if (r?.how === 'hearing') return { t: 'Not granted: FERC sent it to a hearing', tone: 'warn' }
  if (openCase(c.status)) return { t: `Not granted yet: ${c.status === 'deficient' ? 'FERC asked for more' : 'awaiting FERC'}`, tone: 'wait' }
  if (c.status === 'denied' || c.status === 'withdrawn') return { t: `Not granted: ${RATE_STATUS[c.status].toLowerCase()}`, tone: 'bad' }
  return { t: 'Decided, but no granted figure found', tone: 'done' }
}

/** Returns on equity: a ring for what the utility asked for, a filled dot for what FERC granted. */
function RoeBoard({ cases, where, pick }: { cases: RateCase[]; where: string; pick: (docket: string) => void }) {
  const rows = cases.map(roeOf).filter((r): r is NonNullable<typeof r> => !!r).sort((a, b) => b.asked - a.asked)
  if (!rows.length) return <p className="empty sm">No rate case {where} in the past year states a return on equity in its cover letter.</p>
  const v = rows.flatMap((r) => [r.asked, r.granted]).filter((x): x is number => !!x)
  const lo = Math.floor(Math.min(...v) - 0.25)
  const hi = Math.ceil(Math.max(...v) + 0.25)
  const x = (n: number) => `${((n - lo) / (hi - lo)) * 100}%`
  const groups = [
    { t: 'Granted by FERC', l: rows.filter((r) => r.granted) },
    { t: 'Asked for, not granted', l: rows.filter((r) => !r.granted) },
  ].filter((g) => g.l.length)
  return (
    <div className="cur-re">
      <div className="cur-legend"><span><i className="ring" />Asked for by the utility</span><span><i className="dot" />Granted by FERC</span></div>
      {groups.map((g) => (
        <figure key={g.t}>
          <figcaption>{g.t} <small>{plural(g.l.length, 'case')}</small></figcaption>
          {g.l.map(({ c, asked, total, granted }) => {
            const s = roeState(c)
            return (
              <button key={c.docket} onClick={() => pick(c.docket)}>
                <span className="who"><b>{c.utility}</b><small className={s.tone}>{s.t}</small></span>
                <span className="track">
                  {granted && granted !== asked && <i className="bar" style={{ insetInlineStart: x(Math.min(asked, granted)), width: `calc(${x(Math.max(asked, granted))} - ${x(Math.min(asked, granted))})` }} />}
                  <i className="ring" style={{ insetInlineStart: x(asked) }} />
                  {granted && <i className="dot" style={{ insetInlineStart: x(granted) }} />}
                </span>
                <span className="n">
                  <span><small>Asked{total ? ', total' : ''}</small> {asked.toFixed(2)}%</span>
                  {granted ? <span className="yes"><small>Granted</small> <b>{granted.toFixed(2)}%</b></span> : <span><small>Granted</small> none</span>}
                </span>
              </button>
            )
          })}
        </figure>
      ))}
      <div className="axis" aria-hidden="true"><span /><span><small>{lo}%</small><small>{hi}%</small></span><span /></div>
    </div>
  )
}

function PjmTable({ pjm, start = false }: { pjm: NonNullable<RatesData['pjm']>; start?: boolean }) {
  const [all, setAll] = useState(start)
  const rows = all ? pjm.rows : pjm.rows.slice(0, 10)
  const max = pjm.rows[0].atrr
  return (
    <Mod title="What each PJM owner collects a year" note={<ExtLink href={pjm.url}>{pjm.title}</ExtLink>}>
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
        <small className="cur-note">Annual transmission revenue requirement, {moneyShort(pjm.rows.reduce((a, r) => a + r.atrr, 0))} in all.</small>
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
  const [rate] = useState(() => {
    const d = handoff.rate
    delete handoff.rate
    return d
  })
  useArrive(asked && (asked === 'atrr' ? 'cur-atrr' : 'cur-rate-picked'), rate && 'cur-tf')
  const [chosen, setTab] = useState<Tab | ''>('')
  const [region, setRegion] = useState(() => {
    const r = handoff.region ?? ''
    delete handoff.region
    return asked === 'atrr' ? 'PJM' : r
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
  // until a list is picked, the first that has something in it
  const tab: Tab = chosen || (['open', 'decided', 'update'] as const).find((t) => match.some((c) => inTab(c, t))) || 'open'
  const rows = match.filter((c) => inTab(c, tab)).sort((a, b) => (tab === 'decided' ? (b.by?.d ?? b.filed).localeCompare(a.by?.d ?? a.filed) : b.filed.localeCompare(a.filed)))
  const n = (t: Tab) => match.filter((c) => inTab(c, t)).length
  const here = region ? rates.cases.filter((c) => c.region === region) : rates.cases
  const where = region ? `in ${regionName(region)}` : 'anywhere'
  const pick = (d: string) => {
    setFocus(d)
    requestAnimationFrame(() => document.getElementById('cur-rate-picked')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  return (
    <>
      <div className="chips cur-tf-regions" role="tablist" aria-label="Region">
        {['', ...AREAS].map((r) => (
          <button key={r} role="tab" aria-selected={region === r} className={region === r ? 'chip on' : 'chip'} onClick={() => { setRegion(r); setLimit(20); setFocus('') }}>{r ? regionName(r) : 'All regions'}</button>
        ))}
      </div>
      <div id="cur-tf" className="cur-sec"><Tariffs key={region} region={region} start={rate} pick={(r) => { setRegion(r); setLimit(20) }} /></div>
      <Mod title={region ? `Returns on equity in ${regionName(region)}` : 'Returns on equity'} note="Base return each utility asked for beside what FERC granted, for cases active in the past year">
        <RoeBoard cases={here} where={where} pick={pick} />
        <p className="cur-note">Adders for joining a market come on top. After a hearing is ordered a utility can often charge what it asked for, and refund the difference if FERC settles on less.</p>
      </Mod>
      <Mod title={region ? `Rate cases in ${regionName(region)}` : 'Transmission formula rate cases'} note={`${plural(new Set(here.map((c) => c.utility)).size, 'utilit').replace(/utilits$/, 'utilities').replace(/utilit$/, 'utility')} with a filing since ${dayText(rates.from)}, from FERC’s eLibrary · checked ${ago(rates.updatedAt)} ago`}>
        <div className="cur-row">
          <input className="cur-search" type="search" value={q} onChange={(e) => { setQ(e.target.value); setLimit(20) }} placeholder="Utility, docket or topic" aria-label="Search rate cases" />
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
      {region === 'PJM' && rates.pjm && <div id="cur-atrr" className="cur-sec"><PjmTable pjm={rates.pjm} start={asked === 'atrr'} /></div>}
      <p className="cur-note">
        Figures in the cases come only from a sentence that states them, in the filing’s cover letter, FERC’s order or the settlement; open a case to read it. Many annual updates put their numbers in attached spreadsheets, so those show the filing without a figure. Annual updates are filed for information and FERC does not normally rule on them.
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
