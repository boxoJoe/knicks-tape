// Opens a source document inside the app: a slide deck or a report page by page, a letter or an
// order as text. A phone's Home Screen app has no way back from a file it hands to the system, and
// shows nothing at all for a download. DocLink opens the copy when the website has one and the
// source itself when it does not; "Original" always leads to the source.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { DocBlock, DocEntry, DocFile, DocIndex } from '../../data/currents-docs'
import { docFile, useDocs } from '../../data/planning-state'
import { Icon } from '../../components/Icon'
import { useBackToClose } from '../../lib/backSwipe'
import { ExtLink } from '../register/parts'

/** find: words the reader came for, best first; the document opens where they are. */
interface Doc { u: string; title: string; entry: DocEntry; find?: string[] }
const Ctx = createContext<{ index: DocIndex; open: (d: Doc) => void } | null>(null)

export function DocLink({ href, title, find, children }: { href: string; title: string; find?: string[]; children: ReactNode }) {
  const c = useContext(Ctx)
  const entry = c?.index.docs[href]
  if (!c || !entry) return <ExtLink href={href}>{children}</ExtLink>
  return (
    <a className="reg-link" href={href} target="_blank" rel="noopener noreferrer" aria-haspopup="dialog" onClick={(e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return
      e.preventDefault()
      c.open({ u: href, title, entry, find })
    }}>{children}</a>
  )
}
export function DocsProvider({ children }: { children: ReactNode }) {
  const index = useDocs()
  const [doc, setDoc] = useState<Doc | null>(null)
  const value = useMemo(() => ({ index, open: setDoc }), [index])
  return <Ctx.Provider value={value}>{children}{doc && <Viewer key={doc.u} doc={doc} close={() => setDoc(null)} />}</Ctx.Provider>
}

/** Letters and numbers only, so that line breaks and curly quotes do not matter. */
const bare = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')
const wanted = (find?: string[]) => (find ?? []).flatMap((s) => s.split('…')).map(bare).filter((s) => s.length > 5)
const ZOOM = [1, 1.5, 2, 3]

function Viewer({ doc, close }: { doc: Doc; close: () => void }) {
  useBackToClose(true, close)
  const box = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(0)
  const [page, setPage] = useState(0)
  const pdf = doc.entry.f.endsWith('.pdf')
  useEffect(() => {
    const had = document.activeElement as HTMLElement | null
    box.current?.focus({ preventScroll: true })
    // before the card underneath hears it
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      close()
    }
    addEventListener('keydown', key, true)
    return () => {
      removeEventListener('keydown', key, true)
      had?.focus?.({ preventScroll: true })
    }
    // once, when it opens
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="cur-doc" role="dialog" aria-modal="true" aria-label={doc.title}>
      <header>
        <button className="icon-btn" onClick={close} aria-label="Back"><Icon name="back" /></button>
        <p><b>{doc.title}</b><small>{pdf ? `Page ${page || 1} of ${doc.entry.n}` : doc.entry.n ? `Text of the document, ${doc.entry.n} pages` : 'Text of the document'}</small></p>
        <span className="zoom">
          <button onClick={() => setZoom(zoom - 1)} disabled={!zoom} aria-label="Smaller">−</button>
          <button onClick={() => setZoom(zoom + 1)} disabled={zoom === ZOOM.length - 1} aria-label="Larger">+</button>
        </span>
      </header>
      <div className="body" ref={box} tabIndex={-1}>
        {pdf ? <Pages doc={doc} zoom={ZOOM[zoom]} at={setPage} /> : <Words doc={doc} zoom={1 + zoom * 0.18} />}
      </div>
      <footer><ExtLink href={doc.u}>Open the original{/elibrary\.ferc/.test(doc.u) ? ' at FERC' : ''}</ExtLink></footer>
    </div>
  )
}
const Failed = ({ u }: { u: string }) => <p className="note">This copy did not load. <ExtLink href={u}>Open the original</ExtLink></p>

// ---------- text ----------
function Words({ doc, zoom }: { doc: Doc; zoom: number }) {
  const [file, setFile] = useState<DocFile | null>()
  const hit = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    let alive = true
    docFile(doc.entry.f).then((b) => (b ? (JSON.parse(new TextDecoder().decode(b)) as DocFile) : null)).catch(() => null).then((f) => alive && setFile(f))
    return () => {
      alive = false
    }
  }, [doc])
  const found = useMemo(() => {
    const text = file?.blocks.map((b) => bare(b[1])) ?? []
    for (const w of wanted(doc.find)) {
      const n = text.findIndex((t) => t.includes(w))
      if (n >= 0) return n
    }
    return -1
  }, [file, doc])
  useEffect(() => hit.current?.scrollIntoView({ block: 'center', behavior: 'instant' }), [found])
  if (file === undefined) return <p className="note" role="status">Opening…</p>
  if (!file) return <Failed u={doc.u} />
  const tag = ([k, s, p]: DocBlock, n: number) => {
    const turn = p > 0 && p !== file.blocks[n - 1]?.[2]
    const mine = { ref: n === found ? hit : undefined, className: n === found ? `${k} hit` : k }
    return [turn && <small key={`p${n}`} className="pg">Page {p}</small>, k === 'h' ? <h3 key={n} {...mine}>{s}</h3> : <p key={n} {...mine}>{s}</p>]
  }
  return (
    <article className="words" style={{ fontSize: `${17 * zoom}px` }}>
      {file.blocks.map(tag)}
      {file.of > file.n && <p className="note">These are the first {file.n} of {file.of} pages. The original has the rest.</p>}
    </article>
  )
}

// ---------- pages ----------
type Pdf = Awaited<ReturnType<typeof openPdf>>
async function openPdf(f: string) {
  const [lib, worker, data] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'), docFile(f)])
  if (!data) throw new Error('no copy')
  lib.GlobalWorkerOptions.workerSrc = worker.default
  return lib.getDocument({ data: new Uint8Array(data), useSystemFonts: true }).promise
}
function Pages({ doc, zoom, at }: { doc: Doc; zoom: number; at: (n: number) => void }) {
  const [pdf, setPdf] = useState<Pdf | null>()
  const [shape, setShape] = useState<number[]>([])
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let alive = true
    let mine: Pdf | undefined
    openPdf(doc.entry.f).then(async (p) => {
      mine = p
      const first = await Promise.all(Array.from({ length: p.numPages }, async (_, n) => {
        const v = (await p.getPage(n + 1)).getViewport({ scale: 1 })
        return v.width / v.height
      }))
      if (!alive) return
      setShape(first)
      setPdf(p)
      // the page that says what the reader came for
      const want = wanted(doc.find)
      if (!want.length) return
      const text: string[] = []
      for (let n = 1; n <= p.numPages && alive && !text.at(-1)?.includes(want[0]); n++) text.push(bare((await (await p.getPage(n)).getTextContent()).items.map((i) => ('str' in i ? i.str : '')).join(' ')))
      const n = want.map((w) => text.findIndex((t) => t.includes(w))).find((k) => k >= 0)
      if (alive && n) box.current?.children[n]?.scrollIntoView({ block: 'start', behavior: 'instant' })
    }).catch(() => alive && setPdf(null))
    return () => {
      alive = false
      void mine?.loadingTask.destroy()
    }
  }, [doc])
  // the page crossing the upper part of the screen is the one being read
  useEffect(() => {
    if (!pdf) return
    const see = new IntersectionObserver((list) => {
      for (const e of list) if (e.isIntersecting) at(+(e.target as HTMLElement).dataset.n!)
    }, { root: box.current!.parentElement, rootMargin: '-30% 0px -69% 0px' })
    for (const c of box.current!.children) see.observe(c)
    return () => see.disconnect()
  }, [pdf, at])
  if (pdf === undefined) return <p className="note" role="status">Opening…</p>
  if (!pdf) return <Failed u={doc.u} />
  return <div className="pages" ref={box} style={{ width: `${zoom * 100}%` }}>{shape.map((s, n) => <Page key={n} pdf={pdf} n={n + 1} shape={s} zoom={zoom} />)}</div>
}
/** One page, drawn when it comes near the screen and let go when it is far away. */
function Page({ pdf, n, shape, zoom }: { pdf: Pdf; n: number; shape: number; zoom: number }) {
  const el = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const see = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root: el.current!.closest('.body'), rootMargin: '900px 0px' })
    see.observe(el.current!)
    return () => see.disconnect()
  }, [])
  useEffect(() => {
    if (!near) return
    const to = el.current!
    let task: { cancel: () => void } | undefined
    let alive = true
    pdf.getPage(n).then(async (page) => {
      if (!alive) return
      const v = page.getViewport({ scale: 1 })
      // a phone refuses a canvas much over 16 million dots
      const scale = Math.min((to.clientWidth / v.width) * Math.min(devicePixelRatio || 1, 3), Math.sqrt(12e6 / (v.width * v.height)))
      const view = page.getViewport({ scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(view.width)
      canvas.height = Math.round(view.height)
      const job = page.render({ canvas, viewport: view })
      task = job
      await job.promise
      if (alive) to.replaceChildren(canvas)
    }).catch(() => undefined)
    return () => {
      alive = false
      task?.cancel()
    }
  }, [near, pdf, n, zoom])
  useEffect(() => {
    if (!near) el.current!.replaceChildren()
  }, [near])
  return <div ref={el} data-n={n} style={{ aspectRatio: shape }} role="img" aria-label={`Page ${n}`} />
}
