'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, ExternalLink, Eye, Heart, ListMusic, Star, Trophy, X } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ArtistCreditLine } from '@/components/music/artist-credit-line'
import { CoverArt } from '@/components/music/cover-art'
import { LetterboxdStars } from '@/components/music/letterboxd-stars'
import { ReleaseActionPanel } from '@/components/music/release-action-panel'
import { ReviewCard } from '@/components/music/review-card'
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
import { artistHref, listHref, releaseHref, userHref } from '@/lib/routes'
import { formatDate, formatDateTime, formatRatingValue } from '@/lib/utils'
import type { ArtistCredit, List, Rating, Release, ReleaseFriendActivity, Review } from '@/types'

type ReviewSort = 'popular' | 'recent' | 'following'
type MetadataTab = 'tracks' | 'credits' | 'details' | 'genres'

const ROLE_LABELS: Record<ArtistCredit['role'], string> = {
  MAIN_ARTIST: 'Main Artists',
  FEATURED_ARTIST: 'Featured Artists',
  PRODUCER: 'Producers',
  COMPOSER: 'Composers',
  SONGWRITER: 'Songwriters',
  LYRICIST: 'Lyricists',
  ENGINEER: 'Engineers',
  REMIXER: 'Remixers',
}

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

function LetterboxdHistogram({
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
    <section>
      <div className="mb-2.5 flex items-baseline justify-between border-b border-[#2c3440] pb-1.5">
        <span className="text-[12px] font-normal uppercase tracking-[0.08em] text-[#9ab]">Ratings</span>
        <span className="text-[11px] text-[#678]">{formatCompactCount(total)} fans</span>
      </div>

      <div className="flex items-end gap-3">
        <div className="flex h-14 flex-1 items-end gap-[3px]">
          {histogram.map((bucket) => {
            const heightPct = bucket.count > 0 ? Math.max(12, Math.round((bucket.count / maxCount) * 100)) : 6
            return (
              <button
                key={bucket.value}
                type="button"
                disabled={!bucket.count}
                onClick={() => onOpenRatingUsers(bucket.value, bucket.count)}
                title={`${formatRatingValue(bucket.value)}★ (${bucket.count})`}
                className="group relative flex h-full flex-1 items-end disabled:cursor-default"
              >
                <span
                  className={
                    bucket.count > 0
                      ? 'block w-full rounded-t-[1px] bg-[#445566] transition-colors group-hover:bg-[#00c030]'
                      : 'block w-full rounded-t-[1px] bg-[#2c3440]/60'
                  }
                  style={{ height: `${heightPct}%` }}
                />
              </button>
            )
          })}
        </div>

        <div className="shrink-0 text-right leading-none">
          <p className="text-[24px] font-normal tracking-tight text-[#cde]">{average ? average.toFixed(1) : '—'}</p>
          <LetterboxdStars value={average} className="mt-1" />
        </div>
      </div>
    </section>
  )
}

function formatRankTypeLabel(type: 'ALBUM' | 'EP' | 'SINGLE' | 'MIXTAPE') {
  return {
    ALBUM: 'Albums',
    EP: 'EPs',
    SINGLE: 'Singles',
    MIXTAPE: 'Mixtapes',
  }[type]
}

export function ReleaseDetailView({ releaseId }: { releaseId: string }) {
  const [release, setRelease] = useState<Release | null>(null)
  const [activeTab, setActiveTab] = useState<MetadataTab>('tracks')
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
      if (!releaseId) return

      setLoading(true)
      const [releaseData, reviewData, friendsData, similarData, listsData] = await Promise.all([
        getRelease(releaseId),
        getReleaseReviews(releaseId, 8, 0, { sort: reviewSort }),
        getReleaseFriends(releaseId),
        getSimilarReleases(releaseId, 6),
        getReleaseLists(releaseId, 4, 0, 'popular'),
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
  }, [releaseId])

  useEffect(() => {
    async function loadReviews() {
      if (!releaseId || loading) return

      setReviewsLoading(true)
      const reviewData = await getReleaseReviews(releaseId, 8, 0, { sort: reviewSort })
      setReviews(reviewData?.data || [])
      setReviewsTotal(reviewData?.pagination.total || 0)
      setReviewsLoading(false)
    }

    loadReviews()
  }, [loading, releaseId, reviewSort])

  async function refreshReviews() {
    if (!releaseId) return
    const [releaseData, reviewData] = await Promise.all([
      getRelease(releaseId),
      getReleaseReviews(releaseId, 8, 0, { sort: reviewSort }),
    ])
    if (releaseData) setRelease(releaseData)
    setReviews(reviewData?.data || [])
    setReviewsTotal(reviewData?.pagination.total || 0)
  }

  async function handleLoadMoreReviews() {
    if (!releaseId) return

    setLoadingMoreReviews(true)
    const reviewData = await getReleaseReviews(releaseId, 8, reviews.length, { sort: reviewSort })
    if (reviewData?.data?.length) {
      setReviews((current) => [...current, ...reviewData.data])
      setReviewsTotal(reviewData.pagination.total)
    }
    setLoadingMoreReviews(false)
  }

  async function handleOpenRatingUsers(value: number, count: number) {
    if (!releaseId || count === 0) return

    setSelectedRatingValue(value)
    setRatingUsers([])
    setRatingUsersTotal(0)
    setRatingUsersLoading(true)
    const ratingData = await getReleaseRatings(releaseId, value, 50, 0)
    setRatingUsers(ratingData?.data || [])
    setRatingUsersTotal(ratingData?.pagination.total || 0)
    setRatingUsersLoading(false)
  }

  async function handleLoadMoreRatingUsers() {
    if (!releaseId || selectedRatingValue === null || ratingUsers.length >= ratingUsersTotal) return

    setLoadingMoreRatingUsers(true)
    const ratingData = await getReleaseRatings(releaseId, selectedRatingValue, 50, ratingUsers.length)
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

  const groupedCredits = useMemo(() => {
    const groups = new Map<ArtistCredit['role'], ArtistCredit[]>()
    for (const credit of release?.artistCredits || []) {
      const existing = groups.get(credit.role) || []
      existing.push(credit)
      groups.set(credit.role, existing)
    }
    return Array.from(groups.entries())
  }, [release?.artistCredits])

  const releaseGenres = useMemo(() => {
    const set = new Set<string>()
    for (const g of release?.genres || []) set.add(g)
    for (const g of release?.artist?.spotifyGenres || []) set.add(g)
    for (const credit of release?.artistCredits || []) {
      for (const g of credit.artist.spotifyGenres || []) set.add(g)
    }
    return Array.from(set)
  }, [release])

  if (loading) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-[950px] items-center justify-center px-4 py-10 text-white/70">
        <BrandLoader className="h-5 w-auto" />
      </main>
    )
  }

  if (!release) {
    return (
      <main className="mx-auto flex max-w-[950px] flex-col gap-4 px-4 py-12">
        <Link href="/releases" className="inline-flex items-center gap-2 text-sm text-[#89a] transition hover:text-white">
          <ArrowLeft className="h-4 w-4" />
          Back to releases
        </Link>
        <div className="border-y border-[#2c3440] py-8 text-white">
          <h1 className="text-3xl font-semibold">Release not found</h1>
          <p className="mt-3 text-[#89a]">Try searching for it again from Explore.</p>
        </div>
      </main>
    )
  }

  const listeners = release.counts?.listeners || release.stats?.totalListeners || 0
  const likes = release.counts?.likes || release.stats?.totalLikes || 0
  const listsCount = release.counts?.lists || 0
  const year = releaseYear(release.releaseDate)
  const reviewTabs: Array<{ value: ReviewSort; label: string }> = [
    { value: 'popular', label: 'Popular' },
    { value: 'recent', label: 'Recent' },
    { value: 'following', label: 'Friends' },
  ]

  return (
    <main className="relative min-h-screen bg-[#14181c] pb-16 text-[#9ab]">
      {/* Hero Widescreen Backdrop */}
      {release.artworkUrl ? (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[430px] overflow-hidden bg-[#14181c]">
          <div className="absolute left-1/2 top-0 h-full w-full max-w-[1140px] -translate-x-1/2 overflow-hidden">
            <img
              src={release.artworkUrl}
              alt=""
              referrerPolicy="no-referrer"
              onError={(event) => {
                event.currentTarget.style.display = 'none'
              }}
              className="h-full w-full scale-110 object-cover opacity-45 blur-md"
            />
          </div>
          <div className="lb-backdrop-mask opacity-95" />
          <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-b from-transparent to-[#14181c]" />
        </div>
      ) : null}

      <div className="relative z-10 mx-auto max-w-[950px] px-4 pt-16 sm:px-6 lg:pt-28">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-[200px_minmax(0,1fr)] lg:grid-cols-[230px_minmax(0,1fr)_230px]">
          {/* Left Sticky Column: Cover Art + Stats + Where to Listen */}
          <aside className="mx-auto w-full max-w-[220px] space-y-4 md:mx-0 md:max-w-none lg:sticky lg:top-20 lg:self-start">
            <div className="overflow-hidden rounded-[3px] border border-white/15 bg-[#1f2b38] shadow-[0_14px_38px_rgba(0,0,0,0.65)]">
              <CoverArt title={release.title} artworkUrl={release.artworkUrl} className="w-full rounded-none" />
            </div>

            <div className="flex items-center justify-around border-b border-[#2c3440] pb-3 text-[12px] text-[#9ab]">
              <span className="inline-flex items-center gap-1.5" title="Listeners">
                <Eye className="h-3.5 w-3.5 text-[#00c030]" />
                {formatCompactCount(listeners)}
              </span>
              <span className="inline-flex items-center gap-1.5" title="Lists">
                <ListMusic className="h-3.5 w-3.5 text-[#40bcf4]" />
                {formatCompactCount(listsCount)}
              </span>
              <span className="inline-flex items-center gap-1.5" title="Likes">
                <Heart className="h-3.5 w-3.5 fill-[#ff8000] text-[#ff8000]" />
                {formatCompactCount(likes)}
              </span>
            </div>

            {release.ranking ? (
              <Link
                href={`/lists/official/top-250-${release.type.toLowerCase()}s`}
                className="flex items-center gap-2 rounded-[3px] border border-[#2c3440] bg-[#1f2b38] px-3 py-2 text-xs font-semibold text-[#cde] transition hover:border-[#40bcf4]/40 hover:text-white"
              >
                <Trophy className="h-3.5 w-3.5 text-[#f0b429]" />
                <span>#{release.ranking.rank} in Top 250 {formatRankTypeLabel(release.ranking.type)}</span>
              </Link>
            ) : null}

            {(release.spotifyUrl || release.wikipediaUrl) ? (
              <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]">
                <div className="border-b border-[#2c3440] px-3 py-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[#89a]">
                  Where to listen
                </div>
                <div className="divide-y divide-[#2c3440]">
                  {release.spotifyUrl ? (
                    <a
                      href={release.spotifyUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between px-3 py-2.5 text-xs font-semibold text-[#cde] transition hover:bg-[#2c3440] hover:text-white"
                    >
                      <span>Spotify</span>
                      <ExternalLink className="h-3.5 w-3.5 text-[#1DB954]" />
                    </a>
                  ) : null}
                  {release.wikipediaUrl ? (
                    <a
                      href={release.wikipediaUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between px-3 py-2.5 text-xs font-semibold text-[#cde] transition hover:bg-[#2c3440] hover:text-white"
                    >
                      <span>Wikipedia</span>
                      <ExternalLink className="h-3.5 w-3.5 text-[#89a]" />
                    </a>
                  ) : null}
                </div>
              </div>
            ) : null}
          </aside>

          {/* Center Column: Title, Synopsis, Metadata Tabs, Reviews */}
          <section className="min-w-0 space-y-7">
            <header>
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <h1 className="font-['TiemposTextWeb',_Georgia,_serif] text-[30px] font-bold leading-[1.15] text-white sm:text-[34px]">
                  {release.title}
                </h1>
                {year ? (
                  <Link
                    href={`/releases/year/${year}`}
                    className="text-[20px] font-light text-[#9ab] underline decoration-white/20 underline-offset-4 transition hover:text-[#40bcf4]"
                  >
                    {year}
                  </Link>
                ) : null}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-[#9ab]">
                <span>By</span>
                <ArtistCreditLine credits={release.artistCredits} className="font-semibold text-[#cde]" />
                <span className="rounded-[2px] bg-[#283038] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#89a]">
                  {release.type}
                </span>
              </div>

              {release.description && !(release.type === 'ALBUM' && /^(song|single) by /i.test(release.description.trim())) ? (
                <p className="mt-5 font-['TiemposTextWeb',_Georgia,_serif] text-[15px] leading-[1.65] text-[#9ab]">
                  {release.description}
                </p>
              ) : null}
            </header>

            {/* Letterboxd Metadata Tabs */}
            <section>
              <nav className="flex flex-wrap gap-5 border-b border-[#2c3440]">
                {([
                  ['tracks', `Tracks (${release.tracks?.length || 0})`],
                  ['credits', 'Credits'],
                  ['details', 'Details'],
                  ['genres', 'Genres'],
                ] as Array<[MetadataTab, string]>).map(([tabId, label]) => (
                  <button
                    key={tabId}
                    type="button"
                    onClick={() => setActiveTab(tabId)}
                    className={
                      activeTab === tabId
                        ? '-mb-px border-b-2 border-[#00c030] pb-2 text-[12px] font-bold uppercase tracking-[0.08em] text-[#00c030]'
                        : '-mb-px border-b-2 border-transparent pb-2 text-[12px] font-bold uppercase tracking-[0.08em] text-[#678] transition hover:text-white'
                    }
                  >
                    {label}
                  </button>
                ))}
              </nav>

              <div className="pt-4">
                {activeTab === 'tracks' ? (
                  <TrackList
                    tracks={release.tracks || []}
                    onTracksChange={(tracks) => setRelease((current) => (current ? { ...current, tracks } : current))}
                  />
                ) : null}

                {activeTab === 'credits' ? (
                  groupedCredits.length ? (
                    <div className="space-y-4">
                      {groupedCredits.map(([role, credits]) => (
                        <div key={role} className="grid gap-2 border-b border-[#2c3440]/60 pb-3 sm:grid-cols-[150px_1fr]">
                          <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#678]">{ROLE_LABELS[role]}</span>
                          <div className="flex flex-wrap gap-1.5">
                            {credits.map((credit) => (
                              <Link
                                key={credit.id}
                                href={artistHref(credit.artist)}
                                className="rounded-[3px] bg-[#283038] px-2.5 py-1 text-xs font-medium text-[#cde] transition hover:bg-[#36424e] hover:text-white"
                              >
                                {credit.artist.name}
                              </Link>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-[#678]">No credits listed yet.</p>
                  )
                ) : null}

                {activeTab === 'details' ? (
                  <dl className="divide-y divide-[#2c3440]/60 text-sm">
                    <div className="grid grid-cols-[130px_1fr] py-2.5">
                      <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#678]">Format</dt>
                      <dd className="text-[#cde]">{release.type}</dd>
                    </div>
                    {release.releaseDate ? (
                      <div className="grid grid-cols-[130px_1fr] py-2.5">
                        <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#678]">Release date</dt>
                        <dd className="text-[#cde]">{formatDate(release.releaseDate)}</dd>
                      </div>
                    ) : null}
                    {release.label ? (
                      <div className="grid grid-cols-[130px_1fr] py-2.5">
                        <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#678]">Label</dt>
                        <dd className="text-[#cde]">{release.label}</dd>
                      </div>
                    ) : null}
                    {release.country ? (
                      <div className="grid grid-cols-[130px_1fr] py-2.5">
                        <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#678]">Country</dt>
                        <dd className="text-[#cde]">{release.country}</dd>
                      </div>
                    ) : null}
                    {release.language ? (
                      <div className="grid grid-cols-[130px_1fr] py-2.5">
                        <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#678]">Language</dt>
                        <dd className="text-[#cde]">{release.language}</dd>
                      </div>
                    ) : null}
                    {release.copyrights?.length ? (
                      <div className="grid grid-cols-[130px_1fr] py-2.5">
                        <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#678]">Copyrights</dt>
                        <dd className="text-xs text-[#89a]">{release.copyrights.join(' · ')}</dd>
                      </div>
                    ) : null}
                  </dl>
                ) : null}

                {activeTab === 'genres' ? (
                  releaseGenres.length ? (
                    <div className="flex flex-wrap gap-2">
                      {releaseGenres.map((genre) => (
                        <Link
                          key={genre}
                          href={`/releases/genre/${encodeURIComponent(genre.toLowerCase())}`}
                          className="rounded-[3px] bg-[#283038] px-3 py-1.5 text-xs font-medium capitalize text-[#cde] transition hover:bg-[#36424e] hover:text-white"
                        >
                          {genre}
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-[#678]">No genres tagged yet.</p>
                  )
                ) : null}
              </div>
            </section>

            {/* Reviews Section */}
            <section>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-4 border-b border-[#2c3440] pb-2">
                <span className="text-[12px] font-normal uppercase tracking-[0.08em] text-[#9ab]">
                  Reviews ({reviewsTotal})
                </span>
                <div className="flex items-center gap-4">
                  {reviewTabs.map((tab) => (
                    <button
                      key={tab.value}
                      type="button"
                      onClick={() => setReviewSort(tab.value)}
                      className={
                        reviewSort === tab.value
                          ? 'text-[11px] font-bold uppercase tracking-[0.08em] text-white'
                          : 'text-[11px] font-bold uppercase tracking-[0.08em] text-[#678] transition hover:text-[#cde]'
                      }
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {reviewsLoading ? <div className="py-4 text-xs text-[#678]">Updating reviews…</div> : null}

              <div>
                {reviews.length ? (
                  reviews.map((review) => (
                    <ReviewCard
                      key={review.id}
                      review={review}
                      showReleaseLink={false}
                      onReviewChange={handleReviewChange}
                    />
                  ))
                ) : (
                  <p className="py-5 text-sm text-[#678]">No reviews match this view yet.</p>
                )}
              </div>

              {reviews.length < reviewsTotal ? (
                <button
                  type="button"
                  onClick={handleLoadMoreReviews}
                  disabled={loadingMoreReviews}
                  className="mt-4 inline-flex h-9 items-center gap-2 rounded-[3px] border border-[#445566] bg-[#2c3440] px-4 text-xs font-bold uppercase tracking-wider text-[#cde] transition hover:bg-[#3a4b5c] hover:text-white disabled:opacity-60"
                >
                  {loadingMoreReviews ? <BrandLoader className="h-3.5 w-auto" /> : null}
                  Load more reviews
                </button>
              ) : null}
            </section>
          </section>

          {/* Right Sidebar: Action Box + Ratings Histogram + Friends + Lists + Similar */}
          <aside className="space-y-6 md:col-span-2 md:max-w-[340px] lg:col-span-1 lg:max-w-none lg:sticky lg:top-20 lg:self-start">
            <ReleaseActionPanel release={release} onReleaseChange={handleReleaseChange} onDiaryCreated={refreshReviews} />

            <LetterboxdHistogram release={release} onOpenRatingUsers={handleOpenRatingUsers} />

            <section>
              <div className="mb-2.5 flex items-baseline justify-between border-b border-[#2c3440] pb-1.5">
                <span className="text-[12px] font-normal uppercase tracking-[0.08em] text-[#9ab]">Friends</span>
                <span className="text-[11px] text-[#678]">{friends.length}</span>
              </div>
              {friends.length ? (
                <div className="flex flex-wrap gap-2">
                  {friends.map((entry) => (
                    <Link
                      key={entry.user.id}
                      href={userHref(entry.user)}
                      title={entry.user.displayName || entry.user.username}
                      className="group"
                    >
                      <UserAvatar user={entry.user} className="h-9 w-9 border border-white/10 transition group-hover:border-[#00c030]" textClassName="text-xs" />
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#678]">No one you follow has logged this yet.</p>
              )}
            </section>

            <section>
              <div className="mb-2.5 flex items-baseline justify-between border-b border-[#2c3440] pb-1.5">
                <span className="text-[12px] font-normal uppercase tracking-[0.08em] text-[#9ab]">Lists</span>
              </div>
              <div className="space-y-2.5">
                {appearsInLists.length ? appearsInLists.map((list) => (
                  <Link key={list.id} href={listHref(list)} className="block border-b border-[#2c3440]/60 pb-2 transition hover:border-white/20">
                    <p className="truncate text-[13px] font-semibold text-[#cde] hover:text-white">{list.title}</p>
                    <p className="mt-0.5 flex items-center gap-2.5 text-[11px] text-[#678]">
                      <span>{list.itemsCount} items</span>
                      <span className="inline-flex items-center gap-1"><Heart className="h-3 w-3 text-[#ff8000]" />{list.likesCount || 0}</span>
                    </p>
                  </Link>
                )) : <p className="text-xs text-[#678]">No public lists include it yet.</p>}
              </div>
            </section>

            <section>
              <div className="mb-2.5 flex items-baseline justify-between border-b border-[#2c3440] pb-1.5">
                <span className="text-[12px] font-normal uppercase tracking-[0.08em] text-[#9ab]">Similar</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(() => {
                  const dedupedSimilar: Release[] = []
                  const seenKeys = new Set<string>()
                  for (const item of similar) {
                    const key = `${item.title.trim().toLowerCase()}::${item.type}`
                    if (seenKeys.has(key)) continue
                    seenKeys.add(key)
                    dedupedSimilar.push(item)
                  }
                  return dedupedSimilar.length ? dedupedSimilar.map((item) => (
                    <Link key={item.id} href={releaseHref(item)} title={item.title} className="group block overflow-hidden rounded-[2px] border border-transparent transition hover:border-[#00c030]">
                      <CoverArt title={item.title} artworkUrl={item.artworkUrl} className="rounded-none" />
                    </Link>
                  )) : <p className="col-span-full text-xs text-[#678]">No similar releases yet.</p>
                })()}
              </div>
            </section>
          </aside>
        </div>
      </div>

      {selectedRatingValue !== null ? (
        <section className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 py-8 backdrop-blur-sm" onClick={() => setSelectedRatingValue(null)}>
          <div className="w-full max-w-lg rounded-[3px] border border-[#445566] bg-[#1f2b38] p-5 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-4 border-b border-[#2c3440] pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#40bcf4]">Ratings</p>
                <h3 className="mt-1 text-xl font-bold text-white">{formatRatingValue(selectedRatingValue)}-star listeners</h3>
              </div>
              <button type="button" onClick={() => setSelectedRatingValue(null)} className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] text-[#89a] transition hover:bg-[#2c3440] hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 max-h-[60vh] divide-y divide-[#2c3440] overflow-y-auto pr-1">
              {ratingUsersLoading ? (
                <div className="flex items-center gap-2 py-4 text-sm text-[#89a]">
                  <BrandLoader className="h-4 w-auto" />
                  Loading…
                </div>
              ) : ratingUsers.length ? (
                ratingUsers.map((rating) => (
                  <Link key={rating.id} href={rating.user ? userHref(rating.user) : '#'} className="flex items-center justify-between gap-4 py-2.5 transition hover:bg-white/[0.03]">
                    <div className="flex items-center gap-3">
                      {rating.user ? <UserAvatar user={rating.user} className="h-9 w-9" textClassName="text-xs" /> : null}
                      <div>
                        <p className="text-sm font-semibold text-white">{rating.user?.displayName || rating.user?.username}</p>
                        <p className="text-xs text-[#678]">@{rating.user?.username}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="inline-flex items-center gap-1 text-sm font-semibold text-[#00c030]">
                        <Star className="h-3.5 w-3.5 fill-current" />
                        {formatRatingValue(rating.value)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#678]">{formatDateTime(rating.createdAt)}</p>
                    </div>
                  </Link>
                ))
              ) : (
                <div className="py-3 text-sm text-[#89a]">No ratings found for this bar.</div>
              )}
            </div>

            {ratingUsers.length < ratingUsersTotal ? (
              <button
                type="button"
                onClick={handleLoadMoreRatingUsers}
                disabled={loadingMoreRatingUsers}
                className="mt-4 inline-flex h-9 items-center gap-2 rounded-[3px] border border-[#445566] bg-[#2c3440] px-4 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#3a4b5c] disabled:opacity-60"
              >
                {loadingMoreRatingUsers ? <BrandLoader className="h-3.5 w-auto" /> : null}
                Load more listeners
              </button>
            ) : null}
          </div>
        </section>
      ) : null}
    </main>
  )
}
