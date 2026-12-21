// Official UFC rankings (ufc.com), refreshed by the scheduled build. Shows who
// each ranked fighter is booked against next.
import { useMemo, useState } from 'react'
import { Block, Cols } from '../../components/Cols'
import { upcoming, type Bout, type RankDivision, type RankEntry } from '../../data/ufc'
import { usePosture } from '../../lib/posture'
import { gameDay } from '../../lib/time'
import { useApp } from '../../state'

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '')

export function Rankings() {
  const { ufc } = useApp()
  const lists = ufc.rankings
  const { posture } = usePosture()
  // The inner display has room for every division at once.
  const [picked, setSel] = useState<number | null>(null)
  const sel = picked ?? (posture === 'folded' ? 0 : -1)
  const booked = useMemo(() => {
    const m = new Map<string, { opp: string; when: string; ev: string }>()
    for (const e of upcoming(ufc))
      for (const b of e.bouts as Bout[]) {
        if (!m.has(norm(b.a.name))) m.set(norm(b.a.name), { opp: b.b.name, when: e.date, ev: e.short })
        if (!m.has(norm(b.b.name))) m.set(norm(b.b.name), { opp: b.a.name, when: e.date, ev: e.short })
      }
    return m
  }, [ufc])
  if (!lists.length)
    return (
      <div className="screen">
        <p className="empty">The official rankings arrive with the next scheduled update of the site (every 20 minutes).</p>
      </div>
    )
  const shown = sel < 0 ? lists : [lists[Math.min(sel, lists.length - 1)]]
  const next = (r: RankEntry) => {
    const n = booked.get(norm(r.name))
    return n ? (
      <small className="booked">
        vs {n.opp} · {n.ev}, {gameDay(n.when)}
      </small>
    ) : null
  }
  const division = (d: RankDivision) => (
    <section className="rank-div">
      {sel < 0 && <h2 className="h2">{d.name}</h2>}
      {d.champion && (
        <div className="champ-card">
          <span className="belt">Champion</span>
          <strong>{d.champion.name}</strong>
          {next(d.champion)}
        </div>
      )}
      <table className="stand ranks">
        <tbody>
          {d.ranks.map((r) => (
            <tr key={r.rank + r.name}>
              <td className="rk-n">{r.rank}</td>
              <td>
                <b>{r.name}</b>
                {next(r)}
              </td>
              <td className={`mv${r.move?.startsWith('+') ? ' up' : r.move?.startsWith('-') ? ' down' : ''}`}>{r.move ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
  return (
    <div className="screen">
      <label className="srcpick on rank-pick">
        <span className="srcpick-v">{sel < 0 ? 'All divisions' : shown[0].name}</span>
        <svg className="srcpick-caret" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 3.5 5 7l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <select aria-label="Division" value={sel} onChange={(e) => setSel(Number(e.target.value))}>
          <option value={-1}>All divisions</option>
          {lists.map((l, i) => (
            <option key={l.name} value={i}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      <Cols min={sel < 0 ? 200 : 2000} max={3} className="gap">
        {shown.map((d) => (
          <Block key={d.name} w={d.ranks.length + 3}>
            {division(d)}
          </Block>
        ))}
      </Cols>
      <p className="gd-note">
        Source: ufc.com rankings{ufc.rankingsAt ? `, checked ${new Date(ufc.rankingsAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}` : ''}.
      </p>
    </div>
  )
}
