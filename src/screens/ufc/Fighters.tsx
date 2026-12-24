// Every fighter on a recent or upcoming card: search, profile, next fight and
// recent results. Profiles come from ESPN (fetched on demand if not bundled).
import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Ext } from '../../components/sport'
import { rankOf, resultLine, upcoming, type Bout, type Corner, type UfcEvent } from '../../data/ufc'
import { tap } from '../../lib/haptics'
import { gameDay } from '../../lib/time'
import { useApp } from '../../state'
import { useBackToClose } from '../../lib/backSwipe'
import { Flag, RankBadge } from './parts'

interface Entry {
  c: Corner
  weight: string
  fights: { e: UfcEvent; b: Bout; side: 'a' | 'b' }[]
}

export function Fighters() {
  const app = useApp()
  const { ufc } = app
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<string | null>(null)
  const all = useMemo(() => {
    const m = new Map<string, Entry>()
    for (const e of [...ufc.events].reverse())
      for (const b of e.bouts)
        for (const side of ['a', 'b'] as const) {
          const c = b[side]
          const cur = m.get(c.id) ?? { c, weight: b.weight, fights: [] }
          cur.fights.push({ e, b, side })
          m.set(c.id, cur)
        }
    const soon = new Set(upcoming(ufc).slice(0, 2).flatMap((e) => e.bouts.flatMap((b) => [b.a.id, b.b.id])))
    return [...m.values()].sort((x, y) => Number(soon.has(y.c.id)) - Number(soon.has(x.c.id)) || x.c.name.localeCompare(y.c.name))
  }, [ufc])
  const list = q ? all.filter((x) => x.c.name.toLowerCase().includes(q.toLowerCase())) : all
  const cur = sel ? all.find((x) => x.c.id === sel) : null
  const { wantFighter } = app
  useBackToClose(sel !== null, () => setSel(null))
  useEffect(() => {
    if (sel) wantFighter(sel)
  }, [sel, wantFighter])

  if (cur) {
    const f = ufc.fighters[cur.c.id]
    const next = cur.fights.find((x) => x.b.state !== 'post')
    const done = cur.fights.filter((x) => x.b.state === 'post')
    const opp = (x: Entry['fights'][number]) => (x.side === 'a' ? x.b.b : x.b.a)
    return (
      <div className="screen fighter">
        <button className="link back" onClick={() => setSel(null)}>
          <Icon name="back" size={16} /> All fighters
        </button>
        <header className="f-head">
          {f?.headshot && <img src={f.headshot} alt="" onError={(e) => (e.currentTarget.style.display = 'none')} />}
          <div>
            <h2>
              {cur.c.name} <RankBadge r={rankOf(ufc, cur.c.name, cur.weight)} />
            </h2>
            {f?.nickname && <p className="nick">“{f.nickname}”</p>}
            <p>
              <Flag c={cur.c} /> {f?.record || cur.c.record} · {f?.division ?? cur.weight}
            </p>
          </div>
        </header>
        {f ? (
          <div className="f-stats">
            {[
              ['KO/TKO', f.ko?.split('-')[0]],
              ['Subs', f.sub?.split('-')[0]],
              ['Age', f.age],
              ['Height', f.height],
              ['Reach', f.reach],
              ['Stance', f.stance],
              ['Style', f.style],
              ['Team', f.team],
            ]
              .filter(([, v]) => v !== undefined && v !== '')
              .map(([k, v]) => (
                <div key={k as string}>
                  <small>{k}</small>
                  <b>{v}</b>
                </div>
              ))}
          </div>
        ) : (
          <p className="gd-note">Loading profile…</p>
        )}
        {next && (
          <section className="sec">
            <h2 className="h2">Next fight</h2>
            <p>
              vs <b>{opp(next).name}</b> · {next.e.short}, {gameDay(next.e.date)} · {next.b.weight}
              {next.b.main ? ' · Main event' : ''}
            </p>
          </section>
        )}
        {done.length > 0 && (
          <section className="sec">
            <h2 className="h2">Recent results</h2>
            <ul className="settings">
              {done.map((x) => {
                const won = x.b.result?.winner === x.side
                const lost = x.b.result && x.b.result.winner !== 'none' && !won
                return (
                  <li key={x.b.id}>
                    <span className={won ? 'wl w' : lost ? 'wl l' : 'wl'}>{won ? 'W' : lost ? 'L' : '–'}</span>
                    <div>
                      <strong>vs {opp(x).name}</strong>
                      <span>
                        {resultLine(x.b)} · {x.e.short}
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
        {f && (
          <div className="watch">
            <Ext className="watch-btn" href={f.link}>
              Full fight history on ESPN <Icon name="out" size={14} />
            </Ext>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="screen">
      <input className="search" type="search" placeholder={`Search ${all.length} fighters`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search fighters" />
      {q && !list.length && <p className="empty">No “{q}” here. This list has everyone on a recent or upcoming card.</p>}
      <ul className="settings fighters">
        {list.slice(0, 150).map((x) => {
          const next = x.fights.find((y) => y.b.state !== 'post')
          return (
            <li key={x.c.id}>
              <button
                className="f-row"
                onClick={() => {
                  tap()
                  setSel(x.c.id)
                  document.querySelector('.content')?.scrollTo({ top: 0 })
                }}
              >
                <Flag c={x.c} />
                <div>
                  <strong>
                    {x.c.name} <RankBadge r={rankOf(ufc, x.c.name, x.weight)} />
                  </strong>
                  <span>
                    {x.c.record} · {x.weight}
                    {next ? ` · fights ${gameDay(next.e.date)}` : ''}
                  </span>
                </div>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
