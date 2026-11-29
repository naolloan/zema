'use client'

import { useEffect, useState } from 'react'
import { getApiAssetFallback } from '@/lib/music-api'
import { BrandMark } from '@/components/brand/brand-logo'
import { cn } from '@/lib/utils'

interface CoverArtProps {
  title: string
  artworkUrl?: string | null
  className?: string
}

export function CoverArt({ title, artworkUrl, className }: CoverArtProps) {
  const [imageError, setImageError] = useState(false)

  useEffect(() => {
    setImageError(false)
  }, [artworkUrl])

  const hasCustomSizing = Boolean(className && /\b(aspect-|h-full)\b/.test(className))

  if (artworkUrl && !imageError) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={artworkUrl}
        alt={`${title} cover art`}
        referrerPolicy="no-referrer"
        onError={() => setImageError(true)}
        className={cn(!hasCustomSizing && 'aspect-square', 'w-full rounded-md object-cover', className)}
      />
    )
  }

  return (
    <div
      className={cn(
        !hasCustomSizing && 'aspect-square',
        'w-full rounded-md bg-white/10 p-px',
        getApiAssetFallback(title),
        className,
      )}
    >
      <div className="flex h-full w-full items-center justify-center rounded-[calc(0.375rem-1px)] bg-[#151a21] text-white/60">
        <BrandMark className="h-12 w-auto opacity-95" />
      </div>
    </div>
  )
}
