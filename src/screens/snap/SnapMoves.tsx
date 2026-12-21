// Moves: the league's transactions (signings, cuts, trades, IR) from ESPN, and
// the rumor and signing chatter in the news feeds. Narrowed to your teams.
import { useState } from 'react'
import { Chips, Empty, Section, StoryRow } from '../../components/ui'
import type { Story } from '../../data/types'
import { ago } from '../../lib/time'
import { Cols } from '../../components/Cols'
import { useApp } from '../../state'
import { useFeed } from '../Today'
import { SnapCrest, TeamBar } from './parts'

export function SnapMoves({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const app = useApp()
  const [view, setView] = useState<'rumors' | 'moves'>('rumors')
  const stories = useFeed('rumor').sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  const moves = app.snap.moves.filter((m) => !app.snapTeams.length || app.snapTeams.includes(m.team))
  return (
    <div className="screen sn-moves">
      <TeamBar />
      <Chips
        value={view}
        onChange={setView}
        options={[
          { id: 'rumors', label: 'Rumors & news' },
          { id: 'moves', label: 'Official moves' },
        ]}
      />
      {view === 'rumors' && (
        <div className="feed">
          {stories.length ? (
            stories.slice(0, 80).map((s) => <StoryRow key={s.id} story={s} subscribed={app.subscribed} saved={app.saved.has(s.id)} active={s.id === activeId} onOpen={() => open(s)} onSave={() => app.toggleSaved(s.id)} />)
          ) : (
            <Empty>No signing, trade or coaching chatter in the feeds right now.</Empty>
          )}
        </div>
      )}
      {view === 'moves' && (
        <Section title="Transactions">
          {moves.length ? (
            <Cols className="moves sn-movelist" min={300}>
              {moves.map((m, i) => (
                <div className="mv-row" key={i}>
                  <SnapCrest abbr={m.team} size="xs" />
                  <span>
                    {m.text}
                    <small> · {ago(m.date)} ago</small>
                  </span>
                </div>
              ))}
            </Cols>
          ) : (
            <Empty>No moves on file for your teams lately.</Empty>
          )}
        </Section>
      )}
    </div>
  )
}
