'use client'

import Link from 'next/link'
import { Trash2 } from 'lucide-react'
import { UserAvatar } from '@/components/profile/user-avatar'
import { userHref } from '@/lib/routes'
import { formatDate } from '@/lib/utils'
import type { TrackReview } from '@/types'
import { useAuthStore } from '@/store/auth-store'

interface TrackReviewCardProps {
  review: TrackReview
  onDelete?: (reviewId: string) => void
}

export function TrackReviewCard({ review, onDelete }: TrackReviewCardProps) {
  const user = useAuthStore((state) => state.user)
  const canDelete = user?.id === review.user.id
  const reviewerHref = userHref(review.user)

  return (
    <article className="py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href={reviewerHref} className="shrink-0">
            <UserAvatar user={review.user} className="h-8 w-8" textClassName="text-[10px]" />
          </Link>
          <div>
            <Link
              href={reviewerHref}
              className="text-sm font-bold text-[#d8e0e8] transition hover:text-[#40bcf4]"
            >
              {review.user.displayName || review.user.username}
            </Link>
            <p className="text-[11px] uppercase tracking-[0.08em] text-[#667788]">{formatDate(review.createdAt)}</p>
          </div>
        </div>
        {canDelete && onDelete ? (
          <button
            type="button"
            onClick={() => onDelete(review.id)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] border border-[#2c3440] bg-[#14181c] text-[#667788] transition hover:border-[#ff8000]/40 hover:text-[#ffaa55]"
            aria-label="Delete track review"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      <p className="mt-2.5 font-['TiemposTextWeb',_Georgia,_serif] text-sm leading-relaxed text-[#99aabb]">
        {review.content}
      </p>
    </article>
  )
}
