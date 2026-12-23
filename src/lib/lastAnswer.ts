/**
 * Remembers a function's last answer, so the parts of a screen that need the same list work
 * it out once between them, and coming back to a screen doesn't work it out again.
 * Worked out afresh when an argument changes, or after a minute: rankings depend on the time.
 * The answer is shared, so callers must copy it before sorting or changing it.
 */
export function lastAnswer<A extends unknown[], R>(fn: (...args: A) => R, keepMs = 60e3): (...args: A) => R {
  let last: { args: A; at: number; answer: R } | null = null
  return (...args) => {
    if (!last || Date.now() - last.at > keepMs || args.some((a, i) => a !== last!.args[i])) last = { args, at: Date.now(), answer: fn(...args) }
    return last.answer
  }
}
