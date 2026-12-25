// What computing costs: renting an AI chip by the hour, buying tokens by the million. The market
// price per chip and its history, what each cloud charges, what each model charges, and a
// calculator that turns a day's tokens into a month's bill. Sources in src/data/byte.ts.
import { useMemo, useState } from 'react'
import { Cols } from '../../components/Cols'
import { Chips } from '../../components/ui'
import { blended, CHIPS, chipName, CLOUDS, GAUGE_SIZE, tokenGauge, type Chip, type CloudPrice, type Model } from '../../data/byte'
import { chipMove, moveText, usd } from '../../data/byte-topline'
import { usePersistent } from '../../lib/storage'
import type { Story } from '../../data/types'
import { useApp } from '../../state'
import { ago } from '../../lib/time'
import { fmtDate, Mod, Spark, StoryList } from '../register/parts'
import { Credit, Out, PriceLines, useDesk, type Line } from './parts'

const OD = 'var(--byte-c1)'
const SPOT = 'var(--byte-c2)'
const YEAR = 'var(--byte-c3)'
const RANGES = [{ id: '13', label: '3 months' }, { id: '26', label: '6 months' }, { id: '60', label: 'A year' }]

const GetDeploying = ({ asOf }: { asOf: string }) => (
  <Credit>
    <Out href="https://getdeploying.com/gpus">GetDeploying, GPU rental price history</Out>, <Out href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out>, read {fmtDate(asOf)}. The middle provider’s list price for one chip for one hour, by week.
  </Credit>
)

/** One line per chip: its price now, its year, its move. Shared with the Briefing. */
export function ChipBoard({ chips, pick, value, limit }: { chips: Chip[]; pick: (slug: string) => void; value?: string; limit?: number }) {
  return (
    <ul className="byte-chips">
      {chips.filter((c) => c.od).slice(0, limit).map((c) => {
        const m = chipMove(c, 4)
        return (
          <li key={c.slug}>
            <button className={c.slug === value ? 'on' : undefined} aria-pressed={c.slug === value} onClick={() => pick(c.slug)}>
              <span>
                <strong>{chipName(c.slug)}</strong>
                <small>{CHIPS.find((x) => x.slug === c.slug)?.note}</small>
              </span>
              <Spark values={c.weeks.flatMap((w) => (w.od ? [w.od] : []))} w={84} h={28} color={OD} fill={false} />
              <span className="n">
                <b>{usd(c.od!)}</b>
                <small>{m ? moveText(m.pct) : 'an hour'}</small>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function Market() {
  const { byte, byteChip, setByteChip } = useApp()
  const [range, setRange] = useState('26')
  const list = byte.chips.list
  const c = list.find((x) => x.slug === byteChip) ?? list[0]
  if (!c) return null
  const weeks = c.weeks.slice(-Number(range))
  const line = (k: 'od' | 'spot' | 'r12', label: string, color: string): Line => ({ label, color, pts: weeks.flatMap((w) => (w[k] ? [[w.w, w[k]!] as [string, number]] : [])) })
  const [m, y] = [chipMove(c, 4), chipMove(c, 52)]
  return (
    <section className="byte-market">
      <div className="byte-hero-n">
        <div>
          <span>{chipName(c.slug)}, rented by the hour</span>
          <b>{c.od ? usd(c.od) : 'No current price'}</b>
          <p>
            {m && <span>{moveText(m.pct)} in a month</span>}
            {y && <span>{moveText(y.pct)} in a year</span>}
          </p>
        </div>
        <dl>
          {c.spot && <div><dt>Spot</dt><dd>{usd(c.spot)}</dd></div>}
          {c.r12 && <div><dt>One-year lease</dt><dd>{usd(c.r12)}</dd></div>}
          {c.low && c.high && <div><dt>Cheapest to dearest</dt><dd>{usd(c.low)} to {usd(c.high)}</dd></div>}
        </dl>
      </div>
      <Chips value={range} options={RANGES} onChange={setRange} />
      <PriceLines label={`${chipName(c.slug)} price per hour by week`} fmt={usd} lines={[line('od', 'On demand', OD), line('spot', 'Spot', SPOT), line('r12', 'One-year', YEAR)]} />
      <p className="reg-sub">Spot is spare capacity: cheaper, but the owner can take it back at any moment.</p>
      <h3 className="byte-h3">Every chip on the board <small>price an hour, change in a month</small></h3>
      <ChipBoard chips={list} value={c.slug} pick={setByteChip} />
      <GetDeploying asOf={byte.chips.asOf} />
    </section>
  )
}

/** What each cloud lists for one chip: a dot for on demand, a dot for spot, on one scale. */
function Clouds() {
  const { byte, byteChip } = useApp()
  const have = CHIPS.filter((c) => byte.clouds.list.some((p) => p.chip === c.slug))
  const [own, setOwn] = useState<string | null>(null)
  const chip = own ?? (have.some((c) => c.slug === byteChip) ? byteChip : have[0]?.slug)
  if (!chip) return null
  const rows = byte.clouds.list.filter((p): p is CloudPrice & { od: number } => p.chip === chip && !!p.od).sort((a, b) => a.od - b.od)
  const max = Math.max(...rows.map((r) => r.od))
  return (
    <Mod title="What each cloud charges" note="List price for one chip for one hour, cheapest first">
      <Chips value={chip} options={have.map((c) => ({ id: c.slug, label: c.name }))} onChange={setOwn} />
      <p className="byte-legend"><span><i style={{ background: OD }} />On demand</span>{rows.some((r) => r.spot) && <span><i style={{ background: SPOT }} />Spot</span>}</p>
      <ul className="byte-ladder">
        {rows.map((r) => (
          <li key={r.cloud} title={`${CLOUDS.find((c) => c.id === r.cloud)?.name}: ${usd(r.od)} on demand${r.spot ? `, ${usd(r.spot)} spot` : ''}`}>
            <span>{CLOUDS.find((c) => c.id === r.cloud)?.name ?? r.cloud}</span>
            <span className="t">
              {r.spot && <u style={{ left: `${(r.spot / max) * 100}%`, width: `${((r.od - r.spot) / max) * 100}%` }} />}
              <i style={{ left: `${(r.od / max) * 100}%`, background: OD }} />
              {r.spot && <i style={{ left: `${(r.spot / max) * 100}%`, background: SPOT }} />}
            </span>
            <span className="n"><b>{usd(r.od)}</b><small>{r.spot ? `${usd(r.spot)} spot` : ''}</small></span>
          </li>
        ))}
      </ul>
      <Credit>
        Each cloud’s published prices as collected by the <Out href="https://github.com/skypilot-org/skypilot-catalog">SkyPilot project’s catalog</Out>, read {ago(byte.clouds.readAt)} ago. The middle price across regions and machine sizes; big customers negotiate less.
      </Credit>
    </Mod>
  )
}

type Sort = 'rank' | 'price' | 'new'
function Tokens() {
  const { byte } = useApp()
  const [sort, setSort] = useState<Sort>('rank')
  const [n, setN] = useState(12)
  const list = byte.models.list
  const rows = useMemo(() => {
    const top = list.filter((m) => m.rank).slice(0, 60)
    if (sort === 'price') return [...top].sort((a, b) => blended(a) - blended(b))
    if (sort === 'new') return [...list].sort((a, b) => b.created.localeCompare(a.created))
    return top
  }, [list, sort])
  const g = tokenGauge(list)
  if (!list.length) return null
  const shown = rows.slice(0, n)
  const max = Math.max(...shown.map((m) => m.out))
  return (
    <Mod title="What tokens cost" note="Dollars per million tokens">
      {g !== undefined && <p className="byte-gauge"><b>{usd(g)}</b><span>The middle price of a million tokens across the {GAUGE_SIZE} most used models, three read for each one written.</span></p>}
      {byte.models.daily.length > 2 && <PriceLines label="Middle token price by day" fmt={usd} height={150} lines={[{ label: 'Per million', color: OD, pts: byte.models.daily }]} />}
      <Chips value={sort} options={[{ id: 'rank', label: 'Most used' }, { id: 'price', label: 'Cheapest' }, { id: 'new', label: 'Newest' }]} onChange={(s) => { setSort(s); setN(12) }} />
      <p className="byte-legend"><span><i style={{ background: OD }} />Written by the model</span><span><i style={{ background: SPOT }} />Read by the model</span></p>
      <ol className="byte-models">
        {shown.map((m) => (
          <li key={m.id}>
            <a href={`https://openrouter.ai/${m.id}`} target="_blank" rel="noopener noreferrer">
              <span><strong>{m.name}</strong><small>{m.maker}{sort === 'new' && m.created ? ` · ${fmtDate(m.created)}` : m.ctx ? ` · holds ${m.ctx >= 1e6 ? `${Math.round(m.ctx / 1e5) / 10}M` : `${Math.round(m.ctx / 1000)}K`} tokens` : ''}</small></span>
              <span className="t"><i style={{ width: `${(m.out / max) * 100}%`, background: OD }} /><i style={{ width: `${(m.in / max) * 100}%`, background: SPOT }} /></span>
              <span className="n"><b>{usd(m.out)}</b><small>{usd(m.in)} read</small></span>
            </a>
          </li>
        ))}
      </ol>
      {rows.length > n && <button className="crowd-more" onClick={() => setN(n + 20)}>Show more models</button>}
      <Credit><Out href="https://openrouter.ai/models">OpenRouter</Out>’s list prices, ranked by its week’s use, read {ago(byte.models.readAt)} ago.</Credit>
    </Mod>
  )
}

const AMOUNTS = [0.1, 1, 10, 100, 1000]
const amount = (m: number) => (m >= 1000 ? `${m / 1000} billion` : m >= 1 ? `${m} million` : `${m * 1000}K`)
/** A day's tokens as a month's bill, model by model, and in chip-hours. */
function Calculator() {
  const { byte } = useApp()
  const [read, setRead] = usePersistent<number>('byte.calcRead', 10)
  const [write, setWrite] = usePersistent<number>('byte.calcWrite', 1)
  const top = byte.models.list.filter((m) => m.rank).slice(0, 10)
  if (!top.length) return null
  const bill = (m: Model) => (m.in * read + m.out * write) * 30
  const rows = top.map((m) => ({ m, v: bill(m) })).sort((a, b) => a.v - b.v)
  const max = rows.at(-1)!.v
  const h100 = byte.chips.list.find((c) => c.slug === 'nvidia-h100')?.od
  const pick = (label: string, v: number, set: (n: number) => void) => (
    <label className="reg-sort">
      {label}
      <select value={v} onChange={(e) => set(Number(e.target.value))}>{AMOUNTS.map((a) => <option key={a} value={a}>{amount(a)}</option>)}</select>
    </label>
  )
  return (
    <Mod title="What would it cost?" note="A month’s bill at today’s prices, ten most used models">
      <div className="byte-calc">{pick('Tokens read a day', read, setRead)}{pick('Tokens written a day', write, setWrite)}</div>
      <ul className="byte-bill">
        {rows.map(({ m, v }) => (
          <li key={m.id}>
            <span>{m.name}</span>
            <span className="t"><i style={{ width: `${Math.max(1, (v / max) * 100)}%` }} /></span>
            <b>{usd(v)}</b>
          </li>
        ))}
      </ul>
      {h100 && <p className="reg-sub">For scale: one H100 rented around the clock costs {usd(h100 * 24 * 30)} a month.</p>}
    </Mod>
  )
}

function Moves() {
  const { byte } = useApp()
  const list = byte.models.moves.slice(0, 8)
  if (!list.length) return null
  return (
    <Mod title="Price changes" note="Models that got cheaper or dearer">
      <ul className="byte-moves">
        {list.map((m) => (
          <li key={m.t + m.id}>
            <strong>{m.name}</strong>
            <span>{usd(m.from[1])} to <b>{usd(m.to[1])}</b> written, {usd(m.from[0])} to <b>{usd(m.to[0])}</b> read</span>
            <small>{fmtDate(m.t)}</small>
          </li>
        ))}
      </ul>
    </Mod>
  )
}

function OpenModels() {
  const { byte } = useApp()
  if (!byte.open.list.length) return null
  return (
    <Mod title="Open models people are downloading" note="Trending on Hugging Face">
      <ol className="byte-open">
        {byte.open.list.slice(0, 10).map((m) => (
          <li key={m.id}>
            <Out href={`https://huggingface.co/${m.id}`}><strong>{m.id.split('/').at(-1)}</strong></Out>
            <small>{m.id.split('/')[0]}{m.task ? ` · ${m.task.replace(/-/g, ' ')}` : ''} · {m.downloads.toLocaleString()} downloads in a month</small>
          </li>
        ))}
      </ol>
    </Mod>
  )
}

export function Compute({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const { byte } = useApp()
  const news = useDesk('chips', 24)
  return (
    <div className="screen byte-page">
      <Market />
      {!byte.chips.list.length && <p className="reg-sub">The market’s price history has not been read yet. Cloud list prices are below.</p>}
      <Cols max={2} min={320}>
        <Clouds />
        <Tokens />
        <Calculator />
        <Moves />
        <OpenModels />
      </Cols>
      <Mod title="Chips and data centers" note="The latest reporting"><StoryList stories={news} open={open} activeId={activeId} /></Mod>
    </div>
  )
}
