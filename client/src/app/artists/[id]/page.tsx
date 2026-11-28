'use client'

import { useParams } from 'next/navigation'
import { ArtistDetailView } from '@/components/music/artist-detail-view'

export default function ArtistPage() {
  const params = useParams<{ id: string }>()
  return <ArtistDetailView artistId={params.id} />
}
