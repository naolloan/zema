'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, Clock, Eye, Heart, ListPlus, PencilLine, Share2, Star, X } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { LogModal } from '@/components/music/log-modal'
import {
  addListItem,
  addReleaseLike,
  addWantToHear,
  getMyDiary,
  getMyLists,
  markReleaseListened,
  rateRelease,
  removeReleaseLike,
  removeReleaseRating,
  removeWantToHear,
  unmarkReleaseListened,
} from '@/lib/auth-api'
import { releaseHref } from '@/lib/routes'
import { formatRatingValue, RATING_VALUES } from '@/lib/utils'
import { useAuthStore } from '@/store/auth-store'
import type { List, Release } from '@/types'

interface ReleaseActionPanelProps {
  release: Release
  onReleaseChange: (release: Release) => void
  onDiaryCreated?: () => void
}

function getErrorMessage(caught: any, fallback: string) {
  return caught?.response?.data?.error || caught?.response?.data?.error?.message || fallback
}

export function ReleaseActionPanel({ release, onReleaseChange, onDiaryCreated }: ReleaseActionPanelProps) {
  const user = useAuthStore((state) => state.user)
  const [hoveredRating, setHoveredRating] = useState<number | null>(null)
  const [pendingRating, setPendingRating] = useState<number | null>(null)
  const [likePending, setLikePending] = useState(false)
  const [listenPending, setListenPending] = useState(false)
  const [watchlistPending, setWatchlistPending] = useState(false)
  const [loggedLoading, setLoggedLoading] = useState(false)
  const [logModalOpen, setLogModalOpen] = useState(false)
  const [listMenuOpen, setListMenuOpen] = useState(false)
  const [listsLoading, setListsLoading] = useState(false)
  const [lists, setLists] = useState<List[]>([])
  const [selectedListId, setSelectedListId] = useState('')
  const [addingToList, setAddingToList] = useState(false)
  const [copiedShare, setCopiedShare] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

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

  useEffect(() => {
    async function loadMyLists() {
      if (!listMenuOpen || !user?.id) return
      setListsLoading(true)
      try {
        const userLists = await getMyLists(user.id)
        setLists(userLists)
        if (userLists.length && !selectedListId) {
          setSelectedListId(userLists[0].id)
        }
      } catch {
        setLists([])
      } finally {
        setListsLoading(false)
      }
    }

    void loadMyLists()
  }, [listMenuOpen, selectedListId, user?.id])

  if (!user) {
    return (
      <div className="rounded-[3px] border border-white/10 bg-[#2c3440] p-4 text-center text-[13px] text-[#9ab]">
        <Link href="/auth/login" className="font-bold text-white transition hover:text-[#40bcf4]">
          Sign in
        </Link>{' '}
        to log, rate, or review.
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
        setMessage('Removed from want to hear.')
      } else {
        await addWantToHear(release.id)
        setMessage('Added to want to hear.')
      }
    } catch (caught: any) {
      onReleaseChange(previousRelease)
      setError(getErrorMessage(caught, 'Unable to update watchlist.'))
    } finally {
      setWatchlistPending(false)
    }
  }

  async function handleAddToList() {
    if (!selectedListId || addingToList) return
    setAddingToList(true)
    setError(null)
    setMessage(null)
    try {
      await addListItem(selectedListId, { releaseId: release.id })
      const target = lists.find((list) => list.id === selectedListId)
      setMessage(`Added to ${target?.title || 'list'}.`)
      setListMenuOpen(false)
    } catch (caught: any) {
      setError(getErrorMessage(caught, 'Unable to add to that list.'))
    } finally {
      setAddingToList(false)
    }
  }

  async function handleShare() {
    if (typeof window === 'undefined') return
    const url = `${window.location.origin}${releaseHref(release)}`
    try {
      await navigator.clipboard.writeText(url)
      setCopiedShare(true)
      setTimeout(() => setCopiedShare(false), 1800)
    } catch {
      setMessage(url)
    }
  }

  const isListened = Boolean(release.isListened || release.isLogged)
  const currentRating = release.userRating?.value ?? 0
  const displayedRating = hoveredRating ?? currentRating
  const displayedWidth = `${(displayedRating / 5) * 100}%`

  return (
    <div className="space-y-2.5">
      <div className="overflow-hidden rounded-[3px] border border-[#445566]/70 bg-[#2c3440] text-[#bbccdd] divide-y divide-[#3d4856]">
        {/* Row 1: Listen / Like / Watchlist */}
        <div className="grid grid-cols-3 divide-x divide-[#3d4856]">
          <button
            type="button"
            onClick={handleListenToggle}
            disabled={listenPending}
            className="flex flex-col items-center justify-center gap-1 py-3 text-[11px] font-semibold transition hover:bg-[#3a4b5c] hover:text-white disabled:opacity-55"
          >
            <Eye className={isListened ? 'h-5 w-5 text-[#00c030]' : 'h-5 w-5 text-[#9ab]'} />
            <span className={isListened ? 'text-white' : 'text-[#9ab]'}>{isListened ? 'Listened' : 'Listen'}</span>
          </button>

          <button
            type="button"
            onClick={handleLikeToggle}
            disabled={likePending}
            className="flex flex-col items-center justify-center gap-1 py-3 text-[11px] font-semibold transition hover:bg-[#3a4b5c] hover:text-white disabled:opacity-55"
          >
            <Heart className={release.isLiked ? 'h-5 w-5 fill-[#ff8000] text-[#ff8000]' : 'h-5 w-5 text-[#9ab]'} />
            <span className={release.isLiked ? 'text-white' : 'text-[#9ab]'}>{release.isLiked ? 'Liked' : 'Like'}</span>
          </button>

          <button
            type="button"
            onClick={handleWatchlistToggle}
            disabled={watchlistPending || loggedLoading}
            className="flex flex-col items-center justify-center gap-1 py-3 text-[11px] font-semibold transition hover:bg-[#3a4b5c] hover:text-white disabled:opacity-55"
          >
            <Clock className={release.isWantToHear ? 'h-5 w-5 text-[#40bcf4]' : 'h-5 w-5 text-[#9ab]'} />
            <span className={release.isWantToHear ? 'text-white' : 'text-[#9ab]'}>Watchlist</span>
          </button>
        </div>

        {/* Row 2: Inline Half-Step Star Picker */}
        <div className="px-3 py-2.5 text-center">
          <div className="mb-1 flex items-center justify-between text-[11px] text-[#89a]">
            <span>{hoveredRating !== null ? `${formatRatingValue(hoveredRating)}★` : currentRating ? 'Rated' : 'Rate'}</span>
            {currentRating > 0 ? (
              <button
                type="button"
                onClick={handleClearRating}
                disabled={pendingRating !== null}
                className="inline-flex items-center gap-0.5 text-[11px] text-[#89a] hover:text-white"
                title="Clear rating"
              >
                <X className="h-3 w-3" />
                Clear
              </button>
            ) : null}
          </div>
          <div className="relative mx-auto inline-flex" onMouseLeave={() => setHoveredRating(null)}>
            <div className="flex gap-1 text-[#445566]">
              {Array.from({ length: 5 }, (_, index) => (
                <Star key={`base-${index}`} className="h-6 w-6 fill-current" />
              ))}
            </div>
            <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ width: displayedWidth }}>
              <div className={hoveredRating !== null ? 'flex gap-1 text-[#40bcf4]' : 'flex gap-1 text-[#00c030]'}>
                {Array.from({ length: 5 }, (_, index) => (
                  <Star key={`fill-${index}`} className="h-6 w-6 fill-current" />
                ))}
              </div>
            </div>
            {pendingRating === null ? (
              <div className="absolute inset-0 grid grid-cols-10">
                {RATING_VALUES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-label={`Rate ${formatRatingValue(item)} stars`}
                    onMouseEnter={() => setHoveredRating(item)}
                    onClick={() => handleRate(item)}
                    className="h-6 w-full cursor-pointer"
                  />
                ))}
              </div>
            ) : null}
          </div>
        </div>

        {/* Row 3: Review or log */}
        <button
          type="button"
          onClick={() => setLogModalOpen(true)}
          className="flex w-full items-center justify-center gap-2 py-2.5 text-[13px] font-medium text-[#cde] transition hover:bg-[#3a4b5c] hover:text-white"
        >
          <PencilLine className="h-3.5 w-3.5 text-[#00c030]" />
          {release.isLogged ? 'Review or log again…' : 'Review or log…'}
        </button>

        {/* Row 4: Add to lists */}
        <div>
          <button
            type="button"
            onClick={() => setListMenuOpen((current) => !current)}
            className="flex w-full items-center justify-center gap-2 py-2.5 text-[13px] font-medium text-[#cde] transition hover:bg-[#3a4b5c] hover:text-white"
          >
            <ListPlus className="h-3.5 w-3.5 text-[#40bcf4]" />
            Add to lists…
          </button>

          {listMenuOpen ? (
            <div className="border-t border-[#3d4856] bg-[#1f2b38] p-3 space-y-2.5 text-left">
              {listsLoading ? (
                <div className="flex items-center gap-2 text-xs text-[#89a]">
                  <BrandLoader className="h-3.5 w-auto" />
                  Loading lists…
                </div>
              ) : lists.length ? (
                <>
                  <select
                    value={selectedListId}
                    onChange={(event) => setSelectedListId(event.target.value)}
                    className="h-9 w-full rounded-[3px] border border-[#445566] bg-[#14181c] px-2.5 text-xs text-white outline-none focus:border-[#00c030]"
                  >
                    {lists.map((list) => (
                      <option key={list.id} value={list.id}>{list.title}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddToList}
                    disabled={addingToList || !selectedListId}
                    className="w-full rounded-[3px] bg-[#00c030] py-1.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629] disabled:opacity-55"
                  >
                    {addingToList ? 'Adding…' : 'Add'}
                  </button>
                </>
              ) : (
                <Link href="/profile?tab=lists" className="block text-center text-xs font-semibold text-[#40bcf4] hover:text-white">
                  Create your first list →
                </Link>
              )}
            </div>
          ) : null}
        </div>

        {/* Row 5: Share */}
        <button
          type="button"
          onClick={handleShare}
          className="flex w-full items-center justify-center gap-2 py-2.5 text-[13px] font-medium text-[#9ab] transition hover:bg-[#3a4b5c] hover:text-white"
        >
          {copiedShare ? <Check className="h-3.5 w-3.5 text-[#00c030]" /> : <Share2 className="h-3.5 w-3.5" />}
          {copiedShare ? 'Link copied' : 'Share'}
        </button>
      </div>

      {message ? <p className="text-center text-xs text-[#40bcf4]">{message}</p> : null}
      {error ? <p className="text-center text-xs text-[#ffb4a2]">{error}</p> : null}

      <LogModal
        isOpen={logModalOpen}
        onClose={() => setLogModalOpen(false)}
        initialRelease={release}
        onLogged={() => {
          onReleaseChange({ ...release, isListened: true, isLogged: true, isWantToHear: false })
          onDiaryCreated?.()
        }}
      />
    </div>
  )
}
