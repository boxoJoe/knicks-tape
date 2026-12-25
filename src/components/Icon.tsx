// SF Symbols–style line icons. In a SwiftUI port these map 1:1 to SF Symbols
// (names in comments).
const P: Record<string, string> = {
  today: 'M4 5h16M4 10h16M4 15h10M4 20h7', // newspaper
  game: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 0v18M3 12h18M5.6 5.6c3.2 2.6 3.2 10.2 0 12.8M18.4 5.6c-3.2 2.6-3.2 10.2 0 12.8', // basketball
  schedule: 'M4 6h16v14H4zM4 10h16M9 3v5M15 3v5', // calendar
  team: 'M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm8 1a3 3 0 1 0 0-6M2 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15 14.2c3.3 0 6 2.6 6 5.8', // person.2
  rumor: 'M12 3v2M5.6 5.6l1.4 1.4M3 12h2M19 12h2M17 7l1.4-1.4M8 16a4 4 0 1 1 8 0v3H8z', // flame-ish / bulb
  media: 'M9 7v10l8-5z M3 5h18v14H3z', // play.rectangle
  saved: 'M6 3h12v18l-6-4-6 4z', // bookmark
  sources: 'M4 6h10M4 12h16M4 18h7M17 4v4M20 16v4M11 10v4', // slider.horizontal
  up: 'M6 15l6-6 6 6', // chevron.up
  down: 'M6 9l6 6 6-6', // chevron.down
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.5 15.5 20 20', // magnifyingglass
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  chat: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5', // text.bubble
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  out: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'M15 5l-7 7 7 7',
  tv: 'M3 6h18v12H3zM8 21h8',
  radio: 'M4 9h16v11H4zM7 9l10-5M8 15a1.5 1.5 0 1 0 0-.1M14 13h3M14 16h3',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
  check: 'M5 12l5 5 9-10',
  fold: 'M3 6h8v12H3zM13 6h8v12h-8z',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  flag: 'M6 21V4M6 4h11l-2.5 4L17 12H6', // flag
  club: 'M15 3 8.5 17.5M8.5 17.5c-.6 1.6-2.4 2.5-4 2l-.5-.2M8.5 17.5l3.5 1.5', // golf club
  spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18', // sparkles
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  football: 'M5 19c-2-6 3-13 14-14 1 11-6 16-14 14zM5 19l14-14M10 11l3 3M12 9l3 3M8 13l3 3', // american football
  wire: 'M4 6h4M4 12h4M4 18h4M11 6h9M11 12h9M11 18h6M8 6v12', // list.bullet.indent
  quote: 'M10 7H4v6h6V7zM10 13c0 2.5-1.5 4-4 4.5M20 7h-6v6h6V7zM20 13c0 2.5-1.5 4-4 4.5', // quote.closing
  capitol: 'M3 21h18M5 21V12h14v9M8 12v9M12 12v9M16 12v9M6 12a6 6 0 0 1 12 0M12 6V3', // building.columns
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c2.8 2.6 2.8 15.4 0 18M12 3c-2.8 2.6-2.8 15.4 0 18', // globe
  pulse: 'M3 12h4l2-5 4 10 2-5h6', // waveform.path.ecg
  gavel: 'M13 4l5 5M10 7l5 5M11.5 5.5l-5 5 3 3 5-5M8 12l-5 5 2 2 5-5M12 20h8', // hammer
  ballot: 'M4 10h16v10H4zM8 10V4h8v6M10 7l1.5 1.5L14 6', // checkmark.rectangle
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6v4H9z',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7z', // bolt
  chip: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4', // cpu
  plug: 'M9 3v5M15 3v5M6 8h12v4a6 6 0 0 1-12 0zM12 18v3', // powerplug
  tower: 'M12 3 7 21M12 3l5 18M4 8h16M6 13h12M9.5 13 14 21M14.5 13 10 21', // transmission tower
  route: 'M5 19a2 2 0 1 0 0-.01M19 7a2 2 0 1 0 0-.01M5 17V9a3 3 0 0 1 3-3h4M19 9v6a3 3 0 0 1-3 3h-4', // point.topleft.down.to.point.bottomright
  wave: 'M2 9c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 14c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 19c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2', // water.waves
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z', // mappin
  wind: 'M3 9h11a2.5 2.5 0 1 0-2.5-2.5M3 13h16a2.5 2.5 0 1 1-2.5 2.5M3 17h7a2 2 0 1 1-2 2', // wind
  swirl: 'M4 8h12M13 4.5 16.5 8 13 11.5M20 16H8M11 12.5 7.5 16l3.5 3.5', // arrow.left.arrow.right
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3.5 2', // clock
  briefcase: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16', // briefcase
}

export function Icon({ name, size = 22 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name]} />
    </svg>
  )
}
