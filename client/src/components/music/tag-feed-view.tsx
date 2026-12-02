'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Hash, Heart, RotateCw } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ListCard } from '@/components/lists/list-card'
import { ListLikeButton } from '@/components/lists/list-like-button'
import { ArtistCreditLine } from '@/components/music/artist-credit-line'
import { CoverArt } from '@/components/music/cover-art'
import { LetterboxdStars } from '@/components/music/letterboxd-stars'
import { PosterCard } from '@/components/music/poster-card'
import { ReviewCard } from '@/components/music/review-card'
import { UserAvatar } from '@/components/profile/user-avatar'
import { getPopularTags, getTagFeed } from '@/lib/music-api'
import { releaseHref, tagHref, userHref } from '@/lib/routes'
import { formatDate } from '@/lib/utils'
import type { PopularTagItem, Review, TagFeedData } from '@/types'

type TagTab = 'all' | 'releases' | 'reviews' | 'diary' | 'lists'

interface TagFeedViewProps {
  tag: string
  username?: string
}

export function TagFeedView({ tag, username }: TagFeedViewProps) {
  const decodedTag = decodeURIComponent(tag)
  const decodedUsername = username ? decodeURIComponent(username) : undefined
  const [data, setData] = useState<TagFeedData | null>(null)
  const [popularTags, setPopularTags] = useState<PopularTagItem[]>([])
  const [activeTab, setActiveTab] = useState<TagTab>('all')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      const [feed, popular] = await Promise.all([
        getTagFeed(decodedTag, decodedUsername, 24),
        getPopularTags(16),
      ])
      if (active) {
        setData(feed)
        setPopularTags(popular)
        setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [decodedTag, decodedUsername])

  function handleReviewChange(nextReview: Review) {
    setData((current) =>
      current
        ? {
            ...current,
            reviews: current.reviews.map((review) => (review.id === nextReview.id ? nextReview : review)),
          }
        : current,
    )
  }

  if (loading) {
    return (
      <main className="flex min-h-[70vh] items-center justify-center bg-[#14181c] text-[#99aabb]">
        <BrandLoader className="h-5 w-auto" />
      </main>
    )
  }

  if (!data) {
    return (
      <main className="min-h-screen bg-[#14181c] text-[#99aabb]">
        <div className="mx-auto max-w-[950px] px-4 py-12 sm:px-6">
          <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 p-8">
            <h1 className="font-['TiemposTextWeb',_Georgia,_serif] text-2xl font-bold text-white">
              Tag feed unavailable
            </h1>
            <p className="mt-2 text-sm text-[#99aabb]">We couldn&rsquo;t load items tagged with #{decodedTag}.</p>
            <Link
              href="/explore"
              className="mt-4 inline-flex rounded-[3px] bg-[#00c030] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white"
            >
              Explore community
            </Link>
          </div>
        </div>
      </main>
    )
  }

  const tabs: Array<{ id: TagTab; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'releases', label: `Releases (${data.counts.releases})` },
    { id: 'reviews', label: `Reviews (${data.counts.reviews})` },
    { id: 'diary', label: `Diary (${data.counts.diaryEntries})` },
    { id: 'lists', label: `Lists (${data.counts.lists})` },
  ]

  const totalMatches = data.counts.reviews + data.counts.diaryEntries + data.counts.lists

  return (
    <main
      className="min-h-screen text-[#99aabb]"
      style={{
        backgroundColor: '#14181c',
        backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 220px)',
      }}
    >
      <div className="mx-auto max-w-[950px] px-4 py-8 pb-16 sm:px-6">
        <header className="flex flex-col gap-4 border-b border-[#2c3440] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#40bcf4]">
              <Hash className="h-3.5 w-3.5" />
              {data.scopedUser ? `Tagged by ${data.scopedUser.displayName || data.scopedUser.username}` : 'Community Tag'}
            </p>
            <h1 className="mt-1.5 font-['TiemposTextWeb',_Georgia,_serif] text-[30px] font-bold leading-tight text-white">
              #{data.tag}
            </h1>
            <p className="mt-1.5 text-xs text-[#99aabb]">
              {totalMatches} tagged {totalMatches === 1 ? 'item' : 'items'} across releases, logs, reviews, and lists
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {data.scopedUser ? (
              <>
                <Link
                  href={userHref(data.scopedUser)}
                  className="rounded-[3px] border border-[#445566] bg-[#2c3440] px-3 py-1.5 font-semibold text-[#d8e0e8] transition hover:text-white"
                >
                  ← {data.scopedUser.displayName || data.scopedUser.username}
                </Link>
                <Link
                  href={tagHref(data.tag)}
                  className="rounded-[3px] border border-[#00c030]/40 bg-[#00c030]/15 px-3 py-1.5 font-semibold text-[#9ef0b5] transition hover:bg-[#00c030]/25"
                >
                  View community #{data.tag}
                </Link>
              </>
            ) : null}
          </div>
        </header>

        {popularTags.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-center gap-1.5 border-b border-[#2c3440] pb-4 text-[11px]">
            <span className="mr-1 uppercase tracking-[0.1em] text-[#667788]">Popular tags:</span>
            {popularTags.map((item) => (
              <Link
                key={item.tag}
                href={tagHref(item.tag)}
                className={
                  item.tag === data.tag && !data.scopedUser
                    ? 'rounded-[2px] bg-[#00c030] px-2 py-0.5 font-semibold text-white'
                    : 'rounded-[2px] border border-[#2c3440] bg-[#1f2b38] px-2 py-0.5 text-[#99aabb] transition hover:border-[#445566] hover:text-white'
                }
              >
                {item.tag} <span className="text-[10px] opacity-70">({item.count})</span>
              </Link>
            ))}
          </div>
        ) : null}

        <nav className="mt-4 border-b border-[#456]" aria-label="Tag sections">
          <div className="flex gap-5 overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={
                  activeTab === tab.id
                    ? 'border-b-2 border-[#00c030] py-3 text-xs font-bold uppercase tracking-[0.12em] text-white whitespace-nowrap'
                    : 'border-b-2 border-transparent py-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#667788] transition hover:text-white whitespace-nowrap'
                }
              >
                {tab.label}
              </button>
            ))}
          </div>
        </nav>

        <div className="mt-7 space-y-10">
          {(activeTab === 'all' || activeTab === 'releases') && data.releases.length > 0 ? (
            <section>
              <div className="mb-4 flex items-baseline justify-between border-b border-[#2c3440] pb-2">
                <h2 className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#99aabb]">
                  Tagged Releases
                </h2>
              </div>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
                {data.releases.map((release) => (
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
          ) : null}

          {(activeTab === 'all' || activeTab === 'lists') && data.lists.length > 0 ? (
            <section>
              <div className="mb-4 flex items-baseline justify-between border-b border-[#2c3440] pb-2">
                <h2 className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#99aabb]">
                  Tagged Lists
                </h2>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {data.lists.map((list) => (
                  <ListCard
                    key={list.id}
                    list={list}
                    action={
                      <ListLikeButton
                        listId={list.id}
                        ownerId={list.user.id}
                        initialLikesCount={list.likesCount}
                        initialIsLiked={list.isLiked}
                      />
                    }
                  />
                ))}
              </div>
            </section>
          ) : null}

          {(activeTab === 'all' || activeTab === 'reviews') && data.reviews.length > 0 ? (
            <section>
              <div className="mb-2 flex items-baseline justify-between border-b border-[#2c3440] pb-2">
                <h2 className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#99aabb]">
                  Tagged Reviews
                </h2>
              </div>
              <div className="divide-y divide-[#2c3440]">
                {data.reviews.map((review) => (
                  <ReviewCard key={review.id} review={review} onReviewChange={handleReviewChange} />
                ))}
              </div>
            </section>
          ) : null}

          {(activeTab === 'all' || activeTab === 'diary') && data.diaryEntries.length > 0 ? (
            <section>
              <div className="mb-2 flex items-baseline justify-between border-b border-[#2c3440] pb-2">
                <h2 className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#99aabb]">
                  Tagged Diary Logs
                </h2>
              </div>
              <div className="divide-y divide-[#2c3440]">
                {data.diaryEntries.map((entry) => (
                  <article key={entry.id} className="flex gap-3.5 py-3.5">
                    <Link
                      href={releaseHref(entry.release)}
                      className="block h-14 w-14 shrink-0 overflow-hidden rounded-[2px] border border-[#2c3440]"
                    >
                      <CoverArt title={entry.release.title} artworkUrl={entry.release.artworkUrl} className="h-full w-full rounded-none" />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#667788]">
                        {entry.user ? (
                          <Link href={userHref(entry.user)} className="inline-flex items-center gap-1.5 font-bold text-[#d8e0e8] hover:text-[#40bcf4]">
                            <UserAvatar user={entry.user} className="h-5 w-5" textClassName="text-[9px]" />
                            {entry.user.displayName || entry.user.username}
                          </Link>
                        ) : null}
                        <span>logged</span>
                        <span>·</span>
                        <span>{formatDate(entry.listenedAt)}</span>
                        {entry.rating ? <LetterboxdStars value={entry.rating.value} /> : null}
                        {entry.relisten ? <RotateCw className="h-3 w-3 text-[#40bcf4]" aria-label="Re-listen" /> : null}
                        {entry.release.isLiked ? <Heart className="h-3 w-3 fill-[#ff8000] text-[#ff8000]" aria-label="Liked" /> : null}
                      </div>
                      <Link
                        href={releaseHref(entry.release)}
                        className="mt-1 block truncate font-['TiemposTextWeb',_Georgia,_serif] text-[16px] font-bold text-white hover:text-[#40bcf4]"
                      >
                        {entry.release.title}
                      </Link>
                      <ArtistCreditLine credits={entry.release.artistCredits} className="block truncate text-xs text-[#99aabb]" />
                      {entry.notes ? <p className="mt-1.5 text-xs text-[#99aabb]">{entry.notes}</p> : null}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {totalMatches === 0 ? (
            <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/40 p-6 text-sm text-[#99aabb]">
              Nothing has been tagged with <strong className="text-white">#{data.tag}</strong> yet.
            </div>
          ) : null}
        </div>
      </div>
    </main>
  )
}
