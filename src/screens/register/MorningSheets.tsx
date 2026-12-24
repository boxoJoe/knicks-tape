// Morning sheets: one tab per newsroom's morning newsletter, on the Briefing. A slim bar that
// starts closed on every visit and pulls down when tapped (Joe, 2026-12-24).
// The edition opens in the reader like any story; below it, what that newsroom filed overnight.
import { useMemo, useState } from 'react'
import { AccessBadge, Monogram } from '../../components/ui'
import { Keep } from '../../components/Keep'
import { fillSheets } from '../../data/register-sheets'
import type { Story } from '../../data/types'
import { clockText, dateText } from '../../lib/dates'
import { ago } from '../../lib/time'
import { usePersistent } from '../../lib/storage'
import { useApp } from '../../state'
import { ExtLink } from './parts'

const day = (iso: string) => dateText(iso, { weekday: 'long', month: 'short', day: 'numeric' })

export function MorningSheets({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const app = useApp()
  const { feed, enabled } = app
  const [down, setDown] = useState(false)
  const [pick, setPick] = usePersistent('register.sheet', 'ft')
  const sheets = useMemo(() => fillSheets(feed.stories.filter((s) => enabled.has(s.sourceId))), [feed.stories, enabled])
  if (!sheets.length) return null
  const cur = sheets.find((s) => s.sheet.id === pick) ?? sheets[0]
  const { sheet, edition, today, headlines } = cur
  return (
    <section className="module reg-mod reg-sheets">
      <button className="reg-sheets-bar" aria-expanded={down} onClick={() => setDown(!down)}>
        <h2 className="h2">Morning sheets</h2>
        <small>{sheets.slice(0, 3).map((s) => s.sheet.tab).join(', ')}{sheets.length > 3 ? ` + ${sheets.length - 3}` : ''}</small>
        <span className="chev" aria-hidden="true">{down ? '▴' : '▾'}</span>
      </button>
      {down && <>
      <div className="reg-sheet-tabs" role="tablist" aria-label="Morning sheets">
        {sheets.map(({ sheet: s, edition: e, headlines: h }) => (
          <button key={s.id} role="tab" aria-selected={s === sheet} className={s === sheet ? 'on' : undefined} onClick={() => setPick(s.id)}>
            <Monogram sourceId={(e ?? h[0]).sourceId} size={22} />
            {s.tab}
          </button>
        ))}
      </div>
      <div className="reg-sheet" role="tabpanel" aria-label={sheet.name}>
        <header>
          <h3>{sheet.name}</h3>
          {sheet.outlet !== sheet.name && <small>{sheet.outlet}</small>}
          {!sheet.live && <ExtLink href={sheet.url} className="reg-more">Open site ↗</ExtLink>}
        </header>
        <div className={(edition || sheet.live) && headlines.length ? 'reg-sheet-body two' : 'reg-sheet-body'}>
          {edition && (
            <Keep on={app.saved.has(edition.id)} what={`newsletter: ${edition.title}`} toggle={() => app.toggleSaved(edition)}>
              <button className={edition.id === activeId ? 'reg-sheet-ed on' : 'reg-sheet-ed'} onClick={() => open(edition)}>
                <small>
                  {today ? (sheet.eve ? 'Today’s edition' : `This morning, ${clockText(edition.publishedAt)}`) : `Latest edition, ${day(edition.publishedAt)}`} <AccessBadge story={edition} subscribed={app.subscribed} />
                </small>
                <strong>{edition.title}</strong>
                {edition.dek && <span>{edition.dek}</span>}
              </button>
            </Keep>
          )}
          {!edition && sheet.live && (
            <ExtLink href={sheet.url} className="reg-sheet-ed">
              <small>Newest edition</small>
              <strong>Read {sheet.name} on {sheet.outlet} ↗</strong>
              <span>Opens in your browser. {sheet.outlet} doesn’t let apps show it here.</span>
            </ExtLink>
          )}
          {headlines.length > 0 && (
            <div>
              {edition || sheet.live ? <h4>Also from {sheet.outlet}</h4> : <p className="reg-sub">No {sheet.name} edition to show right now. These are {sheet.outlet}’s own stories from overnight and this morning.</p>}
              <ul>
                {headlines.map((s) => (
                  <li key={s.id}>
                    <button className={s.id === activeId ? 'on' : undefined} onClick={() => open(s)}>
                      {s.title.replace(/\u00a0/g, ' ')} <small>{ago(s.publishedAt)}</small>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
      </>}
    </section>
  )
}
