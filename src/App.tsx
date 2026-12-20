import { useCallback, useEffect, useState } from 'react'
import { Icon } from './components/Icon'
import type { Story } from './data/types'
import { tap, thump } from './lib/haptics'
import { usePosture } from './lib/posture'
import { usePullToRefresh } from './lib/pullToRefresh'
import { useBackToClose } from './lib/backSwipe'
import { GameDay } from './screens/GameDay'
import { ParadeMark } from './components/Skyline'
import { Beat } from './screens/Beat'
import { Saved } from './screens/Saved'
import { Watch } from './screens/Watch'
import { Reader } from './screens/Reader'
import { Rumors } from './screens/Rumors'
import { Schedule } from './screens/Schedule'
import { Sources } from './screens/Sources'
import { Team } from './screens/Team'
import { League } from './screens/League'
import { Scores } from './screens/Scores'
import { Rail, Today } from './screens/Today'
import { AppProvider, useApp } from './state'

type Route = 'today' | 'scores' | 'watch' | 'beat' | 'schedule' | 'league' | 'game' | 'team' | 'rumors' | 'saved' | 'sources'

const NAV: { id: Route; label: string; icon: string; title: string }[] = [
  { id: 'today', label: 'Today', icon: 'today', title: 'Today' },
  { id: 'scores', label: 'Scores', icon: 'game', title: 'NBA scores' },
  { id: 'watch', label: 'Watch', icon: 'media', title: 'Watch' },
  { id: 'beat', label: 'The beat', icon: 'chat', title: 'The beat' },
  { id: 'schedule', label: 'Schedule', icon: 'schedule', title: 'Schedule' },
  { id: 'league', label: 'Standings', icon: 'trophy', title: 'NBA standings' },
  { id: 'game', label: 'Game Day', icon: 'tv', title: 'Game Day' },
  { id: 'team', label: 'Stats', icon: 'team', title: 'Knicks stats' },
  { id: 'rumors', label: 'Rumors', icon: 'rumor', title: 'Rumor mill' },
  { id: 'saved', label: 'Saved', icon: 'saved', title: 'Saved' },
  { id: 'sources', label: 'Sources', icon: 'sources', title: 'Sources' },
]
const TABS: Route[] = ['today', 'scores', 'beat', 'watch', 'league']
const READER_ROUTES: Route[] = ['today', 'beat', 'saved', 'rumors']

const fromHash = (): Route => {
  const h = location.hash.slice(1) as Route
  return NAV.some((n) => n.id === h) ? h : 'today'
}

// "Bing bong" – two notes, high then low. Only ever runs from a tap.
function bingBong() {
  try {
    const ctx = new AudioContext()
    ;[
      [880, 0],
      [587, 0.28],
    ].forEach(([f, t]) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'triangle'
      o.frequency.value = f
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t)
      g.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.5)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + t)
      o.stop(ctx.currentTime + t + 0.55)
    })
  } catch {
    /* audio not available */
  }
}

function Shell() {
  const { posture, tabletop, setTabletop } = usePosture()
  const [route, setRoute] = useState<Route>(fromHash)
  const [story, setStory] = useState<Story | null>(null)
  const [more, setMore] = useState(false)
  const [bb, setBb] = useState(0)
  const { refresh, feed } = useApp()
  useBackToClose(story !== null, () => setStory(null))
  const contentEl = useCallback(() => document.querySelector<HTMLElement>('.content'), [])
  const ptr = usePullToRefresh(contentEl, refresh, ['today', 'scores', 'watch', 'beat', 'schedule', 'league', 'game', 'team', 'rumors'].includes(route), tap)

  useEffect(() => {
    const on = () => setRoute(fromHash())
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setStory(null)
        setMore(false)
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  const go = (r: Route) => {
    tap()
    setMore(false)
    if (r !== route) setStory(null)
    location.hash = r
    setRoute(r)
    document.querySelector('.content')?.scrollTo({ top: 0 })
  }

  const split = posture === 'wide' && READER_ROUTES.includes(route)
  const sheet = !split && story !== null
  const open = (s: Story) => {
    tap()
    setStory(s)
  }
  const nav = NAV.find((n) => n.id === route)!

  const screen = (() => {
    switch (route) {
      case 'today':
        return <Today open={open} activeId={story?.id} wide={posture === 'wide'} />
      case 'watch':
        return <Watch />
      case 'beat':
        return <Beat open={open} activeId={story?.id} />
      case 'game':
        return <GameDay tabletop={tabletop} setTabletop={setTabletop} />
      case 'schedule':
        return <Schedule />
      case 'scores':
        return <Scores />
      case 'league':
        return <League />
      case 'team':
        return <Team />
      case 'rumors':
        return <Rumors open={open} activeId={story?.id} />
      case 'saved':
        return <Saved open={open} activeId={story?.id} />
      case 'sources':
        return <Sources />
    }
  })()

  return (
    <div className={`app ${posture}${split ? ' split' : ''}${tabletop && route === 'game' ? ' tt' : ''}`}>
      {posture !== 'folded' && (
        <nav className="side" aria-label="Sections">
          <div className="brand">
            <ParadeMark size={40} />
            <span className="brand-name">Knicks Tape</span>
          </div>
          {NAV.map((n) => (
            <button key={n.id} className={route === n.id ? 'side-btn on' : 'side-btn'} aria-current={route === n.id ? 'page' : undefined} onClick={() => go(n.id)}>
              <Icon name={n.icon} />
              <span>{n.label}</span>
            </button>
          ))}
        </nav>
      )}

      <main className="content">
        <div className={ptr.busy ? 'ptr busy' : 'ptr'} style={{ height: ptr.pull, opacity: Math.min(1, ptr.pull / 50) }} aria-live="polite">
          <span className="ptr-mark" style={{ transform: `rotate(${ptr.pull * 4}deg)` }}>
            <ParadeMark size={26} />
          </span>
          <span>{ptr.busy ? 'Refreshing…' : ptr.armed ? 'Release to refresh' : 'Pull to refresh'}</span>
          {feed.updatedAt && !ptr.busy && <small>Updated {new Date(feed.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</small>}
        </div>
        <header className={route === 'today' ? 'top floating' : 'top'}>
          <h1>{route === 'today' ? '' : nav.title}</h1>
          <button
            className="bb"
            aria-label="Bing bong"
            onClick={() => {
              bingBong()
              thump()
              setBb((n) => n + 1)
            }}
          >
            <ParadeMark size={36} />
          </button>
        </header>
        {screen}
      </main>

      {split && <aside className="pane">{!story && route === 'today' ? <Rail /> : <Reader story={story} onClose={() => setStory(null)} asSheet={false} />}</aside>}

      {sheet && (
        <>
          <div className="scrim" onClick={() => setStory(null)} />
          <Reader story={story} onClose={() => setStory(null)} asSheet />
        </>
      )}

      {posture === 'folded' && (
        <nav className="tabs" aria-label="Sections">
          {TABS.map((id) => {
            const n = NAV.find((x) => x.id === id)!
            return (
              <button key={id} className={route === id ? 'tab on' : 'tab'} aria-current={route === id ? 'page' : undefined} onClick={() => go(id)}>
                <Icon name={n.icon} />
                <span>{n.label}</span>
              </button>
            )
          })}
          <button className={!TABS.includes(route) ? 'tab on' : 'tab'} onClick={() => setMore(true)} aria-haspopup="dialog">
            <Icon name="more" />
            <span>More</span>
          </button>
        </nav>
      )}

      {more && (
        <>
          <div className="scrim" onClick={() => setMore(false)} />
          <div className="more-sheet" role="dialog" aria-label="More sections">
            <div className="grabber" />
            {NAV.filter((n) => !TABS.includes(n.id)).map((n) => (
              <button key={n.id} className="more-btn" onClick={() => go(n.id)}>
                <Icon name={n.icon} />
                {n.label}
              </button>
            ))}
          </div>
        </>
      )}

      {bb > 0 && (
        <div key={bb} className="bingbong" aria-live="polite">
          <span>BING</span>
          <span>BONG</span>
        </div>
      )}
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  )
}
