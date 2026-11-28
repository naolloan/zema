'use client'

import Link from 'next/link'
import { Heart } from 'lucide-react'
import { CoverArt } from '@/components/music/cover-art'
import { UserAvatar } from '@/components/profile/user-avatar'
import { releaseHref, reviewLikesHref, userHref } from '@/lib/routes'
import { truncateText } from '@/lib/utils'
import type { Review } from '@/types'

interface HomeReviewCardProps {
  review: Review
}

/** Letterboxd-exact star rating: single SVG, star paths at 13px intervals, ½ glyph for half-stars */
function StarRating({ value }: { value: number }) {
  // Letterboxd star path (12px tall, fits in 12×12 viewBox per star slot)
  const STAR_PATH = 'M6.76.6C6.47-.21 5.5-.18 5.24.6L4.21 4H.92c-.97 0-1.25.92-.47 1.5l2.66 2.04-1 3.16c-.3.96.44 1.53 1.22.94L6 9.62l2.67 2.02c.78.59 1.53.02 1.23-.94l-1-3.16 2.65-2.03c.78-.6.5-1.51-.47-1.51h-3.3z'
  // Letterboxd ½ glyph path (same 12px height coordinate space)
  const HALF_PATH = 'M.71 11.99h1.31L11 0H9.7zm1.1-6h1.6V0H2.02L.42 1.07V2.4l1.4-.87zm5.29 6h4.78v-1.16H9.65l.99-.97c.71-.68 1.19-1.2 1.19-2 0-1.09-.75-1.86-2.2-1.86-1.42 0-2.32.79-2.4 2.23h1.45c.09-.73.4-1.04.89-1.04.47 0 .71.28.71.74 0 .52-.39.91-1 1.54l-2.18 2.3z'

  const fullStars = Math.floor(value)
  const hasHalf = (Math.round(value * 2) % 2) === 1  // true for .5 values
  const slots = fullStars + (hasHalf ? 1 : 0)
  if (slots === 0) return null

  // Letterboxd formula: width = slots * 13 - 1
  const svgWidth = slots * 13 - 1
  const ariaLabel = '★'.repeat(fullStars) + (hasHalf ? '½' : '')

  return (
    <span className="inline-symbol inline-rating inline-flex items-center">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        role="graphics-symbol"
        className="glyph -rating"
        width={svgWidth}
        height={12}
        viewBox={`0 0 ${svgWidth} 12`}
        aria-label={ariaLabel}
        fill="#00c030"
      >
        <title>{ariaLabel}</title>
        {Array.from({ length: fullStars }).map((_, i) => (
          <path key={i} transform={`translate(${i * 13}, 0)`} fillRule="evenodd" d={STAR_PATH} />
        ))}
        {hasHalf && (
          <path transform={`translate(${fullStars * 13}, 0)`} d={HALF_PATH} />
        )}
      </svg>
    </span>
  )
}

export function HomeReviewCard({ review }: HomeReviewCardProps) {
  const release = review.release
  const user    = review.user
  const year       = release.releaseDate ? new Date(release.releaseDate).getFullYear() : null
  const likesCount  = review.likesCount ?? 0

  return (
    <article className="flex gap-4 border-b border-white/10 pb-5 pt-4 first:pt-0">

      {/* ── Poster thumbnail — fixed height, never stretches ── */}
      <Link
        href={releaseHref(release)}
        className="relative self-start h-[105px] w-[70px] shrink-0 overflow-hidden rounded-[3px] bg-[#1f2b38] border-[3px] border-transparent transition-colors duration-150 hover:border-[#00e054]"
      >
        <CoverArt
          title={release.title}
          artworkUrl={release.artworkUrl}
          className="h-full w-full object-cover"
        />
      </Link>

      {/* ── Main content ── */}
      <div className="flex flex-1 flex-col justify-start min-w-0 space-y-[5px]">

        {/* Title + year */}
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0">
          <Link
            href={releaseHref(release)}
            className="font-['TiemposTextWeb',_Georgia,_serif] text-[22px] font-bold leading-[1.25] text-white hover:text-[#40bcf4] transition-colors duration-150"
          >
            {release.title}
          </Link>
          {year ? (
            <Link
              href={`/releases/year/${year}`}
              className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[17.6px] font-light text-[#99aabb] hover:text-[#40bcf4] transition-colors duration-150"
            >
              {year}
            </Link>
          ) : null}
        </div>

        {/* Reviewer name · stars · heart */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link href={userHref(user)} className="group/user flex items-center gap-1.5 min-w-0">
            <UserAvatar user={user} className="h-5 w-5 shrink-0" textClassName="text-[9px]" />
            <span className="truncate font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[13px] font-bold text-[#aabcce] transition-colors duration-150 group-hover/user:text-white">
              {user.displayName || user.username}
            </span>
          </Link>

          {review.rating ? <StarRating value={review.rating.value} /> : null}

          {review.reviewerLikedRelease && (
            <Heart aria-label="Liked" className="h-3.5 w-3.5 fill-[#ff9933] text-[#ff9933]" />
          )}
        </div>

        {/* Review excerpt */}
        <p className="font-['TiemposTextWeb',_Georgia,_serif] text-[15px] font-normal leading-[25px] text-[#99aabb] line-clamp-3">
          {truncateText(review.content, 280)}
        </p>

        {/* Likes count */}
        {likesCount > 0 ? (
          <div>
            <Link
              href={reviewLikesHref(user.username, release)}
              className="group inline-flex items-center gap-1 font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[13px] text-[#99aabb] transition-colors duration-150 hover:text-white"
            >
              <Heart className="h-3 w-3 fill-current text-[#99aabb] transition-colors duration-150 group-hover:text-white" aria-hidden="true" />
              <span>{likesCount.toLocaleString()} {likesCount === 1 ? 'like' : 'likes'}</span>
            </Link>
          </div>
        ) : (
          <div className="flex items-center gap-1 text-[13px] text-[#667788]">
            <Heart className="h-3 w-3 text-[#667788]" aria-hidden="true" />
            <span>No likes yet</span>
          </div>
        )}
      </div>
    </article>
  )
}
