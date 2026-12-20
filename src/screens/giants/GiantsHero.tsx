import { FantasyStrip } from './GiantsFantasy'
import { Meadowlands } from '../../components/RoyalBlue'
import { ordinalShort } from '../../components/sport'
import { divisionTable, lastGame, myStanding, nextGame, recordText, result } from '../../data/nfl'
import { gameDay, gameTime } from '../../lib/time'
import { useApp } from '../../state'

export function GiantsHero() {
  const { giants } = useApp()
  const me = myStanding(giants)
  const next = nextGame(giants)
  const last = lastGame(giants)
  const div = me ? divisionTable(giants.standings, me.div) : []
  const place = me ? div.findIndex((r) => r.team.id === me.team.id) + 1 : 0
  const seedText = me?.seed ? (me.seed <= 7 ? `NFC ${ordinalShort(me.seed)} seed` : 'Outside the playoffs') : ''
  const clinch: Record<string, string> = { z: 'Clinched the 1 seed', y: 'Clinched the division', x: 'Clinched a playoff spot', '*': 'Clinched the 1 seed', e: 'Eliminated' }
  return (
    <header className="hero">
      <Meadowlands height={150} />
      <div className="hero-txt">
        <h1>Royal Blue</h1>
        {me && (
          <p>
            {recordText(me)} · {ordinalShort(place)} {me.div} · {me.clinch ? clinch[me.clinch] ?? seedText : seedText}
          </p>
        )}
      </div>
      <div className="strip">
        {next && (
          <div>
            <span>{next.state === 'in' ? 'Live' : `Next · ${next.weekText}`}</span>
            <b>
              {next.state === 'in' ? `${next.us ?? 0}-${next.them ?? 0} ` : next.home ? 'vs ' : '@ '}
              {next.opp.abbr}
            </b>
            <small>{next.state === 'in' ? next.detail : `${gameDay(next.date)} ${gameTime(next.date)}`}{` · ${next.tv || 'TV TBA'}`}</small>
          </div>
        )}
        {last && (
          <div>
            <span>Last</span>
            <b className={result(last.us, last.them) === 'W' ? 'w' : 'l'}>
              {result(last.us, last.them)} {last.us}-{last.them}
            </b>
            <small>
              {last.home ? 'vs' : '@'} {last.opp.abbr}
            </small>
          </div>
        )}
        {me && (
          <div>
            <span>Division</span>
            <b>{place === 1 ? 'Leader' : me.gb && me.gb !== '-' ? `${me.gb} GB` : ordinalShort(place)}</b>
            <small>{me.divRec ? `${me.divRec} in NFC East` : me.div}</small>
          </div>
        )}
      </div>
      <FantasyStrip />
    </header>
  )
}
