'use client'

import { useParams } from 'next/navigation'
import { UserListsView } from '@/components/profile/user-lists-view'

export default function CanonicalUserListsPage() {
  const params = useParams<{ username: string }>()
  return <UserListsView userId={params.username} />
}
