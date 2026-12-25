// Private reader vault. The scheduled build encrypts full article text with the
// owner's passphrase (AES-256-GCM, key from PBKDF2-SHA256); the public site only
// ever serves the ciphertext. The app decrypts it on the device after the owner
// types the passphrase once. Same code runs in Node (build) and the browser.
//
// Each app has a front file with the newest stories' text, and the rest spread over
// numbered part files. The phone opens the front file, and one part only when a story in
// it is tapped, so unlocking an app doesn't download every article it has.
export type FullText = Record<string, string[]> // story id -> paragraphs

export interface VaultFront {
  /** how many part files hold the other stories */
  parts: number
  /** stories with full text, in all the files together */
  count: number
  text: FullText
}

export const frontFile = (app: string) => `vault/${app}-front.bin`
// The number of parts is in the name: a phone holding an older front file then finds no part, not a wrong one.
export const partFile = (app: string, parts: number, n: number) => `vault/${app}-${parts}-${n}.bin`

/** Which part file a story's text is in. */
export function partOf(id: string, parts: number) {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0
  return h % parts
}

// A sealed file: 4-byte mark, 16-byte salt, 12-byte iv, then the encrypted gzip of the JSON.
const MARK = [0x4b, 0x54, 0x56, 0x32] // "KTV2"
const ITER = 250_000

async function derive(pass: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

// Making a key is slow on purpose. The files of one build share a salt, so the last few keys are kept.
const keys = new Map<string, Promise<CryptoKey>>()
function key(pass: string, salt: Uint8Array) {
  const id = `${salt.join()}|${pass}`
  let k = keys.get(id)
  if (!k) {
    k = derive(pass, salt)
    keys.set(id, k)
    if (keys.size > 12) keys.delete(keys.keys().next().value!)
  }
  return k
}

const through = async (bytes: Uint8Array, by: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(by)).arrayBuffer())

let salt: Uint8Array | undefined

export async function seal(pass: string, value: unknown): Promise<Uint8Array> {
  salt ??= crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const plain = await through(new TextEncoder().encode(JSON.stringify(value)), new CompressionStream('gzip'))
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pass, salt), plain as BufferSource))
  const out = new Uint8Array(32 + data.length)
  out.set(MARK)
  out.set(salt, 4)
  out.set(iv, 20)
  out.set(data, 32)
  return out
}

/** Null when the passphrase is wrong; throws when the file itself is not a good one. */
export async function open<T>(pass: string, file: Uint8Array): Promise<T | null> {
  if (file.length < 48 || MARK.some((b, i) => file[i] !== b)) throw new Error('not a vault file')
  const k = await key(pass, file.slice(4, 20))
  const packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: file.slice(20, 32) as BufferSource }, k, file.subarray(32) as BufferSource).catch(() => null)
  if (!packed) return null
  return JSON.parse(new TextDecoder().decode(await through(new Uint8Array(packed), new DecompressionStream('gzip')))) as T
}
