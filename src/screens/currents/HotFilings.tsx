// Hot at FERC: the dockets drawing the most comments and protests, ranked from a
// count of the documents in eLibrary. Tap one for the newest documents in it.
import { useMemo, useState } from 'react'
import { baseDocket, docketUrl, isoById, RTO_APPLICANT } from '../../data/currents'
import { dayAdd, documentUrl, hotCount, type DocKind, type HotData, type HotDocket } from '../../data/currents-hot'
import { useApp } from '../../state'
import { ago } from '../../lib/time'
import { ExtLink, Mod } from '../register/parts'
import { fmtDay, isoColor, untilLabel } from './parts'

type Scope = 'electric' | 'rto' | 'rules' | 'gas' | 'hydro'
const SCOPES: [Scope, string][] = [['electric', 'All electric'], ['rto', 'RTO/ISO'], ['rules', 'Rules & complaints'], ['gas', 'Gas & pipelines'], ['hydro', 'Hydro']]
const inScope = (h: HotDocket, s: Scope) => (s === 'rto' ? !!h.iso : s === 'rules' ? /^(RM|AD|EL|PL)/.test(h.docket) : h.group === s)
const KIND: Record<DocKind, string> = { comment: 'Comment', protest: 'Protest', intervention: 'Intervention', answer: 'Answer', filing: 'Filing', issuance: 'FERC issuance' }
const SHOW = 6
const day = (d: string) => fmtDay(`${d}T17:00:00Z`, { month: 'short', day: 'numeric' })
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

/** Marks a docket that is drawing comments, wherever it is listed. */
export function HotBadge({ n }: { n: number }) {
  return n ? <i className="cur-hot-badge" title={`${n} comments and protests filed in the last week`}>Hot · {n}</i> : null
}

/** Comments and protests a day, oldest to newest. */
function DayBars({ h, days, to }: { h: HotDocket; days: number; to: string }) {
  const c = h.comments.slice(-days)
  const p = h.protests.slice(-days)
  const max = Math.max(4, ...c.map((v, i) => v + p[i]))
  const w = 100 / c.length
  return (
    <svg className="cur-hot-bars" viewBox="0 0 100 28" preserveAspectRatio="none" role="img" aria-label={`Comments and protests a day, ${day(dayAdd(to, 1 - c.length))} to ${day(to)}`}>
      {c.map((v, i) => {
        const hc = (v / max) * 27
        const hp = (p[i] / max) * 27
        return (
          <g key={i}>
            <title>{`${day(dayAdd(to, i + 1 - c.length))}: ${plural(v, 'comment')}, ${plural(p[i], 'protest')}`}</title>
            <rect x={i * w} y="0" width={w} height="28" fill="transparent" />
            <rect x={i * w + w * 0.12} y="27.4" width={w * 0.76} height="0.6" className="base" />
            <rect x={i * w + w * 0.12} y={28 - hc} width={w * 0.76} height={hc} className="c" />
            <rect x={i * w + w * 0.12} y={28 - hc - hp} width={w * 0.76} height={hp} className="p" />
          </g>
        )
      })}
    </svg>
  )
}

function Row({ h, rank, days, to, due }: { h: HotDocket; rank: number; days: number; to: string; due?: string }) {
  const { followedDockets, toggleDocket } = useApp()
  const [open, setOpen] = useState(false)
  const n = hotCount(h, days)
  const mine = followedDockets.includes(h.docket)
  const canFollow = !/^P-/.test(h.docket)
  return (
    <li className={open ? 'open' : undefined}>
      <button className="cur-hot-row" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="cur-hot-n">{rank}</span>
        <span className="tx">
          <span className="dk">
            <b>{h.docket}</b>
            {h.iso && <i className="cur-tag" style={{ background: isoColor(h.iso) }}>{isoById(h.iso)?.short}</i>}
            {due && <small className="due">Comments due {untilLabel(due)}</small>}
          </span>
          <strong>{h.who && !(h.iso && RTO_APPLICANT.some(([r]) => r.test(h.who!))) ? `${h.who}: ${h.title}` : (h.title ?? h.recent[0]?.text)}</strong>
          <small>
            {[n.comments && plural(n.comments, 'comment'), n.protests && plural(n.protests, 'protest'), n.interventions && plural(n.interventions, 'intervention')].filter(Boolean).join(' · ')}
            {n.before !== undefined && n.said > n.before && ` · up from ${n.before} ${days === 7 ? 'the week before' : `the ${days} days before`}`}
          </small>
        </span>
        <span className="vz">
          <b>{n.said}</b>
          <DayBars h={h} days={days} to={to} />
        </span>
      </button>
      {open && (
        <div className="cur-hot-open">
          <ul className="cur-mini">
            {h.recent.map((d) => (
              <li key={d.id}>
                <small>{day(d.date)} · {KIND[d.kind]}</small> <ExtLink href={documentUrl(d.id)}>{d.text.replace(/ under [A-Z]{1,2}\d{0,2}-\d+(, et al)?\.?$/, '')}</ExtLink>
              </li>
            ))}
          </ul>
          <div className="cur-row">
            {canFollow && (
              <button className={mine ? 'cur-follow on' : 'cur-follow'} onClick={() => toggleDocket(h.docket)} aria-pressed={mine}>
                {mine ? 'Following' : 'Follow'}
              </button>
            )}
            <ExtLink href={canFollow ? docketUrl(h.docket) : `https://elibrary.ferc.gov/eLibrary/docketsheet?docket_number=${h.docket}&sub_docket=All`} className="reg-more">Docket sheet</ExtLink>
          </div>
        </div>
      )}
    </li>
  )
}

export function HotFilings({ hot }: { hot: HotData }) {
  const { cur } = useApp()
  const [scope, setScope] = useState<Scope>('electric')
  const [days, setDays] = useState(7)
  const [all, setAll] = useState(false)
  const rows = useMemo(
    () =>
      hot.dockets
        .filter((h) => inScope(h, scope))
        .map((h) => ({ h, n: hotCount(h, days) }))
        .filter(({ n }) => n.said > 0)
        .sort((a, b) => b.n.said - a.n.said || b.n.interventions - a.n.interventions || a.h.docket.localeCompare(b.h.docket)),
    [hot, scope, days],
  )
  if (!hot.dockets.length) return null
  const held = hot.dockets[0].comments.length
  const now = new Date().toISOString()
  const due = (docket: string) => cur.filings.filter((f) => baseDocket(f.docket) === docket && f.comment && f.comment > now).map((f) => f.comment!).sort()[0]
  return (
    <Mod title="Hot right now" note={`Most comments and protests filed, counted from FERC’s eLibrary through ${day(hot.to)} · checked ${ago(hot.updatedAt)}`}>
      <div className="cur-row cur-hot-pick">
        <div className="chips sm">
          {SCOPES.filter(([id]) => hot.dockets.some((h) => inScope(h, id))).map(([id, l]) => (
            <button key={id} className={scope === id ? 'chip on' : 'chip'} onClick={() => setScope(id)}>
              {l}
            </button>
          ))}
        </div>
        <label className="cur-pick">
          Last
          <select value={days} onChange={(e) => setDays(+e.target.value)} aria-label="Count comments over">
            {[7, 14, 30].filter((d) => d <= held).map((d) => (
              <option key={d} value={d}>{d} days</option>
            ))}
          </select>
        </label>
      </div>
      {rows.length ? (
        <>
          <ol className="cur-hot">
            {(all ? rows : rows.slice(0, SHOW)).map(({ h }, i) => (
              <Row key={h.docket} h={h} rank={i + 1} days={days} to={hot.to} due={due(h.docket)} />
            ))}
          </ol>
          <p className="cur-note cur-hot-key"><i className="c" /> Comments <i className="p" /> Protests</p>
          {rows.length > SHOW && (
            <button className="cur-more-wide reg-more" onClick={() => setAll(!all)}>
              {all ? 'Show fewer' : `Show all ${rows.length}`}
            </button>
          )}
        </>
      ) : (
        <p className="empty sm">No comments or protests filed here in the last {days} days.</p>
      )}
    </Mod>
  )
}
