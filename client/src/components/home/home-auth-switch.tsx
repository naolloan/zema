'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { AlignLeft, Heart, RotateCw } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { HomePopularLists } from '@/components/home/home-popular-lists'
import { HomeReviewCard } from '@/components/home/home-review-card'
import { LetterboxdStars } from '@/components/music/letterboxd-stars'
import { PosterCard } from '@/components/music/poster-card'
import { UserAvatar } from '@/components/profile/user-avatar'
import { getActivityFeed, getHomeDashboard } from '@/lib/auth-api'
import { getPopularLists, getReleases } from '@/lib/music-api'
import { listHref, releaseHref, userHref } from '@/lib/routes'
import { formatDateTime, formatRatingValue } from '@/lib/utils'
import { useAuthStore } from '@/store/auth-store'
import type { ActivityItem, HomeDashboardData, List, RecentFriendRelease, Release } from '@/types'

interface HomeAuthSwitchProps {
  children: ReactNode
}

export function HomeAuthSwitch({ children }: HomeAuthSwitchProps) {
  const user = useAuthStore((state) => state.user)
  const hydrated = useAuthStore((state) => state.hydrated)
  const hydrate = useAuthStore((state) => state.hydrate)

  useEffect(() => {
    if (!hydrated) {
      void hydrate()
    }
  }, [hydrated, hydrate])

  if (!hydrated || !user) {
    return <>{children}</>
  }

  return <LoggedInHomeDashboard />
}

function LoggedInHomeDashboard() {
  const user = useAuthStore((state) => state.user)
  const [dashboard, setDashboard] = useState<HomeDashboardData | null>(null)
  const [fallbackPopular, setFallbackPopular] = useState<Release[]>([])
  const [popularLists, setPopularLists] = useState<List[]>([])
  const [activity, setActivity] = useState<ActivityItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')

    Promise.all([
      getHomeDashboard(),
      getPopularLists(3),
      getActivityFeed('all', 8),
      getReleases({ sort: 'popular', limit: 6 }),
    ])
      .then(([homeData, listsData, feedData, catalogPopular]) => {
        if (!active) return
        setDashboard(homeData)
        setPopularLists(listsData)
        setActivity(feedData.data)
        setFallbackPopular(catalogPopular?.data ?? [])
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load your dashboard.')
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [])

  if (loading) {
    return (
      <main className="min-h-screen bg-[#14181c] text-white">
        <div className="mx-auto flex max-w-[950px] items-center justify-center px-4 py-28">
          <div className="flex items-center gap-3 text-sm text-[#99aabb]">
            <BrandLoader className="h-4 w-auto" />
            Loading your dashboard...
          </div>
        </div>
      </main>
    )
  }

  const popularItems = dashboard?.popularThisWeek.items?.length
    ? dashboard.popularThisWeek.items.map((item) => item.release)
    : fallbackPopular
  const justReviewed = dashboard?.justReviewed ?? []
  const popularReviews = dashboard?.popularReviews ?? []
  const recentByFriends = dashboard?.recentByFriends ?? []
  const displayName = user?.displayName || user?.username || 'listener'

  return (
    <main className="min-h-screen bg-[#14181c] text-white">
      <div className="mx-auto max-w-[950px] px-4 pb-16 pt-20 sm:px-6">
        {/* Letterboxd Signed-in Greeting */}
        <section className="pb-8 pt-4 text-center">
          <h1 className="font-['TiemposTextWeb',_Georgia,_serif] text-[24px] font-normal leading-[1.35] text-[#99aabb] sm:text-[26px]">
            Welcome back,{' '}
            <Link
              href={user ? userHref(user) : '/profile'}
              className="border-b border-[#667788]/50 text-white transition hover:border-white"
            >
              {displayName}
            </Link>
            . Here&apos;s what your friends have been listening to…
          </h1>
        </section>

        {error ? (
          <div className="mb-8 rounded-[3px] border border-[#ff8000]/40 bg-[#ff8000]/10 px-4 py-3 text-sm text-[#ffd2a6]">
            {error}
          </div>
        ) : null}

        {/* New From Friends — Letterboxd 6-poster top strip */}
        <section className="mb-10">
          <div className="mb-3 flex items-baseline justify-between border-b border-[#445566]/55 pb-2">
            <h2 className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[12px] font-normal uppercase tracking-[0.12em] text-[#99aabb]">
              New from friends
            </h2>
            <Link
              href="/activity"
              className="text-[11px] uppercase tracking-[0.1em] text-[#667788] transition hover:text-[#40bcf4]"
            >
              All Activity
            </Link>
          </div>

          {recentByFriends.length ? (
            <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 md:grid-cols-6">
              {recentByFriends.slice(0, 6).map((entry) => (
                <FriendPoster key={`${entry.release.id}-${entry.listenedAt}`} entry={entry} />
              ))}
            </div>
          ) : (
            <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 px-5 py-6 text-center">
              <p className="text-sm text-[#99aabb]">
                Follow members to see their latest listens, ratings, and reviews across your home shelf.
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-3">
                <Link
                  href="/members"
                  className="inline-flex items-center rounded-[3px] bg-[#00c030] px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629]"
                >
                  Browse Members
                </Link>
                <Link
                  href="/releases"
                  className="inline-flex items-center rounded-[3px] border border-[#445566] bg-[#2c3440] px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#d8e0e8] transition hover:text-white"
                >
                  Explore Releases
                </Link>
              </div>
            </div>
          )}
        </section>

        {/* Popular This Week — 6-poster strip */}
        <section className="mb-10">
          <div className="mb-3 flex items-baseline justify-between border-b border-[#445566]/55 pb-2">
            <h2 className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[12px] font-normal uppercase tracking-[0.12em] text-[#99aabb]">
              Popular this week
            </h2>
            <Link
              href="/lists/official/popular-this-week"
              className="text-[11px] uppercase tracking-[0.1em] text-[#667788] transition hover:text-[#40bcf4]"
            >
              More
            </Link>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {popularItems.slice(0, 6).map((release) => (
              <PosterCard
                key={release.id}
                release={release}
                variant="letterboxd"
                showDetails={false}
                aspectRatio="poster"
              />
            ))}
          </div>
        </section>

        {/* Just Reviewed — compact 12-poster strip */}
        {justReviewed.length > 0 ? (
          <section className="mb-10">
            <div className="mb-3 flex items-baseline justify-between border-b border-[#445566]/55 pb-2">
              <h2 className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[12px] font-normal uppercase tracking-[0.12em] text-[#99aabb]">
                Just reviewed
              </h2>
              <Link
                href="/releases"
                className="text-[11px] uppercase tracking-[0.1em] text-[#667788] transition hover:text-[#40bcf4]"
              >
                Releases
              </Link>
            </div>

            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-12">
              {justReviewed.slice(0, 12).map((review) => (
                <PosterCard
                  key={review.id}
                  release={review.release}
                  variant="reviewed"
                  showDetails={false}
                  aspectRatio="poster"
                />
              ))}
            </div>
          </section>
        ) : null}

        {/* Lower 2-column Letterboxd Body: Popular Reviews + Popular Lists & Activity */}
        <section className="grid grid-cols-1 gap-10 md:grid-cols-[1fr_260px] lg:grid-cols-[1fr_300px]">
          <div className="min-w-0">
            <div className="mb-2 flex items-baseline justify-between border-b border-[#445566]/55 pb-2">
              <h2 className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[12px] font-normal uppercase tracking-[0.12em] text-[#99aabb]">
                Popular reviews this week
              </h2>
              <Link
                href="/releases"
                className="text-[11px] uppercase tracking-[0.1em] text-[#667788] transition hover:text-[#40bcf4]"
              >
                More
              </Link>
            </div>

            {popularReviews.length ? (
              <div className="divide-y divide-[#2c3440]">
                {popularReviews.map((review) => (
                  <HomeReviewCard key={review.id} review={review} />
                ))}
              </div>
            ) : (
              <p className="py-6 text-sm text-[#667788]">No popular reviews this week yet.</p>
            )}
          </div>

          <aside className="space-y-8">
            <div>
              <div className="mb-3 flex items-baseline justify-between border-b border-[#445566]/55 pb-2">
                <h2 className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[12px] font-normal uppercase tracking-[0.12em] text-[#99aabb]">
                  Popular lists
                </h2>
                <Link
                  href="/lists"
                  className="text-[11px] uppercase tracking-[0.1em] text-[#667788] transition hover:text-[#40bcf4]"
                >
                  More
                </Link>
              </div>
              {popularLists.length ? (
                <HomePopularLists lists={popularLists} columns={1} />
              ) : (
                <p className="py-3 text-xs text-[#667788]">No popular lists yet.</p>
              )}
            </div>

            <div>
              <div className="mb-3 flex items-baseline justify-between border-b border-[#445566]/55 pb-2">
                <h2 className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[12px] font-normal uppercase tracking-[0.12em] text-[#99aabb]">
                  Recent activity
                </h2>
                <Link
                  href="/activity"
                  className="text-[11px] uppercase tracking-[0.1em] text-[#667788] transition hover:text-[#40bcf4]"
                >
                  View all
                </Link>
              </div>

              {activity.length ? (
                <div className="divide-y divide-[#2c3440]/80">
                  {activity.slice(0, 6).map((item) => (
                    <CompactActivityRow key={item.id} item={item} />
                  ))}
                </div>
              ) : (
                <p className="py-3 text-xs text-[#667788]">
                  Recent listens, ratings, and lists from your network will appear here.
                </p>
              )}
            </div>
          </aside>
        </section>
      </div>
    </main>
  )
}

function FriendPoster({ entry }: { entry: RecentFriendRelease }) {
  const primaryUser = entry.users[0]
  const extraFriends = Math.max(0, entry.users.length - 1)

  return (
    <div className="group flex flex-col">
      <div className="overflow-hidden rounded-t-[3px] border border-[#2c3440] transition-colors group-hover:border-[#00c030]">
        <PosterCard
          release={entry.release}
          variant="letterboxd"
          showDetails={false}
          aspectRatio="poster"
        />
      </div>

      {/* Letterboxd friend attribution & rating/heart/relisten strip */}
      <div className="rounded-b-[3px] border-x border-b border-[#2c3440] bg-[#1f2b38]/90 px-2 py-1.5">
        {primaryUser ? (
          <div className="flex items-center gap-1.5">
            <Link href={userHref(primaryUser)} className="flex min-w-0 flex-1 items-center gap-1.5 hover:text-white">
              <UserAvatar user={primaryUser} className="h-4 w-4 shrink-0" textClassName="text-[8px]" />
              <span className="truncate text-[11px] font-semibold text-[#bcd] transition hover:text-white">
                {primaryUser.displayName || primaryUser.username}
              </span>
            </Link>
            {extraFriends > 0 ? (
              <span className="shrink-0 text-[10px] font-medium text-[#667788]">+{extraFriends}</span>
            ) : null}
          </div>
        ) : null}

        <div className="mt-1 flex min-h-[14px] items-center gap-1.5 text-[11px] text-[#99aabb]">
          {entry.ratingValue ? (
            <LetterboxdStars value={entry.ratingValue} />
          ) : null}
          {entry.isLiked ? (
            <Heart className="h-2.5 w-2.5 fill-[#ff8000] text-[#ff8000]" aria-label="Liked" />
          ) : null}
          {entry.relisten ? (
            <RotateCw className="h-2.5 w-2.5 text-[#40bcf4]" aria-label="Re-listen" />
          ) : null}
          {entry.hasReview ? (
            <Link
              href={releaseHref(entry.release)}
              className="text-[#99aabb] transition hover:text-white"
              aria-label="Read review"
              title="Reviewed"
            >
              <AlignLeft className="h-2.5 w-2.5" />
            </Link>
          ) : null}
          {!entry.ratingValue && !entry.isLiked && !entry.relisten && !entry.hasReview ? (
            <span className="text-[10px] text-[#667788]">Listened</span>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function CompactActivityRow({ item }: { item: ActivityItem }) {
  const targetRelease = item.release ? (
    <Link href={releaseHref(item.release)} className="font-semibold text-white transition hover:text-[#40bcf4]">
      {item.release.title}
    </Link>
  ) : null

  const targetList = item.list ? (
    <Link href={listHref(item.list)} className="font-semibold text-white transition hover:text-[#40bcf4]">
      {item.list.title}
    </Link>
  ) : null

  let verb: ReactNode = 'updated their shelf'
  if (item.type === 'RATING') {
    verb = (
      <>
        rated {targetRelease}{' '}
        {item.ratingValue ? (
          <span className="text-[#00c030]">{formatRatingValue(item.ratingValue)}★</span>
        ) : null}
      </>
    )
  } else if (item.type === 'REVIEW') {
    verb = <>reviewed {targetRelease}</>
  } else if (item.type === 'RELEASE_LIKE') {
    verb = <>liked {targetRelease}</>
  } else if (item.type === 'REVIEW_LIKE') {
    verb = (
      <>
        liked{' '}
        {item.subjectUser ? (
          <Link href={userHref(item.subjectUser)} className="font-semibold text-white transition hover:text-[#40bcf4]">
            {item.subjectUser.displayName || item.subjectUser.username}
          </Link>
        ) : (
          'a member'
        )}
        &apos;s review of {targetRelease}
      </>
    )
  } else if (item.type === 'LOG' || item.type === 'LISTEN') {
    verb = <>listened to {targetRelease}</>
  } else if (item.type === 'WATCHLIST_ADD') {
    verb = <>added {targetRelease} to watchlist</>
  } else if (item.type === 'LIST_CREATE' || item.type === 'LIST_LIKE') {
    verb = (
      <>
        {item.type === 'LIST_LIKE' ? 'liked' : 'created'} {targetList}
      </>
    )
  } else if (item.type === 'FOLLOW' && item.subjectUser) {
    verb = (
      <>
        followed{' '}
        <Link href={userHref(item.subjectUser)} className="font-semibold text-white transition hover:text-[#40bcf4]">
          {item.subjectUser.displayName || item.subjectUser.username}
        </Link>
      </>
    )
  }

  return (
    <div className="flex items-start gap-2.5 py-2.5 text-xs">
      <Link href={userHref(item.actor)} className="mt-0.5 shrink-0">
        <UserAvatar user={item.actor} className="h-6 w-6" textClassName="text-[10px]" />
      </Link>
      <div className="min-w-0 flex-1 leading-relaxed text-[#99aabb]">
        <Link href={userHref(item.actor)} className="font-semibold text-[#d8e0e8] transition hover:text-white">
          {item.actor.displayName || item.actor.username}
        </Link>{' '}
        {verb}
        <div className="mt-0.5 text-[11px] text-[#667788]">{formatDateTime(item.createdAt)}</div>
      </div>
    </div>
  )
}
