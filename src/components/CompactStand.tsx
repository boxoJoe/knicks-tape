// A short standings table that fits half of the inner display, so two conferences sit side by side.
import type { ReactNode } from 'react'

interface Row {
  team: { id: string; short: string }
  w: number
  l: number
  gb: string | number
  l10: string
  strk: string
  diff: string
}

export function CompactStand<R extends Row>({ title, rows, cuts = [], me, mark }: { title: string; rows: R[]; cuts?: number[]; me: (id: string) => boolean; mark: (r: R) => ReactNode }) {
  return (
    <table className="stand mini-t">
      <caption>{title}</caption>
      <thead>
        <tr>
          <th>#</th>
          <th className="tl">Team</th>
          <th>W-L</th>
          <th>GB</th>
          <th className="xl">L10</th>
          <th>Strk</th>
          <th className="xl">Diff</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.team.id} className={(me(r.team.id) ? 'me ' : '') + (cuts.includes(i + 1) ? 'cut6' : '')}>
            <td>{i + 1}</td>
            <td className="tl team-c">
              {mark(r)}
              <span>{r.team.short}</span>
            </td>
            <td>
              {r.w}-{r.l}
            </td>
            <td>{r.gb}</td>
            <td className="xl">{r.l10}</td>
            <td className={r.strk.startsWith('W') ? 'pos' : 'neg'}>{r.strk}</td>
            <td className={r.diff.startsWith('-') ? 'xl neg' : 'xl pos'}>{r.diff}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
