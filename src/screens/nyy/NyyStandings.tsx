// Standings: every division (AL East first), and the wild card race for each league.
import { useState } from 'react'
import { Chips, Empty } from '../../components/ui'
import { isUs, wildCard, type StandRow } from '../../data/nyy'
import { useApp } from '../../state'
import { Tm } from './parts'

export const nick = (name: string) => name.match(/(Red Sox|White Sox|Blue Jays)$/)?.[1] ?? name.split(' ').at(-1) ?? name
const diff = (n: number) => (n > 0 ? `+${n}` : String(n))

function Table({ rows, wc }: { rows: (StandRow & { wcgb?: string })[]; wc?: boolean }) {
  return (
    <div className="tbl-wrap">
      <table className="st-table stand-nyy">
        <thead>
          <tr>
            <th className="l">Team</th>
            <th>W</th>
            <th>L</th>
            <th>PCT</th>
            <th>{wc ? 'WCGB' : 'GB'}</th>
            <th>L10</th>
            <th>STRK</th>
            <th>DIFF</th>
            <th className="wide">Home</th>
            <th className="wide">Road</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id} className={`${isUs(r.id) ? 'us' : ''}${wc && i === 2 ? ' cut' : ''}`}>
              <td className="l">
                <Tm abbr={r.abbr} id={r.id} size="xs" /> {nick(r.name)}
                {r.clinch && <small className={r.clinch === 'e' ? 'e' : 'up'}>{r.clinch}</small>}
              </td>
              <td>{r.w}</td>
              <td>{r.l}</td>
              <td>{r.pct}</td>
              <td>{wc ? r.wcgb : r.gb}</td>
              <td>{r.l10}</td>
              <td>{r.strk}</td>
              <td className={r.diff > 0 ? 'pos' : r.diff < 0 ? 'neg' : ''}>{diff(r.diff)}</td>
              <td className="wide">{r.home}</td>
              <td className="wide">{r.away}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function NyyStandings() {
  const { nyy } = useApp()
  const [lg, setLg] = useState<'AL' | 'NL'>('AL')
  const divs = nyy.standings.filter((d) => d.league === lg).sort((a, b) => Number(b.rows.some((r) => isUs(r.id))) - Number(a.rows.some((r) => isUs(r.id))))
  if (!nyy.standings.length) return <Empty>Standings load with the next refresh.</Empty>
  return (
    <div className="screen">
      <div className="filters">
        <Chips
          value={lg}
          options={[
            { id: 'AL', label: 'American League' },
            { id: 'NL', label: 'National League' },
          ]}
          onChange={setLg}
        />
      </div>
      <p className="gd-note">{nyy.statsSeason} season. * best record in the league, z division, y wild card, x playoff spot, e eliminated.</p>
      {divs.map((d) => (
        <section key={d.name} className="sec">
          <header className="sec-h">
            <h2>{d.name}</h2>
          </header>
          <Table rows={d.rows} />
        </section>
      ))}
      <section className="sec">
        <header className="sec-h">
          <h2>{lg} wild card</h2>
        </header>
        <Table rows={wildCard(nyy.standings, lg)} wc />
        <p className="gd-note">Top three make the Wild Card Series. The line marks the cut.</p>
      </section>
    </div>
  )
}
