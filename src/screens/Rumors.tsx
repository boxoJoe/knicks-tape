import { getPlayers, getRumors, isSample } from '../data/repository'
import { ago } from '../lib/time'

const TIER = { 1: 'Top insider', 2: 'Reliable', 3: 'Speculation' } as const

export function Rumors() {
  const players = getPlayers()
  return (
    <div className="screen">
      <p className="intro">Every Knicks rumor in one place, graded by who reported it and how hot it is.</p>
      <ul className="rumors">
        {getRumors()
          .sort((a, b) => b.heat - a.heat)
          .map((r) => (
            <li key={r.id} className="rumor">
              <div className="rumor-top">
                <span className={`tier t${r.tier}`}>{TIER[r.tier]}</span>
                <span className="when">{ago(r.reportedAt)} ago</span>
              </div>
              <h3>{r.headline}</h3>
              <p>{r.detail}</p>
              <div className="heat" aria-label={`Heat ${r.heat} out of 100`}>
                <div className="heat-bar" style={{ width: `${r.heat}%` }} />
              </div>
              <div className="rumor-foot">
                <span>
                  {r.reporter} · {r.outlet}
                </span>
                {r.players.map((id) => (
                  <span key={id} className="ptag">
                    {players.find((p) => p.id === id)?.name}
                  </span>
                ))}
              </div>
            </li>
          ))}
      </ul>
      {isSample && <p className="sample">Sample tracker built from public reporting for the preview.</p>}
    </div>
  )
}
