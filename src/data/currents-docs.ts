// Documents the Large Loads tab can open inside the app. scripts/snapshot-load-docs.ts makes
// the copies; a document that is not in the index opens at its source as before.
export interface DocEntry {
  /** file in currents-docs/: .pdf shows its pages, .json its text */
  f: string
  /** pages, when the source counts them */
  n: number
}
export interface DocIndex { docs: Record<string, DocEntry> }
/** p: paragraph, h: heading, n: footnote. Then the words, then the page. */
export type DocBlock = ['p' | 'h' | 'n', string, number]
export interface DocFile { blocks: DocBlock[]; /** pages read */ n: number; /** pages in all */ of: number }
export const EMPTY_DOCS: DocIndex = { docs: {} }
