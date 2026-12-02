'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Activity, Heart, RotateCw } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ArtistCreditLine } from '@/components/music/artist-credit-line'
import { CoverArt } from '@/components/music/cover-art'
import { LetterboxdStars } from '@/components/music/letterboxd-stars'
import { UserAvatar } from '@/components/profile/user-avatar'
import { getRecentDiaryEntries } from '@/lib/music-api'
import { releaseHref, userHref } from '@/lib/routes'
import { formatDate } from '@/lib/utils'
import type { DiaryEntry } from '@/types'

export default function ActivityPage() {
  const [entries, setEntries] = useState<DiaryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [total, setTotal] = useState(0)

  useEffect(() => {
    async function loadInitial() {
      setLoading(true)
      const response = await getRecentDiaryEntries(15, 0)
      setEntries(response?.data || [])
      setTotal(response?.pagination.total || 0)
      setLoading(false)
    }

    void loadInitial()
  }, [])

  async function handleLoadMore() {
    setLoadingMore(true)
    const response = await getRecentDiaryEntries(15, entries.length)
    if (response?.data?.length) {
      setEntries((current) => [...current, ...response.data])
      setTotal(response.pagination.total)
    }
    setLoadingMore(false)
  }

  return (
    <main
      className="min-h-screen text-[#99aabb]"
      style={{
        backgroundColor: '#14181c',
        backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 220px)',
      }}
    >
      <div className="mx-auto flex max-w-[950px] flex-col gap-6 px-4 py-8 pb-16 sm:px-6">
        <header className="flex flex-col gap-3 border-b border-[#2c3440] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#667788]">Activity</p>
            <h1 className="mt-1.5 font-['TiemposTextWeb',_Georgia,_serif] text-[30px] font-bold leading-tight text-white">
              Recently heard
            </h1>
            <p className="mt-2 text-sm text-[#99aabb]">
              The latest listening logs and reviews from listeners across Zeማa.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <Link
              href="/reviews"
              className="rounded-[3px] border border-[#445566] bg-[#2c3440] px-3 py-1.5 font-semibold uppercase tracking-wider text-[#d8e0e8] transition hover:text-white"
            >
              Community Reviews
            </Link>
            <Link
              href="/diary"
              className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38] px-3 py-1.5 font-semibold uppercase tracking-wider text-[#99aabb] transition hover:text-white"
            >
              Your Diary
            </Link>
          </div>
        </header>

        {loading ? (
          <div className="flex min-h-[36vh] items-center justify-center text-[#99aabb]">
            <BrandLoader className="h-5 w-auto" />
          </div>
        ) : entries.length ? (
          <section>
            <div className="border-b border-[#456] pb-[6px]">
              <h2 className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#99aabb]">
                Recent Community Logs
              </h2>
            </div>

            <div className="divide-y divide-[#2c3440]">
              {entries.map((entry) => {
                const targetReleaseHref = releaseHref(entry.release)
                const actorHref = entry.user ? userHref(entry.user) : null
                const year = entry.release.releaseDate ? new Date(entry.release.releaseDate).getUTCFullYear() : null
                const activeRating = entry.rating?.value ?? null
                const likedRelease = Boolean(entry.review?.reviewerLikedRelease || entry.release.isLiked)

                return (
                  <article key={entry.id} className="flex gap-4 py-4">
                    <Link
                      href={targetReleaseHref}
                      className="block h-[76px] w-[76px] shrink-0 overflow-hidden rounded-[3px] border border-[#2c3440] bg-[#1f2b38] transition hover:border-[#00c030]"
                    >
                      <CoverArt title={entry.release.title} artworkUrl={entry.release.artworkUrl} className="h-full w-full rounded-none" />
                    </Link>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#667788]">
                        {entry.user && actorHref ? (
                          <Link href={actorHref} className="inline-flex items-center gap-1.5 font-bold text-[#d8e0e8] hover:text-[#40bcf4]">
                            <UserAvatar user={entry.user} className="h-5 w-5" textClassName="text-[9px]" />
                            {entry.user.displayName || entry.user.username}
                          </Link>
                        ) : null}
                        <span>logged</span>
                        <span>·</span>
                        <span>{formatDate(entry.listenedAt)}</span>
                        {entry.relisten ? (
                          <span className="inline-flex items-center gap-1 text-[#00c030]" title="Re-listen">
                            <RotateCw className="h-3 w-3" />
                          </span>
                        ) : null}
                        {likedRelease ? (
                          <Heart className="h-3 w-3 fill-[#ff8000] text-[#ff8000]" aria-label="Liked" />
                        ) : null}
                        {activeRating ? <LetterboxdStars value={activeRating} /> : null}
                      </div>

                      <div className="mt-1 flex flex-wrap items-baseline gap-2">
                        <Link
                          href={targetReleaseHref}
                          className="font-['TiemposTextWeb',_Georgia,_serif] text-[18px] font-bold text-white transition hover:text-[#40bcf4]"
                        >
                          {entry.release.title}
                        </Link>
                        {year ? <span className="text-xs text-[#667788]">{year}</span> : null}
                      </div>

                      <ArtistCreditLine credits={entry.release.artistCredits} className="mt-0.5 block text-xs text-[#99aabb]" />

                      {entry.notes ? (
                        <p className="mt-2 text-sm leading-relaxed text-[#99aabb]">{entry.notes}</p>
                      ) : null}

                      {entry.review ? (
                        <div className="mt-2.5 border-l-2 border-[#40bcf4]/50 pl-3">
                          <p className="font-['TiemposTextWeb',_Georgia,_serif] text-sm leading-relaxed text-[#d8e0e8]">
                            {entry.review.content}
                          </p>
                          <Link
                            href={`/reviews/${entry.review.id}`}
                            className="mt-1 inline-block text-[11px] font-semibold uppercase tracking-wider text-[#40bcf4] hover:text-white"
                          >
                            Open review →
                          </Link>
                        </div>
                      ) : null}
                    </div>
                  </article>
                )
              })}
            </div>

            {entries.length < total ? (
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="mt-4 inline-flex items-center gap-2 rounded-[3px] border border-[#303840] bg-[#283038] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#99aabb] transition hover:text-white disabled:opacity-60"
              >
                {loadingMore ? <BrandLoader className="h-3.5 w-auto" /> : <Activity className="h-3.5 w-3.5" />}
                Load more activity
              </button>
            ) : null}
          </section>
        ) : (
          <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/40 p-6 text-sm text-[#99aabb]">
            No listening activity yet.
          </div>
        )}
      </div>
    </main>
  )
}
