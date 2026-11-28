'use client'

import { FormEvent, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { Heart, MessageCircle, Send, Star, Trash2 } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ArtistCreditLine } from '@/components/music/artist-credit-line'
import { CoverArt } from '@/components/music/cover-art'
import { UserAvatar } from '@/components/profile/user-avatar'
import { addReviewComment, deleteReviewComment, getReviewById, toggleReviewLike } from '@/lib/auth-api'
import { formatDate, formatDateTime, formatRatingValue } from '@/lib/utils'
import { useAuthStore } from '@/store/auth-store'
import type { Review } from '@/types'

export default function ReviewDetailPage() {
  const params = useParams<{ id: string }>()
  const { user, hydrated, hydrate } = useAuthStore((state) => ({
    user: state.user,
    hydrated: state.hydrated,
    hydrate: state.hydrate,
  }))
  const [review, setReview] = useState<Review | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [commentValue, setCommentValue] = useState('')
  const [commentPending, setCommentPending] = useState(false)
  const [likePending, setLikePending] = useState(false)

  useEffect(() => {
    if (!hydrated) hydrate()
  }, [hydrate, hydrated])

  useEffect(() => {
    async function loadReview() {
      setLoading(true)
      setError(null)
      try {
        const data = await getReviewById(params.id)
        setReview(data)
      } catch {
        setError('Review not found or unavailable.')
      } finally {
        setLoading(false)
      }
    }

    void loadReview()
  }, [params.id])

  async function handleToggleLike() {
    if (!review || likePending) return
    setLikePending(true)
    const wasLiked = Boolean(review.isLiked)
    setReview({
      ...review,
      isLiked: !wasLiked,
      likesCount: Math.max(0, review.likesCount + (wasLiked ? -1 : 1)),
    })

    try {
      const next = await toggleReviewLike(review.id)
      setReview((current) => current ? {
        ...current,
        isLiked: next.isLiked,
        likesCount: Math.max(0, current.likesCount + (next.isLiked === Boolean(current.isLiked) ? 0 : next.isLiked ? 1 : -1)),
      } : current)
    } catch {
      setReview(review)
    } finally {
      setLikePending(false)
    }
  }

  async function handleAddComment(event: FormEvent) {
    event.preventDefault()
    if (!review || commentPending || commentValue.trim().length < 2) return
    setCommentPending(true)
    try {
      const comment = await addReviewComment(review.id, { content: commentValue.trim() })
      setReview((current) => current ? { ...current, comments: [...current.comments, comment] } : current)
      setCommentValue('')
    } finally {
      setCommentPending(false)
    }
  }

  async function handleDeleteComment(commentId: string) {
    if (!review) return
    const previous = review
    setReview({ ...review, comments: review.comments.filter((comment) => comment.id !== commentId) })
    try {
      await deleteReviewComment(review.id, commentId)
    } catch {
      setReview(previous)
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-[70vh] items-center justify-center text-white/70">
        <BrandLoader className="h-5 w-auto" />
      </main>
    )
  }

  if (error || !review) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <section className="z-panel p-8">
          <p className="z-kicker">Review</p>
          <h1 className="mt-3 text-3xl font-semibold text-white">Review unavailable</h1>
          <p className="mt-3 text-sm text-[#89a]">{error || 'This review could not be loaded.'}</p>
          <Link href="/reviews" className="mt-6 inline-flex rounded bg-[#00c030] px-5 py-3 text-sm font-semibold text-[#14181c] transition hover:bg-[#00a629]">
            Back to reviews
          </Link>
        </section>
      </main>
    )
  }

  const canComment = Boolean(user)
  const canLike = Boolean(user)

  return (
    <main className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[260px_1fr] lg:px-8">
      <aside className="space-y-4">
        <Link href={`/releases/${review.release.id}`} className="block">
          <CoverArt title={review.release.title} artworkUrl={review.release.artworkUrl} className="rounded" />
        </Link>
        <div className="z-panel p-4">
          <p className="z-kicker">Release</p>
          <Link href={`/releases/${review.release.id}`} className="mt-2 block font-['Georgia',_'Times_New_Roman',_serif] text-2xl text-white transition hover:text-[#40bcf4]">
            {review.release.title}
          </Link>
          <ArtistCreditLine credits={review.release.artistCredits} className="mt-2 block text-sm text-[#89a]" />
          {review.release.releaseDate ? <p className="mt-3 text-xs uppercase tracking-[0.16em] text-[#678]">{new Date(review.release.releaseDate).getFullYear()}</p> : null}
        </div>
      </aside>

      <section className="space-y-6">
        <article className="z-panel p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
            <div className="flex items-start gap-3">
              <UserAvatar user={review.user} className="h-12 w-12" textClassName="text-sm" />
              <div>
                <p className="z-kicker">Review by</p>
                <Link href={`/users/${review.user.id}`} className="mt-1 block text-lg font-semibold text-white transition hover:text-[#40bcf4]">
                  {review.user.displayName || review.user.username}
                </Link>
                <p className="mt-1 text-xs uppercase tracking-[0.16em] text-[#678]">{formatDate(review.createdAt)}</p>
              </div>
            </div>
            {review.rating ? (
              <span className="inline-flex items-center gap-1 rounded border border-[#f0b429]/25 bg-[#f0b429]/10 px-3 py-1.5 text-sm font-semibold text-[#f0b429]">
                <Star className="h-4 w-4 fill-current" />
                {formatRatingValue(review.rating.value)}
              </span>
            ) : null}
          </div>

          <div className="prose prose-invert mt-6 max-w-none whitespace-pre-wrap font-['Georgia',_'Times_New_Roman',_serif] text-[21px] leading-9 text-[#def]">
            {review.content}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-white/10 pt-5">
            {canLike ? (
              <button
                type="button"
                onClick={handleToggleLike}
                disabled={likePending}
                className={review.isLiked ? 'inline-flex items-center gap-2 rounded bg-[#ff8000] px-4 py-2 text-sm font-semibold text-[#14181c] transition hover:bg-[#ff922b] disabled:opacity-70' : 'inline-flex items-center gap-2 rounded border border-white/12 bg-white/[0.04] px-4 py-2 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/[0.08] disabled:opacity-70'}
              >
                <Heart className={review.isLiked ? 'h-4 w-4 fill-current' : 'h-4 w-4'} />
                {review.likesCount}
              </button>
            ) : (
              <Link href="/auth/login" className="inline-flex items-center gap-2 rounded border border-white/12 bg-white/[0.04] px-4 py-2 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/[0.08]">
                <Heart className="h-4 w-4" />
                {review.likesCount}
              </Link>
            )}
            <span className="inline-flex items-center gap-2 rounded border border-white/12 bg-white/[0.04] px-4 py-2 text-sm font-semibold text-white/72">
              <MessageCircle className="h-4 w-4" />
              {review.comments.length}
            </span>
          </div>
        </article>

        <section className="z-panel p-6">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div>
              <p className="z-kicker">Comments</p>
              <h2 className="mt-1 text-xl font-semibold text-white">{review.comments.length} responses</h2>
            </div>
          </div>

          <div className="divide-y divide-white/10">
            {review.comments.map((comment) => (
              <div key={comment.id} className="py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <UserAvatar user={comment.user} className="h-10 w-10" textClassName="text-xs" />
                    <div className="min-w-0">
                      <Link href={`/users/${comment.user.id}`} className="text-sm font-semibold text-white transition hover:text-[#40bcf4]">
                        {comment.user.displayName || comment.user.username}
                      </Link>
                      <p className="text-xs uppercase tracking-[0.16em] text-[#678]">{formatDateTime(comment.createdAt)}</p>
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
            {!review.comments.length ? <p className="py-6 text-sm text-[#89a]">No comments yet.</p> : null}
          </div>

          {canComment ? (
            <form onSubmit={handleAddComment} className="mt-5 flex flex-col gap-3 sm:flex-row">
              <input
                value={commentValue}
                onChange={(event) => setCommentValue(event.target.value)}
                placeholder="Write a comment"
                className="z-input h-11 flex-1 border border-white/10 bg-[#14181c] px-4 text-sm text-white placeholder:text-white/38 outline-none focus:border-[#00c030]"
              />
              <button
                type="submit"
                disabled={commentPending || commentValue.trim().length < 2}
                className="inline-flex h-11 items-center justify-center gap-2 rounded bg-[#00c030] px-4 text-sm font-semibold text-[#14181c] transition hover:bg-[#00a629] disabled:opacity-60"
              >
                {commentPending ? <BrandLoader className="h-4 w-auto" /> : <Send className="h-4 w-4" />}
                Reply
              </button>
            </form>
          ) : (
            <p className="mt-5 text-sm text-[#89a]">
              <Link href="/auth/login" className="font-semibold text-[#40bcf4] hover:text-white">Sign in</Link>
              {' '}to join the conversation.
            </p>
          )}
        </section>
      </section>
    </main>
  )
}
