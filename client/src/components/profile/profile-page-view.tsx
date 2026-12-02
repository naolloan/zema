'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  Activity,
  AlignLeft,
  CalendarDays,
  Heart,
  ListMusic,
  MessageCircle,
  RotateCw,
  Settings2,
  X,
} from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ListCard } from '@/components/lists/list-card'
import { ListLikeButton } from '@/components/lists/list-like-button'
import { ListManager } from '@/components/lists/list-manager'
import { CoverArt } from '@/components/music/cover-art'
import { LetterboxdStars } from '@/components/music/letterboxd-stars'
import { PosterCard } from '@/components/music/poster-card'
import { RatingDistribution } from '@/components/music/rating-distribution'
import { ReviewCard } from '@/components/music/review-card'
import { FavoriteManager } from '@/components/profile/favorite-manager'
import { FollowButton } from '@/components/profile/follow-button'
import { UserAvatar } from '@/components/profile/user-avatar'
import { UserStatsView } from '@/components/profile/user-stats-view'
import {
  getFollowers,
  getFollowing,
  getMyLists,
  getMyProfile,
  getUserDiaryByCursor,
  getUserListenedReleases,
  getUserLists,
  getUserProfile,
  getUserReleaseLikes,
  getUserReviews,
  getUserWantToHear,
  removeWantToHear,
} from '@/lib/auth-api'
import { artistHref, listHref, releaseHref, tagHref, userHref } from '@/lib/routes'
import { formatDate } from '@/lib/utils'
import { useAuthStore } from '@/store/auth-store'
import type {
  DiaryEntry,
  DiaryMonthGroup,
  LikedReleaseItem,
  List,
  ListenedReleaseItem,
  Profile,
  Release,
  Review,
  User,
  WantToHearItem,
} from '@/types'

type ProfileTab =
  | 'overview'
  | 'activity'
  | 'releases'
  | 'diary'
  | 'reviews'
  | 'watchlist'
  | 'lists'
  | 'likes'
  | 'stats'
  | 'network'

type NetworkModal = 'followers' | 'following' | null

const VALID_TABS: ProfileTab[] = [
  'overview',
  'activity',
  'releases',
  'diary',
  'reviews',
  'watchlist',
  'lists',
  'likes',
  'stats',
  'network',
]

const tabs: Array<{ id: ProfileTab; label: string }> = [
  { id: 'overview', label: 'Profile' },
  { id: 'activity', label: 'Activity' },
  { id: 'releases', label: 'Releases' },
  { id: 'diary', label: 'Diary' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'watchlist', label: 'Watchlist' },
  { id: 'lists', label: 'Lists' },
  { id: 'likes', label: 'Likes' },
  { id: 'stats', label: 'Stats' },
  { id: 'network', label: 'Network' },
]

interface ProfilePageViewProps {
  profileId?: string
  self?: boolean
  initialTab?: ProfileTab
}

type ActivityRowItem = {
  type: 'review' | 'log' | 'like' | 'list'
  text: string
  meta: string
  dateValue: number
  href: string
}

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
    tabParam && VALID_TABS.includes(tabParam)
      ? tabParam
      : initialTab || 'overview'
  )

  useEffect(() => {
    if (tabParam && VALID_TABS.includes(tabParam)) {
      setSelectedTab(tabParam)
    }
  }, [tabParam])

  const [networkModal, setNetworkModal] = useState<NetworkModal>(null)
  const [activityFilter, setActivityFilter] = useState<'all' | 'review' | 'log' | 'like' | 'list'>('all')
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
  const [listenedReleases, setListenedReleases] = useState<ListenedReleaseItem[]>([])
  const [listenedTotal, setListenedTotal] = useState(0)
  const [listenedLoaded, setListenedLoaded] = useState(false)
  const [watchlist, setWatchlist] = useState<WantToHearItem[]>([])
  const [watchlistTotal, setWatchlistTotal] = useState(0)
  const [watchlistLoaded, setWatchlistLoaded] = useState(false)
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
      setListenedLoaded(false)
      setWatchlistLoaded(false)
      try {
        const [profileData, reviewData, listData, diaryData, followerData, followingData, likedReleaseData, watchlistPreview] =
          await Promise.all([
            self ? getMyProfile() : getUserProfile(targetUserId),
            getUserReviews(targetUserId, 8, 0),
            self
              ? getMyLists(targetUserId).then((data) => ({ success: true, data, pagination: { total: data.length } }))
              : getUserLists(targetUserId, 8, 0),
            getUserDiaryByCursor(targetUserId, 16),
            getFollowers(targetUserId, 16, 0),
            getFollowing(targetUserId, 16, 0),
            getUserReleaseLikes(targetUserId, 18, 0),
            getUserWantToHear(targetUserId, 12, 0),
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
        setWatchlist(watchlistPreview.data)
        setWatchlistTotal(watchlistPreview.pagination.total)
        setWatchlistLoaded(true)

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

    void loadProfile()
  }, [clearSession, hydrated, profileId, self, setSession, user?.id])

  useEffect(() => {
    if (!profile) return

    if (selectedTab === 'releases' && !listenedLoaded) {
      setLoadingMore('releases')
      getUserListenedReleases(profile.id, 24, 0)
        .then((response) => {
          setListenedReleases(response.data)
          setListenedTotal(response.pagination.total)
          setListenedLoaded(true)
        })
        .finally(() => setLoadingMore(null))
    }
  }, [listenedLoaded, profile, selectedTab])

  const diaryEntries = useMemo(() => flattenDiaryGroups(diaryGroups), [diaryGroups])
  const favoriteReleases = useMemo(
    () => [...(profile?.favoriteAlbums ?? []), ...(profile?.favoriteSongs ?? [])].map((favorite) => favorite.release).slice(0, 4),
    [profile?.favoriteAlbums, profile?.favoriteSongs],
  )
  const favoriteArtists = useMemo(
    () => (profile?.favoriteArtists ?? []).slice(0, 4).map((favorite) => favorite.artist),
    [profile?.favoriteArtists],
  )
  const likedReleaseIdSet = useMemo(
    () => new Set(likedReleases.map((item) => item.release.id)),
    [likedReleases],
  )

  const recentActivity = useMemo<ActivityRowItem[]>(() => {
    const items: ActivityRowItem[] = []

    reviews.forEach((review) => {
      items.push({
        type: 'review',
        text: `Reviewed ${review.release.title}`,
        meta: formatDate(review.createdAt),
        dateValue: new Date(review.createdAt).getTime(),
        href: releaseHref(review.release),
      })
    })

    diaryEntries.forEach((entry) => {
      items.push({
        type: 'log',
        text: `Logged ${entry.release.title}${entry.relisten ? ' (re-listen)' : ''}`,
        meta: formatDate(entry.listenedAt),
        dateValue: new Date(entry.listenedAt).getTime(),
        href: releaseHref(entry.release),
      })
    })

    likedReleases.forEach((entry) => {
      items.push({
        type: 'like',
        text: `Liked ${entry.release.title}`,
        meta: formatDate(entry.createdAt),
        dateValue: new Date(entry.createdAt).getTime(),
        href: releaseHref(entry.release),
      })
    })

    lists.forEach((list) => {
      items.push({
        type: 'list',
        text: `Created list "${list.title}" (${list.itemsCount} releases)`,
        meta: formatDate(list.createdAt),
        dateValue: new Date(list.createdAt).getTime(),
        href: listHref(list),
      })
    })

    return items.sort((a, b) => b.dateValue - a.dateValue)
  }, [diaryEntries, likedReleases, lists, reviews])

  const filteredActivity = useMemo(
    () => (activityFilter === 'all' ? recentActivity : recentActivity.filter((item) => item.type === activityFilter)),
    [activityFilter, recentActivity],
  )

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
    const response = await getUserDiaryByCursor(profile.id, 16, diaryCursor)
    setDiaryGroups((current) => mergeDiaryGroups(current, response.data))
    setDiaryCursor(response.pagination.nextCursor)
    setDiaryHasMore(response.pagination.hasMore)
    setLoadingMore(null)
  }

  async function handleLoadMoreLikes() {
    if (!profile || loadingMore) return
    setLoadingMore('likes')
    const response = await getUserReleaseLikes(profile.id, 18, likedReleases.length)
    setLikedReleases((current) => [...current, ...response.data])
    setLikedTotal(response.pagination.total)
    setLoadingMore(null)
  }

  async function handleLoadMoreReleases() {
    if (!profile || loadingMore) return
    setLoadingMore('releases')
    const response = await getUserListenedReleases(profile.id, 24, listenedReleases.length)
    setListenedReleases((current) => [...current, ...response.data])
    setListenedTotal(response.pagination.total)
    setLoadingMore(null)
  }

  async function handleLoadMoreWatchlist() {
    if (!profile || loadingMore) return
    setLoadingMore('watchlist')
    const response = await getUserWantToHear(profile.id, 18, watchlist.length)
    setWatchlist((current) => [...current, ...response.data])
    setWatchlistTotal(response.pagination.total)
    setLoadingMore(null)
  }

  async function handleRemoveFromWatchlist(releaseId: string) {
    if (!self) return
    await removeWantToHear(releaseId)
    setWatchlist((current) => current.filter((item) => item.release.id !== releaseId))
    setWatchlistTotal((current) => Math.max(0, current - 1))
  }

  function handleReviewChange(nextReview: Review) {
    setReviews((current) => current.map((review) => (review.id === nextReview.id ? nextReview : review)))
  }

  if (!hydrated || loading) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-[950px] items-center justify-center px-4 py-10 text-[#99aabb]">
        <BrandLoader className="h-5 w-auto" />
      </main>
    )
  }

  if (self && !user) {
    return (
      <main className="mx-auto max-w-[950px] px-4 py-20 sm:px-6">
        <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 p-8 text-white">
          <h1 className="font-['TiemposTextWeb',_Georgia,_serif] text-3xl font-bold">Sign in to view your profile</h1>
          <p className="mt-3 text-sm text-[#99aabb]">
            Your profile shows your favorite albums, listening diary, ratings histogram, lists, and reviews.
          </p>
          <div className="mt-6 flex gap-3">
            <Link href="/auth/login" className="rounded-[3px] bg-[#00c030] px-5 py-2.5 text-sm font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629]">
              Sign in
            </Link>
            <Link href="/auth/register" className="rounded-[3px] border border-[#445566] bg-[#2c3440] px-5 py-2.5 text-sm font-semibold uppercase tracking-wider text-[#d8e0e8] transition hover:text-white">
              Create account
            </Link>
          </div>
        </div>
      </main>
    )
  }

  if (!profile) {
    return (
      <main className="mx-auto max-w-[950px] px-4 py-20 sm:px-6">
        <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 p-8 text-white">
          <h1 className="font-['TiemposTextWeb',_Georgia,_serif] text-3xl font-bold">Member not found</h1>
          <p className="mt-2 text-sm text-[#99aabb]">This profile URL may be outdated or the member no longer exists.</p>
        </div>
      </main>
    )
  }

  const totalListened = profile._count.listened ?? profile._count.diaryEntries

  return (
    <main className="min-h-screen bg-[#14181c] text-white">
      <div className="mx-auto max-w-[950px] px-4 pb-16 pt-20 sm:px-6">
        {/* Letterboxd Member Profile Header */}
        <ProfileHeader
          profile={profile}
          self={self}
          currentUserId={user?.id}
          totalListened={totalListened}
          onSelectTab={setSelectedTab}
          onOpenNetwork={setNetworkModal}
          onProfileChange={setProfile}
        />

        {/* Letterboxd Top Horizontal Subnav */}
        <nav className="mt-6 rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/50 px-3" aria-label="Profile sections">
          <div className="flex gap-1 overflow-x-auto sm:gap-2">
            {tabs.map((tab) => {
              const active = selectedTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedTab(tab.id)}
                  className={
                    active
                      ? 'border-b-2 border-[#00c030] px-2.5 py-3 text-[12px] font-semibold uppercase tracking-[0.09em] text-white whitespace-nowrap'
                      : 'border-b-2 border-transparent px-2.5 py-3 text-[12px] font-semibold uppercase tracking-[0.09em] text-[#99aabb] transition hover:text-white whitespace-nowrap'
                  }
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
        </nav>

        {/* Active Section Body */}
        <div className="mt-7">
          {selectedTab === 'overview' ? (
            <div className="grid grid-cols-1 gap-10 md:grid-cols-[1fr_220px] lg:grid-cols-[1fr_240px]">
              {/* Overview Main Left Column */}
              <div className="min-w-0 space-y-9">
                {/* Favorite Albums / Releases 4-up */}
                <section>
                  <SectionHeader
                    title="Favorite releases"
                    right={
                      self ? (
                        <a href="#manage-favorites" className="text-[11px] uppercase tracking-[0.1em] text-[#667788] transition hover:text-[#40bcf4]">
                          Edit
                        </a>
                      ) : null
                    }
                  />
                  {favoriteReleases.length ? (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {favoriteReleases.map((release) => (
                        <PosterCard
                          key={release.id}
                          release={release}
                          variant="letterboxd"
                          showDetails={false}
                          aspectRatio="poster"
                        />
                      ))}
                    </div>
                  ) : (
                    <EmptyText>No favorite releases pinned yet.</EmptyText>
                  )}
                </section>

                {/* Recent Activity 4-up poster strip */}
                <section>
                  <SectionHeader
                    title="Recent activity"
                    right={
                      <button
                        type="button"
                        onClick={() => setSelectedTab('diary')}
                        className="text-[11px] uppercase tracking-[0.1em] text-[#667788] transition hover:text-[#40bcf4]"
                      >
                        Diary
                      </button>
                    }
                  />
                  {diaryEntries.length ? (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {diaryEntries.slice(0, 4).map((entry) => (
                        <div key={entry.id} className="group flex flex-col">
                          <PosterCard
                            release={entry.release}
                            variant="letterboxd"
                            showDetails={false}
                            aspectRatio="poster"
                          />
                          <div className="mt-1.5 flex min-h-[16px] items-center gap-1.5 text-[11px] text-[#99aabb]">
                            {entry.rating ? <LetterboxdStars value={entry.rating.value} /> : null}
                            {likedReleaseIdSet.has(entry.release.id) ? (
                              <Heart className="h-2.5 w-2.5 fill-[#ff8000] text-[#ff8000]" aria-label="Liked" />
                            ) : null}
                            {entry.relisten ? (
                              <RotateCw className="h-2.5 w-2.5 text-[#40bcf4]" aria-label="Re-listen" />
                            ) : null}
                            {entry.review ? (
                              <Link href={`/reviews/${entry.review.id}`} title="Read review" className="text-[#99aabb] hover:text-white">
                                <AlignLeft className="h-2.5 w-2.5" />
                              </Link>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyText>No recent listens logged yet.</EmptyText>
                  )}
                </section>

                {/* Recent Reviews */}
                <section>
                  <SectionHeader
                    title="Recent reviews"
                    right={
                      <button
                        type="button"
                        onClick={() => setSelectedTab('reviews')}
                        className="text-[11px] uppercase tracking-[0.1em] text-[#667788] transition hover:text-[#40bcf4]"
                      >
                        More
                      </button>
                    }
                  />
                  {reviews.slice(0, 3).length ? (
                    <div className="divide-y divide-[#2c3440]">
                      {reviews.slice(0, 3).map((review) => (
                        <ReviewCard key={review.id} review={review} onReviewChange={handleReviewChange} />
                      ))}
                    </div>
                  ) : (
                    <EmptyText>No written reviews yet.</EmptyText>
                  )}
                </section>

                {/* Favorite Artists */}
                <section>
                  <SectionHeader title="Favorite artists" />
                  {favoriteArtists.length ? (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {favoriteArtists.map((artist) => (
                        <Link
                          key={artist.id}
                          href={artistHref(artist)}
                          className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 p-3.5 transition hover:border-[#445566]"
                        >
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2c3440] text-sm font-bold text-[#def]">
                            {artist.name.slice(0, 1).toUpperCase()}
                          </div>
                          <p className="mt-2.5 truncate text-sm font-semibold text-white">{artist.name}</p>
                          <p className="mt-0.5 text-[10px] uppercase tracking-[0.14em] text-[#667788]">{artist.type}</p>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <EmptyText>No favorite artists selected yet.</EmptyText>
                  )}
                </section>
              </div>

              {/* Overview Right Sidebar (Letterboxd 240px rail) */}
              <aside className="space-y-7 lg:sticky lg:top-20 lg:self-start">
                <RatingDistribution
                  title="Ratings"
                  histogram={profile.ratingHistogram || []}
                  total={profile._count.ratings}
                  average={profile.averageRating || 0}
                  countSuffix="ratings"
                />

                {/* Watchlist Preview */}
                <section>
                  <SectionHeader
                    title="Watchlist"
                    right={
                      <button
                        type="button"
                        onClick={() => setSelectedTab('watchlist')}
                        className="text-[11px] uppercase tracking-[0.1em] text-[#667788] transition hover:text-[#40bcf4]"
                      >
                        {formatCompactCount(watchlistTotal || profile._count.wantToHear)}
                      </button>
                    }
                  />
                  {watchlist.length ? (
                    <button
                      type="button"
                      onClick={() => setSelectedTab('watchlist')}
                      className="grid w-full grid-cols-4 gap-1.5 text-left"
                    >
                      {watchlist.slice(0, 4).map((item) => (
                        <div key={item.id} className="overflow-hidden rounded-[2px] border border-[#2c3440]">
                          <CoverArt title={item.release.title} artworkUrl={item.release.artworkUrl} />
                        </div>
                      ))}
                    </button>
                  ) : (
                    <EmptyText>Watchlist is empty.</EmptyText>
                  )}
                </section>

                {/* Recent Lists */}
                <section>
                  <SectionHeader
                    title="Recent lists"
                    right={
                      <button
                        type="button"
                        onClick={() => setSelectedTab('lists')}
                        className="text-[11px] uppercase tracking-[0.1em] text-[#667788] transition hover:text-[#40bcf4]"
                      >
                        {formatCompactCount(listsTotal)}
                      </button>
                    }
                  />
                  {lists.slice(0, 3).length ? (
                    <div className="divide-y divide-[#2c3440]">
                      {lists.slice(0, 3).map((list) => (
                        <Link
                          key={list.id}
                          href={listHref(list)}
                          className="block py-2.5 transition hover:text-[#40bcf4]"
                        >
                          <p className="truncate text-sm font-semibold text-white">{list.title}</p>
                          <p className="mt-0.5 text-[11px] text-[#667788]">
                            {list.itemsCount} {list.itemsCount === 1 ? 'release' : 'releases'} · {list.likesCount || 0} likes
                          </p>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <EmptyText>No lists yet.</EmptyText>
                  )}
                </section>

                {/* Following Mini Avatar Wall */}
                <section>
                  <SectionHeader
                    title="Following"
                    right={
                      <button
                        type="button"
                        onClick={() => setSelectedTab('network')}
                        className="text-[11px] uppercase tracking-[0.1em] text-[#667788] transition hover:text-[#40bcf4]"
                      >
                        {formatCompactCount(followingTotal)}
                      </button>
                    }
                  />
                  {following.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {following.slice(0, 12).map((member) => (
                        <Link
                          key={member.id}
                          href={userHref(member)}
                          title={member.displayName || member.username}
                          className="rounded-full ring-1 ring-[#2c3440] transition hover:ring-[#00c030]"
                        >
                          <UserAvatar user={member} className="h-8 w-8" textClassName="text-[10px]" />
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <EmptyText>Not following anyone yet.</EmptyText>
                  )}
                </section>

                {self ? (
                  <section className="border-t border-[#2c3440] pt-4">
                    <Link
                      href="/profile/settings"
                      className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-[#40bcf4] transition hover:text-white"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      Edit profile & settings
                    </Link>
                  </section>
                ) : null}
              </aside>
            </div>
          ) : null}

          {selectedTab === 'activity' ? (
            <section>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#2c3440] pb-3">
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#99aabb]">
                  Recent member activity
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'review', 'log', 'like', 'list'] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setActivityFilter(kind)}
                      className={
                        activityFilter === kind
                          ? 'rounded-[3px] bg-[#00c030] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white'
                          : 'rounded-[3px] border border-[#2c3440] bg-[#1f2b38] px-2.5 py-1 text-[11px] uppercase tracking-wider text-[#99aabb] hover:text-white'
                      }
                    >
                      {kind === 'all' ? 'All' : `${kind}s`}
                    </button>
                  ))}
                </div>
              </div>
              {filteredActivity.length ? (
                <div className="divide-y divide-[#2c3440]">
                  {filteredActivity.map((item, index) => (
                    <ActivityRow key={`${item.type}-${index}`} item={item} />
                  ))}
                </div>
              ) : (
                <EmptyText>No activity matching this filter yet.</EmptyText>
              )}
            </section>
          ) : null}

          {selectedTab === 'releases' ? (
            <section>
              <SectionHeader
                title="Listened releases"
                right={
                  <span className="text-[11px] text-[#667788]">
                    {(listenedTotal || totalListened)}{' '}
                    {(listenedTotal || totalListened) === 1 ? 'release' : 'releases'}
                  </span>
                }
              />
              {loadingMore === 'releases' && !listenedLoaded ? (
                <div className="flex items-center gap-2 py-8 text-sm text-[#99aabb]">
                  <BrandLoader className="h-4 w-auto" />
                  Loading releases...
                </div>
              ) : listenedReleases.length ? (
                <>
                  <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-6">
                    {listenedReleases.map((item) => (
                      <div key={item.id} className="flex flex-col">
                        <PosterCard
                          release={item.release}
                          variant="letterboxd"
                          showDetails={false}
                          aspectRatio="poster"
                        />
                        <Link
                          href={releaseHref(item.release)}
                          className="mt-1.5 truncate text-[11px] font-semibold text-[#cde] transition hover:text-[#40bcf4]"
                        >
                          {item.release.title}
                        </Link>
                        <div className="mt-0.5 flex min-h-[15px] items-center gap-1.5">
                          {item.release.userRating ? <LetterboxdStars value={item.release.userRating.value} /> : null}
                          {item.release.isLiked ? (
                            <Heart className="h-2.5 w-2.5 fill-[#ff8000] text-[#ff8000]" aria-label="Liked" />
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                  {listenedReleases.length < listenedTotal ? (
                    <LoadMoreButton loading={loadingMore === 'releases'} onClick={handleLoadMoreReleases}>
                      More releases
                    </LoadMoreButton>
                  ) : null}
                </>
              ) : (
                <EmptyText>No listened releases recorded yet.</EmptyText>
              )}
            </section>
          ) : null}

          {selectedTab === 'diary' ? (
            <TabSection>
              <div className="flex items-center justify-between border-b border-[#2c3440] pb-2">
                <span className="text-[12px] uppercase tracking-[0.12em] text-[#99aabb]">Diary entries</span>
                {self ? (
                  <Link href="/diary" className="text-xs font-semibold text-[#40bcf4] transition hover:text-white">
                    Open full diary editor
                  </Link>
                ) : null}
              </div>
              {diaryGroups.length ? (
                diaryGroups.map((group) => (
                  <section key={group.month} className="border-b border-[#2c3440] pb-5">
                    <div className="mb-3 flex items-baseline justify-between">
                      <h3 className="font-['TiemposTextWeb',_Georgia,_serif] text-xl font-bold text-white">{group.month}</h3>
                      <span className="text-[11px] uppercase tracking-[0.12em] text-[#667788]">
                        {group.entries.length} {group.entries.length === 1 ? 'entry' : 'entries'}
                      </span>
                    </div>
                    <div className="overflow-hidden rounded-[3px] border border-[#2c3440]">
                      <div className="divide-y divide-[#2c3440]">
                        {group.entries.map((entry) => (
                          <DiaryRow
                            key={entry.id}
                            entry={entry}
                            liked={likedReleaseIdSet.has(entry.release.id)}
                            username={profile.username}
                          />
                        ))}
                      </div>
                    </div>
                  </section>
                ))
              ) : (
                <EmptyText>No diary entries yet.</EmptyText>
              )}
              {diaryHasMore ? (
                <LoadMoreButton loading={loadingMore === 'diary'} onClick={handleLoadMoreDiary}>
                  More diary entries
                </LoadMoreButton>
              ) : null}
            </TabSection>
          ) : null}

          {selectedTab === 'reviews' ? (
            <TabSection>
              {reviews.length ? (
                <div className="divide-y divide-[#2c3440]">
                  {reviews.map((review) => (
                    <ReviewCard key={review.id} review={review} onReviewChange={handleReviewChange} />
                  ))}
                </div>
              ) : (
                <EmptyText>No reviews yet.</EmptyText>
              )}
              {reviews.length < reviewsTotal ? (
                <LoadMoreButton loading={loadingMore === 'reviews'} onClick={handleLoadMoreReviews}>
                  More reviews
                </LoadMoreButton>
              ) : null}
            </TabSection>
          ) : null}

          {selectedTab === 'watchlist' ? (
            <section>
              <SectionHeader
                title="Listen later (Watchlist)"
                right={<span className="text-[11px] text-[#667788]">{watchlistTotal} queued</span>}
              />
              {!watchlistLoaded ? (
                <BrandLoader className="h-4 w-auto" />
              ) : watchlist.length ? (
                <>
                  <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
                    {watchlist.map((item) => (
                      <div key={item.id} className="group relative flex flex-col">
                        <PosterCard
                          release={item.release}
                          variant="letterboxd"
                          showDetails={false}
                          aspectRatio="poster"
                        />
                        {self ? (
                          <button
                            type="button"
                            onClick={() => void handleRemoveFromWatchlist(item.release.id)}
                            title="Remove from watchlist"
                            className="mt-1 text-left text-[10px] uppercase tracking-wider text-[#667788] transition hover:text-[#ff8000]"
                          >
                            Remove
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                  {watchlist.length < watchlistTotal ? (
                    <LoadMoreButton loading={loadingMore === 'watchlist'} onClick={handleLoadMoreWatchlist}>
                      More from watchlist
                    </LoadMoreButton>
                  ) : null}
                </>
              ) : (
                <EmptyText>Watchlist is empty.</EmptyText>
              )}
            </section>
          ) : null}

          {selectedTab === 'lists' ? (
            self ? (
              <ListManager userId={profile.id} lists={lists} onListsChange={setLists} />
            ) : (
              <TabSection grid>
                {lists.length ? (
                  lists.map((list) => (
                    <ListCard
                      key={list.id}
                      list={list}
                      compact
                      action={
                        <ListLikeButton
                          listId={list.id}
                          ownerId={list.user.id}
                          initialLikesCount={list.likesCount}
                          initialIsLiked={list.isLiked}
                        />
                      }
                    />
                  ))
                ) : (
                  <EmptyText>No public lists yet.</EmptyText>
                )}
                {lists.length < listsTotal ? (
                  <LoadMoreButton loading={loadingMore === 'lists'} onClick={handleLoadMoreLists}>
                    More lists
                  </LoadMoreButton>
                ) : null}
              </TabSection>
            )
          ) : null}

          {selectedTab === 'likes' ? (
            <TabSection>
              <ReleaseGrid releases={likedReleases.map((entry) => entry.release)} emptyLabel="No liked releases yet." />
              {likedReleases.length < likedTotal ? (
                <LoadMoreButton loading={loadingMore === 'likes'} onClick={handleLoadMoreLikes}>
                  More likes
                </LoadMoreButton>
              ) : null}
            </TabSection>
          ) : null}

          {selectedTab === 'stats' ? <UserStatsView profileId={profile.id} embedded /> : null}

          {selectedTab === 'network' ? (
            <div className="grid gap-8 lg:grid-cols-2">
              <NetworkColumn title="Following" users={following} total={followingTotal} onOpen={() => setNetworkModal('following')} />
              <NetworkColumn title="Followers" users={followers} total={followersTotal} onOpen={() => setNetworkModal('followers')} />
            </div>
          ) : null}
        </div>

        {self ? <FavoriteManagerMount profile={profile} onProfileChange={setProfile} /> : null}
        {networkModal ? (
          <NetworkDialog
            title={networkModal === 'followers' ? 'Followers' : 'Following'}
            users={networkModal === 'followers' ? followers : following}
            total={networkModal === 'followers' ? followersTotal : followingTotal}
            onClose={() => setNetworkModal(null)}
          />
        ) : null}
      </div>
    </main>
  )
}

function SectionHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between border-b border-[#445566]/55 pb-1.5">
      <h2 className="text-[12px] font-normal uppercase tracking-[0.12em] text-[#99aabb]">{title}</h2>
      {right}
    </div>
  )
}

function ProfileHeader({
  profile,
  self,
  currentUserId,
  totalListened,
  onSelectTab,
  onOpenNetwork,
  onProfileChange,
}: {
  profile: Profile
  self: boolean
  currentUserId?: string
  totalListened: number
  onSelectTab: (tab: ProfileTab) => void
  onOpenNetwork: (modal: NetworkModal) => void
  onProfileChange: (profile: Profile) => void
}) {
  return (
    <header className="pb-2">
      <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-5">
          <UserAvatar user={profile} className="h-20 w-20 border border-[#445566] sm:h-24 sm:w-24" textClassName="text-2xl" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-['TiemposTextWeb',_Georgia,_serif] text-[28px] font-bold leading-tight text-white">
                {profile.displayName || profile.username}
              </h1>
              {self ? (
                <Link
                  href="/profile/settings"
                  className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#445566] bg-[#2c3440] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#d8e0e8] transition hover:text-white"
                >
                  Edit Profile
                </Link>
              ) : currentUserId && currentUserId !== profile.id ? (
                <FollowButton
                  userId={profile.id}
                  initialIsFollowing={Boolean(profile.isFollowing)}
                  onRelationshipChange={(next) => {
                    onProfileChange({
                      ...profile,
                      ...next,
                      counts: {
                        followers: Math.max(
                          0,
                          (profile.counts?.followers || 0) +
                            (next.isFollowing === profile.isFollowing ? 0 : next.isFollowing ? 1 : -1),
                        ),
                        following: profile.counts?.following || 0,
                        likedReleases: profile.counts?.likedReleases,
                      },
                    })
                  }}
                />
              ) : null}
            </div>
            <p className="mt-1 text-xs font-medium tracking-[0.06em] text-[#667788]">@{profile.username}</p>
            {profile.bio ? (
              <p className="mt-2.5 max-w-xl text-[13px] leading-relaxed text-[#99aabb]">{profile.bio}</p>
            ) : null}
          </div>
        </div>

        {/* Letterboxd Inline Horizontal Stats Strip */}
        <div className="flex flex-wrap items-center divide-x divide-[#2c3440] border-y border-[#2c3440] py-2 md:border-y-0 md:py-0">
          <ProfileStat label="Releases" value={totalListened} onClick={() => onSelectTab('releases')} />
          <ProfileStat label="This Year" value={profile._count.thisYearDiaryEntries || 0} onClick={() => onSelectTab('diary')} />
          <ProfileStat label="Lists" value={profile._count.lists} onClick={() => onSelectTab('lists')} />
          <ProfileStat label="Following" value={profile.counts?.following || 0} onClick={() => onOpenNetwork('following')} />
          <ProfileStat label="Followers" value={profile.counts?.followers || 0} onClick={() => onOpenNetwork('followers')} />
        </div>
      </div>
    </header>
  )
}

function ProfileStat({ label, value, onClick }: { label: string; value: number; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group px-3.5 py-1 text-center transition first:pl-0 last:pr-0 hover:text-white"
    >
      <p className="font-['TiemposTextWeb',_Georgia,_serif] text-[20px] font-bold leading-none text-[#def] group-hover:text-white">
        {formatCompactCount(value)}
      </p>
      <p className="mt-1 text-[10px] font-normal uppercase tracking-[0.12em] text-[#667788] group-hover:text-[#99aabb]">
        {label}
      </p>
    </button>
  )
}

function ActivityRow({ item }: { item: ActivityRowItem }) {
  const icon =
    item.type === 'review' ? (
      <MessageCircle className="h-3.5 w-3.5 text-[#40bcf4]" />
    ) : item.type === 'log' ? (
      <CalendarDays className="h-3.5 w-3.5 text-[#00c030]" />
    ) : item.type === 'like' ? (
      <Heart className="h-3.5 w-3.5 text-[#ff8000]" />
    ) : (
      <ListMusic className="h-3.5 w-3.5 text-[#f0b429]" />
    )

  return (
    <Link href={item.href} className="flex items-center justify-between gap-3 py-2.5 text-sm transition hover:bg-[#1f2b38]/40 px-1.5">
      <div className="flex min-w-0 items-center gap-3">
        {icon}
        <span className="truncate text-[#d8e0e8]">{item.text}</span>
      </div>
      <span className="shrink-0 text-[11px] text-[#667788]">{item.meta}</span>
    </Link>
  )
}

function DiaryRow({ entry, liked, username }: { entry: DiaryEntry; liked: boolean; username?: string }) {
  const day = new Date(entry.listenedAt).getUTCDate()
  const year = entry.release.releaseDate ? new Date(entry.release.releaseDate).getUTCFullYear() : null

  return (
    <div className="grid grid-cols-[2.5rem_2.75rem_minmax(0,1fr)_auto] items-center gap-3 bg-[#14181c] px-3 py-2.5 text-sm transition hover:bg-[#1f2b38]/60">
      <span className="font-['TiemposTextWeb',_Georgia,_serif] text-base tabular-nums text-[#99aabb]">{day}</span>
      <Link href={releaseHref(entry.release)} className="block w-11 overflow-hidden rounded-[2px] border border-[#2c3440]">
        <CoverArt title={entry.release.title} artworkUrl={entry.release.artworkUrl} />
      </Link>
      <div className="min-w-0">
        <div>
          <Link href={releaseHref(entry.release)} className="truncate font-['TiemposTextWeb',_Georgia,_serif] text-[15px] font-bold text-white hover:text-[#40bcf4]">
            {entry.release.title}
          </Link>
          {year ? <span className="ml-2 text-xs text-[#667788]">{year}</span> : null}
        </div>
        {entry.tags && entry.tags.length > 0 ? (
          <div className="mt-1 flex flex-wrap gap-1">
            {entry.tags.slice(0, 4).map((tag) => (
              <Link
                key={tag}
                href={tagHref(tag, username)}
                className="rounded-[2px] bg-[#2c3440] px-1.5 py-0.5 text-[10px] text-[#99aabb] transition hover:bg-[#3b4758] hover:text-white"
              >
                #{tag}
              </Link>
            ))}
          </div>
        ) : null}
      </div>
      <div className="flex items-center gap-2.5">
        {entry.rating ? <LetterboxdStars value={entry.rating.value} /> : <span className="text-xs text-[#445566]">—</span>}
        {liked ? <Heart className="h-3.5 w-3.5 fill-[#ff8000] text-[#ff8000]" aria-label="Liked" /> : null}
        {entry.relisten ? <RotateCw className="h-3.5 w-3.5 text-[#40bcf4]" aria-label="Re-listen" /> : null}
        {entry.review ? (
          <Link href={`/reviews/${entry.review.id}`} title="Read review" className="text-[#99aabb] hover:text-white">
            <AlignLeft className="h-3.5 w-3.5" />
          </Link>
        ) : null}
      </div>
    </div>
  )
}

function ReleaseGrid({ releases, emptyLabel }: { releases: Release[]; emptyLabel: string }) {
  if (!releases.length) return <EmptyText>{emptyLabel}</EmptyText>

  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
      {releases.map((release) => (
        <PosterCard
          key={release.id}
          release={release}
          variant="letterboxd"
          showDetails={false}
          aspectRatio="poster"
        />
      ))}
    </div>
  )
}

function NetworkColumn({ title, users, total, onOpen }: { title: string; users: User[]; total: number; onOpen: () => void }) {
  return (
    <section>
      <div className="flex items-baseline justify-between border-b border-[#2c3440] pb-2">
        <h2 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#99aabb]">
          {title} ({formatCompactCount(total)})
        </h2>
        <button type="button" onClick={onOpen} className="text-[11px] uppercase tracking-[0.1em] text-[#40bcf4] transition hover:text-white">
          Expand
        </button>
      </div>
      <div className="divide-y divide-[#2c3440]">
        {users.length ? users.map((entry) => <UserRow key={entry.id} user={entry} />) : <EmptyText>No members yet.</EmptyText>}
      </div>
    </section>
  )
}

function UserRow({ user }: { user: User }) {
  return (
    <Link href={userHref(user)} className="flex items-center gap-3 py-2.5 transition hover:bg-[#1f2b38]/40 px-1.5">
      <UserAvatar user={user} className="h-9 w-9" textClassName="text-xs" />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-white">{user.displayName || user.username}</p>
        <p className="truncate text-xs text-[#667788]">@{user.username}</p>
      </div>
    </Link>
  )
}

function NetworkDialog({ title, users, total, onClose }: { title: string; users: User[]; total: number; onClose: () => void }) {
  return (
    <section className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 py-8" onClick={onClose}>
      <div className="w-full max-w-lg rounded-[3px] border border-[#445566] bg-[#1f2b38] p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 border-b border-[#2c3440] pb-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.12em] text-[#99aabb]">{title}</p>
            <h3 className="mt-1 font-['TiemposTextWeb',_Georgia,_serif] text-xl font-bold text-white">
              {formatCompactCount(total)} members
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] border border-[#445566] bg-[#2c3440] text-[#99aabb] transition hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-3 max-h-[60vh] divide-y divide-[#2c3440] overflow-y-auto">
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
      className="mt-5 inline-flex h-9 items-center gap-2 rounded-[3px] border border-[#445566] bg-[#2c3440] px-4 text-xs font-semibold uppercase tracking-wider text-[#d8e0e8] transition hover:text-white disabled:opacity-60"
    >
      {loading ? <BrandLoader className="h-3.5 w-auto" /> : <Activity className="h-3.5 w-3.5" />}
      {children}
    </button>
  )
}

function TabSection({ children, grid = false }: { children: ReactNode; grid?: boolean }) {
  return <section className={grid ? 'grid gap-4 lg:grid-cols-2' : 'space-y-5'}>{children}</section>
}

function EmptyText({ children }: { children: ReactNode }) {
  return <p className="py-2 text-sm text-[#667788]">{children}</p>
}

function FavoriteManagerMount({ profile, onProfileChange }: { profile: Profile; onProfileChange: (profile: Profile) => void }) {
  return (
    <section id="manage-favorites" className="mt-12 scroll-mt-24 border-t border-[#2c3440] pt-8">
      <FavoriteManager profile={profile} onProfileChange={onProfileChange} />
    </section>
  )
}
