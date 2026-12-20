// Watch: where to watch live, full rounds and matches, tour highlights, the YouTube creator scene (matches, Break 50,
// creator events), gear testers, and podcasts.
import { useState } from 'react'
import { Icon } from '../../components/Icon'
import { VideoRow } from '../../components/Social'
import { Chips, Monogram } from '../../components/ui'
import { SourceBar } from '../../components/SourceBar'
import { useApp } from '../../state'
import { FullRounds, WatchGuide, useFullRounds } from './WatchNow'

type Group = 'all' | 'full' | 'tours' | 'creators' | 'events' | 'gear'
const TOURS = /^yt-(pgatour|dpwt|kft|lpga|liv|tgl|wtgl|golfchannel|ryder|masters|pgachamp|usga|olympicgolf|nly|friedegg|golfdigest)$/
const CREATORS = /^yt-(goodgood|bryson|bob|grant|rick|finch|wesley|bryanbros|garrett|zac|midhcp)$/
/** Creator events and matches: Break 50, scrambles, creator classics, vs matches. */
const EVENT = /break \d+|scramble|creator|classic|invitational|championship|tournament|\bvs\.?\b|\bv\b|match|challenge|series|cup\b|open\b|stroke play|2v2|1v1/i

export function GolfWatch() {
  const { feed, sources } = useApp()
  const [group, setGroup] = useState<Group>('all')
  const full = useFullRounds()
  const [ch, setCh] = useState('all')
  const inGroup = (id: string, title: string) =>
    group === 'all' ||
    (group === 'full' && full.some((v) => v.sourceId === id && v.title === title)) ||
    (group === 'tours' && TOURS.test(id)) ||
    (group === 'creators' && CREATORS.test(id)) ||
    (group === 'events' && CREATORS.test(id) && EVENT.test(title)) ||
    (group === 'gear' && !!sources.find((s) => s.id === id)?.gear)
  const byGroup = feed.videos.filter((v) => inGroup(v.sourceId, v.title))
  const videos = byGroup.filter((v) => ch === 'all' || v.sourceId === ch)
  const channels = sources.filter((s) => s.kind === 'video' && byGroup.some((v) => v.sourceId === s.id))
  return (
    <div className="screen">
      <section className="module">
        <h2 className="h2">Where to watch</h2>
        <WatchGuide limit={4} />
      </section>
      <Chips
        value={group}
        options={[
          { id: 'all', label: 'All' },
          { id: 'full', label: 'Full rounds' },
          { id: 'tours', label: 'Tours & TV' },
          { id: 'creators', label: 'Creators' },
          { id: 'events', label: 'Creator events' },
          { id: 'gear', label: 'Gear' },
        ]}
        onChange={(g) => {
          setGroup(g)
          setCh('all')
        }}
      />
      {group !== 'full' && <SourceBar value={ch} total={byGroup.length} options={channels.map((c) => ({ id: c.id, label: c.name, sourceId: c.id, count: byGroup.filter((v) => v.sourceId === c.id).length }))} onChange={setCh} />}
      {group === 'full' ? (
        <FullRounds />
      ) : videos.length ? (
        <div className="videos">
          {videos.map((v) => (
            <VideoRow key={v.id} v={v} />
          ))}
        </div>
      ) : (
        <p className="empty">Videos from these channels load in the app. Tap a channel below to open it on YouTube.</p>
      )}
      <h2 className="h2">Channels & podcasts</h2>
      <div className="channels">
        {sources
          .filter((s) => s.kind === 'video' || s.kind === 'podcast')
          .map((s) => (
            <a key={s.id} className="channel" href={s.url} target="_blank" rel="noreferrer">
              <Monogram sourceId={s.id} size={30} />
              <span>
                <strong>{s.name}</strong>
                <small>{s.kind === 'video' ? (CREATORS.test(s.id) ? 'Creator' : s.gear ? 'Gear' : 'YouTube') : 'Podcast'}</small>
              </span>
              <Icon name="out" size={14} />
            </a>
          ))}
      </div>
    </div>
  )
}
