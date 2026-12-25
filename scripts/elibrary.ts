// Asking FERC's eLibrary from the build scripts: a search with the files attached to
// each document, and the text of one of those files. No key needed.
import { docKind, ELIBRARY_SEARCH } from '../src/data/currents-hot.ts'
import { lineText, pdfLines, prose } from './pdf.ts'
import { unzip } from './xlsx.ts'

export const UA = 'Currents/0.1 (grid monitor; https://github.com/boxoJoe/knicks-tape)'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export interface File { id: string; name: string; type: string; size: number }
export interface Hit { id: string; d: string; k: ReturnType<typeof docKind>; cls: string; t: string; dockets: string[]; by: string[]; files: File[] }
interface Raw {
  acesssionNumber?: string
  description?: string
  category?: string
  filedDate?: string
  classTypes?: { documentClass?: string; documentType?: string }[]
  docketNumbers?: string[]
  affiliations?: { afType?: string; affiliation?: string }[]
  transmittals?: { fileId?: string; fileType?: string; fileName?: string; fileDesc?: string; fileSize?: number }[]
}
const toHit = (h: Raw, files: number): Hit | null => {
  const m = h.filedDate?.match(/^(\d\d)\/(\d\d)\/(\d{4})/)
  if (!h.acesssionNumber || !m) return null
  const t = (h.description ?? '').replace(/&#39;|&apos;/g, '’').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
  const cls = (h.classTypes ?? []).map((c) => `${c.documentClass ?? ''}: ${c.documentType ?? ''}`).join('; ')
  return {
    id: h.acesssionNumber, d: `${m[3]}-${m[1]}-${m[2]}`, k: docKind(h.category ?? '', cls, t), cls, t,
    dockets: [...new Set((h.docketNumbers ?? []).map((d) => d.trim().match(/^[A-Z]{2}\d{2}-\d+/)?.[0]).filter((d): d is string => !!d))],
    by: [...new Set((h.affiliations ?? []).filter((a) => a.afType === 'AUTHOR').map((a) => a.affiliation ?? ''))].slice(0, 6),
    files: (h.transmittals ?? []).slice(0, files).map((f) => ({ id: f.fileId ?? '', name: `${f.fileName ?? ''} ${f.fileDesc ?? ''}`, type: (f.fileType ?? '').toUpperCase(), size: f.fileSize ?? 0 })),
  }
}
/** `files` caps how many of a filing's files are listed. */
export async function ask(body: unknown, files = 12): Promise<{ total: number; hits: Hit[] }> {
  for (let tries = 0; ; tries++) {
    try {
      const r = await fetch(ELIBRARY_SEARCH, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': UA }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) })
      if (!r.ok) throw new Error(`eLibrary HTTP ${r.status}`)
      const j = (await r.json()) as { searchHits?: Raw[]; totalHits?: number; success?: boolean; errorMessage?: string }
      if (j.success === false || !Array.isArray(j.searchHits)) throw new Error(j.errorMessage || 'eLibrary sent no result list')
      return { total: j.totalHits ?? 0, hits: j.searchHits.map((h) => toHit(h, files)).filter((h): h is Hit => !!h) }
    } catch (e) {
      if (tries >= 2) throw e
      await sleep(1500 * (tries + 1))
    }
  }
}
// ---------- reading a letter or an order ----------
export async function fileOf(f: File): Promise<Buffer> {
  // the library answers 520 when files are asked for too quickly
  let r: Response
  for (let tries = 0; ; tries++) {
    r = await fetch('https://elibrary.ferc.gov/eLibraryWebAPI/api/File/DownloadP8File', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA }, body: JSON.stringify({ FileType: '', accession: '', fileid: 0, FileIDAll: '', fileidLst: [f.id] }), signal: AbortSignal.timeout(60000) })
    if (r.status < 500 || tries >= 3) break
    await sleep(2500 * (tries + 1))
  }
  if (!r.ok) throw new Error(`eLibrary file HTTP ${r.status}`)
  return Buffer.from(await r.arrayBuffer())
}
export async function textOf(f: File): Promise<string> {
  const buf = await fileOf(f)
  if (buf.subarray(0, 4).toString('latin1') === '%PDF') return prose((await pdfLines(buf, { from: 1, to: 22 })).filter((l) => lineText(l)))
  if (buf.subarray(0, 2).toString('latin1') === 'PK') {
    const xml = unzip(buf).get('word/document.xml')?.toString('utf8')
    if (xml) return xml.replace(/<\/w:p>|<w:tab\/>|<w:br\/>/g, ' ').replace(/<w:instrText[^>]*>.*?<\/w:instrText>/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#8217;|&apos;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim()
  }
  return ''
}
export const readable = (h: Hit) => h.files.filter((f) => /PDF|DOCX/.test(f.type) && f.size < 16e6 && !/generated tariff|redline|marked|clean|exhibit|testimony|template|protocol|affidavit|service list|\bCUI\b|\bPRIV|CEII|non-?public/i.test(f.name))
export const letterOf = (h: Hit) => readable(h).find((f) => /transmittal|cover|letter|\bltr\b/i.test(f.name) && !/^spp cover/i.test(f.name)) ?? readable(h)[0]

/** Runs jobs a few at a time; one that fails is reported and skipped. */
export async function parallel<T>(list: T[], job: (x: T) => Promise<void>, o: { n?: number; stop?: () => boolean; tick?: () => void; fail?: (message: string) => void } = {}) {
  const q = [...list]
  let done = 0
  await Promise.all(
    Array.from({ length: o.n ?? 5 }, async () => {
      for (let x = q.shift(); x !== undefined && !o.stop?.(); x = q.shift())
        try {
          await job(x)
          if (++done % 25 === 0) o.tick?.()
        } catch (e) {
          o.fail?.((e as Error).message.slice(0, 160))
        }
    }),
  )
}
