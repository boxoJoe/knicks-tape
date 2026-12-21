// League stats: the top 10 in every major category, and all 32 teams ranked on
// any team stat. Your teams are highlighted.
import { useMemo, useState } from 'react'
import { Chips, Section } from '../../components/ui'
import { leagueRank, TAPE } from '../../data/nfl'
import { useApp } from '../../state'
import { NflRank } from '../giants/parts'
import { SnapCrest, TeamBar } from './parts'

export function SnapStats() {
  const { snap, snapTeams } = useApp()
  const [view, setView] = useState<'players' | 'teams'>('players')
  const all = [...TAPE.off, ...TAPE.def]
  const [key, setKey] = useState(all[0][0])
  const row = all.find(([k]) => k === key) ?? all[0]
  const ranked = useMemo(() => [...snap.league].filter((t) => t.s[key] !== undefined).sort((a, b) => (row[2] ? a.s[key] - b.s[key] : b.s[key] - a.s[key])), [snap.league, key, row])
  return (
    <div className="screen team sn-stats">
      <TeamBar />
      <Chips
        value={view}
        onChange={setView}
        options={[
          { id: 'players', label: 'Player leaders' },
          { id: 'teams', label: 'Team rankings' },
        ]}
      />
      {view === 'players' &&
        (snap.leaders.length ? (
          <div className="ll-grid nfl-leaders">
            {snap.leaders.map((c) => (
              <div key={c.key} className="ll">
                <h4>{c.label}</h4>
                <ol>
                  {c.players.map((p) => (
                    <li key={p.id} className={snapTeams.includes(p.team) ? 'sn-mine' : ''}>
                      <span>
                        <SnapCrest abbr={p.team} size="xs" /> {p.name} <small>{p.pos}</small>
                      </span>
                      <b>{p.value}</b>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        ) : (
          <p className="empty">League leaders load with the next refresh.</p>
        ))}
      {view === 'teams' && (
        <Section title="All 32 teams">
          <label className="sn-select">
            <span className="sr-only">Stat</span>
            <select value={key} onChange={(e) => setKey(e.target.value)}>
              <optgroup label="Offense">
                {TAPE.off.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Defense">
                {TAPE.def.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          {ranked.length ? (
            <ul className="rank-list sn-ranks">
              {ranked.map((t) => {
                const v = t.s[key]
                const n = leagueRank(snap.league, key, v, row[2])
                return (
                  <li key={t.team.id} className={snapTeams.includes(t.team.abbr) ? 'sn-mine' : ''}>
                    <span>
                      <SnapCrest abbr={t.team.abbr} size="xs" /> {t.team.short}
                    </span>
                    <b>{Number.isInteger(v) ? v : v.toFixed(1)}</b>
                    <NflRank n={n} />
                    <i className="rank-bar" style={{ width: `${((33 - n) / 32) * 100}%` }} />
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="empty">League stats load with the next refresh.</p>
          )}
        </Section>
      )}
      <p className="sample">Season to date, from ESPN.</p>
    </div>
  )
}
