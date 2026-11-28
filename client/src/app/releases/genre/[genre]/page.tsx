'use client'

import { useParams } from 'next/navigation'
import { ReleaseCatalogView } from '@/components/music/release-catalog-view'

export default function ReleasesByGenrePage() {
  const params = useParams()
  const rawGenre = (params.genre as string) || ''
  const genreStr = decodeURIComponent(rawGenre)

  return <ReleaseCatalogView initialGenre={genreStr} />
}
