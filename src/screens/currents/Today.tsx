// Currents' front page, in four glances: how every grid is running, the week's
// deadlines and meetings, anything breaking, and the handful of stories that matter.
import { useEffect, useMemo, useState } from 'react'
import { PostRow } from '../../components/Social'
import { BreakingRows } from '../../components/Topics'
import { ISOS, type IsoId, type IsoSnapshot, type Point } from '../../data/currents'
import { FUELS, leadHub, priceColor, STRESS_COLOR, STRESS_WORD } from '../../data/currents-grid'
import type { Cluster } from '../../data/register'
import { frontPage } from '../../data/storytools'
import type { Story, StoryTag } from '../../data/types'
import { useApp } from '../../state'
import { burstIds, ExtLink, Mod, outletOf, StoryList } from '../register/parts'
import { MostCovered } from '../register/Briefing'
import { searchFor } from '../Search'
import { Across, FocusPanel } from './Desk'
import { useDiagnosis } from './Diagnosis'
import { usePersistent } from '../../lib/storage'
import { fmtClock, fmtDay, fmtGW, MastArt, nowValue, trackSeries, useCurrentsStories, useWidth, valueAt } from './parts'

export const CUR_DESKS: { id: 'all' | StoryTag; label: string }[] = [
  { id: 'all', label: 'Top' },
  { id: 'breaking', label: 'Breaking' },
  { id: 'baaja', label: 'BAAJA' },
  { id: 'rules', label: 'Rule changes' },
  { id: 'ferc', label: 'FERC' },
  { id: 'rto', label: 'RTOs & ISOs' },
  { id: 'reliability', label: 'Reliability' },
  { id: 'markets', label: 'Markets & prices' },
  { id: 'transmission', label: 'Transmission' },
  { id: 'loads', label: 'Data centers & load' },
  { id: 'planning', label: 'Planning' },
  { id: 'gas', label: 'Gas & fuel' },
  { id: 'policy', label: 'Policy & states' },
]

export function useClock(ms = 30000) {
  const [, set] = useState(0)
  useEffect(() => {
    const id = setInterval(() => set((n) => n + 1), ms)
    return () => clearInterval(id)
  }, [ms])
}

const DAY = 864e5
const reporting = (s?: IsoSnapshot) => !!s && (s.prices.length > 0 || !!s.load?.actual.length)

/** The last day as a small line, with the forecast (or the day-ahead price) behind it as a dashed guide. */
function Spark({ actual, forecast, color, ahead = 3, price = false }: { actual: Point[]; forecast?: Point[]; color: string; ahead?: number; price?: boolean }) {
  const from = Date.now() - DAY
  const to = Date.now() + ahead * 3600e3
  const a = actual.filter((p) => new Date(p.t).getTime() >= from)
  const f = (forecast ?? []).filter((p) => new Date(p.t).getTime() >= from && new Date(p.t).getTime() <= to)
  if (a.length < 2) return <svg className="cur-spark" viewBox="0 0 100 30" aria-hidden="true" />
  const all = [...a, ...f].map((p) => p.v)
  // one five-minute spike must not flatten the rest of the day: the scale stops at three times the 95th percentile
  const sorted = [...all].sort((p, q) => p - q)
  const cap = price ? Math.max(20, sorted[Math.floor(sorted.length * 0.95)] * 3) : Infinity
  const lo = price ? Math.min(0, sorted[0]) : sorted[0]
  const hi = Math.min(cap, sorted[sorted.length - 1])
  const x = (t: string) => ((new Date(t).getTime() - from) / (to - from)) * 100
  const y = (v: number) => 27 - ((Math.min(v, hi) - lo) / Math.max(1, hi - lo)) * 24
  const line = (pts: Point[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join('')
  // day-ahead prices hold for the whole hour
  const steps = (pts: Point[]) => pts.map((p, i) => (i ? `H${x(p.t).toFixed(1)}V${y(p.v).toFixed(1)}` : `M${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`)).join('')
  const last = a.at(-1)!
  return (
    <svg className="cur-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      {f.length > 1 && <path d={price ? steps(f) : line(f)} className="fc" />}
      <path d={`${line(a)}L${x(last.t).toFixed(1)} 30L${x(a[0].t).toFixed(1)} 30Z`} fill={color} opacity="0.14" stroke="none" />
      <path d={line(a)} stroke={color} />
      <line x1={x(last.t)} x2={x(last.t)} y1="0" y2="30" className="now" />
    </svg>
  )
}

const sumMix = (r?: Record<string, unknown>) => (r ? FUELS.reduce((a, f) => a + Math.max(0, Number(r[f.id] ?? 0)), 0) : 0)
/** The highest forecast in the next 24 hours and when it lands. */
function peakAhead(fc?: Point[]) {
  const from = Date.now() - 3600e3
  const ahead = (fc ?? []).filter((p) => new Date(p.t).getTime() >= from && new Date(p.t).getTime() <= from + 25 * 3600e3)
  return ahead.length >= 3 ? ahead.reduce((a, b) => (b.v > a.v ? b : a)) : undefined
}

/**
 * Every grid on one screen, the same reading for each: its condition, the day's load curve against
 * forecast, load now, the price now against day-ahead, how close load is to the coming peak, and how
 * much of supply is wind and solar. Rows keep a fixed order so the eye learns where each grid sits.
 */
export const usd = (v: number) => `${Math.round(v) < 0 ? '−' : ''}$${Math.abs(Math.round(v))}`

export function GridBoard({ go, pick, onPick }: { go: (r: string) => void; pick?: IsoId; onPick?: (id: IsoId) => void }) {
  const { cur, setIsoPick } = useApp()
  const diag = useDiagnosis()
  // which reading leads each row, remembered on this device
  const [lead, setLead] = usePersistent<'load' | 'price'>('cur.homeLead', 'load')
  const byPrice = lead === 'price'
  return (
    <div className={`cur-pulse-list${byPrice ? ' by-price' : ''}`} role="list">
      <div className="cur-lead" role="tablist" aria-label="Lead with">
        {(['load', 'price'] as const).map((k) => (
          <button key={k} role="tab" aria-selected={lead === k} className={lead === k ? 'on' : undefined} onClick={() => setLead(k)}>
            {k === 'load' ? 'Loads' : 'Prices'}
          </button>
        ))}
        <small>{byPrice ? 'Hub price, last 24 h and day-ahead' : 'Load, last 24 h and forecast'}</small>
      </div>
      {ISOS.map((i) => {
        const s = cur.isos[i.id]
        const d = diag[i.id]
        const has = reporting(s)
        const load = nowValue(s?.load?.actual)
        const fcs = s?.load?.dayAhead?.length ? s.load.dayAhead : s?.load?.latest
        const t = s?.load?.actual.at(-1)?.t
        const fc = t ? valueAt(fcs, t) : undefined
        const miss = load && fc ? ((load - fc) / fc) * 100 : undefined
        const hub = leadHub(s)
        const track = byPrice && s && hub ? trackSeries(s, hub.label) : undefined
        // the day-ahead market's dearest hour still to come
        const daPeak = track ? peakAhead(track.da) : undefined
        const mix = s?.mix?.rows.at(-1)
        const total = sumMix(mix)
        const wind = total ? (Math.max(0, mix?.wind ?? 0) / total) * 100 : 0
        const solar = total ? (Math.max(0, mix?.solar ?? 0) / total) * 100 : 0
        const peak = peakAhead(fcs)
        const ofPeak = load && peak ? Math.min(100, (load / peak.v) * 100) : undefined
        const dDa = hub && Number.isFinite(hub.da) ? hub.rt! - hub.da! : undefined
        const score = has ? d.score : 0
        return (
          <button
            key={i.id}
            role="listitem"
            className={`cur-pulse-row${has ? '' : ' off'}${pick === i.id ? ' on' : ''}`}
            aria-pressed={onPick ? pick === i.id : undefined}
            style={{ ['--iso' as string]: i.color }}
            onClick={() => {
              setIsoPick(i.id)
              // with the in-depth panel beside it, a row picks the grid shown there
              if (onPick) onPick(i.id)
              else go('cur-grid')
            }}
          >
            <span className="cur-pulse-name">
              <i style={{ background: has ? STRESS_COLOR[score] : 'transparent', boxShadow: has && score >= 2 ? `0 0 0 4px ${STRESS_COLOR[score]}33` : undefined }} />
              <b>{i.short}</b>
            </span>
            <span className="cur-pulse-chart">
              {!has || (byPrice && !hub) ? <small>No reading yet</small> : track ? <Spark actual={track.rt} forecast={track.da} color={i.color} ahead={12} price /> : <Spark actual={s!.load?.actual ?? []} forecast={fcs} color={i.color} />}
              {byPrice && hub && <small className="cur-pulse-hub">{hub.label}{track!.da.length < 2 ? ' · no day-ahead yet' : ''}</small>}
              {!byPrice && total > 0 && (
                <span className="cur-pulse-mix" aria-hidden="true">
                  {FUELS.filter((f) => (mix![f.id] ?? 0) > 0).map((f) => (
                    <i key={f.id} style={{ flexGrow: mix![f.id], background: f.color }} />
                  ))}
                </span>
              )}
            </span>
            <span className="cur-pulse-load">
              <strong>{has ? fmtGW(load) : '—'}</strong>
              {miss !== undefined && (
                <small className={miss >= 6 ? 'hot' : undefined}>
                  {miss >= 0 ? '+' : '−'}
                  {Math.abs(miss).toFixed(1)}%
                </small>
              )}
            </span>
            <span className="cur-pulse-pricecol">
              <span className="cur-pulse-price" style={{ background: hub ? priceColor(hub.rt) : 'transparent' }}>{hub ? `$${Math.round(hub.rt!)}` : ''}</span>
              {dDa !== undefined && (
                <small className={dDa >= 40 ? 'hot' : undefined}>
                  {dDa >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(dDa))} vs DA
                </small>
              )}
            </span>
            {byPrice && has && hub && (
              <span className="cur-pulse-da">
                {hub.da !== undefined && Number.isFinite(hub.da) && <span>Day-ahead <b>{usd(hub.da)}</b> now</span>}
                {daPeak && <span>high <b>{usd(daPeak.v)}</b> at {new Date(daPeak.t).toLocaleTimeString([], { hour: 'numeric' })}</span>}
              </span>
            )}
            {!byPrice && has && (ofPeak !== undefined || total > 0) && (
              <span className="cur-pulse-gauges">
                {ofPeak !== undefined && (
                  <span className="cur-gauge">
                    <span className="cur-gauge-bar">
                      <i style={{ width: `${ofPeak}%`, background: i.color }} />
                    </span>
                    <small>
                      {Math.round(ofPeak)}% of {new Date(peak!.t).toLocaleTimeString([], { hour: 'numeric' })} peak
                    </small>
                  </span>
                )}
                {total > 0 && (
                  <span className="cur-gauge">
                    <span className="cur-gauge-bar">
                      <i style={{ width: `${wind}%`, background: '#22d3ee' }} />
                      <i style={{ width: `${solar}%`, background: '#facc15' }} />
                    </span>
                    <small>{Math.round(wind + solar)}% wind and solar</small>
                  </span>
                )}
              </span>
            )}
            {has && d.lead && score >= 1 && (
              <span className="cur-pulse-why" style={{ color: STRESS_COLOR[score] }}>
                {STRESS_WORD[score]}: <em>{d.lead.id === 'demand' && miss !== undefined ? `load ${Math.abs(miss).toFixed(1)}% ${miss >= 0 ? 'over' : 'under'} forecast` : `${d.lead.label.toLowerCase()}, ${d.lead.value}`}</em>
              </span>
            )}
          </button>
        )
      })}
      <p className="cur-pulse-key">
        <span>
          <i className="l" /> {byPrice ? 'real-time price' : 'load, last 24 h'}
        </span>
        <span>
          <i className="d" /> {byPrice ? 'day-ahead price' : 'forecast'}
        </span>
        <span>% = load against forecast</span>
        <span>$ = price per MWh, against day-ahead</span>
        <span className="mixkey" hidden={byPrice}>
          {FUELS.slice(0, 6).map((f) => (
            <i key={f.id} style={{ background: f.color }} title={f.label} />
          ))}{' '}
          fuel mix
        </span>
      </p>
    </div>
  )
}

function Masthead() {
  const { cur, feed } = useApp()
  useClock()
  const stamp = [feed.updatedAt, cur.updatedAt].filter(Boolean).sort().at(-1) ?? null
  const diag = useDiagnosis()
  const live = ISOS.filter((i) => reporting(cur.isos[i.id]))
  const names = (list: typeof live) => (list.length > 2 ? `${list.length} grids` : list.map((i) => i.short).join(' and '))
  const emergency = live.filter((i) => diag[i.id].score === 3)
  const tight = live.filter((i) => diag[i.id].score === 2)
  const watch = live.filter((i) => diag[i.id].score === 1)
  const total = live.reduce((a, i) => a + (nowValue(cur.isos[i.id]?.load?.actual) ?? 0), 0)
  // the load-weighted price across the grids that publish both
  const priced = live.map((i) => ({ l: nowValue(cur.isos[i.id]?.load?.actual) ?? 0, p: cur.isos[i.id]?.prices.find((x) => Number.isFinite(x.rt))?.rt })).filter((x) => x.l > 0 && x.p !== undefined)
  const avg = priced.length ? priced.reduce((a, x) => a + x.l * x.p!, 0) / priced.reduce((a, x) => a + x.l, 0) : undefined
  const worst = Math.max(0, ...live.map((i) => diag[i.id].score)) as 0 | 1 | 2 | 3
  const headline = !live.length ? 'Waiting for grid data' : emergency.length ? `${names(emergency)} in emergency` : tight.length ? `${names(tight)} tight` : watch.length ? `${names(watch)} on watch` : 'All grids normal'
  const also = emergency.length ? [...tight, ...watch] : tight.length ? watch : []
  return (
    <header className="hero cur-hero cur-hero-slim">
      <MastArt />
      <div className="cur-mast">
        <p className="cur-dateline">
          Currents · {new Date().toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
          {stamp ? ` · ${fmtClock(stamp)}` : ''}
        </p>
        <h1 style={{ ['--tone' as string]: STRESS_COLOR[worst] }}>{headline}</h1>
        <p className="cur-edition">
          {[live.length < 7 ? `${live.length} of 7 reporting` : '', total > 0 ? `${Math.round(total / 1000)} GW` : '', avg !== undefined ? `avg $${Math.round(avg)}/MWh` : '', also.length > 0 ? `${also.length} more flagged` : ''].filter(Boolean).join(' · ')}
        </p>
      </div>
    </header>
  )
}

export function Breaking({ topics, open }: { topics: Cluster[]; open: (s: Story) => void }) {
  const { cur } = useApp()
  const emergencies = ISOS.map((i) => ({ i, s: cur.isos[i.id]?.status })).filter((x) => x.s && (x.s.level === 'emergency' || x.s.level === 'alert'))
  if (!topics.length && !emergencies.length) return null
  return (
    <div className="reg-breaking cur-breaking" role="status">
      <b>{emergencies.length ? 'Grid alert' : 'Breaking'}</b>
      <div>
        {emergencies.map(({ i, s }) => (
          <span key={i.id} className="cur-alert-line">
            <strong>{i.short}: {s!.title}</strong> {s!.note && <small>{s!.note}</small>}
          </span>
        ))}
        <BreakingRows topics={topics} open={open} outlet={oneOutlet} />
      </div>
    </div>
  )
}

interface AgendaItem {
  t: string
  kind: 'meeting' | 'ferc'
  title: string
  sub: string
  url?: string
  allDay?: boolean
}
function useAgenda(days: number): AgendaItem[] {
  const { cur } = useApp()
  return useMemo(() => {
    const start = new Date().setHours(0, 0, 0, 0)
    const end = start + days * DAY
    const out: AgendaItem[] = []
    // meetings only: docket comment deadlines live on the FERC dockets tab
    for (const m of cur.meetings) {
      const t = new Date(m.start).getTime()
      if (t < start || t > end) continue
      out.push({ t: m.start, kind: m.org === 'FERC' ? 'ferc' : 'meeting', title: m.title, sub: m.org === 'ISONE' ? 'ISO-NE' : m.org, url: m.url, allDay: m.allDay })
    }
    return out.sort((a, b) => a.t.localeCompare(b.t))
  }, [cur, days])
}

/** The week as seven day cells, each a small stack of what is due and meeting; tap a day for its list. */
export function Agenda({ go, limit = 5 }: { go: (r: string) => void; limit?: number }) {
  const items = useAgenda(7)
  const days = useMemo(() => {
    const start = new Date().setHours(0, 0, 0, 0)
    return Array.from({ length: 7 }, (_, n) => {
      const d0 = start + n * DAY
      const list = items.filter((x) => new Date(x.t).getTime() >= d0 && new Date(x.t).getTime() < d0 + DAY)
      return { d0, list, due: list.filter((x) => x.kind === 'ferc').length, meet: list.filter((x) => x.kind !== 'ferc').length }
    })
  }, [items])
  const first = Math.max(0, days.findIndex((d) => d.list.length))
  const [pick, setPick] = useState<number | null>(null)
  const [all, setAll] = useState(false)
  const sel = days[pick ?? first]
  const max = Math.max(1, ...days.map((d) => d.list.length))
  if (!items.length) return null
  // FERC's own meetings lead, then the rest in time order
  const ranked = [...sel.list].sort((a, b) => Number(b.kind === 'ferc') - Number(a.kind === 'ferc') || a.t.localeCompare(b.t))
  const shown = all ? ranked : ranked.slice(0, limit)
  return (
    <Mod title="This week" className="cur-week-mod" action={<button className="reg-more" onClick={() => go('cur-meetings')}>Full calendar</button>}>
      <div className="cur-week" role="tablist">
        {days.map((d, n) => (
          <button key={d.d0} role="tab" aria-selected={d === sel} className={d === sel ? 'on' : undefined} disabled={!d.list.length} onClick={() => { setPick(n); setAll(false) }}>
            <small>{n === 0 ? 'Today' : new Date(d.d0).toLocaleDateString([], { weekday: 'short' })}</small>
            <span className="cur-week-bar" aria-hidden="true">
              <i className="meet" style={{ height: `${(d.meet / max) * 100}%` }} />
              <i className="due" style={{ height: `${(d.due / max) * 100}%` }} />
            </span>
            <b>{d.list.length || '·'}</b>
          </button>
        ))}
      </div>
      <p className="cur-week-sum">
        <strong>{sel === days[0] ? 'Today' : fmtDay(new Date(sel.d0).toISOString(), { weekday: 'long', month: 'short', day: 'numeric' })}</strong>
        {sel.due > 0 && <span className="due"><i /> {sel.due} at FERC</span>}
        <span className="meet"><i /> {sel.meet} stakeholder meeting{sel.meet === 1 ? '' : 's'}</span>
      </p>
      <ul className="cur-agenda compact">
        {shown.map((x, i) => (
          <li key={i} className={x.kind}>
            <span className="cur-when">
              <b>{x.allDay ? 'All day' : fmtClock(x.t)}</b>
              <small>{x.sub}</small>
            </span>
            <span className="cur-what">
              {x.url ? <ExtLink href={x.url}>{x.title}</ExtLink> : <strong>{x.title}</strong>}
            </span>
          </li>
        ))}
      </ul>
      {ranked.length > limit && !all && <button className="reg-more" onClick={() => setAll(true)}>{ranked.length - limit} more this day</button>}
    </Mod>
  )
}

function Following({ stories, pick }: { stories: Story[]; pick: (q: string) => void }) {
  const { teamFollows } = useApp()
  if (!teamFollows.length) return null
  return (
    <div className="cur-follow-row">
      <span>Following</span>
      {teamFollows.map((f) => {
        const terms = f.toLowerCase().split(/\s+/)
        const n = stories.filter((s) => Date.now() - new Date(s.publishedAt).getTime() < DAY && terms.every((t) => `${s.title} ${s.dek ?? ''} ${outletOf(s)}`.toLowerCase().includes(t))).length
        return (
          <button key={f} onClick={() => pick(f)} className={n ? 'has' : undefined}>
            {f} <b>{n}</b>
          </button>
        )
      })}
    </div>
  )
}

// The same outlet reaches the app by its own feed and by news searches under slightly different names
// ("T&D World", "TD World"); count it once, under the first spelling seen.
const outletNames = new Map<string, string>()
export const oneOutlet = (s: Story) => {
  const name = outletOf(s)
  const k = name.replace(/\(.*\)/, '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^(theassociatedpress|associatedpress|ap)(news)?$/, 'ap')
  if (!outletNames.has(k)) outletNames.set(k, name)
  return outletNames.get(k)!
}

export function CurrentsToday({ open, activeId, wide, go }: { open: (s: Story) => void; activeId?: string; wide: boolean; go: (r: string) => void }) {
  const app = useApp()
  const raw = useCurrentsStories()
  // Brattle has its own tab; the front page is the industry's news.
  const all = useMemo(() => raw.filter((s) => !(s.tags.includes('brattle') && s.tags.length === 1)), [raw])
  // Trade news moves slower than the national wire and rests at weekends: four days, and two outlets make a story.
  const page = useMemo(() => frontPage(all, { outlet: oneOutlet, hours: 96, minOutlets: 2, breakingLimit: 2, coveredLimit: 4 }), [all])
  const [more, setMore] = useState(false)
  // Laid out by the room the page really has: the unfolded inner screen gets the desk layout, and
  // the page falls back to one column when a story is open beside it.
  const [box, width] = useWidth<HTMLDivElement>(typeof window === 'undefined' ? 390 : Math.min(window.innerWidth, wide ? 1200 : 760))
  // every unfolded size gets the desk layout: 540 is the page's own width at the narrowest inner screen
  const big = width >= 540
  const two = width >= 700
  const full = width >= 760
  const diag = useDiagnosis()
  const [picked, setPicked] = useState<IsoId | null>(null)
  // until a grid is picked, show the one under the most stress
  const lead = useMemo(() => {
    const live = ISOS.filter((i) => reporting(app.cur.isos[i.id]))
    return (live.length ? live.reduce((a, b) => (diag[b.id].score > diag[a.id].score ? b : a)) : ISOS[0]).id
  }, [app.cur, diag])
  const pick = picked ?? lead
  const covered = <MostCovered clusters={page.covered} open={open} hours={96} outlet={oneOutlet} />
  const top = (
    <Mod title="Top stories" className="cur-top-mod" action={<button className="reg-more" onClick={() => go('cur-news')}>All news</button>}>
      <Following stories={all} pick={(f) => searchFor('currents', f, app.setSearchQ)} />
      <StoryList stories={page.rest} open={open} activeId={activeId} limit={more ? 30 : big ? 8 : 6} empty="No stories yet. Feeds refresh every 5 minutes." />
      {!more && page.rest.length > (big ? 8 : 6) && <button className="reg-more cur-more-wide" onClick={() => setMore(true)}>Show more stories</button>}
      {more && <button className="reg-more cur-more-wide" onClick={() => go('cur-news')}>Open the news desk</button>}
    </Mod>
  )
  if (!big)
    return (
      <div className="screen today cur-front" ref={box}>
        <Masthead />
        <Breaking topics={page.breaking} open={open} />
        <GridBoard go={go} />
        <Agenda go={go} />
        {covered}
        {top}
      </div>
    )
  return (
    <div className={`screen today cur-front big${width < 900 ? ' trim' : ''}${two ? ' two' : ''}${full ? ' full' : ''}`} ref={box}>
      <Masthead />
      <Breaking topics={page.breaking} open={open} />
      <div className="cur-desk">
        <GridBoard go={go} pick={pick} onPick={setPicked} />
        <FocusPanel id={pick} height={full ? 300 : 270} go={go} />
      </div>
      <Across pick={pick} onPick={setPicked} />
      <div className="cur-front-cols">
        <div>
          {covered}
          {top}
        </div>
        <div>
          <Agenda go={go} limit={8} />
          <CurrentsRail go={go} open={open} />
        </div>
      </div>
    </div>
  )
}

/** Right-hand column on the wide layout: the newest stories and the wire (Bluesky posts). */
export function CurrentsRail({ go, open }: { go: (r: string) => void; open: (s: Story) => void }) {
  const app = useApp()
  const stories = useCurrentsStories()
  const latest = useMemo(() => [...stories].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 12), [stories])
  const burst = burstIds(stories, outletOf)
  return (
    <div className="rail reg-rail cur-rail">
      <Mod title="Latest" note="Newest first" action={<button className="reg-more" onClick={() => go('cur-news')}>All news</button>}>
        <ul className="cur-latest">
          {latest.map((s) => (
            <li key={s.id}>
              <button onClick={() => open(s)}>
                <small>
                  {fmtClock(s.publishedAt)} · {outletOf(s)}
                  {burst.has(s.id) ? ' · breaking' : ''}
                </small>
                {s.title}
              </button>
            </li>
          ))}
        </ul>
      </Mod>
      {app.feed.posts.length > 0 && (
        <Mod title="The wire" action={<button className="reg-more" onClick={() => go('cur-beat')}>All posts</button>}>
          <div className="posts">{app.feed.posts.slice(0, 4).map((p) => <PostRow key={p.id} p={p} />)}</div>
        </Mod>
      )}
    </div>
  )
}
