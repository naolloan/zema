'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, AudioLines, Check, Copy, Eye, GripVertical, LayoutGrid, List as ListIcon, MessageCircle, Send, Trash2 } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ListLikeButton } from '@/components/lists/list-like-button'
import { ArtistCreditLine } from '@/components/music/artist-credit-line'
import { CoverArt } from '@/components/music/cover-art'
import { LetterboxdStars } from '@/components/music/letterboxd-stars'
import { ReleaseQuickMenu } from '@/components/music/release-quick-menu'
import { UserAvatar } from '@/components/profile/user-avatar'
import {
  addListComment,
  cloneList,
  deleteList,
  deleteListComment,
  getListById,
  removeListItem,
  reorderListItems,
  updateList,
  updateListItem,
} from '@/lib/auth-api'
import { listHref, releaseHref, tagHref, userHref, userSectionHref } from '@/lib/routes'
import { formatDate } from '@/lib/utils'
import { useAuthStore } from '@/store/auth-store'
import type { List, ListItem } from '@/types'

type ListSortOption = 'order' | 'newest' | 'oldest' | 'rating' | 'title'
type ReleaseTypeFilter = 'ALL' | 'ALBUM' | 'EP' | 'SINGLE' | 'MIXTAPE'

function formatListCategory(category: List['category']) {
  return {
    MIXED: 'Mixed',
    ALBUMS: 'Albums',
    SINGLES: 'Singles',
    EPS: 'EPs',
    MIXTAPES: 'Mixtapes',
  }[category]
}

export function ListDetailView({ listId }: { listId: string }) {
  const router = useRouter()
  const { user, hydrated, hydrate } = useAuthStore((state) => ({
    user: state.user,
    hydrated: state.hydrated,
    hydrate: state.hydrate,
  }))
  const [list, setList] = useState<List | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [editIsRanked, setEditIsRanked] = useState(false)
  const [editIsPublic, setEditIsPublic] = useState(true)
  const [editTags, setEditTags] = useState('')
  const [sortBy, setSortBy] = useState<ListSortOption>('order')
  const [typeFilter, setTypeFilter] = useState<ReleaseTypeFilter>('ALL')
  const [viewMode, setViewMode] = useState<'grid' | 'detailed'>('grid')
  const [commentValue, setCommentValue] = useState('')
  const [commentPending, setCommentPending] = useState(false)
  const [cloning, setCloning] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [reordering, setReordering] = useState(false)
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null)
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    hydrate()
  }, [hydrate])

  useEffect(() => {
    async function loadList() {
      if (!listId) return
      setLoading(true)
      try {
        const data = await getListById(listId)
        setList(data)
        setTitle(data.title)
        setDescription(data.description || '')
        setEditIsRanked(Boolean(data.isRanked))
        setEditIsPublic(Boolean(data.isPublic))
        setEditTags((data.tags || []).join(', '))
      } catch {
        setList(null)
      } finally {
        setLoading(false)
      }
    }

    void loadList()
  }, [listId])

  const isOwner = Boolean(user && list && user.id === list.user.id)
  const listenedSet = useMemo(() => new Set(list?.viewerListenedIds || []), [list?.viewerListenedIds])

  const totalItems = list?.items?.length || 0
  const listenedCount = useMemo(
    () => (list?.items || []).filter((item) => listenedSet.has(item.release.id)).length,
    [list?.items, listenedSet],
  )
  const listenedPercent = totalItems > 0 ? Math.round((listenedCount / totalItems) * 100) : 0

  const filteredItems = useMemo<ListItem[]>(() => {
    const base = (list?.items || []).filter((item) => (typeFilter === 'ALL' ? true : item.release.type === typeFilter))
    const copy = [...base]
    if (sortBy === 'newest') {
      copy.sort((a, b) => new Date(b.release.releaseDate || 0).getTime() - new Date(a.release.releaseDate || 0).getTime())
    } else if (sortBy === 'oldest') {
      copy.sort((a, b) => new Date(a.release.releaseDate || 0).getTime() - new Date(b.release.releaseDate || 0).getTime())
    } else if (sortBy === 'rating') {
      copy.sort((a, b) => (b.release.averageRating || 0) - (a.release.averageRating || 0))
    } else if (sortBy === 'title') {
      copy.sort((a, b) => a.release.title.localeCompare(b.release.title))
    } else {
      copy.sort((a, b) => a.position - b.position)
    }
    return copy
  }, [list?.items, sortBy, typeFilter])

  async function handleSaveMeta() {
    if (!list || !isOwner) return
    try {
      const tags = editTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
      const updated = await updateList(list.id, {
        title,
        description,
        isRanked: editIsRanked,
        isPublic: editIsPublic,
        tags,
      })
      setList({ ...list, ...updated })
      setEditing(false)
      setError(null)
    } catch (caught: any) {
      setError(caught?.response?.data?.error || 'Unable to update this list right now.')
    }
  }

  async function handleCloneList() {
    if (!list || cloning) return
    if (!user) {
      router.push('/auth/login')
      return
    }
    setCloning(true)
    try {
      const cloned = await cloneList(list.id)
      router.push(listHref(cloned))
    } catch (caught: any) {
      setError(caught?.response?.data?.error || 'Unable to clone this list right now.')
      setCloning(false)
    }
  }

  async function handleDeleteList() {
    if (!list || !isOwner || deleting) return
    if (!window.confirm(`Delete "${list.title}"? This cannot be undone.`)) return
    setDeleting(true)
    try {
      await deleteList(list.id)
      router.push('/lists')
    } catch (caught: any) {
      setError(caught?.response?.data?.error || 'Unable to delete this list right now.')
      setDeleting(false)
    }
  }

  async function handleRemoveItem(itemId: string) {
    if (!list || !isOwner) return
    try {
      await removeListItem(list.id, itemId)
      setList({
        ...list,
        items: (list.items || []).filter((item) => item.id !== itemId),
        itemsCount: Math.max(0, list.itemsCount - 1),
      })
      setError(null)
    } catch (caught: any) {
      setError(caught?.response?.data?.error || 'Unable to remove this item right now.')
    }
  }

  async function handleUpdateItem(itemId: string, notes: string) {
    if (!list || !isOwner) return
    try {
      const updated = await updateListItem(list.id, itemId, { notes })
      setList({
        ...list,
        items: (list.items || []).map((item) => (item.id === itemId ? { ...item, ...updated } : item)),
      })
      setError(null)
    } catch (caught: any) {
      setError(caught?.response?.data?.error || 'Unable to update notes right now.')
    }
  }

  async function handleAddComment() {
    if (!list || !commentValue.trim()) return
    try {
      setCommentPending(true)
      const comment = await addListComment(list.id, { content: commentValue.trim() })
      setList({ ...list, comments: [...(list.comments || []), comment], commentsCount: (list.commentsCount || 0) + 1 })
      setCommentValue('')
      setError(null)
    } catch (caught: any) {
      setError(caught?.response?.data?.error || 'Unable to add a comment right now.')
    } finally {
      setCommentPending(false)
    }
  }

  async function handleReorderMove(sourceItemId: string, targetIndex: number) {
    if (!list || !isOwner || reordering) return
    const ordered = [...(list.items || [])].sort((a, b) => a.position - b.position)
    const fromIndex = ordered.findIndex((item) => item.id === sourceItemId)
    if (fromIndex < 0 || targetIndex < 0 || targetIndex >= ordered.length || fromIndex === targetIndex) {
      return
    }

    const nextItems = [...ordered]
    const [moved] = nextItems.splice(fromIndex, 1)
    nextItems.splice(targetIndex, 0, moved)
    const renumbered = nextItems.map((item, idx) => ({ ...item, position: idx + 1 }))

    const previousItems = list.items || []
    setList({ ...list, items: renumbered })
    setReordering(true)
    setError(null)

    try {
      await reorderListItems(list.id, renumbered.map((item) => item.id))
    } catch (caught: any) {
      setList({ ...list, items: previousItems })
      setError(caught?.response?.data?.error || 'Unable to save new list order right now.')
    } finally {
      setReordering(false)
    }
  }

  async function handleDeleteComment(commentId: string) {
    if (!list) return
    try {
      setCommentPending(true)
      await deleteListComment(list.id, commentId)
      setList({
        ...list,
        comments: (list.comments || []).filter((comment) => comment.id !== commentId),
        commentsCount: Math.max(0, (list.commentsCount || 0) - 1),
      })
      setError(null)
    } catch (caught: any) {
      setError(caught?.response?.data?.error || 'Unable to delete this comment right now.')
    } finally {
      setCommentPending(false)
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

  if (!list) {
    return (
      <main className="min-h-screen bg-[#14181c] text-white">
        <div className="mx-auto max-w-[950px] px-4 py-20 sm:px-6">
          <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 p-8">
            <h1 className="font-['TiemposTextWeb',_Georgia,_serif] text-3xl font-bold">List not found</h1>
          </div>
        </div>
      </main>
    )
  }

  const canReorder = isOwner && sortBy === 'order' && typeFilter === 'ALL' && filteredItems.length > 1

  return (
    <main className="min-h-screen bg-[#14181c] text-white">
      <div className="mx-auto max-w-[950px] px-4 pb-16 pt-8 sm:px-6">
        <div className="mb-4">
          <Link
            href={isOwner ? '/profile#manage-lists' : userSectionHref(list.user, 'lists')}
            className="text-xs font-semibold uppercase tracking-[0.1em] text-[#667788] transition hover:text-[#40bcf4]"
          >
            {isOwner ? '← Your lists' : `← More lists by ${list.user.displayName || list.user.username}`}
          </Link>
        </div>

        {/* Letterboxd List Header */}
        <section className="border-b border-[#2c3440] pb-6">
          {editing && isOwner ? (
            <div className="space-y-4 rounded-[3px] border border-[#445566] bg-[#1f2b38] p-5">
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="List name"
                className="h-10 w-full rounded-[3px] border border-[#445566] bg-[#14181c] px-3 text-sm text-white outline-none focus:border-[#00c030]"
              />
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="List description"
                className="min-h-[100px] w-full rounded-[3px] border border-[#445566] bg-[#14181c] px-3 py-2 text-sm text-white outline-none focus:border-[#00c030]"
              />
              <input
                value={editTags}
                onChange={(event) => setEditTags(event.target.value)}
                placeholder="Tags (comma separated)"
                className="h-9 w-full rounded-[3px] border border-[#445566] bg-[#14181c] px-3 text-sm text-white outline-none focus:border-[#00c030]"
              />
              <div className="flex flex-wrap gap-5 text-xs text-[#d8e0e8]">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editIsRanked}
                    onChange={(event) => setEditIsRanked(event.target.checked)}
                    className="accent-[#00c030]"
                  />
                  Ranked list (numbered 1–{list.itemsCount})
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editIsPublic}
                    onChange={(event) => setEditIsPublic(event.target.checked)}
                    className="accent-[#00c030]"
                  />
                  Public list
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSaveMeta}
                  className="rounded-[3px] bg-[#00c030] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629]"
                >
                  Save changes
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-[3px] border border-[#445566] bg-[#2c3440] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#d8e0e8] hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-[1fr_220px] lg:grid-cols-[1fr_230px]">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#99aabb]">
                  <Link href={userHref(list.user)} className="inline-flex items-center gap-2 hover:text-white">
                    <UserAvatar user={list.user} className="h-6 w-6" textClassName="text-[10px]" />
                    <span>
                      List by <strong className="text-white">{list.user.displayName || list.user.username}</strong>
                    </span>
                  </Link>
                  <span>·</span>
                  <span>Published {formatDate(list.createdAt)}</span>
                  {list.isRanked ? (
                    <span className="rounded-[2px] bg-[#00c030]/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#00c030]">
                      Ranked
                    </span>
                  ) : null}
                  {!list.isPublic ? (
                    <span className="rounded-[2px] bg-[#2c3440] px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-[#99aabb]">
                      Private
                    </span>
                  ) : null}
                  <span className="rounded-[2px] border border-[#2c3440] px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-[#667788]">
                    {formatListCategory(list.category)}
                  </span>
                </div>

                <h1 className="mt-3 font-['TiemposTextWeb',_Georgia,_serif] text-[30px] font-bold leading-tight text-white">
                  {list.title}
                </h1>
                {list.description ? (
                  <p className="mt-3 max-w-2xl whitespace-pre-line font-['TiemposTextWeb',_Georgia,_serif] text-[15px] leading-relaxed text-[#99aabb]">
                    {list.description}
                  </p>
                ) : null}

                {list.tags && list.tags.length > 0 ? (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {list.tags.map((tag) => (
                      <Link
                        key={tag}
                        href={tagHref(tag)}
                        className="rounded-[2px] border border-[#2c3440] bg-[#1f2b38] px-2 py-0.5 text-[11px] text-[#99aabb] transition hover:border-[#445566] hover:text-white"
                      >
                        #{tag}
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Right Sidebar Controls & Progress */}
              <aside className="space-y-3 rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {list.isPublic ? (
                    <ListLikeButton
                      listId={list.id}
                      ownerId={list.user.id}
                      initialLikesCount={list.likesCount}
                      initialIsLiked={list.isLiked}
                    />
                  ) : null}
                  <span className="inline-flex items-center gap-1 text-[#99aabb]">
                    <MessageCircle className="h-3.5 w-3.5" />
                    {(list.comments || []).length}
                  </span>
                </div>

                {user && totalItems > 0 ? (
                  <div className="border-t border-[#2c3440] pt-3">
                    <div className="flex items-center justify-between text-[11px] text-[#99aabb]">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3.5 w-3.5 text-[#00c030]" />
                        You&apos;ve heard {listenedCount} of {totalItems}
                      </span>
                      <span className="font-semibold text-white">{listenedPercent}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-[2px] bg-[#2c3440]">
                      <div
                        className="h-full bg-[#00c030] transition-all"
                        style={{ width: `${listenedPercent}%` }}
                      />
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-col gap-2 border-t border-[#2c3440] pt-3">
                  {list.isPublic || isOwner ? (
                    <button
                      type="button"
                      onClick={handleCloneList}
                      disabled={cloning}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-[3px] border border-[#445566] bg-[#2c3440] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#d8e0e8] transition hover:text-white disabled:opacity-60"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {cloning ? 'Cloning...' : 'Clone this list'}
                    </button>
                  ) : null}

                  {isOwner ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setEditing(true)}
                        className="inline-flex w-full items-center justify-center rounded-[3px] border border-[#445566] bg-[#14181c] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#d8e0e8] transition hover:text-white"
                      >
                        Edit list details
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteList}
                        disabled={deleting}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-[3px] border border-[#ff8000]/30 bg-[#ff8000]/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#ffaa55] transition hover:bg-[#ff8000]/20 disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {deleting ? 'Deleting...' : 'Delete list'}
                      </button>
                    </>
                  ) : null}
                </div>
              </aside>
            </div>
          )}
        </section>

        {error ? (
          <p className="mt-4 rounded-[3px] border border-[#ff8000]/40 bg-[#ff8000]/10 px-4 py-2.5 text-sm text-[#ffd2a6]">
            {error}
          </p>
        ) : null}

        {/* Letterboxd Filter / Sort / Density Toolbar */}
        <section className="mt-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#2c3440] pb-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value as ReleaseTypeFilter)}
              className="h-8 rounded-[3px] border border-[#445566] bg-[#1f2b38] px-2.5 text-xs text-[#d8e0e8] outline-none focus:border-[#00c030]"
              aria-label="Filter by format"
            >
              <option value="ALL">All formats ({totalItems})</option>
              <option value="ALBUM">Albums</option>
              <option value="EP">EPs</option>
              <option value="SINGLE">Singles</option>
              <option value="MIXTAPE">Mixtapes</option>
            </select>

            <select
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value as ListSortOption)}
              className="h-8 rounded-[3px] border border-[#445566] bg-[#1f2b38] px-2.5 text-xs text-[#d8e0e8] outline-none focus:border-[#00c030]"
              aria-label="Sort list items"
            >
              <option value="order">Sort by list order</option>
              <option value="newest">Release date (newest)</option>
              <option value="oldest">Release date (oldest)</option>
              <option value="rating">Average rating</option>
              <option value="title">Release title (A–Z)</option>
            </select>
          </div>

          <div className="flex items-center gap-3">
            {canReorder ? (
              <span className="hidden text-[11px] text-[#667788] sm:inline">
                {reordering ? 'Saving order…' : 'Drag or use arrows to reorder'}
              </span>
            ) : null}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={
                  viewMode === 'grid'
                    ? 'rounded-[3px] bg-[#2c3440] p-1.5 text-white'
                    : 'rounded-[3px] p-1.5 text-[#667788] hover:text-white'
                }
                title="Poster grid"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('detailed')}
                className={
                  viewMode === 'detailed'
                    ? 'rounded-[3px] bg-[#2c3440] p-1.5 text-white'
                    : 'rounded-[3px] p-1.5 text-[#667788] hover:text-white'
                }
                title="Detailed view with notes"
              >
                <ListIcon className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>

        {/* List Items: Poster Grid or Detailed Notes View */}
        {viewMode === 'grid' ? (
          <section className="mt-6 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-4 md:grid-cols-5">
            {filteredItems.map((item, idx) => {
              const heard = listenedSet.has(item.release.id)
              const isDropTarget = dragOverItemId === item.id && draggedItemId !== item.id
              return (
                <article
                  key={item.id}
                  draggable={canReorder}
                  onDragStart={() => setDraggedItemId(item.id)}
                  onDragOver={(event) => {
                    if (!canReorder) return
                    event.preventDefault()
                    setDragOverItemId(item.id)
                  }}
                  onDragLeave={() => {
                    if (dragOverItemId === item.id) setDragOverItemId(null)
                  }}
                  onDrop={(event) => {
                    event.preventDefault()
                    if (draggedItemId && draggedItemId !== item.id) {
                      void handleReorderMove(draggedItemId, idx)
                    }
                    setDraggedItemId(null)
                    setDragOverItemId(null)
                  }}
                  onDragEnd={() => {
                    setDraggedItemId(null)
                    setDragOverItemId(null)
                  }}
                  className={`group flex flex-col transition ${isDropTarget ? 'ring-2 ring-[#40bcf4] rounded-[3px]' : ''}`}
                >
                  <div className="relative overflow-hidden rounded-[3px] border border-[#2c3440] transition-colors group-hover:border-[#00c030]">
                    <Link href={releaseHref(item.release)} className="block aspect-square bg-[#1f2b38]">
                      <CoverArt title={item.release.title} artworkUrl={item.release.artworkUrl} />
                    </Link>

                    {list.isRanked ? (
                      <span className="absolute left-1.5 top-1.5 rounded-[2px] bg-[#14181c]/90 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-white ring-1 ring-[#00c030]/60">
                        {item.position}
                      </span>
                    ) : null}

                    {heard ? (
                      <span
                        title="Listened"
                        className="absolute bottom-1.5 left-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#14181c]/90 text-[#00c030] ring-1 ring-[#00c030]/60"
                      >
                        <Check className="h-3 w-3" />
                      </span>
                    ) : null}

                    <div className="absolute right-1.5 top-1.5 opacity-0 transition group-hover:opacity-100">
                      <ReleaseQuickMenu
                        release={item.release}
                        buttonClassName="inline-flex h-7 w-7 items-center justify-center rounded-[3px] border border-[#445566] bg-[#14181c]/90 text-[#d8e0e8] hover:text-white"
                        panelClassName="absolute right-0 top-9 z-30 w-64 rounded-[3px] border border-[#445566] bg-[#2c3440] p-3.5 shadow-xl"
                      />
                    </div>
                  </div>

                  <div className="mt-1.5 min-w-0">
                    <Link
                      href={releaseHref(item.release)}
                      className="block truncate text-xs font-semibold text-[#def] transition hover:text-[#40bcf4]"
                    >
                      {item.release.title}
                    </Link>
                    {item.release.averageRating ? (
                      <div className="mt-0.5 flex items-center gap-1">
                        <LetterboxdStars value={item.release.averageRating} />
                      </div>
                    ) : null}
                    {isOwner ? (
                      <div className="mt-1 flex items-center gap-2">
                        {canReorder ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleReorderMove(item.id, idx - 1)}
                              disabled={idx === 0 || reordering}
                              title="Move earlier"
                              className="inline-flex h-5 w-5 items-center justify-center rounded-[2px] border border-[#2c3440] bg-[#1f2b38] text-[#99aabb] hover:text-white disabled:opacity-35"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleReorderMove(item.id, idx + 1)}
                              disabled={idx === filteredItems.length - 1 || reordering}
                              title="Move later"
                              className="inline-flex h-5 w-5 items-center justify-center rounded-[2px] border border-[#2c3440] bg-[#1f2b38] text-[#99aabb] hover:text-white disabled:opacity-35"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                          </div>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.id)}
                          className="text-[10px] uppercase tracking-wider text-[#ffaa55] hover:text-white"
                        >
                          Remove
                        </button>
                      </div>
                    ) : item.notes ? (
                      <p className="mt-1 line-clamp-2 text-[11px] text-[#99aabb]">{item.notes}</p>
                    ) : null}
                  </div>
                </article>
              )
            })}
          </section>
        ) : (
          <section className="mt-4 divide-y divide-[#2c3440]">
            {filteredItems.map((item, idx) => {
              const year = item.release.releaseDate ? new Date(item.release.releaseDate).getUTCFullYear() : null
              const heard = listenedSet.has(item.release.id)
              const isDropTarget = dragOverItemId === item.id && draggedItemId !== item.id
              return (
                <article
                  key={item.id}
                  draggable={canReorder}
                  onDragStart={() => setDraggedItemId(item.id)}
                  onDragOver={(event) => {
                    if (!canReorder) return
                    event.preventDefault()
                    setDragOverItemId(item.id)
                  }}
                  onDragLeave={() => {
                    if (dragOverItemId === item.id) setDragOverItemId(null)
                  }}
                  onDrop={(event) => {
                    event.preventDefault()
                    if (draggedItemId && draggedItemId !== item.id) {
                      void handleReorderMove(draggedItemId, idx)
                    }
                    setDraggedItemId(null)
                    setDragOverItemId(null)
                  }}
                  onDragEnd={() => {
                    setDraggedItemId(null)
                    setDragOverItemId(null)
                  }}
                  className={`flex flex-col gap-4 py-4 sm:flex-row sm:items-start ${isDropTarget ? 'bg-[#1f2b38]/60' : ''}`}
                >
                  <div className="flex items-start gap-2.5">
                    {canReorder ? (
                      <span className="cursor-grab pt-1 text-[#667788] hover:text-white" title="Drag to reorder">
                        <GripVertical className="h-4 w-4" />
                      </span>
                    ) : null}
                    <span className="w-6 shrink-0 pt-1 text-right font-mono text-xs font-bold tabular-nums text-[#667788]">
                      {item.position}.
                    </span>
                    <Link
                      href={releaseHref(item.release)}
                      className="block w-16 shrink-0 overflow-hidden rounded-[2px] border border-[#2c3440]"
                    >
                      <CoverArt title={item.release.title} artworkUrl={item.release.artworkUrl} />
                    </Link>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <Link
                          href={releaseHref(item.release)}
                          className="font-['TiemposTextWeb',_Georgia,_serif] text-lg font-bold text-white transition hover:text-[#40bcf4]"
                        >
                          {item.release.title}
                        </Link>
                        {year ? <span className="ml-2 text-xs text-[#667788]">{year}</span> : null}
                      </div>
                      <div className="flex items-center gap-2">
                        {heard ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00c030]">
                            <Check className="h-3 w-3" /> Listened
                          </span>
                        ) : null}
                        {item.release.averageRating ? <LetterboxdStars value={item.release.averageRating} /> : null}
                      </div>
                    </div>
                    <ArtistCreditLine credits={item.release.artistCredits} className="mt-0.5 block text-xs text-[#99aabb]" />

                    {isOwner ? (
                      <div className="mt-3 space-y-2">
                        <textarea
                          defaultValue={item.notes || ''}
                          onBlur={(event) => handleUpdateItem(item.id, event.target.value)}
                          className="min-h-[60px] w-full rounded-[3px] border border-[#445566] bg-[#14181c] px-3 py-2 text-xs text-white placeholder:text-[#667788] outline-none focus:border-[#00c030]"
                          placeholder="Add curator notes for this entry…"
                        />
                        <div className="flex flex-wrap items-center gap-3">
                          {canReorder ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleReorderMove(item.id, idx - 1)}
                                disabled={idx === 0 || reordering}
                                className="inline-flex items-center gap-1 rounded-[2px] border border-[#2c3440] bg-[#1f2b38] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#99aabb] hover:text-white disabled:opacity-35"
                              >
                                <ArrowUp className="h-3 w-3" /> Up
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleReorderMove(item.id, idx + 1)}
                                disabled={idx === filteredItems.length - 1 || reordering}
                                className="inline-flex items-center gap-1 rounded-[2px] border border-[#2c3440] bg-[#1f2b38] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#99aabb] hover:text-white disabled:opacity-35"
                              >
                                <ArrowDown className="h-3 w-3" /> Down
                              </button>
                            </div>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            className="text-[11px] font-semibold uppercase tracking-wider text-[#ffaa55] hover:text-white"
                          >
                            Remove from list
                          </button>
                        </div>
                      </div>
                    ) : item.notes ? (
                      <p className="mt-2 font-['TiemposTextWeb',_Georgia,_serif] text-sm leading-relaxed text-[#99aabb]">
                        {item.notes}
                      </p>
                    ) : null}
                  </div>
                </article>
              )
            })}
          </section>
        )}

        {!filteredItems.length ? (
          <div className="mt-6 rounded-[3px] border border-dashed border-[#2c3440] bg-[#1f2b38]/30 px-6 py-12 text-center">
            <AudioLines className="mx-auto h-7 w-7 text-[#445566]" />
            <p className="mt-3 text-sm font-semibold text-[#d8e0e8]">No matching releases in this list</p>
          </div>
        ) : null}

        {/* Comments */}
        <section className="mt-10 border-t border-[#2c3440] pt-6">
          <div className="mb-3 flex items-baseline justify-between border-b border-[#2c3440] pb-2">
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#99aabb]">
              Comments ({(list.comments || []).length})
            </h2>
          </div>

          <div className="divide-y divide-[#2c3440]">
            {(list.comments || []).map((comment) => (
              <div key={comment.id} className="py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <UserAvatar user={comment.user} className="h-7 w-7" textClassName="text-[10px]" />
                    <Link href={userHref(comment.user)} className="text-xs font-bold text-[#d8e0e8] hover:text-white">
                      {comment.user.displayName || comment.user.username}
                    </Link>
                    <span className="text-[11px] text-[#667788]">{formatDate(comment.createdAt)}</span>
                  </div>
                  {user?.id === comment.user.id ? (
                    <button
                      type="button"
                      onClick={() => handleDeleteComment(comment.id)}
                      className="text-[#667788] transition hover:text-[#ff8000]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
                <p className="mt-2 font-['TiemposTextWeb',_Georgia,_serif] text-sm leading-relaxed text-[#99aabb]">
                  {comment.content}
                </p>
              </div>
            ))}
            {!list.comments?.length ? <p className="py-4 text-xs text-[#667788]">No comments yet.</p> : null}
          </div>

          {user ? (
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input
                value={commentValue}
                onChange={(event) => setCommentValue(event.target.value)}
                placeholder="Write a comment…"
                className="h-9 flex-1 rounded-[3px] border border-[#445566] bg-[#14181c] px-3 text-sm text-white placeholder:text-[#667788] outline-none focus:border-[#00c030]"
              />
              <button
                type="button"
                onClick={handleAddComment}
                disabled={commentPending || commentValue.trim().length < 2}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[3px] bg-[#00c030] px-4 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629] disabled:opacity-60"
              >
                {commentPending ? <BrandLoader className="h-3.5 w-auto" /> : <Send className="h-3.5 w-3.5" />}
                Post
              </button>
            </div>
          ) : (
            <p className="mt-4 text-xs text-[#99aabb]">
              <Link href="/auth/login" className="font-semibold text-[#40bcf4] hover:text-white">
                Sign in
              </Link>{' '}
              to comment on this list.
            </p>
          )}
        </section>
      </div>
    </main>
  )
}
