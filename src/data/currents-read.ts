// Opening a FERC document from the Federal Register in the app's own reader.
import type { FercDoc } from './currents'
import { fercDocText } from './currents-state'
import type { Story } from './types'

/** A Federal Register document as a story, so it opens in the reader; null when its text is not on file. */
export async function readRule(d: FercDoc): Promise<Story | null> {
  const body = await fercDocText(d.id).catch(() => null)
  return body && { id: `fr-${d.id}`, sourceId: 'c-fedreg', title: d.title, dek: d.abstract, url: d.url, publishedAt: `${d.published}T12:00:00Z`, tags: ['ferc'], body, full: true, outlet: 'Federal Register', minutes: Math.max(1, Math.round(body.join(' ').split(/\s+/).length / 230)) }
}
