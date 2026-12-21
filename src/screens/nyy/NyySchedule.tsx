// Schedule & results: the season ahead (spring and regular season), last
// season's results month by month, and October. Tap a game for its box score.
import { useMemo, useState } from 'react'
import { SeasonStrip } from '../../components/Charts'
import { Block, Cols } from '../../components/Cols'
import { Chips, Empty } from '../../components/ui'
import type { MGame } from '../../data/nyy'
import { useApp } from '../../state'
import { GameRow } from './parts'

type View = 'ahead' | 'results' | 'post' | 'spring'

export function NyySchedule({ go }: { go: (r: string) => void }) {
  const { nyy, setGameFocus } = useApp()
  const [view, setView] = useState<View>('ahead')
  const [where, setWhere] = useState<'all' | 'home' | 'away'>('all')
  const list = useMemo(() => {
    let g = nyy.games
    if (view === 'ahead') g = g.filter((x) => x.state !== 'post' && x.kind !== 'spring')
    if (view === 'spring') g = g.filter((x) => x.kind === 'spring')
    if (view === 'results') g = g.filter((x) => x.state === 'post' && x.kind === 'reg').reverse()
    if (view === 'post') g = g.filter((x) => x.kind === 'post')
    if (where !== 'all') g = g.filter((x) => x.home === (where === 'home'))
    return g
  }, [nyy.games, view, where])
  const months = useMemo(() => {
    const m: { key: string; label: string; games: MGame[] }[] = []
    for (const g of list) {
      const d = new Date(g.date)
      const key = `${d.getFullYear()}-${d.getMonth()}`
      let cur = m.find((x) => x.key === key)
      if (!cur) m.push((cur = { key, label: d.toLocaleDateString([], { month: 'long', year: 'numeric' }), games: [] }))
      cur.games.push(g)
    }
    return m
  }, [list])
  const open = (g: MGame) => {
    setGameFocus(g.id)
    go('nyy-game')
  }
  // The season as bars: always with the results, and beside the games ahead once the season is on.
  const strip = nyy.games.filter((g) => g.kind !== 'spring' && !g.postponed && (g.state === 'post' || new Date(g.date).getFullYear() === nyy.statsSeason))
  const recent = strip.some((g) => g.state === 'post' && Date.now() - new Date(g.date).getTime() < 10 * 864e5)
  const jump = (id: string) => {
    const g = nyy.games.find((x) => x.id === id)
    if (!g) return
    setWhere('all')
    setView(g.state !== 'post' ? 'ahead' : g.kind === 'post' ? 'post' : 'results')
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(`yg-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })))
  }
  const hasPost = nyy.games.some((g) => g.kind === 'post')
  const hasSpring = nyy.games.some((g) => g.kind === 'spring' && g.state !== 'post')
  return (
    <div className="screen">
      <div className="filters">
        <Chips<View>
          value={view}
          options={[
            { id: 'ahead', label: 'Season ahead' },
            ...(hasSpring ? [{ id: 'spring' as View, label: 'Spring' }] : []),
            { id: 'results', label: `${nyy.statsSeason || ''} results`.trim() },
            ...(hasPost ? [{ id: 'post' as View, label: 'October' }] : []),
          ]}
          onChange={setView}
        />
        <Chips
          value={where}
          options={[
            { id: 'all', label: 'All' },
            { id: 'home', label: 'Home' },
            { id: 'away', label: 'Road' },
          ]}
          onChange={setWhere}
        />
      </div>
      {(view === 'results' || view === 'post' || (view === 'ahead' && recent)) && (
        <SeasonStrip
          unit="by"
          games={strip.map((g) => ({ id: g.id, when: g.date, opp: `${g.home ? 'vs' : '@'} ${g.opp.abbr}`, margin: g.state === 'post' && g.us !== undefined && g.them !== undefined ? g.us - g.them : undefined }))}
          nextId={strip.find((g) => g.state !== 'post')?.id}
          jump={jump}
        />
      )}
      {!list.length && <Empty>Nothing here yet.</Empty>}
      <Cols min={280} max={3} className="gap" down={months.length > 1}>
      {months.map((m) => {
        const done = m.games.filter((g) => g.state === 'post' && g.us !== undefined && !g.postponed)
        const w = done.filter((g) => g.us! > g.them!).length
        return (
          <Block key={m.key} w={m.games.length + 1}>
          <section className="sec">
            <header className="sec-h">
              <h2>{m.label}</h2>
              {done.length > 0 && (
                <span className="month-rec">
                  {w}-{done.length - w}
                </span>
              )}
            </header>
            <div className="yg-list">
              {m.games.map((g) => (
                <div key={g.id} id={`yg-${g.id}`}>
                  <GameRow g={g} onOpen={g.state !== 'pre' && !g.postponed ? () => open(g) : undefined} />
                </div>
              ))}
            </div>
          </section>
          </Block>
        )
      })}
      </Cols>
    </div>
  )
}
