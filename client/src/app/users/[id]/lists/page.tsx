'use client'

import { useParams } from 'next/navigation'
import { UserListsView } from '@/components/profile/user-lists-view'

export default function PublicUserListsPage() {
  const params = useParams<{ id: string }>()
  return <UserListsView userId={params.id} />
}
