// The Byte's mark: eight bits, two rows of four, spelling the letter b (01100010).
export const BITS = (ch: string) => ch.charCodeAt(0).toString(2).padStart(8, '0').split('').map(Number)

export function ByteMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="23" fill="#17132b" />
      {BITS('b').map((on, i) => (
        <rect key={i} x={9.5 + (i % 4) * 7.6} y={on ? (i < 4 ? 12 : 26) : i < 4 ? 16 : 30} width="6.2" height={on ? 10 : 2.6} rx="1.3" fill={on ? '#c4f04d' : '#8d7bf0'} />
      ))}
    </svg>
  )
}
