// Giants season stats: where the offense and defense rank in the NFL, and the
// player leaders in every category.
import { useState } from 'react'
import { Chips, Section } from '../../components/ui'
import { leagueRank, NYG, TAPE } from '../../data/nfl'
import { useApp } from '../../state'
import { NflRank } from './parts'

export function GiantsStats() {
  const { giants } = useApp()
  const [view, setView] = useState<'team' | 'players'>('team')
  const me = giants.league.find((t) => t.team.id === NYG.id)
  return (
    <div className="screen team nyg-stats">
      <Chips
        value={view}
        options={[
          { id: 'team', label: 'Team ranks' },
          { id: 'players', label: 'Player leaders' },
        ]}
        onChange={setView}
      />
      {view === 'team' &&
        (me ? (
          <div className="gd-grid">
            {(
              [
                ['Offense', TAPE.off],
                ['Defense and turnovers', TAPE.def],
              ] as const
            ).map(([title, rows]) => (
              <Section key={title} title={title}>
                <ul className="rank-list">
                  {rows.map(([k, label, low]) => {
                    const v = me.s[k]
                    if (v === undefined) return null
                    const n = leagueRank(giants.league, k, v, low)
                    return (
                      <li key={k}>
                        <span>{label}</span>
                        <b>{Number.isInteger(v) ? v : v.toFixed(1)}</b>
                        <NflRank n={n} />
                        <i className="rank-bar" style={{ width: `${((33 - n) / 32) * 100}%` }} />
                      </li>
                    )
                  })}
                </ul>
              </Section>
            ))}
          </div>
        ) : (
          <p className="empty">League stats load with the next refresh.</p>
        ))}
      {view === 'players' && (
        <div className="ll-grid nfl-leaders">
          {giants.leaders.map((c) => (
            <div key={c.key} className="ll">
              <h4>{c.label}</h4>
              <ol>
                {c.players.slice(0, c.key === 'defensive' ? 6 : 4).map((p) => (
                  <li key={p.id}>
                    <span>
                      {p.name} <small>{p.pos}</small>
                      <small className="ll-line">{p.line}</small>
                    </span>
                    <b>{p.value}</b>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}
      <p className="sample">Season to date, from ESPN. Ranks are out of 32 teams (1 = best).</p>
    </div>
  )
}
