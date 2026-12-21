// Giants podcasts with the newest episodes playable right in the app.
import { useState } from 'react'
import { Icon } from '../../components/Icon'
import { agoText } from '../../lib/time'
import { Cols } from '../../components/Cols'
import { useApp } from '../../state'
import './giants.css'

export function GiantsPodcasts() {
  const { giants } = useApp()
  const [playing, setPlaying] = useState<string | null>(null)
  const pods = (giants.podcasts ?? [])
    // A show that stopped publishing drops out by itself.
    .map((p) => ({ ...p, episodes: p.episodes.filter((e) => !e.date || Date.now() - new Date(e.date).getTime() < 60 * 864e5) }))
    .filter((p) => p.episodes.length)
  if (!pods.length) return null
  return (
    <section className="module pods">
      <h2 className="h2">Podcasts</h2>
      <Cols min={290} className="gap">
      {pods.map((p) => (
        <div key={p.id} className="pod">
          <h3>
            {p.link ? (
              <a href={p.link} target="_blank" rel="noreferrer">
                {p.show}
              </a>
            ) : (
              p.show
            )}
          </h3>
          <ul>
            {p.episodes.slice(0, 3).map((e) => {
              const on = playing === e.audio
              return (
                <li key={e.audio} className={on ? 'on' : ''}>
                  <button className="pod-play" onClick={() => setPlaying(on ? null : e.audio)} aria-label={on ? `Close ${e.title}` : `Play ${e.title}`}>
                    <Icon name={on ? 'close' : 'media'} size={18} />
                  </button>
                  <span>
                    <b>{e.title}</b>
                    <small>{[e.date && agoText(e.date), e.mins && `${e.mins} min`].filter(Boolean).join(' · ')}</small>
                    {on && <audio controls autoPlay preload="none" src={e.audio} />}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
      </Cols>
    </section>
  )
}
