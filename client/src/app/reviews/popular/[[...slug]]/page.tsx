'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams, useRouter, useParams } from 'next/navigation'
import { BrandLoader } from '@/components/brand/brand-logo'
import { UserAvatar } from '@/components/profile/user-avatar'
import { CoverArt } from '@/components/music/cover-art'
import { getPopularReviews, getPopularMembers } from '@/lib/music-api'
import type { Review, User } from '@/types'
import { Heart } from 'lucide-react'

type TimeframeOption = 'week' | 'month' | 'year' | 'all'

const TIMEFRAME_MAP: Record<TimeframeOption, { label: string; href: string }> = {
  week:  { label: 'This Week',  href: '/reviews/popular/this/week' },
  month: { label: 'This Month', href: '/reviews/popular/this/month' },
  year:  { label: 'This Year',  href: '/reviews/popular/this/year' },
  all:   { label: 'All Time',   href: '/reviews/popular' },
}

// ── Letterboxd-exact SVG star rating ─────────────────────────────────────────
const STAR_PATH = 'M6.76.6C6.47-.21 5.5-.18 5.24.6L4.21 4H.92c-.97 0-1.25.92-.47 1.5l2.66 2.04-1 3.16c-.3.96.44 1.53 1.22.94L6 9.62l2.67 2.02c.78.59 1.53.02 1.23-.94l-1-3.16 2.65-2.03c.78-.6.5-1.51-.47-1.51h-3.3z'
const HALF_PATH = 'M.71 11.99h1.31L11 0H9.7zm1.1-6h1.6V0H2.02L.42 1.07V2.4l1.4-.87zm5.29 6h4.78v-1.16H9.65l.99-.97c.71-.68 1.19-1.2 1.19-2 0-1.09-.75-1.86-2.2-1.86-1.42 0-2.32.79-2.4 2.23h1.45c.09-.73.4-1.04.89-1.04.47 0 .71.28.71.74 0 .52-.39.91-1 1.54l-2.18 2.3z'

function StarRating({ value }: { value: number }) {
  const fullStars = Math.floor(value)
  const hasHalf = (Math.round(value * 2) % 2) === 1
  const slots = fullStars + (hasHalf ? 1 : 0)
  if (slots === 0) return null
  const svgWidth = slots * 13 - 1
  const ariaLabel = '★'.repeat(fullStars) + (hasHalf ? '½' : '')
  return (
    <span className="inline-flex items-center">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        role="graphics-symbol"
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

// ── Letterboxd-exact review card ─────────────────────────────────────────────
function ReviewCard({ review }: { review: Review }) {
  const release = review.release
  const user = review.user
  const year = release.releaseDate ? new Date(release.releaseDate).getFullYear() : null
  const likesCount = review.likesCount ?? 0
  const commentCount = review.comments?.length ?? 0

  // Format date like Letterboxd: "22 Aug 2026"
  const dateStr = new Date(review.createdAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

  return (
    <li className="flex gap-4 border-t border-[#2c3440] py-5 first:border-t-0 first:pt-0">
      {/* Poster — 70×105px, 3px green border on hover */}
      <Link
        href={`/releases/${release.id}`}
        className="relative h-[105px] w-[70px] shrink-0 self-start overflow-hidden rounded-[3px] border-[3px] border-transparent bg-[#1f2b38] transition-colors duration-150 hover:border-[#00e054]"
      >
        <CoverArt
          title={release.title}
          artworkUrl={release.artworkUrl}
          className="h-full w-full object-cover"
        />
      </Link>

      {/* Content */}
      <div className="min-w-0 flex-1 space-y-[5px]">
        {/* Title + Year */}
        <div className="flex flex-wrap items-baseline gap-x-[7px]">
          <Link
            href={`/releases/${release.id}`}
            className="font-['TiemposTextWeb',_Georgia,_'Times_New_Roman',_serif] text-[22px] font-bold leading-[1.2] text-white hover:text-[#40bcf4] transition-colors duration-150"
          >
            {release.title}
          </Link>
          {year && (
            <Link
              href={`/releases/year/${year}`}
              className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[17.6px] font-light text-[#99aabb] hover:text-[#40bcf4] transition-colors duration-150"
            >
              {year}
            </Link>
          )}
        </div>

        {/* Reviewer line — Letterboxd exact order: avatar · stars · heart · "Listened by" · username · date · 💬 */}
        <div className="flex flex-wrap items-center gap-x-[6px] gap-y-1">
          <Link href={`/users/${user.id}`} className="shrink-0">
            <UserAvatar user={user} className="h-[24px] w-[24px]" textClassName="text-[10px]" />
          </Link>
          {review.rating && <StarRating value={review.rating.value} />}
          {review.reviewerLikedRelease && (
            <Heart aria-label="Liked" className="h-3.5 w-3.5 fill-[#ff9933] text-[#ff9933]" />
          )}
          <span className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[13px] text-[#667788]">
            Listened by{' '}
            <Link
              href={`/users/${user.id}`}
              className="font-bold text-[#aabbcc] hover:text-white transition-colors duration-150"
            >
              {user.displayName || user.username}
            </Link>
          </span>
          <span className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[13px] text-[#667788]">
            {dateStr}
          </span>
          {commentCount > 0 && (
            <span className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[13px] text-[#667788]">
              {commentCount}
            </span>
          )}
        </div>

        {/* Review excerpt — Letterboxd exact: 15px font-normal leading-[25px] text-[#99aabb] mt-[7.5px] */}
        <p className="mt-[7.5px] font-['TiemposTextWeb',_Georgia,_'Times_New_Roman',_serif] text-[15px] font-normal leading-[25px] text-[#99aabb] line-clamp-3">
          {review.content}
        </p>

        {/* Likes */}
        {likesCount > 0 ? (
          <div className="pt-[4px]">
            <Link
              href={`/${user.username}/release/${release.id}/likes`}
              className="group inline-flex items-center gap-1 font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[13px] text-[#99aabb] transition-colors duration-150 hover:text-white"
            >
              <Heart className="h-3 w-3 fill-current text-[#99aabb] transition-colors duration-150 group-hover:text-white" aria-hidden="true" />
              <span>{likesCount.toLocaleString()} {likesCount === 1 ? 'like' : 'likes'}</span>
            </Link>
          </div>
        ) : (
          <div className="flex items-center gap-1 pt-[4px] font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[13px] text-[#667788]">
            <Heart className="h-3 w-3 text-[#667788]" aria-hidden="true" />
            <span>No likes yet</span>
          </div>
        )}
      </div>
    </li>
  )
}

// ── Hover-activated sort dropdown (Letterboxd exact style & hover mechanics) ──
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
    }, 400) // 400ms buffer so cursor can move into menu smoothly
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
      {/* "Sort by" — plain static text, never interactive */}
      <span className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[11px] font-normal text-[#667788] select-none">
        Sort by
      </span>

      {/* "POPULARITY ↓" — the hover/click trigger */}
      <div
        onMouseEnter={handleTriggerMouseEnter}
        onMouseLeave={handleTriggerMouseLeave}
        className="inline-block"
      >
        <button
          onClick={() => setOpen((v) => !v)}
          className="group flex items-center gap-[3px] font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[11px] font-normal uppercase tracking-[0.55px] text-[#99aabb] transition-colors duration-150 hover:text-white"
          aria-haspopup="listbox"
          aria-expanded={open}
        >
          POPULARITY
          <svg
            className="h-[7px] w-[7px] fill-current transition-transform duration-150"
            style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}
            viewBox="0 0 8 5"
            aria-hidden="true"
          >
            <path d="M0 0l4 5 4-5z" />
          </svg>
        </button>

        {/* Letterboxd Exact Dropdown Menu (.smenu-menu) */}
        {open && (
          <div
            onMouseEnter={handlePanelMouseEnter}
            onMouseLeave={handlePanelMouseLeave}
            className="absolute right-0 top-[-4px] z-50 min-w-[140px] overflow-hidden rounded-[3px] bg-[#8899aa] pb-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_0_15px_rgba(0,0,0,0.5)]"
            role="listbox"
          >
            {/* Selected Header Overlay */}
            <div className="flex items-center justify-between border-b border-black/10 bg-[#788898]/90 px-2.5 py-[5px] font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[11px] font-normal uppercase tracking-[0.55px] text-white">
              <span>POPULARITY</span>
              <svg className="h-[7px] w-[7px] rotate-180 fill-current" viewBox="0 0 8 5" aria-hidden="true">
                <path d="M0 0l4 5 4-5z" />
              </svg>
            </div>

            {/* Menu options */}
            <div className="pt-1">
              {(Object.entries(TIMEFRAME_MAP) as [TimeframeOption, { label: string; href: string }][]).map(([key, { label }]) => {
                const isActive = timeframe === key
                return (
                  <button
                    key={key}
                    role="option"
                    aria-selected={isActive}
                    onClick={() => {
                      onSelect(key)
                      setOpen(false)
                    }}
                    className={`relative flex w-full items-center py-[4px] pl-[26px] pr-3 text-left font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[12px] transition-colors duration-100 ${
                      isActive
                        ? 'bg-[#708090] text-white font-medium'
                        : 'text-[#2c3440] hover:bg-[#708090] hover:text-white'
                    }`}
                  >
                    {isActive && (
                      <span className="absolute left-[8px] top-1/2 -translate-y-1/2 flex items-center justify-center">
                        <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                          <path d="M1 4L3.5 6.5L9 1" stroke="#14ff6c" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </span>
                    )}
                    {label}
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function PopularReviewsPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const router = useRouter()

  // Resolve timeframe from URL slug
  const slugArray = (params.slug as string[]) || []
  let timeframe: TimeframeOption = 'all'
  if (slugArray.length === 2 && slugArray[0] === 'this') {
    if (slugArray[1] === 'week')  timeframe = 'week'
    else if (slugArray[1] === 'month') timeframe = 'month'
    else if (slugArray[1] === 'year')  timeframe = 'year'
  }

  const currentPage = Math.max(parseInt(searchParams.get('page') || '1', 10), 1)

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
    loadData()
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
      <div className="mx-auto max-w-[950px] px-5 py-8">

        {/* ── Letterboxd exact: 2-column layout at the top level ── */}
        {/* Left column has its OWN header row; right sidebar has its OWN header */}
        <div className="flex flex-col gap-[50px] md:flex-row md:items-start">

          {/* ── LEFT: Popular Reviews column ── */}
          <div className="min-w-0 flex-1">
            {/* Header row — only above the left column, NOT spanning the sidebar */}
            <div className="mb-4 flex items-baseline justify-between border-b border-[#456] pb-[6px]">
              <h1 className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[13px] font-normal uppercase tracking-[0.975px] text-[#99aabb]">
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
                    <ReviewCard key={review.id} review={review} />
                  ))}
                </ul>

                {/* ── Letterboxd-exact pagination: Previous left, Next right ── */}
                {totalPages > 1 && (
                  <div className="mt-6 flex items-center justify-between border-t border-[#2c3440] pt-5">
                    {currentPage > 1 ? (
                      <Link
                        href={`${paginationBase}?page=${currentPage - 1}`}
                        className="rounded-[3px] border border-[#303840] bg-[#283038] px-[15px] py-[9px] font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[12px] font-bold text-[#99aabb] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-colors duration-150 hover:text-white"
                      >
                        Previous
                      </Link>
                    ) : (
                      <span />
                    )}

                    {currentPage < totalPages ? (
                      <Link
                        href={`${paginationBase}?page=${currentPage + 1}`}
                        className="rounded-[3px] border border-[#303840] bg-[#283038] px-[15px] py-[9px] font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[12px] font-bold text-[#99aabb] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-colors duration-150 hover:text-white"
                      >
                        Next
                      </Link>
                    ) : (
                      <span />
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="my-5 rounded-[4px] border border-[#303840] bg-[#283038] py-[16px] text-center font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif]">
                <p className="text-[16px] text-[#667788]">No popular reviews found for this timeframe.</p>
              </div>
            )}
          </div>

          {/* ── RIGHT: Popular Reviewers sidebar — has its own independent header ── */}
          <aside className="hidden w-[230px] shrink-0 self-start sticky top-8 md:block">
            <div className="mb-4 flex items-baseline justify-between border-b border-[#456] pb-[6px]">
              <h2 className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[13px] font-normal uppercase tracking-[0.975px] text-[#99aabb]">
                Popular Reviewers
              </h2>
              <Link
                href="/members"
                className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[11px] font-normal uppercase tracking-[0.08em] text-[#678] transition-colors duration-150 hover:text-[#40bcf4]"
              >
                More
              </Link>
            </div>
            {popularMembers.length > 0 ? (
              <ul className="space-y-3">
                {popularMembers.map((member) => {
                  const reviewCount = member.counts?.reviews ?? 0
                  const logCount = member.counts?.diaryEntries ?? member.counts?.likedReleases ?? 0
                  return (
                    <li key={member.id} className="flex items-center gap-3 border-b border-[#2c3440] pb-[10px]">
                      <Link href={`/users/${member.id}`} className="shrink-0">
                        <UserAvatar user={member} className="h-10 w-10" textClassName="text-[11px]" />
                      </Link>
                      <div className="min-w-0">
                        <Link
                          href={`/users/${member.id}`}
                          className="block truncate font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[16px] font-bold text-white transition-colors duration-150 hover:text-[#40bcf4]"
                        >
                          {member.displayName || member.username}
                        </Link>
                        <p className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[12px] text-[#667788]">
                          <Link
                            href={`/users/${member.id}?tab=diary`}
                            className="text-[#667788] hover:text-[#99aabb] transition-colors duration-150"
                          >
                            {logCount.toLocaleString()} {logCount === 1 ? 'log' : 'logs'}
                          </Link>
                          <span>, </span>
                          <Link
                            href={`/users/${member.id}?tab=reviews`}
                            className="text-[#667788] hover:text-[#99aabb] transition-colors duration-150"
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
              <p className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[12px] text-[#456]">
                No reviewers yet.
              </p>
            )}
          </aside>

        </div>
      </div>
    </main>
  )
}
