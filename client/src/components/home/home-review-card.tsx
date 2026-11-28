'use client'

import Link from 'next/link'
import { Heart } from 'lucide-react'
import { CoverArt } from '@/components/music/cover-art'
import { LetterboxdStars } from '@/components/music/letterboxd-stars'
import { UserAvatar } from '@/components/profile/user-avatar'
import { releaseHref, reviewLikesHref, userHref } from '@/lib/routes'
import { truncateText } from '@/lib/utils'
import type { Review } from '@/types'

interface HomeReviewCardProps {
  review: Review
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

          {review.rating ? <LetterboxdStars value={review.rating.value} /> : null}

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
