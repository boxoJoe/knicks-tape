// Stats: team leaders, sortable hitting and pitching tables for the whole
// roster, the 40-man roster by position, and a player card for anyone tapped
// (season, career, advanced numbers, the latest note and recent games).
import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Chips, Empty, Section } from '../../components/ui'
import { ip, statNum, type Player } from '../../data/nyy'
import { useBackToClose } from '../../lib/backSwipe'
import { ago } from '../../lib/time'
import { useApp } from '../../state'

type View = 'leaders' | 'hitting' | 'pitching' | 'roster'
const BAT_COLS = ['GP', 'AB', 'R', 'H', '2B', 'HR', 'RBI', 'BB', 'SO', 'SB', 'AVG', 'OBP', 'SLG', 'OPS', 'WAR']
const PIT_COLS = ['GP', 'GS', 'W', 'L', 'ERA', 'IP', 'K', 'BB', 'WHIP', 'K/BB', 'SV', 'HLD', 'WAR']
const LOW_BETTER = new Set(['ERA', 'WHIP', 'L', 'BB', 'H', 'R', 'ER', 'BLSV'])
const GROUPS: [Player['group'], string][] = [
  ['P', 'Pitchers'],
  ['C', 'Catchers'],
  ['IF', 'Infielders'],
  ['OF', 'Outfielders'],
  ['DH', 'Designated hitters'],
]

const hitters = (r: Player[]) => r.filter((p) => p.bat && statNum(p.bat.AB) > 0)
const pitchers = (r: Player[]) => r.filter((p) => p.pit && ip(p.pit.IP) > 0)

export function NyyStats() {
  const { nyy } = useApp()
  const [view, setView] = useState<View>('leaders')
  const [open, setOpen] = useState<Player | null>(null)
  if (!nyy.roster.length) return <Empty>The roster loads with the next refresh.</Empty>
  return (
    <div className="screen">
      <div className="filters">
        <Chips<View>
          value={view}
          options={[
            { id: 'leaders', label: 'Leaders' },
            { id: 'hitting', label: 'Hitting' },
            { id: 'pitching', label: 'Pitching' },
            { id: 'roster', label: 'Roster' },
          ]}
          onChange={setView}
        />
      </div>
      <p className="gd-note">{nyy.statsSeason} regular season, players on the current roster. Tap anyone for their card.</p>
      {view === 'leaders' && <Leaders roster={nyy.roster} onOpen={setOpen} />}
      {view === 'hitting' && <StatTable rows={hitters(nyy.roster)} cols={BAT_COLS} pick={(p) => p.bat!} initial="OPS" onOpen={setOpen} />}
      {view === 'pitching' && <StatTable rows={pitchers(nyy.roster)} cols={PIT_COLS} pick={(p) => p.pit!} initial="IP" onOpen={setOpen} />}
      {view === 'roster' && <Roster roster={nyy.roster} onOpen={setOpen} />}
      {open && <PlayerCard p={open} onClose={() => setOpen(null)} season={nyy.statsSeason} />}
    </div>
  )
}

function Leaders({ roster, onOpen }: { roster: Player[]; onOpen: (p: Player) => void }) {
  const bat = hitters(roster)
  const pit = pitchers(roster)
  const qualB = bat.filter((p) => statNum(p.bat!.AB) >= 150)
  const qualP = pit.filter((p) => ip(p.pit!.IP) >= 40)
  const top = (list: Player[], get: (p: Player) => string | undefined, low = false) =>
    list
      .filter((p) => Number.isFinite(statNum(get(p))))
      .sort((a, b) => (low ? statNum(get(a)) - statNum(get(b)) : statNum(get(b)) - statNum(get(a))))
      .slice(0, 3)
  const cards: { label: string; list: Player[]; get: (p: Player) => string | undefined }[] = [
    { label: 'Home runs', list: top(bat, (p) => p.bat?.HR), get: (p) => p.bat?.HR },
    { label: 'OPS', list: top(qualB, (p) => p.bat?.OPS), get: (p) => p.bat?.OPS },
    { label: 'Batting average', list: top(qualB, (p) => p.bat?.AVG), get: (p) => p.bat?.AVG },
    { label: 'RBI', list: top(bat, (p) => p.bat?.RBI), get: (p) => p.bat?.RBI },
    { label: 'Stolen bases', list: top(bat, (p) => p.bat?.SB), get: (p) => p.bat?.SB },
    { label: 'WAR (hitters)', list: top(bat, (p) => p.bat?.WAR), get: (p) => p.bat?.WAR },
    { label: 'ERA', list: top(qualP, (p) => p.pit?.ERA, true), get: (p) => p.pit?.ERA },
    { label: 'Strikeouts', list: top(pit, (p) => p.pit?.K), get: (p) => p.pit?.K },
    { label: 'Wins', list: top(pit, (p) => p.pit?.W), get: (p) => p.pit?.W },
    { label: 'WHIP', list: top(qualP, (p) => p.pit?.WHIP, true), get: (p) => p.pit?.WHIP },
    { label: 'Saves', list: top(pit, (p) => p.pit?.SV), get: (p) => p.pit?.SV },
    { label: 'WAR (pitchers)', list: top(pit, (p) => p.pit?.WAR), get: (p) => p.pit?.WAR },
  ]
  return (
    <div className="leader-grid">
      {cards
        .filter((c) => c.list.length)
        .map((c) => (
          <section key={c.label} className="leader-card">
            <h3>{c.label}</h3>
            <ol>
              {c.list.map((p, i) => (
                <li key={p.id}>
                  <button onClick={() => onOpen(p)}>
                    <span className="lc-name">
                      {i === 0 ? <b>{p.name}</b> : p.name}
                      <small>#{p.jersey} {p.pos}</small>
                    </span>
                    <span className={i === 0 ? 'lc-val first' : 'lc-val'}>{c.get(p)}</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        ))}
    </div>
  )
}

function StatTable({ rows, cols, pick, initial, onOpen }: { rows: Player[]; cols: string[]; pick: (p: Player) => Record<string, string>; initial: string; onOpen: (p: Player) => void }) {
  const [sort, setSort] = useState(initial)
  const [dir, setDir] = useState<1 | -1>(LOW_BETTER.has(initial) ? 1 : -1)
  const sorted = useMemo(() => {
    const v = (p: Player) => (sort === 'IP' ? ip(pick(p).IP) : statNum(pick(p)[sort]))
    return [...rows].sort((a, b) => {
      const x = v(a)
      const y = v(b)
      if (!Number.isFinite(x)) return 1
      if (!Number.isFinite(y)) return -1
      return (x - y) * dir
    })
  }, [rows, sort, dir, pick])
  const click = (c: string) => {
    if (c === sort) setDir((d) => (d === 1 ? -1 : 1))
    else {
      setSort(c)
      setDir(LOW_BETTER.has(c) ? 1 : -1)
    }
  }
  return (
    <div className="tbl-wrap">
      <table className="st-table stats-nyy">
        <thead>
          <tr>
            <th className="l sticky">Player</th>
            {cols.map((c) => (
              <th key={c} aria-sort={c === sort ? (dir === 1 ? 'ascending' : 'descending') : undefined}>
                <button className={c === sort ? 'sort on' : 'sort'} onClick={() => click(c)}>
                  {c}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((p) => (
            <tr key={p.id} className="tap" onClick={() => onOpen(p)}>
              <td className="l sticky">
                {p.short} <small>{p.pos}</small>
              </td>
              {cols.map((c) => (
                <td key={c} className={c === sort ? 'on' : ''}>
                  {pick(p)[c] ?? ''}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Roster({ roster, onOpen }: { roster: Player[]; onOpen: (p: Player) => void }) {
  return (
    <>
      {GROUPS.map(([g, label]) => {
        const list = roster.filter((p) => p.group === g).sort((a, b) => Number(a.jersey) - Number(b.jersey))
        if (!list.length) return null
        return (
          <Section key={g} title={`${label} · ${list.length}`}>
            <div className="yg-roster">
              {list.map((p) => (
                <button key={p.id} className="roster-row" onClick={() => onOpen(p)}>
                  <span className="num">{p.jersey}</span>
                  <span className="rb">
                    <strong>{p.name}</strong>
                    <small>
                      {p.pos} · B/T {p.bats}/{p.throws}
                      {p.age ? ` · ${p.age}` : ''}
                      {p.exp !== undefined ? ` · ${p.exp ? `${p.exp} yrs` : 'Rookie'}` : ''}
                    </small>
                  </span>
                  <span className="rs">{p.injury ? <i className="badge injury">{p.injury.status}</i> : p.group === 'P' && p.pit ? `${p.pit.ERA} ERA` : p.bat ? `${p.bat.AVG} / ${p.bat.HR} HR` : ''}</span>
                </button>
              ))}
            </div>
          </Section>
        )
      })}
    </>
  )
}

const LINE_BAT = ['GP', 'AB', 'H', 'HR', 'RBI', 'R', 'SB', 'BB', 'SO', 'AVG', 'OBP', 'SLG', 'OPS', 'WAR']
const LINE_PIT = ['GP', 'GS', 'W', 'L', 'ERA', 'IP', 'K', 'BB', 'WHIP', 'SV', 'HLD', 'WAR']
function LineTable({ title, line, cols }: { title: string; line?: Record<string, string>; cols: string[] }) {
  if (!line) return null
  const c = cols.filter((k) => line[k] !== undefined && line[k] !== '--')
  return (
    <div className="tbl-wrap">
      <table className="st-table">
        <thead>
          <tr>
            <th className="l" />
            {c.map((k) => (
              <th key={k}>{k}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="l">
              <b>{title}</b>
            </td>
            {c.map((k) => (
              <td key={k}>{line[k]}</td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  )
}

export function PlayerCard({ p, onClose, season }: { p: Player; onClose: () => void; season: number }) {
  const { nyyExtras, wantPlayerExtra } = useApp()
  useBackToClose(true, onClose)
  useEffect(() => wantPlayerExtra(p.id), [p.id, wantPlayerExtra])
  const x = nyyExtras[p.id]
  const pitcher = p.group === 'P'
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="more-sheet pcard-nyy" role="dialog" aria-label={p.name}>
        <div className="grabber" />
        <header className="pc-head">
          <img src={`https://a.espncdn.com/i/headshots/mlb/players/full/${p.id}.png`} alt="" loading="lazy" onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')} />
          <div>
            <span className="pc-num">#{p.jersey}</span>
            <h2>{p.name}</h2>
            <p>
              {p.pos} · Bats {p.bats}, throws {p.throws}
              {p.age ? ` · Age ${p.age}` : ''}
            </p>
            <p>{[p.born, p.exp !== undefined ? (p.exp ? `${p.exp} MLB seasons` : 'Rookie') : ''].filter(Boolean).join(' · ')}</p>
            {p.injury && (
              <p className="pc-inj">
                {p.injury.status}
                {p.injury.detail ? `: ${p.injury.detail}` : ''}
              </p>
            )}
          </div>
          <button className="close-x" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </header>
        <LineTable title={`${season}`} line={pitcher ? p.pit : p.bat} cols={pitcher ? LINE_PIT : LINE_BAT} />
        <LineTable title="Career" line={pitcher ? p.pitCareer : p.batCareer} cols={pitcher ? LINE_PIT : LINE_BAT} />
        {!pitcher && p.adv && <LineTable title="Advanced" line={p.adv} cols={['OWAR', 'ISOP', 'RC/27', 'BB/PA', 'BB/K', 'AB/HR', 'GO/FO']} />}
        {pitcher && p.xpit && <LineTable title="More" line={p.xpit} cols={['K/9', 'QS', 'CG', 'SHO', 'P/I', 'G/F', 'IRS', 'RSUP']} />}
        {x?.news && (
          <Section title="Latest">
            <p className="pc-note">
              <b>{x.news.headline}</b> {x.news.story}
              {x.news.date && <small> · {ago(x.news.date)} ago</small>}
            </p>
          </Section>
        )}
        {x && x.log.length > 0 && (
          <Section title="Recent games">
            <div className="tbl-wrap">
              <table className="st-table">
                <thead>
                  <tr>
                    <th className="l">Game</th>
                    {Object.keys(x.log[0].line).map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {x.log.map((g, i) => (
                    <tr key={i}>
                      <td className="l">
                        {g.date ? new Date(g.date).toLocaleDateString([], { month: 'numeric', day: 'numeric' }) : ''} {g.opp} <small>{g.result}</small>
                      </td>
                      {Object.values(g.line).map((v, j) => (
                        <td key={j}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        )}
        <a className="watch-btn" href={`https://www.espn.com/mlb/player/_/id/${p.id}`} target="_blank" rel="noreferrer">
          <Icon name="out" size={16} /> Full player page
        </a>
      </div>
    </>
  )
}
