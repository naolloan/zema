'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { CalendarDays, Heart, ListMusic, MessageCircle, Star, UserPlus } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { PosterCard } from '@/components/music/poster-card'
import { ReviewCard } from '@/components/music/review-card'
import { UserAvatar } from '@/components/profile/user-avatar'
import { getActivityFeed, getHomeDashboard } from '@/lib/auth-api'
import { listHref, releaseHref, userHref } from '@/lib/routes'
import { formatDateTime, formatRatingValue } from '@/lib/utils'
import { useAuthStore } from '@/store/auth-store'
import type { ActivityFilter, ActivityItem, HomeDashboardData, RecentFriendRelease } from '@/types'

const activityTabs: Array<{ value: ActivityFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'reviews', label: 'Reviews' },
  { value: 'ratings', label: 'Ratings' },
  { value: 'lists', label: 'Lists' },
  { value: 'likes', label: 'Likes' },
]

export function HomeAuthSwitch({ children }: { children: ReactNode }) {
  const { user, hydrated, hydrate } = useAuthStore((state) => ({
    user: state.user,
    hydrated: state.hydrated,
    hydrate: state.hydrate,
  }))

  useEffect(() => {
    if (!hydrated) hydrate()
  }, [hydrate, hydrated])

  if (!hydrated || !user) {
    return <>{children}</>
  }

  return <LoggedInHomeDashboard />
}

function LoggedInHomeDashboard() {
  const [dashboard, setDashboard] = useState<HomeDashboardData | null>(null)
  const [activity, setActivity] = useState<ActivityItem[]>([])
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all')
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [activityLoading, setActivityLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  useEffect(() => {
    async function loadDashboard() {
      setLoading(true)
      try {
        const [dashboardData, activityData] = await Promise.all([
          getHomeDashboard(),
          getActivityFeed(activityFilter, 15),
        ])
        setDashboard(dashboardData)
        setActivity(activityData.data)
        setNextCursor(activityData.pagination.nextCursor)
        setHasMore(activityData.pagination.hasMore)
      } finally {
        setLoading(false)
      }
    }

    loadDashboard()
  }, [])

  useEffect(() => {
    async function loadActivityTab() {
      if (loading) return
      setActivityLoading(true)
      try {
        const activityData = await getActivityFeed(activityFilter, 15)
        setActivity(activityData.data)
        setNextCursor(activityData.pagination.nextCursor)
        setHasMore(activityData.pagination.hasMore)
      } finally {
        setActivityLoading(false)
      }
    }

    loadActivityTab()
  }, [activityFilter, loading])

  async function handleLoadMoreActivity() {
    if (!hasMore || !nextCursor || loadingMore) return
    setLoadingMore(true)
    try {
      const activityData = await getActivityFeed(activityFilter, 15, nextCursor)
      setActivity((current) => [...current, ...activityData.data])
      setNextCursor(activityData.pagination.nextCursor)
      setHasMore(activityData.pagination.hasMore)
    } finally {
      setLoadingMore(false)
    }
  }

  const popularItems = dashboard?.popularThisWeek.items ?? []
  const justReviewed = dashboard?.justReviewed ?? []
  const popularReviews = dashboard?.popularReviews ?? []
  const recentByFriends = dashboard?.recentByFriends ?? []

  return (
    <main className="min-h-screen bg-[#14181c] text-white">
      <div className="mx-auto max-w-[950px] px-4 py-20 sm:px-6">
        <section className="border-b border-white/10 pb-7">
          <h1 className="font-['Georgia',_'Times_New_Roman',_serif] text-[30px] font-bold leading-tight text-white">
            Incoming Activity
          </h1>
          <p className="mt-2 text-[14px] leading-6 text-[#89a]">
            Recent reviews, logs, ratings, lists and likes from people you follow.
          </p>
        </section>

        {loading ? (
          <div className="flex min-h-[50vh] items-center justify-center text-white/60">
            <BrandLoader className="h-5 w-auto" />
          </div>
        ) : (
          <div className="space-y-12 py-8">
            <section>
              <div className="flex flex-col gap-4 border-b border-white/10 pb-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex flex-wrap gap-4">
                  {activityTabs.map((tab) => (
                    <button
                      key={tab.value}
                      type="button"
                      onClick={() => setActivityFilter(tab.value)}
                      className={activityFilter === tab.value ? 'text-[13px] font-bold uppercase tracking-[0.975px] text-white' : 'text-[13px] font-normal uppercase tracking-[0.975px] text-[#678] transition hover:text-white'}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                {activityLoading ? <span className="text-[13px] uppercase tracking-[0.975px] text-[#678]">Updating...</span> : null}
              </div>

              <div className="divide-y divide-white/8">
                {activity.length ? activity.map((item) => <ActivityFeedRow key={item.id} item={item} />) : (
                  <p className="py-6 text-sm text-[#89a]">Follow a few members to fill this feed.</p>
                )}
              </div>

              {hasMore ? (
                <button
                  type="button"
                  onClick={handleLoadMoreActivity}
                  disabled={loadingMore}
                  className="mt-5 inline-flex h-10 items-center gap-2 rounded bg-[#28323c] px-4 text-sm font-bold text-[#def] transition hover:bg-[#33414d] disabled:opacity-60"
                >
                  {loadingMore ? <BrandLoader className="h-4 w-auto" /> : null}
                  More activity
                </button>
              ) : null}
            </section>

            <PosterRail title="Popular This Week" href="/lists/official/popular-this-week">
              {popularItems.slice(0, 8).map(({ release }) => <PosterCard key={release.id} release={release} />)}
            </PosterRail>

            <PosterRail title="Just Reviewed" href="/reviews">
              {justReviewed.slice(0, 8).map((review) => <PosterCard key={review.id} release={review.release} />)}
            </PosterRail>

            <section>
              <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#678]">Popular Reviews</span>
                <Link href="/reviews" className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#678] transition hover:text-white">More</Link>
              </div>
              <div>
                {popularReviews.length ? popularReviews.map((review) => (
                  <ReviewCard key={review.id} review={review} />
                )) : <p className="py-4 text-sm text-[#89a]">No popular reviews this week yet.</p>}
              </div>
            </section>

            <section>
              <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#678]">Recent by Friends</span>
                <Link href="/activity" className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#678] transition hover:text-white">More</Link>
              </div>
              {recentByFriends.length ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
                  {recentByFriends.map((entry) => <FriendPoster key={entry.release.id} entry={entry} />)}
                </div>
              ) : (
                <p className="py-4 text-sm text-[#89a]">No friend logs yet.</p>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  )
}

function PosterRail({ title, href, children }: { title: string; href: string; children: ReactNode }) {
  return (
    <section>
      <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-2">
        <span className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#678]">{title}</span>
        <Link href={href} className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#678] transition hover:text-white">More</Link>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">{children}</div>
    </section>
  )
}

function ActivityFeedRow({ item }: { item: ActivityItem }) {
  const href = item.release ? releaseHref(item.release) : item.list ? listHref(item.list) : item.subjectUser ? userHref(item.subjectUser) : '/activity'
  const icon = getActivityIcon(item)
  const text = getActivityText(item)

  return (
    <Link href={href} className="flex gap-3 py-4 transition hover:bg-white/[0.025]">
      <UserAvatar user={item.actor} className="h-10 w-10 shrink-0" textClassName="text-[11px]" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 text-sm leading-6 text-[#def]">
          <span className="font-bold">{item.actor.displayName || item.actor.username}</span>
          <span className="text-[#89a]">{text}</span>
          {icon}
        </div>
        {item.review ? <p className="mt-1 line-clamp-2 text-sm leading-6 text-[#9ab]">{item.review.content}</p> : null}
        <p className="mt-1 text-xs uppercase tracking-[0.16em] text-[#678]">{formatDateTime(item.createdAt)}</p>
      </div>
    </Link>
  )
}

function getActivityIcon(item: ActivityItem) {
  if (item.type === 'RATING') return <Star className="h-3.5 w-3.5 fill-current text-[#f0b429]" />
  if (item.type === 'LOG' || item.type === 'LISTEN') return <CalendarDays className="h-3.5 w-3.5 text-[#00c030]" />
  if (item.type.includes('LIKE')) return <Heart className="h-3.5 w-3.5 fill-current text-[#ff8000]" />
  if (item.type === 'LIST_CREATE') return <ListMusic className="h-3.5 w-3.5 text-[#40bcf4]" />
  if (item.type === 'FOLLOW') return <UserPlus className="h-3.5 w-3.5 text-[#40bcf4]" />
  return <MessageCircle className="h-3.5 w-3.5 text-[#40bcf4]" />
}

function getActivityText(item: ActivityItem) {
  if (item.type === 'REVIEW') return `reviewed ${item.release?.title || 'a release'}`
  if (item.type === 'LOG') return `logged ${item.release?.title || 'a release'}`
  if (item.type === 'LISTEN') return `listened to ${item.release?.title || 'a release'}`
  if (item.type === 'RATING') return `rated ${item.release?.title || 'a release'} ${item.ratingValue ? formatRatingValue(item.ratingValue) : ''}`
  if (item.type === 'LIST_CREATE') return `made a list${item.list ? `, ${item.list.title}` : ''}`
  if (item.type === 'FOLLOW') return `followed ${item.subjectUser?.displayName || item.subjectUser?.username || 'someone'}`
  if (item.type === 'WATCHLIST_ADD') return `added ${item.release?.title || 'a release'} to watchlist`
  if (item.type === 'REVIEW_LIKE') return `liked a review${item.release ? ` of ${item.release.title}` : ''}`
  if (item.type === 'RELEASE_LIKE') return `liked ${item.release?.title || 'a release'}`
  if (item.type === 'LIST_LIKE') return `liked a list${item.list ? `, ${item.list.title}` : ''}`
  return 'was active'
}

function FriendPoster({ entry }: { entry: RecentFriendRelease }) {
  const visibleUsers = entry.users.slice(0, 3)

  return (
    <div className="relative">
      <PosterCard release={entry.release} />
      <div className="absolute -bottom-2 left-2 flex -space-x-2">
        {visibleUsers.map((user) => (
          <UserAvatar key={user.id} user={user} className="h-7 w-7 border-2 border-[#14181c]" textClassName="text-[9px]" />
        ))}
      </div>
    </div>
  )
}
