// Turns the enrolled text of the Bipartisan American Affordability and Jobs Act into
// public/baaja/law.json, the wording the BAAJA pane shows under each date. The law does not
// change, so this is run by hand, not by the scheduled build:
//   node scripts/baaja-law.ts BILLS-119hr2347eas.pdf
// The PDF is the one FERC posts (BAAJA_LAW_URL in src/data/planning-cycles.ts).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { LawPara, LawText } from '../src/data/baaja.ts'
import { lineText, pdfLines } from './pdf.ts'

/** The sections with a dated electricity duty, and those the pane lists as already in force. */
const WANT = ['2101', '2102', '2103', '2104', '2105', '2106', '2107', '2108', '2109', '2110', '2111', '2114', '2116', '2117', '2214', '2252']

const file = process.argv[2]
if (!file) throw new Error('give the PDF of the law')
const lines = (await pdfLines(readFileSync(file)))
  // each line carries its number in the left margin; the page number and bill number stand alone
  .map((l) => ({ page: l.page, s: lineText(l) }))
  .filter((l) => !/HR 2347 EAS/.test(l.s) && !/^\d{1,3}$/.test(l.s))
  .map((l) => ({ page: l.page, s: l.s.replace(/^\d{1,2} (?=\S)/, '').trim() }))
  .filter((l) => l.s)

// "trans-" + "mission" is one word and "grid-" + "enhancing" is two: whichever way the law writes it elsewhere
const whole = lines.map((l) => l.s).join(' ').toLowerCase()
const unsure = new Set<string>()
const words = new Set(whole.match(/[a-z]+(?:-[a-z]+)*/g))
function join(a: string, b: string) {
  const m = a.match(/([A-Za-z]+(?:-[A-Za-z]+)*)-$/)
  if (/—$/.test(a)) return a + b
  if (!m) return `${a} ${b}`
  const tail = b.match(/^[A-Za-z]+(?:-[A-Za-z]+)*/)?.[0] ?? ''
  const one = (m[1] + tail).toLowerCase()
  if (one === 'permegawatt' || one === 'serviceby-service') return a + b
  if (!words.has(one) && !words.has(`${m[1]}-${tail}`.toLowerCase())) unsure.add(one)
  const two = `${m[1]}-${tail}`.toLowerCase()
  return words.has(one) || !words.has(two) ? a.slice(0, -1) + b : a + b
}

const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv']
const abc = (s: string) => (s.length === 1 ? s.charCodeAt(0) - 96 : s.length === 2 && s[0] === s[1] ? 26 + s.charCodeAt(0) - 96 : 0)
/** Every level a mark like (i) could stand for, and its place in that level's order. */
function readings(m: string): [level: number, n: number][] {
  const out: [number, number][] = []
  if (/^[a-z]{1,2}$/.test(m) && abc(m)) out.push([1, abc(m)])
  if (/^\d+$/.test(m)) out.push([2, +m])
  if (/^[A-Z]{1,2}$/.test(m) && abc(m.toLowerCase())) out.push([3, abc(m.toLowerCase())])
  if (ROMAN.includes(m)) out.push([4, ROMAN.indexOf(m) + 1])
  if (ROMAN.includes(m.toLowerCase()) && m === m.toUpperCase()) out.push([5, ROMAN.indexOf(m.toLowerCase()) + 1])
  if (/^([a-z])\1$/.test(m)) out.push([6, m.charCodeAt(0) - 96])
  return out
}

const out: LawText = { sections: {} }
let sec = ''
let paras: LawPara[] = []
// words the law puts into another act sit in quotation marks, and count their own (a), (1), (A)
let at: Record<number, number> = {}
let own: Record<number, number> = {}
let quoted = false
let act = ''
for (const l of lines) {
  const top = l.s.match(/^SEC\. (\d{4})\. (.*)$/)
  if (top) {
    sec = WANT.includes(top[1]) ? top[1] : ''
    at = {}
    own = {}
    quoted = false
    act = ''
    if (sec) out.sections[sec] = { title: top[2], page: l.page, paras: (paras = []) }
    continue
  }
  if (!sec) continue
  if (/^(Subtitle|TITLE|PART|CHAPTER) [A-Z0-9]+—/.test(l.s)) {
    sec = ''
    continue
  }
  const sub = l.s.match(/^‘‘SEC\. (\d+[A-Z]?)\. (.*)$/)
  if (sub) {
    if (!quoted) own = at
    quoted = true
    at = {}
    act = sub[1]
    paras.push({ p: '', act, l: 0, h: true, t: sub[2] })
    continue
  }
  const last = paras.at(-1)
  // headings run on in capitals
  if (!paras.length && l.s === l.s.toUpperCase()) {
    out.sections[sec].title = join(out.sections[sec].title, l.s)
    continue
  }
  if (last?.h && l.s === l.s.toUpperCase() && !/^‘‘/.test(l.s)) {
    last.t = join(last.t, l.s)
    continue
  }
  const mark = l.s.match(/^(?:‘‘|‘)?\(([a-zA-Z]{1,5}|\d{1,2})\) ?(?=\S)/)
  // a mark at the start of a line may be a reference carried over: "described in paragraph / (1) shall"
  const carried = last && !last.h && !/[.;:—]’*$|; (and|or)$|[.;]’’;? ?(and)?\.?$/.test(last.t)
  if (mark && !carried) {
    const q = /^‘/.test(l.s)
    if (q !== quoted) {
      if (q) [own, at] = [at, {}]
      else {
        at = own
        act = ''
      }
      quoted = q
    }
    const set = (m: string) => {
      const all = readings(m)
      // the next in an order already running, deepest first; else the start of a new one; else a new
      // passage that begins partway, as amendments to another act do
      const next = all.filter(([lv, n]) => at[lv] === n - 1 && n > 1).sort((x, y) => y[0] - x[0])[0] ?? all.filter(([lv, n]) => n === 1 && !(lv in at)).sort((x, y) => x[0] - y[0])[0] ?? all[0]
      if (!next) return
      at[next[0]] = next[1]
      for (let k = next[0] + 1; k < 8; k++) delete at[k]
      return next[0]
    }
    const level = set(mark[1])
    if (level) {
      // "(B) (i) notice for…" opens two at once
      const inner = l.s.slice(mark[0].length).match(/^\((i|I|A|1)\) /)
      if (inner) set(inner[1])
      const path = Object.keys(at).map(Number).sort((a, b) => a - b).map((k) => (k === 1 ? String.fromCharCode(96 + at[k]) : k === 2 ? `${at[k]}` : k === 3 ? String.fromCharCode(64 + at[k]) : k === 4 ? ROMAN[at[k] - 1] : k === 5 ? ROMAN[at[k] - 1].toUpperCase() : String.fromCharCode(96 + at[k]).repeat(2)))
      paras.push({ p: path.map((x) => `(${x})`).join(''), act: act || undefined, q: (quoted && !act) || undefined, l: level, t: l.s })
      continue
    }
  }
  // a quotation mark at the start of a line opens a paragraph, unless the sentence before is still running
  if (!last || last.h || (/^‘‘/.test(l.s) && !carried)) paras.push({ p: '', act: act || undefined, q: (quoted && !act) || undefined, l: 0, t: l.s })
  else last.t = join(last.t, l.s)
}
// the quotation marks only say that the words go into another act, which the pane says itself
// (the raised 1 of a quarter mile is lost with the page numbers)
const tidy = (t: string) => t.replace(/ ⁄4 mile/g, ' 1⁄4 mile').replace(/^‘‘/, '').replace(/‘‘/g, '“').replace(/’’/g, '”').replace(/^”/, '').replace(/([.;])”(?:\.|;)?$/, '$1').replace(/^”?\((\w+)\) */, '($1) ').replace(/\s+/g, ' ').trim()
const title = (t: string) => t.toLowerCase().replace(/\.$/, '').replace(/(^|[ -])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase()).replace(/ (And|Of|The|In|To|With|For|On|Under|Relating|Respect|That)\b/g, (w) => w.toLowerCase()).replace(/\b(Ferc|Btm|Des)\b/g, (w) => w.toUpperCase())
for (const s of Object.values(out.sections)) {
  s.title = title(s.title)
  for (const p of s.paras) p.t = p.h ? title(p.t) : tidy(p.t)
}
mkdirSync('public/baaja', { recursive: true })
writeFileSync('public/baaja/law.json', JSON.stringify(out))
for (const [k, s] of Object.entries(out.sections)) console.log(k, s.title, `p.${s.page}`, s.paras.length, 'paragraphs')
console.log('joined without a precedent:', [...unsure].join(' '))
