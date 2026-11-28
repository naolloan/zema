import type { SVGProps } from 'react'
import { cn } from '@/lib/utils'

export type BrandVariant = 'primary' | 'monochrome' | 'small'

interface BrandMarkProps extends SVGProps<SVGSVGElement> {
  withGlow?: boolean
  variant?: BrandVariant
}

function DiscMark({ variant }: { variant: BrandVariant }) {
  const fills = variant === 'monochrome'
    ? ['#4C5663', '#626C78', '#78818B']
    : ['#C86F3D', '#3F805C', '#39728C']
  const noteColor = variant === 'monochrome' ? '#F3F5F7' : '#F7F3E8'

  return (
    <>
      <circle cx="28" cy="32" r="18.5" fill={fills[0]} />
      <circle cx="56" cy="32" r="18.5" fill={fills[1]} />
      <circle cx="84" cy="32" r="18.5" fill={fills[2]} />

      {variant !== 'small' ? (
        <g fill="#081016" fillOpacity="0.24">
          <circle cx="28" cy="32" r="2.1" />
          <circle cx="56" cy="32" r="2.1" />
          <circle cx="84" cy="32" r="2.1" />
        </g>
      ) : null}

      <path
        d="M42 38V20L75 16V34"
        stroke={noteColor}
        strokeWidth="4.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx="37.2" cy="39.3" rx="6.1" ry="4.65" fill={noteColor} transform="rotate(-14 37.2 39.3)" />
      <ellipse cx="70.2" cy="35.3" rx="6.1" ry="4.65" fill={noteColor} transform="rotate(-14 70.2 35.3)" />
    </>
  )
}

export function BrandMark({ className, withGlow = false, variant = 'primary', ...props }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 112 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      {withGlow ? (
        <defs>
          <filter id="brand-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="rgba(15,19,26,0.35)" />
          </filter>
        </defs>
      ) : null}
      <g filter={withGlow ? 'url(#brand-glow)' : undefined}>
        <DiscMark variant={variant} />
      </g>
    </svg>
  )
}

interface BrandLoaderProps {
  className?: string
  label?: string
  withGlow?: boolean
}

export function BrandLoader({ className, label = 'Loading', withGlow = false }: BrandLoaderProps) {
  return (
    <span role="status" aria-label={label} className="inline-flex items-center justify-center">
      <BrandMark
        className={cn('h-5 w-auto animate-pulse', className)}
        withGlow={withGlow}
      />
    </span>
  )
}

interface BrandWordmarkProps {
  className?: string
}

export function BrandWordmark({ className }: BrandWordmarkProps) {
  return (
    <span className={cn('inline-flex items-baseline font-extrabold tracking-[-0.045em]', className)} aria-label="Zema">
      <span>Ze</span><span className="-mx-[0.01em] inline-block translate-y-[0.035em] text-[1.18em] font-extrabold leading-none">ማ</span><span>a</span>
    </span>
  )
}
