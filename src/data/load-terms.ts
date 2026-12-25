// Which glossary terms each open filing uses, as scripts/snapshot-load-terms.ts found them.
export interface FilingTerms {
  /** ids from load-glossary.ts (termId) */
  terms: string[]
  /** the filing's own words for what it asks, when nobody has summarized it yet */
  says?: string
}
export interface LoadTerms { at: string; dockets: Record<string, FilingTerms> }
export const EMPTY_LOAD_TERMS: LoadTerms = { at: '', dockets: {} }
