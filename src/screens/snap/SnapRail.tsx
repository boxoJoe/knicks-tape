// Right-hand column on the unfolded landscape front page: the games on now and
// coming up (your teams first), each one tap from its gamecast.
import { useApp } from '../../state'
import { GameCard, gameHas } from './parts'

export function SnapRail() {
  const { snap, snapTeams, setSnapGameId } = useApp()
  const all = snap.week?.games ?? []
  const mine = snapTeams.length ? all.filter((g) => gameHas(g, snapTeams)) : []
  const list = [...(mine.length ? mine : all)].sort((a, b) => (a.state === 'in' ? -1 : 0) - (b.state === 'in' ? -1 : 0) || a.date.localeCompare(b.date)).slice(0, 8)
  if (!list.length) return null
  return (
    <section className="module">
      <h2 className="h2">{snap.week?.label ?? 'This week'}</h2>
      <div className="nfl-cards sn-railcards">
        {list.map((g) => (
          <GameCard
            key={g.id}
            g={g}
            onOpen={() => {
              setSnapGameId(g.id)
              location.hash = 'snap-game'
            }}
          />
        ))}
      </div>
    </section>
  )
}
