'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ExternalLink } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { LetterboxdStars } from '@/components/music/letterboxd-stars'
import { PosterCard } from '@/components/music/poster-card'
import { getArtist } from '@/lib/music-api'
import { releaseHref } from '@/lib/routes'
import type { ArtistCredit, ArtistDetail, Release } from '@/types'

type RoleTab = 'ALL' | ArtistCredit['role']
type FormatFilter = 'ALL' | Release['type']
type ArtistSort = 'newest' | 'oldest' | 'rating' | 'title'

const ROLE_LABELS: Array<{ id: RoleTab; label: string }> = [
  { id: 'ALL', label: 'All credits' },
  { id: 'MAIN_ARTIST', label: 'Artist' },
  { id: 'FEATURED_ARTIST', label: 'Featured' },
  { id: 'PRODUCER', label: 'Producer' },
  { id: 'REMIXER', label: 'Remixer' },
  { id: 'COMPOSER', label: 'Composer' },
]

function formatCompactCount(value: number) {
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: value >= 1000 ? 1 : 0,
  }).format(value)
}

function releaseHasRole(release: Release, artistId: string, role: RoleTab): boolean {
  if (role === 'ALL') return true
  const matching = (release.artistCredits || []).filter((credit) => credit.artist.id === artistId)
  if (matching.length > 0) {
    return matching.some((credit) => credit.role === role)
  }
  return role === 'MAIN_ARTIST' && release.artist?.id === artistId
}

export function ArtistDetailView({ artistId }: { artistId: string }) {
  const [artist, setArtist] = useState<ArtistDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [roleTab, setRoleTab] = useState<RoleTab>('ALL')
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('ALL')
  const [sortBy, setSortBy] = useState<ArtistSort>('newest')

  useEffect(() => {
    async function loadArtist() {
      if (!artistId) return
      setLoading(true)
      const data = await getArtist(artistId)
      setArtist(data)
      setLoading(false)
    }

    void loadArtist()
  }, [artistId])

  const availableRoleTabs = useMemo(() => {
    if (!artist) return ROLE_LABELS.slice(0, 2)
    return ROLE_LABELS.filter((tab) => {
      if (tab.id === 'ALL' || tab.id === 'MAIN_ARTIST') return true
      return artist.releases.some((release) => releaseHasRole(release, artist.id, tab.id))
    })
  }, [artist])

  const filteredReleases = useMemo(() => {
    if (!artist) return []
    const items = artist.releases.filter(
      (release) =>
        releaseHasRole(release, artist.id, roleTab) &&
        (formatFilter === 'ALL' || release.type === formatFilter),
    )

    items.sort((a, b) => {
      if (sortBy === 'oldest') {
        return new Date(a.releaseDate || 0).getTime() - new Date(b.releaseDate || 0).getTime()
      }
      if (sortBy === 'rating') {
        return (b.averageRating || 0) - (a.averageRating || 0)
      }
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title)
      }
      return new Date(b.releaseDate || 0).getTime() - new Date(a.releaseDate || 0).getTime()
    })

    const deduped: Release[] = []
    const seenKeys = new Set<string>()
    for (const release of items) {
      const year = release.releaseDate ? new Date(release.releaseDate).getUTCFullYear() : ''
      const key = `${release.title.trim().toLowerCase()}::${release.type}::${year}`
      if (seenKeys.has(key)) continue
      seenKeys.add(key)
      deduped.push(release)
    }

    return deduped
  }, [artist, formatFilter, roleTab, sortBy])

  if (loading) {
    return (
      <main className="min-h-screen bg-[#14181c] text-white">
        <div className="mx-auto flex min-h-[70vh] max-w-[950px] items-center justify-center px-4 py-10 text-[#99aabb]">
          <BrandLoader className="h-5 w-auto" />
        </div>
      </main>
    )
  }

  if (!artist) {
    return (
      <main className="min-h-screen bg-[#14181c] text-white">
        <div className="mx-auto max-w-[950px] px-4 py-20 sm:px-6">
          <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 p-8">
            <h1 className="font-['TiemposTextWeb',_Georgia,_serif] text-3xl font-bold">Artist not found</h1>
            <p className="mt-2 text-sm text-[#99aabb]">Try searching again from the explore catalog.</p>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-[#14181c] text-white">
      <div className="mx-auto max-w-[950px] px-4 pb-16 pt-20 sm:px-6">
        {/* Letterboxd Person/Artist Header */}
        <header className="border-b border-[#2c3440] pb-5">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#667788]">Releases featuring</p>
          <h1 className="mt-1 font-['TiemposTextWeb',_Georgia,_serif] text-[32px] font-bold leading-tight text-white">
            {artist.name}
          </h1>
          <p className="mt-1 text-xs uppercase tracking-[0.1em] text-[#667788]">
            {[artist.type, artist.disambiguation].filter(Boolean).join(' · ')}
          </p>
        </header>

        {/* Letterboxd 2-column Person Page Body */}
        <div className="mt-6 grid grid-cols-1 gap-10 md:grid-cols-[1fr_210px] lg:grid-cols-[1fr_230px]">
          {/* Left: Role Tabs + Controls + Poster Grid */}
          <section className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2c3440] pb-2.5">
              <div className="flex flex-wrap gap-3">
                {availableRoleTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRoleTab(tab.id)}
                    className={
                      roleTab === tab.id
                        ? 'border-b-2 border-[#00c030] pb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-white outline-none'
                        : 'border-b-2 border-transparent pb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#99aabb] outline-none transition hover:text-white'
                    }
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 text-xs">
                <select
                  value={formatFilter}
                  onChange={(event) => setFormatFilter(event.target.value as FormatFilter)}
                  className="h-7 rounded-[3px] border border-[#445566] bg-[#1f2b38] px-2 text-xs text-[#d8e0e8] outline-none focus:border-[#00c030]"
                >
                  <option value="ALL">All formats</option>
                  <option value="ALBUM">Albums</option>
                  <option value="EP">EPs</option>
                  <option value="SINGLE">Singles</option>
                  <option value="MIXTAPE">Mixtapes</option>
                </select>
                <select
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value as ArtistSort)}
                  className="h-7 rounded-[3px] border border-[#445566] bg-[#1f2b38] px-2 text-xs text-[#d8e0e8] outline-none focus:border-[#00c030]"
                >
                  <option value="newest">Newest</option>
                  <option value="oldest">Oldest</option>
                  <option value="rating">Highest rated</option>
                  <option value="title">Title (A–Z)</option>
                </select>
              </div>
            </div>

            <p className="mt-3 text-xs text-[#667788]">
              Showing {filteredReleases.length} of {artist.releaseCount} credited{' '}
              {artist.releaseCount === 1 ? 'release' : 'releases'}
            </p>

            {filteredReleases.length ? (
              <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4">
                {filteredReleases.map((release) => {
                  const year = release.releaseDate ? new Date(release.releaseDate).getUTCFullYear() : null
                  return (
                    <div key={release.id} className="flex flex-col">
                      <PosterCard
                        release={release}
                        variant="letterboxd"
                        showDetails={false}
                        aspectRatio="poster"
                      />
                      <div className="mt-1.5 min-w-0">
                        <Link
                          href={releaseHref(release)}
                          className="block truncate text-xs font-semibold text-[#def] transition hover:text-[#40bcf4]"
                        >
                          {release.title}
                        </Link>
                        <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-[#667788]">
                          <span>{year || release.type}</span>
                          {release.averageRating ? <LetterboxdStars value={release.averageRating} /> : null}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="mt-6 text-sm text-[#667788]">No credited releases match this filter.</p>
            )}
          </section>

          {/* Right Sidebar: Bio, Stats, Genres, Links */}
          <aside className="space-y-6 lg:sticky lg:top-20 lg:self-start">
            <div className="grid grid-cols-3 divide-x divide-[#2c3440] rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 py-3 text-center">
              <div className="px-1.5">
                <p className="font-['TiemposTextWeb',_Georgia,_serif] text-lg font-bold text-white">
                  {artist.releaseCount}
                </p>
                <p className="truncate text-[9px] uppercase tracking-[0.04em] text-[#667788]">Releases</p>
              </div>
              <div className="px-1.5">
                <p className="font-['TiemposTextWeb',_Georgia,_serif] text-lg font-bold text-white">
                  {artist.spotifyPopularity ?? '—'}
                </p>
                <p className="truncate text-[9px] uppercase tracking-[0.04em] text-[#667788]">Popularity</p>
              </div>
              <div className="px-1.5">
                <p className="font-['TiemposTextWeb',_Georgia,_serif] text-lg font-bold text-white">
                  {artist.spotifyFollowers ? formatCompactCount(artist.spotifyFollowers) : '—'}
                </p>
                <p className="truncate text-[9px] uppercase tracking-[0.04em] text-[#667788]">Followers</p>
              </div>
            </div>

            {artist.bio ? (
              <section>
                <h2 className="mb-2 border-b border-[#2c3440] pb-1.5 text-[12px] uppercase tracking-[0.1em] text-[#99aabb]">
                  About
                </h2>
                <p className="text-[13px] leading-relaxed text-[#99aabb]">{artist.bio}</p>
              </section>
            ) : null}

            {artist.spotifyGenres && artist.spotifyGenres.length > 0 ? (
              <section>
                <h2 className="mb-2 border-b border-[#2c3440] pb-1.5 text-[12px] uppercase tracking-[0.1em] text-[#99aabb]">
                  Genres
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {artist.spotifyGenres.map((genre) => (
                    <Link
                      key={genre}
                      href={`/releases/genre/${encodeURIComponent(genre)}`}
                      className="rounded-[2px] border border-[#2c3440] bg-[#1f2b38] px-2 py-0.5 text-[11px] capitalize text-[#d8e0e8] transition hover:border-[#40bcf4] hover:text-white"
                    >
                      {genre}
                    </Link>
                  ))}
                </div>
              </section>
            ) : null}

            {(artist.spotifyUrl || artist.wikipediaUrl) ? (
              <section>
                <h2 className="mb-2 border-b border-[#2c3440] pb-1.5 text-[12px] uppercase tracking-[0.1em] text-[#99aabb]">
                  External links
                </h2>
                <div className="flex flex-col gap-2 text-xs">
                  {artist.spotifyUrl ? (
                    <a
                      href={artist.spotifyUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-between rounded-[3px] border border-[#2c3440] bg-[#1f2b38] px-3 py-2 font-semibold text-[#d8ffe8] transition hover:border-[#1DB954]/50"
                    >
                      Spotify
                      <ExternalLink className="h-3.5 w-3.5 text-[#1DB954]" />
                    </a>
                  ) : null}
                  {artist.wikipediaUrl ? (
                    <a
                      href={artist.wikipediaUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-between rounded-[3px] border border-[#2c3440] bg-[#1f2b38] px-3 py-2 font-semibold text-[#d8e0e8] transition hover:border-[#445566] hover:text-white"
                    >
                      Wikipedia
                      <ExternalLink className="h-3.5 w-3.5 text-[#99aabb]" />
                    </a>
                  ) : null}
                </div>
              </section>
            ) : null}
          </aside>
        </div>
      </div>
    </main>
  )
}
