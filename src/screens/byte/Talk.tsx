// What engineers are reading and arguing about: the front pages of Hacker News and Lobsters.
import { useMemo, useState } from 'react'
import { Cols } from '../../components/Cols'
import { Chips, Empty } from '../../components/ui'
import type { Talk as Item } from '../../data/byte'
import { useApp } from '../../state'
import { isArticleLink, openRouted, routedUrl } from '../../lib/readOn'
import { ago } from '../../lib/time'
import { Credit, Out } from './parts'

const SITE = { hn: 'Hacker News', lobsters: 'Lobsters' }
export function TalkRow({ t }: { t: Item }) {
  const { readOnRoute } = useApp()
  const route = isArticleLink(t.url) && t.url !== t.talk ? readOnRoute : 'off'
  const href = routedUrl(t.url, route)
  return (
    <article className="byte-talk">
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={(e) => openRouted(e, href, route)}>
        <strong>{t.title}</strong>
        <small>{t.host} · {ago(t.at)}</small>
      </a>
      <a className="c" href={t.talk} target="_blank" rel="noopener noreferrer" aria-label={`${t.comments} comments on ${SITE[t.site]}`}>
        <b>{t.comments}</b>
        <small>{t.site === 'hn' ? 'on HN' : 'Lobsters'}</small>
      </a>
    </article>
  )
}

export function Talk() {
  const { byte } = useApp()
  const [site, setSite] = useState<'all' | Item['site']>('all')
  const [sort, setSort] = useState<'points' | 'comments' | 'new'>('points')
  const list = useMemo(() => {
    const l = byte.talk.list.filter((t) => site === 'all' || t.site === site)
    // The two sites' votes are on different scales, so points are compared within each site.
    const best = { hn: 1, lobsters: 1 }
    for (const t of l) best[t.site] = Math.max(best[t.site], t.points)
    return [...l].sort((a, b) => (sort === 'new' ? b.at.localeCompare(a.at) : sort === 'comments' ? b.comments - a.comments : b.points / best[b.site] - a.points / best[a.site]))
  }, [byte.talk.list, site, sort])
  return (
    <div className="screen byte-page">
      <div className="filters">
        <Chips value={sort} options={[{ id: 'points', label: 'Top voted' }, { id: 'comments', label: 'Most argued about' }, { id: 'new', label: 'Newest' }]} onChange={setSort} />
        <Chips value={site} options={[{ id: 'all', label: 'Both sites' }, { id: 'hn', label: 'Hacker News' }, { id: 'lobsters', label: 'Lobsters' }]} onChange={setSite} />
      </div>
      {list.length ? <Cols max={2} min={320}>{list.map((t) => <TalkRow key={t.id} t={t} />)}</Cols> : <Empty>The discussions have not been read yet.</Empty>}
      <Credit>From the front pages of <Out href="https://news.ycombinator.com">Hacker News</Out> and <Out href="https://lobste.rs">Lobsters</Out>. Tap a headline for the article, the number for the comments.</Credit>
    </div>
  )
}
