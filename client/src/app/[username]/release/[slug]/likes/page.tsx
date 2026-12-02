'use client'

import { useParams } from 'next/navigation'
import { ReviewLikesView } from '@/components/music/review-likes-view'

export default function UserReleaseReviewLikesPage() {
  const params = useParams<{ username: string; slug: string; page?: string }>()
  const parsedPage = params.page ? parseInt(params.page, 10) : undefined
  return (
    <ReviewLikesView
      username={decodeURIComponent(params.username)}
      slug={decodeURIComponent(params.slug)}
      page={Number.isFinite(parsedPage) ? parsedPage : undefined}
    />
  )
}
