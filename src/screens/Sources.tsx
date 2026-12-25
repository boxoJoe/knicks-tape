import { useState, type ReactNode } from 'react'
import { Monogram, Section } from '../components/ui'
import { Icon } from '../components/Icon'
import { tap } from '../lib/haptics'
import { KIND_LABEL } from '../data/sources'
import type { Source } from '../data/types'
import { useApp } from '../state'
import { SHORTCUT_NAME, type ReadOnRoute } from '../lib/readOn'

function Toggle({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} className={on ? 'switch on' : 'switch'} onClick={onChange}>
      <span />
    </button>
  )
}

type SectionItem = { id: string; label: string; icon: string }

/** Rearrange the app's sections. Saved per app on this device. */
function SectionOrder({ sections, tabCount, onOrder, onReset }: { sections: SectionItem[]; tabCount: number; onOrder: (ids: string[]) => void; onReset: () => void }) {
  const move = (i: number, d: -1 | 1) => {
    const ids = sections.map((s) => s.id)
    ;[ids[i], ids[i + d]] = [ids[i + d], ids[i]]
    tap()
    onOrder(ids)
  }
  return (
    <Section
      title="Section order"
      action={
        <button className="subchip" onClick={onReset}>
          Reset
        </button>
      }
    >
      <p className="intro">Move sections up or down. The first {tabCount} sit in the tab bar on the folded phone, the rest under More. Unfolded, they all run along the bottom in this order.</p>
      <ol className="order">
        {sections.map((s, i) => (
          <li key={s.id} className={i === tabCount ? 'order-more' : undefined}>
            {i === tabCount && <small className="order-cut">Under More when folded</small>}
            <Icon name={s.icon} size={20} />
            <strong>{s.label}</strong>
            <button className="order-btn" aria-label={`Move ${s.label} up`} disabled={i === 0} onClick={() => move(i, -1)}>
              <Icon name="up" size={18} />
            </button>
            <button className="order-btn" aria-label={`Move ${s.label} down`} disabled={i === sections.length - 1} onClick={() => move(i, 1)}>
              <Icon name="down" size={18} />
            </button>
          </li>
        ))}
      </ol>
    </Section>
  )
}

export function Sources({ sections, tabCount, onOrder, onReset, children }: { sections: SectionItem[]; tabCount: number; onOrder: (ids: string[]) => void; onReset: () => void; children?: ReactNode }) {
  const app = useApp()
  const [draft, setDraft] = useState('')
  const groups = app.sources.reduce<Record<string, Source[]>>((acc, s) => {
    ;(acc[s.kind] ??= []).push(s)
    return acc
  }, {})
  return (
    <div className="screen prefs">
      {children}
      <SectionOrder sections={sections} tabCount={tabCount} onOrder={onOrder} onReset={onReset} />
      {app.vaultState !== 'off' && (
        <Section title="Private reader">
          {app.vaultState === 'none' ? (
            <p className="intro">Not set up yet. Add a READER_KEY secret to the site's repository to turn on full-text reading.</p>
          ) : app.vaultState === 'opening' ? (
            <p className="intro">Your passphrase is saved for every app on this device. Unlocking {app.cfg.name}’s stories…</p>
          ) : app.vaultState === 'failed' ? (
            <p className="intro">{app.readerKey ? 'Your passphrase is saved for every app on this device, but' : 'Sorry,'} the full stories did not load. Pull down on the front page to try again.</p>
          ) : app.vaultState === 'open' ? (
            <div className="vault">
              <p className="intro">Unlocked in every app on this device. {Object.keys(app.fullText).length} {app.cfg.name} stories open in full right now.</p>
              <button className="subchip" onClick={() => app.setReaderKey('')}>
                Lock
              </button>
            </div>
          ) : (
            <form
              className="vault"
              onSubmit={(e) => {
                e.preventDefault()
                app.setReaderKey(draft.trim())
              }}
            >
              <p className="intro">{app.vaultState === 'wrong' ? 'That passphrase did not work. Try again.' : 'Enter your passphrase once to read full articles in every app on this device.'}</p>
              <div className="vault-row">
                <input type="password" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Passphrase" aria-label="Reader passphrase" autoComplete="current-password" />
                <button className="primary" type="submit" disabled={!draft.trim()}>
                  Unlock
                </button>
              </div>
            </form>
          )}
        </Section>
      )}
      {app.sources.length > 0 && <Section title="Paywalls">
        <ul className="settings">
          <li>
            <div>
              <strong>Hide stories I can’t read</strong>
              <span>Hides paid sources you don’t subscribe to</span>
            </div>
            <Toggle label="Hide paywalled stories" on={app.hidePaywalled} onChange={() => app.setHidePaywalled(!app.hidePaywalled)} />
          </li>
          <li>
            <div>
              <strong>Open “Read on” links through Unwall</strong>
              <span>Turn it on once and it applies in every app on this device. Also opens the article a Bluesky post links to. Sources you mark “I subscribe” still open normally.</span>
            </div>
            <Toggle label="Open Read on links through Unwall" on={app.readOnRoute !== 'off'} onChange={() => app.setReadOnRoute(app.readOnRoute === 'off' ? (app.cfg.readOn ?? 'shortcut') : 'off')} />
          </li>
        </ul>
        {app.readOnRoute !== 'off' && (
          <>
            <div className="seg" role="radiogroup" aria-label="How to open Unwall">
              {(
                [
                  ['shortcut', `Run my “${SHORTCUT_NAME}” shortcut`],
                  ['unwall', 'Go to unwall.app directly'],
                ] as [ReadOnRoute, string][]
              ).map(([v, label]) => (
                <button key={v} role="radio" aria-checked={app.readOnRoute === v} className={app.readOnRoute === v ? 'subchip on' : 'subchip'} onClick={() => app.setReadOnRoute(v)}>
                  {label}
                </button>
              ))}
            </div>
            {app.readOnRoute === 'shortcut' && (
              <p className="intro">
                Opens each story through a shortcut named “{SHORTCUT_NAME}”. Make it once in the Shortcuts app: tap +, name it {SHORTCUT_NAME}, and add the one action Open URLs.
              </p>
            )}
          </>
        )}
      </Section>}
      {Object.entries(groups).map(([kind, list]) => (
        <Section key={kind} title={KIND_LABEL[kind as Source['kind']]}>
          <ul className="settings">
            {list.map((s) => (
              <li key={s.id}>
                <Monogram sourceId={s.id} size={30} />
                <div>
                  <strong>{s.name}</strong>
                  {s.access !== 'free' ? (
                    <button className={app.subscribed.has(s.id) ? 'subchip on' : 'subchip'} onClick={() => app.toggleSubscribed(s.id)} aria-pressed={app.subscribed.has(s.id)}>
                      {app.subscribed.has(s.id) ? 'I subscribe' : s.access === 'paid' ? 'Paid · tap if you subscribe' : 'Metered · tap if you subscribe'}
                    </button>
                  ) : (
                    <span>Free</span>
                  )}
                </div>
                <Toggle label={`Show ${s.name}`} on={app.enabled.has(s.id)} onChange={() => app.toggleEnabled(s.id)} />
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </div>
  )
}
