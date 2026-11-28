'use client'

import { useState } from 'react'
import type { Track } from '@/types'
import Link from 'next/link'
import { Star } from 'lucide-react'
import { formatDuration, formatRatingValue } from '@/lib/utils'
import { rateTrack, removeTrackRating } from '@/lib/auth-api'
import { useAuthStore } from '@/store/auth-store'
import { RatingPicker } from './rating-picker'
import { ArtistCreditLine } from './artist-credit-line'

interface TrackListProps {
  tracks: Track[]
  onTracksChange?: (tracks: Track[]) => void
}

export function TrackList({ tracks, onTracksChange }: TrackListProps) {
  const user = useAuthStore((state) => state.user)
  const [openTrackId, setOpenTrackId] = useState<string | null>(null)
  const [loadingTrackId, setLoadingTrackId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!tracks.length) {
    return <p className="text-sm text-white/56">Track listing has not been added yet.</p>
  }

  const groupedTracks = tracks.reduce<Map<number, Track[]>>((groups, track, index) => {
    const discNumber = track.discNumber || 1
    const existing = groups.get(discNumber) || []
    existing.push({
      ...track,
      trackNumber: track.trackNumber || index + 1,
    })
    groups.set(discNumber, existing)
    return groups
  }, new Map())

  const orderedDiscs = Array.from(groupedTracks.entries()).sort((a, b) => a[0] - b[0])
  const showDiscHeadings = orderedDiscs.length > 1

  function updateTrack(trackId: string, nextRating: Track['userRating']) {
    onTracksChange?.(tracks.map((track) => (track.id === trackId ? { ...track, userRating: nextRating } : track)))
  }

  async function handleRate(track: Track, value: number) {
    if (!user) {
      setError('Sign in to rate tracks.')
      return
    }

    const previousRating = track.userRating ?? null
    setError(null)
    setLoadingTrackId(track.id)
    updateTrack(track.id, { id: previousRating?.id || 'local', value })

    try {
      await rateTrack(track.id, value)
    } catch {
      updateTrack(track.id, previousRating)
      setError('Unable to save that track rating.')
    } finally {
      setLoadingTrackId(null)
    }
  }

  async function handleClearRating(track: Track) {
    if (!user || !track.userRating) return

    const previousRating = track.userRating
    setError(null)
    setLoadingTrackId(track.id)
    updateTrack(track.id, null)

    try {
      await removeTrackRating(track.id)
    } catch {
      updateTrack(track.id, previousRating)
      setError('Unable to remove that track rating.')
    } finally {
      setLoadingTrackId(null)
    }
  }

  return (
    <div className="space-y-4">
      {error ? <p className="text-sm text-[#ffb4a2]">{error}</p> : null}
      {orderedDiscs.map(([discNumber, discTracks]) => (
        <div key={`disc-${discNumber}`} className="overflow-hidden border-y border-white/10">
          {showDiscHeadings ? (
            <div className="border-b border-white/8 bg-white/[0.03] px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#8ecae6]">Disc {discNumber}</p>
            </div>
          ) : null}
          {discTracks.map((track, index) => (
            <div key={track.id} className="border-b border-white/8 last:border-b-0">
              <div className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 px-3 py-3 sm:grid-cols-[2.5rem_minmax(0,1fr)_auto] sm:px-4">
                <div className="text-right text-sm font-semibold text-white/38">
                  {track.trackNumber || index + 1}
                </div>
                <div className="min-w-0">
                  <Link href={`/tracks/${track.id}`} className="font-medium text-white transition hover:text-[#40bcf4]">
                    {track.title}
                  </Link>
                  <ArtistCreditLine credits={track.artistCredits} className="mt-1 block text-xs text-white/50" />
                </div>
                <div className="flex items-center gap-3 text-sm text-white/48">
                  {typeof track.averageRating === 'number' && (track.ratingCount || 0) > 0 ? (
                    <span className="hidden items-center gap-1 text-[#f0b429] sm:inline-flex">
                      <Star className="h-3.5 w-3.5 fill-current" />
                      <span className="font-medium">{formatRatingValue(track.averageRating)}</span>
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setOpenTrackId((current) => (current === track.id ? null : track.id))}
                    className={track.userRating ? 'inline-flex items-center gap-1 text-[#f0b429] transition hover:text-white' : 'inline-flex items-center gap-1 text-white/48 transition hover:text-white'}
                    title="Rate track"
                  >
                    <Star className={track.userRating ? 'h-3.5 w-3.5 fill-current' : 'h-3.5 w-3.5'} />
                    <span className="font-medium">{track.userRating ? formatRatingValue(track.userRating.value) : 'Rate'}</span>
                  </button>
                  <span>{track.duration ? formatDuration(track.duration) : '--:--'}</span>
                </div>
              </div>
              {openTrackId === track.id ? (
                <div className="border-t border-white/8 bg-white/[0.025] px-4 py-4">
                  <RatingPicker
                    value={track.userRating?.value ?? null}
                    loadingValue={loadingTrackId === track.id ? -1 : null}
                    onRate={(value) => handleRate(track, value)}
                    onClear={() => handleClearRating(track)}
                    className="max-w-sm"
                  />
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
