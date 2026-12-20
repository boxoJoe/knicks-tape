# Knicks Tape

A Knicks fan app: one feed for news, paid outlets, blogs, podcasts, video and
beat writers, plus a live Game Day screen, schedule, roster, East standings and
a graded rumor tracker. Designed for the iPhone Duo (Apple's foldable).

## Run it

```bash
npm install
npm run dev            # local dev server
npm run build:preview  # one self-contained HTML file in preview-dist/
```

## Going to the App Store later

The app is React + TypeScript + Vite with Capacitor already configured, so the
same code becomes a native iOS app:

```bash
npm run build
npx cap add ios        # creates ios/ (an Xcode project) – needs a Mac with Xcode
npm run ios            # build, sync and open Xcode
```

Then set the signing team, app icons and launch screen in Xcode and archive.
Native plugins in use: `@capacitor/preferences` (settings → UserDefaults) and
`@capacitor/haptics`. Push notifications would add `@capacitor/push-notifications`
and back the toggles in Sources & alerts.

## How it fits the iPhone Duo

| State | Width | Layout |
|---|---|---|
| Folded (5.4" outer) | < 600pt | One column, floating tab bar, reader opens full screen |
| Open, portrait (7.6" inner) | 600–799pt | Icon rail + content, reader slides in from the right |
| Open, landscape | ≥ 800pt | Rail + feed + reader side by side |
| Tabletop (half-folded) | any | Game Day splits at the hinge: scoreboard on top, stats below |

Tabletop uses the CSS Viewport Segments API when the OS reports a fold, and a
manual "Tabletop view" button otherwise. Logic lives in `src/lib/posture.ts`.

## Where things live

```
src/data/types.ts       domain model (Story, Source, Game, Player, Rumor…)
src/data/sources.ts     the source registry – add a source by adding a row
src/data/adapters.ts    RSS / Reddit / YouTube readers for live feeds
src/data/repository.ts  the only module screens read from
src/data/sample.ts      sample data used by the preview
src/state.tsx           app state, saved stories, alerts, demo live game
src/lib/                posture (foldable), storage, haptics, time helpers
src/screens/            Today, GameDay, Schedule, Team, Rumors, Media, Sources, Reader
```

## Live feeds

Stories are real. `src/data/feeds.ts` fetches every enabled source in parallel,
caches the result, and refreshes every 5 minutes and whenever the app comes back
to the foreground.

- iOS app: native HTTP via `CapacitorHttp`, so no CORS limits.
- `npm run dev`: a dev-only `/feed-proxy` in `vite.config.ts` (only hosts in the source registry).
- Static preview: shows `src/data/snapshot.json`. Rebuild it with `npm run feeds:snapshot`.

Feed status, tested 2026-12-19:

| Source | Feed | Read in app |
|---|---|---|
| Posting and Toasting | works | full articles |
| Elite Sports NY | works (filtered to Knicks) | full articles |
| New York Post | works | excerpt + link |
| Google News ("New York Knicks", last 2 days) | works, covers SI, Yahoo, Bleacher Report, SNY, Newsday, The Athletic headlines and more | headline + link |
| ESPN, CBS Sports | works (filtered to Knicks) | excerpt + link |
| r/NYKnicks, Daily Knicks, Knicks Wire | wired, not yet tested (host blocked in the build environment) | – |
| Knicks Film School | site returned 502 on test day | – |
| SI, HoopsHype, NY Daily News, The Athletic, Newsday | no public feed / blocks bots | link out only |

### Reader mode

For stories whose feed only has a summary (NY Post, ESPN, CBS), the app opens
the story's page when you tap it, pulls out just the article text with Mozilla
Readability (the engine behind Firefox Reader View, similar to Safari Reader),
and caches it on the device (`src/data/extract.ts`). The preview has this
text pre-loaded. Rules:

- Paywalled outlets (The Athletic, Newsday, NYT, WSJ, Daily News…) are never
  fetched. They open in Safari, where your own subscription logs you in.
- Google News links can't be resolved on the device, so those open in an
  in-app Safari view, which has Safari Reader built in.
- **Before an App Store release:** showing other publishers' full articles
  needs their permission under App Store guideline 5.2.2. For a public release,
  switch reader mode to blogs with full-text feeds, or get licenses.

Still sample: scores, live game, roster stats, standings beyond the Knicks'
record, and the rumor tracker. Swap `useLiveSim()` in `state.tsx` for a scores
API to make Game Day real.

## The beat and Watch (v2)

- **The beat** reads Bluesky's free public API (`src/data/social.ts`, accounts in
  `BLUESKY` in `sources.ts`): beat writers (Edwards, Katz, Bondy, Popper,
  Winfield, Beer, Macri) and fan accounts (KFS, P&T, Knicks Wall, KFTV…).
  Only original posts from the last 10 days. No X (its API is paid).
- **Watch** reads YouTube channel feeds: Knicks, Knicks Fan TV, Knicks Film
  School, SNY and MSG (SNY and MSG filtered to Knicks videos). Descriptions are
  trimmed of sponsor reads, links and timestamps. Thumbnails load in the app
  (the static preview can't load remote images).
- r/NYKnicks: Reddit refuses requests from cloud servers (403); it is expected
  to work from a phone.

## Web app (GitHub Pages)

`.github/workflows/deploy.yml` runs every 20 minutes: it fetches every feed on
GitHub's servers (`npm run build:web`), builds the site and deploys it to
GitHub Pages. The site also serves `data.json`, which the iOS app can use as a
fallback source.

The public site never stores full articles: each story keeps a short excerpt
and a link to the original (`PUBLIC=1` in `scripts/snapshot-feeds.ts`).
Bluesky posts and YouTube videos appear as normal.

On iPhone, open the site in Safari → Share → Add to Home Screen for a
full-screen app with its own icon.

Reddit (optional): create a "script" app at https://www.reddit.com/prefs/apps,
then add `REDDIT_CLIENT_ID` and `REDDIT_CLIENT_SECRET` under the repo's
Settings → Secrets and variables → Actions, and a `REDDIT_USER_AGENT` variable
like `web:knicks-tape:v0.1 (by /u/yourname)`.

## Scores, schedule, standings and stats (real)

`src/data/espn.ts` reads ESPN's public pages (each embeds its data as JSON) for the Knicks' full schedule with results and game leaders, both conferences' standings, Knicks player and team stats (with NBA ranks across all 30 teams), league leaders, tonight's scoreboard, injuries, and box scores with play-by-play.

- `npm run sports:snapshot` writes `src/data/sports.json` (bundled fallback). `build:web` also copies it to `dist/sports.json`, which the web app re-reads every 10 minutes and on pull to refresh.
- Game Day shows a countdown and matchup until 30 minutes before tip, then switches to the live board. During a game it refreshes every 20 seconds: the iOS app reads ESPN's game page directly; the web app reads ESPN's public scoreboard API for score and clock, and the box score from the 20-minute rebuild.
- Rumors are still a hand-built sample.

## NBA scores, no sample data, reader methods (2026-12-20)

- **Scores** (`src/screens/Scores.tsx`, `useScores` in `src/data/sports.ts`): tonight plus the next 7 days. Tonight refreshes every 20 seconds while the page is open (web: ESPN's public scoreboard API; iOS/dev: ESPN's scoreboard page), other days every 10 minutes.
- **No sample data left.** `src/data/sample.ts` is gone. Rumor mill is built from real feed stories and beat-writer posts that mention trades/signings. The non-working Alerts toggles were removed until real push notifications exist.
- **Reader mode** (`src/data/extract.ts`) tries, in order: Readability on the page, the embedded JSON-LD `articleBody`, the AMP page, then the site's WordPress API. In the iOS app this works for every free outlet. On the public website the browser can only read publishers that allow it (CORS): Elite Sports NY and CBS Sports work; NY Post, ESPN and Posting and Toasting stay excerpt + link, and the site never stores full articles.
- Bing News was added as a second aggregator because its links resolve to the publisher's page (Google News links do not), so reader mode can work on those stories in the iOS app.
