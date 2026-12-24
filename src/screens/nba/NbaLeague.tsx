// The Handle: standings (conference, division, whole league), league leaders,
// every team's numbers with league ranks, and the injury report.
import { useMemo, useState } from 'react'
import { f1, Rank } from '../../components/sport'
import { Chips, Section } from '../../components/ui'
import type { StandRow } from '../../data/nba'
import { DIVISIONS, nbaTeam, nbaTeamByAbbr } from '../../data/nba-teams'
import { ago } from '../../lib/time'
import { usePosture } from '../../lib/posture'
import { CompactStand } from '../../components/CompactStand'
import { RaceStrip } from '../../components/Charts'
import { Block, Cols } from '../../components/Cols'
import { useApp } from '../../state'
import { Logo, TeamBar, usePick } from './parts'
import { InjuryList } from './NbaGame'

type View = 'both' | 'east' | 'west' | 'div' | 'league'

export function NbaStandings() {
  const { nba } = useApp()
  const pick = usePick()
  // The inner display has room for both conferences at once.
  const roomy = usePosture().posture !== 'folded'
  const [picked, setView] = useState<View>()
  const view = picked ?? (roomy ? 'both' : 'east')
  const all = [...nba.standings.east, ...nba.standings.west]
  const table = (rows: StandRow[], cuts: boolean, gbFromTop = false) => {
    const top = rows[0]
    return (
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
              <tr key={r.team.id} className={(!pick.all && pick.has(r.team.id) ? 'me ' : '') + (cuts && i === 5 ? 'cut6 ' : '') + (cuts && i === 9 ? 'cut10' : '')}>
                <td>{gbFromTop ? i + 1 : r.seed || i + 1}</td>
                <td className="tl team-c">
                  <Logo id={r.team.id} size={18} />
                  <span>{r.team.short}</span>
                </td>
                <td>{r.w}</td>
                <td>{r.l}</td>
                <td>{r.pct}</td>
                <td>{gbFromTop ? (top.w - r.w + (r.l - top.l)) / 2 || '–' : r.gb}</td>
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
    )
  }
  return (
    <div className="screen league">
      <TeamBar />
      <Chips
        value={view}
        options={[
          { id: 'both', label: 'Both' },
          { id: 'east', label: 'East' },
          { id: 'west', label: 'West' },
          { id: 'div', label: 'Divisions' },
          { id: 'league', label: 'Whole NBA' },
        ]}
        onChange={setView}
      />
      {!all.length && <p className="empty">Standings load from ESPN.</p>}
      {all.length > 0 && view !== 'div' && (
        <RaceStrip
          title="Winning percentage, in team colors. Faded teams are outside the top ten."
          rows={(view === 'east' || view === 'west' ? nba.standings[view] : all).map((r) => ({ id: r.team.id, label: r.team.abbr, pct: parseFloat(r.pct) || 0, color: nbaTeam(r.team.id)?.color, me: !pick.all && pick.has(r.team.id), in: nba.standings.east.indexOf(r) >= 0 ? nba.standings.east.indexOf(r) < 10 : nba.standings.west.indexOf(r) < 10 }))}
        />
      )}
      {view === 'both' && all.length > 0 && (
        <>
          <div className="pair">
            {(['east', 'west'] as const).map((c) => (
              <CompactStand key={c} title={c === 'east' ? 'East' : 'West'} rows={nba.standings[c]} cuts={[6, 10]} me={(id) => !pick.all && pick.has(id)} mark={(r) => <Logo id={r.team.id} size={18} />} />
            ))}
          </div>
          <p className="legend-note">1–6 are in the playoffs, 7–10 go to the play-in. Pick a conference for home, road and scoring columns.</p>
        </>
      )}
      {(view === 'east' || view === 'west') && (
        <>
          {table(nba.standings[view], true)}
          <p className="legend-note">1–6 are in the playoffs, 7–10 go to the play-in. Your teams are highlighted. Swipe for more columns.</p>
        </>
      )}
      {view === 'league' && table([...all].sort((a, b) => parseFloat(b.pct) - parseFloat(a.pct) || b.w - a.w), false, true)}
      {view === 'div' && (
        <div className="pair">
          {(['East', 'West'] as const).map((conf) => (
            <div key={conf}>
              {DIVISIONS[conf].map((d) => {
                const rows = all.filter((r) => nbaTeam(r.team.id)?.div === d).sort((a, b) => parseFloat(b.pct) - parseFloat(a.pct) || b.w - a.w)
                const gb = (r: StandRow) => (rows[0].w - r.w + (r.l - rows[0].l)) / 2 || '–'
                return <CompactStand key={d} title={`${d} · ${conf}`} rows={rows.map((r) => ({ ...r, gb: gb(r) }))} me={(id) => !pick.all && pick.has(id)} mark={(r) => <Logo id={r.team.id} size={18} />} />
              })}
            </div>
          ))}
        </div>
      )}
      <p className="sample">From ESPN{nba.updatedAt ? ` · updated ${ago(nba.updatedAt)} ago` : ''}.</p>
    </div>
  )
}

const LEADERS: [string, string][] = [
  ['pts', 'Points'],
  ['reb', 'Rebounds'],
  ['ast', 'Assists'],
  ['tpm', '3s made'],
  ['stl', 'Steals'],
  ['blk', 'Blocks'],
]
const TEAM_COLS: [string, string, boolean?][] = [
  ['avgPoints', 'PTS'],
  ['opp_avgPoints', 'OPP', true],
  ['diff', 'DIFF'],
  ['fieldGoalPct', 'FG%'],
  ['threePointPct', '3P%'],
  ['avgThreePointFieldGoalsMade', '3PM'],
  ['avgThreePointFieldGoalsAttempted', '3PA'],
  ['freeThrowPct', 'FT%'],
  ['avgFreeThrowsAttempted', 'FTA'],
  ['avgRebounds', 'REB'],
  ['avgOffensiveRebounds', 'OREB'],
  ['avgAssists', 'AST'],
  ['assistTurnoverRatio', 'A/TO'],
  ['avgSteals', 'STL'],
  ['avgBlocks', 'BLK'],
  ['avgTurnovers', 'TO', true],
  ['avgFouls', 'PF', true],
]

export function NbaStats() {
  const { nba } = useApp()
  const pick = usePick()
  const [sort, setSort] = useState('avgPoints')
  const low = TEAM_COLS.find(([k]) => k === sort)?.[2]
  const rows = useMemo(() => [...nba.league].sort((a, b) => (low ? (a.stats[sort] ?? 0) - (b.stats[sort] ?? 0) : (b.stats[sort] ?? 0) - (a.stats[sort] ?? 0))), [nba.league, sort, low])
  const rank = (k: string, v: number, lo?: boolean) => 1 + nba.league.filter((t) => (lo ? t.stats[k] < v : t.stats[k] > v)).length
  return (
    <div className="screen stats">
      <TeamBar />
      <Section title="League leaders">
        <div className="ll-grid">
          {LEADERS.filter(([k]) => nba.leaders[k]?.length).map(([k, label]) => (
            <div key={k} className="ll">
              <h4>{label}</h4>
              <ol>
                {nba.leaders[k].slice(0, 10).map((p) => {
                  const t = nbaTeamByAbbr(p.team)
                  return (
                    <li key={p.name} className={!pick.all && pick.has(t?.id) ? 'me' : ''}>
                      <span>
                        {t && <Logo id={t.id} size={14} />} {p.name} <small>{p.team}</small>
                      </span>
                      <b>{p.value.toFixed(1)}</b>
                    </li>
                  )
                })}
              </ol>
            </div>
          ))}
        </div>
      </Section>
      {!pick.all && (
        <Section title="Your teams' ranks">
          <div className="nba-ranks">
            {pick.ids.map((id) => {
              const me = nba.league.find((t) => t.team.id === id)
              if (!me) return null
              return (
                <div key={id} className="nba-rank-card" style={{ ['--tc' as string]: nbaTeam(id)?.color }}>
                  <h4>
                    <Logo id={id} size={20} /> {nbaTeam(id)?.name}
                  </h4>
                  <ul>
                    {TEAM_COLS.slice(0, 12).map(([k, l, lo]) =>
                      me.stats[k] === undefined ? null : (
                        <li key={k}>
                          <span>{l}</span>
                          <b>{f1(me.stats[k])}</b>
                          <Rank n={rank(k, me.stats[k], lo)} />
                        </li>
                      ),
                    )}
                  </ul>
                </div>
              )
            })}
          </div>
        </Section>
      )}
      <Section title="Every team, per game">
        <p className="legend-note">Tap a column to sort. OPP = points allowed.</p>
        <div className="scroll">
          <table className="ptab">
            <thead>
              <tr>
                <th className="tl sticky">Team</th>
                {TEAM_COLS.map(([k, l]) => (
                  <th key={k} className={k === sort ? 'srt' : ''} onClick={() => setSort(k)}>
                    {l}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((t, i) => (
                <tr key={t.team.id} className={!pick.all && pick.has(t.team.id) ? 'me' : ''}>
                  <td className="tl sticky">
                    <small>{i + 1}</small> <Logo id={t.team.id} size={16} /> <b>{t.team.abbr}</b>
                  </td>
                  {TEAM_COLS.map(([k]) => (
                    <td key={k} className={k === sort ? 'srt' : ''}>
                      {f1(t.stats[k] ?? NaN)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <p className="sample">From ESPN. Team numbers refresh every few hours.</p>
    </div>
  )
}

export function NbaInjuries() {
  const { nba } = useApp()
  const pick = usePick()
  const [q, setQ] = useState('')
  const teams = [...new Set(nba.injuries.map((i) => i.team))].filter((t) => pick.has(t)).sort((a, b) => (nbaTeam(a)?.name ?? '').localeCompare(nbaTeam(b)?.name ?? ''))
  const match = (s: string) => !q || s.toLowerCase().includes(q.toLowerCase())
  return (
    <div className="screen">
      <TeamBar />
      <input className="nba-search" type="search" placeholder="Find a player" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a player" />
      {teams.length === 0 && <p className="empty">No injuries listed for your teams.</p>}
      {teams.length > 0 && !nba.injuries.some((i) => pick.has(i.team) && match(i.name)) && <p className="empty">No “{q}” on the injury report.</p>}
      <Cols min={290} className="gap">
      {teams.map((id) => {
        const list = nba.injuries.filter((i) => i.team === id && match(i.name))
        if (!list.length) return null
        return (
          <Block key={id} w={list.length + 1}>
          <Section title={nbaTeam(id)?.name ?? id}>
            <InjuryList list={list.map((i) => ({ name: i.name, status: i.status, note: i.note }))} />
          </Section>
          </Block>
        )
      })}
      </Cols>
      <p className="sample">ESPN's league injury report.</p>
    </div>
  )
}
