import { useEffect, useRef, useState } from 'react'
import { FANTASY, fantasyOn, fantasyPoints, fetchFantasyGame, fetchFantasySlate, pace, type FGame, type FPlayer, type FTeam, type Ppr } from '../../data/fantasy'

type Slate = Awaited<ReturnType<typeof fetchFantasySlate>>
const get = async (url: string) => {
  const r = await fetch(url, { cache: 'no-store' })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.text()
}
const read = <T,>(k: string, d: T): T => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? '') as T
  } catch {
    return d
  }
}
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v))
  } catch {
    /* private mode */
  }
}
const GAMES = 'nyg.fantasy.games'
const PPR = 'nyg.fantasy.ppr'

/** Live box scores every 10 seconds (ESPN updates them after each play); the slate every minute; finished games once. */
export function useFantasy(active: boolean) {
  const [slate, setSlate] = useState<Slate>({})
  const [games, setGames] = useState<Record<string, FGame>>(() => read(GAMES, {}))
  const [at, setAt] = useState<number>(0)
  const have = useRef(games)
  have.current = games
  const last = useRef<Slate>({})
  useEffect(() => {
    if (!active || !fantasyOn()) return
    let stop = false
    let n = 0
    let force = false
    const tick = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const s = n++ % 6 === 0 || !Object.keys(last.current).length ? await fetchFantasySlate(get) : null
        if (stop) return
        if (s) {
          setSlate(s)
          last.current = s
        }
        const cur = last.current
        const ids = [...new Set(Object.values(cur).filter((g) => g.state === 'in' || (g.state === 'post' && (force || have.current[g.id]?.state !== 'post')) || (g.state === 'pre' && new Date(g.date).getTime() < Date.now())).map((g) => g.id))]
        force = false
        const got = await Promise.all(ids.map((id) => fetchFantasyGame(get, id).catch(() => null)))
        if (stop) return
        if (got.some(Boolean)) {
          const next = { ...have.current }
          for (const g of got) if (g) next[g.id] = g
          setGames(next)
          write(GAMES, next)
        }
        setAt(Date.now())
      } catch {
        /* next tick */
      }
    }
    tick()
    const id = setInterval(tick, 10e3)
    const onVisible = () => document.visibilityState === 'visible' && tick()
    document.addEventListener('visibilitychange', onVisible)
    // Pull to refresh: start over and fetch every game again, finished ones included.
    const onPull = () => {
      force = true
      last.current = {}
      n = 0
      tick()
    }
    window.addEventListener('nyg-fantasy-refresh', onPull)
    return () => {
      stop = true
      clearInterval(id)
      window.removeEventListener('nyg-fantasy-refresh', onPull)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [active])
  return { slate, games, at }
}

const fmt = (x: number) => x.toFixed(2)
const total = (t: FTeam, slate: Slate, games: Record<string, FGame>, ppr: Ppr) => {
  let week = 0
  let proj = 0
  let leftToPlay = 0
  for (const p of t.players) {
    const g = games[slate[p.team]?.id ?? '']
    week += fantasyPoints(p, g, ppr)?.pts ?? 0
    proj += pace(p, g, ppr)
    if (!g || g.state !== 'post') leftToPlay++
  }
  return { week, proj: t.prev + proj, total: t.prev + week, leftToPlay }
}

function Cell({ p, slate, games, ppr, side }: { p: FPlayer; slate: Slate; games: Record<string, FGame>; ppr: Ppr; side: 'l' | 'r' }) {
  const s = slate[p.team]
  const g = games[s?.id ?? '']
  const now = fantasyPoints(p, g, ppr)
  const live = g?.state === 'in'
  const when = g && g.state !== 'pre' ? (g.state === 'post' ? `${g.score[g.teams[0]]}-${g.score[g.teams[1]]} Final` : g.detail) : s ? new Date(s.date).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : ''
  return (
    <div className={`fx-cell ${side}${live ? ' live' : ''}${g?.state === 'post' ? ' done' : ''}`}>
      <div className="fx-who">
        <b>{p.name}</b>
        <small>
          {p.team} {s ? `${s.home ? 'vs' : '@'} ${s.opp}` : ''}
        </small>
        <small>{when}</small>
        {now?.line && <small className="fx-line">{now.line}</small>}
      </div>
      <div className="fx-pts">
        <b key={now?.pts ?? 'x'} className={live ? 'fx-flash' : ''}>
          {now ? fmt(now.pts) : '-'}
        </b>
        <small>{p.proj.toFixed(2)}</small>
      </div>
    </div>
  )
}

export function GiantsFantasy({ active = true }: { active?: boolean }) {
  const { slate, games, at } = useFantasy(active)
  const [ppr, setPpr] = useState<Ppr>(() => read<Ppr>(PPR, 1))
  if (!fantasyOn()) return <p className="empty">This matchup has ended.</p>
  const [a, b] = FANTASY.teams
  const ta = total(a, slate, games, ppr)
  const tb = total(b, slate, games, ppr)
  const lead = ta.total - tb.total
  const share = Math.max(4, Math.min(96, (ta.proj / (ta.proj + tb.proj)) * 100 + (ta.proj - tb.proj) * 0.6))
  const anyLive = Object.values(games).some((g) => g.state === 'in')
  return (
    <div className="screen fx">
      <section className="fx-head">
        <p className="fx-kicker">
          {FANTASY.title} · two-week total {anyLive && <span className="fx-livedot">Live</span>}
          {at > 0 && <span className="fx-at"> · updated {new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</span>}
        </p>
        <div className="fx-totals">
          {([[a, ta, 'l'], [b, tb, 'r']] as const).map(([t, x, side]) => (
            <div key={t.name} className={`fx-team ${side}${(side === 'l' ? lead > 0 : lead < 0) ? ' ahead' : ''}`}>
              <b key={x.total} className="fx-big fx-flash">
                {fmt(x.total)}
              </b>
              <strong>{t.name}</strong>
              <small>
                Week 1: {fmt(t.prev)} · Week 2: {fmt(x.week)}
              </small>
              <small>On pace for {fmt(x.proj)}</small>
              <small>
                {x.leftToPlay} of {t.players.length} still to finish
              </small>
            </div>
          ))}
        </div>
        <div className="fx-bar" aria-label="Projected finish">
          <i style={{ width: `${share}%` }} />
        </div>
        <p className="fx-margin">{Math.abs(lead) < 0.005 ? 'Tied' : `${lead > 0 ? a.name : b.name} by ${fmt(Math.abs(lead))}`}</p>
      </section>

      <div className="fx-rows">
        {a.players.map((p, i) => (
          <div className="fx-row" key={p.slot + i}>
            <Cell p={p} slate={slate} games={games} ppr={ppr} side="l" />
            <span className="fx-slot">{p.slot}</span>
            <Cell p={b.players[i]} slate={slate} games={games} ppr={ppr} side="r" />
          </div>
        ))}
        <div className="fx-row fx-sum">
          <div className="fx-cell l">
            <b>{fmt(ta.week)}</b>
          </div>
          <span className="fx-slot">This week</span>
          <div className="fx-cell r">
            <b>{fmt(tb.week)}</b>
          </div>
        </div>
      </div>

      <div className="fx-opts">
        <span>Catches count</span>
        {([[1, '1 point'], [0.5, 'Half'], [0, 'None']] as const).map(([v, label]) => (
          <button key={v} className={ppr === v ? 'on' : ''} onClick={() => (setPpr(v), write(PPR, v))}>
            {label}
          </button>
        ))}
      </div>
      <p className="legend-note">
        Scored here from ESPN's live NFL box scores, refreshed every 10 seconds while this screen is open{at ? ` (last ${new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })})` : ''}. The small number is the pregame projection. Defense
        totals are an estimate and stat corrections can move the league's official score. This screen removes itself after Tuesday, December 22.
      </p>
    </div>
  )
}

/** A one-line score for the Today header, linking to the matchup. */
export function FantasyStrip() {
  const { slate, games } = useFantasy(true)
  if (!fantasyOn()) return null
  const ppr = read<Ppr>(PPR, 1)
  const [a, b] = FANTASY.teams
  return (
    <a className="fx-strip" href="#nyg-fantasy">
      <span>Fantasy</span>
      <b>{fmt(total(a, slate, games, ppr).total)}</b>
      <small>
        {a.name} vs {b.name}
      </small>
      <b>{fmt(total(b, slate, games, ppr).total)}</b>
    </a>
  )
}
