import { RelationshipListView } from '@/components/profile/relationship-list-view'

export default async function UsernameFollowingPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params
  return <RelationshipListView userId={decodeURIComponent(username)} mode="following" />
}
