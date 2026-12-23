// Schedules. One team's full season (results, kickoff times, TV, the bye), or,
// for the whole league, what's coming up: the rest of this week and next week.
import { useMemo, useState } from 'react'
import { Empty } from '../../components/ui'
import { useTeamPage, useWeek } from '../../data/snap-state'
import { recOf } from '../../data/snap'
import { teamByAbbr } from '../../data/snap-teams'
import type { ScoreGame } from '../../data/nfl'
import { gameDay, gameTime } from '../../lib/time'
import { Cols } from '../../components/Cols'
import { SeasonStrip } from '../../components/Charts'
import { useApp } from '../../state'
import { GameCard, gameHas, SnapCrest, TeamBar, TeamSelect } from './parts'

export function SnapSchedule({ go }: { go: (r: string) => void }) {
  const { snapTeams } = useApp()
  const [team, setTeam] = useState<string>('')
  const shown = team === 'league' ? '' : team || snapTeams[0] || ''
  return (
    <div className="screen sn-sched">
      <TeamBar />
      <div className="sn-weeknav">
        <button className={shown ? 'chip' : 'chip on'} onClick={() => setTeam('league')}>
          League
        </button>
        {snapTeams.map((a) => (
          <button key={a} className={shown === a ? 'chip on' : 'chip'} onClick={() => setTeam(a)}>
            {teamByAbbr(a)?.short}
          </button>
        ))}
        <TeamSelect value={shown} onChange={setTeam} />
      </div>
      {shown ? <TeamSchedule abbr={shown} go={go} /> : <ComingUp go={go} />}
    </div>
  )
}

function TeamSchedule({ abbr, go }: { abbr: string; go: (r: string) => void }) {
  const { snap, setSnapGameId } = useApp()
  const { p, failed } = useTeamPage(abbr)
  const t = teamByAbbr(abbr)
  if (!p) return failed ? <Empty>Couldn't reach ESPN for the {t?.short} schedule. Try again in a moment.</Empty> : <p className="empty">Loading the {t?.short} schedule…</p>
  const rows: ({ bye: number } | (typeof p.schedule)[number])[] = []
  for (const g of p.schedule) {
    if (p.bye && g.seasonType === 2 && g.week > p.bye && !rows.some((r) => 'bye' in r)) rows.push({ bye: p.bye })
    rows.push(g)
  }
  const done = p.schedule.filter((g) => g.state === 'post' && g.us !== undefined)
  const w = done.filter((g) => g.us! > g.them!).length
  const l = done.filter((g) => g.us! < g.them!).length
  return (
    <>
      <p className="sn-sub">
        <SnapCrest abbr={abbr} size="xs" /> {t?.name} · {recOf(snap, abbr) || `${w}-${l}`}
        {p.coach && ` · Coach ${p.coach}`}
      </p>
      <SeasonStrip
        games={p.schedule.filter((g) => g.seasonType !== 1 && (g.state !== 'post' || g.us !== undefined)).map((g) => ({ id: g.id, when: g.date, opp: `${g.home ? 'vs' : '@'} ${g.opp}`, margin: g.state === 'post' ? g.us! - g.them! : undefined }))}
        nextId={p.schedule.find((g) => g.state !== 'post')?.id}
        jump={(id) => {
          setSnapGameId(id)
          go('snap-game')
        }}
      />
      <Cols className="games sn-games" min={380} max={2} down>
        {rows.map((g) =>
          'bye' in g ? (
            <div key="bye" className="g-month bye">
              Week {g.bye}: bye
            </div>
          ) : (
            <div key={g.id} className="sn-game">
              <button
                className="sn-game-row"
                onClick={() => {
                  setSnapGameId(g.id)
                  go('snap-game')
                }}
              >
                <span className="wk">{g.seasonType === 3 ? g.weekText : `Wk ${g.week}`}</span>
                <span className="opp">
                  {g.home ? 'vs' : '@'} <SnapCrest abbr={g.opp} size="xs" /> {teamByAbbr(g.opp)?.short ?? g.opp}
                </span>
                <span className="res">
                  {g.state === 'post' && g.us !== undefined ? (
                    <>
                      <span className={`wl ${g.us > g.them! ? 'w' : g.us < g.them! ? 'l' : 't'}`}>{g.us > g.them! ? 'W' : g.us < g.them! ? 'L' : 'T'}</span> {g.us}-{g.them}
                    </>
                  ) : g.state === 'in' ? (
                    <span className="live-dot">
                      {g.us}-{g.them} {g.detail}
                    </span>
                  ) : (
                    <small>
                      {gameDay(g.date)} {gameTime(g.date)}
                      {g.tv && ` · ${g.tv}`}
                    </small>
                  )}
                </span>
              </button>
            </div>
          ),
        )}
      </Cols>
    </>
  )
}

function ComingUp({ go }: { go: (r: string) => void }) {
  const { snap, snapTeams, setSnapGameId } = useApp()
  const cur = snap.week
  const at = snap.calendar.findIndex((c) => cur && c.seasonType === cur.seasonType && c.week === cur.number)
  const nextRef = at >= 0 ? snap.calendar[at + 1] : undefined
  const next = useWeek(nextRef ? { seasonType: nextRef.seasonType, week: nextRef.week } : null)
  const list = useMemo(() => {
    const all = [...(cur?.games ?? []).filter((g) => g.state !== 'post'), ...(next.w?.games ?? [])]
    return all.filter((g) => gameHas(g, snapTeams)).sort((a, b) => a.date.localeCompare(b.date))
  }, [cur, next.w, snapTeams])
  const days = useMemo(() => {
    const m = new Map<string, ScoreGame[]>()
    for (const g of list) m.set(gameDay(g.date, g.state === 'in'), [...(m.get(gameDay(g.date, g.state === 'in')) ?? []), g])
    return [...m.entries()]
  }, [list])
  if (!cur) return <p className="empty">Loading the schedule…</p>
  return (
    <>
      <p className="sn-sub">Coming up: the rest of {cur.label}{nextRef ? ` and ${nextRef.label}` : ''}. Pick a team above for its whole season.</p>
      {!list.length && <Empty>No more games on the calendar yet.</Empty>}
      <div className="daypack">
      {days.map(([day, games]) => (
        <section key={day} className={`sec g${Math.min(3, games.length)}`}>
          <h2 className="h2">{day}</h2>
          <div className="nfl-cards">
            {games.map((g) => (
              <GameCard
                key={g.id}
                g={g}
                onOpen={() => {
                  setSnapGameId(g.id)
                  go('snap-game')
                }}
              />
            ))}
          </div>
        </section>
      ))}
      </div>
    </>
  )
}
