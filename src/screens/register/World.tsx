// The World desk: a live map (coverage heat, travel advisories, quakes and
// disasters), conflict trackers with a 7-day coverage pulse, regions, and
// the international news.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Chips } from '../../components/ui'
import { COUNTRY_WORDS, CONFLICTS, REGIONS } from '../../data/register'
import type { Story } from '../../data/types'
import { useApp } from '../../state'
import { Bars, ExtLink, fmtDate, Mod, Spark, StoryList, takeConflict, useRegisterStories } from './parts'
import { WorldMap, type MapDot } from './WorldMap'

type Layer = 'news' | 'advisory' | 'hazards'
const ADV = ['', '#9ca3af', '#facc15', '#f97316', '#dc2626']
const ADV_LABEL = ['', 'Normal precautions', 'Increased caution', 'Reconsider travel', 'Do not travel']

export function World({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const { reg, watchlist, toggleWatch } = useApp()
  const stories = useRegisterStories()
  const [layer, setLayer] = useState<Layer>('news')
  const [picked, setPicked] = useState<string | null>(null)
  const [region, setRegion] = useState('all')
  // One conflict opened as its own page of stories.
  const [focus, setFocus] = useState<string | null>(() => takeConflict())
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (focus) top.current?.scrollIntoView({ block: 'start' })
  }, [focus])
  const day = useMemo(() => stories.filter((s) => Date.now() - new Date(s.publishedAt).getTime() < 864e5), [stories])

  const heat = useMemo(() => {
    const n: Record<string, number> = {}
    for (const s of day) for (const [c, re] of Object.entries(COUNTRY_WORDS)) if (re.test(s.title)) n[c] = (n[c] ?? 0) + 1
    return n
  }, [day])
  const fills = useMemo(() => {
    const f: Record<string, string> = {}
    if (layer === 'news') {
      const max = Math.max(1, ...Object.values(heat))
      for (const [c, v] of Object.entries(heat)) f[c] = `color-mix(in srgb, #c8102e ${Math.round(18 + (v / max) * 72)}%, var(--map-land))`
    } else if (layer === 'advisory') for (const a of reg.advisories) if (a.map) f[a.map] = ADV[a.level]
    return f
  }, [layer, heat, reg.advisories])
  const dots: MapDot[] = useMemo(() => {
    if (layer !== 'hazards') return []
    const q = reg.quakes.filter((x) => x.mag >= 5).map((x) => ({ id: x.id, lat: x.lat, lon: x.lon, r: 2 + (x.mag - 4.5) * 2.4, color: '#f97316', title: `M${x.mag.toFixed(1)} ${x.place}` }))
    const d = reg.disasters.filter((x) => x.lat != null && x.level !== 'Green').map((x) => ({ id: x.id, lat: x.lat!, lon: x.lon!, r: x.level === 'Red' ? 9 : 6, color: x.level === 'Red' ? '#dc2626' : '#eab308', title: x.title }))
    return [...q, ...d]
  }, [layer, reg.quakes, reg.disasters])

  const hot = Object.entries(heat).sort((a, b) => b[1] - a[1]).slice(0, 9)
  const worst = reg.advisories.filter((a) => a.level === 4).sort((a, b) => a.country.localeCompare(b.country))
  const shakes = [...reg.quakes].sort((a, b) => b.mag - a.mag).slice(0, 8)
  const pickedStories = picked ? stories.filter((s) => (COUNTRY_WORDS[picked] ?? new RegExp(picked, 'i')).test(`${s.title} ${s.dek ?? ''}`)) : []
  const pickedAdv = picked ? reg.advisories.find((a) => a.map === picked) : undefined
  const worldNews = useMemo(() => {
    const w = stories.filter((s) => s.tags.includes('world'))
    if (region === 'all') return w
    const re = REGIONS.find((r) => r.id === region)!.re
    return w.filter((s) => re.test(`${s.title} ${s.dek ?? ''}`))
  }, [stories, region])
  const conflicts = CONFLICTS.map((c) => ({ c, today: day.filter((s) => c.re.test(s.title)), pulse: reg.pulse[c.id] ?? [] })).sort((a, b) => Number(watchlist.has(b.c.id)) - Number(watchlist.has(a.c.id)) || b.today.length - a.today.length)

  const fc = focus ? conflicts.find((x) => x.c.id === focus) : undefined
  if (fc) {
    const { c, today, pulse } = fc
    const all = stories.filter((s) => c.re.test(s.title))
    const also = stories.filter((s) => !c.re.test(s.title) && !!s.dek && c.re.test(s.dek))
    return (
      <div className="screen reg-world" ref={top}>
        <Mod
          title={c.name}
          note={`${today.length} stories today · ${all.length} in the last two days · newest first`}
          action={
            <button className="reg-more reg-back" onClick={() => setFocus(null)}>
              ‹ World desk
            </button>
          }
        >
          <Spark values={pulse} w={320} h={44} color="#c8102e" />
          <div className="hearing-docs">
            {c.links.map((l) => (
              <ExtLink key={l.url} href={l.url}>
                {l.label}
              </ExtLink>
            ))}
          </div>
        </Mod>
        <div className="reg-switch">
          {conflicts
            .filter((x) => x.c.id !== c.id)
            .map((x) => (
              <button key={x.c.id} className="subchip" onClick={() => setFocus(x.c.id)}>
                {x.c.short}
              </button>
            ))}
        </div>
        <StoryList stories={all} open={open} activeId={activeId} limit={120} empty={`No stories about ${c.name} in the last two days.`} />
        {also.length > 0 && (
          <>
            <h2 className="h2">Also mentions it</h2>
            <StoryList stories={also} open={open} activeId={activeId} limit={30} />
          </>
        )}
      </div>
    )
  }

  return (
    <div className="screen reg-world">
      <Mod title="World map" note={layer === 'news' ? 'Countries in today’s headlines' : layer === 'advisory' ? 'U.S. State Department travel advisories' : 'M5+ earthquakes (7 days) and orange/red disaster alerts'}>
        <Chips value={layer} onChange={setLayer} options={[{ id: 'news', label: 'News heat' }, { id: 'advisory', label: 'Travel advisories' }, { id: 'hazards', label: 'Quakes & disasters' }]} />
        <div className="reg-mapwrap">
        <WorldMap fills={fills} dots={dots} onPick={(c) => setPicked(c === picked ? null : c)} picked={picked} label="World map" />
        {layer === 'advisory' && (
          <div className="legend">
            {[4, 3, 2, 1].map((l) => (
              <span key={l}>
                <i style={{ background: ADV[l] }} /> {l} · {ADV_LABEL[l]}
              </span>
            ))}
          </div>
        )}
        <div className="map-side">
          {layer === 'news' && hot.length > 0 && (
            <>
              <h3 className="reg-h3">Most in the headlines</h3>
              <Bars rows={hot.map(([c, n]) => ({ id: c, label: c, value: n, color: '#c8102e' }))} active={picked ?? undefined} onPick={(c) => setPicked(c === picked ? null : c)} />
            </>
          )}
          {layer === 'advisory' && (
            <>
              <h3 className="reg-h3">Do not travel · {worst.length}</h3>
              <p className="map-names">
                {worst.map((a) => (
                  <ExtLink key={a.country} href={a.url}>
                    {a.country}
                  </ExtLink>
                ))}
              </p>
            </>
          )}
          {layer === 'hazards' && (
            <>
              <h3 className="reg-h3">Strongest quakes this week</h3>
              <Bars rows={shakes.map((q) => ({ id: q.id, label: q.place.replace(/^.* of /, ''), value: Number(q.mag.toFixed(1)), color: '#f97316' }))} />
            </>
          )}
        </div>
        </div>
        {picked && (
          <div className="picked">
            <h3 className="reg-h3">{picked}</h3>
            {pickedAdv && (
              <p className="reg-sub">
                <i className="adv-dot" style={{ background: ADV[pickedAdv.level] }} /> Level {pickedAdv.level}: {ADV_LABEL[pickedAdv.level]} · <ExtLink href={pickedAdv.url}>advisory</ExtLink>
              </p>
            )}
            <StoryList stories={pickedStories} open={open} activeId={activeId} limit={8} empty={`No recent stories about ${picked}.`} />
          </div>
        )}
      </Mod>

      <Mod title="Conflict tracker" note="Stories today · share of our coverage in 6-hour steps, up to 7 days · star to pin">
        <div className="reg-conflicts">
          {conflicts.map(({ c, today, pulse }) => {
            const last = pulse.at(-1) ?? 0
            const prior = pulse.length > 8 ? pulse.slice(-8, -4).reduce((a, b) => a + b, 0) / 4 : 0
            const trend = prior ? Math.round(((pulse.slice(-4).reduce((a, b) => a + b, 0) / 4 - prior) / prior) * 100) : null
            return (
              <article key={c.id} className="reg-conflict card">
                <header>
                  <button className="reg-conflict-open" onClick={() => setFocus(c.id)} aria-label={`All stories on ${c.name}`}>
                    <strong>{c.name} ›</strong>
                    <small>
                      {today.length} stories today
                      {trend !== null && <> · coverage {trend >= 0 ? '▲' : '▼'} {Math.abs(trend)}% vs yesterday</>}
                      {last ? ` · ${last.toFixed(2)}% of world news` : ''}
                    </small>
                  </button>
                  <button className={watchlist.has(c.id) ? 'pin on' : 'pin'} aria-pressed={watchlist.has(c.id)} aria-label={`Pin ${c.name}`} onClick={() => toggleWatch(c.id)}>
                    ★
                  </button>
                </header>
                <button className="reg-spark-btn" onClick={() => setFocus(c.id)} aria-label={`All stories on ${c.name}`}>
                  <Spark values={pulse} w={320} h={44} color="#c8102e" />
                </button>
                <ul>
                  {today.slice(0, 3).map((s) => (
                    <li key={s.id}>
                      <button onClick={() => open(s)}>{s.title}</button>
                    </li>
                  ))}
                </ul>
                <button className="reg-more" onClick={() => setFocus(c.id)}>
                  All stories on this conflict
                </button>
                <div className="hearing-docs">
                  {c.links.map((l) => (
                    <ExtLink key={l.url} href={l.url}>
                      {l.label}
                    </ExtLink>
                  ))}
                </div>
              </article>
            )
          })}
        </div>
      </Mod>

      {reg.advisories.length > 0 && (
        <Mod title="Travel advisories" note="Latest State Department changes">
          <ul className="docs two">
            {[...reg.advisories]
              .sort((a, b) => b.date.localeCompare(a.date))
              .slice(0, 8)
              .map((a) => (
                <li key={a.country}>
                  <a href={a.url} target="_blank" rel="noopener noreferrer">
                    <small>
                      <i className="adv-dot" style={{ background: ADV[a.level] }} /> Level {a.level} · {fmtDate(a.date)}
                    </small>
                    <strong>
                      {a.country}: {ADV_LABEL[a.level]}
                    </strong>
                  </a>
                </li>
              ))}
          </ul>
        </Mod>
      )}

      <h2 className="h2">International news</h2>
      <Chips value={region} onChange={setRegion} options={[{ id: 'all', label: 'All regions' }, ...REGIONS.map((r) => ({ id: r.id, label: r.label }))]} />
      <StoryList stories={worldNews} open={open} activeId={activeId} limit={80} />
    </div>
  )
}
