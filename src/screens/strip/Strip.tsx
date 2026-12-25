// The Strip: the daily funnies. Today's page (your strips first, then the
// classics), every strip A to Z, the funnies news, and the cartoonists.
// Each strip opens on the publisher's own page for that day.
import { useMemo, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { Browser } from '@capacitor/browser'
import { Chips, Empty, Section, StoryRow } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { Cols } from '../../components/Cols'
import { StripArt } from '../../components/StripArt'
import { COMICS, HOME_LABEL, comicById, runsOn, shiftDay, stripUrl, type Comic } from '../../data/strip-catalog'
import type { Story } from '../../data/types'
import { useApp } from '../../state'
import { tap } from '../../lib/haptics'
import { useFeed } from '../Today'
import { routedUrl, type ReadOnRoute } from '../../lib/readOn'
import './strip.css'

const BACK_DAYS = 13

/** Opens a strip. ArcaMax and the cartoonists' sites go through Unwall when that setting is on; GoComics and
 *  Comics Kingdom pages open as they are (Settings, shared by every app). */
function openUrl(url: string, route: ReadOnRoute = 'off') {
  const target = routedUrl(url, route)
  if (route === 'shortcut' && target !== url) {
    window.location.href = target
    return
  }
  if (Capacitor.isNativePlatform()) Browser.open({ url: target, presentationStyle: 'popover' })
  else window.open(target, '_blank', 'noopener')
}

const longDate = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const shortDate = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

/** The day the reader is looking at (today, or up to two weeks back). Shared by the tabs. */
let viewing: string | null = null
function useDay() {
  const app = useApp()
  const [day, setDayState] = useState(() => (viewing && viewing <= app.stripToday && viewing >= shiftDay(app.stripToday, -BACK_DAYS) ? viewing : app.stripToday))
  const setDay = (d: string) => {
    viewing = d
    setDayState(d)
  }
  return [day > app.stripToday ? app.stripToday : day, setDay] as const
}

function useReadStrip(day: string) {
  const app = useApp()
  const read = new Set(app.readLog[day] ?? [])
  const openStrip = (c: Comic) => {
    tap()
    app.markRead(day, c.id)
    openUrl(stripUrl(c, day, app.stripToday), c.home === 'ck' || c.home === 'ck-vintage' || c.home === 'gocomics' ? 'off' : app.readOnRoute)
  }
  return { read, openStrip }
}

/** A webcomic's latest strip: inline when its license allows (xkcd) or the private reader is unlocked. */
function webImage(c: Comic, app: ReturnType<typeof useApp>) {
  const w = app.strip.web[c.id]
  if (!w) return null
  if (w.img) return { src: w.img, alt: w.alt ?? w.title, title: w.title, url: w.url }
  const priv = app.fullText[`wc:${c.id}`]
  if (priv?.[0]) return { src: priv[0], alt: priv[1] ?? w.title, title: w.title, url: w.url }
  return null
}

/** Webcomics (and strips whose cartoonists post to their own feed), newest first, ones with a picture ahead. */
function liveWebcomics(app: ReturnType<typeof useApp>) {
  const has = (c: Comic) => (webImage(c, app) ? 1 : 0)
  const when = (c: Comic) => app.strip.web[c.id]?.date ?? ''
  return COMICS.filter((c) => c.id !== 'farside' && (c.home === 'web' || app.strip.web[c.id]) && !app.stripPage.includes(c.id)).sort((a, b) => has(b) - has(a) || when(b).localeCompare(when(a)))
}

function StripCard({ c, day, read, onOpen, compact }: { c: Comic; day: string; read: boolean; onOpen: () => void; compact?: boolean }) {
  const app = useApp()
  const w = app.strip.web[c.id]
  const img = webImage(c, app)
  const dated = c.home === 'gocomics' || c.home === 'ck'
  return (
    <article className={`ts-card${read ? ' read' : ''}${compact ? ' compact' : ''}${img ? ' has-img' : ''}`} style={{ ['--c' as string]: c.color }}>
      <button className="ts-card-main" onClick={onOpen} aria-label={`${c.name}${read ? ', read' : ''}: open ${dated ? shortDate(day) : 'the latest'} strip`}>
        <span className="ts-band" aria-hidden="true" />
        <span className="ts-name">{c.name}</span>
        <span className="ts-by">{c.by}</span>
        {img ? (
          <img className="ts-web" src={img.src} alt={img.alt} title={img.alt} loading="lazy" referrerPolicy="no-referrer" />
        ) : w?.title && c.home === 'web' ? (
          <span className="ts-latest">Latest: {w.title}</span>
        ) : c.note ? (
          <span className="ts-note">{c.note}</span>
        ) : null}
        {img && <span className="ts-alt">{img.alt}</span>}
        <span className="ts-meta">
          {c.home === 'paid' ? <><Icon name="lock" size={11} /> Subscription</> : HOME_LABEL[c.home]}
          {read && <span className="ts-done"><Icon name="check" size={12} /> Read</span>}
        </span>
      </button>
    </article>
  )
}

function DayBar({ day, setDay }: { day: string; setDay: (d: string) => void }) {
  const app = useApp()
  const first = shiftDay(app.stripToday, -BACK_DAYS)
  const isToday = day === app.stripToday
  return (
    <div className="ts-daybar">
      <button className="ts-daybtn" disabled={day <= first} onClick={() => { tap(); setDay(shiftDay(day, -1)) }} aria-label="Day before">
        <Icon name="back" size={18} />
      </button>
      <span>{isToday ? 'Today' : shortDate(day)}</span>
      <button className="ts-daybtn next" disabled={isToday} onClick={() => { tap(); setDay(shiftDay(day, 1)) }} aria-label="Next day">
        <Icon name="back" size={18} />
      </button>
      {!isToday && (
        <button className="ts-today" onClick={() => { tap(); setDay(app.stripToday) }}>
          Back to today
        </button>
      )}
    </div>
  )
}

export function StripToday({ open, activeId, go, wide }: { open: (s: Story) => void; activeId?: string; go: (r: string) => void; wide?: boolean }) {
  const app = useApp()
  const [day, setDay] = useDay()
  const { read, openStrip } = useReadStrip(day)
  const news = useFeed('all').slice(0, 5)
  const sunday = new Date(`${day}T12:00:00Z`).getUTCDay() === 0
  const page = app.stripPage.map(comicById).filter((c): c is Comic => !!c && runsOn(c, day))
  const classics = COMICS.filter((c) => c.era === 'classic' && !app.stripPage.includes(c.id) && runsOn(c, day))
  const webcomics = liveWebcomics(app)
  const pageRead = page.filter((c) => read.has(c.id)).length
  const pct = page.length ? Math.round((pageRead / page.length) * 100) : 0

  return (
    <div className="screen ts-screen">
      <header className="hero ts-hero">
        <div className="ts-mast">
          <h1>The Strip</h1>
          <p>{longDate(day)}{sunday ? ' · Sunday color' : ''}</p>
        </div>
        <StripArt />
      </header>
      <DayBar day={day} setDay={setDay} />

      {page.length > 0 && (
        <div className="ts-progress" role="progressbar" aria-valuemin={0} aria-valuemax={page.length} aria-valuenow={pageRead} aria-label="Strips read on your page">
          <div className="ts-progress-bar"><span style={{ width: `${pct}%` }} /></div>
          <small>{pageRead === page.length ? 'You read your whole page. Nice.' : `${pageRead} of ${page.length} read on your page`}</small>
        </div>
      )}

      <Section title="Your page" action={<button className="ts-link" onClick={() => go('strip-all')}>Edit</button>}>
        {page.length ? (
          <div className="ts-grid">
            {page.map((c) => (
              <StripCard key={c.id} c={c} day={day} read={read.has(c.id)} onOpen={() => openStrip(c)} />
            ))}
          </div>
        ) : (
          <Empty>Your page is empty. Pick strips under All strips.</Empty>
        )}
      </Section>

      <Section title="Classics" action={<button className="ts-link" onClick={() => go('strip-classics')}>All classics</button>}>
        <div className="ts-grid compact">
          {classics.slice(0, 8).map((c) => (
            <StripCard key={c.id} c={c} day={day} read={read.has(c.id)} onOpen={() => openStrip(c)} compact />
          ))}
        </div>
      </Section>

      {!wide && webcomics.length > 0 && (
        <Section title="Webcomics">
          <div className="ts-grid compact">
            {webcomics.map((c) => (
              <StripCard key={c.id} c={c} day={day} read={read.has(c.id)} onOpen={() => openStrip(c)} compact />
            ))}
          </div>
        </Section>
      )}

      {news.length > 0 && (
        <Section title="From the funnies desk" action={<button className="ts-link" onClick={() => go('strip-news')}>More</button>}>
          <Cols className="feed" max={2}>
          {news.map((s) => (
            <StoryRow key={s.id} story={s} subscribed={app.subscribed} saved={app.saved.has(s.id)} active={s.id === activeId} onOpen={() => open(s)} onSave={() => app.toggleSaved(s)} noDek />
          ))}
          </Cols>
        </Section>
      )}

      <p className="ts-foot">
        Strips open on ArcaMax, Comics Kingdom, GoComics or the cartoonist’s own site, where they’re published. ArcaMax and cartoonists’ sites go through Unwall when that’s switched on in Settings. The lineup turns over at midnight New York time; the news and webcomics refresh once a day.
      </p>
    </div>
  )
}

export function StripClassics() {
  const app = useApp()
  const [day, setDay] = useDay()
  const { read, openStrip } = useReadStrip(day)
  const list = COMICS.filter((c) => c.era === 'classic')
  return (
    <div className="screen ts-screen">
      <p className="ts-sub">The strips that ended, still running every day: reruns from the original papers, plus vintage adventure strips.</p>
      <DayBar day={day} setDay={setDay} />
      <div className="ts-grid">
        {list.map((c) => (
          <div key={c.id} className="ts-with-star">
            <StripCard c={c} day={day} read={read.has(c.id)} onOpen={() => openStrip(c)} />
            <StarButton id={c.id} on={app.stripPage.includes(c.id)} />
          </div>
        ))}
      </div>
    </div>
  )
}

function StarButton({ id, on }: { id: string; on: boolean }) {
  const app = useApp()
  const c = comicById(id)!
  return (
    <button className={on ? 'ts-star on' : 'ts-star'} aria-pressed={on} aria-label={on ? `Take ${c.name} off your page` : `Add ${c.name} to your page`} onClick={() => { tap(); app.togglePage(id) }}>
      <Icon name="star" size={18} />
    </button>
  )
}

type F = 'all' | 'page' | 'classic' | 'modern' | 'web' | 'paid'
export function StripAll() {
  const app = useApp()
  const [day] = useDay()
  const { read, openStrip } = useReadStrip(day)
  const [f, setF] = useState<F>('all')
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    let l: Comic[] = f === 'page' ? app.stripPage.map(comicById).filter((c): c is Comic => !!c) : [...COMICS].sort((a, b) => a.name.replace(/^The /, '').localeCompare(b.name.replace(/^The /, '')))
    if (f === 'classic') l = l.filter((c) => c.era === 'classic')
    if (f === 'modern') l = l.filter((c) => c.era === 'modern' && c.home !== 'web')
    if (f === 'web') l = l.filter((c) => c.home === 'web')
    if (f === 'paid') l = l.filter((c) => c.home === 'paid')
    const t = q.trim().toLowerCase()
    if (t) l = l.filter((c) => `${c.name} ${c.by}`.toLowerCase().includes(t))
    return l
  }, [f, q, app.stripPage])
  return (
    <div className="screen ts-screen">
      <p className="ts-sub">Star a strip to put it on your page. {COMICS.length} strips; your page has {app.stripPage.length}.</p>
      <input className="ts-search" type="search" placeholder="Find a strip or cartoonist" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a strip" />
      <Chips value={f} onChange={setF} options={[{ id: 'all', label: 'All' }, { id: 'page', label: 'Your page' }, { id: 'classic', label: 'Classics' }, { id: 'modern', label: 'Modern' }, { id: 'web', label: 'Webcomics' }]} />
      <ul className="ts-list">
        {list.map((c, i) => (
          <li key={c.id} style={{ ['--c' as string]: c.color }}>
            <button className="ts-row" onClick={() => openStrip(c)}>
              <span className="ts-swatch" aria-hidden="true" />
              <span>
                <strong>{c.name}</strong>
                <small>
                  {c.by} · {c.era === 'classic' ? 'Classic' : c.home === 'web' ? 'Webcomic' : 'Modern'} · {HOME_LABEL[c.home]}
                  {c.days?.length === 1 && c.days[0] === 0 ? ' · Sundays' : ''}
                  {read.has(c.id) ? ' · read today' : ''}
                </small>
              </span>
            </button>
            {f === 'page' && (
              <span className="ts-move">
                <button onClick={() => app.movePage(c.id, -1)} disabled={i === 0} aria-label={`Move ${c.name} up`}>↑</button>
                <button onClick={() => app.movePage(c.id, 1)} disabled={i === list.length - 1} aria-label={`Move ${c.name} down`}>↓</button>
              </span>
            )}
            <StarButton id={c.id} on={app.stripPage.includes(c.id)} />
          </li>
        ))}
      </ul>
      {!list.length && <Empty>No strip matches that.</Empty>}
    </div>
  )
}

export function StripNews({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const app = useApp()
  const stories = useFeed('all')
  return (
    <div className="screen ts-screen">
      <p className="ts-sub">News from the funny pages: new strips, retirements, anniversaries and cartoonists in the news. Refreshed once a day.</p>
      <Cols className="feed" max={2}>
      {stories.map((s) => (
        <StoryRow key={s.id} story={s} subscribed={app.subscribed} saved={app.saved.has(s.id)} active={s.id === activeId} onOpen={() => open(s)} onSave={() => app.toggleSaved(s)} />
      ))}
      </Cols>
      {!stories.length && <Empty>The funnies desk fills in after the next daily update.</Empty>}
    </div>
  )
}

/** Wide screens: the rail beside Today lists today's webcomics and a reading tally. */
export function StripRail() {
  const app = useApp()
  const day = app.stripToday
  const { read, openStrip } = useReadStrip(day)
  const web = liveWebcomics(app)
  return (
    <div className="ts-rail">
      <h2 className="h2">Webcomics</h2>
      <p className="ts-sub">{app.vaultState === 'open' ? 'Newest first, read right here.' : 'Unlock the private reader in Settings to read these right here.'}</p>
      {web.map((c) => (
        <StripCard key={c.id} c={c} day={day} read={read.has(c.id)} onOpen={() => openStrip(c)} />
      ))}
    </div>
  )
}
