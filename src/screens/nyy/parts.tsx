// Shared baseball pieces for The Pinstripe: team chips, the base-out diamond,
// the count, the line score, box scores, pitch-by-pitch and the win
// probability strip.
import { useState } from 'react'
import { Chips } from '../../components/ui'
import { isUs, type AtBat, type GameDetail, type MGame, type Pitch } from '../../data/nyy'
import { gameDay, gameTime } from '../../lib/time'

export function Tm({ abbr, id, size = 'sm' }: { abbr: string; id?: string; size?: 'xs' | 'sm' | 'lg' }) {
  return <span className={`crest ${size}${isUs(id) || abbr === 'NYY' ? ' nyy-me' : ''}`}>{abbr}</span>
}

/** Bases (first, second, third) with outs below. */
export function Diamond({ on, outs, size = 64 }: { on: [boolean, boolean, boolean]; outs?: number; size?: number }) {
  const base = (x: number, y: number, lit: boolean, label: string) => <rect x={x - 7} y={y - 7} width="14" height="14" transform={`rotate(45 ${x} ${y})`} className={lit ? 'base on' : 'base'} aria-label={lit ? `runner on ${label}` : undefined} />
  return (
    <span className="diamond" role="img" aria-label={`${on.filter(Boolean).length ? 'Runners on ' + ['first', 'second', 'third'].filter((_, i) => on[i]).join(' and ') : 'Bases empty'}${outs !== undefined ? `, ${outs} out` : ''}`}>
      <svg width={size} height={size * 0.72} viewBox="0 0 64 46">
        {base(50, 24, on[0], 'first')}
        {base(32, 10, on[1], 'second')}
        {base(14, 24, on[2], 'third')}
      </svg>
      {outs !== undefined && (
        <span className="outs">
          {[0, 1, 2].map((i) => (
            <i key={i} className={i < outs ? 'on' : ''} />
          ))}
        </span>
      )}
    </span>
  )
}

export function Count({ b, s, o }: { b: number; s: number; o: number }) {
  const dots = (n: number, max: number, cls: string) => Array.from({ length: max }, (_, i) => <i key={i} className={i < n ? `on ${cls}` : ''} />)
  return (
    <div className="count" aria-label={`${b} balls, ${s} strikes, ${o} outs`}>
      <span>
        B {dots(b, 4, 'b')}
      </span>
      <span>
        S {dots(s, 3, 's')}
      </span>
      <span>
        O {dots(o, 3, 'o')}
      </span>
    </div>
  )
}

export function LineScore({ d }: { d: GameDetail }) {
  const n = Math.max(9, d.away.innings.length, d.home.innings.length)
  const cols = Array.from({ length: n }, (_, i) => i)
  const cur = d.state === 'in' ? (d.inning ?? 0) - 1 : -1
  const row = (t: GameDetail['away'], top: boolean) => (
    <tr className={isUs(t.id) ? 'us' : ''}>
      <th>
        <Tm abbr={t.abbr} id={t.id} size="xs" /> <span className="ls-name">{t.abbr}</span>
      </th>
      {cols.map((i) => (
        <td key={i} className={i === cur && ((top && d.half === 'Top') || (!top && d.half === 'Bottom')) ? 'now' : ''}>
          {t.innings[i] ?? (i < n && d.state === 'post' && !top && i === t.innings.length ? 'X' : '')}
        </td>
      ))}
      <td className="tot">{t.runs ?? ''}</td>
      <td className="tot">{t.hits ?? ''}</td>
      <td className="tot">{t.errors ?? ''}</td>
    </tr>
  )
  return (
    <div className="ls-wrap">
      <table className="lines ls">
        <thead>
          <tr>
            <th />
            {cols.map((i) => (
              <th key={i}>{i + 1}</th>
            ))}
            <th>R</th>
            <th>H</th>
            <th>E</th>
          </tr>
        </thead>
        <tbody>
          {row(d.away, true)}
          {row(d.home, false)}
        </tbody>
      </table>
    </div>
  )
}

export function BoxScore({ d }: { d: GameDetail }) {
  const [side, setSide] = useState<'a' | 'h'>(isUs(d.home.id) ? 'h' : 'a')
  const t = d.box[side === 'a' ? 0 : 1]
  if (!t) return null
  return (
    <div className="boxscore">
      <Chips
        value={side}
        options={[
          { id: 'a', label: d.away.abbr },
          { id: 'h', label: d.home.abbr },
        ]}
        onChange={setSide}
      />
      <div className="tbl-wrap">
        <table className="st-table box">
          <thead>
            <tr>
              <th className="l">Batters</th>
              {t.batLabels.map((l) => (
                <th key={l}>{l}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.bat.map((p) => (
              <tr key={p.id} className={p.sub ? 'sub' : ''}>
                <td className="l">
                  {p.name} <small>{p.pos}</small>
                </td>
                {p.stats.map((v, i) => (
                  <td key={i}>{v}</td>
                ))}
              </tr>
            ))}
            {t.batTotals.length > 0 && (
              <tr className="totals">
                <td className="l">Team</td>
                {t.batLabels.map((_, i) => (
                  <td key={i}>{t.batTotals[i]}</td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="tbl-wrap">
        <table className="st-table box">
          <thead>
            <tr>
              <th className="l">Pitchers</th>
              {t.pitLabels.map((l) => (
                <th key={l}>{l}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.pit.map((p) => (
              <tr key={p.id}>
                <td className="l">
                  {p.name} {p.note && <small className={/^W/.test(p.note) ? 'up' : /^L/.test(p.note) ? 'down' : ''}>{p.note}</small>}
                </td>
                {p.stats.map((v, i) => (
                  <td key={i}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const pitchCls = (p: Pitch) => `pitch ${p.kind}`
/** The strike zone with this at-bat's pitches, numbered, plus the list. */
export function AtBatView({ ab }: { ab: AtBat }) {
  // ESPN's pitch coordinates (calibrated on called strikes): the zone spans about x 85-150, y 140-195.
  const sx = (x?: number) => (x === undefined ? 50 : Math.max(4, Math.min(96, 27 + (x - 85) * 0.708)))
  const sy = (y?: number) => (y === undefined ? 60 : Math.max(4, Math.min(116, 30 + (y - 140) * 1.09)))
  return (
    <div className="ab">
      <svg className="zone" viewBox="0 0 100 120" aria-hidden="true">
        <rect x="27" y="30" width="46" height="60" className="zone-box" />
        {[42.3, 57.6].map((x) => (
          <line key={x} x1={x} y1="30" x2={x} y2="90" className="zone-grid" />
        ))}
        {[50, 70].map((y) => (
          <line key={y} x1="27" y1={y} x2="73" y2={y} className="zone-grid" />
        ))}
        {ab.pitches.map((p) => (
          <g key={p.n}>
            <circle cx={sx(p.x)} cy={sy(p.y)} r="6" className={pitchCls(p)} />
            <text x={sx(p.x)} y={sy(p.y) + 2.6} textAnchor="middle" className="pitch-n">
              {p.n}
            </text>
          </g>
        ))}
      </svg>
      <ol className="pitches">
        {ab.pitches.map((p) => (
          <li key={p.n}>
            <i className={pitchCls(p)}>{p.n}</i>
            <span>
              <b>{p.call}</b>
              <small>
                {[p.type, p.mph && `${p.mph} mph`].filter(Boolean).join(' · ')}
              </small>
            </span>
            <em>{p.count}</em>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** Plays grouped by half-inning, newest first. */
export function PlayByPlay({ d, onlyScoring }: { d: GameDetail; onlyScoring?: boolean }) {
  const list = d.atBats.filter((a) => a.result && (!onlyScoring || a.scoring))
  const groups: { key: string; label: string; items: AtBat[] }[] = []
  for (const a of [...list].reverse()) {
    const key = `${a.inning}-${a.half}`
    let g = groups.find((x) => x.key === key)
    if (!g) groups.push((g = { key, label: `${a.half === 'Top' ? 'Top' : 'Bottom'} ${ordinalInning(a.inning)} · ${a.half === 'Top' ? d.away.abbr : d.home.abbr} batting`, items: [] }))
    g.items.push(a)
  }
  if (!groups.length) return <p className="empty sm">{onlyScoring ? 'No runs yet.' : 'Plays appear here once the game starts.'}</p>
  return (
    <div className="pbp">
      {groups.map((g) => (
        <section key={g.key}>
          <h3 className="pbp-h">{g.label}</h3>
          {g.items.map((a) => (
            <div key={a.id} className={a.scoring ? 'pbp-row scoring' : 'pbp-row'}>
              <p>
                {a.subs?.map((s) => (
                  <small key={s} className="sub-note">
                    {s}.{' '}
                  </small>
                ))}
                {a.result}
              </p>
              {a.scoring && (
                <span className="pbp-score">
                  {d.away.abbr} {a.away}, {d.home.abbr} {a.home}
                </span>
              )}
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}
export const ordinalInning = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')

/** Win probability for the Yankees across the game. */
export function WinTrend({ d }: { d: GameDetail }) {
  if (!d.winTrend?.length) return null
  const usHome = isUs(d.home.id)
  const pts = d.winTrend.map((v) => (usHome ? v : 100 - v))
  const w = 300
  const path = pts.map((v, i) => `${i ? 'L' : 'M'}${(i / Math.max(1, pts.length - 1)) * w} ${100 - v}`).join(' ')
  const now = pts[pts.length - 1]
  return (
    <figure className="nwp">
      <figcaption>
        Yankees win probability <b>{now}%</b>
      </figcaption>
      <svg viewBox={`0 0 ${w} 100`} preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" y1="50" x2={w} y2="50" className="nwp-mid" />
        <path d={`${path} L${w} 100 L0 100 z`} className="nwp-fill" />
        <path d={path} className="nwp-line" />
      </svg>
    </figure>
  )
}

/** One row of the schedule or a results list. */
export function GameRow({ g, onOpen }: { g: MGame; onOpen?: () => void }) {
  const won = g.us !== undefined && g.them !== undefined && g.us > g.them
  return (
    <button className={`yg-row${g.state === 'in' ? ' live' : ''}${g.kind === 'post' ? ' octo' : ''}`} onClick={onOpen} disabled={!onOpen}>
      <span className="yg-date">
        <b>{new Date(g.date).toLocaleDateString([], { month: 'short' })}</b>
        <span>{new Date(g.date).getDate()}</span>
      </span>
      <span className="yg-b">
        <strong>
          {g.home ? 'vs' : '@'} <Tm abbr={g.opp.abbr} id={g.opp.id} size="xs" /> {g.opp.short}
        </strong>
        <small>
          {g.note && <i className="yg-note">{g.note.replace(/ - /, ' · ')}</i>}
          {g.postponed ? 'Postponed' : g.state === 'post' ? [g.wp && `W ${g.wp}`, g.lp && `L ${g.lp}`, g.sv && `S ${g.sv}`, g.tv.length && g.tv.slice(0, 2).join(', ')].filter(Boolean).join(' · ') : g.state === 'in' ? `${g.detail}${g.tv.length ? ` · ${g.tv.slice(0, 2).join(', ')}` : ''}` : `${gameDay(g.date)}${g.timeTbd ? '' : ` · ${gameTime(g.date)}`} · ${g.tv.length ? g.tv.slice(0, 2).join(', ') : 'TV TBA'}`}
        </small>
      </span>
      {g.state !== 'pre' && !g.postponed && g.us !== undefined && (
        <span className={g.state === 'in' ? 'yg-res live' : won ? 'yg-res w' : 'yg-res l'}>
          {g.state === 'in' ? '' : won ? 'W ' : 'L '}
          {g.us}-{g.them}
          {g.state === 'post' && /\/\d+/.test(g.detail) && <small>{g.detail.split('/')[1]}</small>}
        </span>
      )}
    </button>
  )
}
