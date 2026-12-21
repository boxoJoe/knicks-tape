// Fans: what each fan base is saying, from every team's public Bluesky fan feeds.
// During games it follows the teams on the field; otherwise your teams (or, for
// the whole league, every team's main feed).
import { useState } from 'react'
import { Crowd } from '../../components/Crowd'
import { nflCrowd } from '../../data/crowd'
import { TEAMS, teamByAbbr } from '../../data/snap-teams'
import { useApp } from '../../state'
import { teamsOf, TeamBar } from './parts'

export function SnapFans({ go }: { go: (r: string) => void }) {
  const { snap, snapTeams, setSnapGameId } = useApp()
  const live = (snap.week?.games ?? []).filter((g) => g.state === 'in')
  const [focus, setFocus] = useState<string>('')
  // Your teams; for the whole league, the teams playing right now, or else every team's main feed.
  const playing = [...new Set(live.flatMap((g) => [g.away.abbr, g.home.abbr]))]
  const abbrs = focus ? [focus] : snapTeams.length ? snapTeams : playing
  const cfg = abbrs.length ? nflCrowd(teamsOf(abbrs)) : { feeds: nflCrowd(TEAMS).feeds.filter((f) => !f.name.endsWith(' Live')) }
  const anyLive = live.some((g) => abbrs.includes(g.home.abbr) || abbrs.includes(g.away.abbr))
  return (
    <div className="screen sn-fans">
      <TeamBar />
      {live.length > 0 && (
        <section className="module">
          <h2 className="h2">On now</h2>
          <div className="sn-live-list">
            {live.map((g) => (
              <button
                key={g.id}
                className="sn-live-game"
                onClick={() => {
                  setSnapGameId(g.id)
                  go('snap-game')
                }}
              >
                <b>
                  {g.away.abbr} {g.away.score} · {g.home.abbr} {g.home.score}
                </b>
                <small>{g.detail} · gamecast and both crowds</small>
              </button>
            ))}
          </div>
        </section>
      )}
      {snapTeams.length > 1 && (
        <div className="sn-weeknav">
          <button className={focus ? 'chip' : 'chip on'} onClick={() => setFocus('')}>
            All your teams
          </button>
          {snapTeams.map((a) => (
            <button key={a} className={focus === a ? 'chip on' : 'chip'} onClick={() => setFocus(a)}>
              {teamByAbbr(a)?.short}
            </button>
          ))}
        </div>
      )}
      <Crowd brand="snap" id={`fans:${abbrs.join(',') || 'all'}`} config={cfg} live={anyLive} title={abbrs.length ? `${abbrs.map((a) => teamByAbbr(a)?.short).join(', ')} fans${anyLive ? ' · live' : ''}` : 'Fans around the league'} />
    </div>
  )
}
