'use client'

import { useParams } from 'next/navigation'
import { ProfilePageView } from '@/components/profile/profile-page-view'

export default function PublicUserPage() {
  const params = useParams<{ id: string }>()
  return <ProfilePageView profileId={params.id} />
}
