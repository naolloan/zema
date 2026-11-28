'use client'

import { useParams } from 'next/navigation'
import { ProfilePageView } from '@/components/profile/profile-page-view'

export default function UsernameLikesPage() {
  const params = useParams<{ username: string }>()
  return <ProfilePageView profileId={decodeURIComponent(params.username)} initialTab="likes" />
}
