import Link from 'next/link'
import { getReleases, getRecentReviews, getPopularReviews, getPopularMembers } from '@/lib/music-api'
import { UserAvatar } from '@/components/profile/user-avatar'
import { HomeReviewCard } from '@/components/home/home-review-card'
import { BrowseByNav } from '@/components/music/browse-by-nav'
import { CoverArt } from '@/components/music/cover-art'
import { releaseHref, userHref } from '@/lib/routes'
import type { Release, User } from '@/types'

export const dynamic = 'force-dynamic'

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>()
  return items.filter((item) => {
    if (seen.has(item.id)) return false
    seen.add(item.id)
    return true
  })
}

/** Large poster for "Popular Releases This Week" row */
function LargePosterItem({ release }: { release: Release }) {
  return (
    <div className="group relative min-w-0">
      <div className="relative aspect-[2/3] overflow-hidden rounded-[3px] border border-[#2c3440] bg-[#1f252d] shadow-md transition-all duration-150 group-hover:border-[#00c030]">
        <CoverArt
          title={release.title}
          artworkUrl={release.artworkUrl}
          className="h-full w-full rounded-none object-cover"
        />
        <Link href={releaseHref(release)} className="absolute inset-0 z-10" aria-label={release.title} />
      </div>
    </div>
  )
}

/** Small poster for "Just Reviewed" row and sidebar */
function SmallPosterItem({ release }: { release: Release }) {
  return (
    <div className="group relative">
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-[3px] border border-[#2c3440] bg-[#1f252d] shadow-sm transition-all duration-150 group-hover:border-[#00c030]">
        <CoverArt
          title={release.title}
          artworkUrl={release.artworkUrl}
          className="h-full w-full rounded-none object-cover"
        />
        <Link href={releaseHref(release)} className="absolute inset-0 z-10" aria-label={release.title} />
        <div className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 -translate-x-1/2 whitespace-nowrap rounded bg-[#14181c] border border-[#445566] px-2 py-1 text-center opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100">
          <p className="text-[11px] font-bold leading-tight text-white">{release.title}</p>
        </div>
      </div>
    </div>
  )
}

/** Sidebar reviewer row */
function PopularReviewerRow({ user, reviewsCount }: { user: User; reviewsCount: number }) {
  return (
    <div className="flex items-center gap-3 border-b border-[#2c3440] py-3 last:border-b-0">
      <Link href={userHref(user)} className="shrink-0">
        <UserAvatar user={user} className="h-[45px] w-[45px]" textClassName="text-sm" />
      </Link>
      <div className="min-w-0 flex-1">
        <Link
          href={userHref(user)}
          className="block truncate text-[13px] font-bold text-white transition-colors hover:text-[#40bcf4]"
        >
          {user.displayName || user.username}
        </Link>
        <p className="mt-0.5 text-[11px] text-[#677788]">
          {reviewsCount} {reviewsCount === 1 ? 'review' : 'reviews'}
        </p>
      </div>
    </div>
  )
}

export default async function ReleasesPage() {
  const [
    popularAll,
    popularAlbums,
    recentReviewsResponse,
    popularReviewsResponse,
  ] = await Promise.all([
    getReleases({ sort: 'popular', limit: 4 }),
    getReleases({ sort: 'popular', type: 'ALBUM', limit: 6 }),
    getRecentReviews(12, 0),
    getPopularReviews('week', 1, 4),
    getPopularMembers(5, 1),
  ])

  const popularReleases = popularAll?.data ?? []
  const popularAlbumReleases = popularAlbums?.data ?? []
  const recentReviews = recentReviewsResponse?.data ?? []
  const popularReviews = popularReviewsResponse?.data ?? []

  const justReviewedReleases = dedupeById(
    recentReviews.map((r) => r.release).filter(Boolean) as Release[],
  ).slice(0, 12)

  const reviewerMap = new Map<string, { user: User; reviewsCount: number; likesCount: number }>()
  for (const review of recentReviews) {
    const existing = reviewerMap.get(review.user.id)
    if (existing) {
      existing.reviewsCount += 1
      existing.likesCount += review.likesCount ?? 0
    } else {
      reviewerMap.set(review.user.id, {
        user: review.user,
        reviewsCount: 1,
        likesCount: review.likesCount ?? 0,
      })
    }
  }
  const popularReviewers = Array.from(reviewerMap.values())
    .sort((a, b) => b.likesCount - a.likesCount || b.reviewsCount - a.reviewsCount)
    .slice(0, 5)

  const crewPicks = popularAlbumReleases.slice(0, 6)

  return (
    <main
      className="min-h-screen font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[#99aabb]"
      style={{ backgroundColor: '#14181c', backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 364px)' }}
    >
      <div className="mx-auto max-w-[950px] px-4 py-6">
        <BrowseByNav />

        {/* Popular Releases This Week */}
        <section className="mb-8">
          <div className="mb-4 flex items-center justify-between border-b border-[#445566] pb-1.5">
            <h2 className="text-[12px] font-normal uppercase tracking-[0.08em] text-[#99aabb]">
              Popular Releases This Week
            </h2>
            <Link
              href="/releases/popular"
              className="text-[11px] font-normal uppercase tracking-[0.08em] text-[#677788] transition-colors hover:text-white"
            >
              More
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-[10px] sm:grid-cols-4">
            {popularReleases.slice(0, 4).map((release) => (
              <LargePosterItem key={release.id} release={release} />
            ))}
          </div>
        </section>

        {/* Just Reviewed */}
        {justReviewedReleases.length > 0 ? (
          <section className="mb-8">
            <div className="mb-4 flex items-center justify-between border-b border-[#445566] pb-1.5">
              <h2 className="text-[12px] font-normal uppercase tracking-[0.08em] text-[#99aabb]">
                Just Reviewed…
              </h2>
              <Link
                href="/reviews"
                className="text-[11px] font-normal uppercase tracking-[0.08em] text-[#677788] transition-colors hover:text-white"
              >
                More
              </Link>
            </div>
            <div className="grid grid-cols-4 gap-[6px] sm:grid-cols-6 lg:grid-cols-12">
              {justReviewedReleases.map((release) => (
                <SmallPosterItem key={release.id} release={release} />
              ))}
            </div>
          </section>
        ) : null}

        {/* 2-Column Layout: Reviews + Sidebar */}
        <div className="flex flex-col items-start gap-8 md:flex-row">
          <div className="w-full min-w-0 flex-1">
            {(() => {
              const reviewsToShow = popularReviews.length > 0 ? popularReviews : recentReviews.slice(0, 4)
              if (reviewsToShow.length === 0) return null
              const isPopular = popularReviews.length > 0
              return (
                <section>
                  <div className="mb-1 flex items-center justify-between border-b border-[#445566] pb-1.5">
                    <h2 className="text-[12px] font-normal uppercase tracking-[0.08em] text-[#99aabb]">
                      {isPopular ? 'Popular Reviews This Week' : 'Recent Reviews'}
                    </h2>
                    <Link
                      href="/reviews/popular"
                      className="text-[11px] font-normal uppercase tracking-[0.08em] text-[#677788] transition-colors hover:text-white"
                    >
                      More
                    </Link>
                  </div>
                  <div>
                    {reviewsToShow.map((review) => (
                      <HomeReviewCard key={review.id} review={review} />
                    ))}
                  </div>
                </section>
              )
            })()}
          </div>

          <aside className="w-full shrink-0 space-y-6 md:w-[220px] lg:w-[230px]">
            {crewPicks.length > 0 ? (
              <div>
                <h3 className="mb-3 border-b border-[#445566] pb-1.5 text-[12px] font-normal uppercase tracking-[0.08em] text-[#99aabb]">
                  Crew Picks
                </h3>
                <div className="grid grid-cols-3 gap-[6px]">
                  {crewPicks.map((release) => (
                    <SmallPosterItem key={release.id} release={release} />
                  ))}
                </div>
              </div>
            ) : null}

            {popularReviewers.length > 0 ? (
              <div>
                <div className="mb-0 flex items-center justify-between border-b border-[#445566] pb-1.5">
                  <h3 className="text-[12px] font-normal uppercase tracking-[0.08em] text-[#99aabb]">
                    Popular Reviewers
                  </h3>
                  <Link
                    href="/reviews"
                    className="text-[11px] font-normal uppercase tracking-[0.08em] text-[#677788] transition-colors hover:text-white"
                  >
                    More
                  </Link>
                </div>
                <div>
                  {popularReviewers.map(({ user, reviewsCount }) => (
                    <PopularReviewerRow
                      key={user.id}
                      user={user}
                      reviewsCount={reviewsCount}
                    />
                  ))}
                </div>
              </div>
            ) : null}

            <div>
              <h3 className="mb-3 border-b border-[#445566] pb-1.5 text-[12px] font-normal uppercase tracking-[0.08em] text-[#99aabb]">
                Can&apos;t find a release?
              </h3>
              <p className="text-[13px] leading-snug text-[#677788]">
                Help keep Zeማa up to date. Search for any album, EP, single, or mixtape to add it to the catalog.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </main>
  )
}
