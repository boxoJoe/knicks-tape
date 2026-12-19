// One-line, side-scrolling source picker: every source in the current view with
// how many items it has, so you can see what's there without scrolling the feed.
import { Monogram } from './ui'

export interface SourceOpt {
  id: string
  label: string
  count: number
  sourceId?: string // for the monogram
  initials?: string
}

export function SourceBar({ value, options, onChange, total }: { value: string; options: SourceOpt[]; onChange: (id: string) => void; total: number }) {
  const sorted = [...options].filter((o) => o.count > 0).sort((a, b) => b.count - a.count)
  return (
    <div className="srcbar" role="tablist" aria-label="Sources">
      <button role="tab" aria-selected={value === 'all'} className={value === 'all' ? 'src-chip on' : 'src-chip'} onClick={() => onChange('all')}>
        All <span className="n">{total}</span>
      </button>
      {sorted.map((o) => (
        <button key={o.id} role="tab" aria-selected={value === o.id} className={value === o.id ? 'src-chip on' : 'src-chip'} onClick={() => onChange(value === o.id ? 'all' : o.id)}>
          {o.sourceId ? <Monogram sourceId={o.sourceId} size={18} /> : <span className="mini-av">{o.initials}</span>}
          {o.label} <span className="n">{o.count}</span>
        </button>
      ))}
    </div>
  )
}
