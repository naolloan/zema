'use client'

import { useParams } from 'next/navigation'
import { TagFeedView } from '@/components/music/tag-feed-view'

export default function GlobalTagPage() {
  const params = useParams<{ tag: string }>()
  return <TagFeedView tag={params.tag} />
}
