import { useState } from 'react'
import { Icon } from '../components/Icon'
import { VideoRow } from '../components/Social'
import { Monogram } from '../components/ui'
import { SourceBar } from '../components/SourceBar'
import { useApp } from '../state'
import { GiantsPodcasts } from './giants/GiantsPodcasts'
import { hits, TeamBar, videoTeams } from './snap/parts'

export function Watch() {
  const { feed: raw, sources: allSources, brand, snapTeams } = useApp()
  // The Snap: the picked teams' channels and videos, plus the league's own channels.
  const narrow = brand === 'snap' && snapTeams.length > 0
  const sources = narrow ? allSources.filter((s) => !s.team || snapTeams.includes(s.team)) : allSources
  const feed = narrow ? { ...raw, videos: raw.videos.filter((v) => hits(videoTeams(v), snapTeams)) } : raw
  const channels = sources.filter((s) => s.kind === 'video')
  const [ch, setCh] = useState('all')
  const videos = feed.videos.filter((v) => ch === 'all' || v.sourceId === ch)
  return (
    <div className="screen">
      {brand === 'snap' && <TeamBar />}
      <SourceBar value={ch} total={feed.videos.length} options={channels.map((c) => ({ id: c.id, label: c.name, sourceId: c.id, count: feed.videos.filter((v) => v.sourceId === c.id).length }))} onChange={setCh} />
      {brand === 'giants' && ch === 'all' && <GiantsPodcasts />}
      {videos.length ? (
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
                <small>{s.kind === 'video' ? 'YouTube' : 'Podcast'}</small>
              </span>
              <Icon name="out" size={14} />
            </a>
          ))}
      </div>
    </div>
  )
}
