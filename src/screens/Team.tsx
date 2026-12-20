// Knicks stats: sortable player tables, team numbers with league ranks, roster.
import { useState } from 'react'
import { Ext, f1, pct, Rank } from '../components/sport'
import { Chips, Section } from '../components/ui'
import type { PlayerLine } from '../data/espn'
import { ageText } from '../data/sports'
import { useApp } from '../state'

type Tab = 'players' | 'shooting' | 'team' | 'roster'
type Col = { k: keyof PlayerLine; label: string; fmt?: (p: PlayerLine) => string; low?: boolean }

const PER_GAME: Col[] = [
  { k: 'gp', label: 'GP' },
  { k: 'gs', label: 'GS' },
  { k: 'min', label: 'MIN' },
  { k: 'pts', label: 'PTS' },
  { k: 'reb', label: 'REB' },
  { k: 'oreb', label: 'OR' },
  { k: 'dreb', label: 'DR' },
  { k: 'ast', label: 'AST' },
  { k: 'stl', label: 'STL' },
  { k: 'blk', label: 'BLK' },
  { k: 'to', label: 'TO', low: true },
  { k: 'pf', label: 'PF', low: true },
  { k: 'astTo', label: 'A/TO' },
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
]
const CARDS: [keyof PlayerLine, string][] = [
  ['pts', 'Points'],
  ['reb', 'Rebounds'],
  ['ast', 'Assists'],
  ['stl', 'Steals'],
  ['blk', 'Blocks'],
  ['tpm', '3s made'],
]

export function Team() {
  const { sports } = useApp()
  const [tab, setTab] = useState<Tab>('players')
  const players = sports.players.filter((p) => p.gp > 0)
  return (
    <div className="screen stats">
      <div className="lead-cards">
        {CARDS.map(([k, label]) => {
          const best = [...players].sort((a, b) => (b[k] as number) - (a[k] as number))[0]
          return best ? (
            <div key={k} className="lc">
              <span>{label}</span>
              <b>{f1(best[k] as number)}</b>
              <small>{best.short}</small>
            </div>
          ) : null
        })}
      </div>
      <Chips
        value={tab}
        options={[
          { id: 'players', label: 'Per game' },
          { id: 'shooting', label: 'Shooting' },
          { id: 'team', label: 'Team vs NBA' },
          { id: 'roster', label: 'Roster' },
        ]}
        onChange={setTab}
      />
      {tab === 'players' && <PlayerTable rows={players} cols={PER_GAME} initial="pts" />}
      {tab === 'shooting' && <PlayerTable rows={players.filter((p) => p.fga > 0)} cols={SHOOTING} initial="ts" />}
      {tab === 'team' && (
        <Section title="Per game, with NBA rank">
          <ul className="tstats">
            {sports.team.map((t) => (
              <li key={t.key}>
                <span>{t.label}</span>
                <b>{t.key === 'diff' && t.value > 0 ? '+' : ''}{f1(t.value)}</b>
                <Rank n={t.rank} />
                <i style={{ width: `${Math.max(4, ((31 - t.rank) / 30) * 100)}%` }} className={t.rank <= 10 ? 'good' : t.rank > 20 ? 'bad' : ''} />
              </li>
            ))}
          </ul>
          <p className="legend-note">Rank among all 30 teams. For points allowed, turnovers and fouls, lower is better.</p>
        </Section>
      )}
      {tab === 'roster' && (
        <ul className="roster-l">
          {sports.players.map((p) => (
            <li key={p.id}>
              <span className="jersey">{p.jersey}</span>
              <div>
                <strong>{p.name}</strong>
                <small>{[p.pos, p.height, p.weight, p.age && `${p.age} yrs`, p.exp !== undefined && (p.exp ? `${p.exp} yr${p.exp > 1 ? 's' : ''} exp` : 'Rookie'), p.college].filter(Boolean).join(' · ')}</small>
                {p.injury && (
                  <small className="inj-line">
                    <span className={`status ${/out/i.test(p.injury.status) ? 'out' : 'questionable'}`}>{p.injury.status}</span> {p.injury.note}
                    {p.injury.ret && ` · est. return ${p.injury.ret}`}
                  </small>
                )}
              </div>
              <span className="pline">
                {p.gp ? (
                  <>
                    <b>{f1(p.pts)}</b>/<b>{f1(p.reb)}</b>/<b>{f1(p.ast)}</b>
                  </>
                ) : (
                  'No games yet'
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="sample">
        {sports.season} season · Coach {sports.coach} · from <Ext href="https://www.espn.com/nba/team/stats/_/name/ny">ESPN</Ext>, updated {ageText(sports)}. Tap a column to sort.
      </p>
    </div>
  )
}

function PlayerTable({ rows, cols, initial }: { rows: PlayerLine[]; cols: Col[]; initial: keyof PlayerLine }) {
  const [sort, setSort] = useState<keyof PlayerLine>(initial)
  const sorted = [...rows].sort((a, b) => (b[sort] as number) - (a[sort] as number))
  const best = (c: Col) => {
    const vals = rows.filter((p) => p.gp >= Math.min(...rows.map((r) => r.gp)) && p.min >= 15).map((p) => p[c.k] as number)
    return c.low ? Math.min(...vals) : Math.max(...vals)
  }
  return (
    <div className="scroll">
      <table className="ptab">
        <thead>
          <tr>
            <th className="tl sticky">Player</th>
            {cols.map((c) => (
              <th key={c.label} className={sort === c.k ? 'srt' : ''} onClick={() => setSort(c.k)} aria-sort={sort === c.k ? 'descending' : undefined}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((p) => (
            <tr key={p.id}>
              <td className="tl sticky">
                <b>{p.short}</b> <small>{p.pos}</small>
              </td>
              {cols.map((c) => {
                const v = p[c.k] as number
                return (
                  <td key={c.label} className={(sort === c.k ? 'srt ' : '') + (p.min >= 15 && v === best(c) ? 'hi' : '')}>
                    {c.fmt ? c.fmt(p) : c.k === 'gp' || c.k === 'gs' ? v : c.label.endsWith('%') ? pct(v) : f1(v)}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
