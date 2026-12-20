// Compact source dropdown: one pill showing the current source and its count.
// Tapping it opens the native picker (iOS wheel / menu), listing every source
// in the current view with how many items it has.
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
  const cur = sorted.find((o) => o.id === value)
  return (
    <label className={cur ? 'srcpick on' : 'srcpick'}>
      {cur ? (cur.sourceId ? <Monogram sourceId={cur.sourceId} size={18} /> : <span className="mini-av">{cur.initials}</span>) : <span className="srcpick-k">Source</span>}
      <span className="srcpick-v">{cur ? cur.label : 'All sources'}</span>
      <span className="n">{cur ? cur.count : total}</span>
      <svg className="srcpick-caret" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 3.5 5 7l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <select aria-label="Source" value={cur ? value : 'all'} onChange={(e) => onChange(e.target.value)}>
        <option value="all">All sources ({total})</option>
        {sorted.map((o) => (
          <option key={o.id} value={o.id}>{o.label} ({o.count})</option>
        ))}
      </select>
    </label>
  )
}
