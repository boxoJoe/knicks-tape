/** "Fred Katz" -> "FK", for the round badge behind a photo. Skips emoji and symbols, which can't be cut to one letter. */
export const initials = (name: string) => {
  const words = name.split(/\s+/).flatMap((w) => w.match(/[\p{L}\p{N}]/u)?.[0] ?? [])
  return words.slice(0, 2).join('').toUpperCase() || '•'
}
