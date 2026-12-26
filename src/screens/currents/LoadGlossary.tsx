// The glossary under "Open at FERC now": every term the filings listed above it use, in plain
// words. It follows the region and topic picked at the top of the tab. The words are in
// src/data/load-glossary.ts; which filing uses which is found by the build (currents-load-terms.json).
import { useMemo, useState } from 'react'
import type { LoadDocket } from '../../data/currents-loads'
import { areaName, LOAD_AREAS, type LoadArea } from '../../data/large-loads'
import { LOAD_TERMS, TERMS_READ, termId, type LoadTerm } from '../../data/load-glossary'
import type { LoadTerms } from '../../data/load-terms'
import { byHand } from './planning-parts'

type Sort = 'az' | 'region' | 'most'
interface Entry { id: string; x: LoadTerm; used: LoadDocket[]; areas: LoadArea[] }
const FIRST = 15
const SEVERAL = 'Used in several regions'
const byName = (a: Entry, b: Entry) => a.x.t.localeCompare(b.x.t, 'en', { sensitivity: 'base', numeric: true })

/** How well a term answers a search: 0 is the term itself, undefined is not at all. */
function fit({ x, used }: Entry, q: string): number | undefined {
  const t = x.t.toLowerCase()
  if (t === q) return 0
  if (t.startsWith(q)) return 1
  if (t.includes(q) || x.n?.toLowerCase().includes(q)) return 2
  if (used.some((d) => d.docket.toLowerCase() === q)) return 3
  return x.d.toLowerCase().includes(q) ? 4 : undefined
}

function Term({ e, show, areas }: { e: Entry; show: (x: LoadDocket) => void; areas: boolean }) {
  const [all, setAll] = useState(false)
  const few = all ? e.used : e.used.slice(0, 3)
  return (
    <div className="term">
      <dt>{e.x.t}{e.x.n && <span>{e.x.n}</span>}</dt>
      <dd>
        <p>{e.x.d}</p>
        <div className="in">
          <small>{e.x.at ? `${areaName(e.x.at)}, outside FERC` : areas ? (e.areas.length > 3 ? `${e.areas.length} regions` : e.areas.map(areaName).join(', ')) : 'In'}</small>
          {few.map((d) => <button key={d.docket} onClick={() => show(d)}>{d.docket}</button>)}
          {few.length < e.used.length && <button onClick={() => setAll(true)} aria-label={`Show ${e.used.length - few.length} more filings that use ${e.x.t}`}>+{e.used.length - few.length}</button>}
        </div>
      </dd>
    </div>
  )
}

export function Glossary({ dockets, area, terms, find, setFind, show }: {
  dockets: LoadDocket[]
  area: LoadArea | ''
  terms: LoadTerms
  /** what is typed in the search box; undefined while the glossary is closed */
  find?: string
  setFind: (q: string | undefined) => void
  show: (x: LoadDocket) => void
}) {
  const [picked, setSort] = useState<Sort>('az')
  const [all, setAll] = useState(false)
  const entries = useMemo(() => {
    const used = new Map<string, LoadDocket[]>()
    for (const d of dockets) for (const t of terms.dockets[d.docket]?.terms ?? []) used.set(t, [...(used.get(t) ?? []), d])
    return LOAD_TERMS.flatMap((x): Entry[] => {
      const id = termId(x)
      if (x.at) return !area || area === x.at ? [{ id, x, used: [], areas: [x.at] }] : []
      const mine = used.get(id)
      return mine ? [{ id, x, used: mine, areas: LOAD_AREAS.map(([a]) => a).filter((a) => mine.some((d) => d.area === a)) }] : []
    })
  }, [dockets, area, terms])
  if (!entries.length) return null

  const open = find !== undefined
  const sort = area && picked === 'region' ? 'az' : picked
  const q = (find ?? '').trim().toLowerCase()
  const order = sort === 'most' ? (a: Entry, b: Entry) => b.used.length - a.used.length || byName(a, b) : byName
  const hits = entries.map((e) => ({ e, at: q ? fit(e, q) : 0 })).filter((h): h is { e: Entry; at: number } => h.at !== undefined)
    .sort((a, b) => a.at - b.at || order(a.e, b.e)).map((h) => h.e)
  const groups: [string, Entry[]][] = sort === 'region'
    ? [...LOAD_AREAS.map(([a, l]): [string, Entry[]] => [l, hits.filter((e) => e.areas.length === 1 && e.areas[0] === a)]), [SEVERAL, hits.filter((e) => e.areas.length > 1)] as [string, Entry[]]].filter(([, g]) => g.length)
    : [['', hits]]
  const cut = !all && !q && hits.length > FIRST + 5
  const per = sort === 'region' ? 4 : FIRST
  const sorts: [Sort, string][] = [['az', 'A to Z'], ...(area ? [] : [['region', 'By region'] as [Sort, string]]), ['most', 'Most used']]
  return (
    <section className="cur-ll-gloss" id="ll-glossary" aria-label="Glossary">
      <button className="head" aria-expanded={open} onClick={() => setFind(open ? undefined : '')}>
        <span><b>Glossary</b><small>{entries.length} terms and acronyms {area ? `for ${areaName(area)}` : 'across all regions'}</small></span>
        <i className="chev" aria-hidden="true" />
      </button>
      {open && (
        <>
          <div className="ctl">
            <input className="cur-search" type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a term, a word or a docket" aria-label="Search the glossary" enterKeyHint="search" />
            <div className="cur-seg" role="group" aria-label="Sort the glossary">
              {sorts.map(([s, l]) => <button key={s} aria-pressed={sort === s} onClick={() => setSort(s)}>{l}</button>)}
            </div>
          </div>
          {q && <p className="cur-note" role="status">{hits.length ? `${hits.length} of ${entries.length} terms match “${find!.trim()}”.` : `Nothing here matches “${find!.trim()}”.`} <button className="cur-linkbtn" onClick={() => setFind('')}>Clear</button></p>}
          {groups.map(([name, g]) => (
            <div key={name}>
              {name && <h4>{name}<small>{g.length}</small></h4>}
              <dl>{(cut ? g.slice(0, per) : g).map((e) => <Term key={e.id} e={e} show={show} areas={!area} />)}</dl>
            </div>
          ))}
          {!q && hits.length > FIRST + 5 && <button className="cur-follow" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${hits.length} terms`}</button>}
          <p className="cur-note">Plain explanations, not the legal definitions. {byHand(TERMS_READ, 'Written')}. Each filing’s own wording is what counts. The build checks which open filings use each term, so the list changes as cases open and close.</p>
        </>
      )}
    </section>
  )
}
