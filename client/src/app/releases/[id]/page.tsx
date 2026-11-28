'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, Heart, ListMusic, Star, X } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ArtistCreditLine } from '@/components/music/artist-credit-line'
import { CoverArt } from '@/components/music/cover-art'
import { ReleaseActionPanel } from '@/components/music/release-action-panel'
import { ReviewCard } from '@/components/music/review-card'
import { ReviewComposer } from '@/components/music/review-composer'
import { TrackList } from '@/components/music/track-list'
import { UserAvatar } from '@/components/profile/user-avatar'
import {
  getRelease,
  getReleaseFriends,
  getReleaseLists,
  getReleaseRatings,
  getReleaseReviews,
  getSimilarReleases,
} from '@/lib/music-api'
import { formatDateTime, formatRatingValue } from '@/lib/utils'
import { useAuthStore } from '@/store/auth-store'
import type { List, Rating, Release, ReleaseFriendActivity, Review } from '@/types'

type ReviewSort = 'popular' | 'recent' | 'following'

function formatCompactCount(value: number) {
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: value >= 1000 ? 1 : 0,
  }).format(value)
}

function releaseYear(releaseDate: string | null) {
  return releaseDate ? new Date(releaseDate).getUTCFullYear() : null
}

function applyOptimisticUserRatingChange(current: Release, nextRelease: Release): Release {
  const previousValue = current.userRating?.value ?? null
  const nextValue = nextRelease.userRating?.value ?? null

  if (previousValue === nextValue) {
    return { ...current, ...nextRelease }
  }

  const currentBreakdown = current.ratingBreakdown
  if (!currentBreakdown) {
    return { ...current, ...nextRelease }
  }

  const histogram = currentBreakdown.histogram.map((bucket) => ({ ...bucket }))
  const previousIndex = previousValue === null ? -1 : histogram.findIndex((bucket) => bucket.value === previousValue)
  const nextIndex = nextValue === null ? -1 : histogram.findIndex((bucket) => bucket.value === nextValue)

  if (previousIndex >= 0) {
    histogram[previousIndex] = { ...histogram[previousIndex], count: Math.max(0, histogram[previousIndex].count - 1) }
  }

  if (nextIndex >= 0) {
    histogram[nextIndex] = { ...histogram[nextIndex], count: histogram[nextIndex].count + 1 }
  }

  const currentTotal = currentBreakdown.total || current.ratingCount || 0
  const currentAverage = currentBreakdown.average || current.averageRating || 0
  const nextTotal = currentTotal + (nextValue !== null ? 1 : 0) - (previousValue !== null ? 1 : 0)
  const nextAverage = nextTotal > 0 ? ((currentAverage * currentTotal) + (nextValue ?? 0) - (previousValue ?? 0)) / nextTotal : 0

  return {
    ...current,
    ...nextRelease,
    averageRating: nextAverage,
    ratingCount: nextTotal,
    counts: current.counts ? { ...current.counts, ratings: nextTotal } : current.counts,
    ratingBreakdown: { ...currentBreakdown, average: nextAverage, total: nextTotal, histogram },
    stats: current.stats ? { ...current.stats, totalRatings: nextTotal, averageRating: nextAverage, ratingHistogram: histogram } : current.stats,
  }
}

function ReleaseHistogram({
  release,
  onOpenRatingUsers,
}: {
  release: Release
  onOpenRatingUsers: (value: number, count: number) => void
}) {
  const histogram = release.ratingBreakdown?.histogram || release.stats?.ratingHistogram || []
  const total = release.ratingBreakdown?.total || release.stats?.totalRatings || release.ratingCount || 0
  const average = release.ratingBreakdown?.average || release.stats?.averageRating || release.averageRating || 0
  const maxCount = Math.max(...histogram.map((bucket) => bucket.count), 1)

  return (
    <section className="border-b border-white/10 pb-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/38">Average</p>
          <p className="mt-1 text-4xl font-semibold text-white">{average ? average.toFixed(1) : 'N/A'}</p>
        </div>
        <p className="text-right text-xs uppercase tracking-[0.18em] text-white/40">{formatCompactCount(total)} ratings</p>
      </div>

      <div className="mt-5 space-y-1.5">
        {histogram.map((bucket) => {
          const width = `${Math.max(3, (bucket.count / maxCount) * 100)}%`
          return (
            <button
              key={bucket.value}
              type="button"
              disabled={!bucket.count}
              onClick={() => onOpenRatingUsers(bucket.value, bucket.count)}
              className="grid w-full grid-cols-[2.5rem_1fr_2rem] items-center gap-2 text-left text-xs text-white/44 disabled:cursor-default"
            >
              <span>{formatRatingValue(bucket.value)}</span>
              <span className="h-2 bg-white/[0.06]">
                <span className="block h-full bg-[#48c774]" style={{ width }} />
              </span>
              <span className="text-right">{bucket.count}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

export default function ReleasePage() {
  const params = useParams<{ id: string }>()
  const user = useAuthStore((state) => state.user)
  const [release, setRelease] = useState<Release | null>(null)
  const [reviews, setReviews] = useState<Review[]>([])
  const [reviewSort, setReviewSort] = useState<ReviewSort>('popular')
  const [reviewsTotal, setReviewsTotal] = useState(0)
  const [friends, setFriends] = useState<ReleaseFriendActivity[]>([])
  const [similar, setSimilar] = useState<Release[]>([])
  const [appearsInLists, setAppearsInLists] = useState<List[]>([])
  const [loading, setLoading] = useState(true)
  const [reviewsLoading, setReviewsLoading] = useState(false)
  const [loadingMoreReviews, setLoadingMoreReviews] = useState(false)
  const [selectedRatingValue, setSelectedRatingValue] = useState<number | null>(null)
  const [ratingUsers, setRatingUsers] = useState<Rating[]>([])
  const [ratingUsersTotal, setRatingUsersTotal] = useState(0)
  const [ratingUsersLoading, setRatingUsersLoading] = useState(false)
  const [loadingMoreRatingUsers, setLoadingMoreRatingUsers] = useState(false)

  useEffect(() => {
    async function loadRelease() {
      if (!params?.id) return

      setLoading(true)
      const [releaseData, reviewData, friendsData, similarData, listsData] = await Promise.all([
        getRelease(params.id),
        getReleaseReviews(params.id, 8, 0, { sort: reviewSort }),
        getReleaseFriends(params.id),
        getSimilarReleases(params.id, 5),
        getReleaseLists(params.id, 3, 0, 'popular'),
      ])

      setRelease(releaseData)
      setReviews(reviewData?.data || [])
      setReviewsTotal(reviewData?.pagination.total || 0)
      setFriends(friendsData)
      setSimilar(similarData)
      setAppearsInLists(listsData?.data || [])
      setLoading(false)
    }

    loadRelease()
  }, [params?.id])

  useEffect(() => {
    async function loadReviews() {
      if (!params?.id || loading) return

      setReviewsLoading(true)
      const reviewData = await getReleaseReviews(params.id, 8, 0, { sort: reviewSort })
      setReviews(reviewData?.data || [])
      setReviewsTotal(reviewData?.pagination.total || 0)
      setReviewsLoading(false)
    }

    loadReviews()
  }, [loading, params?.id, reviewSort])

  async function refreshReviews() {
    if (!params?.id) return
    const reviewData = await getReleaseReviews(params.id, 8, 0, { sort: reviewSort })
    setReviews(reviewData?.data || [])
    setReviewsTotal(reviewData?.pagination.total || 0)
  }

  async function handleLoadMoreReviews() {
    if (!params?.id) return

    setLoadingMoreReviews(true)
    const reviewData = await getReleaseReviews(params.id, 8, reviews.length, { sort: reviewSort })
    if (reviewData?.data?.length) {
      setReviews((current) => [...current, ...reviewData.data])
      setReviewsTotal(reviewData.pagination.total)
    }
    setLoadingMoreReviews(false)
  }

  async function handleOpenRatingUsers(value: number, count: number) {
    if (!params?.id || count === 0) return

    setSelectedRatingValue(value)
    setRatingUsers([])
    setRatingUsersTotal(0)
    setRatingUsersLoading(true)
    const ratingData = await getReleaseRatings(params.id, value, 50, 0)
    setRatingUsers(ratingData?.data || [])
    setRatingUsersTotal(ratingData?.pagination.total || 0)
    setRatingUsersLoading(false)
  }

  async function handleLoadMoreRatingUsers() {
    if (!params?.id || selectedRatingValue === null || ratingUsers.length >= ratingUsersTotal) return

    setLoadingMoreRatingUsers(true)
    const ratingData = await getReleaseRatings(params.id, selectedRatingValue, 50, ratingUsers.length)
    if (ratingData?.data?.length) {
      setRatingUsers((current) => [...current, ...ratingData.data])
      setRatingUsersTotal(ratingData.pagination.total)
    }
    setLoadingMoreRatingUsers(false)
  }

  function handleReleaseChange(nextRelease: Release) {
    setRelease((current) => (current ? applyOptimisticUserRatingChange(current, nextRelease) : nextRelease))
  }

  function handleReviewChange(nextReview: Review) {
    setReviews((current) => current.map((review) => (review.id === nextReview.id ? nextReview : review)))
  }

  if (loading) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-7xl items-center justify-center px-4 py-10 text-white/70">
        <BrandLoader className="h-5 w-auto" />
      </main>
    )
  }

  if (!release) {
    return (
      <main className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-12 sm:px-6 lg:px-8">
        <Link href="/explore" className="inline-flex items-center gap-2 text-sm text-white/60 transition hover:text-white">
          <ArrowLeft className="h-4 w-4" />
          Back to explore
        </Link>
        <div className="border-y border-white/10 py-8 text-white">
          <h1 className="text-3xl font-semibold">Release not found</h1>
          <p className="mt-3 text-white/64">Try searching for it again from Explore.</p>
        </div>
      </main>
    )
  }

  const listeners = release.counts?.listeners || release.stats?.totalListeners || 0
  const reviewTabs: Array<{ value: ReviewSort; label: string }> = [
    { value: 'popular', label: 'Most Liked' },
    { value: 'recent', label: 'Recent' },
    { value: 'following', label: 'Following' },
  ]

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
      <Link href="/explore" className="inline-flex items-center gap-2 text-sm text-white/52 transition hover:text-white">
        <ArrowLeft className="h-4 w-4" />
        Back to explore
      </Link>

      <div className="mt-6 grid gap-8 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)_260px]">
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <CoverArt title={release.title} artworkUrl={release.artworkUrl} className="w-full rounded-none" />
          <ReleaseActionPanel release={release} onReleaseChange={handleReleaseChange} onDiaryCreated={refreshReviews} />
          <div className="border-y border-white/10 py-3 text-sm text-white/54">
            <span>{formatCompactCount(listeners)} Listeners</span>
            <span className="px-2 text-white/25">.</span>
            <span>{formatCompactCount(release.counts?.reviews || reviewsTotal)} Reviews</span>
            <span className="px-2 text-white/25">.</span>
            <span>{formatCompactCount(release.counts?.lists || 0)} Lists</span>
          </div>
        </aside>

        <section className="min-w-0 space-y-8">
          <header className="border-b border-white/10 pb-6">
            <h1 className="font-serif text-[28px] font-bold leading-tight text-white">{release.title}</h1>
            <ArtistCreditLine credits={release.artistCredits} className="mt-2 block text-sm text-white/58" />
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-white/50">
              {releaseYear(release.releaseDate) ? (
                <Link
                  href={`/releases/year/${releaseYear(release.releaseDate)}`}
                  className="transition-colors duration-150 hover:text-[#40bcf4]"
                >
                  {releaseYear(release.releaseDate)}
                </Link>
              ) : null}
              <span className="border border-white/12 px-2 py-0.5 text-xs font-semibold uppercase tracking-[0.14em] text-white/58">
                {release.type}
              </span>
              {release.label ? <span>{release.label}</span> : null}
            </div>
            {release.description ? (
              <p className="mt-5 text-sm leading-7 text-white/72">{release.description}</p>
            ) : (
              <p className="mt-5 text-sm leading-7 text-white/52">No description has been added for this release yet.</p>
            )}
          </header>

          <section>
            <div className="mb-4 flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-white/38">Tracklist</p>
                <h2 className="mt-1 text-xl font-semibold text-white">Tracks</h2>
              </div>
              <p className="text-sm text-white/38">{release.tracks?.length || 0} tracks</p>
            </div>
            <TrackList
              tracks={release.tracks || []}
              onTracksChange={(tracks) => setRelease((current) => (current ? { ...current, tracks } : current))}
            />
          </section>

          <ReviewComposer release={release} reviews={reviews} user={user} onReviewsChange={setReviews} />

          <section>
            <div className="mb-2 flex flex-col gap-4 border-b border-white/10 pb-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-white/38">Reviews</p>
                <h2 className="mt-1 text-xl font-semibold text-white">Listener reviews</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {reviewTabs.map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setReviewSort(tab.value)}
                    className={reviewSort === tab.value ? 'border-b border-[#48c774] px-1 py-1 text-sm font-semibold text-white' : 'border-b border-transparent px-1 py-1 text-sm font-semibold text-white/46 transition hover:text-white'}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {reviewsLoading ? <div className="py-5 text-sm text-white/48">Updating reviews...</div> : null}
            <div>
              {reviews.length ? (
                reviews.map((review) => <ReviewCard key={review.id} review={review} onReviewChange={handleReviewChange} />)
              ) : (
                <div className="border-b border-white/10 py-5 text-sm text-white/52">No reviews match this view yet.</div>
              )}
            </div>
            {reviews.length < reviewsTotal ? (
              <button
                type="button"
                onClick={handleLoadMoreReviews}
                disabled={loadingMoreReviews}
                className="mt-5 inline-flex h-10 items-center gap-2 border border-white/12 px-4 text-sm font-semibold text-white/72 transition hover:border-white/24 hover:text-white disabled:opacity-60"
              >
                {loadingMoreReviews ? <BrandLoader className="h-4 w-auto" /> : null}
                Load more reviews
              </button>
            ) : null}
          </section>
        </section>

        <aside className="space-y-6 xl:sticky xl:top-24 xl:self-start">
          <ReleaseHistogram release={release} onOpenRatingUsers={handleOpenRatingUsers} />

          <section className="border-b border-white/10 pb-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/38">Popular with friends</p>
            {friends.length ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {friends.map((entry) => (
                  <Link key={entry.user.id} href={`/users/${entry.user.id}`} title={entry.user.displayName || entry.user.username}>
                    <UserAvatar user={entry.user} className="h-9 w-9" textClassName="text-xs" />
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm leading-6 text-white/48">No one you follow has logged this yet.</p>
            )}
          </section>

          <section className="border-b border-white/10 pb-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/38">Similar releases</p>
            <div className="mt-4 grid grid-cols-5 gap-2 xl:grid-cols-3">
              {similar.length ? similar.map((item) => (
                <Link key={item.id} href={`/releases/${item.id}`} className="group">
                  <CoverArt title={item.title} artworkUrl={item.artworkUrl} className="rounded-none transition group-hover:opacity-80" />
                </Link>
              )) : <p className="col-span-full text-sm leading-6 text-white/48">No similar releases yet.</p>}
            </div>
          </section>

          <section>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/38">Appears in these lists</p>
            <div className="mt-3 space-y-3">
              {appearsInLists.length ? appearsInLists.map((list) => (
                <Link key={list.id} href={`/lists/${list.id}`} className="block border-b border-white/8 pb-3 transition hover:border-white/18">
                  <p className="text-sm font-semibold text-white">{list.title}</p>
                  <p className="mt-1 flex items-center gap-3 text-xs text-white/42">
                    <span className="inline-flex items-center gap-1"><ListMusic className="h-3.5 w-3.5" />{list.itemsCount}</span>
                    <span className="inline-flex items-center gap-1"><Heart className="h-3.5 w-3.5" />{list.likesCount || 0}</span>
                  </p>
                </Link>
              )) : <p className="text-sm leading-6 text-white/48">No public lists include it yet.</p>}
            </div>
          </section>
        </aside>
      </div>

      {selectedRatingValue !== null ? (
        <section className="fixed inset-0 z-50 flex items-center justify-center bg-[#05070b]/78 px-4 py-8 backdrop-blur-sm" onClick={() => setSelectedRatingValue(null)}>
          <div className="w-full max-w-xl border border-white/10 bg-[#101720] p-6 shadow-[0_28px_90px_rgba(0,0,0,0.5)]" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#8ecae6]">Ratings</p>
                <h3 className="mt-2 text-2xl font-semibold text-white">{formatRatingValue(selectedRatingValue)}-star listeners</h3>
              </div>
              <button type="button" onClick={() => setSelectedRatingValue(null)} className="inline-flex h-9 w-9 items-center justify-center border border-white/10 bg-white/[0.04] text-white/64 transition hover:bg-white/[0.08] hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6 max-h-[60vh] space-y-3 overflow-y-auto pr-1">
              {ratingUsersLoading ? (
                <div className="flex items-center gap-2 px-4 py-3 text-sm text-white/64">
                  <BrandLoader className="h-4 w-auto" />
                  Loading...
                </div>
              ) : ratingUsers.length ? (
                ratingUsers.map((rating) => (
                  <Link key={rating.id} href={`/users/${rating.user?.id}`} className="flex items-center justify-between gap-4 border-b border-white/8 py-3 transition hover:border-white/18">
                    <div className="flex items-center gap-3">
                      {rating.user ? <UserAvatar user={rating.user} className="h-10 w-10" textClassName="text-sm" /> : null}
                      <div>
                        <p className="text-sm font-semibold text-white">{rating.user?.displayName || rating.user?.username}</p>
                        <p className="text-xs uppercase tracking-[0.18em] text-white/38">@{rating.user?.username}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="inline-flex items-center gap-1 text-sm font-semibold text-[#48c774]">
                        <Star className="h-3.5 w-3.5 fill-current" />
                        {formatRatingValue(rating.value)}
                      </p>
                      <p className="mt-1 text-xs uppercase tracking-[0.18em] text-white/38">{formatDateTime(rating.createdAt)}</p>
                    </div>
                  </Link>
                ))
              ) : (
                <div className="py-3 text-sm text-white/60">No ratings found for this bar.</div>
              )}
            </div>

            {ratingUsers.length < ratingUsersTotal ? (
              <button
                type="button"
                onClick={handleLoadMoreRatingUsers}
                disabled={loadingMoreRatingUsers}
                className="mt-5 inline-flex h-10 items-center gap-2 border border-white/12 px-4 text-sm font-semibold text-white/72 transition hover:border-white/24 hover:text-white disabled:opacity-60"
              >
                {loadingMoreRatingUsers ? <BrandLoader className="h-4 w-auto" /> : null}
                Load more listeners
              </button>
            ) : null}
          </div>
        </section>
      ) : null}
    </main>
  )
}
