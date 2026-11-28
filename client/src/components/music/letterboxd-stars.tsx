const STAR_PATH =
  'M6.76.6C6.47-.21 5.5-.18 5.24.6L4.21 4H.92c-.97 0-1.25.92-.47 1.5l2.66 2.04-1 3.16c-.3.96.44 1.53 1.22.94L6 9.62l2.67 2.02c.78.59 1.53.02 1.23-.94l-1-3.16 2.65-2.03c.78-.6.5-1.51-.47-1.51h-3.3z'
const HALF_PATH =
  'M.71 11.99h1.31L11 0H9.7zm1.1-6h1.6V0H2.02L.42 1.07V2.4l1.4-.87zm5.29 6h4.78v-1.16H9.65l.99-.97c.71-.68 1.19-1.2 1.19-2 0-1.09-.75-1.86-2.2-1.86-1.42 0-2.32.79-2.4 2.23h1.45c.09-.73.4-1.04.89-1.04.47 0 .71.28.71.74 0 .52-.39.91-1 1.54l-2.18 2.3z'

interface LetterboxdStarsProps {
  value: number
  color?: string
  className?: string
}

export function LetterboxdStars({ value, color = '#00c030', className }: LetterboxdStarsProps) {
  const fullStars = Math.floor(value)
  const hasHalf = (Math.round(value * 2) % 2) === 1
  const slots = fullStars + (hasHalf ? 1 : 0)
  if (slots === 0) return null

  const svgWidth = slots * 13 - 1
  const ariaLabel = '★'.repeat(fullStars) + (hasHalf ? '½' : '')

  return (
    <span className={`inline-flex items-center ${className || ''}`}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        role="graphics-symbol"
        width={svgWidth}
        height={12}
        viewBox={`0 0 ${svgWidth} 12`}
        aria-label={ariaLabel}
        fill={color}
      >
        <title>{ariaLabel}</title>
        {Array.from({ length: fullStars }).map((_, i) => (
          <path key={i} transform={`translate(${i * 13}, 0)`} fillRule="evenodd" d={STAR_PATH} />
        ))}
        {hasHalf ? <path transform={`translate(${fullStars * 13}, 0)`} d={HALF_PATH} /> : null}
      </svg>
    </span>
  )
}
