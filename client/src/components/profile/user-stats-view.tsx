'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { BarChart3, Calendar, Disc3, Hash, Heart, ListMusic, MessageSquare, RotateCw, Star } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { PosterCard } from '@/components/music/poster-card'
import { RatingHistogram } from '@/components/music/rating-histogram'
import { UserAvatar } from '@/components/profile/user-avatar'
import { getUserStats } from '@/lib/music-api'
import { artistHref, tagHref, userHref } from '@/lib/routes'
import type { UserStatsData } from '@/types'

interface UserStatsViewProps {
  profileId: string
  embedded?: boolean
}

export function UserStatsView({ profileId, embedded = false }: UserStatsViewProps) {
  const [selectedYear, setSelectedYear] = useState<number | undefined>(undefined)
  const [stats, setStats] = useState<UserStatsData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      const res = await getUserStats(profileId, selectedYear)
      if (active) {
        setStats(res)
        setLoading(false)
      }
    }
    if (profileId) {
      void load()
    }
    return () => {
      active = false
    }
  }, [profileId, selectedYear])

  const content = loading ? (
    <div className="flex min-h-[260px] items-center justify-center text-[#99aabb]">
      <BrandLoader className="h-5 w-auto" />
    </div>
  ) : !stats ? (
    <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/40 p-6 text-sm text-[#99aabb]">
      Stats unavailable for this member.
    </div>
  ) : (
    <div className="space-y-8">
      {/* Header + Year Switcher */}
      <div className="flex flex-col gap-4 border-b border-[#456] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-3">
          {!embedded ? (
            <Link href={userHref(stats.user)} className="shrink-0">
              <UserAvatar user={stats.user} className="h-12 w-12" textClassName="text-sm" />
            </Link>
          ) : null}
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#40bcf4]">
              <BarChart3 className="h-3.5 w-3.5" />
              {selectedYear ? `${selectedYear} Year in Music` : 'All-Time Listening Stats'}
            </p>
            <h2 className="mt-1 font-['TiemposTextWeb',_Georgia,_serif] text-[24px] font-bold text-white">
              {stats.user.displayName || stats.user.username}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 text-xs text-[#99aabb]">
            <span className="uppercase tracking-wider text-[#667788]">Year</span>
            <select
              value={selectedYear ?? 'all'}
              onChange={(event) => {
                const val = event.target.value
                setSelectedYear(val === 'all' ? undefined : Number.parseInt(val, 10))
              }}
              className="h-8 rounded-[3px] border border-[#445566] bg-[#14181c] px-2.5 text-xs text-white outline-none focus:border-[#00c030]"
            >
              <option value="all" className="bg-[#14181c] text-white">All Time</option>
              {stats.availableYears.map((yr) => (
                <option key={yr} value={yr} className="bg-[#14181c] text-white">
                  {yr}
                </option>
              ))}
            </select>
          </label>
          {!embedded ? (
            <Link
              href={userHref(stats.user)}
              className="rounded-[3px] border border-[#445566] bg-[#2c3440] px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#d8e0e8] transition hover:text-white"
            >
              ← Profile
            </Link>
          ) : null}
        </div>
      </div>

      {/* Headline Metrics Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        <MetricTile icon={<Disc3 className="h-3.5 w-3.5 text-[#00c030]" />} label="Releases" value={stats.totals.listenedReleases} />
        <MetricTile icon={<Calendar className="h-3.5 w-3.5 text-[#40bcf4]" />} label="Diary Logs" value={stats.totals.diaryLogs} />
        <MetricTile icon={<MessageSquare className="h-3.5 w-3.5 text-[#99aabb]" />} label="Reviews" value={stats.totals.reviews} />
        <MetricTile icon={<Star className="h-3.5 w-3.5 text-[#00c030]" />} label="Ratings" value={stats.totals.ratings} />
        <MetricTile icon={<Heart className="h-3.5 w-3.5 text-[#ff8000]" />} label="Likes" value={stats.totals.likedReleases} />
        <MetricTile icon={<RotateCw className="h-3.5 w-3.5 text-[#40bcf4]" />} label="Re-listens" value={stats.totals.relistens} />
        <MetricTile icon={<ListMusic className="h-3.5 w-3.5 text-[#99aabb]" />} label="Lists" value={stats.totals.lists} />
      </div>

      {/* Monthly Rhythm + Rating Distribution */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/55 p-5">
          <div className="mb-4 flex items-baseline justify-between border-b border-[#2c3440] pb-2">
            <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#99aabb]">
              Monthly Diary Rhythm ({stats.monthlyYear})
            </h3>
          </div>
          {(() => {
            const maxMonth = Math.max(...stats.monthlyLogs.map((m) => m.count), 1)
            return (
              <div className="grid h-36 grid-cols-12 items-end gap-1.5 pt-4">
                {stats.monthlyLogs.map((item) => {
                  const pct = Math.round((item.count / maxMonth) * 100)
                  return (
                    <div key={item.month} className="group flex h-full flex-col items-center justify-end gap-1.5">
                      <span className="text-[10px] tabular-nums text-[#667788] group-hover:text-white">
                        {item.count > 0 ? item.count : ''}
                      </span>
                      <div className="flex w-full flex-1 items-end rounded-[2px] bg-[#14181c] p-0.5">
                        <div
                          className={`w-full rounded-[1px] transition-all ${
                            item.count > 0 ? 'bg-[#40bcf4] group-hover:bg-[#00c030]' : 'bg-[#2c3440]/40'
                          }`}
                          style={{ height: `${item.count > 0 ? Math.max(pct, 10) : 6}%` }}
                          title={`${item.month} ${stats.monthlyYear}: ${item.count} logs`}
                        />
                      </div>
                      <span className="text-[9px] uppercase text-[#667788]">{item.month.slice(0, 1)}</span>
                    </div>
                  )
                })}
              </div>
            )
          })()}
        </section>

        <section className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/55 p-5">
          <div className="mb-4 flex items-baseline justify-between border-b border-[#2c3440] pb-2">
            <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#99aabb]">
              Ratings Spread
            </h3>
          </div>
          <RatingHistogram
            distribution={stats.ratingHistogram.map((b) => b.count)}
            totalRatings={stats.totals.ratings}
            averageRating={stats.totals.averageRating || null}
          />
        </section>
      </div>

      {/* Top Genres & Release Decades */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/55 p-5">
          <div className="mb-4 flex items-baseline justify-between border-b border-[#2c3440] pb-2">
            <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#99aabb]">
              Top Genres
            </h3>
          </div>
          {stats.topGenres.length ? (
            <div className="space-y-2.5">
              {(() => {
                const maxGenre = Math.max(...stats.topGenres.map((g) => g.count), 1)
                return stats.topGenres.map((item) => (
                  <div key={item.genre} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <Link
                        href={`/releases/genre/${encodeURIComponent(item.genre.toLowerCase())}`}
                        className="font-semibold capitalize text-[#d8e0e8] transition hover:text-[#40bcf4]"
                      >
                        {item.genre}
                      </Link>
                      <span className="tabular-nums text-[#667788]">
                        {item.count} {item.count === 1 ? 'release' : 'releases'}
                        {item.averageRating ? ` · ${item.averageRating.toFixed(1)}★` : ''}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-[2px] bg-[#14181c]">
                      <div
                        className="h-full bg-[#00c030]"
                        style={{ width: `${Math.max(Math.round((item.count / maxGenre) * 100), 8)}%` }}
                      />
                    </div>
                  </div>
                ))
              })()}
            </div>
          ) : (
            <p className="text-xs text-[#667788]">Log more tagged releases to unlock genre stats.</p>
          )}
        </section>

        <section className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/55 p-5">
          <div className="mb-4 flex items-baseline justify-between border-b border-[#2c3440] pb-2">
            <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#99aabb]">
              By Release Decade
            </h3>
          </div>
          {stats.decades.length ? (
            <div className="space-y-2.5">
              {(() => {
                const maxDecade = Math.max(...stats.decades.map((d) => d.count), 1)
                return stats.decades.map((item) => (
                  <div key={item.decade} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#d8e0e8]">{item.decade}</span>
                      <span className="tabular-nums text-[#667788]">
                        {item.count} {item.count === 1 ? 'release' : 'releases'}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-[2px] bg-[#14181c]">
                      <div
                        className="h-full bg-[#40bcf4]"
                        style={{ width: `${Math.max(Math.round((item.count / maxDecade) * 100), 8)}%` }}
                      />
                    </div>
                  </div>
                ))
              })()}
            </div>
          ) : (
            <p className="text-xs text-[#667788]">No dated releases logged yet.</p>
          )}
        </section>
      </div>

      {/* Top Artists */}
      <section className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/55 p-5">
        <div className="mb-4 flex items-baseline justify-between border-b border-[#2c3440] pb-2">
          <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#99aabb]">
            Most Played Artists
          </h3>
        </div>
        {stats.topArtists.length ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {stats.topArtists.map((entry) => (
              <Link
                key={entry.artist.id}
                href={artistHref(entry.artist)}
                className="rounded-[3px] border border-[#2c3440] bg-[#14181c]/70 p-3 transition hover:border-[#00c030]"
              >
                <p className="truncate font-['TiemposTextWeb',_Georgia,_serif] text-[15px] font-bold text-white">
                  {entry.artist.name}
                </p>
                <p className="mt-1 text-xs text-[#667788]">
                  {entry.releaseCount} {entry.releaseCount === 1 ? 'release' : 'releases'}
                  {entry.logCount > 0 ? ` · ${entry.logCount} ${entry.logCount === 1 ? 'log' : 'logs'}` : ''}
                </p>
                {entry.averageRating ? (
                  <p className="mt-1 text-[11px] font-semibold text-[#00c030]">
                    Avg {entry.averageRating.toFixed(1)}★
                  </p>
                ) : null}
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#667788]">No artist listening stats yet.</p>
        )}
      </section>

      {/* Top Tags & Highest Rated */}
      {stats.topTags.length > 0 ? (
        <section className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/55 p-5">
          <div className="mb-3 flex items-baseline justify-between border-b border-[#2c3440] pb-2">
            <h3 className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-[#99aabb]">
              <Hash className="h-3.5 w-3.5 text-[#40bcf4]" />
              Top Personal Tags
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {stats.topTags.map((item) => (
              <Link
                key={item.tag}
                href={tagHref(item.tag, stats.user.username)}
                className="rounded-[2px] border border-[#2c3440] bg-[#14181c] px-2.5 py-1 text-xs text-[#d8e0e8] transition hover:border-[#40bcf4] hover:text-white"
              >
                #{item.tag} <span className="text-[#667788]">({item.count})</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {stats.highestRated.length > 0 ? (
        <section>
          <div className="mb-4 flex items-baseline justify-between border-b border-[#456] pb-2">
            <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#99aabb]">
              Highest Rated{selectedYear ? ` (${selectedYear})` : ''}
            </h3>
          </div>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-8">
            {stats.highestRated.map((release) => (
              <div key={release.id} className="space-y-1">
                <PosterCard release={release} variant="letterboxd" showDetails={false} aspectRatio="poster" />
                {release.userRating ? (
                  <p className="text-center text-[11px] font-bold text-[#00c030]">{release.userRating.value}★</p>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )

  if (embedded) {
    return content
  }

  return (
    <main
      className="min-h-screen text-[#99aabb]"
      style={{
        backgroundColor: '#14181c',
        backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 220px)',
      }}
    >
      <div className="mx-auto max-w-[950px] px-4 py-8 pb-16 sm:px-6">{content}</div>
    </main>
  )
}

function MetricTile({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/65 p-3">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#667788]">
        {icon}
        <span>{label}</span>
      </div>
      <p className="mt-1.5 text-xl font-bold tabular-nums text-white">{value.toLocaleString()}</p>
    </div>
  )
}
