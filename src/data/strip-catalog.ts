// The Strip: every daily comic the app knows, and where today's strip lives.
//
// The strips themselves stay on their publishers' sites (GoComics, Comics
// Kingdom, the cartoonists' own sites). The app builds the link to each day's
// strip from the date, so the lineup is ready the moment the date turns over
// and needs no server. Nothing is copied: the public website shows the
// lineup and opens each strip where it is published. Webcomics whose license
// allows it (xkcd, CC BY-NC) show inline; others show their latest title.
//
// GoComics latest strip:  https://www.gocomics.com/<slug>   (today)
// GoComics day page:      https://www.gocomics.com/<slug>/YYYY/MM/DD   (earlier days)
// Comics Kingdom latest:  https://comicskingdom.com/<slug>   (today)
// Comics Kingdom day page: https://comicskingdom.com/<slug>/YYYY-MM-DD
// Comics Kingdom vintage:  https://comicskingdom.com/vintage/<slug> (no dates)
import { zoneDay } from '../lib/dates.ts'

export type Era = 'classic' | 'modern'
export type Home = 'gocomics' | 'ck' | 'ck-vintage' | 'web' | 'paid'

export interface Comic {
  id: string
  name: string
  by: string
  era: Era
  home: Home
  /** Path on the publisher's site (GoComics / Comics Kingdom slug). */
  slug?: string
  /** Own site (webcomics, The Far Side). */
  url?: string
  /** Doesn't post every day: link to its latest strip rather than a dated page. */
  irregular?: boolean
  /** Only runs on these weekdays (0 = Sunday). */
  days?: number[]
  /** One line under the name. */
  note?: string
  /** Panel colour on the card. */
  color: string
}

const R = '#e2231a'
const Y = '#f6c500'
const B = '#1f5fbf'
const G = '#2a9d4b'
const P = '#8a3fb5'
const O = '#f07b16'
const K = '#222222'
const T = '#13a3a8'

const gc = (id: string, name: string, by: string, era: Era, slug: string, color: string, extra: Partial<Comic> = {}): Comic => ({ id, name, by, era, home: 'gocomics', slug, color, ...extra })
const ck = (id: string, name: string, by: string, era: Era, slug: string, color: string, extra: Partial<Comic> = {}): Comic => ({ id, name, by, era, home: 'ck', slug, color, ...extra })
const ckv = (id: string, name: string, by: string, slug: string, color: string, note?: string): Comic => ({ id, name, by, era: 'classic', home: 'ck-vintage', slug, color, note })

export const COMICS: Comic[] = [
  // ---- Classics: the strips that ended (or rerun) and still run every day
  gc('calvin', 'Calvin and Hobbes', 'Bill Watterson', 'classic', 'calvinandhobbes', R, { note: 'The original run, one strip a day' }),
  gc('peanuts', 'Peanuts', 'Charles M. Schulz', 'classic', 'peanuts', Y),
  gc('peanuts-begins', 'Peanuts Begins', 'Charles M. Schulz', 'classic', 'peanuts-begins', Y, { note: 'From the very first strip, 1950' }),
  { id: 'farside', name: 'The Far Side', by: 'Gary Larson', era: 'classic', home: 'web', url: 'https://www.thefarside.com/', color: G, note: 'Daily Dose on Gary Larson’s own site' },
  gc('bloom', 'Bloom County', 'Berkeley Breathed', 'classic', 'bloomcounty', B),
  gc('garfield-classics', 'Garfield Classics', 'Jim Davis', 'classic', 'garfield-classics', O),
  gc('foxtrot-classics', 'FoxTrot Classics', 'Bill Amend', 'classic', 'foxtrotclassics', R),
  gc('getfuzzy', 'Get Fuzzy', 'Darby Conley', 'classic', 'getfuzzy', T),
  gc('boondocks', 'The Boondocks', 'Aaron McGruder', 'classic', 'boondocks', K),
  gc('culdesac', 'Cul de Sac', 'Richard Thompson', 'classic', 'culdesac', G),
  gc('fbofw', 'For Better or For Worse', 'Lynn Johnston', 'classic', 'forbetterorforworse', B),
  gc('doonesbury', 'Doonesbury', 'Garry Trudeau', 'classic', 'doonesbury', R, { note: 'Flashbacks on weekdays, new on Sundays' }),
  gc('bignate-first', 'Big Nate: First Class', 'Lincoln Peirce', 'classic', 'big-nate-first-class', O),
  gc('nancy-classics', 'Nancy Classics', 'Ernie Bushmiller', 'classic', 'nancy-classics', P),
  gc('back-to-bc', 'Back to B.C.', 'Johnny Hart', 'classic', 'back-to-bc', O),
  gc('herman', 'Herman', 'Jim Unger', 'classic', 'herman', T),
  gc('little-nemo', 'Little Nemo', 'Winsor McCay', 'classic', 'little-nemo', P, { note: 'Slumberland, from 1905' }),
  ckv('krazy-kat', 'Krazy Kat', 'George Herriman', 'krazy-kat', R, 'Vintage'),
  ckv('thimble', 'Thimble Theatre', 'E.C. Segar', 'thimble-theater', Y, 'Popeye’s first strip, vintage'),
  ckv('flash-vintage', 'Flash Gordon Vintage', 'Alex Raymond', 'flash-gordon-vintage', B, 'Vintage'),
  ckv('phantom-vintage', 'The Phantom Vintage', 'Lee Falk', 'the-phantom-vintage', P, 'Vintage'),
  ckv('beetle-vintage', 'Beetle Bailey Vintage', 'Mort Walker', 'beetle-bailey-vintage', G, 'Vintage'),
  ckv('little-king', 'The Little King', 'Otto Soglow', 'the-little-king', R, 'Vintage'),

  // ---- Modern: running now, new strips every day
  gc('garfield', 'Garfield', 'Jim Davis', 'modern', 'garfield', O),
  gc('pearls', 'Pearls Before Swine', 'Stephan Pastis', 'modern', 'pearlsbeforeswine', G),
  gc('nonsequitur', 'Non Sequitur', 'Wiley Miller', 'modern', 'nonsequitur', B),
  gc('foxtrot', 'FoxTrot', 'Bill Amend', 'modern', 'foxtrot', R, { days: [0], note: 'New every Sunday' }),
  gc('bignate', 'Big Nate', 'Lincoln Peirce', 'modern', 'bignate', O),
  ck('zits', 'Zits', 'Jerry Scott & Jim Borgman', 'modern', 'zits', R),
  ck('mutts', 'Mutts', 'Patrick McDonnell', 'modern', 'mutts', Y),
  ck('bizarro', 'Bizarro', 'Wayno & Dan Piraro', 'modern', 'bizarro', P),
  ck('rhymes', 'Rhymes with Orange', 'Hilary Price & Rina Piccolo', 'modern', 'rhymes-with-orange', O),
  gc('wallace', 'Wallace the Brave', 'Will Henry', 'modern', 'wallace-the-brave', T),
  gc('phoebe', 'Phoebe and Her Unicorn', 'Dana Simpson', 'modern', 'phoebe-and-her-unicorn', P),
  gc('breakingcat', 'Breaking Cat News', 'Georgia Dunn', 'modern', 'breaking-cat-news', R),
  gc('nancy', 'Nancy', 'Olivia Jaimes', 'modern', 'nancy', P),
  gc('wumo', 'WuMo', 'Wulff & Morgenthaler', 'modern', 'wumo', K),
  gc('lio', 'Lio', 'Mark Tatulli', 'modern', 'lio', K),
  gc('frazz', 'Frazz', 'Jef Mallett', 'modern', 'frazz', B),
  gc('heart', 'Heart of the City', 'Steenz', 'modern', 'heartofthecity', R),
  gc('luann', 'Luann', 'Greg Evans & Karen Evans', 'modern', 'luann', Y),
  gc('overthehedge', 'Over the Hedge', 'T Lewis & Michael Fry', 'modern', 'overthehedge', G),
  gc('pickles', 'Pickles', 'Brian Crane', 'modern', 'pickles', G),
  gc('baldo', 'Baldo', 'Hector Cantú & Carlos Castellanos', 'modern', 'baldo', O),
  gc('arlo', 'Arlo and Janis', 'Jimmy Johnson', 'modern', 'arloandjanis', T),
  gc('agnes', 'Agnes', 'Tony Cochran', 'modern', 'agnes', Y),
  gc('offthemark', 'Off the Mark', 'Mark Parisi', 'modern', 'offthemark', B),
  gc('speedbump', 'Speed Bump', 'Dave Coverly', 'modern', 'speedbump', O),
  gc('argyle', 'The Argyle Sweater', 'Scott Hilburn', 'modern', 'theargylesweater', R),
  gc('strangebrew', 'Strange Brew', 'John Deering', 'modern', 'strangebrew', P),
  gc('duplex', 'The Duplex', 'Glenn McCoy', 'modern', 'duplex', B),
  gc('brewster', 'Brewster Rockit', 'Tim Rickard', 'modern', 'brewsterrockit', K),
  gc('inthebleachers', 'In the Bleachers', 'Steve Moore', 'modern', 'inthebleachers', G, { note: 'Sports' }),
  gc('tank', 'Tank McNamara', 'Bill Hinds', 'modern', 'tankmcnamara', B, { note: 'Sports' }),
  gc('fowl', 'Fowl Language', 'Brian Gordon', 'modern', 'fowl-language', Y, { irregular: true }),
  gc('sarah', 'Sarah’s Scribbles', 'Sarah Andersen', 'modern', 'sarahs-scribbles', K, { irregular: true }),
  gc('pdl', 'Poorly Drawn Lines', 'Reza Farazmand', 'modern', 'poorly-drawn-lines', T, { irregular: true }),
  gc('yeti', 'The Awkward Yeti', 'Nick Seluk', 'modern', 'the-awkward-yeti', R, { irregular: true }),
  gc('tomdancing', 'Tom the Dancing Bug', 'Ruben Bolling', 'modern', 'tomthedancingbug', P, { irregular: true, note: 'Weekly' }),
  gc('bc', 'B.C.', 'Mastroianni & Hart', 'modern', 'bc', O),
  gc('wizardofid', 'The Wizard of Id', 'Parker & Hart', 'modern', 'wizardofid', P),
  gc('andycapp', 'Andy Capp', 'Reg Smythe', 'modern', 'andycapp', K),
  gc('frankernest', 'Frank and Ernest', 'Thaves', 'modern', 'frank-and-ernest', B),
  gc('ziggy', 'Ziggy', 'Tom Wilson', 'modern', 'ziggy', Y),
  gc('roseisrose', 'Rose is Rose', 'Don Wimmer & Pat Brady', 'modern', 'roseisrose', R),
  gc('adam', 'Adam@Home', 'Rob Harrell', 'modern', 'adamathome', G),
  gc('monty', 'Monty', 'Jim Meddick', 'modern', 'monty', T),
  ck('macanudo', 'Macanudo', 'Liniers', 'modern', 'macanudo', T),
  ck('hagar', 'Hägar the Horrible', 'Chris Browne', 'modern', 'hagar-the-horrible', O),
  ck('blondie', 'Blondie', 'Dean Young & John Marshall', 'modern', 'blondie', Y),
  ck('beetle', 'Beetle Bailey', 'Mort Walker’s studio', 'modern', 'beetle-bailey-1', G),
  ck('familycircus', 'The Family Circus', 'Jeff Keane', 'modern', 'family-circus', R),
  ck('hiandlois', 'Hi and Lois', 'Brian & Greg Walker, Eric Reaves', 'modern', 'hi-and-lois', B),
  ck('dennis', 'Dennis the Menace', 'Ketcham’s studio', 'modern', 'dennis-the-menace', R),
  ck('dustin', 'Dustin', 'Steve Kelley & Jeff Parker', 'modern', 'dustin', B),
  ck('betweenfriends', 'Between Friends', 'Sandra Bell-Lundy', 'modern', 'between-friends', P),
  ck('curtis', 'Curtis', 'Ray Billingsley', 'modern', 'curtis', O),
  ck('sallyforth', 'Sally Forth', 'Francesco Marciuliano & Jim Keefe', 'modern', 'sally-forth', T),
  ck('pardon', 'Pardon My Planet', 'Vic Lee', 'modern', 'pardon-my-planet', G),
  ck('sixchix', 'Six Chix', 'Six cartoonists', 'modern', 'six-chix', P),
  ck('edisonlee', 'The Brilliant Mind of Edison Lee', 'John Hambrock', 'modern', 'brilliant-mind-of-edison-lee', B),
  ck('tinkersons', 'Take It From the Tinkersons', 'Bill Bettwy', 'modern', 'take-it-from-the-tinkersons', O),
  ck('shoe', 'Shoe', 'Gary Brookins & Susie MacNelly', 'modern', 'shoe', K),
  ck('crock', 'Crock', 'Bill Rechin & Don Wilder', 'modern', 'crock', Y),
  ck('broomhilda', 'Broom-Hilda', 'Russell Myers', 'modern', 'broomhilda', G),
  ck('snuffy', 'Barney Google and Snuffy Smith', 'John Rose', 'modern', 'barney-google-and-snuffy-smith', O),
  ck('zippy', 'Zippy the Pinhead', 'Bill Griffith', 'modern', 'zippy-the-pinhead', Y),
  ck('popeye', 'Popeye', 'King Features', 'modern', 'popeye', G),
  ck('dicktracy', 'Dick Tracy', 'Joe Staton & Mike Curtis', 'modern', 'dick-tracy', Y),
  ck('marytrail', 'Mark Trail', 'Jules Rivera', 'modern', 'mark-trail', G),
  ck('maryworth', 'Mary Worth', 'Karen Moy & June Brigman', 'modern', 'mary-worth', P),
  ck('rexmorgan', 'Rex Morgan, M.D.', 'Terry Beatty', 'modern', 'rex-morgan-m-d', B),
  ck('judgeparker', 'Judge Parker', 'Francesco Marciuliano & Mike Manley', 'modern', 'judge-parker', K),
  ck('phantom', 'The Phantom', 'Tony DePaul & Mike Manley', 'modern', 'phantom', P),
  ck('flash', 'Flash Gordon', 'Dan Schkade', 'modern', 'flash-gordon', R),
  ck('valiant', 'Prince Valiant', 'Mark Schultz & Thomas Yeates', 'modern', 'prince-valiant', R, { days: [0], note: 'Sunday adventure' }),

  // ---- Webcomics: the cartoonists' own sites (latest strip, pulled once a day)
  { id: 'xkcd', name: 'xkcd', by: 'Randall Munroe', era: 'modern', home: 'web', url: 'https://xkcd.com/', color: K, note: 'Mon, Wed, Fri' },
  { id: 'smbc', name: 'Saturday Morning Breakfast Cereal', by: 'Zach Weinersmith', era: 'modern', home: 'web', url: 'https://www.smbc-comics.com/', color: R },
  { id: 'oatmeal', name: 'The Oatmeal', by: 'Matthew Inman', era: 'modern', home: 'web', url: 'https://theoatmeal.com/', color: O },
  { id: 'qwantz', name: 'Dinosaur Comics', by: 'Ryan North', era: 'modern', home: 'web', url: 'https://www.qwantz.com/', color: G },
  { id: 'qc', name: 'Questionable Content', by: 'Jeph Jacques', era: 'modern', home: 'web', url: 'https://www.questionablecontent.net/', color: B },
  { id: 'newyorker', name: 'The New Yorker Daily Cartoon', by: 'The New Yorker', era: 'modern', home: 'web', url: 'https://www.newyorker.com/cartoons/daily-cartoon', color: K, note: 'One cartoon every weekday' },
  { id: 'wondermark', name: 'Wondermark', by: 'David Malki !', era: 'modern', home: 'web', url: 'https://wondermark.com/', color: O },
  { id: 'catandgirl', name: 'Cat and Girl', by: 'Dorothy Gambrell', era: 'modern', home: 'web', url: 'https://catandgirl.com/', color: K },
  { id: 'loadingartist', name: 'Loading Artist', by: 'Gregor Czaykowski', era: 'modern', home: 'web', url: 'https://loadingartist.com/', color: T },
  { id: 'phd', name: 'PHD Comics', by: 'Jorge Cham', era: 'modern', home: 'web', url: 'https://phdcomics.com/', color: B },
  { id: 'lovenstein', name: 'Mr. Lovenstein', by: 'J.L. Westover', era: 'modern', home: 'web', url: 'https://www.mrlovenstein.com/', color: P },
  { id: 'warandpeas', name: 'War and Peas', by: 'Elizabeth Pich & Jonathan Kunz', era: 'modern', home: 'web', url: 'https://warandpeas.com/', color: G },
  { id: 'buttersafe', name: 'Buttersafe', by: 'Alex Culang & Raynato Castro', era: 'modern', home: 'web', url: 'https://www.buttersafe.com/', color: Y },
  { id: 'savagechickens', name: 'Savage Chickens', by: 'Doug Savage', era: 'modern', home: 'web', url: 'https://www.savagechickens.com/', color: Y, note: 'Drawn on sticky notes' },
  { id: 'monkeyuser', name: 'MonkeyUser', by: 'MonkeyUser', era: 'modern', home: 'web', url: 'https://www.monkeyuser.com/', color: T, note: 'Programmers’ life' },
  { id: 'commitstrip', name: 'CommitStrip', by: 'Thomas & Étienne', era: 'modern', home: 'web', url: 'https://www.commitstrip.com/en/', color: B, note: 'Programmers’ life' },
  { id: 'pbf', name: 'The Perry Bible Fellowship', by: 'Nicholas Gurewitch', era: 'modern', home: 'web', url: 'https://pbfcomics.com/', color: R },
  { id: 'lunarbaboon', name: 'Lunarbaboon', by: 'Chris Grady', era: 'modern', home: 'web', url: 'http://www.lunarbaboon.com/', color: K },
]

/** On the reader's page until they pick their own. */
export const DEFAULT_PAGE = ['calvin', 'peanuts', 'farside', 'bloom', 'garfield', 'pearls', 'zits', 'nonsequitur', 'bizarro', 'foxtrot-classics', 'getfuzzy', 'wallace', 'inthebleachers', 'xkcd']

export const comicById = (id: string) => COMICS.find((c) => c.id === id)

export const HOME_LABEL: Record<Home, string> = { gocomics: 'GoComics', ck: 'Comics Kingdom', 'ck-vintage': 'Comics Kingdom', web: 'Cartoonist’s site', paid: 'Subscription' }

/** The New York date the funnies are printed for, as YYYY-MM-DD. */
export function stripDay(d = new Date()): string {
  return zoneDay('America/New_York', d)
}
export function shiftDay(day: string, by: number): string {
  const [y, m, dd] = day.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, dd + by))
  return t.toISOString().slice(0, 10)
}
export const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay()

export function runsOn(c: Comic, day: string): boolean {
  return !c.days || c.days.includes(weekday(day))
}

/** Where to read this comic's strip for that day. Today (and strips that
 *  skip days) open the comic's own page, which always shows the latest strip;
 *  earlier days open that date's page. */
export function stripUrl(c: Comic, day: string, today?: string): string {
  const [y, m, d] = day.split('-')
  const latest = !today || day >= today || c.irregular || !!c.days
  switch (c.home) {
    case 'gocomics':
      return latest ? `https://www.gocomics.com/${c.slug}` : `https://www.gocomics.com/${c.slug}/${y}/${m}/${d}`
    case 'ck':
      return latest ? `https://comicskingdom.com/${c.slug}` : `https://comicskingdom.com/${c.slug}/${day}`
    case 'ck-vintage':
      return `https://comicskingdom.com/vintage/${c.slug}`
    default:
      return c.url!
  }
}
