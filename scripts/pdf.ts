// Text out of a PDF for the build scripts: every run of characters with its place
// on the page, so tables can be read by column. Uses pdf.js, build time only.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import type { DocBlock } from '../src/data/currents-docs.ts'
import { superscript } from './office.ts'

export interface Bit {
  x: number
  y: number
  w: number
  s: string
  /** type size */
  h: number
}
export interface PdfLine { page: number; y: number; bits: Bit[] }

/** The lines of a PDF, top to bottom, each with its text runs left to right. */
export async function pdfLines(buf: Uint8Array, pages: { from?: number; to?: number } = {}): Promise<PdfLine[]> {
  const task = getDocument({ data: new Uint8Array(buf), verbosity: 0, useSystemFonts: true })
  const doc = await task.promise
  const out: PdfLine[] = []
  try {
    for (let n = pages.from ?? 1; n <= Math.min(doc.numPages, pages.to ?? doc.numPages); n++) {
      const page = await doc.getPage(n)
      const view = page.getViewport({ scale: 1 })
      const bits: Bit[] = []
      for (const it of (await page.getTextContent()).items) {
        if (!('str' in it) || !it.str.trim()) continue
        const [x, y] = view.convertToViewportPoint(it.transform[4], it.transform[5])
        // on a page turned sideways the run's length still reads along x
        bits.push({ x, y, w: it.width, s: it.str, h: Math.hypot(it.transform[2], it.transform[3]) })
      }
      bits.sort((a, b) => a.y - b.y || a.x - b.x)
      let line: PdfLine | undefined
      for (const b of bits) {
        if (!line || Math.abs(b.y - line.y) > 2.5) out.push((line = { page: n, y: b.y, bits: [] }))
        line.bits.push(b)
      }
      page.cleanup()
    }
  } finally {
    await task.destroy()
  }
  for (const l of out) l.bits.sort((a, b) => a.x - b.x)
  return out
}
/** One line as plain text, with a space wherever there is a gap. */
export const lineText = (l: PdfLine) => {
  let s = ''
  let end = -1
  for (const b of l.bits) {
    if (s && b.x - end > 1 && !s.endsWith(' ')) s += ' '
    s += b.s
    end = b.x + b.w
  }
  return s.replace(/\s+/g, ' ').trim()
}

/** A letter's body text as one string: footnotes, footnote marks and page numbers left out. */
export function prose(lines: PdfLine[]): string {
  const size = new Map<number, number>()
  for (const l of lines) for (const b of l.bits) size.set(Math.round(b.h), (size.get(Math.round(b.h)) ?? 0) + b.s.length)
  const body = [...size].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0
  return lines
    .map((l) => ({ ...l, bits: l.bits.filter((b) => b.h >= body * 0.87) }))
    .filter((l) => l.bits.length)
    .map(lineText)
    .filter((s) => !/^(page )?\d{1,3}( of \d+)?$/i.test(s.trim()))
    .join(' ')
    .replace(/(\w)- (?=[a-z])/g, '$1-')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Slides set in columns, read down each column instead of across the page. */
export function columnText(lines: PdfLine[]): string {
  const pages = new Map<number, { x: number; end: number; s: string }[]>()
  for (const l of lines) {
    const cells: { x: number; end: number; s: string }[] = []
    for (const b of l.bits) {
      const c = cells.at(-1)
      if (c && b.x - c.end < b.h * 1.2) {
        c.s += (b.x - c.end > 1 && !c.s.endsWith(' ') ? ' ' : '') + b.s
        c.end = b.x + b.w
      } else cells.push({ x: b.x, end: b.x + b.w, s: b.s })
    }
    pages.set(l.page, [...(pages.get(l.page) ?? []), ...cells])
  }
  const out: string[] = []
  for (const cells of pages.values()) {
    const cols: { x: number; s: string[] }[] = []
    // a bullet's text starts a little in from its column's edge
    for (const c of cells) {
      const col = cols.find((k) => Math.abs(k.x - c.x) < 22)
      if (col) col.s.push(c.s)
      else cols.push({ x: c.x, s: [c.s] })
    }
    out.push(...cols.map((c) => c.s.join(' ')))
  }
  return out.join(' ¶ ').replace(/\s+/g, ' ')
}

/** How many pages a PDF has. */
export async function pdfPages(buf: Uint8Array): Promise<number> {
  const task = getDocument({ data: new Uint8Array(buf), verbosity: 0 })
  try {
    return (await task.promise).numPages
  } finally {
    await task.destroy()
  }
}

/** A letter's paragraphs, headings and footnotes in reading order, each with its page. */
export async function pdfBlocks(buf: Uint8Array, most: number): Promise<{ blocks: DocBlock[]; n: number; of: number }> {
  const of = await pdfPages(buf)
  const lines = (await pdfLines(buf, { from: 1, to: most })).filter((l) => lineText(l))
  const size = new Map<number, number>()
  for (const l of lines) for (const b of l.bits) size.set(Math.round(b.h), (size.get(Math.round(b.h)) ?? 0) + b.s.length)
  const body = [...size].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0
  const small = (l: PdfLine) => l.bits.filter((b) => b.h < body * 0.92).reduce((n, b) => n + b.s.length, 0) > l.bits.reduce((n, b) => n + b.s.length, 0) * 0.6
  // the space between two lines of one paragraph, and where its lines begin and end
  const mid = (list: number[]) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0
  const main = lines.filter((l) => !small(l))
  const gap = mid(main.flatMap((l, n) => (n && main[n - 1].page === l.page && l.y - main[n - 1].y < body * 3 ? [l.y - main[n - 1].y] : []))) || body * 1.2
  const left = mid(main.map((l) => Math.round(l.bits[0].x)))
  const right = Math.max(0, ...main.map((l) => l.bits.at(-1)!.x + l.bits.at(-1)!.w))
  // a line printed on most pages is a running head
  const seen = new Map<string, number>()
  for (const s of lines.map((l) => lineText(l).replace(/\d+/g, '#'))) seen.set(s, (seen.get(s) ?? 0) + 1)
  const pages = Math.min(of, most)
  const blocks: DocBlock[] = []
  type At = { l: PdfLine; note: boolean; end: number; b: DocBlock }
  let was: At | undefined
  /** the last line of the text itself, for a sentence that runs past the footnotes */
  let text: At | undefined
  let number = ''
  for (const l of lines) {
    const plain = lineText(l).replace(/\s*\.{4,}\s*/g, ' … ')
    // a footnote's number can sit on a line of its own, just above its text
    if (/^\d{1,3}$/.test(plain) && l.bits[0].h < body * 0.8) {
      number = plain
      continue
    }
    if (/^(?:page )?[-–]? ?\d{1,3} ?[-–]?(?: of \d+)?$/i.test(plain) || (pages > 3 && plain.length < 120 && seen.get(plain.replace(/\d+/g, '#'))! > pages * 0.5)) continue
    const note = small(l)
    // a small number inside a line of text points to a footnote
    const s = lineText({ ...l, bits: l.bits.map((b) => (b.h < (note ? 0.8 * mid(l.bits.map((x) => x.h)) : body * 0.8) && /^\d{1,3}$/.test(b.s.trim()) ? { ...b, s: superscript(b.s.trim()) } : b)) }).replace(/ ([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, '$1').replace(/\s*\.{4,}\s*/g, ' … ')
    const mark = note && number ? superscript(number) : ''
    number = ''
    const end = l.bits.at(-1)!.x + l.bits.at(-1)!.w
    const last = was?.b
    const near = was && was.l.page === l.page ? l.y - was.l.y < gap * (note ? 1.2 : 1.35) : false
    const indented = l.bits[0].x > left + body && was && was.l.bits[0].x < l.bits[0].x - body * 0.8
    const short = was && was.end < right - (right - left) * 0.22
    const starts = note ? /^(?:[⁰¹²³⁴⁵⁶⁷⁸⁹]+|\d{1,3}) ?\S/.test(s) && /^[⁰¹²³⁴⁵⁶⁷⁸⁹]|^\d{1,3} [A-Z]/.test(s) : /^(?:[•●▪-]|\(?[a-z\d]{1,3}[.)]) /i.test(s)
    // a sentence can run over the page, past the footnotes at its foot
    const ran = text && text.l.page !== l.page && !note && !starts && !/[.:;?!”"⁰¹²³⁴⁵⁶⁷⁸⁹]$/.test(text.b[1]) && text.end >= right - (right - left) * 0.22
    const joins = last && was && !mark && was.note === note && !starts && near && !indented && !(short && /[.:;?!]$/.test(last[1]))
    const to = joins ? last : ran ? text!.b : undefined
    if (to) to[1] += /\w-$/.test(to[1]) ? s : ` ${s}`
    else blocks.push([note ? 'n' : 'p', mark ? `${mark} ${s}` : s, l.page])
    was = { l, note, end, b: to ?? blocks.at(-1)! }
    if (!note) text = was
  }
  for (const b of blocks) if (b[0] === 'p' && b[1].length < 110 && /^(?:[IVX]+\.|[A-Z]\.|\d+\.)\s+\S/.test(b[1]) && !/[.;,]$/.test(b[1])) b[0] = 'h'
  return { blocks, n: pages, of }
}
