import { useState } from 'react'
import { Monogram, Section } from '../components/ui'
import { getSources } from '../data/repository'
import { KIND_LABEL } from '../data/sources'
import type { Source } from '../data/types'
import { useApp } from '../state'

function Toggle({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} className={on ? 'switch on' : 'switch'} onClick={onChange}>
      <span />
    </button>
  )
}

export function Sources() {
  const app = useApp()
  const [draft, setDraft] = useState('')
  const groups = getSources().reduce<Record<string, Source[]>>((acc, s) => {
    ;(acc[s.kind] ??= []).push(s)
    return acc
  }, {})
  return (
    <div className="screen">
      {app.vaultState !== 'off' && (
        <Section title="Private reader">
          {app.vaultState === 'none' ? (
            <p className="intro">Not set up yet. Add a READER_KEY secret to the site's repository to turn on full-text reading.</p>
          ) : app.vaultState === 'open' ? (
            <div className="vault">
              <p className="intro">Unlocked on this device. {Object.keys(app.fullText).length} stories open in full right now.</p>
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
              <p className="intro">{app.vaultState === 'wrong' ? 'That passphrase did not work. Try again.' : 'Enter your passphrase once to read full articles in the app on this device.'}</p>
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
      <Section title="Paywalls">
        <ul className="settings">
          <li>
            <div>
              <strong>Hide stories I can’t read</strong>
              <span>Hides paid sources you don’t subscribe to</span>
            </div>
            <Toggle label="Hide paywalled stories" on={app.hidePaywalled} onChange={() => app.setHidePaywalled(!app.hidePaywalled)} />
          </li>
        </ul>
      </Section>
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
