import { StoryRow } from '../components/ui'
import type { Story } from '../data/types'
import { useApp } from '../state'
import { Cols } from '../components/Cols'
import { MostCovered } from '../components/SidePane'
import { useFeed } from './Today'

export function Saved({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const app = useApp()
  const feed = useFeed('all').filter((s) => app.saved.has(s.id))
  return (
    <div className="screen">
      {feed.length === 0 ? (
        <>
          <p className="empty">Tap the bookmark on any story to save it for the train ride home.</p>
          <MostCovered open={open} limit={8} title="Worth saving: what the most outlets are covering" />
        </>
      ) : (
        <Cols className="feed">
          {feed.map((s) => (
            <StoryRow key={s.id} story={s} subscribed={app.subscribed} saved active={s.id === activeId} onOpen={() => open(s)} onSave={() => app.toggleSaved(s.id)} />
          ))}
        </Cols>
      )}
    </div>
  )
}
