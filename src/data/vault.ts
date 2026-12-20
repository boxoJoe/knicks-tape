// Private reader vault. The scheduled build encrypts full article text with the
// owner's passphrase (AES-256-GCM, key from PBKDF2-SHA256); the public site only
// ever serves the ciphertext. The app decrypts it on the device after the owner
// types the passphrase once. Same code runs in Node (build) and the browser.
export interface Vault {
  v: 1
  salt: string
  iv: string
  data: string
}
export type FullText = Record<string, string[]> // story id -> paragraphs

const ITER = 250_000
const b64 = (b: Uint8Array) => {
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function key(pass: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export async function seal(pass: string, text: FullText): Promise<Vault> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pass, salt), new TextEncoder().encode(JSON.stringify(text)))
  return { v: 1, salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(data)) }
}

/** Throws when the passphrase is wrong. */
export async function open(pass: string, v: Vault): Promise<FullText> {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(v.iv) as BufferSource }, await key(pass, unb64(v.salt)), unb64(v.data) as BufferSource)
  return JSON.parse(new TextDecoder().decode(plain))
}
