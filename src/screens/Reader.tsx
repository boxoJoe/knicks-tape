import { useEffect, useState } from 'react'
import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'
import { Icon } from '../components/Icon'
import { browserParse, canExtract, extractText, webGet } from '../data/extract'
import { fetcher } from '../data/feeds'
import { load, save } from '../lib/storage'
import { AccessBadge, Monogram } from '../components/ui'
import { sourceById } from '../data/sources'
import type { Story } from '../data/types'
import { agoText } from '../lib/time'
import { useApp } from '../state'
import { routedUrl, type ReadOnRoute } from '../lib/readOn'

const CTA: Record<string, string> = { video: 'Watch on', podcast: 'Listen on', social: 'Open on' }

// Reader mode: fetch the story's page and keep only the text (cached per story).
function useReaderText(story: Story | null) {
  const [state, setState] = useState<{ id?: string; body?: string[]; loading?: boolean }>({})
  useEffect(() => {
    if (!story) return
    const src = sourceById(story.sourceId)
    // Native app and dev use real networking; the website asks the publisher directly.
    const get = fetcher() ?? (import.meta.env.MODE === 'preview' ? null : webGet)
    if (!get || !canExtract(story, src)) return setState({})
    let alive = true
    setState({ id: story.id, loading: true })
    ;(async () => {
      const key = `article.${story.id}`
      let body = await load<string[] | null>(key, null)
      if (!body) {
        body = await extractText(story.url, get, browserParse).catch(() => null)
        if (body) save(key, body)
      }
      if (alive) setState({ id: story.id, body: body ?? undefined })
    })()
    return () => {
      alive = false
    }
  }, [story])
  return state.id === story?.id ? state : {}
}

/** Shown under an excerpt when the private reader is locked on this device: unlock without leaving the story. */
function UnlockHere() {
  const app = useApp()
  const [draft, setDraft] = useState('')
  return (
    <form
      className="vault reader-unlock"
      onSubmit={(e) => {
        e.preventDefault()
        app.setReaderKey(draft.trim())
      }}
    >
      <p className="excerpt-note">{app.vaultState === 'wrong' ? 'That passphrase did not work. Try again.' : 'Full articles are locked on this device. Enter your reader passphrase once to open them here.'}</p>
      <div className="vault-row">
        <input type="password" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Passphrase" aria-label="Reader passphrase" autoComplete="current-password" />
        <button className="primary" type="submit" disabled={!draft.trim()}>
          Unlock
        </button>
      </div>
    </form>
  )
}

function openOriginal(e: React.MouseEvent, url: string, route: ReadOnRoute) {
  // Shortcuts: a shortcuts:// link. Leaving the page for it hands it to iOS, which opens the Shortcuts app
  // (in the iOS app, Capacitor passes non-web links to the system the same way).
  if (route === 'shortcut') {
    e.preventDefault()
    window.location.href = url
    return
  }
  // In the iOS app, open in SFSafariViewController (has Safari Reader + your logins).
  if (Capacitor.isNativePlatform()) {
    e.preventDefault()
    Browser.open({ url, presentationStyle: 'popover' })
  }
}

export function Reader({ story, onClose, asSheet }: { story: Story | null; onClose: () => void; asSheet: boolean }) {
  const app = useApp()
  const reader = useReaderText(story)
  const missing = !!story && !story.full && !app.fullText[story.id] && app.vaultState === 'open'
  const refreshVault = app.refreshVault
  useEffect(() => {
    if (missing) refreshVault()
  }, [missing, story?.id, refreshVault])
  if (!story)
    return (
      <div className="reader empty-reader">
        <Icon name="today" size={40} />
        <p>Pick a story. It opens here, next to the feed.</p>
      </div>
    )
  const s = sourceById(story.sourceId)
  const pulled = reader.body ?? app.fullText[story.id]
  const body = pulled ?? story.body
  const full = !!pulled || story.full
  const locked = s.access !== 'free' && !app.subscribed.has(s.id)
  const vaultLocked = app.vaultState === 'locked' || app.vaultState === 'wrong'
  // Why there is only an excerpt, in plain words.
  const why = s.agg === 'gnews' ? `This headline comes from Google News, which hides the article's address, so only ${story.outlet ?? 'the publisher'} can show the text.` : s.access !== 'free' ? '' : `${story.outlet ?? s.name} did not give its text to the reader for this story.`
  // "Read on" for articles goes where Settings says (videos, podcasts and posts open as usual,
  // and so do sources marked "I subscribe", which open straight in the subscriber's account).
  const route: ReadOnRoute = s.kind === 'video' || s.kind === 'podcast' || s.kind === 'social' || app.subscribed.has(s.id) ? 'off' : app.readOnRoute
  const outUrl = routedUrl(story.url, route)
  const players = app.sports.players.filter((p) => story.players?.includes(p.key))
  return (
    <div className={asSheet ? 'reader sheet' : 'reader'} role={asSheet ? 'dialog' : undefined} aria-modal={asSheet || undefined} aria-label={story.title}>
      <div className="reader-bar">
        <button className="icon-btn" onClick={onClose} aria-label="Close">
          <Icon name={asSheet ? 'back' : 'close'} />
        </button>
        <button className={app.saved.has(story.id) ? 'icon-btn on' : 'icon-btn'} onClick={() => app.toggleSaved(story.id)} aria-label="Save">
          <Icon name="saved" />
        </button>
      </div>
      <div className="reader-body">
        <div className="story-meta">
          <Monogram sourceId={s.id} size={28} />
          <span className="src">{story.outlet ?? s.name}</span>
          <span className="dot">·</span>
          <span>{agoText(story.publishedAt)}</span>
          {story.outlet && <span className="via">via {s.name}</span>}
          <AccessBadge story={story} subscribed={app.subscribed} />
        </div>
        <h1>{story.title}</h1>
        {story.dek && !full && <p className="reader-dek">{story.dek}</p>}
        {story.author && <p className="byline">By {story.author}</p>}
        {reader.loading && <p className="excerpt-note">Loading the full story…</p>}
        {body && !locked ? (
          <>
            {body.filter((p) => full || p !== story.dek).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            {(pulled || story.extracted) && <p className="excerpt-note">Text pulled from {story.outlet ?? s.name} in reader mode.</p>}
            {!full && !reader.loading && body.length > 0 && !vaultLocked && <p className="excerpt-note">{app.vaultState === 'open' ? why : 'This source shares an excerpt.'} Open it for the full story.</p>}
          </>
        ) : locked ? (
          <div className="paywall">
            <Icon name="lock" size={28} />
            <p>
              This one is for {s.name} subscribers. If you subscribe, mark it in Settings and we’ll open it straight in your account.
            </p>
          </div>
        ) : null}
        {!full && !locked && !reader.loading && vaultLocked && <UnlockHere />}
        {!full && !locked && !body?.length && app.vaultState === 'open' && why && <p className="excerpt-note">{why}</p>}
        {players.length > 0 && (
          <div className="in-story">
            <span>In this story</span>
            {players.map((p) => (
              <span key={p.id} className="ptag">
                #{p.jersey} {p.name}
              </span>
            ))}
          </div>
        )}
        <a className={full ? 'primary ghost' : 'primary'} href={outUrl} target={route === 'shortcut' ? undefined : '_blank'} rel="noreferrer" onClick={(e) => openOriginal(e, outUrl, route)}>
          {full ? 'Open original on' : CTA[s.kind] ?? 'Read on'} {story.outlet ?? s.name} <Icon name="out" size={16} />
        </a>
      </div>
    </div>
  )
}
