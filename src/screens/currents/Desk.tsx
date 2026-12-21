// The front page's wide layout, for the unfolded inner screen: one operator in depth beside the
// seven-grid board, and the same few readings for every grid side by side.
import { useState, type ReactNode } from 'react'
import { ISOS, isoById, type IsoId } from '../../data/currents'
import { leadReservePrice, priceColor, STRESS_COLOR } from '../../data/currents-grid'
import { ago } from '../../lib/time'
import { useApp } from '../../state'
import { StressBadge, useDiagnosis } from './Diagnosis'
import { useIsoSections } from './Grid'
import { fmtPrice, nowValue, StatusPill, valueAt } from './parts'

/** One operator's sections behind tabs, with charts sized for the larger screen. */
export function FocusPanel({ id, height, go }: { id: IsoId; height: number; go: (r: string) => void }) {
  const info = isoById(id)!
  const diag = useDiagnosis()
  const { s, sections } = useIsoSections(id, height)
  const [tab, setTab] = useState('load')
  const shown = sections.find((x) => x.key === tab) ?? sections[0]
  return (
    <section className="cur-focus" style={{ ['--iso' as string]: info.color }} aria-label={`${info.short} in depth`}>
      <header className="cur-focus-h">
        <h2>{info.name}</h2>
        <StressBadge score={diag[id].score} />
        <StatusPill s={s.status} />
        <small>{s.updatedAt ? `Updated ${ago(s.updatedAt)} ago` : 'Waiting for the first update'}</small>
        <button className="reg-more" onClick={() => go('cur-grid')}>Full grid page</button>
      </header>
      <nav className="cur-focus-tabs" role="tablist" aria-label={`${info.short} readings`}>
        {sections.map((x) => (
          <button key={x.key} role="tab" aria-selected={x === shown} className={x === shown ? 'on' : undefined} onClick={() => setTab(x.key)}>
            {x.label}
          </button>
        ))}
      </nav>
      <div className="cur-focus-body" role="tabpanel">{shown?.node}</div>
    </section>
  )
}

interface Bar {
  id: IsoId
  /** Bar length, 0 to 1. */
  frac: number
  /** Where a diverging bar starts, 0 to 1; bars grow from the left edge without it. */
  from?: number
  color: string
  text: string
  /** A thin marker on the same scale, such as the day-ahead price. */
  mark?: number
  split?: { frac: number; color: string }[]
}

function Bars({ title, note, rows, pick, onPick }: { title: string; note: ReactNode; rows: Bar[]; pick: IsoId; onPick: (id: IsoId) => void }) {
  return (
    <div className="cur-cmp">
      <h3>{title}</h3>
      <div className="cur-cmp-rows">
        {rows.map((r) => (
          <button key={r.id} className={r.id === pick ? 'on' : undefined} onClick={() => onPick(r.id)} aria-label={`${isoById(r.id)!.short}: ${r.text}`}>
            <b>{isoById(r.id)!.short}</b>
            <span className="cur-cmp-track">
              {r.split ? (
                r.split.map((p, n) => <i key={n} style={{ width: `${p.frac * 100}%`, background: p.color, position: 'static' }} />)
              ) : (
                <i style={{ left: `${(r.from ?? 0) * 100}%`, width: `${Math.max(0.01, r.frac) * 100}%`, background: r.color }} />
              )}
              {r.from !== undefined && <u style={{ left: '50%' }} />}
              {r.mark !== undefined && <u className="mark" style={{ left: `${Math.min(1, Math.max(0, r.mark)) * 100}%` }} />}
            </span>
            <em>{r.text}</em>
          </button>
        ))}
      </div>
      <small>{note}</small>
    </div>
  )
}

/** The same reading for every grid, one small chart per reading. Only readings two or more operators publish. */
export function Across({ pick, onPick }: { pick: IsoId; onPick: (id: IsoId) => void }) {
  const { cur } = useApp()
  const each = <T,>(f: (id: IsoId) => T | undefined) => ISOS.flatMap((i) => { const v = f(i.id); return v === undefined ? [] : [{ id: i.id, v }] })

  const prices = each((id) => {
    const p = cur.isos[id]?.prices.find((x) => Number.isFinite(x.rt))
    return p ? { rt: p.rt!, da: Number.isFinite(p.da) ? p.da! : undefined } : undefined
  })
  const pMax = Math.max(60, ...prices.flatMap((x) => [x.v.rt, x.v.da ?? 0]))

  const misses = each((id) => {
    const L = cur.isos[id]?.load
    const last = L?.actual.at(-1)
    const fc = last ? valueAt(L!.dayAhead.length ? L!.dayAhead : L!.latest, last.t) : undefined
    const load = nowValue(L?.actual)
    return load && fc ? ((load - fc) / fc) * 100 : undefined
  })
  const mMax = Math.max(5, ...misses.map((x) => Math.abs(x.v)))

  const reserve = each((id) => {
    const s = cur.isos[id]
    const r = leadReservePrice(s)
    return r && Number.isFinite(r.price) ? { price: r.price, product: r.product, da: !!s?.reservePrices?.dayAhead } : undefined
  })
  const rMax = Math.max(20, ...reserve.map((x) => x.v.price))

  const green = each((id) => {
    const m = cur.isos[id]?.mix?.rows.at(-1) as Record<string, unknown> | undefined
    if (!m) return undefined
    const total = Object.entries(m).reduce((a, [k, v]) => (k === 't' || typeof v !== 'number' ? a : a + Math.max(0, v)), 0)
    return total > 0 ? { wind: Math.max(0, Number(m.wind ?? 0)) / total, solar: Math.max(0, Number(m.solar ?? 0)) / total } : undefined
  })
  const gMax = Math.max(0.2, ...green.map((x) => x.v.wind + x.v.solar))

  const out = each((id) => {
    const s = cur.isos[id]
    const t = Math.max(0, ...(s?.outageTotals ?? []).map((x) => x.total))
    return t > 0 ? { mw: t } : undefined
  })
  const oMax = Math.max(1, ...out.map((x) => x.v.mw))

  const charts = [
    prices.length >= 2 && (
      <Bars key="p" title="Real-time price" pick={pick} onPick={onPick} note={<>$ per MWh at each grid’s lead hub. <u className="mark" /> day-ahead price for this hour.</>}
        rows={prices.map((x) => ({ id: x.id, frac: Math.max(0, x.v.rt) / pMax, color: priceColor(x.v.rt), text: fmtPrice(x.v.rt), mark: x.v.da === undefined ? undefined : Math.max(0, x.v.da) / pMax }))} />
    ),
    misses.length >= 2 && (
      <Bars key="m" title="Load against forecast" pick={pick} onPick={onPick} note="Load now, over or under what the operator forecast for this hour."
        rows={misses.map((x) => ({ id: x.id, from: x.v >= 0 ? 0.5 : 0.5 - (Math.abs(x.v) / mMax) * 0.5, frac: (Math.abs(x.v) / mMax) * 0.5, color: x.v >= 6 ? STRESS_COLOR[2] : x.v >= 0 ? '#22d3ee' : '#a78bfa', text: `${x.v >= 0 ? '+' : '−'}${Math.abs(x.v).toFixed(1)}%` }))} />
    ),
    reserve.length >= 2 && (
      <Bars key="r" title="Reserve price" pick={pick} onPick={onPick} note="$ per MW of spinning reserve (or the nearest product) for an hour. Near zero means reserves are plentiful."
        rows={reserve.map((x) => ({ id: x.id, frac: Math.max(0, x.v.price) / rMax, color: x.v.price >= 100 ? STRESS_COLOR[2] : '#34d399', text: `${fmtPrice(x.v.price)}${x.v.da ? ' DA' : ''}` }))} />
    ),
    green.length >= 2 && (
      <Bars key="g" title="Wind and solar share" pick={pick} onPick={onPick} note={<>Share of generation now. <i style={{ background: '#22d3ee' }} /> wind <i style={{ background: '#facc15' }} /> solar</>}
        rows={green.map((x) => ({ id: x.id, frac: 0, color: '', text: `${Math.round((x.v.wind + x.v.solar) * 100)}%`, split: [{ frac: x.v.wind / gMax, color: '#22d3ee' }, { frac: x.v.solar / gMax, color: '#facc15' }] }))} />
    ),
    out.length >= 2 && (
      <Bars key="o" title="Generation out" pick={pick} onPick={onPick} note="Capacity out of service, GW, as each operator reports it. Operators count outages differently, so compare a grid with its own past first."
        rows={out.map((x) => ({ id: x.id, frac: x.v.mw / oMax, color: '#94a3b8', text: `${(x.v.mw / 1000).toFixed(1)} GW` }))} />
    ),
  ].filter(Boolean)
  if (!charts.length) return null
  return (
    <section className="module reg-mod cur-across">
      <header className="reg-mod-h">
        <h2 className="h2">Side by side</h2>
        <small>The same reading on every grid · tap a row to open that grid above</small>
      </header>
      <div className="cur-across-grid">{charts}</div>
    </section>
  )
}
