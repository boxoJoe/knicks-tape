// The Strip art. The double meaning: a newspaper comic strip whose panels show
// a downtown strip. Sunday-funnies yellow, inked borders, Ben-Day dots, a
// theater marquee, a diner, a newsstand. Pure SVG, no network.

/** The logo: "THE STRIP" over three inked panels of a downtown street. */
export function StripMark({ size = 40 }: { size?: number }) {
  return (
    <svg className="ts-mark" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <pattern id="ts-dots" width="2.4" height="2.4" patternUnits="userSpaceOnUse">
          <circle cx="1.2" cy="1.2" r="0.55" fill="#ffffff" opacity="0.55" />
        </pattern>
        <pattern id="ts-dots-r" width="2" height="2" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="0.5" fill="#e2231a" opacity="0.5" />
        </pattern>
      </defs>
      <rect x="1" y="1" width="46" height="46" rx="9" fill="#f6c500" stroke="#111" strokeWidth="2" />
      {/* title, lettered */}
      <text x="24" y="11.2" textAnchor="middle" fontFamily="'Chalkboard SE', 'Marker Felt', 'Comic Sans MS', 'Arial Black', sans-serif" fontWeight="900" fontSize="8" textLength="38" lengthAdjust="spacingAndGlyphs" fill="#111">THE STRIP</text>
      {/* panel 1: skyline at dusk, Ben-Day sky */}
      <rect x="4.5" y="14" width="12" height="25" fill="#3d8fe0" stroke="#111" strokeWidth="1.4" />
      <rect x="4.5" y="14" width="12" height="25" fill="url(#ts-dots)" />
      <path d="M5.2 38.3V25h3.6v-3h3v3.6h2.4v-6h1.6v18.7z" fill="#14213d" />
      <path d="M6.3 27h1.2M6.3 30h1.2M6.3 33h1.2M9.9 25.5h1.2M9.9 28.5h1.2M9.9 31.5h1.2M13.3 23h1M13.3 26h1M13.3 29h1" stroke="#ffd84d" strokeWidth="1" />
      {/* panel 2: the marquee */}
      <rect x="18" y="14" width="12" height="25" fill="#1c2452" stroke="#111" strokeWidth="1.4" />
      <rect x="19.6" y="23.5" width="8.8" height="6" rx="0.8" fill="#e2231a" stroke="#111" strokeWidth="0.8" />
      {[20.7, 22.5, 24.3, 26.1, 27.6].map((x) => (
        <circle key={x} cx={x} cy="24.8" r="0.55" fill="#fff6c9" />
      ))}
      {[20.7, 22.5, 24.3, 26.1, 27.6].map((x) => (
        <circle key={`b${x}`} cx={x} cy="28.2" r="0.55" fill="#fff6c9" />
      ))}
      <rect x="22.6" y="15.5" width="2.8" height="8" fill="#f6c500" stroke="#111" strokeWidth="0.7" />
      <path d="M24 16.8v5.4" stroke="#e2231a" strokeWidth="1" strokeDasharray="0.9 0.9" />
      <rect x="20" y="30" width="8" height="8.3" fill="#2d376e" />
      <rect x="22.4" y="32" width="3.2" height="6.3" fill="#ffd84d" />
      {/* panel 3: storefront, striped awning */}
      <rect x="31.5" y="14" width="12" height="25" fill="#fff8e1" stroke="#111" strokeWidth="1.4" />
      <rect x="31.5" y="14" width="12" height="25" fill="url(#ts-dots-r)" opacity="0.5" />
      <circle cx="40" cy="18.8" r="2.4" fill="#f6c500" stroke="#111" strokeWidth="0.6" />
      <rect x="32.6" y="26" width="9.8" height="12.3" fill="#e9dcc0" stroke="#111" strokeWidth="0.6" />
      <path d="M32.2 26.4 33.4 23h8.2l1.2 3.4z" fill="#fff" stroke="#111" strokeWidth="0.6" />
      <path d="M34.1 23v3.4M36.1 23v3.4M38.1 23v3.4M40.1 23v3.4" stroke="#e2231a" strokeWidth="1.1" />
      <rect x="33.6" y="28.5" width="3.4" height="3.4" fill="#7cc4f2" stroke="#111" strokeWidth="0.5" />
      <rect x="38.3" y="29" width="2.9" height="9.3" fill="#1f5fbf" stroke="#111" strokeWidth="0.5" />
      {/* the street */}
      <path d="M4 42.5h40" stroke="#111" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M8 42.5h3M19 42.5h3M30 42.5h3" stroke="#f6c500" strokeWidth="0.9" />
    </svg>
  )
}

const ink = '#111'

/** Masthead: a four-panel strip of a downtown street, morning to marquee lights. */
export function StripArt() {
  return (
    <svg className="ts-art" viewBox="0 0 400 140" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <pattern id="ts-ben" width="5" height="5" patternUnits="userSpaceOnUse">
          <circle cx="2.5" cy="2.5" r="1.1" fill="#ffffff" opacity="0.35" />
        </pattern>
        <pattern id="ts-ben-y" width="5" height="5" patternUnits="userSpaceOnUse">
          <circle cx="2.5" cy="2.5" r="1.2" fill="#e2231a" opacity="0.18" />
        </pattern>
        <pattern id="ts-ben-n" width="4" height="4" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="0.7" fill="#9fb2ff" opacity="0.3" />
        </pattern>
      </defs>
      <rect width="400" height="140" fill="#fff8e1" />

      {/* Panel 1: morning newsstand */}
      <g>
        <rect x="6" y="8" width="92" height="124" fill="#7cc4f2" stroke={ink} strokeWidth="3" />
        <rect x="6" y="8" width="92" height="124" fill="url(#ts-ben)" />
        <circle cx="76" cy="30" r="11" fill="#f6c500" stroke={ink} strokeWidth="2" />
        <path d="M10 130V58h22V46h20v20h14V40h28v90z" fill="#f2e3c4" stroke={ink} strokeWidth="2" />
        {[62, 74, 86, 98, 110].map((y) => (
          <path key={y} d={`M15 ${y}h10M37 ${y}h10M71 ${y}h8M83 ${y}h8`} stroke={ink} strokeWidth="5" opacity="0.75" />
        ))}
        <rect x="18" y="104" width="44" height="26" fill="#2a9d4b" stroke={ink} strokeWidth="2" />
        <rect x="16" y="98" width="48" height="8" fill="#e2231a" stroke={ink} strokeWidth="2" />
        <text x="40" y="104.5" textAnchor="middle" fontFamily="'Arial Black', sans-serif" fontWeight="900" fontSize="6" fill="#fff">NEWS</text>
        <rect x="23" y="110" width="10" height="13" fill="#fff" stroke={ink} strokeWidth="1.2" />
        <rect x="36" y="110" width="10" height="13" fill="#fff" stroke={ink} strokeWidth="1.2" />
        <rect x="49" y="110" width="10" height="13" fill="#f6c500" stroke={ink} strokeWidth="1.2" />
      </g>

      {/* Panel 2: the diner */}
      <g>
        <rect x="104" y="8" width="92" height="124" fill="#f6c500" stroke={ink} strokeWidth="3" />
        <rect x="104" y="8" width="92" height="124" fill="url(#ts-ben-y)" />
        <path d="M108 130V44h36V34h44v96z" fill="#e9f1f7" stroke={ink} strokeWidth="2" />
        {[50, 64].map((y) => (
          <path key={y} d={`M150 ${y}h10M168 ${y}h10`} stroke="#1f5fbf" strokeWidth="7" />
        ))}
        <rect x="110" y="86" width="82" height="44" rx="6" fill="#d7dde2" stroke={ink} strokeWidth="2" />
        <path d="M110 96h82" stroke="#e2231a" strokeWidth="4" />
        <rect x="118" y="102" width="16" height="12" fill="#7cc4f2" stroke={ink} strokeWidth="1.3" />
        <rect x="140" y="102" width="16" height="12" fill="#7cc4f2" stroke={ink} strokeWidth="1.3" />
        <rect x="164" y="100" width="14" height="30" fill="#e2231a" stroke={ink} strokeWidth="1.5" />
        <rect x="124" y="70" width="40" height="14" rx="3" fill="#111" />
        <text x="144" y="81" textAnchor="middle" fontFamily="'Arial Black', sans-serif" fontWeight="900" fontSize="11" fill="#ff5d73">EAT</text>
        <path d="M143 84v2" stroke={ink} strokeWidth="2" />
      </g>

      {/* Panel 3: THE STRIP marquee at night */}
      <g>
        <rect x="202" y="8" width="92" height="124" fill="#1c2452" stroke={ink} strokeWidth="3" />
        <rect x="202" y="8" width="92" height="124" fill="url(#ts-ben-n)" />
        <circle cx="222" cy="26" r="6" fill="#fff6c9" />
        <circle cx="224.5" cy="24.5" r="5" fill="#1c2452" />
        <rect x="206" y="90" width="84" height="40" fill="#2d376e" stroke={ink} strokeWidth="2" />
        <rect x="210" y="64" width="76" height="24" fill="#e2231a" stroke={ink} strokeWidth="2" />
        {Array.from({ length: 13 }, (_, i) => (
          <circle key={i} cx={214 + i * 5.7} cy="67.5" r="1.4" fill="#fff6c9" />
        ))}
        {Array.from({ length: 13 }, (_, i) => (
          <circle key={`b${i}`} cx={214 + i * 5.7} cy="84.5" r="1.4" fill="#fff6c9" />
        ))}
        <text x="248" y="80" textAnchor="middle" fontFamily="'Arial Black', sans-serif" fontWeight="900" fontSize="11" textLength="64" lengthAdjust="spacingAndGlyphs" fill="#fff">THE STRIP</text>
        <rect x="240" y="18" width="16" height="46" fill="#f6c500" stroke={ink} strokeWidth="2" />
        {['F', 'U', 'N', 'N', 'Y'].map((ch, i) => (
          <text key={i} x="248" y={28 + i * 8.2} textAnchor="middle" fontFamily="'Arial Black', sans-serif" fontWeight="900" fontSize="7.5" fill="#e2231a">{ch}</text>
        ))}
        <rect x="238" y="100" width="20" height="30" fill="#ffd84d" stroke={ink} strokeWidth="1.5" />
        <rect x="212" y="100" width="18" height="20" fill="#fff6c9" stroke={ink} strokeWidth="1.3" />
        <rect x="266" y="100" width="18" height="20" fill="#fff6c9" stroke={ink} strokeWidth="1.3" />
      </g>

      {/* Panel 4: brownstones and a barber pole, with a speech balloon */}
      <g>
        <rect x="300" y="8" width="94" height="124" fill="#fff8e1" stroke={ink} strokeWidth="3" />
        <rect x="300" y="8" width="94" height="124" fill="url(#ts-ben-y)" />
        <path d="M304 130V60h40v70zM346 130V52h44v78z" fill="#b5532f" stroke={ink} strokeWidth="2" />
        {[68, 84, 100].map((y) => (
          <path key={y} d={`M311 ${y}h9M328 ${y}h9M353 ${y}h10M372 ${y}h10`} stroke="#fff6c9" strokeWidth="8" />
        ))}
        <path d="M316 130v-14h16v14M360 130v-14h16v14" fill="#111" />
        <rect x="336" y="104" width="7" height="22" rx="3" fill="#fff" stroke={ink} strokeWidth="1.4" />
        <path d="M336 108l7 4M336 114l7 4M336 120l7 4" stroke="#e2231a" strokeWidth="2" />
        <path d="M309 20h76a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6h-44l-10 9 2-9h-24a6 6 0 0 1-6-6V26a6 6 0 0 1 6-6z" fill="#fff" stroke={ink} strokeWidth="2" />
        <text x="347" y="37.5" textAnchor="middle" fontFamily="'Chalkboard SE', 'Comic Sans MS', sans-serif" fontWeight="700" fontSize="10.5" fill={ink}>Funnies are in!</text>
      </g>
    </svg>
  )
}
