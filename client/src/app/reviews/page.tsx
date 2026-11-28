'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { MessageSquare } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ReviewCard } from '@/components/music/review-card'
import { getRecentReviews } from '@/lib/music-api'
import type { Review } from '@/types'

export default function ReviewsPage() {
  const [reviews, setReviews] = useState<Review[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [total, setTotal] = useState(0)

  useEffect(() => {
    async function loadInitial() {
      setLoading(true)
      const response = await getRecentReviews(12, 0)
      setReviews(response?.data || [])
      setTotal(response?.pagination.total || 0)
      setLoading(false)
    }

    loadInitial()
  }, [])

  async function handleLoadMore() {
    setLoadingMore(true)
    const response = await getRecentReviews(12, reviews.length)
    if (response?.data?.length) {
      setReviews((current) => [...current, ...response.data])
      setTotal(response.pagination.total)
    }
    setLoadingMore(false)
  }

  function handleReviewChange(nextReview: Review) {
    setReviews((current) => current.map((review) => (review.id === nextReview.id ? nextReview : review)))
  }

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8">
      <section className="z-page-intro p-6 sm:p-8">
        <p className="z-kicker">Reviews</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl">What listeners are writing</h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-white/66">
          Recent reviews from across the community, newest first.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/activity" className="rounded-md border border-white/12 bg-white/[0.04] px-5 py-3 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/[0.08]">
            Listening activity
          </Link>
          <Link href="/explore" className="rounded-md border border-white/12 bg-white/[0.04] px-5 py-3 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/[0.08]">
            Explore releases
          </Link>
        </div>
      </section>

      {loading ? (
        <div className="flex min-h-[40vh] items-center justify-center text-white/70"><BrandLoader className="h-5 w-auto" /></div>
      ) : reviews.length ? (
        <section className="space-y-4">
          {reviews.map((review) => (
            <ReviewCard key={review.id} review={review} onReviewChange={handleReviewChange} />
          ))}
          {reviews.length < total ? (
            <button
              type="button"
              onClick={handleLoadMore}
              disabled={loadingMore}
              className="inline-flex items-center gap-2 rounded-md bg-[#f4d35e] px-5 py-3 text-sm font-semibold text-[#111318] transition hover:bg-[#ffe082] disabled:opacity-70"
            >
              {loadingMore ? <BrandLoader className="h-4 w-auto" /> : <MessageSquare className="h-4 w-4" />}
              Load more reviews
            </button>
          ) : null}
        </section>
      ) : (
        <div className="z-panel p-8 text-white/60">No community reviews yet.</div>
      )}
    </main>
  )
}
