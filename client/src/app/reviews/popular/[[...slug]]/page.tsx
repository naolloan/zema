'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { Heart } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { CoverArt } from '@/components/music/cover-art'
import { LetterboxdStars } from '@/components/music/letterboxd-stars'
import { UserAvatar } from '@/components/profile/user-avatar'
import { getPopularMembers, getPopularReviews } from '@/lib/music-api'
import { releaseHref, reviewLikesHref, userHref, userSectionHref } from '@/lib/routes'
import type { Review, User } from '@/types'

type TimeframeOption = 'week' | 'month' | 'year' | 'all'

const TIMEFRAME_MAP: Record<TimeframeOption, { label: string; href: string }> = {
  week: { label: 'This Week', href: '/reviews/popular/this/week' },
  month: { label: 'This Month', href: '/reviews/popular/this/month' },
  year: { label: 'This Year', href: '/reviews/popular/this/year' },
  all: { label: 'All Time', href: '/reviews/popular' },
}

function PopularReviewItem({ review }: { review: Review }) {
  const release = review.release
  const reviewer = review.user
  const year = release.releaseDate ? new Date(release.releaseDate).getUTCFullYear() : null
  const likesCount = review.likesCount ?? 0
  const commentCount = review.comments?.length ?? 0
  const targetReleaseHref = releaseHref(release)
  const reviewerHref = userHref(reviewer)

  const dateStr = new Date(review.createdAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

  return (
    <li className="flex gap-4 border-t border-[#2c3440] py-5 first:border-t-0 first:pt-0">
      <Link
        href={targetReleaseHref}
        className="relative aspect-square h-[88px] w-[88px] shrink-0 self-start overflow-hidden rounded-[3px] border-2 border-transparent bg-[#1f2b38] transition-colors duration-150 hover:border-[#00c030]"
      >
        <CoverArt
          title={release.title}
          artworkUrl={release.artworkUrl}
          className="h-full w-full rounded-none object-cover"
        />
      </Link>

      <div className="min-w-0 flex-1 space-y-[5px]">
        <div className="flex flex-wrap items-baseline gap-x-[7px]">
          <Link
            href={targetReleaseHref}
            className="font-['TiemposTextWeb',_Georgia,_'Times_New_Roman',_serif] text-[21px] font-bold leading-[1.2] text-white transition-colors duration-150 hover:text-[#40bcf4]"
          >
            {release.title}
          </Link>
          {year ? (
            <Link
              href={`/releases/year/${year}`}
              className="text-[16px] font-light text-[#99aabb] transition-colors duration-150 hover:text-[#40bcf4]"
            >
              {year}
            </Link>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-x-[6px] gap-y-1">
          <Link href={reviewerHref} className="shrink-0">
            <UserAvatar user={reviewer} className="h-[22px] w-[22px]" textClassName="text-[10px]" />
          </Link>
          {review.rating ? <LetterboxdStars value={review.rating.value} /> : null}
          {review.reviewerLikedRelease ? (
            <Heart aria-label="Liked" className="h-3.5 w-3.5 fill-[#ff8000] text-[#ff8000]" />
          ) : null}
          <span className="text-[13px] text-[#667788]">
            Listened by{' '}
            <Link href={reviewerHref} className="font-bold text-[#aabbcc] transition-colors duration-150 hover:text-white">
              {reviewer.displayName || reviewer.username}
            </Link>
          </span>
          <span className="text-[13px] text-[#667788]">{dateStr}</span>
          {commentCount > 0 ? (
            <Link href={`/reviews/${review.id}`} className="text-[13px] text-[#667788] hover:text-white">
              · {commentCount} {commentCount === 1 ? 'comment' : 'comments'}
            </Link>
          ) : null}
        </div>

        <p className="mt-[6px] line-clamp-3 font-['TiemposTextWeb',_Georgia,_'Times_New_Roman',_serif] text-[15px] font-normal leading-[24px] text-[#99aabb]">
          {review.content}
        </p>

        <div className="flex items-center gap-4 pt-[4px] text-[12px]">
          {likesCount > 0 ? (
            <Link
              href={reviewLikesHref(reviewer.username, release)}
              className="group inline-flex items-center gap-1 text-[#99aabb] transition-colors duration-150 hover:text-white"
            >
              <Heart className="h-3 w-3 fill-current text-[#99aabb] transition-colors duration-150 group-hover:text-[#ff8000]" aria-hidden="true" />
              <span>
                {likesCount.toLocaleString()} {likesCount === 1 ? 'like' : 'likes'}
              </span>
            </Link>
          ) : (
            <span className="inline-flex items-center gap-1 text-[#667788]">
              <Heart className="h-3 w-3 text-[#667788]" aria-hidden="true" />
              No likes yet
            </span>
          )}
          <Link href={`/reviews/${review.id}`} className="text-[#667788] transition hover:text-[#40bcf4]">
            Read review
          </Link>
        </div>
      </div>
    </li>
  )
}

function SortDropdown({ timeframe, onSelect }: { timeframe: TimeframeOption; onSelect: (tf: TimeframeOption) => void }) {
  const [open, setOpen] = useState(false)
  const timerRef = useRef<NodeJS.Timeout | null>(null)

  const handleTriggerMouseEnter = () => {
    if (timerRef.current) clearTimeout(timerRef.current)
    setOpen(true)
  }

  const handleTriggerMouseLeave = () => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      setOpen(false)
    }, 400)
  }

  const handlePanelMouseEnter = () => {
    if (timerRef.current) clearTimeout(timerRef.current)
    setOpen(true)
  }

  const handlePanelMouseLeave = () => {
    if (timerRef.current) clearTimeout(timerRef.current)
    setOpen(false)
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  return (
    <div className="relative flex items-center gap-[4px]">
      <span className="select-none text-[11px] font-normal text-[#667788]">Sort by</span>

      <div onMouseEnter={handleTriggerMouseEnter} onMouseLeave={handleTriggerMouseLeave} className="inline-block">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="group flex items-center gap-[3px] text-[11px] font-normal uppercase tracking-[0.55px] text-[#99aabb] transition-colors duration-150 hover:text-white"
          aria-haspopup="listbox"
          aria-expanded={open}
        >
          {TIMEFRAME_MAP[timeframe].label}
          <svg
            className="h-[7px] w-[7px] fill-current transition-transform duration-150"
            style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}
            viewBox="0 0 8 5"
            aria-hidden="true"
          >
            <path d="M0 0l4 5 4-5z" />
          </svg>
        </button>

        {open ? (
          <div
            onMouseEnter={handlePanelMouseEnter}
            onMouseLeave={handlePanelMouseLeave}
            className="absolute right-0 top-[-4px] z-50 min-w-[140px] overflow-hidden rounded-[3px] bg-[#8899aa] pb-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_0_15px_rgba(0,0,0,0.5)]"
            role="listbox"
          >
            <div className="flex items-center justify-between border-b border-black/10 bg-[#788898]/90 px-2.5 py-[5px] text-[11px] font-normal uppercase tracking-[0.55px] text-white">
              <span>POPULARITY</span>
              <svg className="h-[7px] w-[7px] rotate-180 fill-current" viewBox="0 0 8 5" aria-hidden="true">
                <path d="M0 0l4 5 4-5z" />
              </svg>
            </div>

            <div className="pt-1">
              {(Object.entries(TIMEFRAME_MAP) as [TimeframeOption, { label: string; href: string }][]).map(([key, { label }]) => {
                const isActive = timeframe === key
                return (
                  <button
                    key={key}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onClick={() => {
                      onSelect(key)
                      setOpen(false)
                    }}
                    className={`relative flex w-full items-center py-[4px] pl-[26px] pr-3 text-left text-[12px] transition-colors duration-100 ${
                      isActive ? 'bg-[#708090] font-medium text-white' : 'text-[#2c3440] hover:bg-[#708090] hover:text-white'
                    }`}
                  >
                    {isActive ? (
                      <span className="absolute left-[8px] top-1/2 flex -translate-y-1/2 items-center justify-center">
                        <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                          <path d="M1 4L3.5 6.5L9 1" stroke="#14ff6c" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </span>
                    ) : null}
                    {label}
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export default function PopularReviewsPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const router = useRouter()

  const slugArray = (params.slug as string[]) || []
  let timeframe: TimeframeOption = 'all'
  if (slugArray.length === 2 && slugArray[0] === 'this') {
    if (slugArray[1] === 'week') timeframe = 'week'
    else if (slugArray[1] === 'month') timeframe = 'month'
    else if (slugArray[1] === 'year') timeframe = 'year'
  }

  const currentPage = Math.max(parseInt(searchParams.get('page') || '1', 10) || 1, 1)

  const [reviews, setReviews] = useState<Review[]>([])
  const [popularMembers, setPopularMembers] = useState<User[]>([])
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadData() {
      setLoading(true)
      const [reviewsRes, membersRes] = await Promise.all([
        getPopularReviews(timeframe, currentPage, 18),
        getPopularMembers(5),
      ])
      setReviews(reviewsRes?.data || [])
      setTotalPages(reviewsRes?.pagination?.totalPages || 1)
      if (membersRes) {
        setPopularMembers(membersRes.data)
      }
      setLoading(false)
    }

    void loadData()
  }, [timeframe, currentPage])

  function handleSortSelect(tf: TimeframeOption) {
    router.push(TIMEFRAME_MAP[tf].href)
  }

  const paginationBase = TIMEFRAME_MAP[timeframe].href

  return (
    <main
      className="min-h-screen text-[#99aabb]"
      style={{
        backgroundColor: '#14181c',
        backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 364px)',
      }}
    >
      <div className="mx-auto max-w-[950px] px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-[50px] md:flex-row md:items-start">
          <div className="min-w-0 flex-1">
            <div className="mb-4 flex items-baseline justify-between border-b border-[#456] pb-[6px]">
              <h1 className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#99aabb]">
                Popular Reviews
              </h1>
              <SortDropdown timeframe={timeframe} onSelect={handleSortSelect} />
            </div>

            {loading ? (
              <div className="flex min-h-[300px] items-center justify-center">
                <BrandLoader className="h-6 w-auto" />
              </div>
            ) : reviews.length > 0 ? (
              <>
                <ul className="m-0 list-none p-0">
                  {reviews.map((review) => (
                    <PopularReviewItem key={review.id} review={review} />
                  ))}
                </ul>

                {totalPages > 1 ? (
                  <div className="mt-6 flex items-center justify-between border-t border-[#2c3440] pt-5">
                    {currentPage > 1 ? (
                      <Link
                        href={`${paginationBase}?page=${currentPage - 1}`}
                        className="rounded-[3px] border border-[#303840] bg-[#283038] px-[15px] py-[9px] text-[12px] font-bold text-[#99aabb] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-colors duration-150 hover:text-white"
                      >
                        Previous
                      </Link>
                    ) : (
                      <span />
                    )}

                    {currentPage < totalPages ? (
                      <Link
                        href={`${paginationBase}?page=${currentPage + 1}`}
                        className="rounded-[3px] border border-[#303840] bg-[#283038] px-[15px] py-[9px] text-[12px] font-bold text-[#99aabb] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-colors duration-150 hover:text-white"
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
              <div className="my-5 rounded-[3px] border border-[#303840] bg-[#283038] py-[16px] text-center">
                <p className="text-[15px] text-[#667788]">No popular reviews found for this timeframe.</p>
              </div>
            )}
          </div>

          <aside className="sticky top-8 hidden w-[230px] shrink-0 self-start md:block">
            <div className="mb-4 flex items-baseline justify-between border-b border-[#456] pb-[6px]">
              <h2 className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#99aabb]">
                Popular Reviewers
              </h2>
              <Link
                href="/members"
                className="text-[11px] font-normal uppercase tracking-[0.08em] text-[#678] transition-colors duration-150 hover:text-[#40bcf4]"
              >
                More
              </Link>
            </div>
            {popularMembers.length > 0 ? (
              <ul className="space-y-3">
                {popularMembers.map((member) => {
                  const reviewCount = member.counts?.reviews ?? 0
                  const logCount = member.counts?.diaryEntries ?? member.counts?.likedReleases ?? 0
                  const memberHref = userHref(member)
                  return (
                    <li key={member.id} className="flex items-center gap-3 border-b border-[#2c3440] pb-[10px]">
                      <Link href={memberHref} className="shrink-0">
                        <UserAvatar user={member} className="h-10 w-10" textClassName="text-[11px]" />
                      </Link>
                      <div className="min-w-0">
                        <Link
                          href={memberHref}
                          className="block truncate text-[15px] font-bold text-white transition-colors duration-150 hover:text-[#40bcf4]"
                        >
                          {member.displayName || member.username}
                        </Link>
                        <p className="text-[12px] text-[#667788]">
                          <Link
                            href={userSectionHref(member, 'diary')}
                            className="text-[#667788] transition-colors duration-150 hover:text-[#99aabb]"
                          >
                            {logCount.toLocaleString()} {logCount === 1 ? 'log' : 'logs'}
                          </Link>
                          <span>, </span>
                          <Link
                            href={userSectionHref(member, 'reviews')}
                            className="text-[#667788] transition-colors duration-150 hover:text-[#99aabb]"
                          >
                            {reviewCount.toLocaleString()} {reviewCount === 1 ? 'review' : 'reviews'}
                          </Link>
                        </p>
                      </div>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="text-[12px] text-[#456]">No reviewers yet.</p>
            )}
          </aside>
        </div>
      </div>
    </main>
  )
}
