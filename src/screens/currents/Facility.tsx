// The map's search box and the card behind every substation, line and plant on it: what the facility is,
// what is binding or out of service there now, the nearest price, the weather on it, what it connects to,
// and the stories and FERC filings that name it or its owner.
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { isoById, type IsoId } from '../../data/currents'
import { kvText, nearest, plain, searchAtlas, shortName, type Atlas, type Details, type Facility, type Kind, type Line, type LngLat, type Sub } from '../../data/currents-atlas'
import { priceColor, pricePoint, reactorSite } from '../../data/currents-grid'
import { usePersistent } from '../../lib/storage'
import { useApp } from '../../state'
import { ExtLink } from '../register/parts'
import { FacilityFacts, lineRows, subRows as subDetail, useDetails } from './FacilityFacts'
import { fmtClock, fmtDay, fmtPrice, TimeChart, trackSeries, useCurrentsStories } from './parts'

export const FUEL_COLOR: Record<string, string> = { nuclear: '#a78bfa', coal: '#78716c', gas: '#f97316', oil: '#f97316', hydro: '#3b82f6', wind: '#22d3ee', solar: '#facc15', battery: '#ec4899' }
export const kvColor = (v = 0) => (v >= 550 ? '#00a5b3' : v >= 310 ? '#B54EB2' : v >= 220 ? '#C73030' : v >= 132 ? '#B55D00' : v >= 52 ? '#8f7d0c' : '#64748b')
const SUB_TYPE: Record<string, string> = { t: 'Transmission substation', d: 'Distribution substation', g: 'Generation substation', i: 'Industrial substation', r: 'Railway substation', x: 'Overhead to underground transition', s: 'Switching station', c: 'Converter station', p: 'Compensation station' }
export const gridName = (id: string) => isoById(id)?.short ?? id

export const kindOf = (f: Facility) => (f.kind === 'sub' ? (SUB_TYPE[f.type] ?? 'Substation') : f.kind === 'line' ? (f.underground ? 'Underground line' : 'Transmission line') : `${f.fuel ? f.fuel[0].toUpperCase() + f.fuel.slice(1).replace(/_/g, ' ') : 'Power'} plant`)
export const titleOf = (f: Facility) => (f.kind === 'sub' ? shortName(f.name) : f.name)
export const sizeOf = (f: Facility) => (f.kind === 'plant' ? (f.mw >= 1 ? `${Math.round(f.mw).toLocaleString()} MW` : '') : kvText(f.kv))
export const Dot = ({ f }: { f: Facility }) => <i className={`cur-fd ${f.kind}`} style={{ background: f.kind === 'plant' ? (FUEL_COLOR[f.fuel] ?? '#84cc16') : kvColor(f.kv[0]) }} aria-hidden="true" />

const KINDS: { id: Kind | 'all'; label: string }[] = [{ id: 'all', label: 'All' }, { id: 'sub', label: 'Substations' }, { id: 'line', label: 'Lines' }, { id: 'plant', label: 'Plants' }]
interface Recent { kind: Kind; osm: string; name: string; state: string }

/** Finds a substation, line or plant by name; picking one hands it to the map. */
export function MapSearch({ atlas, failed, near, onPick }: { atlas: Atlas | null; failed: boolean; near: () => LngLat | undefined; onPick: (f: Facility) => void }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<Kind | 'all'>('all')
  const [limit, setLimit] = useState(12)
  const [at, setAt] = useState(-1)
  const [recent, setRecent] = usePersistent<Recent[]>('cur.mapRecent', [])
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const slow = useDeferredValue(q)
  const found = useMemo(() => (atlas && slow.trim() ? searchAtlas(atlas, slow, { kind: kind === 'all' ? undefined : kind, limit, near: near() }) : { hits: [], total: 0 }), [atlas, slow, kind, limit]) // eslint-disable-line react-hooks/exhaustive-deps
  const past = useMemo(() => {
    if (!atlas || !open || q.trim()) return []
    const list = { sub: atlas.subs, line: atlas.lines, plant: atlas.plants } as Record<Kind, Facility[]>
    return recent.flatMap((r) => list[r.kind].find((f) => f.osm === r.osm && f.name === r.name) ?? [])
  }, [atlas, open, q, recent])
  useEffect(() => {
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [])
  const list = q.trim() ? found.hits : past
  const choose = (f: Facility) => {
    setRecent((old) => [{ kind: f.kind, osm: f.osm, name: f.name, state: f.state }, ...old.filter((r) => r.osm !== f.osm || r.name !== f.name)].slice(0, 6))
    setOpen(false)
    input.current?.blur()
    onPick(f)
  }
  return (
    <div className="cur-find" ref={box} role="search">
      <input
        ref={input}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        role="combobox"
        aria-expanded={open}
        aria-controls="cur-find-list"
        aria-label="Find a substation, line or plant"
        placeholder="Find a substation, line or plant"
        value={q}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
          setAt(-1)
          setLimit(12)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setAt((n) => Math.max(0, Math.min(list.length - 1, n + (e.key === 'ArrowDown' ? 1 : -1))))
          } else if (e.key === 'Enter' && list.length) choose(list[Math.max(0, at)])
          else if (e.key === 'Escape') setOpen(false)
        }}
      />
      {open && (q.trim() || past.length > 0 || failed) && (
        <div className="cur-find-pop">
          {q.trim() && (
            <div className="cur-find-kinds" role="tablist" aria-label="Kind of facility">
              {KINDS.map((k) => (
                <button key={k.id} role="tab" aria-selected={kind === k.id} className={kind === k.id ? 'on' : undefined} onClick={() => setKind(k.id)}>
                  {k.label}
                </button>
              ))}
              <small>{atlas ? `${found.total.toLocaleString()} found` : ''}</small>
            </div>
          )}
          {!q.trim() && past.length > 0 && <p className="cur-find-h">Recent</p>}
          <ul id="cur-find-list" role="listbox">
            {list.map((f, n) => (
              <li key={`${f.kind}${f.i}`} role="option" aria-selected={n === at}>
                <button className={n === at ? 'on' : undefined} onClick={() => choose(f)}>
                  <Dot f={f} />
                  <span>
                    <b>{titleOf(f)}</b>
                    <small>{[kindOf(f), sizeOf(f), f.owner].filter(Boolean).join(' · ')}</small>
                  </span>
                  <em>{f.state}{f.grid ? <small>{gridName(f.grid)}</small> : null}</em>
                </button>
              </li>
            ))}
          </ul>
          {q.trim() && found.total > list.length && <button className="reg-more" onClick={() => setLimit(limit + 30)}>Show more</button>}
          {q.trim() && atlas && slow === q && !found.total && <p className="cur-find-none">Nothing by that name. Try one end of the line, or add a state or voltage, such as “Salem 500” or “Marcy NY”.</p>}
          {!atlas && <p className="cur-find-none">{failed ? 'The facility list did not load. Check the connection and open the map again.' : 'Loading the facility list…'}</p>}
        </div>
      )}
    </div>
  )
}

/** A constraint or outage the map has placed, and the substations it was placed by. */
export interface LiveItem { kind: 'c' | 'o'; iso: IsoId; name: string; value: string; note: string; subs: number[]; guess: boolean }

interface Weather { temp: number; wind: string; text: string; at: string; next: { t: string; temp: number; wind: number }[] }
const wxCache = new Map<string, Promise<Weather | null>>()
/** The National Weather Service's hourly forecast where the facility stands; read when its card opens. */
function useWeather(at: LngLat) {
  const [w, setW] = useState<Weather | null>(null)
  const key = `${at[1].toFixed(2)},${at[0].toFixed(2)}`
  useEffect(() => {
    let alive = true
    setW(null)
    let p = wxCache.get(key)
    if (!p) {
      const get = async (u: string) => {
        const r = await fetch(u, { headers: { Accept: 'application/geo+json' }, signal: AbortSignal.timeout(15000) })
        if (!r.ok) throw new Error(String(r.status))
        return r.json()
      }
      p = (async () => {
        const pt = (await get(`https://api.weather.gov/points/${key}`)) as { properties: { forecastHourly: string } }
        const f = (await get(pt.properties.forecastHourly)) as { properties: { periods: { startTime: string; temperature: number; windSpeed: string; windDirection: string; shortForecast: string }[] } }
        const h = f.properties.periods
        if (!h?.length) return null
        return { temp: h[0].temperature, wind: `${h[0].windDirection} ${h[0].windSpeed}`, text: h[0].shortForecast, at: h[0].startTime, next: h.slice(0, 24).map((x) => ({ t: new Date(x.startTime).toISOString(), temp: x.temperature, wind: parseInt(x.windSpeed) || 0 })) }
      })().catch(() => (wxCache.delete(key), null))
      wxCache.set(key, p)
    }
    p.then((x) => alive && setW(x))
    return () => {
      alive = false
    }
  }, [key])
  return w
}

/** The priced hub or zone nearest a point in its own market, with its last day against day-ahead. */
function NearPrice({ iso, at }: { iso: IsoId; at: LngLat }) {
  const { cur } = useApp()
  const s = cur.isos[iso]
  const best = useMemo(() => {
    const pts = (s?.prices ?? []).flatMap((p) => {
      const q = pricePoint(iso, p)
      return q && Number.isFinite(p.rt) ? [{ at: q, p }] : []
    })
    return nearest(pts, at, 400)[0]
  }, [s, iso, at])
  if (!s || !best) return null
  const { p } = best.x
  const { rt, da } = trackSeries(s, p.label)
  return (
    <section>
      <h3>Nearest price</h3>
      <div className="cur-fprice">
        <b style={{ background: priceColor(p.rt) }}>{fmtPrice(p.rt)}</b>
        <span>
          <strong>{gridName(iso)} {p.label}</strong>
          <small>{[p.da !== undefined && Number.isFinite(p.da) ? `day-ahead ${fmtPrice(p.da)} this hour` : '', `about ${Math.round(best.d / 5) * 5 || 'under 5'} miles from here`, p.at ? `as of ${fmtClock(p.at)}` : ''].filter(Boolean).join(' · ')}</small>
        </span>
      </div>
      {rt.length > 3 && <TimeChart height={130} unit="$/MWh" fmt={(v) => `$${Math.round(v)}`} label={`${p.label} price`} series={[...(da.length > 1 ? [{ label: 'Day-ahead', color: '#94a3b8', points: da, dash: true, step: true }] : []), { label: 'Real-time', color: '#0891b2', points: rt }]} />}
      <p className="cur-note">A hub or zone price, not the price at this facility: operators publish those by node code, which the public map does not carry.</p>
    </section>
  )
}

/** A company's name without its legal ending: a filing is its own only when the applicant line carries that whole name. */
const ownerName = (s: string) => plain(s.split(';')[0]).replace(/( (inc|llc|lp|co|corp|corporation|company))+$/, '').replace(/^the /, '')

/** The constraints and outages placed at a facility. */
export function liveAt(f: Facility, live: LiveItem[]) {
  const ends = f.kind === 'line' ? f.ends : f.kind === 'sub' ? [f.i] : []
  // on a line: something placed at both its ends, or at the one end it has; at a substation: anything there
  return live.filter((x) => (f.kind === 'line' && ends.length > 1 && x.subs.length > 1 ? x.subs.every((n) => ends.includes(n)) : x.subs.some((n) => ends.includes(n))))
}
export function HereNow({ list }: { list: LiveItem[] }) {
  if (!list.length) return null
  return (
    <section className="cur-fac-live">
      <h3>Happening here now</h3>
      <ul>
        {list.slice(0, 8).map((x, n) => (
          <li key={n} className={x.kind}>
            <b>{x.kind === 'c' ? 'Binding' : 'Out'}</b>
            <span>
              {x.name}
              <small>{x.note}{x.guess ? ' · matched from a shortened station code' : ''}</small>
            </span>
            <em>{x.value}</em>
          </li>
        ))}
      </ul>
    </section>
  )
}
/** The first facts on a facility's card: whose it is, where, how long, what it joins. */
export function basicRows(atlas: Atlas, f: Facility, details: Details | null): [string, string][] {
  const iso = isoById(f.grid)?.id
  return [
    ...(f.owner ? [['Owner or operator', f.owner.replace(/;/g, ', ')] as [string, string]] : []),
    ['Where', [f.state, f.grid ? `${gridName(f.grid)}${iso ? '' : ' (non-market)'}` : ''].filter(Boolean).join(', ')],
    ...(f.kind === 'line' ? [['Mapped length', `${f.miles.toLocaleString()} miles`] as [string, string]] : []),
    ...(f.kind === 'line' && f.circuits ? [['Circuits', String(f.circuits)] as [string, string]] : []),
    ...(f.kind === 'line' && f.ref.length ? [['Line number', f.ref.join(', ').replace(/;/g, ', ')] as [string, string]] : []),
    ...(f.kind === 'line' && f.ends.length ? [[f.ends.length > 1 ? 'Substations' : 'Substation at one end', f.ends.map((e) => shortName(atlas.subs[e].name)).join(' and ')] as [string, string]] : []),
    ...(f.kind === 'line' ? lineRows(details, f) : f.kind === 'sub' ? subDetail(details, f.osm) : []),
    ...(f.kind === 'plant' && f.since ? [['In service since', f.since] as [string, string]] : []),
    ...(f.kind === 'plant' && f.eia ? [['EIA plant number', f.eia] as [string, string]] : []),
  ]
}

export function FacilityCard({ atlas, f, live, onPick, onClose, go }: { atlas: Atlas; f: Facility; live: LiveItem[]; onPick: (f: Facility) => void; onClose: () => void; go: (r: string) => void }) {
  const { cur } = useApp()
  const stories = useCurrentsStories()
  const wx = useWeather(f.at)
  const details = useDetails()
  const [all, setAll] = useState(false)
  useEffect(() => setAll(false), [f])
  const iso = isoById(f.grid)?.id
  const mine = useMemo(() => liveAt(f, live), [f, live])
  const lines = useMemo(() => (f.kind === 'sub' ? [...(atlas.linesAt.get(f.i) ?? [])].sort((a, b) => (b.kv[0] ?? 0) - (a.kv[0] ?? 0) || b.miles - a.miles) : []), [atlas, f])
  const plants = useMemo(() => nearest(atlas.plants.filter((p) => p.mw >= 20 && !(f.kind === 'plant' && p.i === f.i)), f.at, 15, 6).sort((a, b) => b.x.mw - a.x.mw), [atlas, f])
  const nearSubs = useMemo(() => (f.kind === 'plant' ? nearest(atlas.subs.filter((s) => (s.kv[0] ?? 0) >= 60), f.at, 10, 5) : []), [atlas, f])
  const reactors = f.kind === 'plant' && f.fuel === 'nuclear' ? cur.reactors.filter((r) => { const q = reactorSite(r.unit); return q && nearest([{ at: q }], f.at, 6).length }) : []
  const named = useMemo(() => {
    const names = (f.kind === 'line' ? (f.ends.length > 1 ? f.ends.map((e) => shortName(atlas.subs[e].name)) : []) : [titleOf(f)]).map(plain)
    // one short word ("Salem") is too common to search the news for on its own
    const need = f.kind === 'line' ? names : names.filter((n) => n.split(' ').length > 1)
    if (!need.length) return []
    return stories.filter((s) => { const t = ` ${plain(`${s.title} ${s.dek ?? ''}`)} `; return need.every((n) => t.includes(` ${n} `)) }).slice(0, 4)
  }, [atlas, f, stories])
  const filings = useMemo(() => {
    const name = ownerName(f.owner)
    if (name.length < 6) return []
    return cur.filings.filter((x) => ` ${plain(x.applicant)} `.includes(` ${name} `)).slice(0, 4)
  }, [cur.filings, f.owner])
  const alerts = cur.alerts.filter((a) => a.states.includes(f.state))
  const facts = basicRows(atlas, f, details)
  const osmType = { n: 'node', w: 'way', r: 'relation' }[f.osm[0]]
  const lineRow = (l: Line) => {
    const far = l.ends.filter((e) => !(f.kind === 'sub' && e === f.i)).map((e) => shortName(atlas.subs[e].name))
    return (
      <li key={l.i}>
        <button onClick={() => onPick(l)}>
          <Dot f={l} />
          <span>
            <b>{l.named ? l.name : far.length ? `To ${far.join(' and ')}` : l.ref[0] ? `Line ${l.ref[0]}` : 'Far end not named on the map'}</b>
            <small>{[kvText(l.kv), `${l.miles} mi`, l.named && far.length ? `to ${far.join(', ')}` : ''].filter(Boolean).join(' · ')}</small>
          </span>
        </button>
      </li>
    )
  }
  const subRow = (s: Sub, d?: number) => (
    <li key={s.i}>
      <button onClick={() => onPick(s)}>
        <Dot f={s} />
        <span>
          <b>{shortName(s.name)}</b>
          <small>{[kvText(s.kv), `${(atlas.linesAt.get(s.i) ?? []).length} lines`, d !== undefined ? `${d.toFixed(1)} mi away` : ''].filter(Boolean).join(' · ')}</small>
        </span>
      </button>
    </li>
  )
  return (
    <article className="cur-fac" aria-label={titleOf(f)}>
      <header>
        <p>
          <Dot f={f} /> {kindOf(f)}
          <button onClick={onClose} aria-label="Close">×</button>
        </p>
        <h2>{titleOf(f)}</h2>
        {f.kind === 'line' && !f.named && <small>Named here for the substations at its ends.</small>}
        <div className="cur-fac-kv">
          {f.kind === 'plant' ? (f.mw >= 1 ? <b style={{ background: '#334155' }}>{sizeOf(f)}</b> : null) : f.kv.length ? f.kv.map((v) => <b key={v} style={{ background: kvColor(v) }}>{v} kV</b>) : <small>{kvText([])}</small>}
        </div>
      </header>

      <HereNow list={mine} />
      {!mine.length && iso && f.kind !== 'plant' && <p className="cur-fac-calm">No binding constraint or posted outage names this {f.kind === 'line' ? 'line' : 'substation'} right now{cur.isos[iso]?.outages.length ? '' : ` (${gridName(iso)}’s transmission outages are not posted openly)`}.</p>}
      {reactors.length > 0 && (
        <div className="cur-kpis">
          {reactors.map((r) => (
            <div key={r.unit}>
              <span>{r.unit}</span>
              <b>{r.power}%</b>
              <small>of full power, NRC {cur.reactorDate ?? ''}</small>
            </div>
          ))}
        </div>
      )}

      <dl>
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>

      <FacilityFacts atlas={atlas} f={f} />

      {(wx || alerts.length > 0) && (
        <section>
          <h3>Weather here</h3>
          {wx && (
            <>
              <p className="cur-fac-wx">
                <b>{wx.temp}°F</b> {wx.text}, wind {wx.wind}
              </p>
              <p className="cur-note">Next 24 hours: {Math.min(...wx.next.map((x) => x.temp))}° to {Math.max(...wx.next.map((x) => x.temp))}°, wind up to {Math.max(...wx.next.map((x) => x.wind))} mph. National Weather Service.</p>
            </>
          )}
          {alerts.length > 0 && <p className="cur-fac-alert">⚠ In {f.state}: {[...new Set(alerts.map((a) => a.event))].slice(0, 3).join(', ')}</p>}
        </section>
      )}

      {iso && <NearPrice iso={iso} at={f.at} />}

      {f.kind === 'line' && f.ends.length > 0 && (
        <section>
          <h3>{f.ends.length > 1 ? 'Runs between' : 'Ends at'}</h3>
          <ul className="cur-flist">{f.ends.map((e) => subRow(atlas.subs[e]))}</ul>
        </section>
      )}
      {lines.length > 0 && (
        <section>
          <h3>Lines here ({lines.length})</h3>
          <ul className="cur-flist">{lines.slice(0, all ? 60 : 6).map(lineRow)}</ul>
          {lines.length > 6 && !all && <button className="reg-more" onClick={() => setAll(true)}>All {lines.length} lines</button>}
        </section>
      )}
      {nearSubs.length > 0 && (
        <section>
          <h3>Substations nearby</h3>
          <ul className="cur-flist">{nearSubs.map(({ x, d }) => subRow(x, d))}</ul>
        </section>
      )}
      {plants.length > 0 && (
        <section>
          <h3>Generation within 15 miles</h3>
          <ul className="cur-flist">
            {plants.map(({ x, d }) => (
              <li key={x.i}>
                <button onClick={() => onPick(x)}>
                  <Dot f={x} />
                  <span>
                    <b>{x.name}</b>
                    <small>{[x.fuel, `${Math.round(x.mw).toLocaleString()} MW`, `${d.toFixed(1)} mi`].filter(Boolean).join(' · ')}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {named.length > 0 && (
        <section>
          <h3>In the news</h3>
          <ul className="cur-mini">
            {named.map((s) => (
              <li key={s.id}>
                <ExtLink href={s.url}>{s.title}</ExtLink> <small>{fmtDay(s.publishedAt)}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
      {filings.length > 0 && (
        <section>
          <h3>Its owner at FERC</h3>
          <ul className="cur-mini">
            {filings.map((x, n) => (
              <li key={n}>
                <b>{x.docket}</b> {x.description.slice(0, 160)}{x.description.length > 160 ? '…' : ''} <small>{x.filed ? fmtDay(x.filed) : ''}</small>
              </li>
            ))}
          </ul>
          <button className="reg-more" onClick={() => go('cur-dockets')}>FERC dockets</button>
        </section>
      )}
      <p className="cur-fac-links">
        {osmType && <ExtLink href={`https://www.openstreetmap.org/${osmType}/${f.osm.slice(1)}`}>OpenStreetMap</ExtLink>}
        <ExtLink href={`https://openinframap.org/#13/${f.at[1]}/${f.at[0]}`}>Open Infrastructure Map</ExtLink>
        <ExtLink href={`https://www.google.com/maps/@${f.at[1]},${f.at[0]},900m/data=!3m1!1e3`}>Satellite</ExtLink>
      </p>
      <p className="cur-note">{f.osm.startsWith('eia:') ? 'This plant is not in the map’s own index, so its name, size and place are from EIA’s generator inventory. Lines and substations are' : 'Facility facts are'} from OpenStreetMap contributors (Overture Maps release {atlas.release}); a missing voltage or owner means nobody has recorded it. Grid footprints are approximate.</p>
    </article>
  )
}
