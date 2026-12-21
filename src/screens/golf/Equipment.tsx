// Equipment: new clubs, balls and tech from the big makers, tour bags (WITB),
// reviews from the gear sites and videos from testers and the OEMs.
import { useMemo, useState } from 'react'
import { Cols } from '../../components/Cols'
import { Icon } from '../../components/Icon'
import { VideoRow } from '../../components/Social'
import { StoryRow } from '../../components/ui'
import { OEMS } from '../../data/golf-sources'
import { rankStories } from '../../data/repository'
import { sourceById } from '../../data/sources'
import type { Story } from '../../data/types'
import { tap } from '../../lib/haptics'
import { useApp } from '../../state'

const WITB = /witb|what'?s in the bag|in the bag|bag (check|of)|spotted|tour van|tour truck|prototype/i
const REVIEW = /review|tested|test:|vs\.? |comparison|best (drivers?|irons?|wedges?|putters?|balls?)|ranked|buyer'?s guide|fitting/i

type View = 'all' | 'tour' | 'review' | string

export function Equipment({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const app = useApp()
  const [view, setView] = useState<View>('all')
  const gear = useMemo(() => rankStories(app.feed.stories, app.enabled).filter((s) => s.tags.includes('gear') || sourceById(s.sourceId).gear), [app.feed, app.enabled])
  const oem = OEMS.find((o) => o.id === view)
  const list = gear.filter((s) => {
    const t = `${s.title} ${s.dek ?? ''}`
    if (view === 'tour') return WITB.test(t)
    if (view === 'review') return REVIEW.test(t)
    if (oem) return oem.re.test(t)
    return true
  })
  const videos = app.feed.videos.filter((v) => sourceById(v.sourceId).gear && (!oem || oem.re.test(`${v.title} ${v.description}`) || v.sourceId.includes(oem.id)))
  const counts = (re: RegExp) => gear.filter((s) => re.test(`${s.title} ${s.dek ?? ''}`)).length
  const chips: { id: string; label: string; n: number }[] = [
    { id: 'all', label: 'All gear', n: gear.length },
    { id: 'tour', label: 'Tour bags', n: counts(WITB) },
    { id: 'review', label: 'Reviews', n: counts(REVIEW) },
    ...OEMS.map((o) => ({ id: o.id, label: o.name, n: counts(o.re) })),
  ]
  return (
    <div className="screen gear">
      <div className="chips" role="tablist">
        {chips
          .filter((c) => c.n > 0 || c.id === 'all' || c.id === view)
          .map((c) => (
            <button
              key={c.id}
              role="tab"
              aria-selected={view === c.id}
              className={view === c.id ? 'chip on' : 'chip'}
              onClick={() => {
                tap()
                setView(c.id)
              }}
            >
              {c.label}
              {c.id !== 'all' && <small> {c.n}</small>}
            </button>
          ))}
      </div>
      {videos.length > 0 && (
        <section className="sec">
          <h2 className="h2">{oem ? `${oem.name} on video` : 'Latest gear videos'}</h2>
          <div className="videos hscroll">
            {videos.slice(0, 10).map((v) => (
              <VideoRow key={v.id} v={v} compact />
            ))}
          </div>
        </section>
      )}
      <section className="sec">
        <h2 className="h2">{oem ? `${oem.name} news` : view === 'tour' ? "What's in the bag" : view === 'review' ? 'Reviews and tests' : 'Equipment news'}</h2>
        {list.length ? (
          <Cols className="feed" min={320} max={2}>
            {list.map((s) => (
              <StoryRow key={s.id} noDek story={s} subscribed={app.subscribed} saved={app.saved.has(s.id)} active={s.id === activeId} onOpen={() => open(s)} onSave={() => app.toggleSaved(s.id)} />
            ))}
          </Cols>
        ) : (
          <p className="empty">No gear stories here right now.</p>
        )}
      </section>
      <section className="sec">
        <h2 className="h2">Club makers and tools</h2>
        <div className="channels">
          {OEMS.filter((o) => !['putters', 'shafts'].includes(o.id)).map((o) => (
            <a key={o.id} className="channel" href={o.site} target="_blank" rel="noreferrer">
              <span>
                <strong>{o.name}</strong>
                <small>Official site</small>
              </span>
              <Icon name="out" size={14} />
            </a>
          ))}
          <a className="channel" href="https://www.usga.org" target="_blank" rel="noreferrer">
            <span>
              <strong>USGA</strong>
              <small>Equipment rules and conforming lists</small>
            </span>
            <Icon name="out" size={14} />
          </a>
        </div>
      </section>
    </div>
  )
}
