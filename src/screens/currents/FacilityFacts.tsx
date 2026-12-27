// The deeper facts on a facility's card: a plant's units, capacity credit and output; a line's age, wire and
// towers; the work finished on it and still planned. Every figure is read from a published file and says which. What no source gives is left out, not guessed.
import { useEffect, useMemo, useState } from 'react'
import { isoById, type Fuel } from '../../data/currents'
import { loadDetails, type Atlas, type Details, type Facility, type Line, type LngLat, type Plant } from '../../data/currents-atlas'
import { fuelInfo } from '../../data/currents-grid'
import { pjmClasses, type ClassRatings, type LineAsset, type Unit } from '../../data/currents-units'
import type { PlacedProject } from '../../data/planning'
import { TX_STATUS } from '../../data/planning'
import { useBuilt, useFleet, useMapFacts, useProjects } from '../../data/planning-state'
import { useApp } from '../../state'
import { ExtLink } from '../register/parts'
import { fmtClock, Folded } from './parts'
import { dayText, facts as projectFacts, money, regionName } from './planning-parts'

export type Rows = [string, string][]
export function Facts({ rows }: { rows: Rows }) {
  if (!rows.length) return null
  return (
    <dl>
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}
const mw = (n: number) => `${n >= 100 ? Math.round(n).toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 1 })} MW`
const sum = (l: (number | undefined)[]) => l.reduce((a: number, x) => a + (x ?? 0), 0)
const monthText = (m: string) => (m.length === 7 ? dayText(m) : m)

// ---------- what the map itself has on record ----------
let kept: Details | null = null
export function useDetails() {
  const [d, setD] = useState(kept)
  useEffect(() => {
    let alive = true
    loadDetails().then((x) => {
      kept = x
      if (alive) setD(x)
    }, () => {})
    return () => {
      alive = false
    }
  }, [])
  return d
}
const BUNDLE: Record<string, string> = { single: 'One wire per phase', double: 'Two wires per phase', triple: 'Three wires per phase', quad: 'Four wires per phase' }
export function lineRows(d: Details | null, f: Line): Rows {
  const x = d?.lines[f.osm]
  if (!x) return []
  return [
    ...(x.since ? [['In service since', `${x.since.replace('-', ' to ')}${x.part ? ` (dated on ${x.part}% of its length)` : ''}`] as [string, string]] : []),
    ...(x.owner && x.owner !== f.owner ? [['Owner', x.owner] as [string, string]] : []),
    ...(x.operators ? [['Run by', x.operators.join(', ')] as [string, string]] : []),
    ...(x.dc ? [['Current', 'Direct (DC)'] as [string, string]] : []),
    ...(x.conductor ? [['Conductor', x.conductor] as [string, string]] : []),
    ...(x.bundle && BUNDLE[x.bundle] ? [['Bundle', BUNDLE[x.bundle]] as [string, string]] : []),
    ...(x.cables && /^\d+$/.test(x.cables) ? [['Conductors carried', x.cables] as [string, string]] : []),
    ...(x.under ? [['Underground', `${x.under}% of its length`] as [string, string]] : []),
    ...(x.alt ? [['Also called', x.alt] as [string, string]] : []),
    ...(x.system ? [['Belongs to', x.system.replace(';', ' and ')] as [string, string]] : []),
  ]
}
export function subRows(d: Details | null, osm: string): Rows {
  const x = d?.subs[osm]
  if (!x) return []
  return [
    ...(x.since ? [['In service since', x.since] as [string, string]] : []),
    ...(x.place ? [['Town', x.place] as [string, string]] : []),
    ...(x.ref ? [['Station number', x.ref] as [string, string]] : []),
    ...(x.rating ? [['Rating', x.rating] as [string, string]] : []),
    ...(x.indoor ? [['Built', 'Indoors'] as [string, string]] : []),
    ...(x.gas ? [['Insulation', 'Gas insulated'] as [string, string]] : []),
  ]
}

// ---------- New England's own list ----------
const assetRows = (a: LineAsset): Rows => {
  const age = a.since ? new Date().getFullYear() - Number(a.since) : undefined
  return ([
    ['Between', `${a.from} and ${a.to}`],
    ['Owner', a.owner],
    ['Circuit length', a.miles ? `${a.miles} miles` : ''],
    ['Oldest part in service', a.since ? `${a.since}${age ? ` (${age} years)` : ''}` : ''],
    ['Conductor', a.conductor ?? ''],
    ['Runs', a.under === 'UG' ? `Underground${a.cable ? `, ${a.cable}` : ''}` : a.under === 'OH/UG' ? `Overhead and underground${a.cable ? `, ${a.cable}` : ''}` : 'Overhead'],
    ['Structures', [a.structures ? a.structures.toLocaleString() : '', a.structure, a.material].filter(Boolean).join(', ')],
    ['Original structures left', a.original && /^\d+(\.\d+)?$/.test(a.original) ? `${a.original}%` : ''],
    ['Last full inspection', a.inspected ?? ''],
    ['Next one planned', a.next ?? ''],
  ] as Rows).filter(([, v]) => v)
}
function LineAssets({ f }: { f: Line }) {
  const { data } = useMapFacts()
  const list = data?.lines[f.osm]
  if (!list?.length) return null
  const src = data!.sources.ptf
  return (
    <section>
      <h3>From its owner’s asset list</h3>
      {list.slice(0, 4).map((a) => (
        <div key={`${a.no}${a.from}`} className="cur-asset">
          {list.length > 1 && <h4>Line {a.no}, {a.from} part</h4>}
          <Facts rows={assetRows(a)} />
        </div>
      ))}
      {src && <p className="cur-note"><ExtLink href={src.url}>{src.title}</ExtLink>, posted {dayText(src.asOf)}.</p>}
    </section>
  )
}
function Transformers({ osm }: { osm: string }) {
  const { data } = useMapFacts()
  const list = data?.transformers[osm]
  if (!list?.length) return null
  return (
    <section>
      <h3>Transformers ({list.length})</h3>
      <ul className="cur-work">
        {list.map((t) => (
          <li key={t.id}>
            <b>{t.id}, {t.kv} kV</b>
            <small>{[t.since ? `in service ${t.since}` : '', t.made && t.made !== t.since ? `made ${t.made}` : '', t.inspected ? `last taken offline for inspection ${t.inspected}` : '', t.owner].filter(Boolean).join(' · ')}</small>
          </li>
        ))}
      </ul>
      {data!.sources.ptf && <p className="cur-note"><ExtLink href={data!.sources.ptf.url}>{data!.sources.ptf.title}</ExtLink>, posted {dayText(data!.sources.ptf.asOf)}.</p>}
    </section>
  )
}

// ---------- work finished and work to come ----------
const spot = (p: LngLat | [number, number]) => `${p[0].toFixed(4)},${p[1].toFixed(4)}`
/** Whether something placed at these spots belongs to this facility: both of a line's ends, or the substation itself. */
const belongs = (at: string[], ends: string[], line: boolean) => (line ? ends.length > 1 && at.length > 1 && at.every((x) => ends.includes(x)) : at.includes(ends[0]))
function Work({ atlas, f }: { atlas: Atlas; f: Facility }) {
  const { data: built } = useBuilt()
  const { data: projects } = useProjects()
  const ends = useMemo(() => (f.kind === 'line' ? f.ends.map((e) => spot(atlas.subs[e].at)) : f.kind === 'sub' ? [spot(f.at)] : []), [atlas, f])
  const done = useMemo(() => {
    if (!ends.length) return []
    return Object.values(built?.lists ?? {}).flatMap((l) => l.rows.flatMap(([id, name, owner, on, kv, cost, at]) => {
      const pts = Array.from({ length: at.length / 2 }, (_, i) => spot([at[i * 2], at[i * 2 + 1]]))
      return belongs(pts, ends, f.kind === 'line') && (f.kind !== 'line' || !kv || !f.kv.length || f.kv.includes(kv)) ? [{ id, name, owner, on, cost, region: l.region }] : []
    })).sort((a, b) => b.on.localeCompare(a.on))
  }, [built, ends, f])
  const next = useMemo(() => (ends.length ? (projects?.list ?? []).filter((p) => p.at && belongs(p.at.map(spot), ends, f.kind === 'line') && (f.kind !== 'line' || !p.kv || !f.kv.length || f.kv.includes(p.kv))) : []), [projects, ends, f])
  const where = f.kind === 'line' ? 'between its two ends' : 'here'
  return (
    <>
      {next.length > 0 && (
        <section>
          <h3>Work planned {where} ({next.length})</h3>
          <Folded items={next} first={3} what="planned projects">
            {(shown: PlacedProject[]) => (
              <ul className="cur-work">
                {shown.map((p) => (
                  <li key={`${p.region}${p.id}`}>
                    <b>{p.name}</b>
                    <small>{[TX_STATUS[p.status], projectFacts(p), p.owner, `${regionName(p.region)} ${p.id}`].filter(Boolean).join(' · ')}</small>
                  </li>
                ))}
              </ul>
            )}
          </Folded>
        </section>
      )}
      {done.length > 0 && (
        <section>
          <h3>Work finished {where} ({done.length})</h3>
          <Folded items={done} first={3} what="finished projects">
            {(shown: typeof done) => (
              <ul className="cur-work">
                {shown.map((p) => (
                  <li key={`${p.region}${p.id}`}>
                    <b>{p.name}</b>
                    <small>{[`in service ${dayText(p.on)}`, p.cost ? money(p.cost) : '', p.owner, `${regionName(p.region)} ${p.id}`].filter(Boolean).join(' · ')}</small>
                  </li>
                ))}
              </ul>
            )}
          </Folded>
          <p className="cur-note">From the operators’ project lists, placed by the stations they name. These are upgrades: the {f.kind === 'line' ? 'line' : 'substation'} itself may be older.</p>
        </section>
      )}
    </>
  )
}

// ---------- a plant ----------
/** The ratings for the delivery year now running (June to May), and the furthest year published after it. */
function ratingsFor(list: ClassRatings[]) {
  const d = new Date()
  const start = d.getMonth() >= 5 ? d.getFullYear() : d.getFullYear() - 1
  const year = `${start}/${start + 1}`
  return { now: list.find((r) => r.year === year), later: list.filter((r) => r.year > year).at(-1) }
}
/** Summer capability times the class rate, unit by unit: a low and a high where the class is not certain. */
function classCredit(units: Unit[], r: ClassRatings) {
  let [low, high, rated, all] = [0, 0, 0, 0]
  for (const u of units) {
    const cap = u.summer ?? u.nameplate
    all += cap
    const rates = pjmClasses(u).flatMap((c) => (r.rates[c] === undefined ? [] : [r.rates[c]]))
    if (!rates.length) continue
    rated += cap
    low += (cap * Math.min(...rates)) / 100
    high += (cap * Math.max(...rates)) / 100
  }
  return all && rated > all * 0.95 ? { low, high, cap: all } : null
}
const span = (a: number, b: number) => (Math.round(a) === Math.round(b) ? mw(a) : `${Math.round(a).toLocaleString()} to ${mw(b)}`)

function Output({ months, cap }: { months: Record<string, number>; cap: number }) {
  const list = Object.entries(months).sort((a, b) => a[0].localeCompare(b[0]))
  const top = Math.max(...list.map(([, v]) => v), 1)
  const total = sum(list.map(([, v]) => v))
  const hours = sum(list.map(([m]) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate() * 24))
  const share = cap > 0 ? (total / (cap * hours)) * 100 : NaN
  const gwh = (v: number) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(2)} TWh` : `${(v / 1e3).toLocaleString(undefined, { maximumFractionDigits: Math.abs(v) < 1e4 ? 1 : 0 })} GWh`)
  return (
    <>
      <p className="cur-fac-out">
        <b>{gwh(total)}</b> {total < 0 ? 'net over' : 'made in'} {list.length} months, {monthText(list[0][0])} to {monthText(list.at(-1)![0])}
        {total < 0 ? '. Storage takes in more than it gives back.' : ''}
        {share >= 0 && share <= 110 ? <>, or <b>{Math.round(share)}%</b> of running flat out</> : null}
      </p>
      {total > 0 && <div className="cur-outbars" role="img" aria-label={list.map(([m, v]) => `${monthText(m)} ${gwh(v)}`).join(', ')}>
        {list.map(([m, v]) => (
          <span key={m} title={`${monthText(m)}: ${gwh(v)}`}>
            <i style={{ height: `${Math.max(2, (Math.max(0, v) / top) * 100)}%` }} />
            <small>{'JFMAMJJASOND'[+m.slice(5) - 1]}</small>
          </span>
        ))}
      </div>}
    </>
  )
}
const UnitList = ({ units, when }: { units: Unit[]; when: (u: Unit) => string }) => (
  <Folded items={units} first={5} what="units">
    {(shown: Unit[]) => (
      <ul className="cur-units">
        {shown.map((u) => (
          <li key={u.id}>
            <b>{u.id}</b>
            <span>
              {u.tech}
              <small>{when(u)}</small>
            </span>
            <em>
              {mw(u.summer ?? u.nameplate)}
              {u.mwh ? <small>{u.mwh.toLocaleString()} MWh</small> : null}
            </em>
          </li>
        ))}
      </ul>
    )}
  </Folded>
)
const FUEL_OF: Record<string, Fuel | undefined> = { nuclear: 'nuclear', coal: 'coal', gas: 'gas', hydro: 'hydro', wind: 'wind', solar: 'solar' }

export function PlantFacts({ f }: { f: Plant }) {
  const { cur } = useApp()
  const { data: fleet } = useFleet()
  const { data: facts } = useMapFacts()
  const p = fleet?.byId.get(f.eia)
  const credit = facts?.credits[f.eia || `osm:${f.osm}`]
  const pjm = (p?.ba || f.grid) === 'PJM'
  const rate = ratingsFor(facts?.elcc ?? [])
  const running = p?.running ?? []
  const cap = sum(running.map((u) => u.summer ?? u.nameplate))
  const est = pjm && rate.now ? classCredit(running, rate.now) : null
  const next = pjm && rate.later ? classCredit(running, rate.later) : null
  const month = new Date().getMonth()
  const iso = isoById(f.grid)
  const kind = FUEL_OF[f.fuel]
  const mix = iso && kind ? cur.isos[iso.id]?.mix?.rows.at(-1) : undefined
  const making = kind && mix?.[kind]
  const out = p && fleet?.output[p.id]
  const off = running.filter((u) => u.off)
  const years = running.map((u) => u.on.slice(0, 4)).filter(Boolean).sort()
  const src = facts?.sources
  return (
    <>
      {(running.length > 0 || credit) && (
        <section>
          <h3>Capacity</h3>
          <div className="cur-kpis">
            {running.length > 0 && <div><span>Nameplate</span><b>{mw(sum(running.map((u) => u.nameplate)))}</b><small>as built</small></div>}
            {running.some((u) => u.summer) && <div><span>Net summer (ICAP basis)</span><b>{mw(cap)}</b><small>what it can deliver in peak heat</small></div>}
            {running.some((u) => u.winter) && <div><span>Net winter</span><b>{mw(sum(running.map((u) => u.winter ?? u.summer ?? u.nameplate)))}</b><small>in the cold</small></div>}
            {running.some((u) => u.mwh) && <div><span>Storage</span><b>{sum(running.map((u) => u.mwh)).toLocaleString()} MWh</b><small>when full</small></div>}
            {est && <div><span>Accredited (UCAP), estimate</span><b>{span(est.low, est.high)}</b><small>{rate.now!.year} class rating, {Math.round((est.low / est.cap) * 100)}{Math.round(est.low) === Math.round(est.high) ? '' : ` to ${Math.round((est.high / est.cap) * 100)}`}%</small></div>}
            {credit?.months && <div><span>Counts toward adequacy</span><b>{mw(credit.months[month])}</b><small>net qualifying capacity, this month</small></div>}
            {credit?.summer !== undefined && <div><span>Claimed, summer</span><b>{mw(credit.summer)}</b><small>shown to ISO-NE</small></div>}
            {credit?.winter !== undefined && <div><span>Claimed, winter</span><b>{mw(credit.winter)}</b><small>shown to ISO-NE</small></div>}
          </div>
          {est && (
            <p className="cur-note">
              PJM does not publish a plant’s own UCAP. This applies its <ExtLink href={rate.now!.url}>published rating for the class</ExtLink> to the plant’s summer capability{Math.round(est.low) === Math.round(est.high) ? '' : '; the range is there because EIA’s list does not say whether a turbine can also burn oil, or whether panels track the sun'}.
              {next && rate.later ? ` At the ${rate.later.year} auction’s ratings it would be ${span(next.low, next.high)}.` : ''}
            </p>
          )}
          {pjm && !est && running.length > 0 && rate.now && <p className="cur-note">PJM rates plants like this one individually and does not publish the result, so no accredited figure is shown.</p>}
          {credit && (
            <p className="cur-note">
              {credit.iso === 'CAISO' ? <><ExtLink href={src?.nqc?.url ?? '#'}>California ISO’s list</ExtLink>{credit.months ? (Math.min(...credit.months) === Math.max(...credit.months) ? ', the same all year' : `: ${Math.min(...credit.months).toLocaleString()} to ${Math.max(...credit.months).toLocaleString()} MW through the year`) : ''}</> : <><ExtLink href={src?.scc?.url ?? '#'}>ISO New England’s monthly report</ExtLink>{src?.scc ? `, as of ${dayText(src.scc.asOf)}` : ''}. Claimed capability is not cut for outages the way UCAP is</>}. Listed there as {credit.names.slice(0, 5).join(', ')}{credit.names.length > 5 ? ` and ${credit.names.length - 5} more` : ''}.
            </p>
          )}
          {running.length > 0 && !pjm && !credit && <p className="cur-note">{iso ? `No open list of ${iso.short}’s accredited capacity could be matched to this plant.` : 'Outside the organized markets there is no accredited capacity figure to show.'}</p>}
        </section>
      )}
      {out && Object.keys(out).length > 1 && (
        <section>
          <h3>What it has made</h3>
          <Output months={out} cap={cap} />
          <p className="cur-note">{src?.eia923 ? <ExtLink href={src.eia923.url}>EIA Form 923</ExtLink> : 'EIA Form 923'}. Many smaller plants report once a year, so recent months can be missing.</p>
        </section>
      )}
      {typeof making === 'number' && making > 0 && mix && kind && (
        <p className="cur-fac-calm">All the {fuelInfo(kind).label.toLowerCase()} plants in {iso!.short} together are making {(making / 1000).toFixed(1)} GW, as of {fmtClock(mix.t)}.</p>
      )}
      {p && (
        <section>
          <h3>Who and where</h3>
          <Facts rows={([
            ['EIA lists it under', p.owner === f.owner ? '' : p.owner],
            ['County', p.county ? `${p.county}, ${p.state}` : ''],
            ['Kind of company', p.sector],
            ['Balancing authority', p.ba],
            ['First unit in service', years[0] === f.since ? '' : years[0] ?? ''],
            ['Newest unit', years.length > 1 && years.at(-1) !== years[0] ? years.at(-1)! : ''],
            ['Planned to retire', off.length ? [...new Set(off.map((u) => monthText(u.off!)))].join(', ') + (off.length < running.length ? ` (${off.length} of ${running.length} units)` : '') : ''],
          ] as Rows).filter(([, v]) => v)} />
        </section>
      )}
      {running.length > 0 && (
        <section>
          <h3>Units ({running.length})</h3>
          <UnitList units={[...running].sort((a, b) => b.nameplate - a.nameplate)} when={(u) => [u.on ? `since ${monthText(u.on)}` : '', /^operating$/i.test(u.status) ? '' : u.status.toLowerCase(), u.off ? `retires ${monthText(u.off)}` : ''].filter(Boolean).join(' · ')} />
        </section>
      )}
      {p && p.planned.length > 0 && (
        <section>
          <h3>Units coming ({p.planned.length})</h3>
          <UnitList units={p.planned} when={(u) => [u.on ? `due ${monthText(u.on)}` : '', u.status.toLowerCase()].filter(Boolean).join(' · ')} />
        </section>
      )}
      {p && p.retired.length > 0 && (
        <section>
          <h3>Units retired ({p.retired.length})</h3>
          <UnitList units={[...p.retired].sort((a, b) => (b.off ?? '').localeCompare(a.off ?? ''))} when={(u) => [u.on ? `ran from ${monthText(u.on)}` : '', u.off ? `to ${monthText(u.off)}` : ''].filter(Boolean).join(' ')} />
        </section>
      )}
      {p && fleet && <p className="cur-note">Units, owner and dates: <ExtLink href={fleet.url}>EIA’s generator inventory</ExtLink> for {monthText(fleet.month)}, plant {p.id}.</p>}
    </>
  )
}

/** Everything beyond the basics for one facility, in the order it is most likely wanted. */
export function FacilityFacts({ atlas, f }: { atlas: Atlas; f: Facility }) {
  if (f.kind === 'plant') return <PlantFacts f={f} />
  return (
    <>
      {f.kind === 'line' ? <LineAssets f={f} /> : <Transformers osm={f.osm} />}
      <Work atlas={atlas} f={f} />
    </>
  )
}
