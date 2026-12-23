// Every game of any week: live scores with down and distance, finals, kickoff
// times and TV. Your teams' games come first; tap any game for its gamecast.
import { useMemo, useState } from 'react'
import { Chips, Empty } from '../../components/ui'
import { useWeek } from '../../data/snap-state'
import type { ScoreGame } from '../../data/nfl'
import { gameDay } from '../../lib/time'
import { useApp } from '../../state'
import { GameCard, gameHas, TeamBar } from './parts'

export function SnapScores({ go }: { go: (r: string) => void }) {
  const { snap, snapTeams, setSnapGameId } = useApp()
  const cur = snap.week
  const [pick, setPick] = useState<{ seasonType: number; week: number } | null>(null)
  const isCur = !pick || (cur && pick.seasonType === cur.seasonType && pick.week === cur.number)
  const other = useWeek(isCur ? null : pick)
  const week = isCur ? cur : other.w
  const [scope, setScope] = useState<'mine' | 'all'>('mine')
  const cal = snap.calendar
  const at = cal.findIndex((c) => c.seasonType === (pick?.seasonType ?? cur?.seasonType) && c.week === (pick?.week ?? cur?.number))
  const step = (n: number) => {
    const next = cal[at + n]
    if (next) setPick({ seasonType: next.seasonType, week: next.week })
  }
  const games = useMemo(() => {
    const all = week?.games ?? []
    return snapTeams.length && scope === 'mine' ? all.filter((g) => gameHas(g, snapTeams)) : all
  }, [week, snapTeams, scope])
  // Grouped by day: Thursday, Sunday, Monday…
  const days = useMemo(() => {
    const m = new Map<string, ScoreGame[]>()
    for (const g of [...games].sort((a, b) => a.date.localeCompare(b.date))) {
      const k = gameDay(g.date, g.state === 'in')
      m.set(k, [...(m.get(k) ?? []), g])
    }
    return [...m.entries()]
  }, [games])
  const live = games.filter((g) => g.state === 'in').length
  const open = (g: ScoreGame) => {
    setSnapGameId(g.id)
    go('snap-game')
  }
  return (
    <div className="screen sn-scores">
      <TeamBar />
      <div className="sn-weeknav">
        <button className="chip" onClick={() => step(-1)} disabled={at <= 0} aria-label="Previous week">
          ‹
        </button>
        <label className="sn-select">
          <span className="sr-only">Week</span>
          <select
            value={at >= 0 ? at : ''}
            onChange={(e) => {
              const c = cal[Number(e.target.value)]
              if (c) setPick({ seasonType: c.seasonType, week: c.week })
            }}
          >
            {cal.map((c, i) => (
              <option key={`${c.seasonType}-${c.week}`} value={i}>
                {c.label}
                {c.detail ? ` · ${c.detail}` : ''}
              </option>
            ))}
          </select>
        </label>
        <button className="chip" onClick={() => step(1)} disabled={at < 0 || at >= cal.length - 1} aria-label="Next week">
          ›
        </button>
        {!isCur && (
          <button className="chip" onClick={() => setPick(null)}>
            This week
          </button>
        )}
      </div>
      {snapTeams.length > 0 && (
        <Chips
          value={scope}
          onChange={setScope}
          options={[
            { id: 'mine', label: 'Your teams' },
            { id: 'all', label: 'Every game' },
          ]}
        />
      )}
      <p className="sn-sub">
        {week?.label ?? ''}
        {live > 0 && <span className="live-dot"> {live} live · updating every 30 seconds</span>}
      </p>
      {!week && !other.failed && <p className="empty">Loading the scoreboard…</p>}
      {other.failed && !isCur && <Empty>Couldn't reach ESPN for that week. Try again in a moment.</Empty>}
      {week && !games.length && <Empty>{snapTeams.length ? 'Your teams are off this week.' : 'No games this week.'}</Empty>}
      <div className="daypack">
      {days.map(([day, list]) => (
        <section key={day} className={`sec g${Math.min(3, list.length)}`}>
          <h2 className="h2">{day}</h2>
          <div className="nfl-cards">
            {list.map((g) => (
              <GameCard key={g.id} g={g} mine={snapTeams.length > 0 && gameHas(g, snapTeams)} onOpen={() => open(g)} />
            ))}
          </div>
        </section>
      ))}
      </div>
    </div>
  )
}
