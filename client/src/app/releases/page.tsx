import Link from 'next/link'
import { getReleases, getRecentReviews, getPopularReviews, getPopularMembers } from '@/lib/music-api'
import { UserAvatar } from '@/components/profile/user-avatar'
import { HomeReviewCard } from '@/components/home/home-review-card'
import { BrowseByNav } from '@/components/music/browse-by-nav'
import type { Release, Review, User } from '@/types'

// ── Helpers ──────────────────────────────────────────────────────────────────

function getArtworkUrl(release: Release | undefined | null): string {
  if (!release) return '/images/default-album.png'
  return (release as any).artworkUrl || (release as any).coverArtUrl || '/images/default-album.png'
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>()
  return items.filter((item) => {
    if (seen.has(item.id)) return false
    seen.add(item.id)
    return true
  })
}

// ── Sub-components ────────────────────────────────────────────────────────────

/** Large portrait poster for "Popular This Week" carousel */
function LargePosterItem({ release }: { release: Release }) {
  const artwork = getArtworkUrl(release)
  const year = release.releaseDate ? new Date(release.releaseDate).getFullYear() : null
  const artist = release.artist?.name || release.artistCredits?.[0]?.artist?.name || ''

  return (
    <div className="group relative flex-1 min-w-0">
      {/* Poster — 2:3 portrait ratio */}
      <div className="relative aspect-[2/3] rounded-[3px] overflow-hidden bg-[#1f252d] border border-[#2c3440] transition-all duration-150 group-hover:border-white shadow-md">
        <img
          src={artwork}
          alt={release.title}
          className="w-full h-full object-cover"
        />
        {/* Green hover overlay */}
        <div className="absolute inset-0 bg-[#00e054]/0 group-hover:bg-[#00e054]/10 transition-colors pointer-events-none" />
        <Link href={`/releases/${release.id}`} className="absolute inset-0 z-10" />
      </div>
    </div>
  )
}

/** Small portrait poster for "Just Reviewed" row and sidebar */
function SmallPosterItem({ release }: { release: Release }) {
  const artwork = getArtworkUrl(release)

  return (
    <div className="group relative">
      <div className="relative w-full aspect-[2/3] rounded-[3px] overflow-hidden bg-[#1f252d] border border-[#2c3440] transition-all duration-150 group-hover:border-white shadow-sm">
        <img
          src={artwork}
          alt={release.title}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-[#00e054]/0 group-hover:bg-[#00e054]/10 transition-colors pointer-events-none" />
        <Link href={`/releases/${release.id}`} className="absolute inset-0 z-10" />
        {/* Tooltip */}
        <div className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-150 z-30 whitespace-nowrap rounded bg-[#14181c] border border-[#445566] px-2 py-1 text-center shadow-xl">
          <p className="text-[11px] font-bold text-white leading-tight">{release.title}</p>
        </div>
      </div>
    </div>
  )
}

/** Sidebar reviewer row — matches Letterboxd exactly */
function PopularReviewerRow({ user, reviewsCount, likesCount }: { user: User; reviewsCount: number; likesCount: number }) {
  return (
    <div className="flex items-center gap-3 py-3 border-b border-[#2c3440] last:border-b-0">
      <Link href={`/users/${user.id}`} className="shrink-0">
        <UserAvatar user={user} className="h-[45px] w-[45px]" textClassName="text-sm" />
      </Link>
      <div className="min-w-0 flex-1">
        <Link
          href={`/users/${user.id}`}
          className="block text-[13px] font-bold text-white hover:text-[#40bcf4] transition-colors truncate"
        >
          {user.displayName || user.username}
        </Link>
        <p className="text-[11px] text-[#677788] mt-0.5">
          {reviewsCount} {reviewsCount === 1 ? 'review' : 'reviews'}
        </p>
      </div>
    </div>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default async function ReleasesPage() {
  const [
    popularAll,
    popularAlbums,
    recentReviewsResponse,
    popularReviewsResponse,
    popularMembersData,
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
  const popularMembers = popularMembersData?.data ?? []

  // "Just Reviewed" = releases from recent reviews, deduped
  const justReviewedReleases = dedupeById(
    recentReviews.map((r) => r.release).filter(Boolean) as Release[]
  ).slice(0, 12)

  // Build reviewer stats from recent reviews for sidebar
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

  // "Crew Picks" = sidebar 6-poster grid (top popular albums)
  const crewPicks = popularAlbumReleases.slice(0, 6)

  return (
    <main
      className="min-h-screen text-[#99aabb] font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif]"
      style={{ backgroundColor: '#14181c', backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 364px)' }}
    >
      <div className="mx-auto max-w-[950px] px-4 py-6">

        {/* ── Browse By Nav Bar ──────────────────────────────────────────── */}
        <BrowseByNav />

        {/* ── Popular Releases This Week — large 4-poster carousel ─────── */}
        <section className="mb-8">
          <div className="flex items-center justify-between border-b border-[#445566] pb-1.5 mb-4">
            <h2 className="text-[12px] font-normal uppercase tracking-[0.08em] text-[#99aabb]">
              Popular Releases This Week
            </h2>
            <Link
              href="/releases/popular"
              className="text-[11px] font-normal uppercase tracking-[0.08em] text-[#677788] hover:text-white transition-colors"
            >
              More
            </Link>
          </div>

          <div className="flex gap-[10px]">
            {popularReleases.slice(0, 4).map((release) => (
              <LargePosterItem key={release.id} release={release} />
            ))}
          </div>
        </section>

        {/* ── Just Reviewed — full-width 12 small portrait posters ─────── */}
        {justReviewedReleases.length > 0 && (
          <section className="mb-8">
            <div className="flex items-center justify-between border-b border-[#445566] pb-1.5 mb-4">
              <h2 className="text-[12px] font-normal uppercase tracking-[0.08em] text-[#99aabb]">
                Just Reviewed…
              </h2>
              <Link
                href="/reviews"
                className="text-[11px] font-normal uppercase tracking-[0.08em] text-[#677788] hover:text-white transition-colors"
              >
                More
              </Link>
            </div>
            <div className="grid grid-cols-12 gap-[6px]">
              {justReviewedReleases.map((release) => (
                <SmallPosterItem key={release.id} release={release} />
              ))}
            </div>
          </section>
        )}

        {/* ── 2-Column Layout: Reviews + Sidebar ───────────────────────── */}
        <div className="flex gap-8 items-start">

          {/* Main Column — Popular Reviews This Week (falls back to recent reviews) */}
          <div className="flex-1 min-w-0">
            {(() => {
              const reviewsToShow = popularReviews.length > 0 ? popularReviews : recentReviews.slice(0, 4)
              if (reviewsToShow.length === 0) return null
              const isPopular = popularReviews.length > 0
              return (
                <section>
                  <div className="flex items-center justify-between border-b border-[#445566] pb-1.5 mb-1">
                    <h2 className="text-[12px] font-normal uppercase tracking-[0.08em] text-[#99aabb]">
                      {isPopular ? 'Popular Reviews This Week' : 'Recent Reviews'}
                    </h2>
                    <Link
                      href="/reviews/popular"
                      className="text-[11px] font-normal uppercase tracking-[0.08em] text-[#677788] hover:text-white transition-colors"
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

          {/* Right Sidebar (~230px) */}
          <div className="w-[230px] shrink-0 space-y-6">

            {/* CREW PICKS — 3×2 poster grid */}
            {crewPicks.length > 0 && (
              <div>
                <h3 className="text-[12px] font-normal uppercase tracking-[0.08em] text-[#99aabb] border-b border-[#445566] pb-1.5 mb-3">
                  Crew Picks
                </h3>
                <div className="grid grid-cols-3 gap-[6px]">
                  {crewPicks.map((release) => (
                    <SmallPosterItem key={release.id} release={release} />
                  ))}
                </div>
              </div>
            )}

            {/* POPULAR REVIEWERS */}
            {popularReviewers.length > 0 && (
              <div>
                <div className="flex items-center justify-between border-b border-[#445566] pb-1.5 mb-0">
                  <h3 className="text-[12px] font-normal uppercase tracking-[0.08em] text-[#99aabb]">
                    Popular Reviewers
                  </h3>
                  <Link
                    href="/reviews"
                    className="text-[11px] font-normal uppercase tracking-[0.08em] text-[#677788] hover:text-white transition-colors"
                  >
                    More
                  </Link>
                </div>
                <div>
                  {popularReviewers.map(({ user, reviewsCount, likesCount }) => (
                    <PopularReviewerRow
                      key={user.id}
                      user={user}
                      reviewsCount={reviewsCount}
                      likesCount={likesCount}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* CAN'T FIND A RELEASE? */}
            <div>
              <h3 className="text-[12px] font-normal uppercase tracking-[0.08em] text-[#99aabb] border-b border-[#445566] pb-1.5 mb-3">
                Can't find a release?
              </h3>
              <p className="text-[13px] text-[#677788] leading-snug">
                Help keep Zema up to date. Search for any album, EP, single, or mixtape to add it to the catalog.
              </p>
            </div>

          </div>

        </div>

      </div>
    </main>
  )
}
