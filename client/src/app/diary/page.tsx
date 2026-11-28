'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Activity, ChevronLeft, ChevronRight, FileText, PencilLine, Save, Trash2 } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ArtistCreditLine } from '@/components/music/artist-credit-line'
import { CoverArt } from '@/components/music/cover-art'
import { deleteDiaryEntry, getUserDiaryByCursor, updateDiaryEntry } from '@/lib/auth-api'
import { formatDate, formatRatingValue } from '@/lib/utils'
import type { DiaryEntry, DiaryMonthGroup } from '@/types'
import { useAuthStore } from '@/store/auth-store'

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
  const [editingEntry, setEditingEntry] = useState<DiaryEntry | null>(null)
  const [editDate, setEditDate] = useState('')
  const [editNotes, setEditNotes] = useState('')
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
      const response = await getUserDiaryByCursor(user.id, 20)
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

  const monthOptions = useMemo(() => groups.map((group) => group.month), [groups])
  const activeMonthIndex = Math.max(0, monthOptions.indexOf(activeMonth))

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
      const response = await getUserDiaryByCursor(user.id, 20, nextCursor)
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
    setEditNotes(entry.notes || '')
  }

  async function handleSaveEntry(event: FormEvent) {
    event.preventDefault()
    if (!editingEntry || mutatingId) return
    setMutatingId(editingEntry.id)
    try {
      await updateDiaryEntry(editingEntry.id, {
        listenedAt: new Date(editDate).toISOString(),
        notes: editNotes.trim() || null,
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
      setGroups((current) => current
        .map((group) => ({ ...group, entries: group.entries.filter((item) => item.id !== entry.id) }))
        .filter((group) => group.entries.length > 0))
      if (editingEntry?.id === entry.id) setEditingEntry(null)
    } finally {
      setMutatingId(null)
    }
  }

  if (!hydrated || loading) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-7xl items-center justify-center px-4 py-10 text-white/70">
        <BrandLoader className="h-5 w-auto" />
      </main>
    )
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="z-auth-panel p-8 text-white">
          <h1 className="text-3xl font-semibold">Sign in to open your diary</h1>
          <p className="mt-3 text-white/64">Your diary becomes the timeline of what you listened to, when you heard it, and what you thought about it.</p>
          <div className="mt-6 flex gap-3">
            <Link href="/auth/login" className="rounded bg-[#00c030] px-5 py-3 text-sm font-semibold text-[#14181c] transition hover:bg-[#00a629]">Sign In</Link>
            <Link href="/auth/register" className="rounded border border-white/12 bg-white/[0.04] px-5 py-3 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/[0.08]">Create Account</Link>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8">
      <section className="z-page-intro p-6 sm:p-8">
        <p className="z-kicker">Your diary</p>
        <h1 className="mt-4 font-['Georgia',_'Times_New_Roman',_serif] text-4xl text-white sm:text-5xl">Listening diary</h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-[#9ab]">
          Every record you logged, grouped by the month you heard it.
        </p>
      </section>

      {groups.length ? (
        <>
          <section className="z-panel sticky top-14 z-20 flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={activeMonthIndex <= 0}
                onClick={() => jumpToMonth(monthOptions[activeMonthIndex - 1])}
                className="inline-flex h-9 w-9 items-center justify-center rounded border border-white/10 text-white/72 transition hover:bg-white/[0.06] disabled:opacity-35"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <select
                value={activeMonth}
                onChange={(event) => jumpToMonth(event.target.value)}
                className="z-input h-9 border border-white/10 bg-[#14181c] px-3 text-sm font-semibold uppercase tracking-[0.12em] text-white outline-none focus:border-[#00c030]"
                aria-label="Jump to month"
              >
                {monthOptions.map((month) => <option key={month} value={month}>{month}</option>)}
              </select>
              <button
                type="button"
                disabled={activeMonthIndex >= monthOptions.length - 1}
                onClick={() => jumpToMonth(monthOptions[activeMonthIndex + 1])}
                className="inline-flex h-9 w-9 items-center justify-center rounded border border-white/10 text-white/72 transition hover:bg-white/[0.06] disabled:opacity-35"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#678]">{groups.reduce((total, group) => total + group.entries.length, 0)} loaded entries</p>
          </section>

          <section className="space-y-10">
            {groups.map((group) => (
              <section key={group.month} id={monthId(group.month)} aria-labelledby={`${monthId(group.month)}-heading`} className="scroll-mt-28">
                <div className="z-section-heading mb-3 flex items-baseline justify-between gap-4">
                  <h2 id={`${monthId(group.month)}-heading`} className="text-2xl font-semibold uppercase tracking-[0.08em] text-white">
                    {group.month}
                  </h2>
                  <span className="text-xs uppercase tracking-[0.2em] text-[#678]">
                    {group.entries.length} {group.entries.length === 1 ? 'listen' : 'listens'}
                  </span>
                </div>

                <div className="overflow-hidden rounded border border-white/8">
                  <div className="hidden grid-cols-[5.5rem_4rem_minmax(0,1fr)_5rem_4rem_4rem] border-b border-white/8 bg-[#1f2b38] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#678] md:grid">
                    <span>Date</span>
                    <span>Cover</span>
                    <span>Release</span>
                    <span>Rating</span>
                    <span>Notes</span>
                    <span>Edit</span>
                  </div>
                  <div className="divide-y divide-white/8">
                    {group.entries.map((entry) => (
                      <article key={entry.id} className="bg-[#14181c]/72 px-4 py-3 transition hover:bg-[#1f2b38]/78">
                        <div className="grid gap-3 md:grid-cols-[5.5rem_4rem_minmax(0,1fr)_5rem_4rem_4rem] md:items-center">
                          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#678]">{formatDate(entry.listenedAt).replace(/, \d{4}$/, '')}</p>
                          <Link href={`/releases/${entry.release.id}`} className="w-16 md:w-auto">
                            <CoverArt title={entry.release.title} artworkUrl={entry.release.artworkUrl} className="rounded" />
                          </Link>
                          <div className="min-w-0">
                            <Link href={`/releases/${entry.release.id}`} className="block truncate font-['Georgia',_'Times_New_Roman',_serif] text-xl text-white transition hover:text-[#40bcf4]">
                              {entry.release.title}
                            </Link>
                            <ArtistCreditLine credits={entry.release.artistCredits} className="mt-1 block truncate text-sm text-[#89a]" />
                          </div>
                          <p className="text-sm font-semibold text-[#f0b429]">{entry.rating ? `★ ${formatRatingValue(entry.rating.value)}` : '—'}</p>
                          <div>
                            {entry.notes || entry.review ? (
                              <span className="inline-flex h-8 w-8 items-center justify-center rounded border border-white/10 bg-white/[0.04] text-[#40bcf4]" title="Has notes or review">
                                <FileText className="h-4 w-4" />
                              </span>
                            ) : (
                              <span className="text-[#678]">—</span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button type="button" onClick={() => beginEdit(entry)} className="inline-flex h-8 w-8 items-center justify-center rounded border border-white/10 bg-white/[0.04] text-white/70 transition hover:text-white" title="Edit diary entry">
                              <PencilLine className="h-4 w-4" />
                            </button>
                            <button type="button" onClick={() => handleDeleteEntry(entry)} disabled={mutatingId === entry.id} className="inline-flex h-8 w-8 items-center justify-center rounded border border-white/10 bg-white/[0.04] text-white/45 transition hover:text-[#ffb4a2] disabled:opacity-50" title="Delete diary entry">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                        {entry.notes ? <p className="mt-3 text-sm leading-6 text-[#9ab] md:ml-[9.5rem]">{entry.notes}</p> : null}
                        {entry.review ? (
                          <Link href={`/reviews/${entry.review.id}`} className="mt-3 block border-l-2 border-[#40bcf4]/45 pl-4 text-sm leading-6 text-[#9ab] transition hover:text-white md:ml-[9.5rem]">
                            {entry.review.content}
                          </Link>
                        ) : null}
                      </article>
                    ))}
                  </div>
                </div>
              </section>
            ))}

            {hasMore ? (
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="inline-flex items-center gap-2 rounded bg-[#00c030] px-5 py-3 text-sm font-semibold text-[#14181c] transition hover:bg-[#00a629] disabled:opacity-70"
              >
                {loadingMore ? <BrandLoader className="h-4 w-auto" /> : <Activity className="h-4 w-4" />}
                Load more diary entries
              </button>
            ) : null}
          </section>
        </>
      ) : (
        <div className="z-panel p-8 text-white/60">
          Nothing logged yet. Add a release to start your diary.
        </div>
      )}

      {editingEntry ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" onClick={() => setEditingEntry(null)}>
          <form onSubmit={handleSaveEntry} onClick={(event) => event.stopPropagation()} className="z-panel w-full max-w-lg p-6">
            <p className="z-kicker">Edit diary entry</p>
            <h3 className="mt-2 font-['Georgia',_'Times_New_Roman',_serif] text-2xl text-white">{editingEntry.release.title}</h3>
            <label className="mt-5 block text-xs font-semibold uppercase tracking-[0.16em] text-[#678]">
              Date
              <input type="date" value={editDate} onChange={(event) => setEditDate(event.target.value)} className="z-input mt-2 h-11 w-full border border-white/10 bg-[#14181c] px-4 text-sm text-white outline-none focus:border-[#00c030]" required />
            </label>
            <label className="mt-4 block text-xs font-semibold uppercase tracking-[0.16em] text-[#678]">
              Notes
              <textarea value={editNotes} onChange={(event) => setEditNotes(event.target.value)} rows={5} className="z-input mt-2 w-full border border-white/10 bg-[#14181c] px-4 py-3 text-sm text-white placeholder:text-white/36 outline-none focus:border-[#00c030]" placeholder="Add notes for this listen" />
            </label>
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setEditingEntry(null)} className="rounded border border-white/12 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/[0.06]">Cancel</button>
              <button type="submit" disabled={mutatingId === editingEntry.id} className="inline-flex items-center gap-2 rounded bg-[#00c030] px-4 py-2 text-sm font-semibold text-[#14181c] transition hover:bg-[#00a629] disabled:opacity-60">
                {mutatingId === editingEntry.id ? <BrandLoader className="h-4 w-auto" /> : <Save className="h-4 w-4" />}
                Save
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </main>
  )
}
