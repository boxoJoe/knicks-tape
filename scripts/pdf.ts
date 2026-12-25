// Text out of a PDF for the build scripts: every run of characters with its place
// on the page, so tables can be read by column. Uses pdf.js, build time only.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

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
