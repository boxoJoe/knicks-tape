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
import { BRANDS, initialBrand, rememberBrand, type Brand } from './brand'
import { OctagonMark } from './components/Octagon'
import { FightNight } from './screens/ufc/FightNight'
import { Events } from './screens/ufc/Events'
import { Rankings } from './screens/ufc/Rankings'
import { Fighters } from './screens/ufc/Fighters'
import { MyPicks } from './screens/ufc/MyPicks'
import { GripMark } from './components/Course'
import { Leaderboard } from './screens/golf/Leaderboard'
import { GolfSchedule } from './screens/golf/Schedule'
import { GolfStandings } from './screens/golf/Standings'
import { Tgl } from './screens/golf/Tgl'
import { Equipment } from './screens/golf/Equipment'
import { GolfWatch } from './screens/golf/GolfWatch'
import { MyPlayers } from './screens/golf/MyPlayers'
import { RegisterMark } from './screens/register/parts'
import { Briefing, RegisterRail } from './screens/register/Briefing'
import { Wire } from './screens/register/Wire'
import { Congress } from './screens/register/Congress'
import { Hearings } from './screens/register/Hearings'
import { Elections } from './screens/register/Elections'
import { World } from './screens/register/World'
import { Signals } from './screens/register/Signals'

type Route =
  | 'today' | 'scores' | 'watch' | 'beat' | 'schedule' | 'league' | 'game' | 'team' | 'rumors' | 'saved' | 'sources'
  | 'ufc' | 'ufc-fight' | 'ufc-events' | 'ufc-beat' | 'ufc-watch' | 'ufc-rankings' | 'ufc-fighters' | 'ufc-picks' | 'ufc-rumors' | 'ufc-saved' | 'ufc-sources'
  | 'golf' | 'golf-board' | 'golf-schedule' | 'golf-standings' | 'golf-tgl' | 'golf-gear' | 'golf-watch' | 'golf-beat' | 'golf-mine' | 'golf-saved' | 'golf-sources'
  | 'reg' | 'reg-wire' | 'reg-congress' | 'reg-hearings' | 'reg-elections' | 'reg-world' | 'reg-signals' | 'reg-beat' | 'reg-saved' | 'reg-sources'
type NavItem = { id: Route; label: string; icon: string; title: string }

const KNICKS_NAV: NavItem[] = [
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
const UFC_NAV: NavItem[] = [
  { id: 'ufc', label: 'Today', icon: 'today', title: 'Today' },
  { id: 'ufc-fight', label: 'Fight Night', icon: 'tv', title: 'Fight Night' },
  { id: 'ufc-events', label: 'Events', icon: 'schedule', title: 'Events & results' },
  { id: 'ufc-beat', label: 'The beat', icon: 'chat', title: 'The beat' },
  { id: 'ufc-watch', label: 'Watch', icon: 'media', title: 'Watch' },
  { id: 'ufc-rankings', label: 'Rankings', icon: 'trophy', title: 'UFC rankings' },
  { id: 'ufc-fighters', label: 'Fighters', icon: 'team', title: 'Fighters' },
  { id: 'ufc-picks', label: 'My picks', icon: 'check', title: 'My picks' },
  { id: 'ufc-rumors', label: 'Rumors', icon: 'rumor', title: 'Booking rumors' },
  { id: 'ufc-saved', label: 'Saved', icon: 'saved', title: 'Saved' },
  { id: 'ufc-sources', label: 'Sources', icon: 'sources', title: 'Sources' },
]
const GOLF_NAV: NavItem[] = [
  { id: 'golf', label: 'Today', icon: 'today', title: 'Today' },
  { id: 'golf-board', label: 'Leaderboard', icon: 'flag', title: 'Leaderboard' },
  { id: 'golf-gear', label: 'Gear', icon: 'club', title: 'Equipment' },
  { id: 'golf-watch', label: 'Watch', icon: 'media', title: 'Watch' },
  { id: 'golf-schedule', label: 'Schedule', icon: 'schedule', title: 'Schedule & results' },
  { id: 'golf-standings', label: 'Rankings', icon: 'trophy', title: 'Rankings & season races' },
  { id: 'golf-tgl', label: 'TGL', icon: 'grid', title: 'TGL & WTGL' },
  { id: 'golf-mine', label: 'My players', icon: 'star', title: 'My players' },
  { id: 'golf-beat', label: 'The beat', icon: 'chat', title: 'The beat' },
  { id: 'golf-saved', label: 'Saved', icon: 'saved', title: 'Saved' },
  { id: 'golf-sources', label: 'Sources', icon: 'sources', title: 'Sources' },
]
// The Register: news, politics and world affairs. Reading first, not video.
const REGISTER_NAV: NavItem[] = [
  { id: 'reg', label: 'Briefing', icon: 'today', title: 'Briefing' },
  { id: 'reg-wire', label: 'Live wire', icon: 'wire', title: 'Live wire' },
  { id: 'reg-congress', label: 'Congress', icon: 'capitol', title: 'Congress & White House' },
  { id: 'reg-world', label: 'World', icon: 'globe', title: 'World' },
  { id: 'reg-signals', label: 'Signals', icon: 'pulse', title: 'Signals' },
  { id: 'reg-hearings', label: 'Hearings', icon: 'gavel', title: 'Hearings & testimony' },
  { id: 'reg-elections', label: 'Elections', icon: 'ballot', title: 'Elections' },
  { id: 'reg-beat', label: 'The beat', icon: 'chat', title: 'The beat' },
  { id: 'reg-saved', label: 'Saved', icon: 'saved', title: 'Saved' },
  { id: 'reg-sources', label: 'Sources', icon: 'sources', title: 'Sources' },
]
const LAYOUT: Record<Brand, { nav: NavItem[]; tabs: Route[]; reader: Route[]; home: Route }> = {
  knicks: { nav: KNICKS_NAV, tabs: ['today', 'scores', 'beat', 'watch', 'league'], reader: ['today', 'beat', 'saved', 'rumors'], home: 'today' },
  ufc: { nav: UFC_NAV, tabs: ['ufc', 'ufc-fight', 'ufc-events', 'ufc-beat', 'ufc-watch'], reader: ['ufc', 'ufc-beat', 'ufc-saved', 'ufc-rumors'], home: 'ufc' },
  golf: { nav: GOLF_NAV, tabs: ['golf', 'golf-board', 'golf-gear', 'golf-watch', 'golf-standings'], reader: ['golf', 'golf-beat', 'golf-saved', 'golf-gear'], home: 'golf' },
  register: { nav: REGISTER_NAV, tabs: ['reg', 'reg-wire', 'reg-congress', 'reg-world', 'reg-signals'], reader: ['reg', 'reg-wire', 'reg-congress', 'reg-world', 'reg-signals', 'reg-hearings', 'reg-elections', 'reg-beat', 'reg-saved'], home: 'reg' },
}

const fromHash = (brand: Brand): Route => {
  const h = location.hash.slice(1) as Route
  const L = LAYOUT[brand]
  return L.nav.some((n) => n.id === h) ? h : L.home
}

function BrandMark({ brand, size }: { brand: Brand; size: number }) {
  return brand === 'ufc' ? <OctagonMark size={size} /> : brand === 'golf' ? <GripMark size={size} /> : brand === 'register' ? <RegisterMark size={size} /> : <ParadeMark size={size} />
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

function Shell({ brand, switchTo }: { brand: Brand; switchTo: (b: Brand) => void }) {
  const { posture, tabletop, setTabletop } = usePosture()
  const L = LAYOUT[brand]
  const NAV = L.nav
  const TABS = L.tabs
  const READER_ROUTES = L.reader
  const [route, setRoute] = useState<Route>(() => fromHash(brand))
  const [picker, setPicker] = useState(false)
  const [story, setStory] = useState<Story | null>(null)
  const [more, setMore] = useState(false)
  const [bb, setBb] = useState(0)
  const { refresh, feed } = useApp()
  useBackToClose(story !== null, () => setStory(null))
  const contentEl = useCallback(() => document.querySelector<HTMLElement>('.content'), [])
  const ptr = usePullToRefresh(contentEl, refresh, !['saved', 'sources', 'ufc-saved', 'ufc-sources', 'ufc-picks', 'golf-saved', 'golf-sources', 'golf-mine', 'reg-saved', 'reg-sources'].includes(route), tap)
  // The logo: bing bong, then the app switcher.
  const onLogo = () => {
    bingBong()
    thump()
    setBb((n) => n + 1)
    setMore(false)
    setPicker(true)
  }

  useEffect(() => {
    const on = () => setRoute(fromHash(brand))
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [brand])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setStory(null)
        setMore(false)
        setPicker(false)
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
      case 'ufc-sources':
      case 'golf-sources':
      case 'reg-sources':
        return <Sources />
      case 'reg':
        return <Briefing open={open} activeId={story?.id} wide={posture === 'wide'} go={(r) => go(r as Route)} />
      case 'reg-wire':
        return <Wire open={open} activeId={story?.id} />
      case 'reg-congress':
        return <Congress open={open} activeId={story?.id} />
      case 'reg-hearings':
        return <Hearings open={open} activeId={story?.id} />
      case 'reg-elections':
        return <Elections open={open} activeId={story?.id} />
      case 'reg-world':
        return <World open={open} activeId={story?.id} />
      case 'reg-signals':
        return <Signals open={open} activeId={story?.id} />
      case 'reg-beat':
        return <Beat open={open} activeId={story?.id} />
      case 'reg-saved':
        return <Saved open={open} activeId={story?.id} />
      case 'golf':
        return <Today open={open} activeId={story?.id} wide={posture === 'wide'} />
      case 'golf-board':
        return <Leaderboard wide={posture !== 'folded'} />
      case 'golf-schedule':
        return <GolfSchedule go={(r) => go(r as Route)} />
      case 'golf-standings':
        return <GolfStandings />
      case 'golf-tgl':
        return <Tgl />
      case 'golf-gear':
        return <Equipment open={open} activeId={story?.id} />
      case 'golf-watch':
        return <GolfWatch />
      case 'golf-beat':
        return <Beat open={open} activeId={story?.id} />
      case 'golf-mine':
        return <MyPlayers />
      case 'golf-saved':
        return <Saved open={open} activeId={story?.id} />
      case 'ufc':
        return <Today open={open} activeId={story?.id} wide={posture === 'wide'} />
      case 'ufc-fight':
        return <FightNight tabletop={tabletop} setTabletop={setTabletop} go={(r) => go(r as Route)} />
      case 'ufc-events':
        return <Events />
      case 'ufc-beat':
        return <Beat open={open} activeId={story?.id} />
      case 'ufc-watch':
        return <Watch />
      case 'ufc-rankings':
        return <Rankings />
      case 'ufc-fighters':
        return <Fighters />
      case 'ufc-picks':
        return <MyPicks go={(r) => go(r as Route)} />
      case 'ufc-rumors':
        return <Rumors open={open} activeId={story?.id} />
      case 'ufc-saved':
        return <Saved open={open} activeId={story?.id} />
    }
  })()

  return (
    <div className={`app ${brand} ${posture}${split ? ' split' : ''}${tabletop && (route === 'game' || route === 'ufc-fight') ? ' tt' : ''}`}>
      {posture !== 'folded' && (
        <nav className="side" aria-label="Sections">
          <button className="brand" onClick={onLogo} aria-label={`${BRANDS[brand].name}: bing bong, switch apps`} aria-haspopup="dialog">
            <BrandMark brand={brand} size={40} />
            <span className="brand-name">{BRANDS[brand].name}</span>
          </button>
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
            <BrandMark brand={brand} size={26} />
          </span>
          <span>{ptr.busy ? 'Refreshing…' : ptr.armed ? 'Release to refresh' : 'Pull to refresh'}</span>
          {feed.updatedAt && !ptr.busy && <small>Updated {new Date(feed.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</small>}
        </div>
        <header className={route === L.home ? 'top floating' : 'top'}>
          <h1>{route === L.home ? '' : nav.title}</h1>
          <button className="bb" aria-label="Bing bong, switch apps" aria-haspopup="dialog" onClick={onLogo}>
            <BrandMark brand={brand} size={36} />
          </button>
        </header>
        {screen}
      </main>

      {split && <aside className="pane">{!story && route === L.home ? brand === 'register' ? <RegisterRail go={(r) => go(r as Route)} /> : <Rail /> : <Reader story={story} onClose={() => setStory(null)} asSheet={false} />}</aside>}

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

      {picker && (
        <>
          <div className="scrim" onClick={() => setPicker(false)} />
          <div className="more-sheet switcher" role="dialog" aria-label="Switch apps">
            <div className="grabber" />
            <h2 className="h2">Switch apps</h2>
            {(Object.keys(BRANDS) as Brand[]).map((b) => (
              <button
                key={b}
                className={b === brand ? 'switch-app on' : 'switch-app'}
                aria-current={b === brand || undefined}
                onClick={() => {
                  tap()
                  setPicker(false)
                  if (b !== brand) switchTo(b)
                }}
              >
                <BrandMark brand={b} size={44} />
                <span>
                  <strong>{BRANDS[b].name}</strong>
                  <small>{b === 'ufc' ? 'Fight cards, results, rankings, MMA news' : b === 'golf' ? 'Leaderboards, every tour, gear, full events' : b === 'register' ? 'News, politics, Congress, elections, world affairs' : 'Knicks news, scores, Game Day'}</small>
                </span>
                {b === brand && <Icon name="check" size={20} />}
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
  const [brand, setBrand] = useState<Brand>(initialBrand)
  useEffect(() => rememberBrand(brand), [brand])
  const switchTo = (b: Brand) => {
    history.replaceState(null, '', `#${LAYOUT[b].home}`)
    setBrand(b)
  }
  return (
    <AppProvider key={brand} brand={brand}>
      <Shell brand={brand} switchTo={switchTo} />
    </AppProvider>
  )
}
