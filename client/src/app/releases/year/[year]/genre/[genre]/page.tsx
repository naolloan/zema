'use client'

import { useParams } from 'next/navigation'
import { ReleaseCatalogView } from '@/components/music/release-catalog-view'

export default function ReleasesByYearAndGenrePage() {
  const params = useParams()
  const yearParam = (params.year as string) || ''
  const isDecade = yearParam.endsWith('s')
  const yearNumber = !isDecade && yearParam ? parseInt(yearParam, 10) : undefined
  const decadeNumber = isDecade ? parseInt(yearParam, 10) : (yearNumber ? Math.floor(yearNumber / 10) * 10 : undefined)
  const rawGenre = (params.genre as string) || ''
  const genreStr = decodeURIComponent(rawGenre)

  return <ReleaseCatalogView initialYear={yearNumber} initialDecade={decadeNumber} initialGenre={genreStr} />
}
