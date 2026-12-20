// Ask: a Claude-powered golf expert. Rules, swing, strategy, equipment, tour
// history and this week's golf. Two ways to use it:
//   - With your own Anthropic API key (saved only on this device), answers
//     stream right here, with live web search and GolfGrip's own leaderboards,
//     schedule and rankings as context.
//   - Without a key, the question opens in the Claude app / claude.ai with the
//     same golf context attached.
// Nothing here depends on a server of ours: the rest of GolfGrip keeps working
// without it.
import { useMemo, useRef, useState } from 'react'
import type Anthropic from '@anthropic-ai/sdk'
import { Icon } from '../../components/Icon'
import { featured, STROKE_TOURS, tourById, type Golf } from '../../data/golf'
import { usePersistent } from '../../lib/storage'
import { useApp } from '../../state'

const MODEL = 'claude-opus-5-5'
const STARTERS = [
  'Who is leading this week, and what do they need to close it out?',
  'When do I get free relief from a cart path, and how do I take it?',
  'I swing my driver about 95 mph. Low or mid launch head, and what loft?',
  'Compare TaylorMade, Titleist and Callaway’s newest drivers for a 15 handicap.',
  'How does the FedExCup points race work from here?',
  'Explain TGL’s format and the hammer rule.',
]

/** A short, plain-text briefing from GolfGrip's own data, so answers know this week's golf. */
function briefing(g: Golf, favs: { name: string }[]) {
  const lines: string[] = [`Today is ${new Date().toDateString()}.`]
  for (const t of STROKE_TOURS) {
    const e = featured(g, t)
    if (!e) continue
    const board = g.boards[e.id]
    const top = board?.slice(0, 8).map((p) => `${p.pos} ${p.name} ${p.toPar}${e.state === 'in' && p.thru ? ` (thru ${p.thru.startsWith('tee:') ? 'not started' : p.thru})` : ''}`).join('; ')
    lines.push(`${tourById(t).name}: ${e.name} (${e.state === 'in' ? `live, ${e.detail ?? ''}` : e.state === 'pre' ? `starts ${e.start.slice(0, 10)}` : `final${e.winner ? `, won by ${e.winner.name} at ${e.winner.toPar}` : ''}`})${top ? `. Leaders: ${top}` : ''}.`)
  }
  const recent = g.events.filter((e) => e.winner || e.teamResult).slice(-12).map((e) => `${e.name} (${tourById(e.tour).short}, ${e.end.slice(0, 10)}): ${e.winner ? e.winner.name : e.teamResult}`)
  if (recent.length) lines.push(`Recent results: ${recent.join('; ')}.`)
  if (g.owgr.length) lines.push(`Men's world ranking top 10: ${g.owgr.slice(0, 10).map((r) => `${r.rank} ${r.name}`).join(', ')}.`)
  if (g.wwgr?.length) lines.push(`Women's world ranking top 10: ${g.wwgr.slice(0, 10).map((r) => `${r.rank} ${r.name}`).join(', ')}.`)
  const tgl = g.matches.filter((m) => m.state !== 'post').slice(0, 3)
  if (tgl.length) lines.push(`Next TGL/WTGL: ${tgl.map((m) => `${m.tour.toUpperCase()} ${m.away.name} at ${m.home.name} ${m.date.slice(0, 10)}`).join('; ')}.`)
  if (favs.length) lines.push(`The user follows: ${favs.map((f) => f.name).join(', ')}.`)
  return lines.join('\n')
}

const SYSTEM = `You are GolfGrip's golf expert, inside a golf fan app. Answer questions about the professional game (PGA Tour, Korn Ferry, DP World, LIV, LPGA, Champions, TGL/WTGL, majors, Ryder/Presidents/Solheim Cups, Olympics), the Rules of Golf, course management, the swing, practice, fitting and equipment from every major club maker.
Be direct and specific, like a knowledgeable caddie: lead with the answer, then the reasoning. Keep most answers under 200 words; use short lists when comparing.
For anything that can change (results, rankings, schedules, equipment releases, prices, rules updates), rely on the briefing below or search the web, and say how current your information is. If you are not sure, say so rather than guessing.
For equipment advice, ask for or assume the golfer's swing speed, handicap and miss, and suggest getting fitted when it matters.
Write plain text: no markdown headings or tables.`

type Turn = { role: 'user' | 'assistant'; text: string; searching?: boolean; error?: boolean }

export function Ask() {
  const app = useApp()
  const [key, setKey] = usePersistent<string>('golf.claudeKey', '')
  const [draftKey, setDraftKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [q, setQ] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [busy, setBusy] = useState(false)
  const history = useRef<Anthropic.Beta.Messages.BetaMessageParam[]>([])
  const ctx = useMemo(() => briefing(app.golf, app.favs), [app.golf, app.favs])

  const openInClaude = (question: string) => {
    const prompt = `${SYSTEM}\n\nGolfGrip briefing:\n${ctx}\n\nMy question: ${question}`
    window.open(`https://claude.ai/new?q=${encodeURIComponent(prompt)}`, '_blank', 'noreferrer')
  }

  const ask = async (question: string) => {
    const text = question.trim()
    if (!text || busy) return
    setQ('')
    if (!key) return openInClaude(text)
    setBusy(true)
    setTurns((t) => [...t, { role: 'user', text }, { role: 'assistant', text: '' }])
    const update = (fn: (a: Turn) => Turn) => setTurns((t) => [...t.slice(0, -1), fn(t[t.length - 1])])
    history.current.push({ role: 'user', content: text })
    try {
      const { default: AnthropicClient } = await import('@anthropic-ai/sdk')
      const client = new AnthropicClient({ apiKey: key, dangerouslyAllowBrowser: true })
      // A long web search can pause the turn; send it back to continue (a few times at most).
      for (let i = 0; i < 4; i++) {
        const stream = client.beta.messages.stream({
          model: MODEL,
          max_tokens: 16000,
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          thinking: { type: 'adaptive' },
          output_config: { effort: 'low' },
          system: [
            { type: 'text', text: SYSTEM },
            { type: 'text', text: `GolfGrip briefing (live data from the app):\n${ctx}` },
          ],
          tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 4 }],
          messages: history.current,
        })
        stream.on('streamEvent', (ev) => {
          if (ev.type === 'content_block_start' && ev.content_block.type === 'server_tool_use') update((a) => ({ ...a, searching: true }))
          if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') {
            const d = ev.delta.text
            update((a) => ({ ...a, searching: false, text: a.text + d }))
          }
        })
        const msg = await stream.finalMessage()
        history.current.push({ role: 'assistant', content: msg.content as Anthropic.Beta.Messages.BetaContentBlockParam[] })
        if (msg.stop_reason === 'refusal') update((a) => ({ ...a, text: a.text || 'Claude declined to answer that one. Try asking another way.', searching: false }))
        if (msg.stop_reason !== 'pause_turn') break
      }
    } catch (e) {
      history.current.pop()
      const err = e as { status?: number; message?: string }
      update(() => ({
        role: 'assistant',
        error: true,
        text: err.status === 401 ? 'That API key was not accepted. Check it under Settings below.' : err.status === 429 ? 'Claude is busy or the key is over its limit. Try again in a minute.' : `Could not reach Claude (${err.message ?? 'network error'}).`,
      }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="screen ask">
      <p className="intro">
        Ask anything about golf: rules, your swing, strategy, gear, tour history or this week's events. Answers use GolfGrip's live leaderboards, schedule and rankings{key ? ' plus a web search when needed' : ''}.
      </p>
      {turns.length === 0 && (
        <div className="starters">
          {STARTERS.map((s) => (
            <button key={s} className="starter" onClick={() => ask(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
      <div className="chat" aria-live="polite">
        {turns.map((t, i) => (
          <div key={i} className={`bubble ${t.role}${t.error ? ' err' : ''}`}>
            {t.searching && <span className="searching">Searching the web…</span>}
            {t.text || (t.role === 'assistant' && busy && !t.searching ? <span className="typing">Thinking…</span> : null)}
          </div>
        ))}
      </div>
      <form
        className="ask-form"
        onSubmit={(e) => {
          e.preventDefault()
          ask(q)
        }}
      >
        <textarea
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              ask(q)
            }
          }}
          rows={2}
          placeholder="Ask a golf question"
          aria-label="Your golf question"
        />
        <button className="primary" type="submit" disabled={!q.trim() || busy}>
          {key ? 'Ask' : 'Ask in Claude'}
        </button>
      </form>
      {turns.length > 0 && (
        <button
          className="link"
          onClick={() => {
            history.current = []
            setTurns([])
          }}
        >
          New conversation
        </button>
      )}
      <details className="ask-settings" open={showKey} onToggle={(e) => setShowKey((e.target as HTMLDetailsElement).open)}>
        <summary>Settings · {key ? 'answers in the app with your API key' : 'opens questions in Claude'}</summary>
        {key ? (
          <div className="vault">
            <p className="fine">Your Anthropic API key is saved only on this device and is sent only to Anthropic. Usage is billed to that key.</p>
            <button className="subchip" onClick={() => setKey('')}>
              Remove key
            </button>
          </div>
        ) : (
          <form
            className="vault"
            onSubmit={(e) => {
              e.preventDefault()
              setKey(draftKey.trim())
              setDraftKey('')
            }}
          >
            <p className="fine">
              Without a key, each question opens in the Claude app with GolfGrip's golf briefing attached. To get answers right here, paste an API key from{' '}
              <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer">
                the Claude Console <Icon name="out" size={12} />
              </a>
              . It stays on this device and is never part of the website.
            </p>
            <div className="vault-row">
              <input type="password" value={draftKey} onChange={(e) => setDraftKey(e.target.value)} placeholder="sk-ant-…" aria-label="Anthropic API key" autoComplete="off" />
              <button className="primary" type="submit" disabled={!draftKey.trim().startsWith('sk-')}>
                Save
              </button>
            </div>
          </form>
        )}
      </details>
    </div>
  )
}
