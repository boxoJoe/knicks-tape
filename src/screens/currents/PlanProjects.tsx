// Every planned, proposed and under construction transmission project the operators
// publish: how much, where and by when, with a list to search and a way to the map.
import { useMemo, useState } from 'react'
import { TX_STATUS, type PlacedProject, type PlanningData, type TxStatus } from '../../data/planning'
import { handoff, useProjects } from '../../data/planning-state'
import { ago } from '../../lib/time'
import { ExtLink, Mod } from '../register/parts'
import { useArrive } from './arrive'
import { dayText, facts, money, moneyShort, regionName, TX_COLOR, TX_ORDER, TxPill } from './planning-parts'

type Measure = 'n' | 'cost'
type Sort = 'cost' | 'due' | 'kv'
const SHOW = 30
const count = (n: number) => n.toLocaleString()

interface Bar { key: string; label: string; parts: Record<TxStatus, number>; total: number }
function tally(list: PlacedProject[], key: (p: PlacedProject) => string | undefined, m: Measure): Bar[] {
  const by = new Map<string, Bar>()
  for (const p of list) {
    const k = key(p)
    const v = m === 'n' ? 1 : p.cost ?? 0
    if (!k || !v) continue
    let b = by.get(k)
    if (!b) by.set(k, (b = { key: k, label: k, parts: { building: 0, planned: 0, proposed: 0, concept: 0 }, total: 0 }))
    b.parts[p.status] += v
    b.total += v
  }
  return [...by.values()]
}

export function PlanProjects({ planning, go }: { planning: PlanningData; go: (r: string) => void }) {
  const { data, failed } = useProjects()
  const [region, setRegion] = useState(() => {
    const r = handoff.region ?? ''
    delete handoff.region
    return r
  })
  const [status, setStatus] = useState<TxStatus | ''>('')
  const [kv, setKv] = useState(0)
  const [year, setYear] = useState('')
  const [q, setQ] = useState(() => {
    const f = handoff.find ?? ''
    delete handoff.find
    return f
  })
  const [found] = useState(q)
  useArrive(found && 'cur-tx-list')
  const [sort, setSort] = useState<Sort>('cost')
  const [measure, setMeasure] = useState<Measure>('n')
  const [limit, setLimit] = useState(SHOW)
  const list = data?.list
  const thisYear = new Date().getFullYear()
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const base = useMemo(
    () => (list ?? []).filter((p) => (!status || p.status === status) && (!kv || (p.kv ?? 0) >= kv) && words.every((w) => `${p.name} ${p.group ?? ''} ${p.owner ?? ''} ${p.ends?.join(' ') ?? ''} ${p.states.join(' ')} ${p.id} ${p.place ?? ''}`.toLowerCase().includes(w))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [list, status, kv, q],
  )
  const inRegion = useMemo(() => base.filter((p) => !region || p.region === region), [base, region])
  const shown = useMemo(() => {
    const l = inRegion.filter((p) => !year || p.due?.slice(0, 4) === year)
    const today = new Date().toISOString().slice(0, 10)
    return l.sort((a, b) => (sort === 'cost' ? (b.cost ?? -1) - (a.cost ?? -1) || (b.kv ?? 0) - (a.kv ?? 0) : sort === 'kv' ? (b.kv ?? 0) - (a.kv ?? 0) || (b.cost ?? 0) - (a.cost ?? 0) : Number((a.due ?? '9') < today) - Number((b.due ?? '9') < today) || (a.due ?? '9999').localeCompare(b.due ?? '9999')))
  }, [inRegion, year, sort])
  if (!list) return <p className="empty">{failed ? 'The project lists did not load. Try again in a moment.' : 'Loading the project lists…'}</p>

  const regions = tally(base, (p) => p.region, measure).sort((a, b) => b.total - a.total)
  const years = tally(inRegion, (p) => p.due?.slice(0, 4), measure).filter((b) => +b.key >= thisYear && +b.key <= thisYear + 9).sort((a, b) => a.key.localeCompare(b.key))
  const late = inRegion.filter((p) => p.due && p.due < new Date().toISOString().slice(0, p.due.length)).length
  const costed = inRegion.filter((p) => p.cost)
  const total = costed.reduce((a, p) => a + p.cost!, 0)
  const fmt = (v: number) => (measure === 'n' ? count(v) : moneyShort(v))
  const reset = () => setLimit(SHOW)
  const pick = (p: PlacedProject) => {
    handoff.project = p
    go('cur-map')
  }
  const byStatus = TX_ORDER.map((s) => ({ s, n: inRegion.filter((p) => p.status === s).length })).filter((x) => x.n)
  return (
    <>
      <Mod
        title="Planned transmission"
        note={`${count(list.length)} projects from the operators’ own lists · read ${ago(data.at)} ago`}
        action={
          <button className="reg-more" onClick={() => { if (region) handoff.region = region; go('cur-map') }}>
            See them on the map
          </button>
        }
      >
        <div className="cur-row">
          <input className="cur-search" type="search" value={q} onChange={(e) => { setQ(e.target.value); reset() }} placeholder="Line, substation, owner or state" aria-label="Search projects" />
          <label className="cur-pick">
            <span>Region</span>
            <select value={region} onChange={(e) => { setRegion(e.target.value); setYear(''); reset() }}>
              <option value="">All regions</option>
              {[...new Set(list.map((p) => p.region))].map((r) => <option key={r} value={r}>{regionName(r)}</option>)}
            </select>
          </label>
          <label className="cur-pick">
            <span>Voltage</span>
            <select value={kv} onChange={(e) => { setKv(+e.target.value); reset() }}>
              <option value={0}>Any</option>
              {[115, 230, 345, 500, 765].map((v) => <option key={v} value={v}>{v} kV{v < 765 ? ' and up' : ''}</option>)}
            </select>
          </label>
        </div>
        <div className="cur-tx-stats" role="group" aria-label="Filter by status">
          {byStatus.map(({ s, n }) => (
            <button key={s} aria-pressed={status === s} className={status === s ? 'on' : undefined} onClick={() => { setStatus(status === s ? '' : s); reset() }}>
              <b>{count(n)}</b>
              <TxPill s={s} />
            </button>
          ))}
          {total > 0 && (
            <div>
              <b>{moneyShort(total)}</b>
              <small>published cost, {count(costed.length)} of {count(inRegion.length)} projects</small>
            </div>
          )}
        </div>
        <div className="pair cur-tx-charts">
          <figure className="cur-bars">
            <figcaption>
              <span>By region</span>
              <span className="chips sm">
                {([['n', 'Projects'], ['cost', 'Cost']] as const).map(([m, l]) => <button key={m} className={measure === m ? 'chip on' : 'chip'} onClick={() => setMeasure(m)}>{l}</button>)}
              </span>
            </figcaption>
            {regions.map((b) => (
              <button key={b.key} className={region === b.key ? 'on' : undefined} aria-pressed={region === b.key} onClick={() => { setRegion(region === b.key ? '' : b.key); setYear(''); reset() }} title={TX_ORDER.filter((s) => b.parts[s]).map((s) => `${TX_STATUS[s]}: ${fmt(b.parts[s])}`).join('\n')}>
                <span>{regionName(b.key)}</span>
                <span className="track">
                  <span className="fill" style={{ width: `${Math.max(1, (b.total / regions[0].total) * 100)}%` }}>
                    {TX_ORDER.map((s) => b.parts[s] > 0 && <i key={s} style={{ flexGrow: b.parts[s], background: TX_COLOR[s] }} />)}
                  </span>
                </span>
                <b>{fmt(b.total)}</b>
              </button>
            ))}
            {measure === 'cost' && <p className="cur-note">Cost where the operator publishes it. ERCOT, CAISO and NYISO lists carry none.</p>}
          </figure>
          <figure className="cur-years">
            <figcaption><span>Due in service, by year{region ? `, ${regionName(region)}` : ''}</span></figcaption>
            <div className="plot">
              {years.map((b) => (
                <button key={b.key} className={year === b.key ? 'on' : undefined} aria-pressed={year === b.key} aria-label={`${b.key}: ${fmt(b.total)}`} onClick={() => { setYear(year === b.key ? '' : b.key); reset() }} title={TX_ORDER.filter((s) => b.parts[s]).map((s) => `${TX_STATUS[s]}: ${fmt(b.parts[s])}`).join('\n')}>
                  <b>{measure === 'n' && b.total >= 1000 ? `${(b.total / 1000).toFixed(1)}k` : fmt(b.total)}</b>
                  <span className="col" style={{ height: `${Math.max(2, (b.total / Math.max(...years.map((y) => y.total))) * 100)}%` }}>
                    {[...TX_ORDER].reverse().map((s) => b.parts[s] > 0 && <i key={s} style={{ flexGrow: b.parts[s], background: TX_COLOR[s] }} />)}
                  </span>
                  <span>’{b.key.slice(2)}</span>
                </button>
              ))}
            </div>
            {late > 0 && <p className="cur-note">{count(late)} more are past the date on their operator’s list and not marked finished.</p>}
          </figure>
        </div>
      </Mod>
      <div id="cur-tx-list" className="cur-sec">
      <Mod title={year ? `Due in ${year}` : 'Projects'} note={`${count(shown.length)} match`}>
        <div className="chips sm">
          {([['cost', 'Largest cost'], ['kv', 'Highest voltage'], ['due', 'Due soonest']] as [Sort, string][]).map(([s, l]) => (
            <button key={s} className={sort === s ? 'chip on' : 'chip'} onClick={() => { setSort(s); reset() }}>{l}</button>
          ))}
          {(region || status || kv > 0 || year || q) && <button className="chip" onClick={() => { setRegion(''); setStatus(''); setKv(0); setYear(''); setQ(''); reset() }}>Clear filters</button>}
        </div>
        {!shown.length ? (
          <p className="empty sm">No project matches.</p>
        ) : (
          <ul className="cur-txs">
            {shown.slice(0, limit).map((p, i) => (
              <li key={`${p.id} ${i}`}>
                <div className="hd">
                  <TxPill s={p.status} />
                  <small>{regionName(p.region)}{p.states.length ? ` · ${p.states.join(', ')}` : ''}{p.owner ? ` · ${p.owner}` : ''}</small>
                </div>
                <strong>{p.name}</strong>
                <span className="fx">{facts(p)}</span>
                <small>{[p.group, p.driver, p.progress, p.place && `${p.place} County`.replace(/County County/, 'County')].filter(Boolean).join(' · ')}</small>
                {p.at && <button className="cur-follow" onClick={() => pick(p)}>On the map</button>}
              </li>
            ))}
          </ul>
        )}
        {shown.length > limit && <button className="reg-more" onClick={() => setLimit(limit + 60)}>Show more ({count(shown.length - limit)} left)</button>}
      </Mod>
      </div>
      <Mod title="Where the lists come from">
        <ul className="cur-mini big">
          {[...planning.lists].sort((a, b) => b.published.localeCompare(a.published)).map((l) => (
            <li key={l.title}>
              <ExtLink href={l.url}>{l.title}</ExtLink>
              <br />
              <small>Edition of {dayText(l.published)}{l.done ? ` · ${count(l.done)} already in service left out` : ''}{l.cancelled ? ` · ${count(l.cancelled)} cancelled left out` : ''}</small>
            </li>
          ))}
        </ul>
        <p className="cur-note">
          Not here: MISO’s site turns away automatic reading, Florida and WestConnect publish no list that can be read, and SERTP marks its project pages as critical infrastructure information. PJM and SPP count each upgrade within a project separately. {total > 0 && `Costs are estimates as each owner last reported them, added up here to ${money(total)}.`}
        </p>
      </Mod>
    </>
  )
}
