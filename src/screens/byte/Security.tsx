// Security: the holes attackers are using right now (CISA's list, with the date federal agencies
// must patch by), whose products they are in, and the reporting.
import { useMemo, useState } from 'react'
import { Cols } from '../../components/Cols'
import type { Exploit } from '../../data/byte'
import type { Story } from '../../data/types'
import { useApp } from '../../state'
import { Bars, fmtDate, Mod, StoryList } from '../register/parts'
import { Credit, Out, useDesk } from './parts'

export const dayText = (d: string) => fmtDate(`${d}T12:00:00`)
/** Vulnerability names repeat the maker and product, which the row already shows. */
const plainName = (e: Exploit) => e.name.replace(/ Vulnerability$/, '').replace(`${e.vendor} `, '').replace(new RegExp(`^${e.product.replace(/[^\w ]/g, '.')} `), '')

export function ExploitRow({ e }: { e: Exploit }) {
  const [on, setOn] = useState(false)
  // Whole days until the end of the due date: 0 is today, below 0 is past.
  const left = Math.floor((new Date(`${e.due}T23:59:59`).getTime() - Date.now()) / 864e5)
  return (
    <li className={on ? 'on' : undefined}>
      <button aria-expanded={on} onClick={() => setOn(!on)}>
        <span>
          <strong>{e.vendor} {e.product.startsWith(e.vendor) ? e.product.slice(e.vendor.length).trim() : e.product}</strong>
          <small>{plainName(e)}</small>
        </span>
        <span className={left <= 3 && left >= 0 ? 'n soon' : 'n'}>
          <b>{left < 0 ? dayText(e.due) : left === 0 ? 'Today' : left === 1 ? 'Tomorrow' : `${left} days`}</b>
          <small>{left < 0 ? 'was due' : 'to patch'}</small>
        </span>
      </button>
      {on && (
        <div>
          <p>{e.what}</p>
          <p className="reg-sub">
            {e.ransomware && <b>Used by ransomware gangs. </b>}Added {dayText(e.added)}. <Out href={`https://nvd.nist.gov/vuln/detail/${e.cve}`}>{e.cve}</Out>
          </p>
        </div>
      )}
    </li>
  )
}

export function ByteSecurity({ open, activeId }: { open: (s: Story) => void; activeId?: string }) {
  const { byte } = useApp()
  const x = byte.exploits
  const [vendor, setVendor] = useState('')
  const [n, setN] = useState(10)
  const list = useMemo(() => (vendor ? x.list.filter((e) => e.vendor === vendor) : x.list), [x.list, vendor])
  const news = useDesk('security', 40)
  const max = Math.max(1, ...x.months.map(([, v]) => v))
  const month = (m: string) => fmtDate(`${m}-15T12:00:00`, { month: 'short' })
  return (
    <div className="screen byte-page">
      <Cols max={2} min={320}>
        {list.length > 0 && (
          <Mod title={vendor ? `Being exploited: ${vendor}` : 'Being exploited now'} note="Newest first. Tap for what it does" action={vendor ? <button className="reg-more" onClick={() => setVendor('')}>All makers</button> : undefined}>
            <ul className="byte-kev">{list.slice(0, n).map((e) => <ExploitRow key={e.cve} e={e} />)}</ul>
            {list.length > n && <button className="crowd-more" onClick={() => setN(n + 15)}>Show more</button>}
            <Credit><Out href="https://www.cisa.gov/known-exploited-vulnerabilities-catalog">CISA’s Known Exploited Vulnerabilities catalog</Out>, {fmtDate(x.asOf)}. Dates are the deadline for U.S. federal agencies, and a fair guide for everyone else.</Credit>
          </Mod>
        )}
        {x.vendors.length > 0 && (
          <Mod title="Whose products" note="Holes added in the last 90 days. Tap to filter">
            <Bars rows={x.vendors.map(([v, k]) => ({ id: v, label: v, value: k, color: 'var(--byte-bar)' }))} active={vendor} onPick={(v) => { setVendor(v === vendor ? '' : v); setN(10) }} />
          </Mod>
        )}
        {x.months.length > 0 && (
          <Mod title="How fast the list is growing" note="Holes added each month">
            <div className="byte-months" role="img" aria-label={x.months.map(([m, v]) => `${month(m)} ${v}`).join(', ')}>
              {x.months.map(([m, v]) => <span key={m} title={`${month(m)}: ${v}`}><b>{v}</b><i style={{ height: `${(v / max) * 100}%` }} /><small>{month(m)}</small></span>)}
            </div>
          </Mod>
        )}
      </Cols>
      <Mod title="Security news" note="Breaches, attacks and fixes"><StoryList stories={news} open={open} activeId={activeId} /></Mod>
    </div>
  )
}
