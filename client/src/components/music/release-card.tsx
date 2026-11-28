'use client'

import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import { Heart, LibraryBig, Radio, Star } from 'lucide-react'
import type { Release } from '@/types'
import { ArtistCreditLine } from './artist-credit-line'
import { PosterCard } from './poster-card'
import { LogModal } from './log-modal'
import { releaseHref } from '@/lib/routes'

interface ReleaseCardProps {
  release: Release
  eyebrow?: string
}

function formatCompactCount(value: number) {
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: value >= 1000 ? 1 : 0,
  }).format(value)
}

function StatPill({
  label,
  value,
  icon,
  href,
}: {
  label: string
  value: string | number
  icon: ReactNode
  href?: string
}) {
  const tooltip = (
    <div className="pointer-events-none absolute bottom-[calc(100%+0.5rem)] left-1/2 z-20 -translate-x-1/2 rounded-full border border-white/10 bg-[#0f141d] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-white opacity-0 shadow-[0_14px_40px_rgba(0,0,0,0.35)] transition group-hover/stat:opacity-100">
      {label}
    </div>
  )
  const content = (
    <>
      <span>{icon}</span>
      <span>{value}</span>
      {tooltip}
    </>
  )

  if (href) {
    return (
      <Link href={href} className="group/stat relative inline-flex items-center gap-1.5 text-white/78 transition hover:text-white">
        {content}
      </Link>
    )
  }

  return <div className="group/stat relative inline-flex items-center gap-1.5 text-white/78">{content}</div>
}

export function ReleaseCard({ release, eyebrow }: ReleaseCardProps) {
  const [localRelease, setLocalRelease] = useState(release)
  const [logModalOpen, setLogModalOpen] = useState(false)

  useEffect(() => {
    setLocalRelease(release)
  }, [release])

  const chartLabel = localRelease.ranking ? `#${localRelease.ranking.rank}` : eyebrow?.startsWith('#') ? eyebrow : null

  return (
    <div className="z-card group relative overflow-visible p-3 transition">
      <div className="space-y-3">
        <PosterCard
          release={localRelease}
          eyebrow={chartLabel || eyebrow}
          showDetails={false}
          onLogClick={() => setLogModalOpen(true)}
          onReleaseChange={setLocalRelease}
        />
        <div className="space-y-2">
          <div>
            <Link href={releaseHref(localRelease)} className="block">
              <h3 className="truncate text-base font-bold text-white transition group-hover:text-[#40bcf4]">{localRelease.title}</h3>
            </Link>
            <ArtistCreditLine credits={localRelease.artistCredits} className="truncate text-xs text-[#89a]" />
          </div>
          <div className="flex items-center justify-between text-xs text-[#678]">
            <span className="font-semibold uppercase tracking-wider text-[#40bcf4]">{localRelease.type}</span>
            {typeof localRelease.averageRating === 'number' ? (
              <span className="inline-flex items-center gap-1 text-white font-semibold">
                <Star className="h-3.5 w-3.5 fill-current text-[#f0b429]" />
                {localRelease.averageRating.toFixed(1)}
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-white/8 pt-2.5 text-xs font-semibold">
            <StatPill label="Logs" value={formatCompactCount(localRelease.counts?.logs || 0)} icon={<Radio className="h-3.5 w-3.5 text-[#00c030]" />} href={`${releaseHref(localRelease)}?panel=logs&view=details`} />
            <StatPill label="Lists" value={formatCompactCount(localRelease.counts?.lists || 0)} icon={<LibraryBig className="h-3.5 w-3.5 text-[#40bcf4]" />} href={`${releaseHref(localRelease)}?panel=lists&view=details`} />
            <StatPill label="Likes" value={formatCompactCount(localRelease.counts?.likes || 0)} icon={<Heart className="h-3.5 w-3.5 fill-current text-[#ff8000]" />} href={`${releaseHref(localRelease)}?panel=likes&view=details`} />
          </div>
        </div>
      </div>
      <LogModal isOpen={logModalOpen} onClose={() => setLogModalOpen(false)} initialRelease={localRelease} />
    </div>
  )
}
