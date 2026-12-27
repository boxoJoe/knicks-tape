// "What's in view": once the map is close enough, everything on file inside the window as one list, each row
// opening into the same facts its card carries. It follows the map as it moves. The list is offered by how
// much there is to read, not by a fixed zoom: a city block of substations and a county of prairie both fit.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ISOS } from '../../data/currents'
import { crosses, inBox, kvText, linesIn, milesApart, plain, shortName, type Atlas, type Box, type Facility, type Line, type LngLat, type Plant, type Sub } from '../../data/currents-atlas'
import { pricePoint } from '../../data/currents-grid'
import { TX_STATUS } from '../../data/planning'
import { useFleet, useProjects } from '../../data/planning-state'
import { useApp } from '../../state'
import { comingCard, fuelOfTech, mwOf } from './ComingPlants'
import { basicRows, Dot, FUEL_COLOR, gridName, HereNow, kindOf, kvColor, liveAt, sizeOf, titleOf, type LiveItem } from './Facility'
import { FacilityFacts, Facts, useDetails, type Rows } from './FacilityFacts'
import { fmtClock, fmtPrice, Folded } from './parts'
import { TX_COLOR } from './planning-parts'
import { cardOf } from './PlannedLayer'

export interface View { box: Box; /** miles across, the longer way */ miles: number }
/** Wider than this nothing is counted; within it the list opens once it holds no more than MOST. */
const WIDEST = 60
const MOST = 260
/** Closer than this it always opens, however dense the city. */
const ALWAYS = 12

export function viewOf(b: Box): View | null {
  const mid = (b[1] + b[3]) / 2
  const miles = Math.max(milesApart([b[0], mid], [b[2], mid]), milesApart([b[0], b[1]], [b[0], b[3]]))
  return miles <= WIDEST ? { box: b, miles } : null
}

export interface Found { plants: Plant[]; subs: Sub[]; lines: Line[]; total: number; loading: boolean; missing: boolean; crowded: boolean }
const NONE: Found = { plants: [], subs: [], lines: [], total: 0, loading: false, missing: false, crowded: false }
export function useInView(atlas: Atlas | null, view: View | null): Found {
  const [run, setRun] = useState<{ view: View; lines: Line[]; missing: boolean } | null>(null)
  useEffect(() => {
    if (!atlas || !view) return
    let alive = true
    linesIn(atlas, view.box).then((r) => alive && setRun({ view, ...r }))
    return () => {
      alive = false
    }
  }, [atlas, view])
  return useMemo(() => {
    if (!atlas || !view) return NONE
    const plants = atlas.plants.filter((p) => inBox(p.at, view.box)).sort((a, b) => b.mw - a.mw)
    const subs = atlas.subs.filter((s) => inBox(s.at, view.box)).sort((a, b) => (b.kv[0] ?? 0) - (a.kv[0] ?? 0) || a.name.localeCompare(b.name))
    const lines = [...(run?.lines ?? [])].sort((a, b) => (b.kv[0] ?? 0) - (a.kv[0] ?? 0) || b.miles - a.miles)
    const total = plants.length + subs.length + lines.length
    return { plants, subs, lines, total, loading: run?.view !== view, missing: !!run?.missing, crowded: total > MOST && view.miles > ALWAYS }
  }, [atlas, view, run])
}

const count = (n: number) => (n ? `${n} line${n > 1 ? 's' : ''}` : '')

type Tab = 'all' | 'plant' | 'sub' | 'line' | 'next' | 'now'
/** One row: a line to read, and a dropdown with what is on file. */
function Row({ mark, title, note, value, open, onToggle, children }: { mark: ReactNode; title: string; note: string; value?: string; open: boolean; onToggle: () => void; children: () => ReactNode }) {
  return (
    <li className={open ? 'on' : undefined}>
      <button className="cur-inrow" aria-expanded={open} onClick={onToggle}>
        {mark}
        <span>
          <b>{title}</b>
          <small>{note}</small>
        </span>
        {value && <em>{value}</em>}
        <i aria-hidden="true" />
      </button>
      {open && <div className="cur-fac cur-inmore">{children()}</div>}
    </li>
  )
}
const Mark = ({ color, line }: { color: string; line?: boolean }) => <i className={`cur-fd ${line ? 'line' : 'plant'}`} style={{ background: color }} aria-hidden="true" />

export function InView({ atlas, view, found, live, onOpen, onMark, onCloser, onClose }: { atlas: Atlas; view: View | null; found: Found; live: LiveItem[]; onOpen: (f: Facility) => void; onMark: (f: Facility | null) => void; onCloser: () => void; onClose: () => void }) {
  const { cur } = useApp()
  const details = useDetails()
  const { data: projects } = useProjects()
  const { data: fleet } = useFleet()
  const [tab, setTab] = useState<Tab>('all')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState('')
  const box = view?.box
  const now = useMemo(() => (box ? live.filter((x) => { const at = x.subs.map((n): LngLat => atlas.subs[n].at); return crosses(at, box) }) : []), [atlas, live, box])
  const lines = useMemo(() => (box ? (projects?.list ?? []).filter((p) => p.at && crosses(p.at as LngLat[], box)) : []), [projects, box])
  const coming = useMemo(() => (box ? (fleet?.plants ?? []).filter((p) => p.planned.length && inBox(p.at, box)).sort((a, b) => mwOf(b.planned) - mwOf(a.planned)) : []), [fleet, box])
  const prices = useMemo(() => (box ? ISOS.flatMap((i) => (cur.isos[i.id]?.prices ?? []).flatMap((p) => { const at = pricePoint(i.id, p); return at && Number.isFinite(p.rt) && inBox(at, box) ? [{ iso: i.id, p }] : [] })) : []), [cur, box])

  const head = (sub: ReactNode) => (
    <header className="cur-side-h">
      <h2>What’s in view</h2>
      <button className="cur-inview-x" onClick={onClose} aria-label="Close the list">×</button>
      <p>{sub}</p>
    </header>
  )
  if (!view || found.crowded)
    return (
      <>
        {head(view ? `${found.total.toLocaleString()} facilities across ${Math.round(view.miles)} miles are too many to read as a list.` : 'The map is too far out to list what is on it.')}
        <button className="reg-more" onClick={onCloser}>Zoom in</button>
      </>
    )

  const words = plain(q).split(' ').filter(Boolean)
  const has = (...s: string[]) => {
    const t = ` ${plain(s.join(' '))}`
    return words.every((w) => t.includes(` ${w}`))
  }
  const near = (f: Facility) => has(titleOf(f), f.owner, kindOf(f), ...('kv' in f ? f.kv.map(String) : []), ...(f.kind === 'line' ? [f.ref.join(' '), ...f.ends.map((e) => atlas.subs[e].name)] : []))
  const [plants, subs, wires] = [found.plants.filter(near), found.subs.filter(near), found.lines.filter(near)]
  const nowShown = now.filter((x) => has(x.name, x.note))
  const linesShown = lines.filter((p) => has(p.name, p.owner ?? '', ...(p.ends ?? [])))
  const comingShown = coming.filter((p) => has(p.name, p.owner, ...p.planned.map((u) => u.tech)))
  const mw = plants.reduce((n, p) => n + p.mw, 0)
  const byFuel = Object.entries(plants.reduce<Record<string, number>>((m, p) => { const k = p.fuel || 'other'; m[k] = (m[k] ?? 0) + p.mw; return m }, {})).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1])
  const tabs: [Tab, string, number][] = [['all', 'All', plants.length + subs.length + wires.length + nowShown.length + linesShown.length + comingShown.length], ['plant', 'Plants', plants.length], ['sub', 'Substations', subs.length], ['line', 'Lines', wires.length], ['next', 'Planned', linesShown.length + comingShown.length], ['now', 'Now', nowShown.length]]
  // a kind that the map has moved away from falls back to everything
  const at: Tab = tabs.some(([id, , n]) => id === tab && n) ? tab : 'all'
  const toggle = (key: string, f?: Facility) => {
    const next = open === key ? '' : key
    setOpen(next)
    onMark(next && f ? f : null)
  }
  const facility = (f: Facility) => {
    const key = `${f.kind}${f.osm}${f.i}`
    const far = f.kind === 'line' ? f.ends.map((e) => shortName(atlas.subs[e].name)) : []
    const note =
      f.kind === 'line' ? [kvText(f.kv), f.named && far.length ? far.join(far.length > 2 ? ', ' : ' to ') : '', f.owner].filter(Boolean).join(' · ')
      : f.kind === 'sub' ? [kvText(f.kv), count((atlas.linesAt.get(f.i) ?? []).length), f.owner].filter(Boolean).join(' · ')
      : [kindOf(f), f.owner].filter(Boolean).join(' · ')
    return (
      <Row key={key} mark={<Dot f={f} />} title={titleOf(f)} note={note} value={f.kind === 'line' ? `${f.miles.toLocaleString()} mi` : f.kind === 'plant' ? sizeOf(f) : undefined} open={open === key} onToggle={() => toggle(key, f)}>
        {() => (
          <>
            <HereNow list={liveAt(f, live)} />
            <Facts rows={basicRows(atlas, f, details)} />
            <FacilityFacts atlas={atlas} f={f} />
            <button className="reg-more" onClick={() => onOpen(f)}>Weather, prices and what it connects to</button>
          </>
        )}
      </Row>
    )
  }
  const plainRow = (key: string, mark: ReactNode, title: string, note: string, rows: Rows, value?: string) => (
    <Row key={key} mark={mark} title={title} note={note} value={value} open={open === key} onToggle={() => toggle(key)}>
      {() => <Facts rows={rows} />}
    </Row>
  )
  /** A kind of thing: first few in "All", the whole list on its own tab. */
  function group<T>(id: Tab, title: string, items: T[], what: string, row: (x: T) => ReactNode, aside = '') {
    if (!items.length || (at !== 'all' && at !== id)) return null
    return (
      <section key={title}>
        <h3>{title} <small>{[items.length.toLocaleString(), aside].filter(Boolean).join(' · ')}</small></h3>
        <Folded key={`${title}${at}`} items={items} first={at === 'all' ? 5 : 40} what={what}>
          {(shown: T[]) => <ul className="cur-inlist">{shown.map(row)}</ul>}
        </Folded>
      </section>
    )
  }
  return (
    <div className="cur-inview">
      {head(<>Across about {Math.max(1, Math.round(view.miles))} miles{found.loading ? ', reading the lines…' : '. It follows the map as you move.'}</>)}
      {byFuel.length > 0 && (
        <div className="cur-inmix">
          <div role="img" aria-label={`Plants in view by fuel: ${byFuel.map(([k, v]) => `${k} ${Math.round(v).toLocaleString()} MW`).join(', ')}`}>
            {byFuel.map(([k, v]) => <i key={k} style={{ flexGrow: v, background: FUEL_COLOR[k] ?? '#84cc16' }} />)}
          </div>
          <p>
            <b>{Math.round(mw).toLocaleString()} MW</b>
            {byFuel.slice(0, 4).map(([k, v]) => <span key={k}><i style={{ background: FUEL_COLOR[k] ?? '#84cc16' }} />{k.replace(/_/g, ' ')} {Math.round(v).toLocaleString()}</span>)}
          </p>
        </div>
      )}
      {prices.length > 0 && (
        <p className="cur-inprices">
          {prices.map(({ iso, p }) => <span key={`${iso}${p.label}`}><b>{fmtPrice(p.rt)}</b> {gridName(iso)} {p.label}{p.at ? `, ${fmtClock(p.at)}` : ''}</span>)}
        </p>
      )}
      <div className="cur-intools">
        <div className="chips sm" role="tablist" aria-label="Kind of facility">
          {tabs.filter(([id, , n]) => n || id === 'all').map(([id, label, n]) => (
            <button key={id} role="tab" aria-selected={at === id} className={at === id ? 'chip on' : 'chip'} onClick={() => setTab(id)}>{label} {n.toLocaleString()}</button>
          ))}
        </div>
        {(found.total > 12 || q) && <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Narrow by name, owner, fuel or kV" aria-label="Narrow the list" autoComplete="off" spellCheck={false} />}
      </div>
      {group('now', 'Happening now', nowShown, 'constraints and outages', (x) =>
        plainRow(`now${x.iso}${x.name}${x.value}${x.note}`, <Mark color={x.kind === 'c' ? '#ef4444' : '#f59e0b'} line />, x.name, x.kind === 'c' ? 'Binding constraint' : 'Transmission outage', [['What', x.note], [x.kind === 'c' ? 'Shadow price' : 'Equipment', x.value], ['Placed at', `${x.subs.map((n) => shortName(atlas.subs[n].name)).join(' and ')}${x.guess ? ' (read from a shortened station code)' : ''}`]].filter((r) => r[1]) as Rows, x.kind === 'c' ? x.value : undefined))}
      {group('plant', 'Plants', plants, 'plants', facility, mw >= 1 ? `${Math.round(mw).toLocaleString()} MW` : '')}
      {group('sub', 'Substations', subs, 'substations', facility)}
      {group('line', 'Lines', wires, 'lines', facility)}
      {group('next', 'Plants coming', comingShown, 'plants coming', (p) => {
        const c = comingCard(p, fleet!.month)
        const big = [...p.planned].sort((a, b) => b.nameplate - a.nameplate)[0]
        return plainRow(`coming${p.id}`, <Mark color={FUEL_COLOR[fuelOfTech(big.tech)] ?? '#84cc16'} />, c.title, big.tech, c.rows, `+${Math.round(mwOf(p.planned)).toLocaleString()} MW`)
      })}
      {group('next', 'Transmission planned', linesShown, 'planned projects', (p) => {
        const c = cardOf([p])
        return plainRow(`tx${p.region}${p.id}${p.name}`, <Mark color={p.kv ? kvColor(p.kv) : TX_COLOR[p.status]} line />, p.name, [TX_STATUS[p.status], p.owner].filter(Boolean).join(' · '), c.rows ?? [], p.kv ? `${p.kv} kV` : undefined)
      })}
      {words.length > 0 && tabs[0][2] === 0 && <p className="cur-note">Nothing in view matches that.</p>}
      {!words.length && tabs[0][2] === 0 && !found.loading && <p className="cur-note">Nothing on file here. Move the map or zoom out.</p>}
      {found.missing && <p className="cur-note">Some line routes did not load, so lines may be missing from this list.</p>}
      <p className="cur-note">Lists named substations, lines of 60 kV and up, and plants. The map also draws some unnamed equipment that nobody has recorded facts for. A line is listed when any part of it is in view; its miles are its whole length.</p>
    </div>
  )
}
