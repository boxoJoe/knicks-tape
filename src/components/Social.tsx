import type { Post, Video } from '../data/types'
import { sourceById } from '../data/sources'
import { ago } from '../lib/time'
import { Icon } from './Icon'
import { Monogram } from './ui'
import { useApp } from '../state'
import { isArticleLink, openRouted, routedUrl } from '../lib/readOn'

const k = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n))
const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()

/** Super tight post row: one meta line, the text, one counts line. */
/** `full` (The Register's beat): the whole post with its line breaks, plus the headline and summary of the article it links to. */
/** With the Unwall switch on in Settings, a post that links to an article opens that article through Unwall instead of the post. */
export function PostRow({ p, full }: { p: Post; full?: boolean }) {
  const route = useApp().readOnRoute
  const unwall = route !== 'off' && !!p.link && isArticleLink(p.link)
  const href = unwall ? routedUrl(p.link!, route) : p.url
  return (
    <a className={full ? 'post full' : 'post'} href={href} target={unwall && route === 'shortcut' ? undefined : '_blank'} rel="noreferrer" onClick={unwall ? (e) => openRouted(e, href, route) : undefined}>
      <span className="av">
        {initials(p.name)}
        {p.avatar && <img src={p.avatar} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.display = 'none')} />}
      </span>
      <span className="post-b">
        <span className="post-m">
          <b>{p.name}</b> {p.via !== 'reddit' && p.via !== 'youtube' && <span>@{p.handle.replace('.bsky.social', '')}</span>} <span>· {ago(p.createdAt)}</span>
        </span>
        <span className="post-t">{full ? (p.long ?? p.text) : p.text}</span>
        {full && (p.linkTitle || p.linkText) && (
          <span className="post-link">
            {p.linkTitle && <b>{p.linkTitle}</b>}
            {p.linkText && <span>{p.linkText}</span>}
          </span>
        )}
        <span className="post-c">
          {p.replies > 0 && <span>{k(p.replies)} replies</span>}
          {p.reposts > 0 && <span>{k(p.reposts)} reposts</span>}
          {p.likes > 0 && <span>{k(p.likes)} likes</span>}
        </span>
      </span>
    </a>
  )
}

export function VideoRow({ v, compact }: { v: Video; compact?: boolean }) {
  const s = sourceById(v.sourceId)
  return (
    <a className={compact ? 'video compact' : 'video'} href={v.url} target="_blank" rel="noreferrer">
      <span className="thumb" style={{ background: `linear-gradient(135deg, ${s.color}, #050505)` }}>
        <img src={v.thumb} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.display = 'none')} />
        <span className="play">
          <Icon name="media" size={18} />
        </span>
      </span>
      <span className="video-b">
        <span className="video-t">{v.title}</span>
        <span className="video-m">
          <Monogram sourceId={s.id} size={16} /> {s.name}{v.publishedAt ? ` · ${ago(v.publishedAt)}` : ''}
          {v.views ? ` · ${k(v.views)} views` : ''}
        </span>
        {!compact && v.description && <span className="video-d">{v.description}</span>}
      </span>
    </a>
  )
}
