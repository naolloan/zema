'use client'

import { useParams } from 'next/navigation'
import { UserStatsView } from '@/components/profile/user-stats-view'

export default function UsernameStatsPage() {
  const params = useParams<{ username: string }>()
  return <UserStatsView profileId={decodeURIComponent(params.username)} />
}
