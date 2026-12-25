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
Native plugins in use: `@capacitor/preferences` (settings → UserDefaults; the website uses
localStorage directly so a push can't lose them, see `src/lib/storage.ts`) and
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

## Live wire (Knicks Tape)

`src/screens/LiveWire.tsx`: every Knicks story, beat Bluesky post and YouTube video
from the last 48 hours, newest first, under hour headings. Filters: Everything,
Breaking (bursts of coverage, or posts saying breaking / per sources), Stories,
Bluesky, Videos, plus a Source dropdown. Third tab on the phone (Standings moved
to More). On the unfolded front page the side pane leads with the wire in place
of The beat, with Highlights below.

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

Reddit stories were taken out of every app. The only Reddit use left is the
optional game-thread crowd on Game Day (`src/data/crowd-live.ts`, repo variable
`REDDIT_CLIENT_ID`).

## Scores, schedule, standings and stats (real)

`src/data/espn.ts` reads ESPN's public data API (`site.api.espn.com`, JSON, readable from any web page): the Knicks' schedule with results and leaders, both conferences' standings, player and team stats (ranked against all 30 teams), league leaders, the scoreboard for today plus 7 days, and each game's box score, plays, win probability and injuries.

- Every platform (website, iOS app, Node) calls the API directly. `npm run sports:snapshot` writes `src/data/sports.json` as the bundled starting copy; `build:web` also publishes it as `dist/sports.json`, a second source if the API can't be reached from a browser.
- The app refreshes everything every 10 minutes and on pull to refresh; 30-team stats every 6 hours. During a Knicks game the box score refreshes every 20 seconds.
- ESPN's regular web pages (www.espn.com) block GitHub's servers, so they are not used.

## NBA scores, no sample data, reader methods (2026-12-20)

- **Scores** (`src/screens/Scores.tsx`, `useScores` in `src/data/sports.ts`): tonight plus the next 7 days. Tonight refreshes every 20 seconds while the page is open (ESPN's scoreboard API), other days every 10 minutes.
- **No sample data left.** `src/data/sample.ts` is gone. Rumor mill is built from real feed stories and beat-writer posts that mention trades/signings. The non-working Alerts toggles were removed until real push notifications exist.
- **Reader mode** (`src/data/extract.ts`) tries, in order: Readability on the page, the embedded JSON-LD `articleBody`, the AMP page, then the site's WordPress API. In the iOS app this works for every free outlet. On the public website the browser can only read publishers that allow it (CORS): Elite Sports NY and CBS Sports work; NY Post, ESPN and Posting and Toasting stay excerpt + link, and the site never stores full articles.
- Bing News was added as a second aggregator because its links resolve to the publisher's page (Google News links do not), so reader mode can work on those stories in the iOS app.

## Private reader (full text on the website, owner only)

Set an Actions secret `READER_KEY` (a passphrase). The scheduled build then collects full article text as before but writes it only to `full.enc.json`, encrypted with that passphrase (AES-256-GCM, PBKDF2-SHA256, `src/data/vault.ts`). The public site serves ciphertext only. In the app, Sources → Private reader → enter the passphrase once per device; the reader then shows full text. Without the secret, nothing changes.

## UFCTape (second app, same site)

Tap the logo (top right when folded, top left in the side rail when open) for the bing bong and the app switcher. Pick **UFCTape** to turn the whole app into a UFC fan app; the choice is remembered on the device. A direct link also works: `…/knicks-tape/?app=ufc`.

- **Tabs:** Today (MMA news, results, bookings, pull-outs), Fight Night (countdowns, full card, tale of the tape, picks; live results every 20 s), Events (every upcoming card and recent results), The beat (MMA writers on Bluesky), Watch (UFC, ESPN MMA, MMA Fighting, Helwani, Luke Thomas and more), Rankings (official ufc.com rankings with who each fighter faces next), Fighters (search, profiles, recent results), My picks (scored automatically), Rumors, Saved, Sources.
- **Code:** `src/brand.ts` (the two apps), `src/data/ufc-sources.ts` (sources), `src/data/ufc.ts` (ESPN events/cards/fighters + ufc.com rankings parser), `src/data/ufc-state.ts` (live refresh), `src/screens/ufc/`, `scripts/snapshot-ufc.ts`. The theme switches with `<html data-brand="ufc">`.
- **Data on the site:** the same 20-minute GitHub build writes `ufc-data.json` (news, videos, posts; excerpt only), `ufc.json` (events, results, fighter profiles, rankings) and, with `READER_KEY`, `ufc-full.enc.json`. Fight cards and live results also come straight from ESPN in the browser.
- Each UFC step is soft: if a source fails, the build keeps the last good copy and the Knicks side still deploys.

## GolfGrip (third app, same site)

Pick **GolfGrip** from the logo switcher, or link straight to `…/knicks-tape/?app=golf`.

- **Tabs:** Today (golf news with Watch, Results, Tour moves, WDs and Gear filters), Leaderboard (every tour; live boards refresh every 30 s; any event of the season; tap a player for their card; followed players pinned on top), Gear (club and ball news by maker, tour bags, reviews, tester and OEM videos), Watch (where to watch live with direct app links, full rounds and matches, tours and TV, YouTube creators, creator events, gear), Schedule (Big events: majors, Ryder/Presidents/Solheim Cups, Olympics, flagship events, fields with 10+ of the top 50; or any tour, with winners), Rankings (men's OWGR, women's Rolex Rankings, each tour's season race), TGL & WTGL (live scores, standings), My players, The beat (golf writers on Bluesky), Saved, Sources.
- **Tours:** PGA Tour, Korn Ferry, DP World, LIV, LPGA, PGA Tour Champions, TGL, WTGL and Olympic golf, all from ESPN's public API (`site.api.espn.com`, open to any web page).
- **Code:** `src/data/golf-sources.ts` (sources, club makers, Bluesky), `src/data/golf.ts` (ESPN schedules, leaderboards, TGL matches, player cards, world rankings), `src/data/golf-state.ts` (live refresh), `src/screens/golf/`, `src/components/Course.tsx` (art and mark), `scripts/snapshot-golf.ts`. Theme: `<html data-brand="golf">`.
- **Data on the site:** the scheduled build writes `golf-data.json` (news, videos, posts; excerpt only), `golf.json` (schedules, winners, leaderboards, season races, TGL/WTGL, world rankings) and, with `READER_KEY`, `golf-full.enc.json`. Finished events are cached in `.cache/` (GitHub Actions cache) so each is fetched once.
- Each golf step is soft: a failed source keeps the last good copy and the other apps still deploy.

## The Pinstripe (Yankees app, same site)

Pick **The Pinstripe** from the logo switcher, or link straight to `…/knicks-tape/?app=nyy`. Knicks Tape's look moved to the Bronx: navy and white pinstripes, the stadium frieze, the 4 train and ticker tape.

- **Tabs:** Today (Yankees news with Hot stove, Games, Injuries, News, Blogs and Highlights filters; stories open in the same reader as Knicks Tape), Game Day (live: score, inning, count, outs, runners, pitcher vs. batter, the current at-bat pitch by pitch on a strike zone, line score, win probability, play-by-play, box score, refreshed every 10 s; before first pitch: countdown, probable starters, TV, tale of the tape; offseason: key dates and last game's box score; tabletop mode on the foldable), Schedule (season ahead, spring, last season's results month by month, October; tap a game for its box score), Stats (leaders, sortable hitting and pitching tables, roster, player cards with season, career, advanced numbers, latest note and recent games), Hot stove (rumors and reports, every transaction, injured list), Standings (every division and both wild card races), Scores (every MLB game on any day, live), The beat (Yankees writers on Bluesky), Watch, Saved, Sources.
- **Data:** ESPN's public API (`site.api.espn.com`, open to any web page) for schedules, standings, rosters, player stats, transactions, scoreboards and game detail.
- **Code:** `src/data/nyy-sources.ts` (sources, Bluesky), `src/data/nyy.ts` (ESPN parsers), `src/data/nyy-state.ts` (live refresh), `src/screens/nyy/` (screens and `nyy.css`), `src/components/Pinstripe.tsx` (art and mark), `scripts/snapshot-nyy.ts`. Theme: `<html data-brand="nyy">`.
- **Data on the site:** the scheduled build writes `nyy-data.json` (news, videos, posts; excerpt only), `nyy.json` (schedule, standings, roster stats, transactions, last box score) and, with `READER_KEY`, `nyy-full.enc.json`.
- Each Pinstripe step is soft: a failed source keeps the last good copy and the other apps still deploy.

## The Register (news, politics and world affairs, same site)

Tap the logo and pick **The Register**, or open `?app=register`. It reads like
Knicks Tape (same story rows, same reader, same private full-text lock) but is
built to keep up with events, not videos.

- **Briefing**: masthead with the edition time and the minutes until the next
  refresh, a breaking bar, *Most covered now* (stories that 3+ outlets are on),
  desk filters (U.S., World, Congress, White House, Courts, Elections, War &
  security, Economy, Tech & cyber, Testimony, plus five world regions),
  stories per desk and per hour, a conflict watch and live market odds.
- **Live wire**: every story and newsroom Bluesky post, newest first. The
  Bluesky filter shows whole posts with the articles they link to, older posts
  from quiet accounts, and the list of accounts (this replaced a separate beat tab).
- **Congress**: on the floor today, House and Senate roll calls with party
  splits, bills moving (Congress.gov), executive orders and major rules
  (Federal Register), new public laws (GovInfo), C-SPAN links.
- **Hearings**: committee schedule with witnesses and written testimony,
  testimony in the news, published transcripts.
- **Elections**: worldwide calendar with countdowns (Wikipedia), a United
  States calendar (Election Day by rule; primaries, specials and runoffs read
  from Wikipedia's election pages), race odds.
- **World**: map with news heat, State Department travel advisories, M5+
  quakes and disaster alerts; conflict tracker with a 7-day line for each war
  (its share of The Register's own stories, in 6-hour steps); news by region.
- **Signals**: Wikipedia's current events log, Polymarket odds and 24-hour
  moves, USGS earthquakes, NWS severe weather, GDACS disasters, cyber news.

Also on the Briefing: search across every story on file, followed topics
with their own rows (saved on the device), a "since you last looked" bar with
the stories most outlets picked up while you were away, and an economy strip
(daily closes from the Treasury and the St. Louis Fed; BLS, BEA and Federal
Reserve report dates; the optional free repo secret `FRED_API_KEY` reads the
St. Louis Fed through its API). Bills are ranked by how far they have travelled and
linked to their roll calls. A story that four or more outlets publish inside
45 minutes is flagged as breaking. Every version of a breaking story sits
in one row that drops down, and the front page list leaves out whatever Breaking or
*Most covered now* already shows (`frontPage` in `src/data/storytools.ts`).

`scripts/register-post.ts` runs after the feeds are read. It drops sports and
lifestyle items, keeps stories for 40 hours across runs
(`.cache/register-archive.json`, so wires that list only their newest dozen
still build a full day), computes the conflict lines, and splits the stories
into `register-data.json` (the newest 320, loaded first) and
`register-more.json` (the rest, loaded behind the first screen).

Opinion (`src/data/register-opinion.ts`): columns and editorials from the papers'
opinion feeds, kept four days, on their own tab and on the live wire while its
Opinion switch is on. The front page and the desks leave them out.

Sources are in `src/data/register-sources.ts` (wires, public broadcasters,
papers of record, specialist outlets, and the government's own feeds). The
intelligence data is `scripts/snapshot-register.ts` -> `src/data/register.json`
-> `dist/register.json`; parsers live in `src/data/register.ts`.

**Refresh: every 5 minutes.** GitHub's own schedule proved unreliable (a
`*/5` schedule fired about hourly), so `.github/workflows/tick.yml` keeps time:
each run starts a build, waits five minutes and starts the next run of itself,
with a 15-minute schedule as a safety net. The deploy workflow serves (all
apps ride along), and the app re-reads the site's files plus the sources any
device may read directly (USGS, NWS, Federal Register, Polymarket) every 5
minutes and whenever it comes back to the foreground. GitHub sometimes starts
scheduled runs a few minutes late.

Optional: add a free api.data.gov key as the repo secret `CONGRESS_API_KEY`
(Settings > Secrets and variables > Actions) for a fuller hearings list and bill
tracker. Without it the build uses the shared demo key, which is rate limited.

## Currents (the electricity industry, same site)

Open with `?app=currents` or the logo switcher. Built on The Register's story
pipeline (`BRAND=currents` in `snapshot-feeds.ts`, `keep-stories.ts`), plus
`scripts/snapshot-currents.ts`, which writes `src/data/currents.json` every build:

- **Grid**: load, day-ahead and latest load forecasts, hub prices (real-time and
  day-ahead), binding constraints, outages and operator conditions straight from
  each operator's public files: MISO public API, ERCOT dashboards and MIS pages,
  SPP file browser, CAISO Today's Outlook + OASIS, NYISO OASIS and MIS, ISO-NE
  ISO Express. Real-time prices build up a 26-hour line across runs
  (`.cache/currents-last.json`). NRC reactor status, NWS warnings by footprint.
- **FERC**: combined notices of filings (comment dates), rules, proposed rules and
  notices, the Sunshine Act open-meeting agenda and staff attendance notices, all
  from the Federal Register API. Curated dockets live in `DOCKETS` in
  `src/data/currents.ts`; anyone can follow more in the app.
- **Meetings**: PJM's iCalendar, ISO-NE committee calendars, ERCOT/CAISO/SPP
  calendar pages, FERC staff-attendance notices.
- **Planning**: FERC's Order No. 1920 compliance schedule for every region
  (`PLANNING_REGIONS`), with filings and news per region.
- **Brattle**: Google News, Bing and brattle.com news on the Brattle Group.

- **Map** (`src/screens/currents/GridMap.tsx`, loaded on demand): MapLibre GL over
  OpenFreeMap's OpenStreetMap tiles, with Open Infrastructure Map's power layer
  (lines by voltage, substations, plants) and our own layers: footprints from
  `src/data/currents-geo.json` (county-level, built once by
  `scripts/geo/build-currents-geo.py` from NREL ReEDS zones and Census counties),
  hub and zone prices, derated nuclear units, weather warnings. If the tiles
  cannot load the grid layers still draw.
- **Diagnosis** (`src/data/currents-grid.ts`): every operator is scored on the same
  questions (congestion, demand against forecast, reserves, real-time against
  day-ahead price, wind and solar against forecast, supply mix against
  yesterday, nuclear fleet, imports, weather) from fuel mix, forecasts and
  reserves each one publishes. A panel shows only when at least two operators
  can fill it (`sharedBy`), so no region gets a view the others lack.

Optional free repo secret: `GRIDSTATUS_API_KEY` (gridstatus.io, Settings > API) turns on
PJM's five-minute zone and hub prices, day-ahead prices, load and fuel mix. Without it PJM
runs on EIA's public hourly Grid Monitor data and NYISO's price at the PJM border.
`PJM_API_KEY` (PJM Data Miner 2) and `EIA_API_KEY` are still read if set.

## Runs on its own (no Claude needed)

Nothing in the live apps depends on Claude or on this project staying active.

- **Hosting and refresh:** GitHub Pages plus `.github/workflows/deploy.yml`, which rebuilds every 5 minutes on GitHub's servers (`tick.yml` keeps the beat; an hourly schedule is the fallback). Scores and stats are read by the app straight from ESPN's public API.
- **One app loads at a time:** a screen is listed in its app's `src/screens/<app>/index.ts` and taken from `src/apps.ts` in `App.tsx`, not imported there directly, so opening one app doesn't download the others. Stylesheets go in `src/styles.ts`. The website's data files are read with `published()` (`src/data/published.ts`), never imported into the code: otherwise every data refresh would make phones download the code again.
- **Two lines of data steps:** `scripts/build-web.ts` runs Currents' steps beside everyone else's. Within a line they run one after another, because the news apps share Google News, YouTube and ESPN, which refuse bursts.
- **One failure never takes the rest down:** `scripts/build-web.ts` runs each app's data steps on their own, with a time limit. A step that fails, hangs or writes an empty file is undone, and that app keeps the copy the site already shows (`scripts/restore-last.ts` brings it in at the start of every build). Within a step, a feed, channel or Bluesky account that fails keeps its stories from the last copy. Failed steps show as yellow warnings on the run's summary page, not as a red run.
- **Checks before merging:** `.github/workflows/check.yml` type-checks the app and the build scripts and builds the site on every pull request, so a change that would break the build shows up red before it reaches `main`.
- **Staying switched on:** GitHub disables scheduled workflows after 60 days without repository activity. `.github/workflows/keepalive.yml` re-enables every workflow weekly, so the schedule keeps running untouched.
- **Settings that live in the repo:** Pages source = GitHub Actions; optional secrets `READER_KEY`, `CONGRESS_API_KEY`, `FRED_API_KEY`, `GRIDSTATUS_API_KEY`, `EIA_API_KEY`, `PJM_API_KEY`; optional variables `REDDIT_CLIENT_ID`, `YOUTUBE_API_KEY`.
- **If something stops:** open the repo's Actions tab. A red run shows which step failed; "Run workflow" on *Build & deploy web app* forces a rebuild. If a workflow shows as disabled, press Enable.
- **What can age:** feed addresses and ESPN's API can change, and GitHub retires old action versions (`actions/checkout@v4` etc.) every couple of years. Each failure is soft: the site keeps serving its last good data until the workflow is fixed.
- **To change the app without Claude:** `npm ci`, `npm run dev`, edit, push to `main`. The push deploys.

## The Byte (technology news)

Open with `?app=byte` or the logo switcher. The Register's story pipeline (`BRAND=byte` in
`snapshot-feeds.ts`, `keep-stories.ts`) with its own rules, plus `scripts/snapshot-byte.ts`,
which writes `src/data/byte.json`. Run both with `npm run byte:snapshot`.

- **Sources**: `src/data/byte-sources.ts`. An outlet whose own feed refuses the build is read
  through a news search of its site (`backup`).
- **Filter**: `src/data/byte-filter.ts` drops deals, buying guides, puzzle hints and stock tips,
  files stories on desks, and keeps only listed outlets from open news searches.
- **Ranking**: `src/data/byte-quality.ts` (outlet, subject, age, volume, repeated topics).
  Company announcements stay on their own desk.
- **Compute**: weekly rental price per chip from GetDeploying's dataset (CC BY 4.0: keep the
  credit on screen), clouds' list prices from the SkyPilot catalog, token prices from OpenRouter.
  The build keeps one reading a day. H100 indexes from Ornn, Silicon Data and CF Benchmarks are
  not used: their terms don't allow it.
- **Security**: CISA's Known Exploited Vulnerabilities list. **Outages**: 18 public status pages.
  **Discussions**: Hacker News and Lobsters.
- "Read on" links go through Unwall unless the reader has chosen otherwise in Settings
  (`readOn` in `src/brand.ts`). No key is needed; `OPENROUTER_API_KEY` is optional.

## Riptide (tides, same site)

Open with `?app=riptide` or the logo switcher. No feeds, no keys and no server: the
app asks NOAA CO-OPS (`api.tidesandcurrents.noaa.gov`) and the National Weather
Service (`api.weather.gov`) directly, since both allow browsers from any site.

- **Data** (`src/data/riptide.ts`): predictions, gauge readings, current predictions,
  flood levels, the marine forecast grid, sun and moon (`suncalc`). A year of highs and
  lows per station is kept on the device (`rip.t.<id>.cache`), so tides work offline.
- **Refresh** (`src/data/riptide-state.ts`): gauge every 2 minutes (NOAA posts every 6),
  alerts 3, wind 4, forecast 20. Only while the app is in front.
- **Station lists** (`public/riptide/stations.json`, `currents.json`): rebuilt weekly
  by `scripts/snapshot-riptide.ts` during the site build.
- **ZIP codes** (`public/riptide/zips-*.json`): built once by
  `scripts/geo/build-riptide-zips.py`. Locations from GeoNames, CC BY 4.0.
