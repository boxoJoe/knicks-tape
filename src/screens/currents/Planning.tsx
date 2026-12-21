// Currents' planning desk: transmission planning regions, market and
// non-market, on one timeline of their Order No. 1920 compliance deadlines
// (FERC's published schedule), each region's filings and coverage, and the
// planning and interconnection news.
import { useMemo, useState } from 'react'
import { Block, Cols } from '../../components/Cols'
import { ORDER_1920_SCHEDULE_URL, PLANNING_REGIONS, type PlanningRegion } from '../../data/currents'
import type { Story } from '../../data/types'
import { useApp } from '../../state'
import { ago } from '../../lib/time'
import { ExtLink, Mod, outletOf, StoryList } from '../register/parts'
import { fmtDay, untilLabel, useCurrentsStories, useWidth } from './parts'

const day = (d: string) => new Date(`${d}T17:00:00Z`)

function Timeline({ pick, value }: { pick: (id: string) => void; value: string }) {
  const dates = PLANNING_REGIONS.flatMap((r) => [r.first, r.second].filter(Boolean) as string[]).map((d) => day(d).getTime())
  const t0 = Math.min(...dates, Date.now()) - 30 * 864e5
  const t1 = Math.max(...dates) + 30 * 864e5
  const [box, boxW] = useWidth<HTMLElement>()
  const W = Math.max(300, boxW)
  const L = W < 480 ? 112 : 140
  const rowH = 26
  const x = (t: number) => L + ((t - t0) / (t1 - t0)) * (W - L - 10)
  const H = PLANNING_REGIONS.length * rowH + 30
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
        {PLANNING_REGIONS.map((r, i) => {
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

function RegionCard({ r, stories, open }: { r: PlanningRegion; stories: Story[]; open: (s: Story) => void }) {
  const { cur } = useApp()
  const news = stories.filter((s) => r.words.test(`${s.title} ${s.dek ?? ''}`) && (s.tags.includes('transmission') || s.tags.includes('planning'))).slice(0, 4)
  const filings = cur.filings.filter((f) => r.words.test(`${f.applicant} ${f.description}`) && /transmission|planning|order (no\. )?1920|compliance|interconnection/i.test(f.description)).slice(0, 4)
  const next = [r.first, r.second].filter((d): d is string => !!d && day(d).getTime() > Date.now()).sort()[0]
  return (
    <article className={`cur-region ${r.market ? 'mkt' : 'nm'}`} id={`region-${r.id}`}>
      <header>
        <strong>{r.name}</strong>
        <i className="cur-tag">{r.market ? 'RTO/ISO' : 'Non-market'}</i>
        <ExtLink href={r.site} className="reg-more">
          Planning site
        </ExtLink>
      </header>
      <p>{r.area}</p>
      <dl className="cur-dl">
        <div>
          <dt>First Order 1920 filing</dt>
          <dd>{r.first ? fmtDay(`${r.first}T17:00:00Z`, { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}</dd>
        </div>
        <div>
          <dt>Second filing</dt>
          <dd>{r.secondNote ?? (r.second ? fmtDay(`${r.second}T17:00:00Z`, { month: 'short', day: 'numeric', year: 'numeric' }) : '—')}</dd>
        </div>
        {next && (
          <div>
            <dt>Next</dt>
            <dd className="due">{untilLabel(`${next}T17:00:00Z`)}</dd>
          </div>
        )}
      </dl>
      {(filings.length > 0 || news.length > 0) && (
        <ul className="cur-mini">
          {filings.map((f) => (
            <li key={f.accession ?? f.docket}>
              <small>{f.filed ? fmtDay(f.filed, { month: 'short', day: 'numeric' }) : ''} · {f.docket}</small> {f.applicant}: {f.description}
            </li>
          ))}
          {news.map((s) => (
            <li key={s.id}>
              <small>{ago(s.publishedAt)} · {outletOf(s)}</small>{' '}
              <button className="cur-linkbtn" onClick={() => open(s)}>
                {s.title}
              </button>
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}

export function Planning({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const stories = useCurrentsStories()
  const [sel, setSel] = useState('')
  const [kind, setKind] = useState<'all' | 'nm' | 'mkt'>('all')
  const regions = PLANNING_REGIONS.filter((r) => kind === 'all' || (kind === 'nm' ? !r.market : r.market))
  const news = useMemo(() => stories.filter((s) => s.tags.includes('planning') || s.tags.includes('transmission')), [stories])
  return (
    <div className="screen cur-planning">
      <Mod title="Transmission planning regions" note="Order No. 1920 compliance deadlines, FERC’s published schedule">
        <Timeline
          value={sel}
          pick={(id) => {
            setSel(id)
            document.getElementById(`region-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }}
        />
      </Mod>
      <div className="chips sm">
        {([['all', 'All regions'], ['nm', 'Non-market regions'], ['mkt', 'RTOs & ISOs']] as const).map(([id, l]) => (
          <button key={id} className={kind === id ? 'chip on' : 'chip'} onClick={() => setKind(id)}>
            {l}
          </button>
        ))}
      </div>
      <Cols min={270} max={3} className="cur-regions rowgap">
        {regions.map((r) => (
          <Block key={r.id} w={3}>
            <RegionCard r={r} stories={stories} open={open} />
          </Block>
        ))}
      </Cols>
      <p className="cur-note">ERCOT plans under Texas rules, outside FERC’s Order No. 1920. Dates are FERC’s schedule as of its last update; extensions are granted from time to time, so check the docket.</p>
      <Mod title="Planning and interconnection news">
        <StoryList stories={news} open={open} activeId={activeId} limit={40} />
      </Mod>
    </div>
  )
}
