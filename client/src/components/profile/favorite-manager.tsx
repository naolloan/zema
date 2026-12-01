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

function extractApiError(caught: any, fallback: string) {
  const raw = caught?.response?.data?.error
  if (typeof raw === 'string' && raw.trim()) return raw
  if (typeof raw?.message === 'string' && raw.message.trim()) return raw.message
  return fallback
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
      setError(extractApiError(caught, 'Unable to add this favorite right now.'))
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
      setError(extractApiError(caught, 'Unable to remove this favorite right now.'))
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
      setError(extractApiError(caught, 'Unable to add this artist right now.'))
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
      setError(extractApiError(caught, 'Unable to remove this artist right now.'))
    } finally {
      setLoadingId(null)
    }
  }

  return (
    <div id="curated-favorites" className="space-y-4 rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 p-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#40bcf4]">Favorites</p>
        <h3 className="mt-1 font-['TiemposTextWeb',_Georgia,_serif] text-2xl font-bold text-white">Choose what appears on your profile</h3>
        <p className="mt-2 text-xs leading-relaxed text-[#99aabb]">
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
            className={
              activeShelf === shelf
                ? 'rounded-[3px] bg-[#00c030] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-white'
                : 'rounded-[3px] border border-[#445566] bg-[#2c3440] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-[#99aabb] transition hover:text-white'
            }
          >
            {shelfMeta[shelf].label}
          </button>
        ))}
      </div>

      <div className="rounded-[3px] border border-[#2c3440] bg-[#14181c]/70 p-4">
        <p className="text-sm font-semibold text-white">{currentShelf.label}</p>
        <p className="mt-1 text-xs leading-relaxed text-[#99aabb]">{currentShelf.description}</p>
        <p className="mt-2 text-[11px] uppercase tracking-[0.12em] text-[#667788]">
          {Math.max(0, 4 - currentFavorites.length)} slot(s) open
        </p>
      </div>

      <form onSubmit={handleSearch} className="flex flex-col gap-2.5 sm:flex-row">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Search ${activeShelf} to feature`}
          className="h-10 flex-1 rounded-[3px] border border-[#445566] bg-[#14181c] px-3 text-sm text-white placeholder:text-[#667788] outline-none focus:border-[#00c030]"
        />
        <button
          type="submit"
          disabled={searching}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-[3px] bg-[#00c030] px-5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {searching ? <BrandLoader className="h-4 w-auto" /> : <Search className="h-4 w-4" />}
          Search
        </button>
      </form>

      {error ? (
        <p className="rounded-[3px] border border-[#ff8000]/40 bg-[#ff8000]/10 px-4 py-2.5 text-xs text-[#ffd2a6]">{error}</p>
      ) : null}

      <div className="space-y-2.5">
        {activeShelf === 'artists'
          ? (currentFavorites as FavoriteArtist[]).map((favoriteArtist) => (
              <div key={favoriteArtist.id} className="flex items-center justify-between gap-4 rounded-[3px] border border-[#2c3440] bg-[#14181c]/70 px-4 py-3">
                <div>
                  <p className="font-semibold text-white">{favoriteArtist.artist.name}</p>
                  <p className="text-xs text-[#667788]">Slot #{favoriteArtist.position}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveArtist(favoriteArtist.artist.id)}
                  disabled={loadingId === favoriteArtist.artist.id}
                  className="rounded-[3px] border border-[#445566] bg-[#2c3440] px-3.5 py-1.5 text-xs font-semibold text-[#d8e0e8] transition hover:text-white"
                >
                  {loadingId === favoriteArtist.artist.id ? 'Working...' : 'Remove'}
                </button>
              </div>
            ))
          : (currentFavorites as Profile['favoriteAlbums']).map((favorite) => (
              <div key={favorite.id} className="flex items-center justify-between gap-4 rounded-[3px] border border-[#2c3440] bg-[#14181c]/70 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-semibold text-white">{favorite.release.title}</p>
                    <span className="rounded-[2px] border border-[#445566] bg-[#2c3440] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#40bcf4]">
                      {formatReleaseType(favorite.release.type)}
                    </span>
                  </div>
                  <p className="text-xs text-[#667788]">Slot #{favorite.position}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <ReleaseQuickMenu
                    release={favorite.release}
                    buttonClassName="inline-flex h-8 w-8 items-center justify-center rounded-[3px] border border-[#445566] bg-[#2c3440] text-[#d8e0e8] transition hover:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveRelease(favorite.release.id)}
                    disabled={loadingId === favorite.release.id}
                    className="rounded-[3px] border border-[#445566] bg-[#2c3440] px-3.5 py-1.5 text-xs font-semibold text-[#d8e0e8] transition hover:text-white"
                  >
                    {loadingId === favorite.release.id ? 'Working...' : 'Remove'}
                  </button>
                </div>
              </div>
            ))}
        {!currentFavorites.length ? (
          <div className="rounded-[3px] border border-dashed border-[#445566] bg-[#14181c]/50 px-4 py-5">
            <p className="text-sm font-semibold text-white">{currentShelf.label} are still empty</p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#99aabb]">{currentShelf.empty} Search below to add one.</p>
          </div>
        ) : null}
      </div>

      {activeShelf === 'artists' ? (
        artistResults.length ? (
          <div className="space-y-2.5">
            {artistResults.slice(0, 6).map((artist) => {
              const alreadyAdded = profile.favoriteArtists.some((favoriteArtist) => favoriteArtist.artist.id === artist.id)
              return (
                <div key={artist.id} className="flex items-center justify-between gap-4 rounded-[3px] border border-[#2c3440] bg-[#14181c]/70 px-4 py-3">
                  <div>
                    <p className="font-semibold text-white">{artist.name}</p>
                    <p className="text-xs text-[#667788]">{artist.type}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddArtist(artist.id)}
                    disabled={loadingId === artist.id || alreadyAdded}
                    className={
                      alreadyAdded
                        ? 'rounded-[3px] bg-[#2c3440] px-3.5 py-1.5 text-xs font-semibold text-[#00c030]'
                        : 'rounded-[3px] bg-[#00c030] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629]'
                    }
                  >
                    {loadingId === artist.id ? <BrandLoader className="h-4 w-auto" /> : alreadyAdded ? 'Added' : 'Add'}
                  </button>
                </div>
              )
            })}
          </div>
        ) : null
      ) : releaseResults.length ? (
        <div className="space-y-2.5">
          {releaseResults.slice(0, 6).map((release) => {
            const favoriteSet = activeShelf === 'albums' ? profile.favoriteAlbums : profile.favoriteSongs
            const alreadyAdded = favoriteSet.some((favorite) => favorite.release.id === release.id)

            return (
              <div key={release.id} className="flex items-center justify-between gap-4 rounded-[3px] border border-[#2c3440] bg-[#14181c]/70 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-semibold text-white">{release.title}</p>
                    <span className="rounded-[2px] border border-[#445566] bg-[#2c3440] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#40bcf4]">
                      {formatReleaseType(release.type)}
                    </span>
                  </div>
                  <p className="truncate text-xs text-[#99aabb]">{release.artistCredits.map((credit) => credit.artist.name).join(', ')}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <ReleaseQuickMenu
                    release={release}
                    buttonClassName="inline-flex h-8 w-8 items-center justify-center rounded-[3px] border border-[#445566] bg-[#2c3440] text-[#d8e0e8] transition hover:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddRelease(release.id)}
                    disabled={loadingId === release.id || alreadyAdded}
                    className={
                      alreadyAdded
                        ? 'rounded-[3px] bg-[#2c3440] px-3.5 py-1.5 text-xs font-semibold text-[#00c030]'
                        : 'rounded-[3px] bg-[#00c030] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629]'
                    }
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
        <div className="rounded-[3px] border border-dashed border-[#445566] bg-[#14181c]/50 px-4 py-5">
          <p className="text-sm font-semibold text-white">Search to feature favorites</p>
          <p className="mt-1.5 text-xs leading-relaxed text-[#99aabb]">
            Find albums, songs, or artists to add to this section of your profile.
          </p>
        </div>
      ) : null}
    </div>
  )
}
