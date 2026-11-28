'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { getArtist } from '@/lib/music-api'
import type { ArtistDetail } from '@/types'
import { ReleaseCard } from '@/components/music/release-card'

function formatCompactCount(value: number) {
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: value >= 1000 ? 1 : 0,
  }).format(value)
}

export default function ArtistPage() {
  const params = useParams<{ id: string }>()
  const [artist, setArtist] = useState<ArtistDetail | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadArtist() {
      if (!params?.id) return
      setLoading(true)
      const data = await getArtist(params.id)
      setArtist(data)
      setLoading(false)
    }

    loadArtist()
  }, [params?.id])

  if (loading) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-7xl items-center justify-center px-4 py-10 text-white/70">
        <BrandLoader className="h-5 w-auto" />
      </main>
    )
  }

  if (!artist) {
    return (
      <main className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-12 sm:px-6 lg:px-8">
        <Link href="/explore" className="inline-flex items-center gap-2 text-sm text-white/60 transition hover:text-white">
          <ArrowLeft className="h-4 w-4" />
          Back to explore
        </Link>
        <div className="z-panel p-8 text-white">
          <h1 className="text-3xl font-semibold">Artist not found</h1>
          <p className="mt-3 text-white/64">Try searching again from the explore page.</p>
        </div>
      </main>
    )
  }

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-10 px-4 py-10 sm:px-6 lg:px-8">
      <Link href="/explore" className="inline-flex items-center gap-2 text-sm text-white/60 transition hover:text-white">
        <ArrowLeft className="h-4 w-4" />
        Back to explore
      </Link>

      <section className="z-page-intro grid gap-8 p-6 sm:p-8 lg:grid-cols-[1fr_0.68fr] lg:items-end">
        <div>
          <p className="z-kicker text-[#8ecae6]">Artist</p>
          <h1 className="mt-4 text-5xl font-semibold tracking-tight text-white">{artist.name}</h1>
          <p className="mt-4 text-sm text-white/56">
            {[artist.type, artist.disambiguation, artist.spotifyGenres?.slice(0, 3).join(', ')].filter(Boolean).join(' · ')}
          </p>
          <p className="mt-6 max-w-2xl text-base leading-8 text-white/70">
            {artist.bio || `Browse releases, credits, and community ratings for ${artist.name}.`}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            {artist.spotifyUrl ? (
              <a
                href={artist.spotifyUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-md border border-[#1DB954]/35 bg-[#1DB954]/15 px-4 py-2 text-sm font-semibold text-[#d8ffe8] transition hover:bg-[#1DB954]/22"
              >
                Open In Spotify
                <ExternalLink className="h-4 w-4" />
              </a>
            ) : null}
            {artist.wikipediaUrl ? (
              <a
                href={artist.wikipediaUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-md border border-white/12 bg-white/[0.04] px-4 py-2 text-sm font-semibold text-white/78 transition hover:bg-white/[0.08] hover:text-white"
              >
                Read background
                <ExternalLink className="h-4 w-4" />
              </a>
            ) : null}
          </div>
        </div>
        <div className="grid grid-cols-3 border-y border-white/10 py-5 text-center">
          <div className="border-r border-white/10 px-3">
            <p className="z-kicker">Releases</p>
            <p className="mt-2 text-2xl font-semibold text-white">{artist.releaseCount}</p>
          </div>
          <div className="border-r border-white/10 px-3">
            <p className="z-kicker">Popularity</p>
            <p className="mt-2 text-2xl font-semibold text-white">{artist.spotifyPopularity ?? '--'}</p>
          </div>
          <div className="px-3">
            <p className="z-kicker">Followers</p>
            <p className="mt-2 text-2xl font-semibold text-white">{artist.spotifyFollowers ? formatCompactCount(artist.spotifyFollowers) : '--'}</p>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <p className="z-kicker text-[#f4d35e]">Discography</p>
            <h2 className="mt-2 text-3xl font-semibold text-white">Releases</h2>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {artist.releases.map((release) => (
            <ReleaseCard key={release.id} release={release} />
          ))}
        </div>
      </section>
    </main>
  )
}
