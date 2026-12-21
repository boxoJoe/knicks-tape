// Standings: every division (AL East first), and the wild card race for each league.
import { useState } from 'react'
import { RaceStrip } from '../../components/Charts'
import { Chips, Empty } from '../../components/ui'
import { isUs, wildCard, type StandRow } from '../../data/nyy'
import { useApp } from '../../state'
import { Tm } from './parts'

export const nick = (name: string) => name.match(/(Red Sox|White Sox|Blue Jays)$/)?.[1] ?? name.split(' ').at(-1) ?? name
/** One dark-enough team color each, so white letters read on it. */
const MLB_COLOR: Record<string, string> = { NYY: '#0c2340', BOS: '#bd3039', TB: '#3b6ea5', TOR: '#134a8e', BAL: '#c2410c', CLE: '#00385d', DET: '#0c2c56', KC: '#004687', MIN: '#002b5c', CHW: '#3f3f46', HOU: '#c2410c', SEA: '#005c5c', TEX: '#003278', LAA: '#ba0021', ATH: '#003831', OAK: '#003831', NYM: '#c2410c', PHI: '#b3122a', ATL: '#ce1141', MIA: '#0077a8', WSH: '#ab0003', MIL: '#12284b', CHC: '#0e3386', STL: '#c41e3a', CIN: '#c6011f', PIT: '#8a6400', LAD: '#005a9c', SD: '#5c4033', SF: '#c2410c', ARI: '#a71930', COL: '#4b2e83' }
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
  const wc = wildCard(nyy.standings, lg)
  const inIds = new Set([...divs.map((d) => d.rows[0]?.id), ...wc.slice(0, 3).map((r) => r.id)])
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
      <RaceStrip title={`${lg === 'AL' ? 'American' : 'National'} League by winning percentage. Faded teams are outside the six playoff spots.`} rows={divs.flatMap((d) => d.rows).map((r) => ({ id: r.id, label: r.abbr, pct: parseFloat(r.pct) || 0, me: isUs(r.id), color: MLB_COLOR[r.abbr] ?? '#4b5563', in: inIds.has(r.id) }))} />
      <p className="gd-note">{nyy.statsSeason} season. * best record in the league, z division, y wild card, x playoff spot, e eliminated.</p>
      <div className="pair w st-nyy">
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
        <Table rows={wc.slice(0, 9)} wc />
        <p className="gd-note">Top three make the Wild Card Series. The line marks the cut.</p>
      </section>
      </div>
    </div>
  )
}
