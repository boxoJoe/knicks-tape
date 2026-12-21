// Fight Night: UFCTape's Game Day. Before the event: countdowns, the whole card
// with picks and the tale of the tape. During it: the fight on now, results as
// they land (refreshed every 20 seconds). Tabletop mode on the iPhone Duo puts
// the live fight on the top half and the card on the bottom half.
import { useEffect, useState } from 'react'
import { Cols } from '../../components/Cols'
import { Icon } from '../../components/Icon'
import { Ext } from '../../components/sport'
import { isLive, lastEvent, mainEvent, nextEvent, resultLine, winnerName, type UfcEvent } from '../../data/ufc'
import { countdown, gameDay, gameTime } from '../../lib/time'
import { useApp } from '../../state'
import { BoutRow, Card } from './parts'
import { Crowd } from '../../components/Crowd'

const segStart = (e: UfcEvent, seg: string) => e.bouts.find((b) => b.segment === seg)?.start

/** Fighters' last names, so the crowd column keeps posts about tonight's card. */
const fighterWords = (e: { bouts: { a: { name: string }; b: { name: string } }[] }) =>
  e.bouts.flatMap((b) => [b.a.name, b.b.name]).map((n) => n.split(' ').at(-1) ?? n)

export function FightNight({ tabletop, setTabletop, go }: { tabletop: boolean; setTabletop: (v: boolean) => void; go: (r: string) => void }) {
  const { ufc, picks } = useApp()
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [])
  const ev = nextEvent(ufc)
  const last = lastEvent(ufc)
  if (!ufc.events.length) return <p className="empty">Loading fight cards…</p>
  if (!ev)
    return (
      <div className="screen">
        <p className="empty">No UFC events on the calendar yet.</p>
      </div>
    )
  const live = isLive(ev)
  const now = ev.bouts.find((b) => b.state === 'in')
  const upNext = ev.bouts.find((b) => b.state === 'pre')
  const done = ev.bouts.filter((b) => b.state === 'post')
  const main = mainEvent(ev)!
  const mainStart = segStart(ev, 'Main card') ?? main.start
  const cd = countdown(ev.date)
  const cdMain = countdown(mainStart)
  const picked = ev.bouts.filter((b) => picks[b.id]).length

  const top = (
    <div className="board pre ufc-board">
      <span className="next-label">{live ? 'Live now' : `Next event · ${gameDay(ev.date)}`}</span>
      <h2 className="ev-name">{ev.short}</h2>
      <p className="ev-main">
        {main.a.name} <span>vs</span> {main.b.name}
      </p>
      {live ? (
        now ? (
          <div className="now-fight">
            <span className="live-dot">LIVE {now.detail}</span>
            <b>
              {now.a.name} vs {now.b.name}
            </b>
            <small>{now.weight}</small>
          </div>
        ) : upNext ? (
          <div className="now-fight">
            <span className="next-label">Up next</span>
            <b>
              {upNext.a.name} vs {upNext.b.name}
            </b>
            <small>{upNext.weight}</small>
          </div>
        ) : (
          <div className="now-fight">
            <b>All fights are in.</b>
          </div>
        )
      ) : (
        <div className="cd-row">
          <div>
            <span className="cdn">{cd.s > 0 ? cd.label : 'Now'}</span>
            <small>First fight · {gameTime(ev.date)}</small>
          </div>
          {mainStart !== ev.date && (
            <div>
              <span className="cdn">{cdMain.s > 0 ? cdMain.label : 'Now'}</span>
              <small>Main card · {gameTime(mainStart)}</small>
            </div>
          )}
        </div>
      )}
      <p className="pre-meta">
        {[ev.venue, ev.city].filter(Boolean).join(', ')}
        {ev.tv ? ` · ${ev.tv}` : ''}
      </p>
      {live && done.length > 0 && (
        <p className="pre-meta">
          {done.length} of {ev.bouts.length} fights done · last: {winnerName(done.at(-1)!) ?? 'No decision'} ({resultLine(done.at(-1)!)})
        </p>
      )}
      <div className="watch">
        <Ext className="watch-btn" href={ev.link}>
          <Icon name="tv" size={18} /> ESPN fight center
        </Ext>
        <button className="watch-btn ghost" onClick={() => setTabletop(!tabletop)} aria-pressed={tabletop}>
          <Icon name="fold" size={18} /> {tabletop ? 'Exit tabletop' : 'Tabletop view'}
        </button>
      </div>
    </div>
  )

  const bottom = (
    <>
      {!live && (
        <p className="gd-note">
          Tap a fighter to make your pick ({picked} of {ev.bouts.length} picked). Picks are scored automatically in{' '}
          <button className="link" onClick={() => go('ufc-picks')}>
            My picks
          </button>
          . Results and the fight on now update every 20 seconds during the event.
        </p>
      )}
      {live && now && <BoutRow b={now} open />}
      {live && <Crowd brand="ufc" live start={ev.date} words={fighterWords(ev)} />}
      <Card bouts={ev.bouts} openMain={!live} />
      {!live && <Crowd brand="ufc" live={false} start={last?.date} words={fighterWords(last ?? ev)} />}
      {!live && last && (
        <section className="sec">
          <h2 className="h2">Last event · {last.short}</h2>
          <Cols className="bouts" min={300}>
            {last.bouts
              .filter((b) => b.segment === 'Main card' || b.segment === 'Fight card')
              .reverse()
              .map((b) => (
                <BoutRow key={b.id} b={b} />
              ))}
          </Cols>
          <button className="link" onClick={() => go('ufc-events')}>
            All results →
          </button>
        </section>
      )}
    </>
  )

  return tabletop ? (
    <div className="screen gameday tabletop">
      <div className="gd-top">{top}</div>
      <div className="gd-bottom">{bottom}</div>
    </div>
  ) : (
    <div className="screen gameday">
      {top}
      {bottom}
    </div>
  )
}
