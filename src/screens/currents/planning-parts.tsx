// Shared by the planning desk, the map's planned layer and the FERC tab.
import { isoById, PLANNING_REGIONS } from '../../data/currents'
import { TX_STATUS, type TxProject, type TxStatus } from '../../data/planning'
import { fmtDay } from './parts'

export const TX_ORDER: TxStatus[] = ['building', 'planned', 'proposed', 'concept']
/** On the map and in the charts alike; checked for color-blind separation on both themes. */
export const TX_COLOR: Record<TxStatus, string> = { building: 'light-dark(#c2570c, #e07b1f)', planned: 'light-dark(#0891b2, #0e9bbd)', proposed: 'light-dark(#7c5cd6, #8f74e8)', concept: 'light-dark(#7b8798, #7f8da3)' }

export const regionName = (id?: string) => (id === 'ERCOT' ? 'ERCOT' : id === 'ISONE' ? 'ISO-NE' : isoById(id ?? '')?.short ?? PLANNING_REGIONS.find((r) => r.id === id)?.id ?? id ?? '')
export const money = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)} billion` : n >= 1e6 ? `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)} million` : `$${Math.round(n / 1e3).toLocaleString()},000`)
export const moneyShort = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)}B` : `$${Math.round(n / 1e6)}M`)
export const dayText = (d: string) => (d.length === 7 ? fmtDay(`${d}-15T17:00:00Z`, { month: 'short', year: 'numeric' }) : fmtDay(`${d}T17:00:00Z`, { month: 'short', day: 'numeric', year: 'numeric' }))
/** Said, small, wherever something was read or written by hand and does not refresh. `d` is the day it was read. */
export const byHand = (d: string, did = 'Read') => `${did} by hand, current as of ${dayText(d)}`
/** Regions and lists whose costs come with them. */
export const facts = (p: TxProject) => [p.kv && `${p.kv} kV`, p.miles && `${p.miles.toLocaleString()} miles`, p.cost ? money(p.cost) : undefined, p.due && `${p.due < new Date().toISOString().slice(0, p.due.length) ? 'was due' : 'due'} ${dayText(p.due)}`].filter(Boolean).join(' · ')

export function TxPill({ s }: { s: TxStatus }) {
  return (
    <span className="cur-txpill">
      <i style={{ background: TX_COLOR[s] }} />
      {TX_STATUS[s]}
    </span>
  )
}
