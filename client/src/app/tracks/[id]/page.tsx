'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, Clock3, ExternalLink, Hash, Send, Star } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ArtistCreditLine } from '@/components/music/artist-credit-line'
import { CoverArt } from '@/components/music/cover-art'
import { RatingPicker } from '@/components/music/rating-picker'
import { TrackReviewCard } from '@/components/music/track-review-card'
import { createTrackReview, deleteTrackReview, rateTrack, removeTrackRating, updateTrackReview } from '@/lib/auth-api'
import { getTrack, getTrackReviews } from '@/lib/music-api'
import { releaseHref } from '@/lib/routes'
import { formatDuration, formatRatingValue } from '@/lib/utils'
import { useAuthStore } from '@/store/auth-store'
import type { Track, TrackReview } from '@/types'

function applyOptimisticTrackRatingChange(current: Track, nextValue: number | null): Track {
  const previousValue = current.userRating?.value ?? null
  if (previousValue === nextValue) {
    return current
  }

  const currentBreakdown = current.ratingBreakdown
  if (!currentBreakdown) {
    return {
      ...current,
      userRating: nextValue === null ? null : { id: current.userRating?.id || `track-rating-${current.id}`, value: nextValue },
    }
  }

  const histogram = currentBreakdown.histogram.map((bucket) => ({ ...bucket }))
  const previousIndex = previousValue === null ? -1 : histogram.findIndex((bucket) => bucket.value === previousValue)
  const nextIndex = nextValue === null ? -1 : histogram.findIndex((bucket) => bucket.value === nextValue)

  if (previousIndex >= 0) {
    histogram[previousIndex] = {
      ...histogram[previousIndex],
      count: Math.max(0, histogram[previousIndex].count - 1),
    }
  }

  if (nextIndex >= 0) {
    histogram[nextIndex] = {
      ...histogram[nextIndex],
      count: histogram[nextIndex].count + 1,
    }
  }

  const currentTotal = currentBreakdown.total || current.ratingCount || 0
  const currentAverage = currentBreakdown.average || current.averageRating || 0
  const nextTotal = currentTotal + (nextValue !== null ? 1 : 0) - (previousValue !== null ? 1 : 0)
  const currentSum = currentAverage * currentTotal
  const nextSum = currentSum + (nextValue ?? 0) - (previousValue ?? 0)
  const nextAverage = nextTotal > 0 ? nextSum / nextTotal : 0

  return {
    ...current,
    averageRating: nextAverage,
    ratingCount: nextTotal,
    counts: {
      ratings: nextTotal,
    },
    ratingBreakdown: {
      ...currentBreakdown,
      average: nextAverage,
      total: nextTotal,
      histogram,
    },
    userRating: nextValue === null ? null : { id: current.userRating?.id || `track-rating-${current.id}`, value: nextValue },
  }
}

export default function TrackPage() {
  const params = useParams<{ id: string }>()
  const user = useAuthStore((state) => state.user)
  const [track, setTrack] = useState<Track | null>(null)
  const [reviews, setReviews] = useState<TrackReview[]>([])
  const [loading, setLoading] = useState(true)
  const [reviewLoading, setReviewLoading] = useState(false)
  const [ratingLoadingValue, setRatingLoadingValue] = useState<number | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reviewDraft, setReviewDraft] = useState('')

  useEffect(() => {
    async function loadTrackPage() {
      if (!params?.id) return
      setLoading(true)
      const [trackData, reviewData] = await Promise.all([
        getTrack(params.id),
        getTrackReviews(params.id, 24, 0),
      ])
      setTrack(trackData)
      setReviews(reviewData?.data || [])
      setLoading(false)
    }

    void loadTrackPage()
  }, [params?.id])

  const currentUserReview = useMemo(
    () => (user ? reviews.find((review) => review.user.id === user.id) ?? null : null),
    [reviews, user],
  )

  useEffect(() => {
    setReviewDraft(currentUserReview?.content || '')
  }, [currentUserReview?.content])

  if (loading) {
    return (
      <main className="flex min-h-[70vh] items-center justify-center bg-[#14181c] px-4 py-10 text-[#99aabb]">
        <BrandLoader className="h-6 w-auto" />
      </main>
    )
  }

  if (!track) {
    return (
      <main className="min-h-screen bg-[#14181c] text-[#99aabb]">
        <div className="mx-auto flex min-h-[60vh] max-w-[950px] flex-col items-center justify-center gap-4 px-4 py-10 text-center sm:px-6">
          <h1 className="font-['TiemposTextWeb',_Georgia,_serif] text-3xl font-bold text-white">Song not found</h1>
          <p className="max-w-xl text-sm text-[#99aabb]">Try searching for it again from Explore.</p>
          <Link
            href="/explore"
            className="rounded-[3px] bg-[#00c030] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629]"
          >
            Back to explore
          </Link>
        </div>
      </main>
    )
  }

  const currentTrack = track
  const parentReleaseHref = currentTrack.release ? releaseHref(currentTrack.release) : '/explore'

  async function handleRateTrack(value: number) {
    if (!user) {
      setError('Sign in to rate this song.')
      return
    }

    setRatingLoadingValue(value)
    setError(null)
    setMessage(null)

    try {
      await rateTrack(currentTrack.id, value)
      setTrack((current) => (current ? applyOptimisticTrackRatingChange(current, value) : current))
      setMessage(`Saved your ${formatRatingValue(value)}-star song rating.`)
    } catch (caught: any) {
      setError(caught?.response?.data?.error || 'Unable to save your song rating right now.')
    } finally {
      setRatingLoadingValue(null)
    }
  }

  async function handleClearTrackRating() {
    if (!user || !currentTrack.userRating) {
      return
    }

    setRatingLoadingValue(currentTrack.userRating.value)
    setError(null)
    setMessage(null)

    try {
      await removeTrackRating(currentTrack.id)
      setTrack((current) => (current ? applyOptimisticTrackRatingChange(current, null) : current))
      setMessage('Cleared your song rating.')
    } catch (caught: any) {
      setError(caught?.response?.data?.error || 'Unable to clear your song rating right now.')
    } finally {
      setRatingLoadingValue(null)
    }
  }

  async function handleSaveReview() {
    if (!user || !reviewDraft.trim()) {
      return
    }

    setReviewLoading(true)
    setError(null)
    setMessage(null)

    try {
      const savedReview = currentUserReview
        ? await updateTrackReview(currentUserReview.id, reviewDraft.trim())
        : await createTrackReview(currentTrack.id, reviewDraft.trim())

      setReviews((current) => {
        const withoutOld = current.filter((review) => review.id !== savedReview.id && review.user.id !== savedReview.user.id)
        return [savedReview, ...withoutOld]
      })
      setMessage(currentUserReview ? 'Updated your song review.' : 'Published your song review.')
    } catch (caught: any) {
      setError(caught?.response?.data?.error || 'Unable to save your song review right now.')
    } finally {
      setReviewLoading(false)
    }
  }

  async function handleDeleteReview(reviewId: string) {
    setReviewLoading(true)
    setError(null)
    setMessage(null)

    try {
      await deleteTrackReview(reviewId)
      setReviews((current) => current.filter((review) => review.id !== reviewId))
      setReviewDraft('')
      setMessage('Deleted your song review.')
    } catch (caught: any) {
      setError(caught?.response?.data?.error || 'Unable to delete your song review right now.')
    } finally {
      setReviewLoading(false)
    }
  }

  const backdropImage = track.release?.artworkUrl

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#14181c] text-[#99aabb]">
      {backdropImage ? (
        <div
          className="absolute inset-x-0 top-0 h-[360px] bg-cover bg-center opacity-25"
          style={{ backgroundImage: `url(${backdropImage})` }}
        />
      ) : null}
      <div className="absolute inset-x-0 top-0 h-[360px] bg-[linear-gradient(180deg,rgba(20,24,28,0.45),rgba(20,24,28,0.9)_75%,#14181c)]" />

      <section className="relative mx-auto max-w-[950px] px-4 py-8 pb-16 sm:px-6">
        <Link
          href={parentReleaseHref}
          className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-[#99aabb] transition hover:text-[#40bcf4]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {currentTrack.release ? 'Back to release' : 'Back to explore'}
        </Link>

        <div className="mt-6 grid gap-8 md:grid-cols-[230px_1fr] md:items-start">
          <aside className="space-y-3 md:sticky md:top-24">
            <Link
              href={parentReleaseHref}
              className="block aspect-square overflow-hidden rounded-[3px] border border-[#2c3440] bg-[#1f2b38] transition hover:border-[#00c030]"
            >
              <CoverArt
                title={currentTrack.release?.title || currentTrack.title}
                artworkUrl={currentTrack.release?.artworkUrl || null}
                className="h-full w-full rounded-none"
              />
            </Link>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/65 p-3">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#667788]">
                  <Clock3 className="h-3.5 w-3.5 text-[#40bcf4]" />
                  Runtime
                </div>
                <p className="mt-1.5 text-base font-bold text-white">
                  {currentTrack.duration ? formatDuration(currentTrack.duration) : '--:--'}
                </p>
              </div>
              <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/65 p-3">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#667788]">
                  <Hash className="h-3.5 w-3.5 text-[#00c030]" />
                  Track
                </div>
                <p className="mt-1.5 text-base font-bold text-white">
                  {currentTrack.trackNumber
                    ? currentTrack.discNumber && currentTrack.discNumber > 1
                      ? `D${currentTrack.discNumber} · #${currentTrack.trackNumber}`
                      : `#${currentTrack.trackNumber}`
                    : '—'}
                </p>
              </div>
            </div>
          </aside>

          <div className="min-w-0 space-y-6">
            <header className="border-b border-[#2c3440] pb-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#40bcf4]">Song</p>
              <h1 className="mt-1.5 font-['TiemposTextWeb',_Georgia,_serif] text-[32px] font-bold leading-tight text-white">
                {currentTrack.title}
              </h1>
              <ArtistCreditLine credits={currentTrack.artistCredits} className="mt-2 block text-sm text-[#d8e0e8]" />
              <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
                {currentTrack.release ? (
                  <Link
                    href={parentReleaseHref}
                    className="font-semibold text-[#40bcf4] transition hover:text-white"
                  >
                    From {currentTrack.release.title}
                  </Link>
                ) : null}
                {currentTrack.spotifyUrl ? (
                  <a
                    href={currentTrack.spotifyUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#00c030]/40 bg-[#00c030]/15 px-3 py-1 font-semibold text-[#9ef0b5] transition hover:bg-[#00c030]/25"
                  >
                    Open in Spotify
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : null}
              </div>
            </header>

            <section className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 p-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2c3440] pb-4">
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#667788]">
                    <Star className="h-3.5 w-3.5 text-[#00c030]" />
                    Song Rating
                  </div>
                  <p className="mt-1.5 text-2xl font-bold text-white">
                    {typeof currentTrack.averageRating === 'number' && currentTrack.ratingCount
                      ? currentTrack.averageRating.toFixed(1)
                      : 'N/A'}
                  </p>
                  <p className="text-xs text-[#667788]">
                    {currentTrack.ratingCount || 0} rating{currentTrack.ratingCount === 1 ? '' : 's'} from listeners
                  </p>
                </div>
                {currentTrack.userRating ? (
                  <span className="rounded-[3px] border border-[#00c030]/40 bg-[#00c030]/15 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-[#9ef0b5]">
                    Your rating: {formatRatingValue(currentTrack.userRating.value)}
                  </span>
                ) : null}
              </div>
              <div className="mt-4">
                <RatingPicker
                  value={currentTrack.userRating?.value ?? null}
                  loadingValue={ratingLoadingValue}
                  onRate={handleRateTrack}
                  onClear={handleClearTrackRating}
                />
              </div>
            </section>

            <section className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 p-5">
              <div className="flex items-baseline justify-between border-b border-[#456] pb-2">
                <h2 className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#99aabb]">
                  Song Reviews
                </h2>
                <span className="text-xs text-[#667788]">
                  {reviews.length} review{reviews.length === 1 ? '' : 's'}
                </span>
              </div>

              {user ? (
                <div className="mt-4 rounded-[3px] border border-[#2c3440] bg-[#14181c]/70 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#d8e0e8]">
                    {currentUserReview ? 'Edit your song review' : 'Write a song review'}
                  </p>
                  <textarea
                    value={reviewDraft}
                    onChange={(event) => setReviewDraft(event.target.value)}
                    placeholder="Write whatever you want about this song."
                    className="mt-3 min-h-[120px] w-full rounded-[3px] border border-[#445566] bg-[#14181c] px-3 py-2 text-sm text-white placeholder:text-[#667788] outline-none transition focus:border-[#00c030]"
                  />
                  <div className="mt-3 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleSaveReview}
                      disabled={reviewLoading || reviewDraft.trim().length === 0}
                      className="inline-flex items-center gap-1.5 rounded-[3px] bg-[#00c030] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629] disabled:opacity-60"
                    >
                      {reviewLoading ? <BrandLoader className="h-3.5 w-auto" /> : <Send className="h-3.5 w-3.5" />}
                      {currentUserReview ? 'Update review' : 'Publish review'}
                    </button>
                    {currentUserReview ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteReview(currentUserReview.id)}
                        disabled={reviewLoading}
                        className="rounded-[3px] border border-[#445566] bg-[#2c3440] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#d8e0e8] transition hover:text-white disabled:opacity-60"
                      >
                        Delete review
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-xs text-[#99aabb]">
                  <Link href="/auth/login" className="font-semibold text-[#40bcf4] hover:text-white">
                    Sign in
                  </Link>{' '}
                  to review this song.
                </p>
              )}

              {message ? (
                <p className="mt-4 rounded-[3px] border border-[#00c030]/40 bg-[#00c030]/10 px-4 py-2.5 text-xs text-[#9ef0b5]">
                  {message}
                </p>
              ) : null}
              {error ? (
                <p className="mt-4 rounded-[3px] border border-[#ff8000]/40 bg-[#ff8000]/10 px-4 py-2.5 text-xs text-[#ffd2a6]">
                  {error}
                </p>
              ) : null}

              <div className="mt-4 divide-y divide-[#2c3440]">
                {reviews.length ? (
                  reviews.map((review) => (
                    <TrackReviewCard key={review.id} review={review} onDelete={handleDeleteReview} />
                  ))
                ) : (
                  <p className="py-5 text-xs text-[#667788]">No reviews yet.</p>
                )}
              </div>
            </section>
          </div>
        </div>
      </section>
    </main>
  )
}
