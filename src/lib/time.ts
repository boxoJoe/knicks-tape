export function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (m < 1) return 'now'
  if (m < 60) return `${m}m`
  const hr = Math.round(m / 60)
  if (hr < 24) return `${hr}h`
  return `${Math.round(hr / 24)}d`
}

export function gameTime(iso: string) {
  const d = new Date(iso)
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

/** "Tonight", "Tomorrow", or the date. A game still being played (`live`) stays "Tonight" after midnight. */
export function gameDay(iso: string, live = false) {
  const d = new Date(iso)
  const today = new Date()
  const diff = Math.round((new Date(d.toDateString()).getTime() - new Date(today.toDateString()).getTime()) / 864e5)
  if (diff === 0) return 'Tonight'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return live ? 'Tonight' : 'Yesterday'
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
}

export function countdown(iso: string) {
  const s = Math.max(0, Math.floor((new Date(iso).getTime() - Date.now()) / 1000))
  const hh = Math.floor(s / 3600)
  const mm = Math.floor((s % 3600) / 60)
  const ss = s % 60
  return { s, label: hh >= 24 ? `${Math.floor(hh / 24)}d ${hh % 24}h ${mm}m` : `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}` }
}

export const agoText = (iso: string) => (ago(iso) === 'now' ? 'just now' : `${ago(iso)} ago`)
