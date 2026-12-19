import { Monogram, Section } from '../components/ui'
import { getSources } from '../data/repository'
import { KIND_LABEL } from '../data/sources'
import type { Source } from '../data/types'
import { useApp, type Alerts } from '../state'

function Toggle({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} className={on ? 'switch on' : 'switch'} onClick={onChange}>
      <span />
    </button>
  )
}

const ALERTS: { k: keyof Alerts; label: string; hint: string }[] = [
  { k: 'tipoff', label: 'Tip-off', hint: '15 minutes before every game, with the channel' },
  { k: 'final', label: 'Final score', hint: 'With the box score and leaders' },
  { k: 'closeGame', label: 'Clutch time', hint: 'Within 5 in the last 5 minutes' },
  { k: 'injuries', label: 'Injury news', hint: 'Status changes for any Knick' },
  { k: 'rumorsTier1', label: 'Top-insider rumors', hint: 'Only tier 1 reporters, no noise' },
  { k: 'bigNights', label: 'Big nights', hint: '40-point games, triple-doubles, records' },
]

export function Sources() {
  const app = useApp()
  const groups = getSources().reduce<Record<string, Source[]>>((acc, s) => {
    ;(acc[s.kind] ??= []).push(s)
    return acc
  }, {})
  return (
    <div className="screen">
      <Section title="Alerts">
        <ul className="settings">
          {ALERTS.map((a) => (
            <li key={a.k}>
              <div>
                <strong>{a.label}</strong>
                <span>{a.hint}</span>
              </div>
              <Toggle label={a.label} on={app.alerts[a.k]} onChange={() => app.setAlerts({ ...app.alerts, [a.k]: !app.alerts[a.k] })} />
            </li>
          ))}
        </ul>
      </Section>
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
