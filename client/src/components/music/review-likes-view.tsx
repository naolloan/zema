'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { BrandLoader } from '@/components/brand/brand-logo'
import { CoverArt } from '@/components/music/cover-art'
import { LetterboxdStars } from '@/components/music/letterboxd-stars'
import { UserAvatar } from '@/components/profile/user-avatar'
import {
  getReviewLikesByUserAndRelease,
  getReviewLikesDetails,
  type ReviewLikersData,
} from '@/lib/music-api'
import { releaseHref, reviewLikesHref, userHref, userSectionHref } from '@/lib/routes'

function LetterboxdReviewIcon({ className = 'h-[13px] w-[16px] text-[#657686]' }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="13" viewBox="0 0 16 13" fill="currentColor" className={className} aria-hidden="true">
      <path d="M0,12 L11,12 L11,13 L0,13 L0,12 Z M0,8 L16,8 L16,9 L0,9 L0,8 Z M0,4 L14,4 L14,5 L0,5 L0,4 Z M0,0 L16,0 L16,1 L0,1 L0,0 Z" />
    </svg>
  )
}

function LetterboxdEyeIcon({ className = 'h-[11px] w-[16px] text-[#00c030]' }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="11" viewBox="0 0 16 11" fill="currentColor" className={className} aria-hidden="true">
      <path fillRule="evenodd" d="M8.009 1c4.046 0 7.51 3.873 7.945 4.378l.04.048L16 5.6S12.324 10 7.991 10C3.945 10 .481 6.127.046 5.622L0 5.568V5.4S3.676 1 8.009 1ZM8 2.625a2.875 2.875 0 1 0 0 5.75 2.875 2.875 0 0 0 0-5.75ZM8 4.25a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Z" />
    </svg>
  )
}

function LetterboxdListIcon({ className = 'h-[10px] w-[10px] text-[#40bcf4]' }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 10 10" fill="currentColor" className={className} aria-hidden="true">
      <path fillRule="evenodd" d="M10 .75v2.5a.75.75 0 0 1-.75.75h-2.5A.75.75 0 0 1 6 3.25V.75A.75.75 0 0 1 6.75 0h2.5a.75.75 0 0 1 .75.75ZM6.75 6h2.5a.75.75 0 0 1 .75.75v2.5a.75.75 0 0 1-.75.75h-2.5A.75.75 0 0 1 6 9.25v-2.5A.75.75 0 0 1 6.75 6ZM4 .75v2.5a.75.75 0 0 1-.75.75H.75A.75.75 0 0 1 0 3.25V.75A.75.75 0 0 1 .75 0h2.5A.75.75 0 0 1 4 .75ZM.75 6h2.5a.75.75 0 0 1 .75.75v2.5a.75.75 0 0 1-.75.75H.75A.75.75 0 0 1 0 9.25v-2.5A.75.75 0 0 1 .75 6Z" />
    </svg>
  )
}

function LetterboxdHeartIcon({ className = 'h-[11px] w-[12px] text-[#ff8000]' }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="11" viewBox="0 0 12 11" fill="currentColor" className={className} aria-hidden="true">
      <path fillRule="evenodd" d="M6 2.25S4.51.5 2.99.5C1.46.5 0 1.23 0 3.37c0 1.52 1.5 2.86 1.5 2.86l3.812 3.617a1 1 0 0 0 1.376 0L10.5 6.23S12 4.89 12 3.37C12 1.23 10.54.5 9.01.5 7.49.5 6 2.25 6 2.25Z" />
    </svg>
  )
}

function formatCount(num: number): string {
  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  }
  if (num >= 1_000) {
    return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}K`
  }
  return num.toString()
}

function SidebarActionIcon({
  icon,
  count,
  tooltip,
  href,
}: {
  icon: ReactNode
  count: number | string
  tooltip: string
  href: string
}) {
  return (
    <Link
      href={href}
      className="group relative flex items-center gap-1.5 text-[12px] text-[#667788] transition-colors duration-150 hover:text-[#bbccdd]"
    >
      {icon}
      <span>{typeof count === 'number' ? formatCount(count) : count}</span>
      <div className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
        <div className="relative whitespace-nowrap rounded-[3px] bg-[#445566] px-2.5 py-1 text-[11px] font-bold text-[#bbccdd] shadow-md">
          {tooltip}
          <div className="absolute left-1/2 top-full -translate-x-1/2 border-4 border-transparent border-t-[#445566]" />
        </div>
      </div>
    </Link>
  )
}

interface ReviewLikesViewProps {
  reviewId?: string
  username?: string
  slug?: string
  page?: number
}

export function ReviewLikesView({ reviewId, username, slug, page }: ReviewLikesViewProps) {
  const searchParams = useSearchParams()
  const currentPage = Math.max(page || parseInt(searchParams.get('page') || '1', 10) || 1, 1)

  const [data, setData] = useState<ReviewLikersData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true

    async function loadLikesData() {
      setLoading(true)
      const res = reviewId
        ? await getReviewLikesDetails(reviewId, currentPage, 25)
        : username && slug
          ? await getReviewLikesByUserAndRelease(username, slug, currentPage, 25)
          : null
      if (active) {
        setData(res)
        setLoading(false)
      }
    }

    if (reviewId || (username && slug)) {
      void loadLikesData()
    } else {
      setLoading(false)
    }

    return () => {
      active = false
    }
  }, [reviewId, username, slug, currentPage])

  if (loading) {
    return (
      <main
        className="min-h-screen text-[#99aabb]"
        style={{
          backgroundColor: '#14181c',
          backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 240px)',
        }}
      >
        <div className="mx-auto flex min-h-[400px] max-w-[950px] items-center justify-center px-4 py-8 sm:px-6">
          <BrandLoader className="h-6 w-auto" />
        </div>
      </main>
    )
  }

  if (!data || !data.review) {
    return (
      <main
        className="min-h-screen text-[#99aabb]"
        style={{
          backgroundColor: '#14181c',
          backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 240px)',
        }}
      >
        <div className="mx-auto max-w-[950px] px-4 py-12 text-center sm:px-6">
          <h1 className="text-[20px] font-bold text-white">Review Not Found</h1>
          <p className="mt-2 text-[14px] text-[#667788]">The review you are looking for does not exist or has been removed.</p>
          <Link href="/reviews/popular" className="mt-4 inline-block text-[13px] text-[#40bcf4] hover:underline">
            ← Back to Popular Reviews
          </Link>
        </div>
      </main>
    )
  }

  const { review, likers, pagination } = data
  const year = review.release.releaseDate ? new Date(review.release.releaseDate).getUTCFullYear() : null
  const releaseArtwork = review.release.artworkUrl || (review.release as any).coverArtUrl
  const releaseTargetHref = releaseHref(review.release)
  const reviewerHref = userHref(review.user)
  const baseLikesHref = reviewId
    ? `/reviews/${encodeURIComponent(review.id)}/likes`
    : reviewLikesHref(username || review.user.username, review.release)
  const listenersCount = review.release.counts?.listeners || review.release.counts?.logs || review.release._count?.diaryEntries || 0
  const listsCount = review.release.counts?.lists || review.release._count?.listItems || 0
  const likesCount = review.release.counts?.likes || review.release._count?.likes || 0

  return (
    <main
      className="min-h-screen text-[#99aabb]"
      style={{
        backgroundColor: '#14181c',
        backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 240px)',
      }}
    >
      <div className="mx-auto max-w-[950px] px-4 py-8 pb-16 sm:px-6">
        <div className="flex flex-col gap-[50px] md:flex-row md:items-start">
          <div className="min-w-0 flex-1">
            <div className="mb-4 pb-1">
              <p className="mb-1 text-[13px] font-normal uppercase tracking-[0.975px] text-[#99aabb]">
                Likes for{' '}
                <Link href={reviewerHref} className="text-[#d8e0e8] transition-colors hover:text-[#40bcf4]">
                  {review.user.displayName || review.user.username}
                </Link>
                &rsquo;s review of
              </p>
              <h1 className="flex flex-wrap items-baseline gap-2 font-['TiemposTextWeb',_Georgia,_serif] text-[28px] font-bold leading-tight text-white">
                <Link href={releaseTargetHref} className="text-white transition-colors hover:text-[#40bcf4]">
                  {review.release.title}
                </Link>
                {year ? (
                  <Link
                    href={`/releases/year/${year}`}
                    className="text-[20px] font-normal text-[#99aabb] transition-colors hover:text-[#40bcf4]"
                  >
                    {year}
                  </Link>
                ) : null}
              </h1>
              <Link href={`/reviews/${review.id}`} className="mt-1.5 inline-block text-xs text-[#667788] transition hover:text-[#40bcf4]">
                Read full review →
              </Link>
            </div>

            <div className="flex items-center justify-between border-b border-[#2c3440] border-t border-t-[#456] bg-[#14181c] px-2 py-[6px] text-[11px] font-normal uppercase tracking-[0.975px] text-[#667788]">
              <span>Member</span>
              <div className="flex items-center text-center">
                <span className="w-[90px]">Rating</span>
                <span className="w-[50px]">Like</span>
                <span className="w-[60px]">Review</span>
              </div>
            </div>

            {likers.length > 0 ? (
              <>
                <ul className="m-0 list-none p-0">
                  {likers.map((member) => {
                    const followers = member.counts?.followers ?? 0
                    const following = member.counts?.following ?? 0
                    const memberHref = userHref(member)
                    return (
                      <li
                        key={member.id}
                        className="flex items-center justify-between border-b border-[#2c3440] py-[10px] transition-colors hover:bg-white/[0.015]"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3 pr-4">
                          <Link href={memberHref} className="shrink-0">
                            <UserAvatar user={member} className="h-9 w-9" textClassName="text-[11px]" />
                          </Link>
                          <div className="min-w-0">
                            <Link
                              href={memberHref}
                              className="block truncate text-[15px] font-bold leading-snug text-white transition-colors hover:text-[#40bcf4]"
                            >
                              {member.displayName || member.username}
                            </Link>
                            <p className="text-[12px] text-[#667788]">
                              <Link href={userSectionHref(member, 'followers')} className="transition-colors hover:text-[#bbccdd]">
                                {followers} {followers === 1 ? 'follower' : 'followers'}
                              </Link>
                              {', '}
                              <Link href={userSectionHref(member, 'following')} className="transition-colors hover:text-[#bbccdd]">
                                following {following}
                              </Link>
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center text-center">
                          <div className="flex w-[90px] items-center justify-center">
                            {member.rating ? <LetterboxdStars value={member.rating} /> : null}
                          </div>

                          <div className="flex w-[50px] items-center justify-center">
                            {member.isLikedRelease ? <LetterboxdHeartIcon className="h-[13px] w-[14px] text-[#ff8000]" /> : null}
                          </div>

                          <div className="flex w-[60px] items-center justify-center">
                            {member.hasReview ? (
                              <Link
                                href={userSectionHref(member, 'reviews')}
                                className="group relative flex items-center justify-center p-1 text-[#657686] transition-colors hover:text-[#bbccdd]"
                              >
                                <LetterboxdReviewIcon className="h-[13px] w-[16px]" />
                                <div className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-1.5 -translate-x-1/2 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                                  <div className="relative whitespace-nowrap rounded-[3px] bg-[#445566] px-2 py-0.5 text-[11px] font-bold text-[#bbccdd] shadow-md">
                                    View reviews
                                    <div className="absolute left-1/2 top-full -translate-x-1/2 border-4 border-transparent border-t-[#445566]" />
                                  </div>
                                </div>
                              </Link>
                            ) : null}
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>

                {pagination.totalPages > 1 ? (
                  <div className="mt-5 flex items-center justify-between">
                    {currentPage > 1 ? (
                      <Link
                        href={currentPage - 1 <= 1 ? baseLikesHref : `${baseLikesHref}?page=${currentPage - 1}`}
                        className="rounded-[3px] border border-[#303840] bg-[#283038] px-[15px] py-[9px] text-[12px] font-bold text-[#99aabb] transition-colors hover:text-white"
                      >
                        Previous
                      </Link>
                    ) : (
                      <span />
                    )}

                    {currentPage < pagination.totalPages ? (
                      <Link
                        href={`${baseLikesHref}?page=${currentPage + 1}`}
                        className="rounded-[3px] border border-[#303840] bg-[#283038] px-[15px] py-[9px] text-[12px] font-bold text-[#99aabb] transition-colors hover:text-white"
                      >
                        Next
                      </Link>
                    ) : (
                      <span />
                    )}
                  </div>
                ) : null}
              </>
            ) : (
              <div className="my-5 rounded-[3px] border border-[#303840] bg-[#1f2b38]/60 py-[16px] text-center">
                <p className="text-[14px] text-[#667788]">No likes yet for this review.</p>
              </div>
            )}
          </div>

          <aside className="sticky top-24 hidden w-[230px] shrink-0 self-start md:block">
            <div className="group relative aspect-square w-[230px] overflow-hidden rounded-[3px] border border-[#303840] bg-[#1f2b38]">
              <Link href={releaseTargetHref} className="relative block h-full w-full">
                <CoverArt
                  title={review.release.title}
                  artworkUrl={releaseArtwork}
                  className="h-full w-full rounded-[3px] object-cover"
                />
                <div className="pointer-events-none absolute inset-0 rounded-[3px] shadow-[inset_0_0_0_1px_rgba(221,238,255,0.2)]" />
                <div className="pointer-events-none absolute inset-0 rounded-[3px] border-0 border-[#00e054] transition-all duration-100 group-hover:border-[3px]" />
              </Link>
            </div>

            <div className="mt-3.5 flex items-center justify-center gap-4 text-[12px] text-[#667788]">
              <SidebarActionIcon
                icon={<LetterboxdEyeIcon className="h-[11px] w-[16px] text-[#00c030]" />}
                count={listenersCount}
                tooltip={`Listened by ${formatCount(listenersCount)} members`}
                href={releaseTargetHref}
              />
              <SidebarActionIcon
                icon={<LetterboxdListIcon className="h-[10px] w-[10px] text-[#40bcf4]" />}
                count={listsCount}
                tooltip={`Appears in ${formatCount(listsCount)} lists`}
                href={releaseTargetHref}
              />
              <SidebarActionIcon
                icon={<LetterboxdHeartIcon className="h-[11px] w-[12px] text-[#ff8000]" />}
                count={likesCount}
                tooltip={`Liked by ${formatCount(likesCount)} members`}
                href={releaseTargetHref}
              />
            </div>
          </aside>
        </div>
      </div>
    </main>
  )
}
