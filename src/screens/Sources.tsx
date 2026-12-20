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
  const groups = getSources().reduce<Record<string, Source[]>>((acc, s) => {
    ;(acc[s.kind] ??= []).push(s)
    return acc
  }, {})
  return (
    <div className="screen">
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
