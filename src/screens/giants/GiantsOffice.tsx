// Front office: the offseason in one place. Cap room, who's about to hit free
// agency, every contract on the books, the Giants' spot in the next draft and
// the transaction wire. Contracts and moves come from ESPN, cap room from Over The Cap.
import { useState } from 'react'
import { Ext } from '../../components/sport'
import { Chips, Section } from '../../components/ui'
import { draftOrder, NYG, type RosterPlayer } from '../../data/nfl'
import { Cols } from '../../components/Cols'
import { useApp } from '../../state'

type View = 'fa' | 'contracts' | 'draft' | 'moves'
const usd = (n: number) => (Math.abs(n) >= 1e6 ? `${n < 0 ? '-' : ''}$${(Math.abs(n) / 1e6).toFixed(Math.abs(n) >= 1e7 ? 1 : 2)}M` : `${n < 0 ? '-' : ''}$${Math.round(Math.abs(n) / 1e3)}K`)
const day = (iso: string) => new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' })
const GROUP: Record<string, string> = { QB: 'Offense', RB: 'Offense', FB: 'Offense', WR: 'Offense', TE: 'Offense', OT: 'Offense', G: 'Offense', C: 'Offense', PK: 'Special teams', P: 'Special teams', LS: 'Special teams' }

export function GiantsOffice() {
  const { giants } = useApp()
  const [view, setView] = useState<View>('fa')
  const season = giants.season
  const signed = giants.roster.filter((p) => p.salary && p.group !== 'ps').sort((a, b) => (b.salary ?? 0) - (a.salary ?? 0))
  const expiring = signed.filter((p) => p.through === season)
  const order = draftOrder(giants.standings)
  const slot = order.findIndex((r) => r.team.id === NYG.id) + 1
  const inPlayoffs = slot > 18
  const draftYear = giants.draftYear || season + 1
  if (!giants.roster.length) return <p className="empty">Contracts load with the next refresh.</p>

  return (
    <div className="screen nyg-office">
      <div className="recbar office-bar">
        <div>
          <b className={giants.cap && giants.cap.space < 0 ? 'neg' : ''}>{giants.cap ? usd(giants.cap.space) : '—'}</b>
          <span>{season} cap room</span>
        </div>
        <div>
          <b className={giants.cap?.next !== undefined && giants.cap.next < 0 ? 'neg' : ''}>{giants.cap?.next !== undefined ? usd(giants.cap.next) : '—'}</b>
          <span>{season + 1} cap room</span>
        </div>
        <div>
          <b>{expiring.length}</b>
          <span>Contracts up</span>
        </div>
        <div>
          <b>{slot ? (inPlayoffs ? '19-32' : `#${slot}`) : '—'}</b>
          <span>{draftYear} 1st-round pick</span>
        </div>
      </div>
      <Chips
        value={view}
        options={[
          { id: 'fa', label: `Free agents (${expiring.length})` },
          { id: 'contracts', label: 'Contracts' },
          { id: 'draft', label: 'Draft' },
          { id: 'moves', label: 'Moves' },
        ]}
        onChange={setView}
      />

      {view === 'fa' && (
        <>
          <Cols min={400} max={2} className="gap">
          {['Offense', 'Defense', 'Special teams'].map((grp) => {
            const list = expiring.filter((p) => (GROUP[p.pos] ?? 'Defense') === grp)
            return list.length ? (
              <Section key={grp} title={`${grp} (${list.length})`}>
                <Table list={list} season={season} />
              </Section>
            ) : null
          })}
          </Cols>
          <p className="legend-note">
            Players whose contracts end after the {season} season, biggest salary first. Younger players with under four seasons may be restricted or exclusive-rights free agents the Giants can keep.
          </p>
        </>
      )}

      {view === 'contracts' && (
        <>
          <div className="pair w">
            <PayBars list={signed} season={season} />
            <Table list={signed} season={season} years />
          </div>
          <p className="legend-note">{season} salary as ESPN lists it. That is cash this season, not the cap hit; signing bonuses are spread differently on the cap.</p>
        </>
      )}

      {view === 'draft' && (
        <div className="pair w">
          <Section title={`${draftYear} NFL Draft`}>
            {giants.picks?.length ? (
              <ol className="seeds draft">
                {giants.picks.map((p) => (
                  <li key={p.overall} className="seed-row me">
                    <span className="seed">{p.round}</span>
                    <span />
                    <span className="seed-team">
                      <b>
                        Round {p.round}, pick {p.pick}
                      </b>
                      <small>{p.note ?? 'Own pick'}</small>
                    </span>
                    <span className="seed-rec">#{p.overall}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="office-lead">
                {inPlayoffs ? (
                  <>
                    The Giants hold a playoff spot today, so their first-round pick would fall between <b>19 and 32</b>, set by how far they go.
                  </>
                ) : (
                  <>
                    If the season ended today the Giants would pick <b>#{slot}</b> in each round.
                  </>
                )}{' '}
                The official order with traded picks appears here once the NFL sets it.
              </p>
            )}
          </Section>
          <Section title="Top of the board today">
            <ol className="seeds draft">
              {order.slice(0, 10).map((r, i) => (
                <li key={r.team.id} className={`seed-row${r.team.id === NYG.id ? ' me' : ''}`}>
                  <span className="seed">{i + 1}</span>
                  <span className="crest xs">{r.team.abbr}</span>
                  <span className="seed-team">
                    <b>{r.team.short}</b>
                  </span>
                  <span className="seed-rec">
                    {r.w}-{r.l}
                    {r.t ? `-${r.t}` : ''}
                  </span>
                </li>
              ))}
            </ol>
          </Section>
        </div>
      )}

      {view === 'moves' && (
        <Cols className="moves" min={400} max={2} down>
          {(giants.moves ?? []).map((m, i) => (
            <div className="mv-row" key={i}>
              <span className="t">{day(m.date)}</span>
              <span>{m.text}</span>
            </div>
          ))}
          {!giants.moves?.length && <p className="empty sm">The transaction wire loads with the next refresh.</p>}
        </Cols>
      )}

      <div className="watch">
        <Ext className="watch-btn ghost" href="https://overthecap.com/salary-cap/new-york-giants">
          Over The Cap
        </Ext>
        <Ext className="watch-btn ghost" href="https://www.spotrac.com/nfl/new-york-giants/cap">
          Spotrac
        </Ext>
        <Ext className="watch-btn ghost" href="https://www.espn.com/nfl/draft/teams/_/name/nyg/new-york-giants">
          ESPN draft page
        </Ext>
      </div>
      <p className="sample">Contracts, moves and draft order from ESPN; cap room from Over The Cap{giants.cap ? '' : ' (not loaded yet)'}. Refreshed every 20 minutes.</p>
    </div>
  )
}

/** Where the money goes: this season's salaries added up by position. */
function PayBars({ list, season }: { list: RosterPlayer[]; season: number }) {
  const by = new Map<string, { sum: number; n: number }>()
  for (const p of list) {
    const pos = /^(OT|G|OG|C)$/.test(p.pos) ? 'O-line' : /^(DE|DT|NT)$/.test(p.pos) ? 'D-line' : /LB$/.test(p.pos) ? 'Linebacker' : /^(S|SS|FS)$/.test(p.pos) ? 'Safety' : ({ QB: 'Quarterback', RB: 'Running back', FB: 'Running back', WR: 'Receiver', TE: 'Tight end', CB: 'Cornerback' } as Record<string, string>)[p.pos] ?? 'Kicking'
    const cur = by.get(pos) ?? { sum: 0, n: 0 }
    by.set(pos, { sum: cur.sum + (p.salary ?? 0), n: cur.n + 1 })
  }
  const rows = [...by].sort((a, b) => b[1].sum - a[1].sum)
  const max = rows[0]?.[1].sum ?? 1
  return (
    <Section title={`${season} salaries by position`}>
      <ul className="paybars">
        {rows.map(([pos, { sum, n }]) => (
          <li key={pos}>
            <span>
              {pos} <small>{n}</small>
            </span>
            <i>
              <i style={{ width: `${(sum / max) * 100}%` }} />
            </i>
            <b>{usd(sum)}</b>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function Table({ list, season, years }: { list: RosterPlayer[]; season: number; years?: boolean }) {
  return (
    <div className="scroll">
      <table className="ptab office-t">
        <thead>
          <tr>
            <th className="tl">Player</th>
            <th>Pos</th>
            <th>Age</th>
            <th>{season} salary</th>
            {years && <th>Signed through</th>}
          </tr>
        </thead>
        <tbody>
          {list.map((p) => (
            <tr key={p.id}>
              <td className="tl">
                {p.name}
                {p.group === 'ir' && <em className="inj-tag">IR</em>}
              </td>
              <td>{p.pos}</td>
              <td>{p.age ?? ''}</td>
              <td>{usd(p.salary ?? 0)}</td>
              {years && <td className={p.through === season ? 'neg' : ''}>{p.through ?? ''}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
