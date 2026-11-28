'use client'

import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import type { Artist, FavoriteArtist, Profile, Release } from '@/types'
import {
  addFavoriteArtist,
  addFavoriteRelease,
  getMyProfile,
  removeFavoriteArtist,
  removeFavoriteRelease,
} from '@/lib/auth-api'
import { searchMusic } from '@/lib/music-api'
import { ReleaseQuickMenu } from '@/components/music/release-quick-menu'

interface FavoriteManagerProps {
  profile: Profile
  onProfileChange: (profile: Profile) => void
}

type FavoriteShelf = 'albums' | 'songs' | 'artists'

const shelfMeta: Record<FavoriteShelf, { label: string; description: string; empty: string }> = {
  albums: {
    label: 'Favorite Albums',
    description: 'Choose up to four albums for your profile.',
    empty: 'No favorite albums selected yet.',
  },
  songs: {
    label: 'Favorite Songs',
    description: 'Choose up to four songs for your profile.',
    empty: 'No favorite songs selected yet.',
  },
  artists: {
    label: 'Favorite Artists',
    description: 'Choose up to four artists for your profile.',
    empty: 'No favorite artists selected yet.',
  },
}

function formatReleaseType(type: Release['type']) {
  return {
    ALBUM: 'Album',
    SINGLE: 'Song',
    EP: 'EP',
    MIXTAPE: 'Mixtape',
  }[type]
}

export function FavoriteManager({ profile, onProfileChange }: FavoriteManagerProps) {
  const [activeShelf, setActiveShelf] = useState<FavoriteShelf>('albums')
  const [query, setQuery] = useState('')
  const [releaseResults, setReleaseResults] = useState<Release[]>([])
  const [artistResults, setArtistResults] = useState<Artist[]>([])
  const [searching, setSearching] = useState(false)
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const currentShelf = shelfMeta[activeShelf]
  const currentFavorites = useMemo(() => {
    if (activeShelf === 'albums') return profile.favoriteAlbums
    if (activeShelf === 'songs') return profile.favoriteSongs
    return profile.favoriteArtists
  }, [activeShelf, profile.favoriteAlbums, profile.favoriteArtists, profile.favoriteSongs])

  async function refreshProfile() {
    const fresh = await getMyProfile()
    onProfileChange(fresh)
  }

  async function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSearching(true)
    setError(null)

    try {
      if (activeShelf === 'artists') {
        const data = await searchMusic(query, 'artist')
        setArtistResults(data?.artists || [])
        setReleaseResults([])
      } else {
        const data = await searchMusic(query, 'release')
        const releases = (data?.releases || []).filter((release) =>
          activeShelf === 'albums' ? release.type !== 'SINGLE' : release.type === 'SINGLE',
        )
        setReleaseResults(releases)
        setArtistResults([])
      }
    } catch {
      setError(`Unable to search ${activeShelf} right now.`)
    } finally {
      setSearching(false)
    }
  }

  async function handleAddRelease(releaseId: string) {
    setLoadingId(releaseId)
    setError(null)
    try {
      await addFavoriteRelease(releaseId, activeShelf === 'songs' ? 'SONGS' : 'ALBUMS')
      await refreshProfile()
    } catch (caught: any) {
      setError(caught?.response?.data?.error || 'Unable to add this favorite right now.')
    } finally {
      setLoadingId(null)
    }
  }

  async function handleRemoveRelease(releaseId: string) {
    setLoadingId(releaseId)
    setError(null)
    try {
      await removeFavoriteRelease(releaseId)
      await refreshProfile()
    } catch (caught: any) {
      setError(caught?.response?.data?.error || 'Unable to remove this favorite right now.')
    } finally {
      setLoadingId(null)
    }
  }

  async function handleAddArtist(artistId: string) {
    setLoadingId(artistId)
    setError(null)
    try {
      await addFavoriteArtist(artistId)
      await refreshProfile()
    } catch (caught: any) {
      setError(caught?.response?.data?.error || 'Unable to add this artist right now.')
    } finally {
      setLoadingId(null)
    }
  }

  async function handleRemoveArtist(artistId: string) {
    setLoadingId(artistId)
    setError(null)
    try {
      await removeFavoriteArtist(artistId)
      await refreshProfile()
    } catch (caught: any) {
      setError(caught?.response?.data?.error || 'Unable to remove this artist right now.')
    } finally {
      setLoadingId(null)
    }
  }

  return (
    <div id="curated-favorites" className="z-panel space-y-4 p-6">
      <div>
        <p className="z-kicker text-[#8ecae6]">Favorites</p>
        <h3 className="mt-2 text-2xl font-semibold text-white">Choose what appears on your profile</h3>
        <p className="mt-3 text-sm leading-7 text-white/62">
          Favorites are limited to four per category and stay separate from likes.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['albums', 'songs', 'artists'] as FavoriteShelf[]).map((shelf) => (
          <button
            key={shelf}
            type="button"
            onClick={() => {
              setActiveShelf(shelf)
              setError(null)
              setReleaseResults([])
              setArtistResults([])
            }}
            className={activeShelf === shelf
              ? 'rounded-sm bg-[#f4d35e] px-4 py-2 text-sm font-semibold text-[#111318]'
              : 'rounded-sm border border-white/12 bg-white/[0.04] px-4 py-2 text-sm font-medium text-white/70 transition hover:border-white/18 hover:bg-white/[0.07] hover:text-white'}
          >
            {shelfMeta[shelf].label}
          </button>
        ))}
      </div>

      <div className="z-card p-4">
        <p className="text-sm font-semibold text-white">{currentShelf.label}</p>
        <p className="mt-2 text-sm leading-6 text-white/60">{currentShelf.description}</p>
        <p className="mt-3 text-xs uppercase tracking-[0.18em] text-white/42">{Math.max(0, 4 - currentFavorites.length)} slot(s) open</p>
      </div>

      <form onSubmit={handleSearch} className="flex flex-col gap-3 sm:flex-row">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Search ${activeShelf} to feature`}
          className="z-input h-11 flex-1 border border-white/10 bg-white/8 px-4 text-sm text-black placeholder:text-black/36 outline-none"
        />
        <button
          type="submit"
          disabled={searching}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[#f4d35e] px-5 text-sm font-semibold text-[#111318] transition hover:bg-[#ffe082] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {searching ? <BrandLoader className="h-4 w-auto" /> : <Search className="h-4 w-4" />}
          Search
        </button>
      </form>

      {error ? <p className="rounded-2xl border border-[#ff7b54]/30 bg-[#ff7b54]/10 px-4 py-3 text-sm text-[#ffd6cc]">{error}</p> : null}

      <div className="space-y-3">
        {activeShelf === 'artists'
          ? (currentFavorites as FavoriteArtist[]).map((favoriteArtist) => (
              <div key={favoriteArtist.id} className="z-card flex items-center justify-between gap-4 px-4 py-3">
                <div>
                  <p className="font-medium text-white">{favoriteArtist.artist.name}</p>
                  <p className="text-sm text-white/54">Slot #{favoriteArtist.position}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveArtist(favoriteArtist.artist.id)}
                  disabled={loadingId === favoriteArtist.artist.id}
                  className="rounded-md border border-white/12 px-4 py-2 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/[0.06]"
                >
                  {loadingId === favoriteArtist.artist.id ? 'Working...' : 'Remove'}
                </button>
              </div>
            ))
          : (currentFavorites as Profile['favoriteAlbums']).map((favorite) => (
              <div key={favorite.id} className="z-card flex items-center justify-between gap-4 px-4 py-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-white">{favorite.release.title}</p>
                    <span className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8ecae6]">
                      {formatReleaseType(favorite.release.type)}
                    </span>
                  </div>
                  <p className="text-sm text-white/54">Slot #{favorite.position}</p>
                </div>
                <div className="flex items-center gap-3">
                  <ReleaseQuickMenu release={favorite.release} buttonClassName="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#8ecae6]/25 bg-[#264653] text-[#d8eff8] transition hover:border-[#8ecae6]/45 hover:bg-[#2b5b63] hover:text-white" />
                  <button
                    type="button"
                    onClick={() => handleRemoveRelease(favorite.release.id)}
                    disabled={loadingId === favorite.release.id}
                    className="rounded-md border border-white/12 px-4 py-2 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/[0.06]"
                  >
                    {loadingId === favorite.release.id ? 'Working...' : 'Remove'}
                  </button>
                </div>
              </div>
            ))}
        {!currentFavorites.length ? (
          <div className="rounded-md border border-dashed border-white/10 bg-[#111318]/42 px-4 py-5">
            <p className="text-sm font-semibold text-white">{currentShelf.label} are still empty</p>
            <p className="mt-2 text-sm leading-6 text-white/58">{currentShelf.empty} Search below to add one.</p>
          </div>
        ) : null}
      </div>

      {activeShelf === 'artists' ? (
        artistResults.length ? (
          <div className="space-y-3">
            {artistResults.slice(0, 6).map((artist) => {
              const alreadyAdded = profile.favoriteArtists.some((favoriteArtist) => favoriteArtist.artist.id === artist.id)
              return (
                <div key={artist.id} className="z-card flex items-center justify-between gap-4 px-4 py-3">
                  <div>
                    <p className="font-medium text-white">{artist.name}</p>
                    <p className="text-sm text-white/54">{artist.type}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddArtist(artist.id)}
                    disabled={loadingId === artist.id || alreadyAdded}
                    className={alreadyAdded ? 'rounded-md bg-[#2a9d8f] px-4 py-2 text-sm font-semibold text-white' : 'rounded-md bg-[#f4d35e] px-4 py-2 text-sm font-semibold text-[#111318] transition hover:bg-[#ffe082]'}
                  >
                    {loadingId === artist.id ? <BrandLoader className="h-4 w-auto" /> : alreadyAdded ? 'Added' : 'Add'}
                  </button>
                </div>
              )
            })}
          </div>
        ) : null
      ) : releaseResults.length ? (
        <div className="space-y-3">
          {releaseResults.slice(0, 6).map((release) => {
            const favoriteSet = activeShelf === 'albums' ? profile.favoriteAlbums : profile.favoriteSongs
            const alreadyAdded = favoriteSet.some((favorite) => favorite.release.id === release.id)

            return (
              <div key={release.id} className="z-card flex items-center justify-between gap-4 px-4 py-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-white">{release.title}</p>
                    <span className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8ecae6]">
                      {formatReleaseType(release.type)}
                    </span>
                  </div>
                  <p className="text-sm text-white/54">{release.artistCredits.map((credit) => credit.artist.name).join(', ')}</p>
                </div>
                <div className="flex items-center gap-3">
                  <ReleaseQuickMenu release={release} buttonClassName="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#8ecae6]/25 bg-[#264653] text-[#d8eff8] transition hover:border-[#8ecae6]/45 hover:bg-[#2b5b63] hover:text-white" />
                  <button
                    type="button"
                    onClick={() => handleAddRelease(release.id)}
                    disabled={loadingId === release.id || alreadyAdded}
                    className={alreadyAdded ? 'rounded-md bg-[#2a9d8f] px-4 py-2 text-sm font-semibold text-white' : 'rounded-md bg-[#f4d35e] px-4 py-2 text-sm font-semibold text-[#111318] transition hover:bg-[#ffe082]'}
                  >
                    {loadingId === release.id ? <BrandLoader className="h-4 w-auto" /> : alreadyAdded ? 'Added' : 'Add'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      ) : null}

      {!query.trim() && !releaseResults.length && !artistResults.length ? (
        <div className="rounded-md border border-dashed border-white/10 bg-[#111318]/42 px-4 py-5">
          <p className="text-sm font-semibold text-white">Search to feature favorites</p>
          <p className="mt-2 text-sm leading-6 text-white/58">
            Find albums, songs, or artists to add to this section of your profile.
          </p>
        </div>
      ) : null}
    </div>
  )
}
