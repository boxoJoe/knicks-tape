// Your picks, scored against real results.
import { pastEvents, upcoming, type UfcEvent } from '../../data/ufc'
import { useApp } from '../../state'

export function MyPicks({ go }: { go: (r: string) => void }) {
  const { ufc, picks } = useApp()
  const scored = (e: UfcEvent) => {
    let hit = 0
    let miss = 0
    for (const b of e.bouts) {
      const p = picks[b.id]
      if (!p || !b.result || b.result.winner === 'none') continue
      if (b.result.winner === p) hit++
      else miss++
    }
    return { hit, miss }
  }
  const past = pastEvents(ufc).map((e) => ({ e, ...scored(e) })).filter((x) => x.hit + x.miss > 0)
  const hit = past.reduce((n, x) => n + x.hit, 0)
  const miss = past.reduce((n, x) => n + x.miss, 0)
  const pending = upcoming(ufc).map((e) => ({ e, n: e.bouts.filter((b) => picks[b.id]).length }))
  return (
    <div className="screen">
      <div className="pick-score">
        <div>
          <b>{hit + miss ? Math.round((hit / (hit + miss)) * 100) : 0}%</b>
          <small>correct</small>
        </div>
        <div>
          <b className="w">{hit}</b>
          <small>right</small>
        </div>
        <div>
          <b className="l">{miss}</b>
          <small>wrong</small>
        </div>
      </div>
      {past.length > 1 && (
        <figure className="pick-hist">
          <figcaption>Every event you called: right on top, wrong below</figcaption>
          <div>
            {[...past].reverse().map(({ e, hit, miss }) => (
              <span key={e.id} title={`${e.short}: ${hit} right, ${miss} wrong`}>
                <i className="w" style={{ flexGrow: hit }} />
                <i className="l" style={{ flexGrow: miss }} />
              </span>
            ))}
          </div>
        </figure>
      )}
      <div className="pair">
      <section className="sec">
        <h2 className="h2">Coming up</h2>
        <ul className="settings">
          {pending.slice(0, 6).map(({ e, n }) => (
            <li key={e.id}>
              <div>
                <strong>{e.short}</strong>
                <span>
                  {n} of {e.bouts.length} picked
                </span>
                <span className="pick-bar" aria-hidden="true">
                  <i style={{ width: `${(n / Math.max(1, e.bouts.length)) * 100}%` }} />
                </span>
              </div>
            </li>
          ))}
        </ul>
        <button className="primary" onClick={() => go('ufc-fight')}>
          Make picks on Fight Night
        </button>
      </section>
      <section className="sec">
        <h2 className="h2">Scored</h2>
        {past.length === 0 ? (
          <p className="empty sm">Your picks are scored here as soon as the results are in.</p>
        ) : (
          <ul className="settings">
            {past.map(({ e, hit, miss }) => (
              <li key={e.id}>
                <div>
                  <strong>{e.short}</strong>
                  <span>
                    {hit} right, {miss} wrong
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>
      <p className="gd-note">Picks stay on this device.</p>
    </div>
  )
}
