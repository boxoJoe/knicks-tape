// World rankings (men's OWGR and the women's Rolex Rankings) and each tour's
// season race, built from every finished leaderboard of the season.
import { useMemo, useState } from 'react'
import { Cols } from '../../components/Cols'
import { Icon } from '../../components/Icon'
import { money, STROKE_TOURS, tourById, type OwgrRow, type SeasonRow, type TourId } from '../../data/golf'
import { useApp } from '../../state'
import { Flag, TourChips, usePlayerCard } from './parts'

function WorldTable({ rows, source, at }: { rows: OwgrRow[]; source: { name: string; url: string }; at?: string }) {
  const [q, setQ] = useState('')
  const best = Math.max(...rows.map((r) => r.avg || 0), 0.01)
  const list = rows.filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()))
  return (
    <>
      <input className="lb-search wide" type="search" placeholder="Find a player" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a player" />
      {q && !list.length && <p className="empty">No “{q}” in this ranking.</p>}
      <Cols min={270} max={3} down className="wr">
        {list.map((r) => (
          <div key={r.rank + r.name} className={r.rank <= 10 ? 'wr-row top' : 'wr-row'}>
            <b className="wr-n">{r.rank}</b>
            <span className="wr-b">
              <span>
                <b>{r.name.replace(/\s*\(.*\)/, '')}</b> {r.country && <small>{r.country}</small>}
                {r.last && r.last !== r.rank ? <small className={r.last > r.rank ? 'up' : 'down'}>{r.last > r.rank ? `▲${r.last - r.rank}` : `▼${r.rank - r.last}`}</small> : null}
              </span>
              <i style={{ width: `${(r.avg / best) * 100}%` }} />
            </span>
            <span className="wr-v">{r.avg ? r.avg.toFixed(2) : '–'}</span>
          </div>
        ))}
      </Cols>
      <p className="fine">
        Bars show average points per event. {at ? `Updated ${new Date(at).toLocaleDateString([], { month: 'short', day: 'numeric' })}. ` : ''}
        <a href={source.url} target="_blank" rel="noreferrer">
          {source.name} <Icon name="out" size={12} />
        </a>
      </p>
    </>
  )
}

function SeasonTable({ rows, tour, open }: { rows: SeasonRow[]; tour: TourId; open: (r: SeasonRow) => void }) {
  const pts = rows.some((r) => r.points > 0)
  const cash = rows.some((r) => r.earnings > 0)
  return (
    <table className="st-table">
      <thead>
        <tr>
          <th>#</th>
          <th className="l">Player</th>
          <th>Ev</th>
          <th>Wins</th>
          <th>Top 10</th>
          {pts && <th>{tour === 'pga' ? 'FedEx pts' : 'Pts'}</th>}
          {cash && <th>Money</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.id} onClick={() => open(r)} className="tap">
            <td>{i + 1}</td>
            <td className="l">
              <Flag src={r.flag} /> <b>{r.name}</b>
            </td>
            <td>{r.events}</td>
            <td>{r.wins || ''}</td>
            <td>{r.top10 || ''}</td>
            {pts && <td>{Math.round(r.points).toLocaleString()}</td>}
            {cash && <td>{money(r.earnings)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function GolfStandings() {
  const { golf } = useApp()
  const [view, setView] = useState<string>(() => (golf.owgr.length ? 'owgr' : 'pga'))
  const { card, openPlayer } = usePlayerCard()
  const rows = useMemo(() => (STROKE_TOURS.includes(view as TourId) ? golf.season[view as TourId] ?? [] : []), [golf, view])
  const t = tourById(view)
  return (
    <div className="screen golf-standings">
      <TourChips
        value={view}
        tours={STROKE_TOURS}
        extra={[
          { id: 'owgr', label: 'World · men' },
          { id: 'wwgr', label: 'World · women' },
        ]}
        onChange={setView}
      />
      {view === 'owgr' ? (
        golf.owgr.length ? (
          <WorldTable rows={golf.owgr} at={golf.owgrAt} source={{ name: 'Official World Golf Ranking', url: 'https://www.owgr.com/current-world-ranking' }} />
        ) : (
          <p className="empty">The men's world ranking arrives with the next scheduled update. Until then the PGA Tour list is under PGA.</p>
        )
      ) : view === 'wwgr' ? (
        golf.wwgr?.length ? (
          <WorldTable rows={golf.wwgr} at={golf.wwgrAt} source={{ name: "Rolex Women's World Golf Rankings", url: 'https://www.rolexrankings.com/rankings' }} />
        ) : (
          <p className="empty">The women's world ranking arrives with the next scheduled update. Until then the LPGA list is under LPGA.</p>
        )
      ) : rows.length ? (
        <>
          <p className="fine">
            {t.name} {golf.seasonYear?.[view as TourId] ?? ''} season{t.points ? ` · ${t.points} race` : ''}, from every finished event this season.
          </p>
          <SeasonTable rows={rows} tour={view as TourId} open={(r) => openPlayer(r.id, r.name, view as TourId)} />
        </>
      ) : (
        <p className="empty">No finished events yet this season.</p>
      )}
      {card}
    </div>
  )
}
