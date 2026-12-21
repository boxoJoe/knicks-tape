// One team at a time: where it ranks in the league, its player leaders, depth
// chart, injury report, full roster and latest moves. Any of the 32; your
// picked teams are one tap away.
import { useMemo, useState } from 'react'
import { Chips, Empty, Section } from '../../components/ui'
import { injuryRank, leagueRank, recordText, TAPE, divisionTable, type RosterPlayer } from '../../data/nfl'
import { useTeamPage } from '../../data/snap-state'
import { standingOf } from '../../data/snap'
import { DIVISIONS, teamByAbbr, TEAMS } from '../../data/snap-teams'
import { ordinalShort } from '../../components/sport'
import { ago } from '../../lib/time'
import { Cols } from '../../components/Cols'
import { useApp } from '../../state'
import { InjuryList, NflRank } from '../giants/parts'
import { SnapCrest, TeamBar, TeamSelect } from './parts'

type View = 'ranks' | 'leaders' | 'depth' | 'injuries' | 'roster' | 'moves'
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

export function SnapTeams() {
  const { snap, snapTeams } = useApp()
  const [team, setTeam] = useState('')
  const abbr = team || snapTeams[0] || ''
  const [view, setView] = useState<View>('ranks')
  const t = teamByAbbr(abbr)
  const st = abbr ? standingOf(snap, abbr) : undefined
  const div = st ? divisionTable(snap.standings, st.div) : []
  const place = st ? div.findIndex((r) => r.team.abbr === abbr) + 1 : 0
  return (
    <div className="screen sn-teampage">
      <TeamBar />
      <div className="sn-weeknav">
        {snapTeams.map((a) => (
          <button key={a} className={abbr === a ? 'chip on' : 'chip'} onClick={() => setTeam(a)}>
            {teamByAbbr(a)?.short}
          </button>
        ))}
        <TeamSelect value={abbr} onChange={setTeam} />
      </div>
      {!t ? (
        <TeamGrid pick={setTeam} />
      ) : (
        <>
          <header className="sn-teamhead" style={{ background: `linear-gradient(110deg, ${t.color}, #0b0f17 80%)` }}>
            <SnapCrest abbr={t.abbr} size="lg" />
            <span>
              <strong>{t.name}</strong>
              <small>
                {st ? `${recordText(st)} · ${ordinalShort(place)} in the ${st.div}${st.seed ? ` · ${st.conf} ${ordinalShort(st.seed)} seed` : ''}` : t.div}
              </small>
            </span>
          </header>
          <Chips
            value={view}
            onChange={setView}
            options={[
              { id: 'ranks', label: 'League ranks' },
              { id: 'leaders', label: 'Leaders' },
              { id: 'depth', label: 'Depth chart' },
              { id: 'injuries', label: `Injuries${snap.injuries[abbr]?.length ? ` (${snap.injuries[abbr].length})` : ''}` },
              { id: 'roster', label: 'Roster' },
              { id: 'moves', label: 'Moves' },
            ]}
          />
          {view === 'ranks' && <Ranks abbr={abbr} />}
          {view === 'injuries' && <Injuries abbr={abbr} />}
          {view === 'moves' && <Moves abbr={abbr} />}
          {(view === 'leaders' || view === 'depth' || view === 'roster') && <FromTeamPage abbr={abbr} view={view} />}
        </>
      )}
    </div>
  )
}

/** All 32 teams by division, best record first: tap one for its page. */
function TeamGrid({ pick }: { pick: (abbr: string) => void }) {
  const { snap } = useApp()
  const seat = (abbr: string) => {
    const st = standingOf(snap, abbr)
    return st ? divisionTable(snap.standings, st.div).findIndex((r) => r.team.abbr === abbr) : 9
  }
  return (
    <>
      <p className="legend-note">Pick a team for its league ranks, leaders, depth chart, injuries and roster.</p>
      <div className="sn-teamgrid">
        {DIVISIONS.map((d) => (
          <section key={d}>
            <h3>{d}</h3>
            {TEAMS.filter((t) => t.div === d)
              .sort((a, b) => seat(a.abbr) - seat(b.abbr))
              .map((t) => {
                const st = standingOf(snap, t.abbr)
                return (
                  <button key={t.abbr} style={{ background: `linear-gradient(100deg, ${t.color} 30%, color-mix(in srgb, ${t.color} 55%, #0b0f17))` }} onClick={() => pick(t.abbr)}>
                    <SnapCrest abbr={t.abbr} size="xs" />
                    <b>{t.short}</b>
                    {st && <small>{recordText(st)}</small>}
                  </button>
                )
              })}
          </section>
        ))}
      </div>
    </>
  )
}

function Ranks({ abbr }: { abbr: string }) {
  const { snap } = useApp()
  const me = snap.league.find((x) => x.team.abbr === abbr)
  if (!me) return <p className="empty">League stats load with the next refresh.</p>
  return (
    <>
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
                const n = leagueRank(snap.league, k, v, low)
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
      <p className="sample">Season to date, from ESPN. Ranks are out of 32 teams (1 = best).</p>
    </>
  )
}

function Injuries({ abbr }: { abbr: string }) {
  const { snap } = useApp()
  const list = useMemo(() => [...(snap.injuries[abbr] ?? [])].sort((a, b) => injuryRank(a.status) - injuryRank(b.status)), [snap.injuries, abbr])
  const week = list.filter((i) => injuryRank(i.status) < injuryRank('Injured Reserve'))
  const longTerm = list.filter((i) => injuryRank(i.status) >= injuryRank('Injured Reserve'))
  return (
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
      <p className="legend-note">ESPN's league injury report. Scratch means a healthy player left off the game-day roster. Return dates are ESPN's estimates.</p>
    </Section>
  )
}

function Moves({ abbr }: { abbr: string }) {
  const { snap } = useApp()
  const list = snap.moves.filter((m) => m.team === abbr)
  if (!list.length) return <Empty>No signings, cuts or trades on file for this team lately.</Empty>
  return (
    <Section title="Latest moves">
      <ul className="moves">
        {list.map((m, i) => (
          <li key={i}>
            <small>{ago(m.date)} ago</small> {m.text}
          </li>
        ))}
      </ul>
    </Section>
  )
}

function FromTeamPage({ abbr, view }: { abbr: string; view: 'leaders' | 'depth' | 'roster' }) {
  const { p, failed } = useTeamPage(abbr)
  const [unitName, setUnit] = useState<'Offense' | 'Defense' | 'Special teams'>('Offense')
  if (!p) return failed ? <Empty>Couldn't reach ESPN for this team. Try again in a moment.</Empty> : <p className="empty">Loading from ESPN…</p>
  if (view === 'leaders')
    return p.leaders.length ? (
      <div className="ll-grid nfl-leaders">
        {p.leaders.map((c) => (
          <div key={c.key} className="ll">
            <h4>{c.label}</h4>
            <ol>
              {c.players.slice(0, c.key === 'defensive' ? 6 : 4).map((x) => (
                <li key={x.id}>
                  <span>
                    {x.name} <small>{x.pos}</small>
                    <small className="ll-line">{x.line}</small>
                  </span>
                  <b>{x.value}</b>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    ) : (
      <Empty>ESPN has no player stats for this team yet.</Empty>
    )
  if (view === 'depth') {
    const unit = p.depth.find((d) => d.unit === unitName)
    return (
      <>
        <Chips
          value={unitName}
          onChange={setUnit}
          options={[
            { id: 'Offense', label: 'Offense' },
            { id: 'Defense', label: 'Defense' },
            { id: 'Special teams', label: 'Special teams' },
          ]}
        />
        {unit ? (
          <Section title={`${unit.unit} · ${unit.formation}`}>
            <Cols className="depth" min={280} down>
              {unit.slots.map((s) => (
                <div className="slot" key={s.pos}>
                  <span className="depth-pos" title={s.label}>
                    {s.pos.replace(/(\D)(\d)$/, '$1 $2')}
                  </span>
                  <span className="depth-names">
                    {s.players.map((pl, i) => (
                      <span key={pl.id} className={i === 0 ? 'dc-first' : ''}>
                        {pl.name}
                        {pl.inj && <em className={/out|reserve/i.test(pl.inj) ? 'out' : 'q'}>{pl.inj === 'Injured Reserve' ? 'IR' : pl.inj[0]}</em>}
                      </span>
                    ))}
                  </span>
                </div>
              ))}
            </Cols>
          </Section>
        ) : (
          <Empty>ESPN has no depth chart for this team right now.</Empty>
        )}
      </>
    )
  }
  return (
    <>
      {GROUPS.map(([g, label]) => {
        const list = p.roster.filter((x) => x.group === g).sort((a, b) => posRank(a.pos) - posRank(b.pos) || Number(a.jersey) - Number(b.jersey))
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
                  {list.map((x) => (
                    <tr key={x.id}>
                      <td>{x.jersey}</td>
                      <td className="tl">
                        {x.name}
                        {x.status && <em className="inj-tag">{x.status}</em>}
                      </td>
                      <td>{x.pos}</td>
                      <td>{x.age ?? ''}</td>
                      <td>{x.height ?? ''}</td>
                      <td>{x.weight?.replace(' lbs', '') ?? ''}</td>
                      <td>{x.exp === 0 ? 'R' : (x.exp ?? '')}</td>
                      <td className="tl">{x.college ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        ) : null
      })}
      <p className="sample">{p.coach ? `Head coach ${p.coach}. ` : ''}Roster from ESPN.</p>
    </>
  )
}
