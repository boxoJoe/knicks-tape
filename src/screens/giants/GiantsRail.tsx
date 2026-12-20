// Royal Blue's right-hand column on the unfolded layout: the division race and
// the injury report (this app has no social feed).
import { divisionTable, myStanding, recordText } from '../../data/nfl'
import { useApp } from '../../state'
import { InjuryList, isNyg, NflCrest } from './parts'

export function GiantsRail() {
  const { giants } = useApp()
  const me = myStanding(giants)
  const div = me ? divisionTable(giants.standings, me.div) : []
  return (
    <>
      {div.length > 0 && (
        <section className="module">
          <h2 className="h2">{me!.div}</h2>
          <table className="stand mini">
            <tbody>
              {div.map((r) => (
                <tr key={r.team.id} className={isNyg(r.team.id) ? 'me' : ''}>
                  <td className="tl team-c">
                    <NflCrest abbr={r.team.abbr} id={r.team.id} size="xs" />
                    <span>{r.team.short}</span>
                  </td>
                  <td>{recordText(r)}</td>
                  <td>{r.divRec}</td>
                  <td className={r.strk.startsWith('W') ? 'pos' : 'neg'}>{r.strk}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <section className="module">
        <h2 className="h2">Injury report ({giants.injuries.length})</h2>
        <InjuryList list={giants.injuries} limit={8} />
      </section>
    </>
  )
}
