'use client'

import { useParams } from 'next/navigation'
import { ReleaseDetailView } from '@/components/music/release-detail-view'

export default function ReleasePage() {
  const params = useParams<{ id: string }>()
  return <ReleaseDetailView releaseId={params.id} />
}
