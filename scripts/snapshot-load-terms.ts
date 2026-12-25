// Which glossary terms each open large load filing uses, for the glossary under "Open at FERC now"
// on Currents' Large Loads tab. Asks no website for anything: it reads the copies of the filings
// that snapshot-load-docs.ts keeps in .cache/currents-docs/, so it runs right after that step.
//   node scripts/snapshot-load-terms.ts      (LIST=1 also prints letters with no entry)
//
// Writes src/data/currents-load-terms.json. A docket whose copy is not here keeps its last answer.
// A docket with no summary in load-filings.ts also gets the sentence where the filing says what it
// asks for, word for word.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { documentUrl } from '../src/data/currents-hot.ts'
import { EMPTY_LOADS, undecided, type LoadsData } from '../src/data/currents-loads.ts'
import type { DocFile, DocIndex } from '../src/data/currents-docs.ts'
import { LOAD_FILINGS } from '../src/data/load-filings.ts'
import { LOAD_TERMS, termId, type LoadTerm } from '../src/data/load-glossary.ts'
import { EMPTY_LOAD_TERMS, type LoadTerms } from '../src/data/load-terms.ts'

const root = new URL('../', import.meta.url).pathname
const OUT = `${root}src/data/currents-load-terms.json`
const read = <T,>(path: string, fallback: T): T => {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch {
    return fallback
  }
}
const loads = { ...EMPTY_LOADS, ...read<Partial<LoadsData>>(`${root}src/data/currents-loads.json`, {}) }
const docs = read<DocIndex>(`${root}src/data/currents-docs.json`, { docs: {} }).docs
const last = { ...EMPTY_LOAD_TERMS, ...read<Partial<LoadTerms>>(OUT, {}) }

/** The words of one FERC document, or '' when there is no copy of it here. */
function textOf(id: string): string {
  const f = docs[documentUrl(id)]?.f
  const path = `${root}.cache/currents-docs/${f}`
  if (!f?.endsWith('.json') || !existsSync(path)) return ''
  return read<DocFile>(path, { blocks: [], n: 0, of: 0 }).blocks.map((b) => b[1]).join(' ').replace(/\s+/g, ' ').replace(/[‐‑]/g, '-')
}

// ---------- looking for a term ----------
const plain = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Letters must match exactly ("GETs" is not "gets"); names may be capitalized any way. */
const EDGE = (body: string) => `(?<![\\w&])(?:${body})(?![\\w&]|-[A-Z])`
const looks = LOAD_TERMS.filter((x) => !x.at).map((x: LoadTerm) => {
  const letters = [...(x.n && !x.full ? [`${plain(x.t)}s?`] : []), ...(x.also ? [x.also] : [])]
  const names = [...(x.n ? [plain(x.n)] : x.full || x.re ? [] : [plain(x.t)]), ...(x.re ? [x.re] : [])]
  return {
    x, id: termId(x),
    exact: letters.length ? new RegExp(EDGE(letters.join('|'))) : undefined,
    any: names.length ? new RegExp(`(?<!\\w)(?:${names.join('|')})(?!\\w)`, 'i') : undefined,
  }
})

/** Where the filing itself says what it asks for. An order opens with FERC's background, so only filings. */
const SENTENCE = /(?<!\b(?:[A-Z]|Inc|Corp|Co|Ltd|No|Nos|Ms|Mr|Mx|Dr|Sec|v|al|id))\.\s+(?=[A-Z“"(])/
function sayOf(docket: string, text: string): string | undefined {
  if (!/^(?:ER|RD|RR)/.test(docket)) return undefined
  const body = text.slice(Math.max(0, text.search(/Dear (?:Secretary|Ms|Mr|Mx)/)))
    // the numbers of footnotes, raised or left loose between words
    .slice(0, 15000).replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, '').replace(/(?: \d{1,2}){2,}(?= )/g, '')
  const s = body.split(SENTENCE).map((v) => v.replace(/^Dear [^:]{0,60}:\s*/, '').trim())
    .find((v) => v.length > 90 && !/… \d/.test(v) && /\b(?:submits?|proposes?|files) (?:for|this|proposed|revisions|amendments|the)\b/.test(v))
  if (!s) return undefined
  return s.length > 700 ? `${s.slice(0, 700).replace(/\s+\S*$/, '')}…` : `${s}.`
}

const out: LoadTerms = { at: new Date().toISOString(), dockets: {} }
let kept = 0
const missing = new Map<string, Set<string>>()
const known = new RegExp(`^(?:${LOAD_TERMS.flatMap((x) => [`${plain(x.t)}s?`, ...(x.also ? [x.also] : [])]).join('|')})$`)
for (const x of loads.dockets.filter((d) => undecided(d.status))) {
  const opener = textOf(x.id)
  if (!opener) {
    if (last.dockets[x.docket]) out.dockets[x.docket] = last.dockets[x.docket]
    kept++
    continue
  }
  const text = `${opener} ${x.by && x.by.id !== x.id ? textOf(x.by.id) : ''}`
  const terms = looks.filter((l) => (!l.x.in || l.x.in.includes(x.area)) && (l.exact?.test(text) || l.any?.test(text))).map((l) => l.id)
  const says = LOAD_FILINGS[x.docket] ? undefined : sayOf(x.docket, opener)
  out.dockets[x.docket] = { terms, ...(says ? { says } : {}) }
  if (process.env.LIST) for (const [w] of text.matchAll(/(?<=\()[“"]?[A-Z][A-Za-z&:]*[A-Z]s?(?=[”"]?\))/g)) {
    const k = w.replace(/[“"]/g, '')
    if (!known.test(k)) missing.set(k, (missing.get(k) ?? new Set()).add(x.docket))
  }
}
writeFileSync(OUT, JSON.stringify(out))
const used = new Set(Object.values(out.dockets).flatMap((d) => d.terms))
console.log(`ok   load terms: ${used.size} of ${looks.length} terms in ${Object.keys(out.dockets).length} open filings${kept ? `, ${kept} without a copy to read` : ''}`)
if (process.env.LIST) {
  console.log('in no filing:', looks.filter((l) => !used.has(l.id)).map((l) => l.id).join(', '))
  console.log('no entry:', [...missing].map(([k, d]) => `${k} (${[...d].slice(0, 3)})`).join(', '))
}
