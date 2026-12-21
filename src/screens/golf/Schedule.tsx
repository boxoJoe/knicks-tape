// Every tour's schedule with winners, plus "Big events": the majors, the
// Ryder / Presidents / Solheim Cups, the Olympics, flagship events and any
// field with 10+ of the world's top 50.
import { useMemo, useState } from 'react'
import { Block, Cols } from '../../components/Cols'
import { Chips } from '../../components/ui'
import { bigKind, STROKE_TOURS, top50, tourById, type BigKind, type GolfEvent, type TourId } from '../../data/golf'
import { tap } from '../../lib/haptics'
import { useApp } from '../../state'
import { Flag, parClass, TourChips } from './parts'
import { tvLine } from '../../data/golf-watch'

const KIND: Record<BigKind, string> = { major: 'Major', team: 'Team cup', olympics: 'Olympics', flagship: 'Flagship', elite: 'Top-50 field' }
type When = 'upcoming' | 'results'

export function GolfSchedule({ go }: { go: (r: string) => void }) {
  const app = useApp()
  const { golf } = app
  const [tour, setTour] = useState<string>('big')
  const [when, setWhen] = useState<When>('upcoming')
  const t50 = useMemo(() => top50(golf), [golf])
  const list = useMemo(() => {
    const all = golf.events.filter((e) => !e.canceled && (tour === 'all' ? true : tour === 'big' ? bigKind(e, golf, t50) : e.tour === tour))
    const up = all.filter((e) => e.state !== 'post')
    const past = all.filter((e) => e.state === 'post').reverse()
    return when === 'upcoming' ? up : past
  }, [golf, tour, when, t50])

  // Group by month.
  const months = new Map<string, GolfEvent[]>()
  for (const e of list) {
    const k = new Date(e.start).toLocaleDateString([], { month: 'long', year: 'numeric' })
    months.set(k, [...(months.get(k) ?? []), e])
  }
  const open = (e: GolfEvent) => {
    tap()
    if (e.tour === 'tgl' || e.tour === 'wtgl') return go('golf-tgl')
    app.setFocus({ tour: e.tour as TourId, id: e.id })
    go('golf-board')
  }

  return (
    <div className="screen golf-sched">
      <TourChips
        value={tour}
        tours={[...STROKE_TOURS, 'more', 'world', 'mens-olympics-golf', 'womens-olympics-golf']}
        extra={[
          { id: 'big', label: 'Big events' },
          { id: 'all', label: 'All tours' },
        ]}
        onChange={setTour}
      />
      <Chips
        value={when}
        options={[
          { id: 'upcoming', label: 'Upcoming' },
          { id: 'results', label: 'Results' },
        ]}
        onChange={setWhen}
      />
      {list.length === 0 && <p className="empty">{golf.events.length ? 'Nothing here right now.' : 'Loading the schedule…'}</p>}
      <Cols min={285} className="gap" down={months.size > 1}>
      {[...months].map(([m, evs]) => (
        <Block key={m} w={evs.length + 0.6}>
        <section className="sec">
          <h2 className="h2">{m}</h2>
          <div className="sched">
            {evs.map((e) => {
              const t = tourById(e.tour)
              const big = bigKind(e, golf, t50)
              return (
                <button key={`${e.tour}${e.id}`} className={`sched-row${e.state === 'in' ? ' live' : ''}`} onClick={() => open(e)} style={{ ['--tour' as string]: t.color }}>
                  <span className="event-date">
                    <b>{new Date(e.start).toLocaleDateString([], { month: 'short' })}</b>
                    <span>{new Date(e.start).getDate()}</span>
                  </span>
                  <span className="sched-b">
                    <span className="sched-tags">
                      <i className="tour-tag">{e.circuit ?? t.short}</i>
                      {big && <i className={`big-tag ${big}`}>{KIND[big]}</i>}
                      {e.state === 'in' && <i className="live-dot">Live</i>}
                    </span>
                    <strong>{e.name}</strong>
                    {e.winner ? (
                      <small className="winner">
                        <Flag src={e.winner.flag} /> {e.winner.name} {e.winner.toPar && <span className={parClass(e.winner.toPar)}>{e.winner.toPar}</span>}
                      </small>
                    ) : e.teamResult ? (
                      <small className="winner">{e.teamResult}</small>
                    ) : (
                      <small>
                        {new Date(e.start).toLocaleDateString([], { month: 'short', day: 'numeric' })} – {new Date(e.end).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                        {e.purse ? ` · ${e.purse}` : ''}
                        {tvLine(e.tv, e.tour) ? ` · ${tvLine(e.tv, e.tour)}` : ''}
                      </small>
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        </section>
        </Block>
      ))}
      </Cols>
    </div>
  )
}
