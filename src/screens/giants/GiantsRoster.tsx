// Depth chart (offense, defense, special teams), the injury report and the full
// roster by position group, all from ESPN.
import { useMemo, useState } from 'react'
import { Chips, Section } from '../../components/ui'
import { injuryRank, type RosterPlayer } from '../../data/nfl'
import { Cols } from '../../components/Cols'
import { useApp } from '../../state'
import { InjuryList } from './parts'

type View = 'Offense' | 'Defense' | 'Special teams' | 'injuries' | 'roster'
const GROUPS: [RosterPlayer['group'], string][] = [
  ['offense', 'Offense'],
  ['defense', 'Defense'],
  ['special', 'Special teams'],
  ['ir', 'Injured reserve / out'],
  ['suspended', 'Suspended'],
  ['ps', 'Practice squad'],
]
const POS_ORDER = ['QB', 'RB', 'FB', 'WR', 'TE', 'OT', 'G', 'OG', 'C', 'DE', 'DT', 'NT', 'LB', 'OLB', 'ILB', 'CB', 'S', 'SS', 'FS', 'PK', 'K', 'P', 'LS']
const posRank = (p: string) => {
  const i = POS_ORDER.indexOf(p)
  return i < 0 ? 99 : i
}

export function GiantsRoster() {
  const { giants } = useApp()
  const [view, setView] = useState<View>('Offense')
  const unit = giants.depth.find((d) => d.unit === view)
  const injured = useMemo(() => [...giants.injuries].sort((a, b) => injuryRank(a.status) - injuryRank(b.status)), [giants.injuries])
  const week = injured.filter((i) => injuryRank(i.status) < injuryRank('Injured Reserve'))
  const longTerm = injured.filter((i) => injuryRank(i.status) >= injuryRank('Injured Reserve'))
  return (
    <div className="screen roster nyg-roster">
      <Chips
        value={view}
        options={[
          { id: 'Offense', label: 'Offense' },
          { id: 'Defense', label: 'Defense' },
          { id: 'Special teams', label: 'Special teams' },
          { id: 'injuries', label: `Injuries${injured.length ? ` (${injured.length})` : ''}` },
          { id: 'roster', label: 'Full roster' },
        ]}
        onChange={setView}
      />
      {unit && (
        <Section title={`${unit.unit} · ${unit.formation}`}>
          <Cols className="depth" min={280} down>
            {unit.slots.map((s) => (
              <div className="slot" key={s.pos}>
                <span className="depth-pos" title={s.label}>
                  {s.pos.replace(/(\D)(\d)$/, '$1 $2')}
                </span>
                <span className="depth-names">
                  {s.players.map((p, i) => (
                    <span key={p.id} className={i === 0 ? 'dc-first' : ''}>
                      {p.name}
                      {p.inj && <em className={/out|reserve/i.test(p.inj) ? 'out' : 'q'}>{p.inj === 'Injured Reserve' ? 'IR' : p.inj[0]}</em>}
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </Cols>
        </Section>
      )}
      {['Offense', 'Defense', 'Special teams'].includes(view) && !unit && <p className="empty">The depth chart loads with the next refresh.</p>}
      {view === 'injuries' && (
        <Section title="Injury report">
          <div className="pair">
            <div>
              <h3 className="h3">This week ({week.length})</h3>
              <InjuryList list={week} notes />
            </div>
            <div>
              <h3 className="h3">Injured reserve and long term ({longTerm.length})</h3>
              <InjuryList list={longTerm} notes />
            </div>
          </div>
          <p className="legend-note">ESPN's league injury report, refreshed whenever the app is open. Scratch means a healthy player left off the game-day roster. Return dates are ESPN's estimates.</p>
        </Section>
      )}
      {view === 'roster' &&
        GROUPS.map(([g, label]) => {
          const list = giants.roster.filter((p) => p.group === g).sort((a, b) => posRank(a.pos) - posRank(b.pos) || Number(a.jersey) - Number(b.jersey))
          return list.length ? (
            <Section key={g} title={`${label} (${list.length})`}>
              <div className="scroll">
                <table className="ptab">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th className="tl">Player</th>
                      <th>Pos</th>
                      <th>Age</th>
                      <th>Ht</th>
                      <th>Wt</th>
                      <th>Exp</th>
                      <th className="tl">College</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((p) => (
                      <tr key={p.id}>
                        <td>{p.jersey}</td>
                        <td className="tl">
                          {p.name}
                          {p.status && <em className="inj-tag">{p.status}</em>}
                        </td>
                        <td>{p.pos}</td>
                        <td>{p.age ?? ''}</td>
                        <td>{p.height ?? ''}</td>
                        <td>{p.weight?.replace(' lbs', '') ?? ''}</td>
                        <td>{p.exp === 0 ? 'R' : (p.exp ?? '')}</td>
                        <td className="tl">{p.college ?? ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>
          ) : null
        })}
      <p className="sample">
        {giants.coach ? `Head coach ${giants.coach}. ` : ''}Roster and depth chart from ESPN, refreshed every 20 minutes.
      </p>
    </div>
  )
}
