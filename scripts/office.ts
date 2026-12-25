// Text out of Word and PowerPoint files for the build scripts, paragraph by paragraph.
import type { DocBlock } from '../src/data/currents-docs.ts'
import { unzip } from './xlsx.ts'

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
/** A footnote's number, set small and high. */
export const superscript = (n: string) => [...n].map((c) => SUP[+c] ?? '').join('')
const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, '’').replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(+n)).replace(/&#x([\da-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&')
const words = (xml: string) => decode(xml.replace(/<w:instrText[^>]*>.*?<\/w:instrText>|<w:del\s.*?<\/w:del>/gs, '').replace(/<w:tab\/>|<w:br[^>]*\/>|<a:br\/>/g, ' ').replace(/<w:noBreakHyphen\/>/g, '-').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim()

export function docxBlocks(buf: Buffer): DocBlock[] {
  const zip = unzip(buf)
  const part = (n: string) => zip.get(`word/${n}.xml`)?.toString('utf8') ?? ''
  const out: DocBlock[] = []
  // Word numbers the notes itself, in the order the text refers to them
  const order: string[] = []
  let para = 0
  // a text box is written twice, with its position in numbers beside it
  const body = part('document').replace(/<mc:Fallback>.*?<\/mc:Fallback>|<(wp|wp14):(posOffset|pctWidth|pctHeight|pctPosHOffset|pctPosVOffset|align)>[^<]*<\/\1:\2>/gs, '')
  for (const [p] of body.matchAll(/<w:p[ >].*?<\/w:p>/gs)) {
    const style = p.match(/<w:pStyle w:val="([^"]+)"/)?.[1] ?? ''
    const s = words(p.replace(/<w:footnoteReference [^>]*w:id="(\d+)"[^>]*\/>/g, (_, id: string) => superscript(String(order.push(id)))))
    if (!s) continue
    // FERC numbers the paragraphs of an order, and cites them by that number
    const numbered = /para\W*number|numbered ?para/i.test(style)
    if (numbered) para++
    out.push([/^heading|title/i.test(style) ? 'h' : 'p', numbered ? `${para}. ${s}` : s, 0])
  }
  const notes = new Map([...part('footnotes').matchAll(/<w:footnote [^>]*w:id="(\d+)"[^>]*>(.*?)<\/w:footnote>/gs)].map((m) => [m[1], words(m[2])]))
  const list = order.flatMap((id, n): DocBlock[] => (notes.get(id) ? [['n', `${superscript(String(n + 1))} ${notes.get(id)}`, 0]] : []))
  return list.length ? [...out, ['h', 'Footnotes', 0], ...list] : out
}

export function slideBlocks(buf: Buffer): DocBlock[] {
  const zip = unzip(buf)
  /** Words drawn as a diagram sit in a file of their own. */
  const drawn = (n: string) => [...(zip.get(`ppt/slides/_rels/slide${n}.xml.rels`)?.toString('utf8') ?? '').matchAll(/Target="\.\.\/(diagrams\/data\d+\.xml)"/g)].map((m) => zip.get(`ppt/${m[1]}`)?.toString('utf8') ?? '').join('')
  const slides = [...zip].flatMap(([name, b]) => {
    const n = name.match(/^ppt\/slides\/slide(\d+)\.xml$/)?.[1]
    return n ? [{ n: +n, xml: b.toString('utf8') + drawn(n) }] : []
  }).sort((a, b) => a.n - b.n)
  return slides.flatMap(({ n, xml }): DocBlock[] => {
    // a table row reads as one line
    const rows = xml.replace(/<a:tr[ >].*?<\/a:tr>/gs, (r) => `<a:p>${[...r.matchAll(/<a:tc[ >].*?<\/a:tc>/gs)].map((c) => words(c[0].replace(/<\/a:p>/g, ' '))).join(' · ')}</a:p>`)
    return [...rows.matchAll(/<a:p[ >].*?<\/a:p>/gs)].map((p) => words(p[0])).filter((s) => s && s !== String(n)).map((s, k) => [k ? 'p' : 'h', s, n])
  })
}
