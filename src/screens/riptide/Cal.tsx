// Tide calendars for the iPhone. Each station has a published calendar that the
// phone subscribes to, so it updates itself and always reaches six months ahead.
import { useEffect, useState } from 'react'
import { Icon } from '../../components/Icon'
import { DAY, between, calendarUrl, fullName, webcalUrl, type Station } from '../../data/riptide'
import { useLive, useTides } from '../../data/riptide-state'
import { icsFile, tideEvents } from '../../lib/ics'
import { tap } from '../../lib/haptics'
import { useApp } from '../../state'
import { clock, dayLabel, height } from './fmt'
import { Card, PickFirst, Wait, saveFile, type Go } from './parts'

export function Cal({ go }: { go: Go }) {
  const { rip } = useApp()
  if (!rip.station) return <PickFirst go={go} />
  const list = [rip.station, ...rip.favs.filter((s) => s.id !== rip.station!.id)]
  return (
    <div className="screen rt">
      <div className="rt-main even">
        <div>
          {list.map((s) => (
            <CalCard key={s.id} s={s} />
          ))}
          <button className="rt-cta" onClick={() => go('rip-find')}>
            <Icon name="pin" size={24} />
            <span>
              <strong>A different station</strong>
              Find it, star it, and its calendar shows up here
            </span>
          </button>
        </div>
        <div>
          <Card title="How it works">
            <ol className="rt-steps">
              <li>Tap Subscribe. Your iPhone asks to add the calendar: tap Subscribe, then Add.</li>
              <li>Every high and low shows up in Calendar with its height, in your phone’s time.</li>
              <li>Leave it alone. Riptide republishes the tides about monthly and your phone picks them up, so you always have at least six months ahead.</li>
            </ol>
            <p className="rt-cap">To hide or remove it later: Calendar app, Calendars at the bottom, then the ⓘ beside the tide calendar.</p>
          </Card>
          <Preview s={rip.station} />
        </div>
      </div>
    </div>
  )
}

function CalCard({ s }: { s: Station }) {
  const { rip } = useApp()
  const [copied, setCopied] = useState(false)
  const [more, setMore] = useState(false)
  // The calendars are published separately from the app; say so if this one isn't there.
  const ready = useLive(
    `cal:${s.id}`,
    async () => {
      const r = await fetch(calendarUrl(s.id), { method: 'HEAD' })
      if (r.status === 404) return 'missing' as const
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return 'ready' as const
    },
    10 * 60e3,
  )
  const { table, year } = useTides(s, more)
  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => setCopied(false), 2500)
    return () => clearTimeout(id)
  }, [copied])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(calendarUrl(s.id))
      setCopied(true)
    } catch {
      prompt('Copy this address', calendarUrl(s.id))
    }
  }
  const file = () => {
    if (!table) return
    tap()
    const list = between(table.list, Date.now() - DAY, Date.now() + 366 * DAY)
    saveFile(`tides-${s.id}.ics`, icsFile(`Tides: ${s.name}`, `High and low tides at ${fullName(s)}. NOAA station ${s.id}. Not for navigation.`, tideEvents(s.id, list), Date.now()))
  }
  return (
    <section className="rt-card rt-calc">
      <div className="h">
        <Icon name="calplus" size={30} />
        <div>
          <h2>{s.name}</h2>
          <small>
            {s.state ? `${s.state} · ` : ''}NOAA {s.id}
            {rip.isFav(s.id) ? ' · Favorite' : ''}
          </small>
        </div>
      </div>
      {ready.data === 'missing' ? (
        <p className="rt-note">This station’s calendar hasn’t been published yet. Check back in a little while, or save a one-time copy below.</p>
      ) : (
        <a className="primary" href={webcalUrl(s.id)} onClick={tap}>
          Subscribe on this iPhone
        </a>
      )}
      <button className="rt-more" aria-expanded={more} onClick={() => setMore(!more)}>
        {more ? 'Fewer options' : 'Google, Outlook and other options'}
      </button>
      {more && (
        <div className="rt-opts">
          <a href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl(s.id))}`} target="_blank" rel="noreferrer">
            Google Calendar
          </a>
          <a href={`https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(calendarUrl(s.id))}&name=${encodeURIComponent(`Tides: ${s.name}`)}`} target="_blank" rel="noreferrer">
            Outlook
          </a>
          <button onClick={copy}>{copied ? 'Copied' : 'Copy calendar address'}</button>
          <button onClick={file} disabled={!table || !year}>
            {table && year ? 'One-time copy, 11 months (won’t update)' : 'Getting the year’s tides…'}
          </button>
        </div>
      )}
    </section>
  )
}

function Preview({ s }: { s: Station }) {
  const { rip } = useApp()
  const { table, error } = useTides(s, false)
  const now = Date.now()
  return (
    <Card title="What you’ll see">
      {table ? (
        <ul className="rt-prev">
          {between(table.list, now, now + 2 * DAY)
            .slice(0, 6)
            .map((t) => (
              <li key={t.t}>
                <i className={t.hi ? 'hi' : 'lo'} />
                <span>
                  <b>
                    {t.hi ? '▲ High' : '▼ Low'} tide {height(t.v, 'ft')}
                  </b>
                  <small>
                    {dayLabel(s, t.t, now)}, {clock(s, t.t)}
                  </small>
                </span>
              </li>
            ))}
        </ul>
      ) : error ? (
        <p className="rt-note bad">{error}</p>
      ) : (
        <Wait>Getting tides from NOAA…</Wait>
      )}
      {rip.units === 'm' && <p className="rt-cap">Calendars are written in feet.</p>}
    </Card>
  )
}
