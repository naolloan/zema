'use client'

import { useParams } from 'next/navigation'
import { ListDetailView } from '@/components/lists/list-detail-view'

export default function CanonicalUserListDetailPage() {
  const params = useParams<{ username: string; slug: string }>()
  return <ListDetailView listId={params.slug} />
}
