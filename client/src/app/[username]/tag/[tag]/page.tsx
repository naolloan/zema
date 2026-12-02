'use client'

import { useParams } from 'next/navigation'
import { TagFeedView } from '@/components/music/tag-feed-view'

export default function UserScopedTagPage() {
  const params = useParams<{ username: string; tag: string }>()
  return <TagFeedView tag={params.tag} username={params.username} />
}
