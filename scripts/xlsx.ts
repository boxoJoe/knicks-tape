// A small .xlsx reader for the build scripts: the visible sheets of a workbook as
// rows of plain text. Dates come back as YYYY-MM-DD. No dependency: an .xlsx file
// is a zip of XML, and Node can inflate it.
import { inflateRawSync } from 'node:zlib'

export interface Sheet { name: string; rows: string[][] }

/** Every file in a zip, by name, read from its central directory. */
export function unzip(buf: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>()
  let end = buf.length - 22
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--
  if (end < 0) throw new Error('not a zip file')
  let p = buf.readUInt32LE(end + 16)
  for (let n = buf.readUInt16LE(end + 10); n > 0; n--) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break
    const method = buf.readUInt16LE(p + 10)
    const size = buf.readUInt32LE(p + 20)
    const nameLen = buf.readUInt16LE(p + 28)
    const local = buf.readUInt32LE(p + 42)
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen)
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
    const raw = buf.subarray(start, start + size)
    if (method === 0) out.set(name, raw)
    else if (method === 8) out.set(name, inflateRawSync(raw))
    p += 46 + nameLen + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32)
  }
  return out
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const plain = (s: string) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => (e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENT[e] ?? m)))
/** The text runs of a shared or inline string, phonetic hints left out. */
const runs = (xml: string) => plain([...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''))
const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1]
const column = (ref: string) => [...ref.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1

/** `only`: read just the sheets whose name matches, where the workbook is big. */
export function readXlsx(buf: Buffer, only?: RegExp): Sheet[] {
  const files = unzip(buf)
  // some programs write every tag with the prefix x:
  const text = (name: string) => files.get(name)?.toString('utf8').replace(/<(\/?)x:/g, '<$1') ?? ''
  const shared = [...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => runs(m[1]))
  // which cell styles are dates
  const styles = text('xl/styles.xml')
  const custom = new Map([...styles.matchAll(/<numFmt\b[^>]*>/g)].map((m) => [attr(m[0], 'numFmtId') ?? '', plain(attr(m[0], 'formatCode') ?? '')]))
  const isDate = [...(styles.match(/<cellXfs[\s\S]*?<\/cellXfs>/)?.[0] ?? '').matchAll(/<xf\b[^>]*>/g)].map((m) => {
    const id = attr(m[0], 'numFmtId') ?? '0'
    const code = custom.get(id)?.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')
    return code !== undefined ? /[ymd]/i.test(code) : (+id >= 14 && +id <= 17) || +id === 22
  })
  const old1904 = /date1904="(1|true)"/.test(text('xl/workbook.xml'))
  const rels = new Map([...text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map((m) => [attr(m[0], 'Id') ?? '', attr(m[0], 'Target') ?? '']))
  const out: Sheet[] = []
  for (const m of text('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)) {
    if (/hidden/i.test(attr(m[0], 'state') ?? '') || (only && !only.test(plain(attr(m[0], 'name') ?? '')))) continue
    const target = rels.get(attr(m[0], 'r:id') ?? '') ?? ''
    const xml = text(target.startsWith('/') ? target.slice(1) : `xl/${target}`)
    const rows: string[][] = []
    for (const r of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const row: string[] = []
      for (const c of (r[1] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const tag = `<c${c[1]}>`
        const at = column(attr(tag, 'r') ?? '')
        const type = attr(tag, 't')
        const v = c[2]?.match(/<v[^>]*>([\s\S]*?)<\/v>/)?.[1]
        let s = type === 's' ? (shared[Number(v)] ?? '') : type === 'inlineStr' ? runs(c[2] ?? '') : v === undefined ? '' : plain(v)
        if (s && !type && isDate[Number(attr(tag, 's') ?? 0)] && Number(s) > 0) s = new Date(Math.round((Number(s) - (old1904 ? 24107 : 25569)) * 864e5)).toISOString().slice(0, 10)
        row[at < 0 ? row.length : at] = s
      }
      rows.push(Array.from(row, (x) => (x ?? '').trim()))
    }
    out.push({ name: plain(attr(m[0], 'name') ?? ''), rows })
  }
  return out
}
