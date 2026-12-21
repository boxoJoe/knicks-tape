// Where the "Read on …" button at the bottom of a story sends the reader.
// A setting kept on this device only (off by default), so the public site
// never routes anyone else's taps anywhere new.
//   off      – open the publisher's page, as before
//   shortcut – hand the unwall.app link to the iOS Shortcuts app, which runs the
//              shortcut named SHORTCUT_NAME (one action: Open URLs)
//   unwall   – open the link on unwall.app directly, no shortcut needed
import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'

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

// Links in Bluesky posts that unwall.app has nothing to do with: social sites and video.
const NOT_ARTICLES = /(^|\.)(bsky\.app|bsky\.social|youtube\.com|youtu\.be|x\.com|twitter\.com|instagram\.com|threads\.net|tiktok\.com|facebook\.com|reddit\.com|twitch\.tv|spotify\.com|apple\.com|nba\.com|nfl\.com|mlb\.com|ufc\.com|pgatour\.com|gofundme\.com)$/i

/** True for a link worth opening through Unwall (an article on a news site or blog). */
export function isArticleLink(url: string) {
  try {
    const u = new URL(url)
    return /^https?:$/.test(u.protocol) && !NOT_ARTICLES.test(u.hostname)
  } catch {
    return false
  }
}

/** Click handler for a routed link: shortcuts:// goes to iOS, everything else to the in-app browser on iPhone. */
export function openRouted(e: { preventDefault: () => void }, url: string, route: ReadOnRoute) {
  // Leaving the page for a shortcuts:// link hands it to iOS, which opens the Shortcuts app
  // (in the iOS app, Capacitor passes non-web links to the system the same way).
  if (route === 'shortcut') {
    e.preventDefault()
    window.location.href = url
    return
  }
  // In the iOS app, open in SFSafariViewController (has Safari Reader + your logins).
  if (Capacitor.isNativePlatform()) {
    e.preventDefault()
    Browser.open({ url, presentationStyle: 'popover' })
  }
}
