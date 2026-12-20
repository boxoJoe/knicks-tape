// Whole-NBA view: both conferences' standings, tonight's scores, league leaders.
import { useState } from 'react'
import { Crest, Ext } from '../components/sport'
import { Chips, Section } from '../components/ui'
import { ageText, isUs, type StandRow } from '../data/sports'
import { gameTime } from '../lib/time'
import { useApp } from '../state'

type View = 'east' | 'west' | 'league'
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
  const [view, setView] = useState<View>('east')
  const rows: StandRow[] =
    view === 'league'
      ? [...sports.standings.east, ...sports.standings.west].sort((a, b) => parseFloat(b.pct) - parseFloat(a.pct) || b.w - a.w)
      : sports.standings[view]
  const top = rows[0]
  const gb = (r: StandRow) => (view === 'league' ? ((top.w - r.w + (r.l - top.l)) / 2 || '–') : r.gb)
  return (
    <div className="screen league">
      <Chips
        value={view}
        options={[
          { id: 'east', label: 'East' },
          { id: 'west', label: 'West' },
          { id: 'league', label: 'Whole NBA' },
        ]}
        onChange={setView}
      />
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
      {view !== 'league' && <p className="legend-note">1–6 are in the playoffs. 7–10 go to the play-in. Swipe the table for more columns.</p>}

      {sports.scoreboard.length > 0 && (
        <Section title="Around the league">
          <ul className="sb-list">
            {sports.scoreboard.map((g) => (
              <li key={g.id}>
                <Ext href={g.link} className="sb-g">
                  {[g.away, g.home].map((t, i) => (
                    <span key={i} className={'sb-t' + (g.state === 'post' && (t.score ?? 0) > ((i ? g.away : g.home).score ?? 0) ? ' won' : '')}>
                      <Crest abbr={t.abbr} size="xs" />
                      <span className="sb-n">{t.name}</span>
                      <small>{t.record}</small>
                      <b>{t.score ?? ''}</b>
                    </span>
                  ))}
                  <span className="sb-s">{g.state === 'pre' ? `${gameTime(g.tipoff)}${g.tv ? ' · ' + g.tv : ''}` : g.detail}</span>
                </Ext>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="League leaders">
        <div className="ll-grid">
          {LEADERS.filter(([k]) => sports.leaders[k]?.length).map(([k, label]) => (
            <div key={k} className="ll">
              <h4>{label}</h4>
              <ol>
                {sports.leaders[k].slice(0, 5).map((p) => (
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
