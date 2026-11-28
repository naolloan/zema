'use client'

import { useParams } from 'next/navigation'
import { ArtistDetailView } from '@/components/music/artist-detail-view'

export default function CanonicalArtistPage() {
  const params = useParams<{ slug: string }>()
  return <ArtistDetailView artistId={params.slug} />
}
