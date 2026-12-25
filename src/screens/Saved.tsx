import { useMemo, useState } from 'react'
import { Chips, StoryRow } from '../components/ui'
import { KeepVideo, PostRow } from '../components/Social'
import type { SavedItem, Story } from '../data/types'
import { twinGroups } from '../data/register-twins'
import { useApp } from '../state'
import { Cols } from '../components/Cols'
import { MostCovered } from '../components/SidePane'
import { useFeed } from './Today'

type Kind = 'all' | 'stories' | 'posts' | 'videos'
const KINDS: { id: Kind; label: string; has: (i: SavedItem) => boolean }[] = [
  { id: 'all', label: 'Everything', has: () => true },
  { id: 'stories', label: 'Stories', has: (i) => !!i.story },
  { id: 'posts', label: 'Posts', has: (i) => !!i.post },
  { id: 'videos', label: 'Videos', has: (i) => !!i.video },
]

export function Saved({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const app = useApp()
  const feed = useFeed('all')
  const [picked, setPicked] = useState<Kind>('all')
  // Last saved first. A story still in the feeds shows its current version; older ones show the saved copy.
  const items = useMemo(() => {
    const live = new Map(feed.map((s) => [s.id, s]))
    const copied = new Set(app.savedItems.map((i) => i.story?.id))
    return [
      ...app.savedItems.map((i) => (i.story ? { ...i, story: live.get(i.story.id) ?? i.story } : i)),
      // saved before copies were kept: shown while the feeds still carry them
      ...feed.filter((s) => app.saved.has(s.id) && !copied.has(s.id)).map((s): SavedItem => ({ at: '', story: s })),
    ]
  }, [feed, app.savedItems, app.saved])
  // The Register: one article saved under two headlines is one row, and its bookmark clears both.
  const twins = useMemo(() => {
    const groups = app.brand === 'register' ? twinGroups(items.flatMap((i) => i.story ?? [])) : []
    return new Map(groups.filter((g) => g.length > 1).flatMap((g) => g.map((s) => [s.id, g] as const)))
  }, [items, app.brand])
  const rows = items.filter((i) => !i.story || !twins.has(i.story.id) || twins.get(i.story.id)![0].id === i.story.id)
  const kinds = KINDS.filter((k) => items.some(k.has))
  const kind = kinds.find((k) => k.id === picked) ?? KINDS[0]
  return (
    <div className="screen">
      {items.length === 0 ? (
        <>
          <p className="empty">Tap the bookmark on any story or post to save it for the train ride home.</p>
          <MostCovered open={open} limit={8} title="Worth saving: what the most outlets are covering" />
        </>
      ) : (
        <>
          {/* "Everything" plus one kind is no choice at all */}
          {kinds.length > 2 && <Chips value={kind.id} onChange={setPicked} options={kinds} />}
          <Cols className="feed saved-list">
            {rows.filter(kind.has).map(({ story: s, post, video }) =>
              s ? (
                <StoryRow key={s.id} story={s} subscribed={app.subscribed} saved active={s.id === activeId} onOpen={() => open(s)} onSave={() => (twins.get(s.id) ?? [s]).forEach(app.toggleSaved)} />
              ) : post ? (
                <div key={post.id} className="crowd-i">
                  <PostRow p={post} />
                  {post.on && (
                    <span className="crowd-on">
                      <b>YouTube</b> {post.on}
                    </span>
                  )}
                </div>
              ) : (
                video && <KeepVideo key={video.id} v={video} />
              ),
            )}
          </Cols>
        </>
      )}
    </div>
  )
}
