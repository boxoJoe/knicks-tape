// "Weather straining the grid": the warnings as a list whose rows open, and the same warnings
// on a map over the grid footprints. The map's code and outlines load only when it nears the screen.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../../state'
import type { WeatherAlert, WeatherPart } from '../../data/currents'
import { WX_KINDS, wxKind, type WxKind } from '../../data/currents-wx'
import { useWxShapes } from '../../data/currents-wx-state'
import { ExtLink } from '../register/parts'
import { fmtDay, Folded } from './parts'

const WeatherMap = lazy(() => import('./WeatherMap'))
const until = (t: string) => `until ${fmtDay(t, { weekday: 'short', hour: 'numeric' })}`

/** One of the warnings behind a row: what it forecasts, and every place it names. */
function Part({ p }: { p: WeatherPart }) {
  const places = p.area.split(';').map((x) => x.trim())
  const [all, setAll] = useState(false)
  return (
    <li>
      {p.what && <p>{p.what}</p>}
      <p className="cur-wx-places">
        {(all || places.length <= 10 ? places : places.slice(0, 8)).join(', ')}
        {places.length > 10 && (
          <button className="reg-more" onClick={() => setAll(!all)}>{all ? 'fewer' : `and ${places.length - 8} more`}</button>
        )}
      </p>
      <small>{[p.office, p.ends && until(p.ends)].filter(Boolean).join(' · ')}</small>
    </li>
  )
}

/** The warnings, each opening into its full areas and forecast. `onOpen` tells a map beside it which one is being read. */
export function WeatherList({ alerts, pick, open: held, onOpen }: { alerts: WeatherAlert[]; pick?: string; open?: string | null; onOpen?: (id: string | null) => void }) {
  const [own, setOwn] = useState<string | null>(pick ?? null)
  const open = onOpen ? held : own
  const set = onOpen ?? setOwn
  return (
    <Folded items={alerts} first={6} what="warnings" asked={(a) => a.id === pick}>
      {(shown) => (
        <ul className="cur-wx">
          {shown.map((a) => {
            const on = open === a.id
            const n = a.parts?.reduce((t, p) => t + p.area.split(';').length, 0) ?? 0
            return (
              <li key={a.id} id={a.id === pick ? 'cur-asked' : undefined} className={on ? 'open' : undefined} style={{ ['--k' as string]: wxKind(a.event).color }}>
                <button onClick={() => set(on ? null : a.id)} aria-expanded={on}>
                  <span className={/warning/i.test(a.event) ? 'w' : 'a'}>{a.event}</span>
                  <span>
                    {a.states.join(', ')}
                    {n > 0 && ` · ${n} area${n === 1 ? '' : 's'}`}
                    <small>{[a.isos.join(', ') || 'outside the seven markets', a.ends && until(a.ends)].filter(Boolean).join(' · ')}</small>
                  </span>
                  <i aria-hidden="true" />
                </button>
                {on && (
                  <div className="cur-wx-more">
                    {a.parts?.length ? <ul>{a.parts.map((p, i) => <Part key={i} p={p} />)}</ul> : <p>{a.area}</p>}
                    <ExtLink href={a.url}>National Weather Service</ExtLink>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Folded>
  )
}

/** True once the element has come near the screen, and from then on. */
function useNear() {
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (near || !ref.current) return
    const o = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: '500px' })
    o.observe(ref.current)
    return () => o.disconnect()
  }, [near])
  return [ref, near] as const
}

export function WeatherSection({ alerts, pick }: { alerts: WeatherAlert[]; pick?: string }) {
  const { cur } = useApp()
  const [ref, near] = useNear()
  const [kind, setKind] = useState<WxKind | ''>('')
  const [open, setOpen] = useState<string | null>(pick ?? null)
  const kinds = WX_KINDS.map((k) => ({ ...k, n: alerts.filter((a) => wxKind(a.event) === k).length })).filter((k) => k.n)
  const only = kinds.some((k) => k.id === kind) ? kind : ''
  // warnings that reach one of the seven markets come first
  const list = useMemo(() => alerts.filter((a) => !only || wxKind(a.event).id === only).sort((a, b) => Number(!a.isos.length) - Number(!b.isos.length)), [alerts, only])
  return (
    <div className="cur-wxs" ref={ref}>
      <div className="chips sm" role="group" aria-label="Kind of weather">
        <button className={only ? 'chip' : 'chip on'} aria-pressed={!only} onClick={() => setKind('')}>All ({alerts.length})</button>
        {kinds.map((k) => (
          <button key={k.id} className={only === k.id ? 'chip on' : 'chip'} aria-pressed={only === k.id} onClick={() => setKind(only === k.id ? '' : k.id)}>
            <i className="dot" style={{ background: k.color }} />
            {k.label} ({k.n})
          </button>
        ))}
      </div>
      <div className="cur-wxs-cols">
        <div className="cur-wxs-map">
          {near ? <Suspense fallback={<div className="cur-wxmap" />}><MapWithShapes alerts={list} version={cur.updatedAt} open={open} onOpen={setOpen} /></Suspense> : <div className="cur-wxmap" />}
        </div>
        <div>
          <WeatherList key={only} alerts={list} pick={pick} open={open} onOpen={setOpen} />
        </div>
      </div>
    </div>
  )
}

function MapWithShapes({ version, ...p }: { alerts: WeatherAlert[]; version: string; open: string | null; onOpen: (id: string | null) => void }) {
  const shapes = useWxShapes(version)
  return <WeatherMap {...p} shapes={shapes} />
}
