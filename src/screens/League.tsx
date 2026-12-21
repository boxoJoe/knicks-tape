// Whole-NBA view: both conferences' standings, tonight's scores, league leaders.
import { useState } from 'react'
import { Crest } from '../components/sport'
import { Chips, Section } from '../components/ui'
import { ageText, isUs, type StandRow } from '../data/sports'
import { useApp } from '../state'
import { usePosture } from '../lib/posture'
import { RaceStrip } from '../components/Charts'
import { CompactStand } from '../components/CompactStand'

type View = 'both' | 'east' | 'west' | 'league'
const LEADERS: [string, string][] = [
  ['pts', 'Points'],
  ['reb', 'Rebounds'],
  ['ast', 'Assists'],
  ['tpm', '3s made'],
  ['stl', 'Steals'],
  ['blk', 'Blocks'],
]

export function League() {
  const { sports } = useApp()
  // The inner display has room for both conferences at once.
  const roomy = usePosture().posture !== 'folded'
  const [picked, setView] = useState<View>()
  const view = picked ?? (roomy ? 'both' : 'east')
  const rows: StandRow[] =
    view === 'league' || view === 'both'
      ? [...sports.standings.east, ...sports.standings.west].sort((a, b) => parseFloat(b.pct) - parseFloat(a.pct) || b.w - a.w)
      : sports.standings[view]
  const top = rows[0]
  const gb = (r: StandRow) => (view === 'league' ? ((top.w - r.w + (r.l - top.l)) / 2 || '–') : r.gb)
  return (
    <div className="screen league">
      <Chips
        value={view}
        options={[
          { id: 'both', label: 'Both' },
          { id: 'east', label: 'East' },
          { id: 'west', label: 'West' },
          { id: 'league', label: 'Whole NBA' },
        ]}
        onChange={setView}
      />
      <RaceStrip title="Winning percentage. Colored teams are in the top six." rows={rows.map((r) => ({ id: r.team.id, label: r.team.abbr, pct: parseFloat(r.pct) || 0, me: isUs(r.team.id), in: [...sports.standings.east.slice(0, 6), ...sports.standings.west.slice(0, 6)].includes(r) }))} />
      {view === 'both' && (
        <div className="pair">
          {(['east', 'west'] as const).map((c) => (
            <CompactStand key={c} title={c === 'east' ? 'East' : 'West'} rows={sports.standings[c]} cuts={[6, 10]} me={(id) => isUs(id)} mark={(r) => <Crest abbr={r.team.abbr} id={r.team.id} size="xs" />} />
          ))}
        </div>
      )}
      {view !== 'both' && (
      <div className="scroll">
        <table className="stand wide-t">
          <thead>
            <tr>
              <th>#</th>
              <th className="tl">Team</th>
              <th>W</th>
              <th>L</th>
              <th>PCT</th>
              <th>GB</th>
              <th>Home</th>
              <th>Road</th>
              <th>Conf</th>
              <th>L10</th>
              <th>Strk</th>
              <th>PPG</th>
              <th>OPP</th>
              <th>Diff</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.team.id} className={(isUs(r.team.id) ? 'me ' : '') + (view !== 'league' && i === 5 ? 'cut6 ' : '') + (view !== 'league' && i === 9 ? 'cut10' : '')}>
                <td>{i + 1}</td>
                <td className="tl team-c">
                  <Crest abbr={r.team.abbr} id={r.team.id} size="xs" />
                  <span>{r.team.short}</span>
                </td>
                <td>{r.w}</td>
                <td>{r.l}</td>
                <td>{r.pct}</td>
                <td>{gb(r)}</td>
                <td>{r.home}</td>
                <td>{r.away}</td>
                <td>{r.conf}</td>
                <td>{r.l10}</td>
                <td className={r.strk.startsWith('W') ? 'pos' : 'neg'}>{r.strk}</td>
                <td>{r.ppg}</td>
                <td>{r.opp}</td>
                <td className={r.diff.startsWith('-') ? 'neg' : 'pos'}>{r.diff}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
      {view !== 'league' && <p className="legend-note">1–6 are in the playoffs. 7–10 go to the play-in. {view === 'both' ? 'Pick a conference for home, road and scoring columns.' : 'Swipe the table for more columns.'}</p>}

      <Section title="League leaders">
        <div className="ll-grid">
          {LEADERS.filter(([k]) => sports.leaders[k]?.length).map(([k, label]) => (
            <div key={k} className="ll">
              <h4>{label}</h4>
              <ol>
                {sports.leaders[k].slice(0, roomy ? 8 : 5).map((p) => (
                  <li key={p.name} className={p.team === 'NY' ? 'me' : ''}>
                    <span>
                      {p.name} <small>{p.team}</small>
                    </span>
                    <b>{p.value.toFixed(1)}</b>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </Section>
      <p className="sample">From ESPN · updated {ageText(sports)}.</p>
    </div>
  )
}
