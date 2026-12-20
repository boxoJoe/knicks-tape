// Where the "Read on …" button at the bottom of a story sends the reader.
// A setting kept on this device only (off by default), so the public site
// never routes anyone else's taps anywhere new.
//   off      – open the publisher's page, as before
//   shortcut – hand the unwall.app link to the iOS Shortcuts app, which runs the
//              shortcut named SHORTCUT_NAME (one action: Open URLs)
//   unwall   – open the link on unwall.app directly, no shortcut needed
export type ReadOnRoute = 'off' | 'shortcut' | 'unwall'

export const READ_ON_KEY = 'device.readOnRoute'
export const SHORTCUT_NAME = 'Unwall'

/** unwall.app takes the article address after its own, without the https:// part. */
export function unwallUrl(url: string) {
  return `https://unwall.app/${url.replace(/^https?:\/\//i, '')}`
}

/** Runs the Shortcuts app's "Unwall" shortcut with the story's unwall.app link as its input. */
export function shortcutUrl(url: string) {
  return `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT_NAME)}&input=text&text=${encodeURIComponent(url)}`
}

export function routedUrl(url: string, route: ReadOnRoute) {
  if (!/^https?:\/\//i.test(url)) return url
  return route === 'shortcut' ? shortcutUrl(unwallUrl(url)) : route === 'unwall' ? unwallUrl(url) : url
}
