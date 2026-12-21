// My players: the golfers you follow, where they are on this week's
// leaderboards, and a quick way to add more.
import { useMemo, useState } from 'react'
import { Block, Cols } from '../../components/Cols'
import { Icon } from '../../components/Icon'
import { STROKE_TOURS, tourById, type GolfEvent, type GolfPlayer, type TourId } from '../../data/golf'
import { tap } from '../../lib/haptics'
import { useApp } from '../../state'
import { Flag, parClass, thruText, usePlayerCard } from './parts'

export function MyPlayers() {
  const app = useApp()
  const { golf, favs } = app
  const { card, openPlayer } = usePlayerCard()
  const [q, setQ] = useState('')
  // Where each player shows up: live first, then next, then latest result.
  const spots = useMemo(() => {
    const evs = golf.events.filter((e) => golf.boards[e.id]).sort((a, b) => (a.state === 'in' ? -1 : b.state === 'in' ? 1 : b.start.localeCompare(a.start)))
    const m = new Map<string, { ev: GolfEvent; p: GolfPlayer }[]>()
    for (const ev of evs) for (const p of golf.boards[ev.id]) if (favs.some((f) => f.id === p.id)) m.set(p.id, [...(m.get(p.id) ?? []), { ev, p }])
    return m
  }, [golf, favs])
  // Everyone in a season table, for search.
  const pool = useMemo(() => {
    const m = new Map<string, { id: string; name: string; flag?: string; tour: TourId; wins: number }>()
    for (const t of STROKE_TOURS) for (const r of golf.season[t] ?? []) if (!m.has(r.id)) m.set(r.id, { id: r.id, name: r.name, flag: r.flag, tour: t, wins: r.wins })
    return [...m.values()]
  }, [golf])
  const found = q.length > 1 ? pool.filter((p) => p.name.toLowerCase().includes(q.toLowerCase())).slice(0, 12) : []
  // Before any search: the top of the world rankings, then each tour's winners this season.
  const groups = useMemo(() => {
    const plain = (n: string) => n.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')
    const byName = new Map(pool.map((p) => [plain(p.name), p]))
    const ranked = (rows: { name: string }[] = []) => rows.map((r) => byName.get(plain(r.name))).filter((p) => p !== undefined).slice(0, 10)
    return [
      { title: 'Top of the men’s world ranking', list: ranked(golf.owgr) },
      { title: 'Top of the women’s world ranking', list: ranked(golf.wwgr) },
      ...STROKE_TOURS.map((t) => ({ title: `${tourById(t).name}: most wins this season`, list: pool.filter((p) => p.tour === t && p.wins > 0).sort((a, b) => b.wins - a.wins).slice(0, 8) })),
    ].filter((g) => g.list.length > 0)
  }, [golf, pool])
  const chip = (p: (typeof pool)[number]) => {
    const on = favs.some((f) => f.id === p.id)
    return (
      <button
        key={p.id}
        className={on ? 'chip on' : 'chip'}
        onClick={() => {
          tap()
          app.toggleFav({ id: p.id, name: p.name })
        }}
      >
        <Flag src={p.flag} /> {p.name} {on ? '✓' : '+'}
      </button>
    )
  }
  return (
    <div className="screen mine">
      {favs.length === 0 && <p className="intro">Follow golfers to pin them to the top of every leaderboard. Search below, or tap any player and choose Follow.</p>}
      <div className="mine-list">
        {favs.map((f) => {
          const s = spots.get(f.id) ?? []
          return (
            <article key={f.id} className="mine-row">
              <button className="mine-name" onClick={() => openPlayer(f.id, f.name, s[0]?.ev.tour ?? 'pga')}>
                <b>{f.name}</b>
                {s.length === 0 && <small>Not in this week's fields</small>}
              </button>
              {s.slice(0, 2).map(({ ev, p }) => (
                <span key={ev.id} className="mine-spot">
                  <small>
                    {tourById(ev.tour).short} · {ev.name}
                    {ev.state === 'in' ? ' · live' : ev.state === 'post' ? ' · final' : ''}
                  </small>
                  <b>
                    {p.pos || '–'} <i className={parClass(p.toPar)}>{ev.state === 'pre' ? thruText(p.thru) : p.toPar}</i>
                    {ev.state === 'in' && p.thru ? <small> thru {thruText(p.thru)}</small> : null}
                  </b>
                </span>
              ))}
              <button className="unfav" aria-label={`Unfollow ${f.name}`} onClick={() => app.toggleFav(f)}>
                <Icon name="close" size={16} />
              </button>
            </article>
          )
        })}
      </div>
      <h2 className="h2">Add players</h2>
      <input className="lb-search wide" type="search" placeholder="Search any tour's players" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search players" />
      {found.length > 0 ? (
        <div className="mine-add">{found.map(chip)}</div>
      ) : (
        <Cols min={290} max={3} className="gap">
          {groups.map((g) => (
            <Block key={g.title} w={g.list.length / 2 + 1}>
              <section className="sec">
                <h3 className="mine-g">{g.title}</h3>
                <div className="mine-add">{g.list.map(chip)}</div>
              </section>
            </Block>
          ))}
        </Cols>
      )}
      {card}
    </div>
  )
}
