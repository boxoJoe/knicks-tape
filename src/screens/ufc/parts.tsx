// Shared UFCTape pieces: a bout row (with picks and the tale of the tape),
// fighter flags and rank badges.
import { useEffect, useState } from 'react'
import { Block, Cols } from '../../components/Cols'
import { Icon } from '../../components/Icon'
import { rankOf, resultLine, type Bout, type Corner, type Fighter, type Ufc } from '../../data/ufc'
import { tap } from '../../lib/haptics'
import { useApp } from '../../state'

export function Flag({ c }: { c: { flag?: string; country?: string } }) {
  if (!c.flag) return null
  return <img className="flag" src={c.flag} alt={c.country ?? ''} title={c.country} loading="lazy" onError={(e) => (e.currentTarget.style.display = 'none')} />
}

export function RankBadge({ r }: { r: string | null }) {
  if (!r) return null
  return <span className={r === 'C' ? 'rkb champ' : 'rkb'}>{r === 'C' ? 'Champ' : r}</span>
}

const wins = (pair?: string) => (pair ? pair.split('-')[0] : '–')
const inches = (s?: string) => Number(s?.match(/(\d+(?:\.\d+)?)/)?.[1] ?? NaN)
const height = (s?: string) => {
  const m = s?.match(/(\d+)'\s*(\d+)/)
  return m ? Number(m[1]) * 12 + Number(m[2]) : NaN
}

/** Side-by-side fighter comparison. */
export function TaleOfTape({ a, b, fa, fb }: { a: Corner; b: Corner; fa?: Fighter; fb?: Fighter }) {
  if (!fa && !fb) return <p className="gd-note">Loading fighter profiles…</p>
  const rows: [string, string | number | undefined, string | number | undefined, 'hi' | 'lo' | null][] = [
    ['Record', fa?.record || a.record, fb?.record || b.record, null],
    ['KO/TKO wins', wins(fa?.ko), wins(fb?.ko), 'hi'],
    ['Sub wins', wins(fa?.sub), wins(fb?.sub), 'hi'],
    ['Age', fa?.age, fb?.age, null],
    ['Height', fa?.height, fb?.height, null],
    ['Reach', fa?.reach, fb?.reach, null],
    ['Stance', fa?.stance, fb?.stance, null],
    ['Style', fa?.style, fb?.style, null],
    ['Team', fa?.team, fb?.team, null],
    ['From', fa?.country ?? a.country, fb?.country ?? b.country, null],
  ]
  const edge = (label: string, x: unknown, y: unknown) => {
    if (label === 'Reach') return [inches(x as string), inches(y as string)]
    if (label === 'Height') return [height(x as string), height(y as string)]
    if (label.endsWith('wins')) return [Number(x), Number(y)]
    return [NaN, NaN]
  }
  return (
    <table className="tot fight-tape">
      <tbody>
        {rows.map(([label, x, y]) => {
          if (x === undefined && y === undefined) return null
          const [nx, ny] = edge(label, x, y)
          return (
            <tr key={label}>
              <td className={nx > ny ? 'edge' : ''}>{x ?? '–'}</td>
              <th>{label}</th>
              <td className={ny > nx ? 'edge' : ''}>{y ?? '–'}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function Side({ c, ufc, weight, win, lose, picked, canPick, onPick }: { c: Corner; ufc: Ufc; weight: string; win: boolean; lose: boolean; picked: boolean; canPick: boolean; onPick: () => void }) {
  const body = (
    <>
      <span className="f-name">
        <Flag c={c} />
        <b>{c.name}</b>
        <RankBadge r={rankOf(ufc, c.name, weight)} />
      </span>
      <small>
        {c.record}
        {win && <span className="wl w">W</span>}
        {lose && <span className="wl l">L</span>}
        {picked && <span className="pick-tag">Your pick</span>}
      </small>
    </>
  )
  return canPick ? (
    <button className={`f-side${picked ? ' picked' : ''}${win ? ' won' : ''}`} onClick={onPick} aria-pressed={picked} aria-label={`Pick ${c.name}`}>
      {body}
    </button>
  ) : (
    <div className={`f-side${picked ? ' picked' : ''}${win ? ' won' : ''}${lose ? ' lost' : ''}`}>{body}</div>
  )
}

export function BoutRow({ b, open: startOpen = false }: { b: Bout; open?: boolean }) {
  const app = useApp()
  const [open, setOpen] = useState(startOpen)
  const pick = app.picks[b.id]
  const canPick = b.state === 'pre'
  const r = b.result
  const fa = app.ufc.fighters[b.a.id]
  const fb = app.ufc.fighters[b.b.id]
  const { wantFighter } = app
  useEffect(() => {
    if (!open) return
    wantFighter(b.a.id)
    wantFighter(b.b.id)
  }, [open, b.a.id, b.b.id, wantFighter])
  const toggle = () => {
    tap()
    setOpen(!open)
  }
  const choose = (side: 'a' | 'b') => {
    tap()
    app.setPick(b.id, pick === side ? null : side)
  }
  const pickResult = r && pick && r.winner !== 'none' ? (r.winner === pick ? 'hit' : 'miss') : null
  return (
    <article className={`bout${b.main ? ' main' : ''}${b.state === 'in' ? ' live' : ''}`}>
      <header className="bout-h">
        <span>
          {b.main ? <b className="tag-main">Main event</b> : b.coMain ? <b className="tag-co">Co-main</b> : null}
          {b.title && <b className="tag-title">Title fight</b>}
          {b.weight} · {b.rounds} rds
        </span>
        {b.state === 'in' ? (
          <span className="live-dot">LIVE {b.detail}</span>
        ) : r ? (
          <span className={pickResult ? `res ${pickResult}` : 'res'}>
            {resultLine(b)}
            {pickResult === 'hit' && ' · ✓ pick'}
            {pickResult === 'miss' && ' · ✗ pick'}
          </span>
        ) : null}
      </header>
      <div className="bout-sides">
        <Side c={b.a} ufc={app.ufc} weight={b.weight} win={r?.winner === 'a'} lose={r?.winner === 'b'} picked={pick === 'a'} canPick={canPick} onPick={() => choose('a')} />
        <span className="vs">vs</span>
        <Side c={b.b} ufc={app.ufc} weight={b.weight} win={r?.winner === 'b'} lose={r?.winner === 'a'} picked={pick === 'b'} canPick={canPick} onPick={() => choose('b')} />
      </div>
      {r && b.a.scores?.length && b.b.scores?.length ? (
        <p className="cards">
          Judges: {b.a.scores.map((x, i) => (r.winner === 'b' ? `${b.b.scores![i]}-${x}` : `${x}-${b.b.scores![i]}`)).join(', ')}
        </p>
      ) : null}
      <button className="tape-btn" onClick={toggle} aria-expanded={open}>
        {open ? 'Hide tale of the tape' : 'Tale of the tape'} <Icon name={open ? 'close' : 'more'} size={14} />
      </button>
      {open && <TaleOfTape a={b.a} b={b.b} fa={fa} fb={fb} />}
    </article>
  )
}

/** The card in running order, grouped main card first. */
export function Card({ bouts, openMain }: { bouts: Bout[]; openMain?: boolean }) {
  const groups = ['Main card', 'Prelims', 'Early prelims', 'Fight card'] as const
  return (
    <>
      {groups.map((g) => {
        const list = bouts.filter((b) => b.segment === g).reverse()
        if (!list.length) return null
        return (
          <section key={g} className="sec card-seg">
            <h2 className="h2">
              {g}
              <small> · {new Date(list.at(-1)!.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</small>
            </h2>
            <Cols className="bouts" min={300} max={2}>
              {list.map((b) => (
                <Block key={b.id} w={openMain && b.main ? 4 : 1}>
                  <BoutRow b={b} open={openMain && b.main} />
                </Block>
              ))}
            </Cols>
          </section>
        )
      })}
    </>
  )
}
