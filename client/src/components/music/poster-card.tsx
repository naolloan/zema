'use client'

import Link from 'next/link'
import { useState, useEffect } from 'react'
import { Heart, MessageSquare } from 'lucide-react'
import type { Release } from '@/types'
import { CoverArt } from './cover-art'
import { ArtistCreditLine } from './artist-credit-line'
import { releaseHref } from '@/lib/routes'
import { formatRatingValue } from '@/lib/utils'

interface PosterCardProps {
  release: Release
  eyebrow?: string
  showDetails?: boolean
  aspectRatio?: 'poster' | 'square'
  variant?: 'default' | 'minimal' | 'letterboxd' | 'reviewed'
  onLogClick?: () => void
  onReleaseChange?: (updated: Release) => void
}

function formatCount(num?: number): string {
  if (!num) return '0'
  if (num >= 1000000) return `${(num / 1000000).toFixed(2)}M`
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`
  return num.toString()
}

function formatLetterboxdCount(num?: number): string {
  if (!num) return '0'
  if (num >= 1000000) return `${(num / 1000000).toFixed(2)}m`
  if (num >= 1000) return `${(num / 1000).toFixed(2)}k`
  return num.toString()
}

function formatTooltipTitle(release: Release): string {
  const year = release.releaseDate ? new Date(release.releaseDate).getFullYear() : null
  return `${release.title}${year ? ` (${year})` : ''}`
}

function LetterboxdEyeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 42 24" aria-hidden="true" className={className}>
      <path
        fill="currentColor"
        d="M21 2.1C12 2.1 5.1 7.2 1.5 12c3.6 4.8 10.5 9.9 19.5 9.9S37.5 16.8 41.1 12C37.5 7.2 30 2.1 21 2.1Zm0 16.2a6.3 6.3 0 1 1 0-12.6 6.3 6.3 0 0 1 0 12.6Z"
      />
      <circle cx="21" cy="12" r="3.2" fill="#00e054" />
    </svg>
  )
}

export function PosterCard({
  release,
  eyebrow,
  showDetails = false,
  aspectRatio = 'poster',
  variant = 'default',
}: PosterCardProps) {
  const [localRelease, setLocalRelease] = useState(release)

  useEffect(() => {
    setLocalRelease(release)
  }, [release])

  const aspectClass = aspectRatio === 'poster' ? 'aspect-[2/3]' : 'aspect-square'
  const logCount = localRelease.counts?.logs ?? 0
  const listenerCount = localRelease.counts?.listeners ?? logCount
  const likeCount = localRelease.counts?.likes ?? 0
  const reviewCount = localRelease.counts?.reviews ?? 0
  const averageRating = localRelease.averageRating ?? localRelease.ratingBreakdown?.average ?? null
  const isLetterboxd = variant === 'letterboxd'
  const isReviewed = variant === 'reviewed'

  // ── Reviewed variant (just-reviewed strip) ──────────────────────────────
  if (isReviewed) {
    return (
      <div className="group relative flex flex-col">
        {/* Tooltip: title, year */}
        <div className="pointer-events-none absolute -top-8 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-[4px] bg-[#445566] px-2.5 py-1 text-[11px] font-bold text-[#bbccdd] opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100">
          {formatTooltipTitle(localRelease)}
          <div className="absolute -bottom-1 left-1/2 h-0 w-0 -translate-x-1/2 border-x-4 border-t-4 border-x-transparent border-t-[#445566]" />
        </div>
        <Link
          href={releaseHref(localRelease)}
          className={`relative ${aspectClass} block w-full overflow-hidden rounded-[3px] bg-[#1f2b38] border-[3px] border-transparent transition-colors duration-150 group-hover:border-[#00e054]`}
        >
          <CoverArt title={localRelease.title} artworkUrl={localRelease.artworkUrl} className="h-full w-full object-cover" />
        </Link>
      </div>
    )
  }

  return (
    <div className="group relative flex flex-col">
      <div className="absolute -top-8 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-[4px] bg-[#445566] px-2.5 py-1 text-[11px] font-bold text-[#bbccdd] opacity-0 shadow-xl transition-opacity duration-150 pointer-events-none group-hover:opacity-100">
        {isLetterboxd ? formatTooltipTitle(localRelease) : `${averageRating ? `★ ${formatRatingValue(averageRating)} · ` : ''}${formatCount(logCount)} logs`}
        <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-0 h-0 border-x-4 border-x-transparent border-t-4 border-t-[#445566]" />
      </div>

      <Link
        href={releaseHref(localRelease)}
        className={`relative ${aspectClass} block w-full overflow-hidden rounded-[3px] bg-[#1f2b38] transition-colors duration-150 ${
          isLetterboxd
            ? 'border-[3px] border-transparent group-hover:border-[#00e054]'
            : 'border-2 border-transparent group-hover:border-[#00c030]'
        }`}
      >
        <CoverArt title={localRelease.title} artworkUrl={localRelease.artworkUrl} className="h-full w-full object-cover" />

        {eyebrow ? (
          <div className="absolute left-2 top-2 z-10 rounded bg-[#14181c]/85 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#00c030] backdrop-blur-sm">
            {eyebrow}
          </div>
        ) : null}

        {isLetterboxd ? (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#14181c]/14 opacity-0 transition-opacity duration-150 pointer-events-none group-hover:opacity-100">
            <div
              className="flex h-[72%] w-[74%] flex-col items-center justify-center rounded-[2px] text-center"
              style={{
                background: 'rgba(0, 0, 0, 0.82)',
                boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.035)',
              }}
            >
              <LetterboxdEyeIcon className="mb-1 h-[25px] w-[43px] text-[#00c030] drop-shadow" />
              <span className="font-['Helvetica_Neue',Arial,sans-serif] text-[24px] font-normal leading-none tracking-[-0.045em] text-white drop-shadow">{formatLetterboxdCount(listenerCount)}</span>
              <Heart className="mb-1 mt-[15px] h-9 w-9 text-[#ff8000] fill-current stroke-0 drop-shadow" />
              <span className="font-['Helvetica_Neue',Arial,sans-serif] text-[24px] font-normal leading-none tracking-[-0.045em] text-white drop-shadow">{formatLetterboxdCount(likeCount)}</span>
            </div>
          </div>
        ) : (
          <div className="absolute inset-0 z-20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-150 pointer-events-none p-1.5">
            <div className="w-[88%] h-[90%] flex flex-col items-center justify-center p-2 text-center space-y-2 rounded-[2px]" style={{ background: 'rgba(20,24,29,0.55)' }}>
              <div className="flex flex-col items-center">
                <Heart className="h-6 w-6 text-[#ff8000] fill-current mb-0.5 drop-shadow" />
                <span className="text-base sm:text-lg font-normal tracking-tight text-white drop-shadow">{formatCount(likeCount)}</span>
              </div>

              <div className="flex flex-col items-center pt-1">
                <MessageSquare className="h-6 w-6 text-[#40bcf4] mb-0.5 drop-shadow" />
                <span className="text-base sm:text-lg font-normal tracking-tight text-white drop-shadow">{formatCount(reviewCount)}</span>
              </div>
            </div>
          </div>
        )}
      </Link>

      {/* Details below poster (Optional) */}
      {showDetails ? (
        <div className="mt-2.5 space-y-1">
          <Link href={releaseHref(localRelease)} className="block truncate font-semibold text-white transition hover:text-[#40bcf4]">
            {localRelease.title}
          </Link>
          <ArtistCreditLine credits={localRelease.artistCredits} className="truncate text-xs text-[#89a]" />
        </div>
      ) : null}
    </div>
  )
}
