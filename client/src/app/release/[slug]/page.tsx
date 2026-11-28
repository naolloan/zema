'use client'

import { useParams } from 'next/navigation'
import { ReleaseDetailView } from '@/components/music/release-detail-view'

export default function CanonicalReleasePage() {
  const params = useParams<{ slug: string }>()
  return <ReleaseDetailView releaseId={params.slug} />
}
