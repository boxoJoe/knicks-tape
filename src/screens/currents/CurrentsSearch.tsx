// The Search tab in Currents: beside the stories, everything the app holds on what was typed, in groups,
// each result opening the screen that shows it. Uses the files those screens already read; the project
// list and the map's index of facilities load on the first search that waits for them.
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react'
import { readRule } from '../../data/currents-read'
import { useHot } from '../../data/currents-hot-state'
import { searchAtlas, type Atlas, type Facility } from '../../data/currents-atlas'
import { buildIndex, facilityRank, GROUP_SHORT, GROUPS, mapQuery, search, type Found, type Group, type To } from '../../data/currents-search'
import { handoff, loadFullAtlas, NO_TARIFFS, usePlanning, useProjects, useRates, useTariffs } from '../../data/planning-state'
import type { Post, Story } from '../../data/types'
import { Block, Cols } from '../../components/Cols'
import { PostRow } from '../../components/Social'
import { useApp } from '../../state'
import { ExtLink } from '../register/parts'
import { Dot, gridName, kindOf, sizeOf, titleOf } from './Facility'

/** The map's index, once somebody has typed enough to need it. */
function useAtlas(on: boolean) {
  const [s, set] = useState<{ atlas: Atlas | null; failed: boolean }>({ atlas: null, failed: false })
  useEffect(() => {
    if (!on || s.atlas) return
    let alive = true
    loadFullAtlas().then((atlas) => alive && set({ atlas, failed: false }), () => alive && set({ atlas: null, failed: true }))
    return () => {
      alive = false
    }
  }, [on, s.atlas])
  return s
}

type Tab = Group | 'all' | 'news' | 'beat'
const FEW = 3
const MORE = 30

export default function CurrentsSearch({ q, stories, news, open, go }: { q: string; stories: number; news: ReactNode; open: (s: Story) => void; go: (r: string) => void }) {
  const { cur, feed, followedDockets, setIsoPick } = useApp()
  const hot = useHot()
  const rates = useRates()
  const tariffs = useTariffs().data ?? NO_TARIFFS
  const planning = usePlanning()
  const [picked, setPicked] = useState<{ q: string; tab: Tab; limit: number }>({ q, tab: 'all', limit: MORE })
  const slow = useDeferredValue(q)
  // the two larger files wait for a pause in the typing
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused || q.length < 3) return
    const t = setTimeout(() => setPaused(true), 350)
    return () => clearTimeout(t)
  }, [q, paused])
  const { data: projects, failed: noProjects } = useProjects(paused)
  const { atlas, failed: noAtlas } = useAtlas(paused)

  const index = useMemo(() => buildIndex({ cur, hot, rates, tariffs, planning, followed: followedDockets }), [cur, hot, rates, tariffs, planning, followedDockets])
  const groups = useMemo(() => search(slow, index, projects?.list ?? null), [slow, index, projects])
  const facilities = useMemo(() => (atlas && slow.length > 2 ? searchAtlas(atlas, mapQuery(slow), { limit: 60 }) : { hits: [], total: 0 }), [atlas, slow])
  const posts = useMemo(() => {
    const words = slow.toLowerCase().split(/\s+/).filter(Boolean)
    return feed.posts.filter((p) => { const t = `${p.name} ${p.handle} ${p.text}`.toLowerCase(); return words.every((w) => t.includes(w)) })
  }, [feed.posts, slow])

  // a new search starts from everything again
  const { tab, limit } = picked.q === q ? picked : { tab: 'all' as Tab, limit: MORE }
  const show = (t: Tab) => {
    setPicked({ q, tab: t, limit: MORE })
    document.querySelector('.content')?.scrollTo({ top: 0 })
  }

  const lead = async (to: To) => {
    switch (to.go) {
      case 'grid':
        if (to.ask.iso) setIsoPick(to.ask.iso)
        handoff.grid = to.ask
        return go('cur-grid')
      case 'docket':
        handoff.ferc = to.docket
        return go('cur-dockets')
      case 'rate':
        handoff.view = 'rates'
        handoff.docket = to.docket
        return go('cur-planning')
      case 'tariff':
        handoff.view = 'rates'
        handoff.region = to.region
        handoff.rate = to.owner
        return go('cur-planning')
      case 'project':
        if (to.project.at) {
          handoff.project = to.project
          return go('cur-map')
        }
        handoff.view = 'projects'
        handoff.find = to.project.name
        return go('cur-planning')
      case 'region':
        handoff.view = 'regions'
        handoff.card = { region: to.region, cases: to.cases }
        return go('cur-planning')
      case 'load':
        handoff.load = { item: to.item }
        return go('cur-loads')
      case 'baaja':
        handoff.baaja = to.id
        return go('cur-baaja')
      case 'plan':
        handoff.view = to.view
        return go('cur-planning')
      case 'facility':
        handoff.facility = to
        return go('cur-map')
      case 'reactor':
        handoff.reactor = to.unit
        return go('cur-map')
      case 'meeting':
        handoff.meeting = to.id
        return go('cur-meetings')
      case 'screen':
        return go(to.route)
      case 'read': {
        const s = await readRule(to.doc)
        return s ? open(s) : void window.open(to.doc.url, '_blank', 'noopener')
      }
    }
  }

  const facRow = (f: Facility) => (
    <li key={`${f.kind}${f.i}`}>
      <button onClick={() => lead({ go: 'facility', kind: f.kind, osm: f.osm, name: f.name })}>
        <Dot f={f} />
        <span>
          <b>{titleOf(f)}</b>
          <small>{[kindOf(f), sizeOf(f), f.owner].filter(Boolean).join(' · ')}</small>
        </span>
        <em>{f.state}{f.grid ? <small>{gridName(f.grid)}</small> : null}</em>
      </button>
    </li>
  )
  const row = (h: Found) => {
    const inner = (
      <>
        <span>
          <b>{h.title}</b>
          {h.sub && <small>{h.sub}</small>}
        </span>
        <em>{h.value}</em>
      </>
    )
    return <li key={h.key}>{h.to.go === 'link' ? <ExtLink href={h.to.url}>{inner}</ExtLink> : <button onClick={() => lead(h.to)}>{inner}</button>}</li>
  }

  const sections: { id: Tab; label: string; total: number; rank: number; rows: (n: number) => ReactNode }[] = groups.map((g) => ({ id: g.group, label: GROUPS[g.group], total: g.total, rank: g.top, rows: (n) => g.hits.slice(0, n).map(row) }))
  if (facilities.total) sections.push({ id: 'fac', label: GROUPS.fac, total: facilities.total, rank: facilityRank(slow, titleOf(facilities.hits[0])), rows: (n) => facilities.hits.slice(0, n).map(facRow) })
  sections.sort((a, b) => b.rank - a.rank)
  const loading = paused && q.length > 2 && ((!atlas && !noAtlas) || (!projects && !noProjects))
  const missing = [noAtlas && 'the map’s list of lines and substations', noProjects && 'the planned projects'].filter(Boolean).join(' and ')
  const tabs: { id: Tab; label: string; n?: number }[] = [{ id: 'all', label: 'All' }, ...sections.map((s) => ({ id: s.id, label: GROUP_SHORT[s.id as Group], n: s.total })), ...(stories ? [{ id: 'news' as Tab, label: 'News', n: stories }] : []), ...(posts.length ? [{ id: 'beat' as Tab, label: 'The wire', n: posts.length }] : [])]
  const on = tabs.some((t) => t.id === tab) ? tab : 'all'
  const one = sections.find((s) => s.id === on)
  const beat = (list: Post[]) => <div className="posts">{list.map((p) => <PostRow key={p.id} p={p} />)}</div>
  // when nothing carries the words in its name, the news is the better answer
  const newsFirst = stories > 0 && !(sections[0]?.rank >= 14)
  const newsBlock = (on === 'all' || on === 'news') && (stories > 0 || (!sections.length && !posts.length && !loading)) && (
    <section>
      {on === 'all' && stories > 0 && <h2 className="h2">News</h2>}
      {news}
    </section>
  )

  return (
    <div className="cur-found">
      {tabs.length > 2 && (
        <div className="chips sm" role="tablist" aria-label="Kind of result">
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={on === t.id} className={on === t.id ? 'chip on' : 'chip'} onClick={() => show(t.id)}>
              {t.label} {t.n !== undefined && <small>{t.n.toLocaleString()}</small>}
            </button>
          ))}
        </div>
      )}
      {newsFirst && newsBlock}
      {on === 'all' && sections.length > 0 && (
        <Cols min={300} max={2} className="gap">
          {sections.map((s) => (
            <Block key={s.id} w={Math.min(s.total, FEW) + 1}>
              <section className="cur-found-g">
                <h2 className="h2">{s.label}</h2>
                <ul className="cur-flist">{s.rows(FEW)}</ul>
                {s.total > FEW && <button className="reg-more" onClick={() => show(s.id)}>All {s.total.toLocaleString()}</button>}
              </section>
            </Block>
          ))}
        </Cols>
      )}
      {one && (
        <section className="cur-found-g">
          <ul className="cur-flist">{one.rows(limit)}</ul>
          {one.total > limit && (limit < 60 ? <button className="reg-more" onClick={() => setPicked({ q, tab: on, limit: 60 })}>Show more</button> : <p className="cur-note">The best 60 of {one.total.toLocaleString()}. Add a word to narrow it.</p>)}
        </section>
      )}
      {loading && <p className="cur-note" role="status">Still looking through the map and the planned projects…</p>}
      {missing && <p className="cur-note">Not searched: {missing} did not load.</p>}
      {!newsFirst && newsBlock}
      {(on === 'beat' || (on === 'all' && posts.length > 0)) && (
        <section>
          {on === 'all' && <h2 className="h2">The wire</h2>}
          {beat(posts.slice(0, on === 'all' ? FEW : 60))}
        </section>
      )}
    </div>
  )
}
