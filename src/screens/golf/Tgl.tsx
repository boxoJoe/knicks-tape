// TGL and WTGL: the indoor team leagues. Match scores (live every 20 seconds),
// triples and singles splits, and the standings table.
import { useState } from 'react'
import { Icon } from '../../components/Icon'
import { Chips } from '../../components/ui'
import { teamTable, type TeamMatch, type TeamSide } from '../../data/golf'
import { tvLine } from '../../data/golf-watch'
import { gameDay, gameTime } from '../../lib/time'
import { useApp } from '../../state'

function Side({ s, won }: { s: TeamSide; won: boolean }) {
  return (
    <span className={won ? 'tm-side won' : 'tm-side'}>
      <span className="tm-logo" style={{ background: s.color ?? '#333' }}>
        {s.logo ? <img src={s.logo} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.display = 'none')} /> : s.abbr}
      </span>
      <b>{s.name}</b>
    </span>
  )
}

function Match({ m }: { m: TeamMatch }) {
  const scored = m.state !== 'pre'
  return (
    <article className={`tm${m.state === 'in' ? ' live' : ''}`}>
      <header>
        <span>{m.state === 'in' ? <span className="live-dot">{m.detail || 'Live'}</span> : m.state === 'post' ? `Final${m.overtime ? ' (OT)' : ''}` : `${gameDay(m.date)} ${gameTime(m.date)}`}</span>
        <span>
          {m.playoffs ? 'Playoffs · ' : ''}
          {tvLine(m.tv, m.tour)}
        </span>
      </header>
      <div className="tm-row">
        <Side s={m.away} won={!!m.away.winner} />
        <span className="tm-score">{scored ? `${m.away.score ?? 0} – ${m.home.score ?? 0}` : 'vs'}</span>
        <Side s={m.home} won={!!m.home.winner} />
      </div>
      {scored && (m.triples || m.singles) && (
        <p className="tm-split">
          {m.triples && `Triples ${m.triples[1]}-${m.triples[0]}`}
          {m.singles && ` · Singles ${m.singles[1]}-${m.singles[0]}`}
          {m.overtime && ' · Overtime'}
        </p>
      )}
    </article>
  )
}

export function Tgl() {
  const { golf } = useApp()
  const [picked, setLg] = useState<'tgl' | 'wtgl' | null>(null)
  // Until one is tapped, the league with a match to follow (the schedule can arrive after the page opens).
  const lg = picked ?? (golf.matches.some((m) => m.tour === 'wtgl' && m.state !== 'post') && !golf.matches.some((m) => m.tour === 'tgl' && m.state === 'in') ? 'wtgl' : 'tgl')
  const list = golf.matches.filter((m) => m.tour === lg)
  const upcoming = list.filter((m) => m.state !== 'post')
  const results = list.filter((m) => m.state === 'post').reverse()
  const table = teamTable(golf.matches, lg)
  return (
    <div className="screen tgl">
      <Chips
        value={lg}
        options={[
          { id: 'tgl', label: 'TGL' },
          { id: 'wtgl', label: 'WTGL' },
        ]}
        onChange={setLg}
      />
      <p className="fine">Team golf in a simulator arena: each match is triples (alternate shot) then singles, and every hole won is a point.</p>
      <div className={upcoming.length || results.length ? 'tgl-two' : undefined}>
      {upcoming.length > 0 && (
        <section className="sec tg-up">
          <h2 className="h2">Next up</h2>
          <div className="tms">{upcoming.slice(0, 8).map((m) => <Match key={m.id} m={m} />)}</div>
        </section>
      )}
      {table.length > 0 && (
        <section className="sec tg-st">
          <h2 className="h2">Standings</h2>
          <table className="st-table">
            <thead>
              <tr>
                <th className="l">Team</th>
                <th>W</th>
                <th>L</th>
                <th>OTL</th>
                <th>Pts</th>
                <th>+/-</th>
              </tr>
            </thead>
            <tbody>
              {table.map((r) => (
                <tr key={r.abbr}>
                  <td className="l">
                    <i className="tour-dot" style={{ background: r.color }} /> <b>{r.name}</b>
                  </td>
                  <td>{r.w}</td>
                  <td>{r.l}</td>
                  <td>{r.otl}</td>
                  <td>
                    <b>{r.pts}</b>
                  </td>
                  <td>{r.holes > 0 ? `+${r.holes}` : r.holes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {results.length > 0 && (
        <section className="sec tg-re">
          <h2 className="h2">Results</h2>
          <div className="tms">{results.map((m) => <Match key={m.id} m={m} />)}</div>
        </section>
      )}
      </div>
      {!list.length && <p className="empty">No {lg.toUpperCase()} matches in the schedule right now.</p>}
      <a className="link out-link" href={lg === 'tgl' ? 'https://tglgolf.com' : 'https://www.wtgl.com'} target="_blank" rel="noreferrer">
        {lg.toUpperCase()} official site <Icon name="out" size={14} />
      </a>
    </div>
  )
}
