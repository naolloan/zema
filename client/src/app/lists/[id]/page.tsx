'use client'

import { useParams } from 'next/navigation'
import { ListDetailView } from '@/components/lists/list-detail-view'

export default function ListDetailPage() {
  const params = useParams<{ id: string }>()
  return <ListDetailView listId={params.id} />
}
