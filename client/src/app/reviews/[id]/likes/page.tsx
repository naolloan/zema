'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useSearchParams } from 'next/navigation'
import { BrandLoader } from '@/components/brand/brand-logo'
import { UserAvatar } from '@/components/profile/user-avatar'
import { CoverArt } from '@/components/music/cover-art'
import { getReviewLikesDetails, type ReviewLikersData } from '@/lib/music-api'

// ── Letterboxd-exact SVG star rating ─────────────────────────────────────────
const STAR_PATH =
  'M6.76.6C6.47-.21 5.5-.18 5.24.6L4.21 4H.92c-.97 0-1.25.92-.47 1.5l2.66 2.04-1 3.16c-.3.96.44 1.53 1.22.94L6 9.62l2.67 2.02c.78.59 1.53.02 1.23-.94l-1-3.16 2.65-2.03c.78-.6.5-1.51-.47-1.51h-3.3z'
const HALF_PATH =
  'M.71 11.99h1.31L11 0H9.7zm1.1-6h1.6V0H2.02L.42 1.07V2.4l1.4-.87zm5.29 6h4.78v-1.16H9.65l.99-.97c.71-.68 1.19-1.2 1.19-2 0-1.09-.75-1.86-2.2-1.86-1.42 0-2.32.79-2.4 2.23h1.45c.09-.73.4-1.04.89-1.04.47 0 .71.28.71.74 0 .52-.39.91-1 1.54l-2.18 2.3z'

function StarRating({ value }: { value: number }) {
  const fullStars = Math.floor(value)
  const hasHalf = Math.round(value * 2) % 2 === 1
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
        {hasHalf && <path transform={`translate(${fullStars * 13}, 0)`} d={HALF_PATH} />}
      </svg>
    </span>
  )
}

// ── Authentic Letterboxd Review (4 horizontal lines) Icon ───────────────────
function LetterboxdReviewIcon({ className = 'w-[16px] h-[13px] text-[#657686]' }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="13" viewBox="0 0 16 13" fill="currentColor" className={className} aria-hidden="true">
      <path d="M0,12 L11,12 L11,13 L0,13 L0,12 Z M0,8 L16,8 L16,9 L0,9 L0,8 Z M0,4 L14,4 L14,5 L0,5 L0,4 Z M0,0 L16,0 L16,1 L0,1 L0,0 Z" />
    </svg>
  )
}

// ── Authentic Letterboxd Sidebar Icons ───────────────────────────────────────
function LetterboxdEyeIcon({ className = 'w-[16px] h-[11px] text-[#00c030]' }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="11" viewBox="0 0 16 11" fill="currentColor" className={className} aria-hidden="true">
      <path fillRule="evenodd" d="M8.009 1c4.046 0 7.51 3.873 7.945 4.378l.04.048L16 5.6S12.324 10 7.991 10C3.945 10 .481 6.127.046 5.622L0 5.568V5.4S3.676 1 8.009 1ZM8 2.625a2.875 2.875 0 1 0 0 5.75 2.875 2.875 0 0 0 0-5.75ZM8 4.25a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Z" />
    </svg>
  )
}

function LetterboxdListIcon({ className = 'w-[10px] h-[10px] text-[#40bcf4]' }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 10 10" fill="currentColor" className={className} aria-hidden="true">
      <path fillRule="evenodd" d="M10 .75v2.5a.75.75 0 0 1-.75.75h-2.5A.75.75 0 0 1 6 3.25V.75A.75.75 0 0 1 6.75 0h2.5a.75.75 0 0 1 .75.75ZM6.75 6h2.5a.75.75 0 0 1 .75.75v2.5a.75.75 0 0 1-.75.75h-2.5A.75.75 0 0 1 6 9.25v-2.5A.75.75 0 0 1 6.75 6ZM4 .75v2.5a.75.75 0 0 1-.75.75H.75A.75.75 0 0 1 0 3.25V.75A.75.75 0 0 1 .75 0h2.5A.75.75 0 0 1 4 .75ZM.75 6h2.5a.75.75 0 0 1 .75.75v2.5a.75.75 0 0 1-.75.75H.75A.75.75 0 0 1 0 9.25v-2.5A.75.75 0 0 1 .75 6Z" />
    </svg>
  )
}

function LetterboxdHeartIcon({ className = 'w-[12px] h-[11px] text-[#ff9933]' }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="11" viewBox="0 0 12 11" fill="currentColor" className={className} aria-hidden="true">
      <path fillRule="evenodd" d="M6 2.25S4.51.5 2.99.5C1.46.5 0 1.23 0 3.37c0 1.52 1.5 2.86 1.5 2.86l3.812 3.617a1 1 0 0 0 1.376 0L10.5 6.23S12 4.89 12 3.37C12 1.23 10.54.5 9.01.5 7.49.5 6 2.25 6 2.25Z" />
    </svg>
  )
}

function formatCount(num: number): string {
  if (num >= 1_000_000) {
    return (num / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M'
  }
  if (num >= 1_000) {
    return (num / 1_000).toFixed(1).replace(/\.0$/, '') + 'K'
  }
  return num.toString()
}

// ── Action Icon with Top Tooltip ─────────────────────────────────────────────
function SidebarActionIcon({
  icon,
  count,
  tooltip,
  href,
}: {
  icon: React.ReactNode
  count: number | string
  tooltip: string
  href: string
}) {
  return (
    <Link
      href={href}
      className="group relative flex items-center gap-1.5 font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[12px] text-[#667788] transition-colors duration-150 hover:text-[#bbccdd]"
    >
      {icon}
      <span>{typeof count === 'number' ? formatCount(count) : count}</span>

      {/* Top Tooltip */}
      <div className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 opacity-0 transition-opacity duration-150 group-hover:opacity-100 z-50">
        <div className="relative rounded bg-[#445566] px-2.5 py-1 text-[11px] font-bold text-[#bbccdd] shadow-md whitespace-nowrap font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif]">
          {tooltip}
          <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#445566]" />
        </div>
      </div>
    </Link>
  )
}

export default function ReviewLikesPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const reviewId = params.id as string
  const currentPage = Math.max(parseInt(searchParams.get('page') || '1', 10), 1)

  const [data, setData] = useState<ReviewLikersData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadLikesData() {
      setLoading(true)
      const res = await getReviewLikesDetails(reviewId, currentPage, 25)
      setData(res)
      setLoading(false)
    }
    if (reviewId) {
      loadLikesData()
    }
  }, [reviewId, currentPage])

  if (loading) {
    return (
      <main
        className="min-h-screen text-[#99aabb]"
        style={{
          backgroundColor: '#14181c',
          backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 364px)',
        }}
      >
        <div className="mx-auto flex min-h-[400px] max-w-[950px] items-center justify-center px-5 py-8">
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
          backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 364px)',
        }}
      >
        <div className="mx-auto max-w-[950px] px-5 py-12 text-center">
          <h1 className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[20px] font-bold text-white">
            Review Not Found
          </h1>
          <p className="mt-2 text-[14px] text-[#667788]">The review you are looking for does not exist or has been removed.</p>
          <Link
            href="/reviews/popular"
            className="mt-4 inline-block text-[13px] text-[#40bcf4] hover:underline"
          >
            ← Back to Popular Reviews
          </Link>
        </div>
      </main>
    )
  }

  const { review, likers, pagination } = data
  const year = review.release.releaseDate ? new Date(review.release.releaseDate).getFullYear() : null
  const releaseArtwork = review.release.artworkUrl || (review.release as any).coverArtUrl

  return (
    <main
      className="min-h-screen text-[#99aabb]"
      style={{
        backgroundColor: '#14181c',
        backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 364px)',
      }}
    >
      <div className="mx-auto max-w-[950px] px-5 py-8">

        {/* ── Letterboxd 2-column layout ── */}
        <div className="flex flex-col gap-[50px] md:flex-row md:items-start">

          {/* ── LEFT: Main Likers Table Column (670px width) ── */}
          <div className="w-full max-w-[670px] shrink-0 min-w-0">

            {/* Header section: LIKES FOR [USER]'S REVIEW OF / [RELEASE TITLE] [YEAR] (No line below header) */}
            <div className="mb-4 pb-1">
              <p className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[13px] font-normal uppercase tracking-[0.975px] text-[#99aabb] mb-1">
                Likes for{' '}
                <Link
                  href={`/users/${review.user.id}`}
                  className="text-[#99aabb] hover:text-[#40bcf4] transition-colors duration-150"
                >
                  {review.user.displayName || review.user.username}
                </Link>
                ’s review of
              </p>
              <h1 className="flex flex-wrap items-baseline gap-2 font-['TiemposTextWeb',_Georgia,_serif] text-[28px] font-bold text-white leading-tight">
                <Link
                  href={`/releases/${review.release.id}`}
                  className="text-white hover:text-[#40bcf4] transition-colors duration-150"
                >
                  {review.release.title}
                </Link>
                {year && (
                  <Link
                    href={`/releases/year/${year}`}
                    className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[22px] font-normal text-[#99aabb] hover:text-[#40bcf4] transition-colors duration-150"
                  >
                    {year}
                  </Link>
                )}
              </h1>
            </div>

            {/* Table Header Bar */}
            <div className="flex items-center justify-between bg-[#14181c] border-t border-t-[#445566] border-b border-b-[#2c3440] px-2 py-[5px] text-[11px] font-normal uppercase tracking-[0.975px] text-[#445566] font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] leading-tight">
              <span className="font-normal text-[#445566]">Name</span>
              <div className="flex items-center text-center font-normal">
                <span className="w-[90px] text-center font-normal text-[#445566]">Rating</span>
                <span className="w-[50px] text-center font-normal text-[#445566]">Like</span>
                <span className="w-[60px] text-center font-normal text-[#445566]">Review</span>
              </div>
            </div>

            {/* Likers List */}
            {likers.length > 0 ? (
              <>
                <ul className="m-0 p-0 list-none">
                  {likers.map((member) => {
                    const followers = member.counts?.followers ?? 0
                    const following = member.counts?.following ?? 0
                    return (
                      <li
                        key={member.id}
                        className="flex items-center justify-between border-b border-[#2c3440] py-[10px] hover:bg-white/[0.015] transition-colors duration-150"
                      >
                        {/* Left: Avatar + Name + Followers/Following Links */}
                        <div className="flex items-center gap-3 min-w-0 flex-1 pr-4">
                          <Link href={`/users/${member.id}`} className="shrink-0">
                            <UserAvatar user={member} className="h-9 w-9" textClassName="text-[11px]" />
                          </Link>
                          <div className="min-w-0">
                            <Link
                              href={`/users/${member.id}`}
                              className="block truncate font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[15px] font-bold text-white transition-colors duration-150 hover:text-[#ddeeff] leading-snug"
                            >
                              {member.displayName || member.username}
                            </Link>
                            <p className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[12px] text-[#667788]">
                              <Link
                                href={`/users/${member.id}/followers`}
                                className="transition-colors duration-150 hover:text-[#bbccdd]"
                              >
                                {followers} {followers === 1 ? 'follower' : 'followers'}
                              </Link>
                              {', '}
                              <Link
                                href={`/users/${member.id}/following`}
                                className="transition-colors duration-150 hover:text-[#bbccdd]"
                              >
                                following {following}
                              </Link>
                            </p>
                          </div>
                        </div>

                        {/* Right Columns: RATING, LIKE, REVIEW */}
                        <div className="flex items-center text-center shrink-0 font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif]">
                          {/* RATING */}
                          <div className="w-[90px] flex justify-center items-center">
                            {member.rating ? (
                              <StarRating value={member.rating} />
                            ) : null}
                          </div>

                          {/* LIKE */}
                          <div className="w-[50px] flex justify-center items-center">
                            {member.isLikedRelease ? (
                              <LetterboxdHeartIcon className="w-[14px] h-[13px] text-[#ff8000]" />
                            ) : null}
                          </div>

                          {/* REVIEW */}
                          <div className="w-[60px] flex justify-center items-center">
                            {member.hasReview ? (
                              <Link
                                href={`/users/${member.id}`}
                                className="group relative flex items-center justify-center p-1 text-[#657686] hover:text-[#bbccdd] transition-colors"
                              >
                                <LetterboxdReviewIcon className="w-[16px] h-[13px]" />
                                {/* Top Tooltip */}
                                <div className="pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 opacity-0 transition-opacity duration-150 group-hover:opacity-100 z-50">
                                  <div className="relative rounded bg-[#445566] px-2 py-0.5 text-[11px] font-bold text-[#bbccdd] shadow-md whitespace-nowrap font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif]">
                                    Read review
                                    <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#445566]" />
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

                {/* Pagination */}
                {pagination.totalPages > 1 && (
                  <div className="mt-5 flex items-center justify-between">
                    {currentPage > 1 ? (
                      <Link
                        href={`/reviews/${review.id}/likes?page=${currentPage - 1}`}
                        className="rounded-[3px] border border-[#303840] bg-[#283038] px-[15px] py-[9px] font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[12px] font-bold text-[#99aabb] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-colors duration-150 hover:text-white"
                      >
                        Previous
                      </Link>
                    ) : (
                      <span />
                    )}

                    {currentPage < pagination.totalPages ? (
                      <Link
                        href={`/reviews/${review.id}/likes?page=${currentPage + 1}`}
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
                <p className="text-[16px] text-[#667788]">No likes yet for this review.</p>
              </div>
            )}
          </div>

          {/* ── RIGHT: Release Poster Column (230px width) ── */}
          <aside className="hidden w-[230px] shrink-0 self-start sticky top-8 md:block">
            {/* Release Poster */}
            <div className="relative aspect-[2/3] w-[230px] h-[345px] overflow-hidden rounded-[4px] border border-[#303840] bg-[#1f2b38] shadow-xl group">
              <Link href={`/releases/${review.release.id}`} className="block h-full w-full relative">
                <CoverArt
                  title={review.release.title}
                  artworkUrl={releaseArtwork}
                  className="h-full w-full object-cover rounded-[3px]"
                />
                {/* Subtle inner shadow overlay */}
                <div className="absolute inset-0 rounded-[3px] shadow-[inset_0_0_0_1px_rgba(221,238,255,0.25)] pointer-events-none" />
                {/* Green hover border frame */}
                <div className="absolute inset-0 rounded-[3px] border-0 group-hover:border-[3px] border-[#00e054] transition-all duration-100 pointer-events-none" />
              </Link>
            </div>

            {/* Stats Bar under Poster with Top Tooltips & Clickable Links */}
            <div className="mt-3.5 flex items-center justify-center gap-4 text-[12px] text-[#667788] font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif]">
              {/* Eye / Members count */}
              <SidebarActionIcon
                icon={<LetterboxdEyeIcon className="w-[16px] h-[11px] text-[#00c030]" />}
                count={review.release.counts?.listeners || review.release.counts?.logs || review.release._count?.diaryEntries || 0}
                tooltip={`Listened by ${formatCount(review.release.counts?.listeners || review.release.counts?.logs || review.release._count?.diaryEntries || 0)} members`}
                href={`/releases/${review.release.id}`}
              />

              {/* Grid / Lists count */}
              <SidebarActionIcon
                icon={<LetterboxdListIcon className="w-[10px] h-[10px] text-[#40bcf4]" />}
                count={review.release.counts?.lists || review.release._count?.listItems || 0}
                tooltip={`Appears in ${formatCount(review.release.counts?.lists || review.release._count?.listItems || 0)} lists`}
                href={`/releases/${review.release.id}`}
              />

              {/* Heart / Likes count */}
              <SidebarActionIcon
                icon={<LetterboxdHeartIcon className="w-[12px] h-[11px] text-[#ff9933]" />}
                count={review.release.counts?.likes || review.release._count?.likes || 0}
                tooltip={`Liked by ${formatCount(review.release.counts?.likes || review.release._count?.likes || 0)} members`}
                href={`/releases/${review.release.id}`}
              />
            </div>

          </aside>

        </div>
      </div>
    </main>
  )
}
