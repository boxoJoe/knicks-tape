// The Handle: the season schedule. One team picked: its whole season with
// results and record. Several or none: the league calendar, a day at a time,
// with a month strip to jump around. Every game opens its gamecast.
import { useMemo, useState } from 'react'
import type { SlimGame } from '../../data/nba'
import { nbaTeam } from '../../data/nba-teams'
import { Block, Cols } from '../../components/Cols'
import { SeasonStrip } from '../../components/Charts'
import { useApp } from '../../state'
import { Logo, openGame, TeamBar, tipTime, usePick } from './parts'

const etDay = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
const TYPE: Record<SlimGame['ty'], string> = { pre: 'Preseason', reg: '', post: 'Playoffs', cup: 'NBA Cup' }

export function NbaSchedule() {
  const { nbaGames } = useApp()
  const pick = usePick()
  const one = pick.ids.length === 1 ? pick.ids[0] : null
  const games = useMemo(() => nbaGames.filter((g) => pick.has(g.a, g.h)), [nbaGames, pick])
  return (
    <div className="screen nba-sched">
      <TeamBar />
      {!nbaGames.length && <p className="empty">The schedule loads from ESPN.</p>}
      {one ? <TeamSeason id={one} games={games} /> : <Calendar games={games} />}
      <p className="sample">Times in your time zone. From ESPN.</p>
    </div>
  )
}

function TeamSeason({ id, games }: { id: string; games: SlimGame[] }) {
  const { setNbaGameId } = useApp()
  const t = nbaTeam(id)
  const [only, setOnly] = useState<'all' | 'left' | 'done'>('left')
  let w = 0
  let l = 0
  const rows = games.map((g) => {
    const home = g.h === id
    const us = home ? g.hs : g.as
    const them = home ? g.as : g.hs
    const res = g.st === 'post' && us !== undefined && them !== undefined && g.ty !== 'pre' ? (us > them ? 'W' : 'L') : ''
    if (res === 'W') w++
    if (res === 'L') l++
    return { g, home, us, them, res, rec: res ? `${w}-${l}` : '' }
  })
  const list = rows.filter((r) => only === 'all' || (only === 'done' ? r.g.st === 'post' : r.g.st !== 'post'))
  const month = (iso: string) => new Date(iso).toLocaleDateString([], { month: 'long', year: 'numeric' })
  const months = new Map<string, typeof list>()
  for (const r of only === 'done' ? [...list].reverse() : list) months.set(month(r.g.t), [...(months.get(month(r.g.t)) ?? []), r])
  const nextId = rows.find((r) => r.g.st !== 'post')?.g.id
  const jump = (gid: string) => {
    setOnly('all')
    requestAnimationFrame(() => document.getElementById(`ns-${gid}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
  }
  return (
    <section className="sec">
      <header className="sec-h">
        <h2>
          <Logo id={id} size={22} /> {t?.name} · {w}-{l}
        </h2>
        <div className="chips">
          {(['left', 'all', 'done'] as const).map((k) => (
            <button key={k} className={only === k ? 'chip on' : 'chip'} onClick={() => setOnly(k)}>
              {k === 'all' ? 'Season' : k === 'left' ? 'Ahead' : 'Results'}
            </button>
          ))}
        </div>
      </header>
      <SeasonStrip
        games={rows.filter((r) => r.g.ty !== 'pre').map((r) => ({ id: r.g.id, when: r.g.t, opp: `${r.home ? 'vs' : '@'} ${nbaTeam(r.home ? r.g.a : r.g.h)?.abbr ?? ''}`, margin: r.res ? r.us! - r.them! : undefined }))}
        nextId={nextId}
        jump={jump}
      />
      <Cols min={380} max={2}>
      {[...months].map(([m, gs]) => (
      <Block key={m} w={gs.length + 1}>
      <ul className="nba-season">
        <li className="g-month">{m}</li>
        {gs.map(({ g, home, us, them, res, rec }) => {
          const opp = home ? g.a : g.h
          return (
            <li key={g.id} id={`ns-${g.id}`} className={g.st === 'in' ? 'in' : ''}>
              <button onClick={() => openGame(g.id, setNbaGameId)}>
                <span className="ns-d">{new Date(g.t).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                <span className="ns-o">
                  {home ? 'vs' : '@'} <Logo id={opp} size={18} /> {nbaTeam(opp)?.short}
                  {TYPE[g.ty] && <small className="ns-ty">{TYPE[g.ty]}</small>}
                </span>
                <span className="ns-r">
                  {g.st === 'post' && us !== undefined ? (
                    <>
                      <span className={res === 'W' ? 'wl w' : res === 'L' ? 'wl l' : 'wl'}>{res || '–'}</span> {us}-{them} <small>{rec}</small>
                    </>
                  ) : g.st === 'in' ? (
                    <b className="live">
                      {us}-{them} · {g.d}
                    </b>
                  ) : (
                    <small>
                      {/postpon|cancel|tbd/i.test(g.d) ? g.d : tipTime(g.t)}
                      {g.tv ? ` · ${g.tv}` : ''}
                    </small>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      </Block>
      ))}
      </Cols>
    </section>
  )
}

function Calendar({ games }: { games: SlimGame[] }) {
  const { setNbaGameId } = useApp()
  const byDay = useMemo(() => {
    const m = new Map<string, SlimGame[]>()
    for (const g of games) {
      const d = etDay(g.t)
      m.set(d, [...(m.get(d) ?? []), g])
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [games])
  const today = etDay(new Date().toISOString())
  const startIdx = Math.max(0, byDay.findIndex(([d]) => d >= today))
  const [from, setFrom] = useState<number | null>(null)
  const at = from ?? Math.max(0, startIdx - 1)
  const months = useMemo(() => {
    const seen = new Map<string, number>()
    byDay.forEach(([d], i) => {
      const k = d.slice(0, 7)
      if (!seen.has(k)) seen.set(k, i)
    })
    return [...seen.entries()]
  }, [byDay])
  const shown = byDay.slice(at, at + 7)
  return (
    <>
      <nav className="chips sc-days" aria-label="Month">
        {months.map(([m, i]) => (
          <button key={m} className={shown[0]?.[0].startsWith(m) ? 'chip on' : 'chip'} onClick={() => setFrom(i)}>
            {new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 2).toLocaleDateString([], { month: 'short', year: '2-digit' })}
          </button>
        ))}
        <button className="chip" onClick={() => setFrom(null)}>
          Today
        </button>
      </nav>
      {at > 0 && (
        <button className="crowd-more" onClick={() => setFrom(Math.max(0, at - 7))}>
          ← Earlier days
        </button>
      )}
      <Cols min={400} max={2} className="gap">
      {shown.map(([d, list]) => (
        <Block key={d} w={list.length + 1}>
        <section className="sc-day">
          <h3>
            {new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), 12).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}
            {d === today && ' · Today'} <small>{list.length} {list.length === 1 ? "game" : "games"}</small>
          </h3>
          <ul className="nba-cal">
            {list.map((g) => (
              <li key={g.id}>
                <button onClick={() => openGame(g.id, setNbaGameId)} className={g.st === 'in' ? 'in' : ''}>
                  <span className="nc-t">
                    <Logo id={g.a} size={18} /> {nbaTeam(g.a)?.abbr} <b>{g.st !== 'pre' ? g.as : ''}</b>
                  </span>
                  <span className="nc-at">@</span>
                  <span className="nc-t">
                    <Logo id={g.h} size={18} /> {nbaTeam(g.h)?.abbr} <b>{g.st !== 'pre' ? g.hs : ''}</b>
                  </span>
                  <small>{g.st === 'pre' ? `${tipTime(g.t)}${g.tv ? ` · ${g.tv}` : ''}` : g.d}</small>
                </button>
              </li>
            ))}
          </ul>
        </section>
        </Block>
      ))}
      </Cols>
      {at + 7 < byDay.length && (
        <button className="crowd-more" onClick={() => setFrom(at + 7)}>
          Later days →
        </button>
      )}
    </>
  )
}
