'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  AlignLeft,
  ChevronLeft,
  ChevronRight,
  Heart,
  PencilLine,
  Plus,
  RotateCw,
  Save,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ArtistCreditLine } from '@/components/music/artist-credit-line'
import { CoverArt } from '@/components/music/cover-art'
import { LetterboxdStars } from '@/components/music/letterboxd-stars'
import { deleteDiaryEntry, getUserDiaryByCursor, updateDiaryEntry } from '@/lib/auth-api'
import { releaseHref, tagHref } from '@/lib/routes'
import type { DiaryEntry, DiaryMonthGroup } from '@/types'
import { useAuthStore } from '@/store/auth-store'

type DiaryFilter = 'all' | 'relisten' | 'reviewed' | 'rated'

function mergeDiaryGroups(current: DiaryMonthGroup[], incoming: DiaryMonthGroup[]) {
  const merged = current.map((group) => ({ ...group, entries: [...group.entries] }))

  for (const group of incoming) {
    const existing = merged.find((item) => item.month === group.month)
    if (existing) {
      const knownIds = new Set(existing.entries.map((entry) => entry.id))
      existing.entries.push(...group.entries.filter((entry) => !knownIds.has(entry.id)))
    } else {
      merged.push({ ...group, entries: [...group.entries] })
    }
  }

  return merged
}

function monthId(month: string) {
  return `diary-${month.replace(/\s+/g, '-').toLowerCase()}`
}

function toDateInput(value: string) {
  return new Date(value).toISOString().slice(0, 10)
}

function shortMonthLabel(month: string) {
  const parts = month.split(' ')
  if (parts.length >= 2) {
    return { mon: parts[0].slice(0, 3).toUpperCase(), yr: parts[1] }
  }
  return { mon: month.slice(0, 3).toUpperCase(), yr: '' }
}

export default function DiaryPage() {
  const { user, hydrated, hydrate, clearSession } = useAuthStore((state) => ({
    user: state.user,
    hydrated: state.hydrated,
    hydrate: state.hydrate,
    clearSession: state.clearSession,
  }))
  const [groups, setGroups] = useState<DiaryMonthGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [activeMonth, setActiveMonth] = useState('')
  const [filter, setFilter] = useState<DiaryFilter>('all')
  const [editingEntry, setEditingEntry] = useState<DiaryEntry | null>(null)
  const [editDate, setEditDate] = useState('')
  const [editRating, setEditRating] = useState<number>(0)
  const [editNotes, setEditNotes] = useState('')
  const [editRelisten, setEditRelisten] = useState(false)
  const [editSpoilers, setEditSpoilers] = useState(false)
  const [editTags, setEditTags] = useState('')
  const [mutatingId, setMutatingId] = useState<string | null>(null)

  useEffect(() => {
    hydrate()
  }, [hydrate])

  async function loadDiary() {
    if (!user) {
      setLoading(false)
      return
    }

    try {
      const response = await getUserDiaryByCursor(user.id, 30)
      setGroups(response.data)
      setActiveMonth(response.data[0]?.month || '')
      setNextCursor(response.pagination.nextCursor)
      setHasMore(response.pagination.hasMore)
    } catch {
      clearSession()
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (hydrated) {
      void loadDiary()
    }
  }, [clearSession, hydrated, user?.id])

  useEffect(() => {
    if (!hydrated || !user?.id) return
    const handleLogged = () => {
      void loadDiary()
    }
    window.addEventListener('zema:diary-logged', handleLogged)
    return () => window.removeEventListener('zema:diary-logged', handleLogged)
  }, [hydrated, user?.id])

  const filteredGroups = useMemo(() => {
    if (filter === 'all') return groups
    return groups
      .map((group) => ({
        ...group,
        entries: group.entries.filter((entry) => {
          if (filter === 'relisten') return Boolean(entry.relisten)
          if (filter === 'reviewed') return Boolean(entry.review || entry.notes)
          if (filter === 'rated') return Boolean(entry.rating?.value)
          return true
        }),
      }))
      .filter((group) => group.entries.length > 0)
  }, [filter, groups])

  const monthOptions = useMemo(() => filteredGroups.map((group) => group.month), [filteredGroups])
  const activeMonthIndex = Math.max(0, monthOptions.indexOf(activeMonth))
  const totalLoadedCount = useMemo(
    () => filteredGroups.reduce((total, group) => total + group.entries.length, 0),
    [filteredGroups],
  )

  function jumpToMonth(month: string) {
    setActiveMonth(month)
    document.getElementById(monthId(month))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  async function handleLoadMore() {
    setLoadingMore(true)
    try {
      if (!user || !nextCursor) {
        return
      }
      const response = await getUserDiaryByCursor(user.id, 30, nextCursor)
      setGroups((current) => mergeDiaryGroups(current, response.data))
      setNextCursor(response.pagination.nextCursor)
      setHasMore(response.pagination.hasMore)
    } catch {
      clearSession()
    } finally {
      setLoadingMore(false)
    }
  }

  function beginEdit(entry: DiaryEntry) {
    setEditingEntry(entry)
    setEditDate(toDateInput(entry.listenedAt))
    setEditRating(entry.rating?.value || 0)
    setEditNotes(entry.notes || '')
    setEditRelisten(Boolean(entry.relisten))
    setEditSpoilers(Boolean(entry.containsSpoilers))
    setEditTags((entry.tags || []).join(', '))
  }

  async function handleSaveEntry(event: FormEvent) {
    event.preventDefault()
    if (!editingEntry || mutatingId) return
    setMutatingId(editingEntry.id)
    try {
      const parsedTags = editTags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean)

      await updateDiaryEntry(editingEntry.id, {
        listenedAt: new Date(editDate).toISOString(),
        notes: editNotes.trim() || null,
        rating: editRating > 0 ? editRating : null,
        relisten: editRelisten,
        containsSpoilers: editSpoilers,
        tags: parsedTags,
      })
      setEditingEntry(null)
      await loadDiary()
    } finally {
      setMutatingId(null)
    }
  }

  async function handleDeleteEntry(entry: DiaryEntry) {
    if (mutatingId) return
    if (!window.confirm(`Remove "${entry.release.title}" from your diary?`)) return
    setMutatingId(entry.id)
    try {
      await deleteDiaryEntry(entry.id)
      setGroups((current) =>
        current
          .map((group) => ({ ...group, entries: group.entries.filter((item) => item.id !== entry.id) }))
          .filter((group) => group.entries.length > 0),
      )
      if (editingEntry?.id === entry.id) setEditingEntry(null)
    } finally {
      setMutatingId(null)
    }
  }

  if (!hydrated || loading) {
    return (
      <main className="min-h-screen bg-[#14181c] text-white">
        <div className="mx-auto flex min-h-[70vh] max-w-[950px] items-center justify-center px-4 py-10 text-[#99aabb]">
          <BrandLoader className="h-5 w-auto" />
        </div>
      </main>
    )
  }

  if (!user) {
    return (
      <main className="min-h-screen bg-[#14181c] text-white">
        <div className="mx-auto max-w-[950px] px-4 py-20 sm:px-6">
          <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 p-8">
            <h1 className="font-['TiemposTextWeb',_Georgia,_serif] text-3xl font-bold">Sign in to open your diary</h1>
            <p className="mt-3 text-sm text-[#99aabb]">
              Your diary tracks what you listened to, when you heard it, your ratings, re-listens, and notes.
            </p>
            <div className="mt-6 flex gap-3">
              <Link href="/auth/login" className="rounded-[3px] bg-[#00c030] px-5 py-2.5 text-sm font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629]">
                Sign In
              </Link>
              <Link href="/auth/register" className="rounded-[3px] border border-[#445566] bg-[#2c3440] px-5 py-2.5 text-sm font-semibold uppercase tracking-wider text-[#d8e0e8] transition hover:text-white">
                Create Account
              </Link>
            </div>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-[#14181c] text-white">
      <div className="mx-auto max-w-[950px] px-4 pb-16 pt-20 sm:px-6">
        {/* Letterboxd Diary Header */}
        <section className="flex flex-col gap-4 border-b border-[#2c3440] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#667788]">Listening Diary</p>
            <h1 className="mt-1 font-['TiemposTextWeb',_Georgia,_serif] text-[30px] font-bold leading-tight text-white">
              {user.displayName || user.username}&apos;s Diary
            </h1>
          </div>
          <Link
            href="/releases"
            className="inline-flex items-center gap-1.5 rounded-[3px] bg-[#00c030] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629]"
          >
            <Plus className="h-3.5 w-3.5" />
            Log a release
          </Link>
        </section>

        {groups.length ? (
          <>
            {/* Sticky Month Jumper + Letterboxd Filter Toolbar */}
            <section className="sticky top-14 z-20 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/95 px-3 py-2.5 backdrop-blur-sm">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={activeMonthIndex <= 0}
                  onClick={() => jumpToMonth(monthOptions[activeMonthIndex - 1])}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] border border-[#445566] bg-[#2c3440] text-[#d8e0e8] transition hover:text-white disabled:opacity-35"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <select
                  value={activeMonth}
                  onChange={(event) => jumpToMonth(event.target.value)}
                  className="h-8 rounded-[3px] border border-[#445566] bg-[#14181c] px-2.5 text-xs font-semibold uppercase tracking-[0.1em] text-white outline-none focus:border-[#00c030]"
                  aria-label="Jump to month"
                >
                  {monthOptions.map((month) => (
                    <option key={month} value={month}>
                      {month}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={activeMonthIndex >= monthOptions.length - 1}
                  onClick={() => jumpToMonth(monthOptions[activeMonthIndex + 1])}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] border border-[#445566] bg-[#2c3440] text-[#d8e0e8] transition hover:text-white disabled:opacity-35"
                  aria-label="Next month"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'rated', 'reviewed', 'relisten'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilter(tab)}
                    className={
                      filter === tab
                        ? 'rounded-[3px] bg-[#00c030] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white'
                        : 'rounded-[3px] border border-[#445566] bg-[#2c3440] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#99aabb] hover:text-white'
                    }
                  >
                    {tab === 'all' ? 'All' : tab === 'relisten' ? 'Re-listens' : tab}
                  </button>
                ))}
                <span className="ml-2 text-[11px] uppercase tracking-[0.1em] text-[#667788]">
                  {totalLoadedCount} {totalLoadedCount === 1 ? 'entry' : 'entries'}
                </span>
              </div>
            </section>

            {/* Letterboxd Calendar Table */}
            <section className="mt-6">
              <div className="hidden grid-cols-[4.5rem_2.75rem_3rem_minmax(0,1fr)_6.5rem_2.25rem_2.5rem_2.5rem_4.5rem] items-center gap-2 border-b border-[#445566]/60 px-2 pb-2 text-[11px] font-normal uppercase tracking-[0.1em] text-[#667788] md:grid">
                <span>Month</span>
                <span>Day</span>
                <span />
                <span>Release</span>
                <span>Rating</span>
                <span className="text-center">Like</span>
                <span className="text-center">Re</span>
                <span className="text-center">Rev</span>
                <span className="text-right">Edit</span>
              </div>

              <div className="divide-y divide-[#2c3440]">
                {filteredGroups.map((group) => {
                  const badge = shortMonthLabel(group.month)
                  return (
                    <div key={group.month} id={monthId(group.month)} className="scroll-mt-32 divide-y divide-[#2c3440]">
                      {group.entries.map((entry, idx) => {
                        const day = new Date(entry.listenedAt).getUTCDate()
                        const year = entry.release.releaseDate ? new Date(entry.release.releaseDate).getUTCFullYear() : null
                        const releaseLiked = Boolean(entry.release.isLiked)

                        return (
                          <article
                            key={entry.id}
                            className="px-2 py-2.5 transition hover:bg-[#1f2b38]/45"
                          >
                            <div className="grid grid-cols-[3rem_2.75rem_minmax(0,1fr)_auto] items-center gap-2 md:grid-cols-[4.5rem_2.75rem_3rem_minmax(0,1fr)_6.5rem_2.25rem_2.5rem_2.5rem_4.5rem]">
                              {/* Month Badge on first row of month */}
                              <div className="hidden md:block">
                                {idx === 0 ? (
                                  <div className="inline-flex flex-col items-center rounded-[2px] border border-[#445566]/60 bg-[#2c3440] px-2 py-1 leading-tight">
                                    <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#def]">{badge.mon}</span>
                                    <span className="text-[9px] text-[#99aabb]">{badge.yr}</span>
                                  </div>
                                ) : null}
                              </div>

                              {/* Day */}
                              <div className="font-['TiemposTextWeb',_Georgia,_serif] text-[19px] tabular-nums text-[#99aabb]">
                                {day}
                              </div>

                              {/* Mini Cover */}
                              <Link
                                href={releaseHref(entry.release)}
                                className="block w-11 overflow-hidden rounded-[2px] border border-[#2c3440]"
                              >
                                <CoverArt title={entry.release.title} artworkUrl={entry.release.artworkUrl} />
                              </Link>

                              {/* Release Title + Year + Artists */}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-baseline gap-1.5">
                                  <Link
                                    href={releaseHref(entry.release)}
                                    className="truncate font-['TiemposTextWeb',_Georgia,_serif] text-[16px] font-bold text-white transition hover:text-[#40bcf4]"
                                  >
                                    {entry.release.title}
                                  </Link>
                                  {year ? <span className="text-xs text-[#667788]">{year}</span> : null}
                                </div>
                                <ArtistCreditLine credits={entry.release.artistCredits} className="mt-0.5 block truncate text-xs text-[#99aabb]" />
                                {entry.tags && entry.tags.length > 0 ? (
                                  <div className="mt-1 flex flex-wrap gap-1">
                                    {entry.tags.slice(0, 4).map((tag) => (
                                      <Link
                                        key={tag}
                                        href={tagHref(tag, user?.username)}
                                        className="rounded-[2px] bg-[#2c3440] px-1.5 py-0.5 text-[10px] text-[#99aabb] transition hover:bg-[#3b4758] hover:text-white"
                                      >
                                        #{tag}
                                      </Link>
                                    ))}
                                  </div>
                                ) : null}
                              </div>

                              {/* Rating */}
                              <div className="hidden md:flex md:items-center">
                                {entry.rating ? (
                                  <LetterboxdStars value={entry.rating.value} />
                                ) : (
                                  <span className="text-xs text-[#445566]">—</span>
                                )}
                              </div>

                              {/* Liked */}
                              <div className="hidden md:flex md:justify-center">
                                {releaseLiked ? (
                                  <Heart className="h-3.5 w-3.5 fill-[#ff8000] text-[#ff8000]" aria-label="Liked release" />
                                ) : (
                                  <span className="text-xs text-[#445566]">—</span>
                                )}
                              </div>

                              {/* Re-listen */}
                              <div className="hidden md:flex md:justify-center">
                                {entry.relisten ? (
                                  <RotateCw className="h-3.5 w-3.5 text-[#40bcf4]" aria-label="Re-listen" />
                                ) : (
                                  <span className="text-xs text-[#445566]">—</span>
                                )}
                              </div>

                              {/* Review */}
                              <div className="hidden md:flex md:justify-center">
                                {entry.review ? (
                                  <Link
                                    href={`/reviews/${entry.review.id}`}
                                    className="text-[#99aabb] transition hover:text-white"
                                    title="Read review"
                                  >
                                    <AlignLeft className="h-3.5 w-3.5" />
                                  </Link>
                                ) : entry.notes ? (
                                  <span className="text-[#667788]" title={entry.notes}>
                                    <AlignLeft className="h-3.5 w-3.5" />
                                  </span>
                                ) : (
                                  <span className="text-xs text-[#445566]">—</span>
                                )}
                              </div>

                              {/* Edit / Delete */}
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => beginEdit(entry)}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-[3px] border border-[#445566]/60 bg-[#2c3440] text-[#99aabb] transition hover:text-white"
                                  title="Edit diary entry"
                                >
                                  <PencilLine className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteEntry(entry)}
                                  disabled={mutatingId === entry.id}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-[3px] border border-[#445566]/60 bg-[#2c3440] text-[#667788] transition hover:text-[#ff8000] disabled:opacity-50"
                                  title="Delete diary entry"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {entry.notes ? (
                              <p className="mt-2 border-l-2 border-[#2c3440] pl-3 text-xs leading-relaxed text-[#99aabb] md:ml-[10.5rem]">
                                {entry.notes}
                              </p>
                            ) : null}
                          </article>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            </section>

            {hasMore ? (
              <div className="mt-6">
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="inline-flex items-center gap-2 rounded-[3px] border border-[#445566] bg-[#2c3440] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#d8e0e8] transition hover:text-white disabled:opacity-60"
                >
                  {loadingMore ? <BrandLoader className="h-4 w-auto" /> : <Activity className="h-4 w-4" />}
                  Load older entries
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <div className="mt-8 rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/40 p-8 text-sm text-[#99aabb]">
            Nothing logged yet. Open any release page and click <strong className="text-white">Review or log…</strong> to build your diary.
          </div>
        )}

        {/* Edit Diary Entry Modal */}
        {editingEntry ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={() => setEditingEntry(null)}>
            <form
              onSubmit={handleSaveEntry}
              onClick={(event) => event.stopPropagation()}
              className="w-full max-w-lg rounded-[3px] border border-[#445566] bg-[#1f2b38] p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4 border-b border-[#2c3440] pb-3">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.12em] text-[#667788]">Edit diary entry</p>
                  <h3 className="mt-1 font-['TiemposTextWeb',_Georgia,_serif] text-xl font-bold text-white">
                    {editingEntry.release.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  className="rounded-[3px] p-1 text-[#99aabb] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-[#99aabb]">
                  Date
                  <input
                    type="date"
                    value={editDate}
                    onChange={(event) => setEditDate(event.target.value)}
                    className="mt-1.5 h-9 w-full rounded-[3px] border border-[#445566] bg-[#14181c] px-3 text-sm text-white outline-none focus:border-[#00c030]"
                    required
                  />
                </label>

                <div>
                  <span className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-[#99aabb]">Rating</span>
                  <div className="mt-2 flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setEditRating(editRating === star ? star - 0.5 : star)}
                        className="p-0.5 text-[#445566] transition hover:text-[#00c030]"
                        title={`${star} stars`}
                      >
                        <Star
                          className={
                            editRating >= star
                              ? 'h-5 w-5 fill-[#00c030] text-[#00c030]'
                              : editRating >= star - 0.5
                                ? 'h-5 w-5 fill-[#00c030]/50 text-[#00c030]'
                                : 'h-5 w-5'
                          }
                        />
                      </button>
                    ))}
                    {editRating > 0 ? (
                      <button
                        type="button"
                        onClick={() => setEditRating(0)}
                        className="ml-2 text-xs text-[#667788] hover:text-white"
                      >
                        Clear
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>

              <label className="mt-4 block text-[11px] font-semibold uppercase tracking-[0.1em] text-[#99aabb]">
                Notes
                <textarea
                  value={editNotes}
                  onChange={(event) => setEditNotes(event.target.value)}
                  rows={4}
                  className="mt-1.5 w-full rounded-[3px] border border-[#445566] bg-[#14181c] px-3 py-2 text-sm text-white placeholder:text-[#667788] outline-none focus:border-[#00c030]"
                  placeholder="Write notes about this listen…"
                />
              </label>

              <label className="mt-3 block text-[11px] font-semibold uppercase tracking-[0.1em] text-[#99aabb]">
                Tags (comma separated)
                <input
                  value={editTags}
                  onChange={(event) => setEditTags(event.target.value)}
                  className="mt-1.5 h-9 w-full rounded-[3px] border border-[#445566] bg-[#14181c] px-3 text-sm text-white placeholder:text-[#667788] outline-none focus:border-[#00c030]"
                  placeholder="late night, vinyl, concert"
                />
              </label>

              <div className="mt-4 flex flex-wrap gap-5 text-xs text-[#d8e0e8]">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editRelisten}
                    onChange={(event) => setEditRelisten(event.target.checked)}
                    className="rounded border-[#445566] bg-[#14181c] accent-[#00c030]"
                  />
                  I&apos;ve listened to this before
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editSpoilers}
                    onChange={(event) => setEditSpoilers(event.target.checked)}
                    className="rounded border-[#445566] bg-[#14181c] accent-[#ff8000]"
                  />
                  Contains spoilers
                </label>
              </div>

              <div className="mt-6 flex justify-end gap-3 border-t border-[#2c3440] pt-4">
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  className="rounded-[3px] border border-[#445566] bg-[#2c3440] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#d8e0e8] transition hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={mutatingId === editingEntry.id}
                  className="inline-flex items-center gap-2 rounded-[3px] bg-[#00c030] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629] disabled:opacity-60"
                >
                  {mutatingId === editingEntry.id ? <BrandLoader className="h-3.5 w-auto" /> : <Save className="h-3.5 w-3.5" />}
                  Save
                </button>
              </div>
            </form>
          </div>
        ) : null}
      </div>
    </main>
  )
}
