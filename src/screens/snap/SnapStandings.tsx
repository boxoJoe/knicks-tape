// Standings: all eight divisions, each conference's playoff picture (seeds 1-7
// and the hunt), and the draft order if the season ended today. Your teams are
// highlighted.
import { useState } from 'react'
import { Chips, Empty, Section } from '../../components/ui'
import { confTable, divisionTable, draftOrder, recordText, type StandTeam } from '../../data/nfl'
import { DIVISIONS } from '../../data/snap-teams'
import { ordinalShort } from '../../components/sport'
import { Cols } from '../../components/Cols'
import { RaceStrip } from '../../components/Charts'
import { teamByAbbr } from '../../data/snap-teams'
import { useApp } from '../../state'
import { SnapCrest, TeamBar } from './parts'

const CLINCH: Record<string, string> = { z: 'top seed', '*': 'top seed', y: 'division', x: 'playoffs', e: 'out' }

export function SnapStandings() {
  const { snap, snapTeams } = useApp()
  const [view, setView] = useState<'div' | 'AFC' | 'NFC' | 'draft'>('div')
  const rows = snap.standings
  const mine = (r: StandTeam) => snapTeams.includes(r.team.abbr)
  if (!rows.length) return <p className="empty">Loading the standings…</p>
  return (
    <div className="screen sn-stand">
      <TeamBar />
      <Chips
        value={view}
        onChange={setView}
        options={[
          { id: 'div', label: 'Divisions' },
          { id: 'AFC', label: 'AFC playoff picture' },
          { id: 'NFC', label: 'NFC playoff picture' },
          { id: 'draft', label: 'Draft order' },
        ]}
      />
      <div className={view === 'div' ? 'pair w' : 'pair-off'}>
      {view !== 'draft' &&
        (view === 'div' ? (['AFC', 'NFC'] as const) : [view]).map((c) => (
          <RaceStrip
            key={c}
            title={`${c} by winning percentage. Faded teams are outside the seven playoff spots.`}
            rows={confTable(rows, c).map((r) => ({ id: r.team.id, label: r.team.abbr, pct: parseFloat(r.pct) || 0, color: teamByAbbr(r.team.abbr)?.color, me: mine(r), in: !!r.seed && r.seed <= 7 }))}
          />
        ))}
      </div>
      {view === 'div' && (
        <div className="sn-divgrid">
          {DIVISIONS.map((d) => (
            <Section key={d} title={d}>
              <table className="stand mini">
                <thead>
                  <tr>
                    <th className="tl">Team</th>
                    <th>W-L</th>
                    <th>Div</th>
                    <th>PF</th>
                    <th>PA</th>
                    <th>Strk</th>
                  </tr>
                </thead>
                <tbody>
                  {divisionTable(rows, d).map((r) => (
                    <tr key={r.team.id} className={mine(r) ? 'me' : ''}>
                      <td className="tl team-c">
                        <SnapCrest abbr={r.team.abbr} size="xs" />
                        <span>{r.team.short}</span>
                        {r.clinch && <sup className="cl" title={CLINCH[r.clinch] ?? r.clinch}>{r.clinch}</sup>}
                      </td>
                      <td>{recordText(r)}</td>
                      <td>{r.divRec}</td>
                      <td>{r.pf}</td>
                      <td>{r.pa}</td>
                      <td className={r.strk.startsWith('W') ? 'pos' : 'neg'}>{r.strk}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>
          ))}
          <p className="legend-note">z top seed · y division · x playoff spot · e eliminated</p>
        </div>
      )}
      {(view === 'AFC' || view === 'NFC') && <Picture rows={confTable(rows, view)} mine={mine} />}
      {view === 'draft' && (
        <Section title="Draft order if the season ended today">
          <Cols className="seeds draft" min={280} down>
            {draftOrder(rows).map((r, i) => (
              <div key={r.team.id} className={`seed-row${mine(r) ? ' me' : ''}`}>
                <span className="seed">{i + 1}</span>
                <SnapCrest abbr={r.team.abbr} size="xs" />
                <span className="seed-team">
                  <strong>{r.team.name}</strong>
                  <small>{r.seed && r.seed <= 7 ? `${r.conf} ${ordinalShort(r.seed)} seed` : r.div}</small>
                </span>
                <span className="seed-rec">{recordText(r)}</span>
              </div>
            ))}
          </Cols>
          <p className="legend-note">Non-playoff teams worst first, then playoff teams. Ties broken by point differential (the league uses strength of schedule).</p>
        </Section>
      )}
    </div>
  )
}

function Picture({ rows, mine }: { rows: StandTeam[]; mine: (r: StandTeam) => boolean }) {
  if (!rows.length) return <Empty>No standings yet.</Empty>
  return (
    <Section title="Seeds 1-7 make the playoffs">
      <Cols className="seeds" min={300} max={2} down>
        {rows.map((r) => (
          <div key={r.team.id} className={`seed-row${mine(r) ? ' me' : ''}${r.clinch === 'e' ? ' out' : ''}${r.seed === 7 ? ' last-in' : ''}`}>
            <span className="seed">{r.seed || '–'}</span>
            <SnapCrest abbr={r.team.abbr} size="xs" />
            <span className="seed-team">
              <strong>
                {r.team.name}
                {r.clinch && <sup className="cl">{r.clinch}</sup>}
              </strong>
              <small>
                {r.div}
                {r.seed === 1 ? ' · first-round bye' : r.seed && r.seed <= 4 ? ' · division leader' : ''}
              </small>
            </span>
            <span className="seed-rec">{recordText(r)}</span>
          </div>
        ))}
      </Cols>
    </Section>
  )
}
