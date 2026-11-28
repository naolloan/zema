'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { BookmarkPlus, BookOpen, Eye, Heart, Star, X } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { RatingPicker } from '@/components/music/rating-picker'
import type { Release } from '@/types'
import {
  addReleaseLike,
  addWantToHear,
  createDiaryEntry,
  createReview,
  getMyDiary,
  markReleaseListened,
  rateRelease,
  removeReleaseLike,
  removeReleaseRating,
  removeWantToHear,
  unmarkReleaseListened,
} from '@/lib/auth-api'
import { formatRatingValue, parseTagInput } from '@/lib/utils'
import { useAuthStore } from '@/store/auth-store'

interface ReleaseActionPanelProps {
  release: Release
  onReleaseChange: (release: Release) => void
  onDiaryCreated?: () => void
}

function todayValue() {
  return new Date().toISOString().slice(0, 10)
}

function getErrorMessage(caught: any, fallback: string) {
  return caught?.response?.data?.error || caught?.response?.data?.error?.message || fallback
}

export function ReleaseActionPanel({ release, onReleaseChange, onDiaryCreated }: ReleaseActionPanelProps) {
  const user = useAuthStore((state) => state.user)
  const [ratingOpen, setRatingOpen] = useState(false)
  const [logOpen, setLogOpen] = useState(false)
  const [pendingRating, setPendingRating] = useState<number | null>(null)
  const [likePending, setLikePending] = useState(false)
  const [listenPending, setListenPending] = useState(false)
  const [watchlistPending, setWatchlistPending] = useState(false)
  const [logPending, setLogPending] = useState(false)
  const [loggedLoading, setLoggedLoading] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [logForm, setLogForm] = useState({
    listenedAt: todayValue(),
    rating: release.userRating?.value ?? 0,
    review: '',
    relisten: Boolean(release.isListened || release.isLogged),
    containsSpoilers: false,
    tags: '',
    diary: true,
  })

  useEffect(() => {
    setLogForm((current) => ({
      ...current,
      rating: release.userRating?.value ?? current.rating,
    }))
  }, [release.userRating?.value])

  useEffect(() => {
    async function loadLoggedState() {
      if (!user?.id || release.isLogged !== undefined) return

      setLoggedLoading(true)
      try {
        const diaryEntries = await getMyDiary(1, 0, release.id)
        const isLogged = diaryEntries.pagination.total > 0
        onReleaseChange({
          ...release,
          isLogged,
          isListened: release.isListened ?? isLogged,
        })
      } catch {
        onReleaseChange({ ...release, isLogged: false })
      } finally {
        setLoggedLoading(false)
      }
    }

    loadLoggedState()
  }, [onReleaseChange, release, user?.id])

  if (!user) {
    return (
      <div className="border-y border-white/10 py-4 text-sm text-white/58">
        <Link href="/auth/login" className="font-semibold text-white transition hover:text-[#8ecae6]">
          Sign in
        </Link>{' '}
        to rate, like, watchlist, or log this release.
      </div>
    )
  }

  async function handleRate(value: number) {
    setError(null)
    setMessage(null)
    setPendingRating(value)

    const previousRelease = release
    onReleaseChange({
      ...release,
      isListened: true,
      isWantToHear: false,
      userRating: { id: release.userRating?.id || 'local', value },
    })

    try {
      await rateRelease(release.id, value)
      setMessage(`Rated ${formatRatingValue(value)} stars.`)
    } catch (caught: any) {
      onReleaseChange(previousRelease)
      setError(getErrorMessage(caught, 'Unable to save your rating.'))
    } finally {
      setPendingRating(null)
    }
  }

  async function handleClearRating() {
    if (!release.userRating) return

    setError(null)
    setMessage(null)
    setPendingRating(-1)
    const previousRelease = release
    onReleaseChange({ ...release, userRating: null })

    try {
      await removeReleaseRating(release.id)
      setMessage('Removed your rating.')
    } catch (caught: any) {
      onReleaseChange(previousRelease)
      setError(getErrorMessage(caught, 'Unable to remove your rating.'))
    } finally {
      setPendingRating(null)
    }
  }

  async function handleLikeToggle() {
    if (likePending) return

    setError(null)
    setMessage(null)
    setLikePending(true)
    const previousRelease = release
    const nextIsLiked = !release.isLiked
    const nextLikes = Math.max(0, (release.counts?.likes || 0) + (nextIsLiked ? 1 : -1))

    onReleaseChange({
      ...release,
      isLiked: nextIsLiked,
      counts: release.counts ? { ...release.counts, likes: nextLikes } : release.counts,
    })

    try {
      if (release.isLiked) {
        await removeReleaseLike(release.id)
        setMessage('Removed from likes.')
      } else {
        await addReleaseLike(release.id)
        setMessage('Added to likes.')
      }
    } catch (caught: any) {
      onReleaseChange(previousRelease)
      setError(getErrorMessage(caught, 'Unable to update likes.'))
    } finally {
      setLikePending(false)
    }
  }

  async function handleListenToggle() {
    if (listenPending) return

    setError(null)
    setMessage(null)
    setListenPending(true)
    const previousRelease = release
    const currentlyListened = Boolean(release.isListened || release.isLogged)
    const nextIsListened = !currentlyListened

    onReleaseChange({
      ...release,
      isListened: nextIsListened,
      isWantToHear: nextIsListened ? false : release.isWantToHear,
    })

    try {
      if (currentlyListened) {
        await unmarkReleaseListened(release.id)
        setMessage('Removed from listened.')
      } else {
        await markReleaseListened(release.id)
        setMessage('Marked as listened.')
      }
    } catch (caught: any) {
      onReleaseChange(previousRelease)
      setError(getErrorMessage(caught, 'Unable to update listened state.'))
    } finally {
      setListenPending(false)
    }
  }

  async function handleWatchlistToggle() {
    if (watchlistPending) return

    setError(null)
    setMessage(null)
    setWatchlistPending(true)
    const previousRelease = release
    const nextWantToHear = !release.isWantToHear
    onReleaseChange({ ...release, isWantToHear: nextWantToHear })

    try {
      if (release.isWantToHear) {
        await removeWantToHear(release.id)
        setMessage('Removed from watchlist.')
      } else {
        await addWantToHear(release.id)
        setMessage('Added to watchlist.')
      }
    } catch (caught: any) {
      onReleaseChange(previousRelease)
      setError(getErrorMessage(caught, 'Unable to update watchlist.'))
    } finally {
      setWatchlistPending(false)
    }
  }

  async function handleLogSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setMessage(null)
    setLogPending(true)

    const previousRelease = release
    const nextCounts = release.counts
      ? {
          ...release.counts,
          logs: release.isLogged ? release.counts.logs : release.counts.logs + 1,
        }
      : release.counts

    onReleaseChange({
      ...release,
      isListened: true,
      isLogged: logForm.diary ? true : release.isLogged,
      isWantToHear: false,
      counts: nextCounts,
      userRating: logForm.rating ? { id: release.userRating?.id || 'local', value: logForm.rating } : release.userRating,
    })

    try {
      const reviewContent = logForm.review.trim()
      const parsedTags = parseTagInput(logForm.tags)

      if (logForm.diary) {
        await createDiaryEntry({
          releaseId: release.id,
          listenedAt: new Date(`${logForm.listenedAt}T12:00:00.000Z`).toISOString(),
          rating: logForm.rating || undefined,
          relisten: logForm.relisten,
          containsSpoilers: logForm.containsSpoilers,
          tags: parsedTags.length ? parsedTags : undefined,
          createReview: reviewContent.length > 0,
          reviewContent: reviewContent || undefined,
        })
      } else {
        if (logForm.rating) {
          await rateRelease(release.id, logForm.rating)
        }
        if (reviewContent.length > 0) {
          await createReview({
            releaseId: release.id,
            content: reviewContent,
            rating: logForm.rating || undefined,
            relisten: logForm.relisten,
            containsSpoilers: logForm.containsSpoilers,
            tags: parsedTags.length ? parsedTags : undefined,
          })
        }
      }

      setLogOpen(false)
      setLogForm({
        listenedAt: todayValue(),
        rating: logForm.rating,
        review: '',
        relisten: true,
        containsSpoilers: false,
        tags: '',
        diary: true,
      })
      setMessage(logForm.diary ? 'Logged to diary.' : 'Review posted.')
      onDiaryCreated?.()
    } catch (caught: any) {
      onReleaseChange(previousRelease)
      setError(getErrorMessage(caught, 'Unable to save your log.'))
    } finally {
      setLogPending(false)
    }
  }

  const actionButtonClass = 'flex h-16 flex-col items-center justify-center gap-1 border border-white/10 bg-white/[0.035] text-xs font-semibold uppercase tracking-[0.12em] text-white/72 transition hover:border-white/18 hover:bg-white/[0.07] hover:text-white disabled:opacity-55'
  const isListened = Boolean(release.isListened || release.isLogged)

  return (
    <div className="space-y-4">
      <div className="overflow-hidden border border-white/10">
        <div className="grid grid-cols-3">
          <button type="button" onClick={handleListenToggle} disabled={listenPending} className={actionButtonClass}>
            <Eye className={isListened ? 'h-5 w-5 text-[#00c030]' : 'h-5 w-5'} />
            {isListened ? 'Listened' : 'Listen'}
          </button>
          <button type="button" onClick={handleLikeToggle} disabled={likePending} className={actionButtonClass}>
            <Heart className={release.isLiked ? 'h-5 w-5 fill-current text-[#ff7b54]' : 'h-5 w-5'} />
            Like
          </button>
          <button type="button" onClick={handleWatchlistToggle} disabled={watchlistPending || loggedLoading} className={actionButtonClass}>
            <BookmarkPlus className={release.isWantToHear ? 'h-5 w-5 text-[#8ecae6]' : 'h-5 w-5'} />
            Watchlist
          </button>
        </div>
        <div className="grid grid-cols-2">
          <button type="button" onClick={() => setRatingOpen((current) => !current)} className={actionButtonClass}>
            <Star className={release.userRating ? 'h-5 w-5 fill-current text-[#f0b429]' : 'h-5 w-5'} />
            {release.userRating ? formatRatingValue(release.userRating.value) : 'Rate'}
          </button>
          <button type="button" onClick={() => setLogOpen(true)} disabled={logPending} className={actionButtonClass}>
            <BookOpen className={release.isLogged ? 'h-5 w-5 text-[#48c774]' : 'h-5 w-5'} />
            {release.isLogged ? 'Logged' : 'Log'}
          </button>
        </div>
      </div>

      {ratingOpen ? (
        <div className="border border-white/10 bg-[#111820]/78 p-4">
          <RatingPicker
            value={release.userRating?.value ?? null}
            loadingValue={pendingRating}
            onRate={handleRate}
            onClear={handleClearRating}
          />
        </div>
      ) : null}

      {message ? <p className="text-sm text-[#8ecae6]">{message}</p> : null}
      {error ? <p className="text-sm text-[#ffb4a2]">{error}</p> : null}

      {logOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05070b]/78 px-4 py-8 backdrop-blur-sm" onClick={() => setLogOpen(false)}>
          <form
            onSubmit={handleLogSubmit}
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-lg border border-white/10 bg-[#101720] p-6 shadow-[0_28px_90px_rgba(0,0,0,0.5)]"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#8ecae6]">Diary</p>
                <h3 className="mt-2 text-2xl font-semibold text-white">Log {release.title}</h3>
              </div>
              <button type="button" onClick={() => setLogOpen(false)} className="inline-flex h-9 w-9 items-center justify-center border border-white/10 bg-white/[0.04] text-white/64 transition hover:bg-white/[0.08] hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6 space-y-4">
              <label className="block text-xs font-semibold uppercase tracking-[0.18em] text-white/42">
                Date
                <input
                  type="date"
                  value={logForm.listenedAt}
                  onChange={(event) => setLogForm((current) => ({ ...current, listenedAt: event.target.value }))}
                  className="z-input mt-2 h-11 w-full border border-white/10 bg-[#14181c] px-4 text-sm text-white outline-none focus:border-[#00c030]"
                  required
                />
              </label>

              <div className="border border-white/10 bg-white/[0.03] p-4">
                <RatingPicker
                  value={logForm.rating || null}
                  loadingValue={null}
                  onRate={(value) => setLogForm((current) => ({ ...current, rating: value }))}
                  onClear={() => setLogForm((current) => ({ ...current, rating: 0 }))}
                />
              </div>

              <label className="block text-xs font-semibold uppercase tracking-[0.18em] text-white/42">
                Review
                <textarea
                  value={logForm.review}
                  onChange={(event) => setLogForm((current) => ({ ...current, review: event.target.value }))}
                  rows={5}
                  placeholder="What did this sound like to you?"
                  className="z-input mt-2 w-full border border-white/10 bg-[#14181c] px-4 py-3 text-sm text-white outline-none focus:border-[#00c030]"
                />
              </label>

              <label className="block text-xs font-semibold uppercase tracking-[0.18em] text-white/42">
                Tags
                <input
                  type="text"
                  value={logForm.tags}
                  onChange={(event) => setLogForm((current) => ({ ...current, tags: event.target.value }))}
                  placeholder="vinyl, late night, 2026"
                  className="z-input mt-2 h-10 w-full border border-white/10 bg-[#14181c] px-4 text-sm text-white outline-none focus:border-[#00c030]"
                />
              </label>

              <div className="flex flex-wrap gap-5">
                <label className="flex items-center gap-2.5 text-sm text-white/70">
                  <input
                    type="checkbox"
                    checked={logForm.diary}
                    onChange={(event) => setLogForm((current) => ({ ...current, diary: event.target.checked }))}
                    className="h-4 w-4 accent-[#8ecae6]"
                  />
                  Add to diary
                </label>

                <label className="flex items-center gap-2.5 text-sm text-white/70">
                  <input
                    type="checkbox"
                    checked={logForm.relisten}
                    onChange={(event) => setLogForm((current) => ({ ...current, relisten: event.target.checked }))}
                    className="h-4 w-4 accent-[#00c030]"
                  />
                  Re-listen
                </label>

                <label className="flex items-center gap-2.5 text-sm text-white/70">
                  <input
                    type="checkbox"
                    checked={logForm.containsSpoilers}
                    onChange={(event) => setLogForm((current) => ({ ...current, containsSpoilers: event.target.checked }))}
                    className="h-4 w-4 accent-[#ff8000]"
                  />
                  Spoilers
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={logPending || (!logForm.diary && !logForm.review.trim() && !logForm.rating)}
              className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 bg-[#00c030] px-5 text-sm font-semibold text-[#14181c] transition hover:bg-[#00a629] disabled:opacity-60"
            >
              {logPending ? <BrandLoader className="h-4 w-auto" /> : null}
              Save
            </button>
          </form>
        </div>
      ) : null}
    </div>
  )
}
