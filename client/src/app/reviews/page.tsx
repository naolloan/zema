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

    void loadInitial()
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
    <main
      className="min-h-screen text-[#99aabb]"
      style={{
        backgroundColor: '#14181c',
        backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 220px)',
      }}
    >
      <div className="mx-auto flex max-w-[950px] flex-col gap-7 px-4 py-8 pb-16 sm:px-6">
        <header className="flex flex-col gap-4 border-b border-[#2c3440] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#667788]">Reviews</p>
            <h1 className="mt-1.5 font-['TiemposTextWeb',_Georgia,_serif] text-[30px] font-bold leading-tight text-white">
              What listeners are writing
            </h1>
            <p className="mt-2 text-sm text-[#99aabb]">
              Recent reviews from across the community, newest first.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <Link
              href="/reviews/popular"
              className="rounded-[3px] border border-[#445566] bg-[#2c3440] px-3 py-1.5 font-semibold uppercase tracking-wider text-[#d8e0e8] transition hover:text-white"
            >
              Popular Reviews
            </Link>
            <Link
              href="/activity"
              className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38] px-3 py-1.5 font-semibold uppercase tracking-wider text-[#99aabb] transition hover:text-white"
            >
              Activity
            </Link>
            <Link
              href="/explore"
              className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38] px-3 py-1.5 font-semibold uppercase tracking-wider text-[#99aabb] transition hover:text-white"
            >
              Explore
            </Link>
          </div>
        </header>

        {loading ? (
          <div className="flex min-h-[36vh] items-center justify-center text-[#99aabb]">
            <BrandLoader className="h-5 w-auto" />
          </div>
        ) : reviews.length ? (
          <section>
            <div className="border-b border-[#456] pb-[6px]">
              <h2 className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#99aabb]">
                Recent Community Reviews
              </h2>
            </div>

            <div className="divide-y divide-[#2c3440]">
              {reviews.map((review) => (
                <ReviewCard key={review.id} review={review} onReviewChange={handleReviewChange} />
              ))}
            </div>

            {reviews.length < total ? (
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="mt-5 inline-flex items-center gap-2 rounded-[3px] border border-[#303840] bg-[#283038] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#99aabb] transition hover:text-white disabled:opacity-60"
              >
                {loadingMore ? <BrandLoader className="h-3.5 w-auto" /> : <MessageSquare className="h-3.5 w-3.5" />}
                Load more reviews
              </button>
            ) : null}
          </section>
        ) : (
          <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/40 p-6 text-sm text-[#99aabb]">
            No community reviews yet.
          </div>
        )}
      </div>
    </main>
  )
}
