'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AudioLines, CalendarDays, MessageCircle, Send, Trash2 } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ListLikeButton } from '@/components/lists/list-like-button'
import { ArtistCreditLine } from '@/components/music/artist-credit-line'
import { CoverArt } from '@/components/music/cover-art'
import { ReleaseQuickMenu } from '@/components/music/release-quick-menu'
import { UserAvatar } from '@/components/profile/user-avatar'
import { addListComment, deleteList, deleteListComment, getListById, removeListItem, updateList, updateListItem } from '@/lib/auth-api'
import { releaseHref, userHref, userSectionHref } from '@/lib/routes'
import { formatDate } from '@/lib/utils'
import { useAuthStore } from '@/store/auth-store'
import type { List } from '@/types'

function formatListCategory(category: List['category']) {
  return {
    MIXED: 'Mixed',
    ALBUMS: 'Albums',
    SINGLES: 'Singles',
    EPS: 'EPs',
    MIXTAPES: 'Mixtapes',
  }[category]
}

function formatReleaseType(type: 'ALBUM' | 'SINGLE' | 'EP' | 'MIXTAPE') {
  return {
    ALBUM: 'Album',
    SINGLE: 'Single',
    EP: 'EP',
    MIXTAPE: 'Mixtape',
  }[type]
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
  const [commentValue, setCommentValue] = useState('')
  const [commentPending, setCommentPending] = useState(false)
  const [deleting, setDeleting] = useState(false)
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
      } catch {
        setList(null)
      } finally {
        setLoading(false)
      }
    }

    void loadList()
  }, [listId])

  const isOwner = Boolean(user && list && user.id === list.user.id)

  async function handleSaveMeta() {
    if (!list || !isOwner) return
    try {
      const updated = await updateList(list.id, { title, description })
      setList({ ...list, ...updated })
      setEditing(false)
      setError(null)
    } catch (caught: any) {
      setError(caught?.response?.data?.error || 'Unable to update this list right now.')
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
      setList({ ...list, items: (list.items || []).filter((item) => item.id !== itemId), itemsCount: Math.max(0, list.itemsCount - 1) })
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
    return <main className="mx-auto flex min-h-[70vh] max-w-7xl items-center justify-center px-4 py-10 text-white/70"><BrandLoader className="h-5 w-auto" /></main>
  }

  if (!list) {
    return <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8"><div className="z-panel p-8 text-white"><h1 className="text-3xl font-semibold">List not found</h1></div></main>
  }

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8">
      <Link href={isOwner ? '/profile#manage-lists' : userSectionHref(list.user, 'lists')} className="text-sm text-[#89a] transition hover:text-white">
        {isOwner ? 'Back to your list tools' : `More from ${list.user.displayName || list.user.username}`}
      </Link>

      <section className="z-page-intro p-6 sm:p-8">
        {editing && isOwner ? (
          <div className="space-y-3">
            <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="List name" className="z-input h-11 w-full border border-white/10 bg-[#14181c] px-4 text-sm text-white placeholder:text-white/36 outline-none focus:border-[#00c030]" />
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="List description" className="z-input min-h-[120px] w-full border border-white/10 bg-[#14181c] px-4 py-3 text-sm text-white placeholder:text-white/36 outline-none focus:border-[#00c030]" />
            <div className="flex flex-wrap gap-3">
              <button onClick={handleSaveMeta} className="rounded bg-[#00c030] px-5 py-3 text-sm font-semibold text-[#14181c] transition hover:bg-[#00a629]">Save</button>
              <button onClick={() => setEditing(false)} className="rounded border border-white/12 px-5 py-3 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/[0.06]">Cancel</button>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <p className="z-kicker inline-flex items-center gap-2"><AudioLines className="h-3.5 w-3.5" />{list.isPublic ? 'Public list' : 'Private list'}</p>
              <p className="border-l border-white/12 pl-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#678]">{formatListCategory(list.category)}</p>
              <Link href={userHref(list.user)} className="text-sm text-[#89a] transition hover:text-white">by {list.user.displayName || list.user.username}</Link>
            </div>
            <h1 className="mt-4 font-['Georgia',_'Times_New_Roman',_serif] text-4xl text-white sm:text-5xl">{list.title}</h1>
            <p className="mt-4 max-w-3xl text-[#9ab]">{list.description || 'No description yet.'}</p>
            <div className="mt-5 flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#678]">
              <span>{list.itemsCount} releases</span>
              <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />Created {formatDate(list.createdAt)}</span>
              {list.isPublic ? <ListLikeButton listId={list.id} ownerId={list.user.id} initialLikesCount={list.likesCount} initialIsLiked={list.isLiked} /> : null}
              <span className="inline-flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" />{(list.comments || []).length}</span>
            </div>
            {isOwner ? (
              <div className="mt-5 flex flex-wrap gap-3">
                <button onClick={() => setEditing(true)} className="rounded border border-white/12 px-5 py-3 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/[0.06]">Edit details</button>
                <button onClick={handleDeleteList} disabled={deleting} className="inline-flex items-center gap-2 rounded border border-[#ff7b54]/28 bg-[#ff7b54]/10 px-5 py-3 text-sm font-semibold text-[#ffb4a2] transition hover:bg-[#ff7b54]/16 disabled:opacity-60">
                  <Trash2 className="h-4 w-4" />
                  {deleting ? 'Deleting...' : 'Delete list'}
                </button>
              </div>
            ) : null}
          </div>
        )}
      </section>

      {error ? <p className="rounded border border-[#ff7b54]/30 bg-[#ff7b54]/10 px-4 py-3 text-sm text-[#ffd6cc]">{error}</p> : null}

      <section className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
        {(list.items || []).map((item) => (
          <article key={item.id} className="group">
            <div className="relative">
              <Link href={releaseHref(item.release)} className="z-poster-container block bg-[#1f2b38]">
                <CoverArt title={item.release.title} artworkUrl={item.release.artworkUrl} className="rounded-[1px]" />
              </Link>
              <span className="absolute left-2 top-2 rounded bg-[#14181c]/90 px-2 py-1 font-mono text-xs tabular-nums text-[#def] ring-1 ring-white/10">
                {item.position}
              </span>
              <div className="absolute right-2 top-2 opacity-0 transition group-hover:opacity-100">
                <ReleaseQuickMenu release={item.release} buttonClassName="inline-flex h-9 w-9 items-center justify-center rounded border border-white/12 bg-[#14181c]/90 text-white/72 transition hover:text-white" panelClassName="absolute right-0 top-11 z-30 w-72 rounded border border-white/12 bg-[#17202a] p-4 shadow-[0_24px_80px_rgba(0,0,0,0.35)]" />
              </div>
            </div>
            <div className="mt-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link href={releaseHref(item.release)} className="block truncate font-['Georgia',_'Times_New_Roman',_serif] text-xl text-white transition hover:text-[#40bcf4]">
                    {item.release.title}
                  </Link>
                  <ArtistCreditLine credits={item.release.artistCredits} className="mt-1 block truncate text-sm text-[#89a]" />
                </div>
                {list.category === 'MIXED' ? <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#678]">{formatReleaseType(item.release.type)}</span> : null}
              </div>
              {isOwner ? (
                <div className="mt-3 space-y-2">
                  <textarea defaultValue={item.notes || ''} onBlur={(event) => handleUpdateItem(item.id, event.target.value)} className="z-input min-h-[72px] w-full border border-white/10 bg-[#14181c] px-3 py-2 text-sm text-white placeholder:text-white/36 outline-none focus:border-[#00c030]" placeholder="Notes for this list entry" />
                  <button onClick={() => handleRemoveItem(item.id)} className="text-xs font-semibold uppercase tracking-[0.16em] text-[#ffb4a2] transition hover:text-white">Remove</button>
                </div>
              ) : item.notes ? (
                <p className="mt-3 text-sm leading-6 text-[#9ab]">{item.notes}</p>
              ) : null}
            </div>
          </article>
        ))}
        {!list.items?.length ? (
          <div className="rounded border border-dashed border-white/12 bg-white/[0.025] px-6 py-12 text-center sm:col-span-2 lg:col-span-3">
            <AudioLines className="mx-auto h-7 w-7 text-white/28" />
            <p className="mt-4 text-sm font-semibold text-white/72">Nothing in this list yet</p>
            <p className="mt-2 text-sm text-white/46">The first release added here will appear in this numbered grid.</p>
          </div>
        ) : null}
      </section>

      <section className="z-panel p-5">
        <div className="border-b border-white/10 pb-4">
          <p className="z-kicker">Comments</p>
          <h2 className="mt-1 text-xl font-semibold text-white">{(list.comments || []).length} responses</h2>
        </div>
        <div className="divide-y divide-white/10">
          {(list.comments || []).map((comment) => (
            <div key={comment.id} className="py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <UserAvatar user={comment.user} className="h-10 w-10" textClassName="text-sm" />
                  <div className="min-w-0">
                    <Link href={userHref(comment.user)} className="text-sm font-semibold text-white transition hover:text-[#40bcf4]">{comment.user.displayName || comment.user.username}</Link>
                    <p className="text-xs uppercase tracking-[0.18em] text-[#678]">{formatDate(comment.createdAt)}</p>
                  </div>
                </div>
                {user?.id === comment.user.id ? (
                  <button type="button" onClick={() => handleDeleteComment(comment.id)} className="text-white/45 transition hover:text-[#ffb4a2]">
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
              <p className="mt-3 text-sm leading-6 text-white/76">{comment.content}</p>
            </div>
          ))}
          {!list.comments?.length ? <p className="py-5 text-sm text-[#89a]">No comments yet.</p> : null}
        </div>
        {user ? (
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input value={commentValue} onChange={(event) => setCommentValue(event.target.value)} placeholder="Write a comment" className="z-input h-11 flex-1 border border-white/10 bg-[#14181c] px-4 text-sm text-white placeholder:text-white/38 outline-none focus:border-[#00c030]" />
            <button type="button" onClick={handleAddComment} disabled={commentPending || commentValue.trim().length < 2} className="inline-flex h-11 items-center justify-center gap-2 rounded bg-[#00c030] px-4 text-sm font-semibold text-[#14181c] transition hover:bg-[#00a629] disabled:opacity-60">
              {commentPending ? <BrandLoader className="h-4 w-auto" /> : <Send className="h-4 w-4" />}
              Reply
            </button>
          </div>
        ) : (
          <p className="mt-4 text-sm text-[#89a]"><Link href="/auth/login" className="font-semibold text-[#40bcf4] hover:text-white">Sign in</Link> to comment on this list.</p>
        )}
      </section>
    </main>
  )
}
