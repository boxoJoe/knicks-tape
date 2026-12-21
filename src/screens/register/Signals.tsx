// Signals: real-time intelligence beyond the news. Wikipedia's running log of
// the day's events, prediction-market odds and their 24-hour moves,
// earthquakes, severe U.S. weather, global disaster alerts and cyber advisories.
import { useMemo, useState } from 'react'
import { Block, Cols } from '../../components/Cols'
import { Chips } from '../../components/ui'
import type { Story } from '../../data/types'
import { useApp } from '../../state'
import { ago } from '../../lib/time'
import { Bars, ExtLink, fmtTime, Mod, pct, QuoteTile, StoryList, updated, useRegisterStories } from './parts'

type Tab = 'ledger' | 'economy' | 'markets' | 'hazards' | 'cyber'

const GROUPS: { id: string; label: string }[] = [{ id: 'markets', label: 'Markets' }, { id: 'rates', label: 'Rates' }, { id: 'commodities', label: 'Oil and gold' }, { id: 'economy', label: 'Jobs and prices' }]
function Economy() {
  const { reg } = useApp()
  const quotes = reg.quotes ?? []
  const cal = (reg.econCalendar ?? []).filter((e) => new Date(e.date).getTime() > Date.now() - 3600e3)
  if (!quotes.length && !cal.length) return <p className="empty sm">Markets, rates and report dates load with the next build.</p>
  return (
    <>
      {GROUPS.map((g) => {
        const list = quotes.filter((q) => q.group === g.id)
        return list.length ? (
          <div key={g.id}>
            <h3 className="reg-h3">{g.label}</h3>
            <div className="reg-quotes wrap">{list.map((q) => <QuoteTile key={q.id} q={q} />)}</div>
          </div>
        ) : null
      })}
      {cal.length > 0 && (
        <>
          <h3 className="reg-h3">Next reports</h3>
          <ul className="reg-econ-cal">
            {cal.map((e) => (
              <li key={e.date + e.label}>
                <b>{new Date(e.date).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}</b> {e.label} <small>{fmtTime(e.date)}</small>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="reg-sub">Daily closes from the U.S. Treasury and the St. Louis Fed (FRED), so a day behind the market. Report dates from the Bureau of Labor Statistics, the Bureau of Economic Analysis and the Federal Reserve.</p>
    </>
  )
}

function Ledger() {
  const { reg } = useApp()
  const days = [...new Set(reg.ledger.map((l) => l.date))].sort().reverse()
  const [day, setDay] = useState(days[0] ?? '')
  const items = reg.ledger.filter((l) => l.date === (day || days[0]))
  const cats = new Map<string, typeof items>()
  for (const i of items) cats.set(i.category, [...(cats.get(i.category) ?? []), i])
  if (!days.length) return <p className="empty sm">Wikipedia's current events log loads with the next build.</p>
  return (
    <>
      <Chips value={day || days[0]} onChange={setDay} options={days.map((d) => ({ id: d, label: new Date(`${d}T12:00:00`).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) }))} />
      <Cols min={280} max={2} className="gap">
      {[...cats.entries()].map(([cat, list]) => (
        <Block key={cat} w={list.length * 3 + 1}>
        <div className="ledger-cat">
          <h3 className="reg-h3">{cat}</h3>
          <ul className="ledger">
            {list.map((l, i) => (
              <li key={i}>
                {l.topic && <small>{l.topic}</small>}
                {l.text}
              </li>
            ))}
          </ul>
        </div>
        </Block>
      ))}
      </Cols>
      <p className="reg-sub">
        From <ExtLink href="https://en.wikipedia.org/wiki/Portal:Current_events">Wikipedia: Current events</ExtLink>, written by volunteer editors with sources.
      </p>
    </>
  )
}

function Markets() {
  const { reg } = useApp()
  const [sort, setSort] = useState<'volume' | 'movers'>('volume')
  const list = useMemo(() => {
    const l = [...reg.markets]
    if (sort === 'movers') l.sort((a, b) => Math.max(...b.outcomes.map((o) => Math.abs(o.change ?? 0))) - Math.max(...a.outcomes.map((o) => Math.abs(o.change ?? 0))))
    return l.slice(0, 24)
  }, [reg.markets, sort])
  if (!reg.markets.length) return <p className="empty sm">Market odds load from Polymarket.</p>
  return (
    <>
      <Chips value={sort} onChange={setSort} options={[{ id: 'volume', label: 'Most traded' }, { id: 'movers', label: 'Biggest moves (24h)' }]} />
      <div className="reg-markets grid">
        {list.map((m) => (
          <a key={m.id} className="reg-market" href={m.url} target="_blank" rel="noopener noreferrer">
            <strong>{m.title}</strong>
            {m.outcomes.map((o) => (
              <span key={o.label} className="odds">
                <span className="odds-l">{o.label}</span>
                <span className="odds-t">
                  <i style={{ width: pct(o.p) }} />
                </span>
                <b>{pct(o.p)}</b>
                {o.change ? <em className={o.change > 0 ? 'up' : 'down'}>{o.change > 0 ? '▲' : '▼'}{Math.abs(Math.round(o.change * 100))}</em> : null}
              </span>
            ))}
            <small>${Math.round(m.volume24h).toLocaleString()} traded today</small>
          </a>
        ))}
      </div>
      <p className="reg-sub">Odds are what traders are paying on Polymarket, not polls or forecasts.</p>
    </>
  )
}

function Hazards() {
  const { reg } = useApp()
  const quakes = reg.quakes.filter((q) => q.mag >= 5).slice(0, 15)
  const byEvent = new Map<string, number>()
  for (const a of reg.alerts) byEvent.set(a.event, (byEvent.get(a.event) ?? 0) + 1)
  const disasters = [...reg.disasters].sort((a, b) => (a.level === 'Red' ? 0 : a.level === 'Orange' ? 1 : 2) - (b.level === 'Red' ? 0 : b.level === 'Orange' ? 1 : 2) || b.date.localeCompare(a.date)).slice(0, 12)
  return (
    <>
      <Cols min={280} max={3} className="gap">
      <div>
      <h3 className="reg-h3">Severe U.S. weather alerts</h3>
      {reg.alerts.length ? (
        <>
          <Bars rows={[...byEvent.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([e, n]) => ({ id: e, label: e, value: n, color: /warning/i.test(e) ? '#dc2626' : '#f59e0b' }))} />
          <ul className="docs">
            {reg.alerts.slice(0, 8).map((a) => (
              <li key={a.id}>
                <a href={a.url} target="_blank" rel="noopener noreferrer">
                  <small>
                    <b>{a.event}</b> · {a.severity}
                    {a.ends ? ` · until ${fmtTime(a.ends)}` : ''}
                  </small>
                  <strong>{a.area}</strong>
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="empty sm">No severe or extreme weather alerts in effect.</p>
      )}
      </div>
      <div>
      <h3 className="reg-h3">Earthquakes, magnitude 5+ (7 days)</h3>
      <ul className="quakes">
        {quakes.map((q) => (
          <li key={q.id}>
            <a href={q.url} target="_blank" rel="noopener noreferrer">
              <b className={q.mag >= 7 ? 'm7' : q.mag >= 6 ? 'm6' : 'm5'}>{q.mag.toFixed(1)}</b>
              <span>
                {q.place}
                <small>
                  {ago(q.time)} ago{q.tsunami ? ' · tsunami flag' : ''}
                  {q.alert ? ` · PAGER ${q.alert}` : ''}
                </small>
              </span>
            </a>
          </li>
        ))}
        {!quakes.length && <p className="empty sm">No M5+ earthquakes this week.</p>}
      </ul>
      </div>
      <div>
      <h3 className="reg-h3">Global disaster alerts (GDACS)</h3>
      <ul className="docs">
        {disasters.map((d) => (
          <li key={d.id}>
            <a href={d.url} target="_blank" rel="noopener noreferrer">
              <small>
                <i className={`lvl ${d.level.toLowerCase()}`} /> {d.level} · {d.kind}
                {d.country ? ` · ${d.country}` : ''}
              </small>
              <strong>{d.title}</strong>
            </a>
          </li>
        ))}
        {!disasters.length && <p className="empty sm">No disaster alerts right now.</p>}
      </ul>
      </div>
      </Cols>
    </>
  )
}

export function Signals({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const { reg, regCheckedAt } = useApp()
  const [tab, setTab] = useState<Tab>('ledger')
  const stories = useRegisterStories()
  const cyber = useMemo(() => stories.filter((s) => s.tags.includes('tech')), [stories])
  return (
    <div className="screen reg-signals">
      <p className="reg-sub">
        {updated(reg.updatedAt)}
        {regCheckedAt ? ` · live sources checked ${ago(regCheckedAt) === 'now' ? 'just now' : ago(regCheckedAt) + ' ago'}` : ''}
      </p>
      <Chips value={tab} onChange={setTab} options={[{ id: 'ledger', label: 'Day log' }, { id: 'economy', label: 'Economy' }, { id: 'markets', label: 'Odds' }, { id: 'hazards', label: 'Quakes, weather, disasters' }, { id: 'cyber', label: 'Cyber' }]} />
      {tab === 'ledger' && (
        <Mod title="The day's events" note="Wikipedia current events">
          <Ledger />
        </Mod>
      )}
      {tab === 'economy' && (
        <Mod title="Economy" note="Markets, rates, oil, jobs and prices">
          <Economy />
        </Mod>
      )}
      {tab === 'markets' && (
        <Mod title="Prediction markets" note="Politics, geopolitics, elections">
          <Markets />
        </Mod>
      )}
      {tab === 'hazards' && (
        <Mod title="Hazards" note="USGS · National Weather Service · GDACS">
          <Hazards />
        </Mod>
      )}
      {tab === 'cyber' && (
        <>
          <h2 className="h2">Cyber and tech policy</h2>
          <StoryList stories={cyber} open={open} activeId={activeId} limit={50} />
        </>
      )}
    </div>
  )
}
