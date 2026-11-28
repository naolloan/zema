'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Activity, CalendarDays, Heart, ListMusic, MessageCircle, Settings2, Star, UserPlus, X } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ListCard } from '@/components/lists/list-card'
import { ListLikeButton } from '@/components/lists/list-like-button'
import { ListManager } from '@/components/lists/list-manager'
import { CoverArt } from '@/components/music/cover-art'
import { PosterCard } from '@/components/music/poster-card'
import { ReviewCard } from '@/components/music/review-card'
import { FavoriteManager } from '@/components/profile/favorite-manager'
import { FollowButton } from '@/components/profile/follow-button'
import { UserAvatar } from '@/components/profile/user-avatar'
import {
  getFollowers,
  getFollowing,
  getMyLists,
  getMyProfile,
  getUserDiaryByCursor,
  getUserLists,
  getUserProfile,
  getUserReleaseLikes,
  getUserReviews,
} from '@/lib/auth-api'
import { artistHref, listHref, releaseHref, userHref } from '@/lib/routes'
import { formatDate } from '@/lib/utils'
import { useAuthStore } from '@/store/auth-store'
import type { DiaryEntry, DiaryMonthGroup, LikedReleaseItem, List, Profile, Release, Review, User } from '@/types'

type ProfileTab = 'reviews' | 'lists' | 'diary' | 'likes' | 'network'
type NetworkModal = 'followers' | 'following' | null

const tabs: Array<{ id: ProfileTab; label: string }> = [
  { id: 'reviews', label: 'Reviews' },
  { id: 'lists', label: 'Lists' },
  { id: 'diary', label: 'Diary' },
  { id: 'likes', label: 'Likes' },
  { id: 'network', label: 'Network' },
]

interface ProfilePageViewProps {
  profileId?: string
  self?: boolean
  initialTab?: ProfileTab
}

type ActivityItem =
  | { type: 'review'; text: string; meta: string; href: string }
  | { type: 'log'; text: string; meta: string; href: string }
  | { type: 'like'; text: string; meta: string; href: string }
  | { type: 'list'; text: string; meta: string; href: string }

function formatCompactCount(value: number) {
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: value >= 1000 ? 1 : 0,
  }).format(value)
}

function flattenDiaryGroups(groups: DiaryMonthGroup[]) {
  return groups.flatMap((group) => group.entries)
}

function mergeDiaryGroups(current: DiaryMonthGroup[], next: DiaryMonthGroup[]) {
  const byMonth = new Map(current.map((group) => [group.month, { ...group, entries: [...group.entries] }]))

  next.forEach((group) => {
    const existing = byMonth.get(group.month)
    if (existing) {
      const seen = new Set(existing.entries.map((entry) => entry.id))
      existing.entries.push(...group.entries.filter((entry) => !seen.has(entry.id)))
    } else {
      byMonth.set(group.month, { ...group, entries: [...group.entries] })
    }
  })

  return Array.from(byMonth.values())
}

export function ProfilePageView({ profileId, self = false, initialTab }: ProfilePageViewProps) {
  const { user, hydrated, hydrate, clearSession, setSession } = useAuthStore((state) => ({
    user: state.user,
    hydrated: state.hydrated,
    hydrate: state.hydrate,
    clearSession: state.clearSession,
    setSession: state.setSession,
  }))
  const searchParams = useSearchParams()
  const tabParam = searchParams.get('tab') as ProfileTab | null
  const [selectedTab, setSelectedTab] = useState<ProfileTab>(
    tabParam && ['reviews', 'lists', 'diary', 'likes', 'network'].includes(tabParam)
      ? tabParam
      : initialTab || 'reviews'
  )

  useEffect(() => {
    if (tabParam && ['reviews', 'lists', 'diary', 'likes', 'network'].includes(tabParam)) {
      setSelectedTab(tabParam)
    }
  }, [tabParam])
  const [networkModal, setNetworkModal] = useState<NetworkModal>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [reviews, setReviews] = useState<Review[]>([])
  const [reviewsTotal, setReviewsTotal] = useState(0)
  const [lists, setLists] = useState<List[]>([])
  const [listsTotal, setListsTotal] = useState(0)
  const [diaryGroups, setDiaryGroups] = useState<DiaryMonthGroup[]>([])
  const [diaryCursor, setDiaryCursor] = useState<string | null>(null)
  const [diaryHasMore, setDiaryHasMore] = useState(false)
  const [likedReleases, setLikedReleases] = useState<LikedReleaseItem[]>([])
  const [likedTotal, setLikedTotal] = useState(0)
  const [followers, setFollowers] = useState<User[]>([])
  const [followersTotal, setFollowersTotal] = useState(0)
  const [following, setFollowing] = useState<User[]>([])
  const [followingTotal, setFollowingTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState<ProfileTab | null>(null)

  useEffect(() => {
    if (!hydrated) hydrate()
  }, [hydrate, hydrated])

  useEffect(() => {
    async function loadProfile() {
      if (!hydrated) return

      const targetUserId = self ? user?.id : profileId
      if (!targetUserId) {
        setLoading(false)
        return
      }

      setLoading(true)
      try {
        const [profileData, reviewData, listData, diaryData, followerData, followingData, likedReleaseData] = await Promise.all([
          self ? getMyProfile() : getUserProfile(targetUserId),
          getUserReviews(targetUserId, 8, 0),
          self ? getMyLists(targetUserId).then((data) => ({ success: true, data, pagination: { total: data.length } })) : getUserLists(targetUserId, 8, 0),
          getUserDiaryByCursor(targetUserId, 12),
          getFollowers(targetUserId, 12, 0),
          getFollowing(targetUserId, 12, 0),
          getUserReleaseLikes(targetUserId, 12, 0),
        ])

        setProfile(profileData)
        setReviews(reviewData.data)
        setReviewsTotal(reviewData.pagination.total)
        setLists(listData.data)
        setListsTotal(listData.pagination.total)
        setDiaryGroups(diaryData.data)
        setDiaryCursor(diaryData.pagination.nextCursor)
        setDiaryHasMore(diaryData.pagination.hasMore)
        setFollowers(followerData.data)
        setFollowersTotal(followerData.pagination.total)
        setFollowing(followingData.data)
        setFollowingTotal(followingData.pagination.total)
        setLikedReleases(likedReleaseData.data)
        setLikedTotal(likedReleaseData.pagination.total)

        if (self && user) {
          setSession({ user: { ...user, ...profileData } })
        }
      } catch {
        if (self) {
          clearSession()
        }
        setProfile(null)
      } finally {
        setLoading(false)
      }
    }

    loadProfile()
  }, [clearSession, hydrated, profileId, self, setSession, user?.id])

  const diaryEntries = useMemo(() => flattenDiaryGroups(diaryGroups), [diaryGroups])
  const favoriteReleases = useMemo(
    () => [...(profile?.favoriteAlbums ?? []), ...(profile?.favoriteSongs ?? [])].map((favorite) => favorite.release).slice(0, 4),
    [profile?.favoriteAlbums, profile?.favoriteSongs],
  )
  const favoriteArtists = useMemo(() => (profile?.favoriteArtists ?? []).slice(0, 4).map((favorite) => favorite.artist), [profile?.favoriteArtists])
  const recentActivity = useMemo<ActivityItem[]>(() => {
    const items: ActivityItem[] = []

    reviews.slice(0, 3).forEach((review) => {
      items.push({
        type: 'review',
        text: `Reviewed ${review.release.title}`,
        meta: formatDate(review.createdAt),
        href: releaseHref(review.release),
      })
    })

    diaryEntries.slice(0, 3).forEach((entry) => {
      items.push({
        type: 'log',
        text: `Logged ${entry.release.title}`,
        meta: formatDate(entry.listenedAt),
        href: releaseHref(entry.release),
      })
    })

    likedReleases.slice(0, 2).forEach((entry) => {
      items.push({
        type: 'like',
        text: `Liked ${entry.release.title}`,
        meta: formatDate(entry.createdAt),
        href: releaseHref(entry.release),
      })
    })

    lists.slice(0, 2).forEach((list) => {
      items.push({
        type: 'list',
        text: `Made ${list.title}`,
        meta: `${list.itemsCount} releases`,
        href: listHref(list),
      })
    })

    return items.slice(0, 6)
  }, [diaryEntries, likedReleases, lists, reviews])

  async function handleLoadMoreReviews() {
    if (!profile || loadingMore) return
    setLoadingMore('reviews')
    const response = await getUserReviews(profile.id, 8, reviews.length)
    setReviews((current) => [...current, ...response.data])
    setReviewsTotal(response.pagination.total)
    setLoadingMore(null)
  }

  async function handleLoadMoreLists() {
    if (!profile || loadingMore || self) return
    setLoadingMore('lists')
    const response = await getUserLists(profile.id, 8, lists.length)
    setLists((current) => [...current, ...response.data])
    setListsTotal(response.pagination.total)
    setLoadingMore(null)
  }

  async function handleLoadMoreDiary() {
    if (!profile || loadingMore || !diaryHasMore) return
    setLoadingMore('diary')
    const response = await getUserDiaryByCursor(profile.id, 12, diaryCursor)
    setDiaryGroups((current) => mergeDiaryGroups(current, response.data))
    setDiaryCursor(response.pagination.nextCursor)
    setDiaryHasMore(response.pagination.hasMore)
    setLoadingMore(null)
  }

  async function handleLoadMoreLikes() {
    if (!profile || loadingMore) return
    setLoadingMore('likes')
    const response = await getUserReleaseLikes(profile.id, 12, likedReleases.length)
    setLikedReleases((current) => [...current, ...response.data])
    setLikedTotal(response.pagination.total)
    setLoadingMore(null)
  }

  function handleReviewChange(nextReview: Review) {
    setReviews((current) => current.map((review) => (review.id === nextReview.id ? nextReview : review)))
  }

  if (!hydrated || loading) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-7xl items-center justify-center px-4 py-10 text-white/70">
        <BrandLoader className="h-5 w-auto" />
      </main>
    )
  }

  if (self && !user) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="border-y border-white/10 py-8 text-white">
          <h1 className="text-3xl font-semibold">Sign in to view your profile</h1>
          <p className="mt-3 text-white/64">Your profile shows reviews, diary activity, lists, likes, and favorite releases.</p>
          <div className="mt-6 flex gap-3">
            <Link href="/auth/login" className="bg-[#00c030] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#00a629]">Sign in</Link>
            <Link href="/auth/register" className="border border-white/12 px-5 py-3 text-sm font-semibold text-white transition hover:border-white/22">Create account</Link>
          </div>
        </div>
      </main>
    )
  }

  if (!profile) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="border-y border-white/10 py-8 text-white">
          <h1 className="text-3xl font-semibold">Profile not found</h1>
          <p className="mt-3 text-white/64">This listener may have changed their account or the profile link is no longer valid.</p>
        </div>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-[1180px] px-4 py-8 sm:px-6 lg:px-8">
      <ProfileHeader
        profile={profile}
        self={self}
        currentUserId={user?.id}
        onOpenNetwork={setNetworkModal}
        onProfileChange={setProfile}
      />

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="space-y-8">
          <section className="border-b border-white/10 pb-7">
            <p className="z-kicker">Favorite Releases</p>
            <div className="mt-4 grid grid-cols-4 gap-3 sm:gap-4">
              {favoriteReleases.length ? favoriteReleases.map((release) => (
                <PosterCard key={release.id} release={release} aspectRatio="square" />
              )) : <EmptyText>This listener has not picked favorite releases yet.</EmptyText>}
            </div>
          </section>

          <section className="border-b border-white/10 pb-7">
            <p className="z-kicker">Favorite Artists</p>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {favoriteArtists.length ? favoriteArtists.map((artist) => (
                <Link key={artist.id} href={artistHref(artist)} className="border border-white/10 bg-white/[0.025] p-4 transition hover:border-white/22">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/8 text-lg font-semibold text-white">
                    {artist.name.slice(0, 1)}
                  </div>
                  <p className="mt-3 truncate text-sm font-semibold text-white">{artist.name}</p>
                  <p className="mt-1 text-xs uppercase tracking-[0.16em] text-white/38">{artist.type}</p>
                </Link>
              )) : <EmptyText>This listener has not picked favorite artists yet.</EmptyText>}
            </div>
          </section>

          <section className="border-b border-white/10 pb-7">
            <p className="z-kicker">Recent Activity</p>
            <div className="mt-4 space-y-2">
              {recentActivity.length ? recentActivity.map((item, index) => (
                <ActivityRow key={`${item.type}-${index}`} item={item} />
              )) : <EmptyText>No recent activity yet.</EmptyText>}
            </div>
          </section>

          <section className="border-b border-white/10 pb-7">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="z-kicker">Recent Reviews</p>
                <h2 className="mt-1 text-xl font-semibold text-white">Latest writing</h2>
              </div>
              <button type="button" onClick={() => setSelectedTab('reviews')} className="text-sm font-semibold text-[#40bcf4] transition hover:text-white">
                View all
              </button>
            </div>
            <div className="mt-2">
              {reviews.slice(0, 3).length ? reviews.slice(0, 3).map((review) => (
                <ReviewCard key={review.id} review={review} onReviewChange={handleReviewChange} />
              )) : <EmptyText>No reviews yet.</EmptyText>}
            </div>
          </section>
        </section>

        <aside className="space-y-7 lg:sticky lg:top-24 lg:self-start">
          <section className="border-b border-white/10 pb-6">
            <p className="z-kicker">Recent Lists</p>
            <div className="mt-4 space-y-3">
              {lists.slice(0, 3).length ? lists.slice(0, 3).map((list) => (
                <Link key={list.id} href={listHref(list)} className="block border-b border-white/8 pb-3 transition hover:border-white/18">
                  <p className="text-sm font-semibold text-white">{list.title}</p>
                  <p className="mt-1 text-xs text-white/42">{list.itemsCount} releases · {list.likesCount || 0} likes</p>
                </Link>
              )) : <EmptyText>No lists yet.</EmptyText>}
            </div>
          </section>

          {self ? (
            <section className="border-b border-white/10 pb-6">
              <Link href="/profile/settings" className="inline-flex items-center gap-2 text-sm font-semibold text-[#40bcf4] transition hover:text-white">
                <Settings2 className="h-4 w-4" />
                Edit profile and settings
              </Link>
            </section>
          ) : null}
        </aside>
      </div>

      <section className="mt-9">
        <nav className="border-b border-white/10">
          <div className="flex gap-5 overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedTab(tab.id)}
                className={selectedTab === tab.id ? 'border-b border-[#00c030] py-3 text-sm font-semibold text-white' : 'border-b border-transparent py-3 text-sm font-semibold text-white/48 transition hover:text-white'}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </nav>

        <div className="mt-6">
          {selectedTab === 'reviews' ? (
            <TabSection>
              {reviews.length ? reviews.map((review) => <ReviewCard key={review.id} review={review} onReviewChange={handleReviewChange} />) : <EmptyText>No reviews yet.</EmptyText>}
              {reviews.length < reviewsTotal ? <LoadMoreButton loading={loadingMore === 'reviews'} onClick={handleLoadMoreReviews}>More reviews</LoadMoreButton> : null}
            </TabSection>
          ) : null}

          {selectedTab === 'lists' ? (
            self ? (
              <ListManager userId={profile.id} lists={lists} onListsChange={setLists} />
            ) : (
              <TabSection grid>
                {lists.length ? lists.map((list) => (
                  <ListCard
                    key={list.id}
                    list={list}
                    compact
                    action={<ListLikeButton listId={list.id} ownerId={list.user.id} initialLikesCount={list.likesCount} initialIsLiked={list.isLiked} />}
                  />
                )) : <EmptyText>No public lists yet.</EmptyText>}
                {lists.length < listsTotal ? <LoadMoreButton loading={loadingMore === 'lists'} onClick={handleLoadMoreLists}>More lists</LoadMoreButton> : null}
              </TabSection>
            )
          ) : null}

          {selectedTab === 'diary' ? (
            <TabSection>
              {diaryGroups.length ? diaryGroups.map((group) => (
                <section key={group.month} className="border-b border-white/10 pb-5">
                  <h3 className="font-serif text-2xl font-semibold text-white">{group.month}</h3>
                  <div className="mt-4 space-y-3">
                    {group.entries.map((entry) => <DiaryRow key={entry.id} entry={entry} />)}
                  </div>
                </section>
              )) : <EmptyText>No diary entries yet.</EmptyText>}
              {diaryHasMore ? <LoadMoreButton loading={loadingMore === 'diary'} onClick={handleLoadMoreDiary}>More diary entries</LoadMoreButton> : null}
            </TabSection>
          ) : null}

          {selectedTab === 'likes' ? (
            <TabSection>
              <ReleaseGrid releases={likedReleases.map((entry) => entry.release)} emptyLabel="No liked releases yet." />
              {likedReleases.length < likedTotal ? <LoadMoreButton loading={loadingMore === 'likes'} onClick={handleLoadMoreLikes}>More likes</LoadMoreButton> : null}
            </TabSection>
          ) : null}

          {selectedTab === 'network' ? (
            <div className="grid gap-8 lg:grid-cols-2">
              <NetworkColumn title="Following" users={following} total={followingTotal} onOpen={() => setNetworkModal('following')} />
              <NetworkColumn title="Followers" users={followers} total={followersTotal} onOpen={() => setNetworkModal('followers')} />
            </div>
          ) : null}
        </div>
      </section>

      {self ? <FavoriteManagerMount profile={profile} onProfileChange={setProfile} /> : null}
      {networkModal ? (
        <NetworkDialog
          title={networkModal === 'followers' ? 'Followers' : 'Following'}
          users={networkModal === 'followers' ? followers : following}
          total={networkModal === 'followers' ? followersTotal : followingTotal}
          onClose={() => setNetworkModal(null)}
        />
      ) : null}
    </main>
  )
}

function ProfileHeader({
  profile,
  self,
  currentUserId,
  onOpenNetwork,
  onProfileChange,
}: {
  profile: Profile
  self: boolean
  currentUserId?: string
  onOpenNetwork: (modal: NetworkModal) => void
  onProfileChange: (profile: Profile) => void
}) {
  return (
    <header className="border-b border-white/10 pb-7">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-5">
          <UserAvatar user={profile} className="h-20 w-20 border border-white/14 sm:h-24 sm:w-24" textClassName="text-2xl" />
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-serif text-4xl font-semibold leading-tight text-white">{profile.displayName || profile.username}</h1>
              {!self && currentUserId && currentUserId !== profile.id ? (
                <FollowButton
                  userId={profile.id}
                  initialIsFollowing={Boolean(profile.isFollowing)}
                  onRelationshipChange={(next) => {
                    onProfileChange({
                      ...profile,
                      ...next,
                      counts: {
                        followers: Math.max(0, (profile.counts?.followers || 0) + (next.isFollowing === profile.isFollowing ? 0 : next.isFollowing ? 1 : -1)),
                        following: profile.counts?.following || 0,
                        likedReleases: profile.counts?.likedReleases,
                      },
                    })
                  }}
                />
              ) : null}
            </div>
            <p className="mt-2 text-sm uppercase tracking-[0.18em] text-white/40">@{profile.username}</p>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-white/70">{profile.bio || 'No bio yet.'}</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:w-[520px]">
          <ProfileStat label="Releases" value={profile._count.diaryEntries} />
          <ProfileStat label="This Year" value={profile._count.thisYearDiaryEntries || 0} />
          <ProfileStat label="Lists" value={profile._count.lists} />
          <ProfileStat label="Following" value={profile.counts?.following || 0} onClick={() => onOpenNetwork('following')} />
          <ProfileStat label="Followers" value={profile.counts?.followers || 0} onClick={() => onOpenNetwork('followers')} />
        </div>
      </div>
    </header>
  )
}

function ProfileStat({ label, value, onClick }: { label: string; value: number; onClick?: () => void }) {
  const content = (
    <>
      <p className="text-2xl font-semibold text-[#def]">{formatCompactCount(value)}</p>
      <p className="mt-1 text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-[#678]">{label}</p>
    </>
  )

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="border border-white/10 bg-white/[0.025] px-3 py-3 text-center transition hover:border-white/22">
        {content}
      </button>
    )
  }

  return <div className="border border-white/10 bg-white/[0.025] px-3 py-3 text-center">{content}</div>
}

function ActivityRow({ item }: { item: ActivityItem }) {
  const icon =
    item.type === 'review' ? <MessageCircle className="h-4 w-4 text-[#40bcf4]" /> :
    item.type === 'log' ? <CalendarDays className="h-4 w-4 text-[#00c030]" /> :
    item.type === 'like' ? <Heart className="h-4 w-4 text-[#ff8000]" /> :
    <ListMusic className="h-4 w-4 text-[#f0b429]" />

  return (
    <Link href={item.href} className="flex items-start gap-3 border-b border-white/8 py-3 transition hover:border-white/18">
      <div className="mt-0.5">{icon}</div>
      <div>
        <p className="text-sm leading-6 text-white/78">{item.text}</p>
        <p className="mt-1 text-xs uppercase tracking-[0.16em] text-white/36">{item.meta}</p>
      </div>
    </Link>
  )
}

function DiaryRow({ entry }: { entry: DiaryEntry }) {
  return (
    <Link href={releaseHref(entry.release)} className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-white/8 py-3 transition hover:border-white/18">
      <CoverArt title={entry.release.title} artworkUrl={entry.release.artworkUrl} className="rounded-none" />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-white">{entry.release.title}</p>
        <p className="mt-1 text-xs uppercase tracking-[0.16em] text-white/38">{formatDate(entry.listenedAt)}</p>
      </div>
      {entry.rating ? (
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#f0b429]">
          <Star className="h-3.5 w-3.5 fill-current" />
          {entry.rating.value}
        </span>
      ) : null}
    </Link>
  )
}

function ReleaseGrid({ releases, emptyLabel }: { releases: Release[]; emptyLabel: string }) {
  if (!releases.length) return <EmptyText>{emptyLabel}</EmptyText>

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
      {releases.map((release) => <PosterCard key={release.id} release={release} />)}
    </div>
  )
}

function NetworkColumn({ title, users, total, onOpen }: { title: string; users: User[]; total: number; onOpen: () => void }) {
  return (
    <section>
      <div className="flex items-end justify-between gap-4 border-b border-white/10 pb-3">
        <div>
          <p className="z-kicker">{title}</p>
          <h2 className="mt-1 text-xl font-semibold text-white">{formatCompactCount(total)} members</h2>
        </div>
        <button type="button" onClick={onOpen} className="text-sm font-semibold text-[#40bcf4] transition hover:text-white">Open</button>
      </div>
      <div className="mt-4 space-y-3">
        {users.length ? users.map((entry) => <UserRow key={entry.id} user={entry} />) : <EmptyText>No members yet.</EmptyText>}
      </div>
    </section>
  )
}

function UserRow({ user }: { user: User }) {
  return (
    <Link href={userHref(user)} className="flex items-center gap-3 border-b border-white/8 py-3 transition hover:border-white/18">
      <UserAvatar user={user} className="h-11 w-11" textClassName="text-sm" />
      <div>
        <p className="text-sm font-semibold text-white">{user.displayName || user.username}</p>
        <p className="text-xs uppercase tracking-[0.16em] text-white/38">@{user.username}</p>
      </div>
    </Link>
  )
}

function NetworkDialog({ title, users, total, onClose }: { title: string; users: User[]; total: number; onClose: () => void }) {
  return (
    <section className="fixed inset-0 z-50 flex items-center justify-center bg-[#05070b]/78 px-4 py-8 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-lg border border-white/10 bg-[#101720] p-6 shadow-[0_28px_90px_rgba(0,0,0,0.5)]" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="z-kicker">{title}</p>
            <h3 className="mt-2 text-2xl font-semibold text-white">{formatCompactCount(total)} members</h3>
          </div>
          <button type="button" onClick={onClose} className="inline-flex h-9 w-9 items-center justify-center border border-white/10 bg-white/[0.04] text-white/64 transition hover:bg-white/[0.08] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-5 max-h-[60vh] overflow-y-auto">
          {users.length ? users.map((entry) => <UserRow key={entry.id} user={entry} />) : <EmptyText>No members yet.</EmptyText>}
        </div>
      </div>
    </section>
  )
}

function LoadMoreButton({ loading, onClick, children }: { loading: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="mt-5 inline-flex h-10 items-center gap-2 border border-white/12 px-4 text-sm font-semibold text-white/72 transition hover:border-white/24 hover:text-white disabled:opacity-60"
    >
      {loading ? <BrandLoader className="h-4 w-auto" /> : null}
      {children}
    </button>
  )
}

function TabSection({ children, grid = false }: { children: ReactNode; grid?: boolean }) {
  return <section className={grid ? 'grid gap-4 lg:grid-cols-2' : 'space-y-5'}>{children}</section>
}

function EmptyText({ children }: { children: ReactNode }) {
  return <p className="text-sm leading-6 text-white/50">{children}</p>
}

function FavoriteManagerMount({ profile, onProfileChange }: { profile: Profile; onProfileChange: (profile: Profile) => void }) {
  return (
    <section className="mt-9 border-t border-white/10 pt-8">
      <FavoriteManager profile={profile} onProfileChange={onProfileChange} />
    </section>
  )
}
