// Find a station: ZIP code, place name, the device's location, or a tap on the map
// of every NOAA tide station. Stars add favorites, as many as you like.
import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Icon } from '../../components/Icon'
import { DAY, fetchTides, findZip, lowerBound, nearest, type Station } from '../../data/riptide'
import { useLive } from '../../data/riptide-state'
import { tap } from '../../lib/haptics'
import { useApp } from '../../state'
import { clock, distance, height } from './fmt'
import { PickFirst, Star, type Go } from './parts'
const StationMap = lazy(() => import('./StationMap'))

/** The next tide at a station, from a two-day look so a list of them stays light. */
export function NextTide({ s }: { s: Station }) {
  const { rip } = useApp()
  const { data, error } = useLive(`next:${s.id}`, () => fetchTides(s.id, Date.now() - DAY, Date.now() + 2 * DAY), 3 * 36e5)
  const t = data?.[lowerBound(data, Date.now())]
  if (!t) return <span className="rt-nt">{error ? '—' : '…'}</span>
  return (
    <span className="rt-nt">
      <i className={t.hi ? 'hi' : 'lo'}>{t.hi ? '▲' : '▼'}</i> {t.hi ? 'High' : 'Low'} {clock(s, t.t)} <b>{height(t.v, rip.units)}</b>
    </span>
  )
}

export function Find({ go, welcome }: { go: Go; /** first visit: called once a station is opened */ welcome?: () => void }) {
  const { rip } = useApp()
  const { stations, place, setPlace } = rip
  const [q, setQ] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [sel, setSel] = useState<Station | null>(null)
  const zip = /^\s*(\d{5})(-\d{4})?\s*$/.exec(q)?.[1]
  const word = useDeferredValue(q.trim().toLowerCase())
  const byName = !/^\d*$/.test(word) && word.length > 1

  const lookUp = async (z: string) => {
    setBusy(true)
    setMsg('')
    try {
      const p = await findZip(z)
      if (p) {
        setPlace(p)
        setSel(null)
      } else setMsg(`${z} isn’t a ZIP code we know. Check the digits, or search by place name.`)
    } catch {
      setMsg('The ZIP code list did not load. Check your signal and try again.')
    }
    setBusy(false)
  }
  // Five digits are enough: no need to press Go.
  useEffect(() => {
    if (zip && zip !== place?.zip) lookUp(zip)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zip])

  const locate = () => {
    tap()
    if (!navigator.geolocation) return setMsg('This browser can’t share its location. Try your ZIP code.')
    setBusy(true)
    navigator.geolocation.getCurrentPosition(
      (g) => {
        setBusy(false)
        setMsg('')
        setQ('')
        setSel(null)
        setPlace({ zip: '', lat: g.coords.latitude, lng: g.coords.longitude, label: 'you' })
      },
      () => {
        setBusy(false)
        setMsg('Location is off for this site. Turn it on in iPhone Settings, or use your ZIP code.')
      },
      { timeout: 12000, maximumAge: 6e5 },
    )
  }

  const found = useMemo(() => {
    if (byName) {
      const words = word.split(/[\s,]+/).filter(Boolean)
      return stations
        .filter((s) => {
          const n = `${s.name} ${s.state}`.toLowerCase()
          return words.every((w) => (w.length === 2 ? new RegExp(`\\b${w.replace(/\W/g, '')}`).test(n) : n.includes(w))) || s.id.toLowerCase() === word
        })
        .sort((a, b) => Number(b.name.toLowerCase().startsWith(word)) - Number(a.name.toLowerCase().startsWith(word)) || Number(b.live) - Number(a.live) || Number(b.harmonic) - Number(a.harmonic))
        .slice(0, 40)
        .map((s) => ({ s, mi: place ? nearest([s], place, 1)[0].mi : null }))
    }
    // a ZIP code that found nothing shouldn't sit above the last one's stations
    return place && !(msg && word) ? nearest(stations, place, 14) : []
  }, [stations, byName, word, place, msg])

  if (!stations.length) return <PickFirst go={go} />
  const open = (s: Station) => {
    tap()
    rip.pick(s)
    welcome?.()
    go('rip')
  }
  const where = place ? (place.zip ? `${place.zip}${place.label ? `, ${place.label}` : ''}` : 'where you are') : ''
  const close = byName ? found : found.filter((x) => (x.mi ?? 0) <= 6)
  const rest = byName ? [] : found.filter((x) => (x.mi ?? 0) > 6)
  const far = !byName && found.length > 0 && (found[0].mi ?? 0) > 60

  return (
    <div className={welcome ? 'screen rt rt-find welcome' : 'screen rt rt-find'}>
      <div className="rt-find-l">
        {welcome && (
          <div className="rt-hello">
            <h1>Riptide</h1>
            <p>Tides, live water levels, currents and marine weather for {stations.length.toLocaleString()} NOAA stations. Start with your ZIP code.</p>
          </div>
        )}
        <form
          className="rt-search"
          onSubmit={(e) => {
            e.preventDefault()
            if (zip) lookUp(zip)
            else if (/^\d+$/.test(q.trim())) setMsg('A ZIP code has five digits.')
            ;(document.activeElement as HTMLElement | null)?.blur()
          }}
        >
          <Icon name="search" size={20} />
          <input value={q} onChange={(e) => (setQ(e.target.value), setMsg(''))} placeholder="ZIP code or place name" aria-label="ZIP code or place name" enterKeyHint="search" autoComplete="postal-code" autoCorrect="off" />
          <button type="button" onClick={locate} aria-label="Use my location">
            <Icon name="pin" size={20} />
          </button>
        </form>
        {welcome && rip.favs.length > 0 && (
          <button className="primary" onClick={() => open(rip.favs[0])}>
            Done, show {rip.favs.length === 1 ? 'my station' : `my ${rip.favs.length} stations`}
          </button>
        )}
        {msg && <p className="rt-note bad">{msg}</p>}
        {busy && <p className="rt-note">Looking…</p>}
        {far && <p className="rt-note">{where[0].toUpperCase() + where.slice(1)} is a long way from the coast. These are the closest tide stations.</p>}
        {byName && !found.length && <p className="rt-note">No station matches “{q.trim()}”. Try a bay, inlet or nearby town.</p>}
        <div className="rt-find-r">
          {close.length > 0 && <Group title={byName ? `${found.length}${found.length === 40 ? '+' : ''} match${found.length === 1 ? '' : 'es'}` : `In or next to ${where}`} list={close} byName={byName} sel={sel} open={open} />}
          {rest.length > 0 && <Group title={close.length ? 'A little farther' : `Closest to ${where}`} list={rest} sel={sel} open={open} />}
        </div>
      </div>
      <div className="rt-find-m">
        <Suspense fallback={<div className="rt-map" />}>
          <StationMap stations={stations} place={byName ? null : place} hits={found.map((x) => x.s)} fitHits={byName} sel={sel} onSel={setSel} />
        </Suspense>
        {sel && (
          <div className="rt-pick" role="dialog" aria-label={sel.name}>
            <button className="x" onClick={() => setSel(null)} aria-label="Close">
              ×
            </button>
            <strong>{sel.name}</strong>
            <small>
              {sel.state ? `${sel.state} · ` : ''}NOAA {sel.id}
              {sel.live ? ' · Live gauge' : ''}
            </small>
            <NextTide s={sel} />
            <div>
              <button className="primary" onClick={() => open(sel)}>
                Open tides
              </button>
              <Star s={sel} />
            </div>
          </div>
        )}
        <p className="rt-key">
          <span>
            <i className="live" /> Live gauge and predictions
          </span>
          <span>
            <i /> Predictions
          </span>
        </p>
      </div>
    </div>
  )
}

function Group({ title, list, sel, open, byName }: { title: string; byName?: boolean; list: { s: Station; mi: number | null }[]; sel: Station | null; open: (s: Station) => void }) {
  return (
    <section className="rt-group">
      <h2>{title}</h2>
      <ul>
        {list.map(({ s, mi }) => (
          <li key={s.id} className={sel?.id === s.id ? 'on' : ''}>
            <button onClick={() => open(s)}>
              <strong>{s.name}</strong>
              <small>
                {[s.state, mi !== null && !(byName && mi > 150) && distance(mi), s.live && 'live gauge'].filter(Boolean).join(' · ')}
              </small>
              {list.length <= 14 && <NextTide s={s} />}
            </button>
            <Star s={s} />
          </li>
        ))}
      </ul>
    </section>
  )
}
