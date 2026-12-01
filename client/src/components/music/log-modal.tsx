'use client'

import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, Headphones, Heart, Star, Search } from 'lucide-react'
import type { Release } from '@/types'
import { CoverArt } from './cover-art'
import { ArtistCreditLine } from './artist-credit-line'
import { RatingPicker } from './rating-picker'
import { searchMusic } from '@/lib/music-api'
import { createDiaryEntry } from '@/lib/auth-api'
import { parseTagInput } from '@/lib/utils'
import { useAuthStore } from '@/store/auth-store'

interface LogModalProps {
  isOpen: boolean
  onClose: () => void
  initialRelease?: Release | null
  onLogged?: () => void
}

export function LogModal({ isOpen, onClose, initialRelease, onLogged }: LogModalProps) {
  const user = useAuthStore((state) => state.user)
  const [selectedRelease, setSelectedRelease] = useState<Release | null>(initialRelease || null)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<Release[]>([])
  const [searching, setSearching] = useState(false)

  // Log state
  const [listenedAt, setListenedAt] = useState<string>(new Date().toISOString().split('T')[0])
  const [rating, setRating] = useState<number>(initialRelease?.userRating?.value || 0)
  const [isLiked, setIsLiked] = useState<boolean>(Boolean(initialRelease?.isLiked))
  const [reviewContent, setReviewContent] = useState('')
  const [isReListen, setIsReListen] = useState(false)
  const [containsSpoilers, setContainsSpoilers] = useState(false)
  const [tagsInput, setTagsInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  useEffect(() => {
    if (!isOpen) return
    if (initialRelease) {
      setSelectedRelease(initialRelease)
      setRating(initialRelease.userRating?.value || 0)
      setIsLiked(Boolean(initialRelease.isLiked))
      setIsReListen(Boolean(initialRelease.isListened || initialRelease.isLogged))
    } else {
      setSelectedRelease(null)
      setSearchQuery('')
      setSearchResults([])
      setListenedAt(new Date().toISOString().split('T')[0])
      setRating(0)
      setIsLiked(false)
      setIsReListen(false)
      setReviewContent('')
      setTagsInput('')
      setContainsSpoilers(false)
      setError(null)
    }
  }, [initialRelease, isOpen])

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([])
      return
    }
    const timer = setTimeout(async () => {
      setSearching(true)
      try {
        const res = await searchMusic(searchQuery, 'release')
        setSearchResults(res?.releases || [])
      } catch (err) {
        console.error(err)
      } finally {
        setSearching(false)
      }
    }, 250)
    return () => clearTimeout(timer)
  }, [searchQuery])

  if (!isOpen || !mounted) return null

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedRelease || !user || submitting) return
    setSubmitting(true)
    setError(null)

    try {
      const trimmedReview = reviewContent.trim()
      const parsedTags = parseTagInput(tagsInput)

      await createDiaryEntry({
        releaseId: selectedRelease.id,
        listenedAt: new Date(`${listenedAt}T12:00:00.000Z`).toISOString(),
        rating: rating > 0 ? rating : undefined,
        relisten: isReListen,
        containsSpoilers,
        tags: parsedTags.length ? parsedTags : undefined,
        isLiked,
        createReview: Boolean(trimmedReview),
        reviewContent: trimmedReview || undefined,
      })

      setReviewContent('')
      setTagsInput('')
      setContainsSpoilers(false)
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('zema:diary-logged', { detail: { releaseId: selectedRelease.id } }))
      }
      onLogged?.()
      onClose()
    } catch (err: any) {
      const msg = err?.response?.data?.error
      setError(typeof msg === 'string' ? msg : 'Unable to save entry. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[3px] border border-[#445566] bg-[#1f2b38] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-[3px] p-1 text-[#99aabb] transition hover:bg-[#2c3440] hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 border-b border-[#2c3440] pb-4">
          <Headphones className="h-5 w-5 text-[#00c030]" />
          <h2 className="text-lg font-bold uppercase tracking-[0.08em] text-white">I listened to…</h2>
        </div>

        {/* Release Selection / Search if no initial release */}
        {!selectedRelease ? (
          <div className="mt-4 space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-white/40" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search album or single title..."
                className="z-input h-11 w-full bg-[#14181c] pl-10 pr-4 text-sm text-white placeholder-white/40 outline-none focus:ring-1 focus:ring-[#00c030]"
              />
            </div>

            {searching ? (
              <p className="text-xs text-white/50">Searching releases...</p>
            ) : searchResults.length > 0 ? (
              <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                {searchResults.map((rel) => (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => {
                      setSelectedRelease(rel)
                      setRating(rel.userRating?.value || 0)
                      setIsLiked(Boolean(rel.isLiked))
                      setIsReListen(Boolean(rel.isListened || rel.isLogged))
                    }}
                    className="flex w-full items-center gap-3 rounded-[3px] border border-[#2c3440] bg-[#2c3440]/80 p-2 text-left transition hover:border-[#445566] hover:bg-[#36424e]"
                  >
                    <CoverArt title={rel.title} artworkUrl={rel.artworkUrl} className="h-10 w-10 rounded" />
                    <div>
                      <p className="font-semibold text-white">{rel.title}</p>
                      <ArtistCreditLine credits={rel.artistCredits} className="text-xs text-[#89a]" />
                    </div>
                  </button>
                ))}
              </div>
            ) : searchQuery ? (
              <p className="text-xs text-white/50">No releases found matching query.</p>
            ) : null}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-5">
            {/* Selected Release Header */}
            <div className="flex items-center justify-between rounded border border-white/5 bg-[#2c3440] p-3">
              <div className="flex items-center gap-3">
                <CoverArt title={selectedRelease.title} artworkUrl={selectedRelease.artworkUrl} className="h-12 w-12 rounded" />
                <div>
                  <p className="font-bold text-white">{selectedRelease.title}</p>
                  <ArtistCreditLine credits={selectedRelease.artistCredits} className="text-xs text-[#89a]" />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRelease(null)}
                className="text-xs text-[#40bcf4] underline hover:text-white"
              >
                Change
              </button>
            </div>

            {/* Log Controls Row */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#678]">Listened Date</label>
                <input
                  type="date"
                  value={listenedAt}
                  onChange={(e) => setListenedAt(e.target.value)}
                  className="z-input h-10 w-full border border-white/10 bg-[#14181c] px-3 text-sm text-white outline-none focus:border-[#00c030]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#678]">Rating</label>
                <RatingPicker value={rating} onRate={setRating} onClear={() => setRating(0)} />
              </div>
            </div>

            {/* Like & Re-listen Toggles */}
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => setIsLiked(!isLiked)}
                className={`flex items-center gap-2 rounded px-3 py-2 text-sm font-semibold transition ${
                  isLiked ? 'bg-[#ff8000] text-black' : 'bg-white/5 text-white/70 hover:bg-white/10'
                }`}
              >
                <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
                <span>Like</span>
              </button>

              <button
                type="button"
                onClick={() => setIsReListen(!isReListen)}
                className={`flex items-center gap-2 rounded px-3 py-2 text-sm font-semibold transition ${
                  isReListen ? 'bg-[#00c030] text-[#14181c]' : 'bg-white/5 text-white/70 hover:bg-white/10'
                }`}
              >
                <Headphones className="h-4 w-4" />
                <span>Re-listen</span>
              </button>
            </div>

            {/* Review text area */}
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#678]">Review / Notes (Optional)</label>
              <textarea
                rows={3}
                value={reviewContent}
                onChange={(e) => setReviewContent(e.target.value)}
                placeholder="Add a review..."
                className="z-input w-full border border-white/10 bg-[#14181c] p-3 text-sm text-white placeholder-white/40 outline-none focus:border-[#00c030]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#678]">Tags (Comma-separated)</label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="vinyl, late night, 2026"
                  className="z-input h-10 w-full border border-white/10 bg-[#14181c] px-3 text-sm text-white placeholder-white/40 outline-none focus:border-[#00c030]"
                />
              </div>

              <label className="flex h-10 items-center gap-2 text-xs font-semibold text-white/75">
                <input
                  type="checkbox"
                  checked={containsSpoilers}
                  onChange={(e) => setContainsSpoilers(e.target.checked)}
                  className="h-4 w-4 accent-[#00c030]"
                />
                Contains spoilers
              </label>
            </div>

            {error ? <p className="text-xs text-[#ffb4a2]">{error}</p> : null}

            {/* Submit Button */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-semibold text-white/70 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-[3px] bg-[#00c030] px-6 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629] disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Save entry'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body,
  )
}
