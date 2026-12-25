// Writes and reads the private reader's encrypted files (format: src/data/vault.ts).
// They are kept in .cache/vault, which survives between builds, and build-web.ts copies
// them to the site: an app whose step fails keeps the files from its last good run.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createDecipheriv, pbkdf2Sync } from 'node:crypto'
import { frontFile, open, partFile, partOf, seal, type FullText, type VaultFront } from '../src/data/vault.ts'

const cache = new URL('../.cache/', import.meta.url).pathname
export const VAULT_DIR = `${cache}vault/`
const FRONT = 150 // stories in the front file
const PART_CHARS = 350_000 // text in one part file, about

const mine = (app: string) => (existsSync(VAULT_DIR) ? readdirSync(VAULT_DIR).filter((f) => f.startsWith(`${app}-`)) : [])
const write = async (path: string, pass: string, value: unknown) => {
  writeFileSync(`${path}.new`, await seal(pass, value))
  renameSync(`${path}.new`, path)
}

/** `newest`: story ids, newest first. Their text goes in the front file; stories not listed go in the parts. */
export async function writeVault(app: string, pass: string, full: FullText, newest: string[]) {
  mkdirSync(VAULT_DIR, { recursive: true })
  const front: FullText = {}
  for (const id of newest) {
    if (Object.keys(front).length >= FRONT) break
    if (full[id]) front[id] = full[id]
  }
  const rest = Object.entries(full).filter(([id]) => !front[id])
  const chars = rest.reduce((n, [, body]) => n + body.reduce((m, p) => m + p.length, 0), 0)
  const parts = Math.ceil(chars / PART_CHARS)
  const texts: FullText[] = Array.from({ length: parts }, () => ({}))
  for (const [id, body] of rest) texts[partOf(id, parts)][id] = body
  const wanted = new Set([frontFile(app), ...texts.map((_, n) => partFile(app, parts, n))])
  for (const [n, t] of texts.entries()) await write(cache + partFile(app, parts, n), pass, t)
  await write(cache + frontFile(app), pass, { parts, count: Object.keys(full).length, text: front } satisfies VaultFront)
  for (const f of mine(app)) if (!wanted.has(`vault/${f}`)) rmSync(VAULT_DIR + f)
}

/** Puts more text in an app's front file (The Strip's webcomic pictures), starting one if there is none. */
export async function addToFront(app: string, pass: string, more: FullText) {
  mkdirSync(VAULT_DIR, { recursive: true })
  const path = cache + frontFile(app)
  let front: VaultFront | null = null
  if (existsSync(path)) front = await open<VaultFront>(pass, readFileSync(path)).catch(() => null)
  front ??= { parts: 0, count: 0, text: {} }
  const added = Object.keys(more).filter((id) => !front.text[id]).length
  await write(path, pass, { ...front, count: front.count + added, text: { ...front.text, ...more } })
}

/** No passphrase any more: nothing to publish. */
export function dropVault(app: string) {
  for (const f of mine(app)) rmSync(VAULT_DIR + f)
}

/** The text cache as builds before 2026-12-25 wrote it (JSON, not compressed). Can go once every app has built with the new one. */
export function openOld(pass: string, file: string): unknown {
  const v = JSON.parse(file) as { salt: string; iv: string; data: string }
  const [salt, iv, data] = [v.salt, v.iv, v.data].map((s) => Buffer.from(s, 'base64'))
  const d = createDecipheriv('aes-256-gcm', pbkdf2Sync(pass, salt, 250_000, 32, 'sha256'), iv)
  d.setAuthTag(data.subarray(-16))
  return JSON.parse(Buffer.concat([d.update(data.subarray(0, -16)), d.final()]).toString('utf8'))
}
