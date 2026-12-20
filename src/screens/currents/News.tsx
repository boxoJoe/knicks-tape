// Currents' news desk: every story, newest first, by desk and by operator.
import { useMemo, useState } from 'react'
import { Chips } from '../../components/ui'
import { ISOS, ISO_WORDS } from '../../data/currents'
import type { Story, StoryTag } from '../../data/types'
import { StoryList } from '../register/parts'
import { CUR_DESKS } from './Today'
import { useCurrentsStories } from './parts'

export function News({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const all = useCurrentsStories()
  const [desk, setDesk] = useState<'all' | StoryTag>('all')
  const [iso, setIso] = useState('all')
  const list = useMemo(
    () =>
      all
        .filter((s) => desk === 'all' || s.tags.includes(desk))
        .filter((s) => iso === 'all' || ISO_WORDS[iso as keyof typeof ISO_WORDS].test(`${s.title} ${s.dek ?? ''}`))
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
    [all, desk, iso],
  )
  return (
    <div className="screen cur-news">
      <div className="filters">
        <Chips value={desk} options={[...CUR_DESKS.filter((d) => d.id !== 'breaking'), { id: 'brattle' as StoryTag, label: 'Brattle' }]} onChange={setDesk} />
        <Chips value={iso} options={[{ id: 'all', label: 'Every operator' }, ...ISOS.map((i) => ({ id: i.id, label: i.short }))]} onChange={setIso} />
      </div>
      <StoryList stories={list} open={open} activeId={activeId} limit={200} />
    </div>
  )
}
