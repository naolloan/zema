'use client'

import { useParams } from 'next/navigation'
import { ReviewLikesView } from '@/components/music/review-likes-view'

export default function ReviewLikesPage() {
  const params = useParams<{ id: string }>()
  return <ReviewLikesView reviewId={params.id} />
}
