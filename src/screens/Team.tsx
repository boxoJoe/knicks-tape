import { useState } from 'react'
import { Chips, Section } from '../components/ui'
import { getPlayers, getStandings, isSample } from '../data/repository'
import type { Player } from '../data/types'

type Tab = 'roster' | 'standings'

export function Team() {
  const [tab, setTab] = useState<Tab>('roster')
  const [sel, setSel] = useState<Player | null>(null)
  return (
    <div className="screen">
      <Chips value={tab} options={[{ id: 'roster', label: 'Roster' }, { id: 'standings', label: 'East standings' }]} onChange={setTab} />
      {tab === 'roster' ? (
        <>
          <div className="roster">
            {getPlayers().map((p) => (
              <button key={p.id} className={sel?.id === p.id ? 'pcard on' : 'pcard'} onClick={() => setSel(sel?.id === p.id ? null : p)} aria-expanded={sel?.id === p.id}>
                <span className="jersey">{p.number}</span>
                <span className="pname">{p.name}</span>
                <span className="ppos">
                  {p.pos}
                  {p.status !== 'active' && <span className={`status ${p.status}`}>{p.status === 'out' ? 'Out' : 'GTD'}</span>}
                </span>
                <span className="pline">
                  <b>{p.ppg.toFixed(1)}</b> pts <b>{p.rpg.toFixed(1)}</b> reb <b>{p.apg.toFixed(1)}</b> ast
                </span>
                {sel?.id === p.id && (
                  <span className="pmore">
                    {p.fg}% from the field{p.note ? ` · ${p.note}` : ''}
                  </span>
                )}
              </button>
            ))}
          </div>
        </>
      ) : (
        <Section title="Eastern Conference">
          <table className="stand">
            <thead>
              <tr>
                <th>#</th>
                <th>Team</th>
                <th>W-L</th>
                <th>GB</th>
                <th>Strk</th>
              </tr>
            </thead>
            <tbody>
              {getStandings().map((r, i, all) => {
                const gb = (all[0].w - r.w + (r.l - all[0].l)) / 2
                return (
                  <tr key={r.abbr} className={(r.abbr === 'NYK' ? 'me ' : '') + (i === 5 ? 'cut6 ' : '') + (i === 9 ? 'cut10' : '')}>
                    <td>{i + 1}</td>
                    <td>{r.team}</td>
                    <td>
                      {r.w}-{r.l}
                    </td>
                    <td>{gb === 0 ? '–' : gb.toFixed(1)}</td>
                    <td>{r.streak}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="legend-note">Top 6 are in. 7 through 10 go to the play-in.</p>
        </Section>
      )}
      {isSample && <p className="sample">Sample stats for the preview.</p>}
    </div>
  )
}
