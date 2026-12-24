// The Handle: rosters and player stats. With no team picked, every player in
// the league in one sortable table (search by name); with teams picked, their
// rosters with bio, injuries and season numbers.
import { useMemo, useState } from 'react'
import { Ext, f1 } from '../../components/sport'
import { Chips } from '../../components/ui'
import type { NbaPlayer } from '../../data/nba'
import { nbaTeam } from '../../data/nba-teams'
import { Cols } from '../../components/Cols'
import { useApp } from '../../state'
import { Logo, TeamBar, usePick } from './parts'

type Col = { k: keyof NbaPlayer; label: string; low?: boolean; fmt?: (p: NbaPlayer) => string }
const PER_GAME: Col[] = [
  { k: 'gp', label: 'GP', fmt: (p) => String(Math.round(p.gp ?? 0)) },
  { k: 'min', label: 'MIN' },
  { k: 'pts', label: 'PTS' },
  { k: 'reb', label: 'REB' },
  { k: 'ast', label: 'AST' },
  { k: 'stl', label: 'STL' },
  { k: 'blk', label: 'BLK' },
  { k: 'to', label: 'TO', low: true },
  { k: 'fgPct', label: 'FG%' },
  { k: 'tpm', label: '3PM' },
  { k: 'tpPct', label: '3P%' },
  { k: 'ftPct', label: 'FT%' },
  { k: 'ts', label: 'TS%' },
]
const SHOOTING: Col[] = [
  { k: 'fga', label: 'FG', fmt: (p) => `${f1(p.fgm)}-${f1(p.fga)}` },
  { k: 'fgPct', label: 'FG%' },
  { k: 'tpa', label: '3P', fmt: (p) => `${f1(p.tpm)}-${f1(p.tpa)}` },
  { k: 'tpPct', label: '3P%' },
  { k: 'fta', label: 'FT', fmt: (p) => `${f1(p.ftm)}-${f1(p.fta)}` },
  { k: 'ftPct', label: 'FT%' },
  { k: 'efg', label: 'eFG%' },
  { k: 'ts', label: 'TS%' },
  { k: 'oreb', label: 'OREB' },
  { k: 'dreb', label: 'DREB' },
  { k: 'astTo', label: 'A/TO' },
  { k: 'pf', label: 'PF', low: true },
]

export function NbaPlayers() {
  const { nbaTeams, nba } = useApp()
  const pick = usePick()
  const [view, setView] = useState<'stats' | 'shooting' | 'roster'>(pick.all ? 'stats' : 'roster')
  const [sort, setSort] = useState<keyof NbaPlayer>('pts')
  const [q, setQ] = useState('')
  const [minGp, setMinGp] = useState(true)
  const injured = useMemo(() => new Map(nba.injuries.map((i) => [i.name, i])), [nba.injuries])
  const cols = view === 'shooting' ? SHOOTING : PER_GAME
  const low = cols.find((c) => c.k === sort)?.low
  const list = useMemo(() => {
    const maxGp = Math.max(1, ...nbaTeams.players.map((p) => p.gp))
    return nbaTeams.players
      .filter((p) => pick.has(p.team) && (!q || p.name.toLowerCase().includes(q.toLowerCase())) && (!minGp || !pick.all || q || p.gp >= maxGp * 0.4))
      .sort((a, b) => (low ? (a[sort] as number) - (b[sort] as number) : (b[sort] as number) - (a[sort] as number)))
  }, [nbaTeams.players, pick, q, sort, low, minGp])
  const [shown, setShown] = useState(60)

  return (
    <div className="screen stats">
      <TeamBar />
      <div className="nba-row">
        <Chips
          value={view}
          onChange={setView}
          options={[
            { id: 'stats', label: 'Per game' },
            { id: 'shooting', label: 'Shooting' },
            { id: 'roster', label: 'Rosters' },
          ]}
        />
        <input className="nba-search" type="search" placeholder="Find a player" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a player" />
      </div>
      {!nbaTeams.players.length && <p className="empty">Rosters load from ESPN.</p>}
      {view !== 'roster' ? (
        <>
          {pick.all && !q && (
            <label className="nba-toggle">
              <input type="checkbox" checked={minGp} onChange={(e) => setMinGp(e.target.checked)} /> Regulars only (played 40% of the games)
            </label>
          )}
          {q && nbaTeams.players.length > 0 && !list.length && <p className="empty">No player matches “{q}”.</p>}
          <div className="scroll">
            <table className="ptab">
              <thead>
                <tr>
                  <th className="tl sticky">Player</th>
                  {cols.map((c) => (
                    <th key={c.label} className={c.k === sort ? 'srt' : ''} onClick={() => setSort(c.k)}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.slice(0, shown).map((p, i) => (
                  <tr key={p.id}>
                    <td className="tl sticky">
                      <small>{i + 1}</small> <Logo id={p.team} size={14} /> <b>{p.short}</b> {injured.has(p.name) && <span className="inj-dot" title={injured.get(p.name)!.status}>{/out/i.test(injured.get(p.name)!.status) ? 'OUT' : 'GTD'}</span>}
                    </td>
                    {cols.map((c) => (
                      <td key={c.label} className={c.k === sort ? 'srt' : ''}>
                        {c.fmt ? c.fmt(p) : f1(p[c.k] as number)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {list.length > shown && (
            <button className="crowd-more" onClick={() => setShown((n) => n + 100)}>
              Show {Math.min(100, list.length - shown)} more players
            </button>
          )}
        </>
      ) : (
        <Rosters q={q} injured={injured} />
      )}
      <p className="sample">Season averages from ESPN. Tap a column to sort.</p>
    </div>
  )
}

function Rosters({ q, injured }: { q: string; injured: Map<string, { status: string; note: string }> }) {
  const { nbaTeams } = useApp()
  const pick = usePick()
  const teams = pick.all ? [...new Set(nbaTeams.players.map((p) => p.team))].sort((a, b) => (nbaTeam(a)?.name ?? '').localeCompare(nbaTeam(b)?.name ?? '')) : pick.ids
  const [open, setOpen] = useState<string | null>(pick.all ? null : teams[0] ?? null)
  return (
    <>
      {pick.all && <p className="legend-note">Pick teams above to open their rosters, or tap a team.</p>}
      {q && nbaTeams.players.length > 0 && !nbaTeams.players.some((p) => teams.includes(p.team) && p.name.toLowerCase().includes(q.toLowerCase())) && <p className="empty">No player matches “{q}”.</p>}
      {teams.map((id) => {
        const t = nbaTeam(id)
        const players = nbaTeams.players.filter((p) => p.team === id && (!q || p.name.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.min - a.min)
        const isOpen = !pick.all || open === id || !!q
        if (q && !players.length) return null
        return (
          <section key={id} className="sec roster-team" style={{ ['--tc' as string]: t?.color }}>
            <button className="sec-h roster-h" onClick={() => setOpen(open === id ? null : id)} aria-expanded={isOpen}>
              <h2>
                <Logo id={id} size={22} /> {t?.name}
              </h2>
              <small>
                {players.length} players{nbaTeams.coaches[id] ? ` · coach ${nbaTeams.coaches[id]}` : ''}
              </small>
            </button>
            {isOpen && (
              <Cols className="roster" min={380} max={2}>
                {players.map((p) => {
                  const inj = injured.get(p.name)
                  return (
                    <div className="li" key={p.id}>
                      {p.headshot ? <img src={p.headshot.replace('/i/headshots/', '/combiner/i?img=/i/headshots/') + '&w=96&h=70'} alt="" loading="lazy" width={48} height={35} onError={(e) => { e.currentTarget.style.visibility = 'hidden' }} /> : <span className="hs" />}
                      <span className="rp">
                        <b>
                          <span className="jn">#{p.jersey}</span> {p.name}
                        </b>
                        <small>{[p.pos, p.height, p.weight, p.age ? `${p.age} yrs` : '', p.college, p.exp !== undefined ? (p.exp ? `${p.exp} yr${p.exp > 1 ? 's' : ''} pro` : 'Rookie') : ''].filter(Boolean).join(' · ')}</small>
                        {inj && (
                          <small className="rinj">
                            <span className={`status ${/out/i.test(inj.status) ? 'out' : 'questionable'}`}>{inj.status}</span> {inj.note}
                          </small>
                        )}
                      </span>
                      <span className="rs">
                        {p.gp ? (
                          <>
                            <b>{f1(p.pts)}</b> <small>PTS</small> <b>{f1(p.reb)}</b> <small>REB</small> <b>{f1(p.ast)}</b> <small>AST</small>
                          </>
                        ) : (
                          <small>No games yet</small>
                        )}
                      </span>
                    </div>
                  )
                })}
              </Cols>
            )}
            {isOpen && t && (
              <Ext className="more-link" href={`https://www.espn.com/nba/team/roster/_/name/${t.abbr.toLowerCase()}`}>
                Full roster on ESPN →
              </Ext>
            )}
          </section>
        )
      })}
    </>
  )
}
