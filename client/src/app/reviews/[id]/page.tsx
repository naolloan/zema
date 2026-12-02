'use client'

import { FormEvent, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { Heart, MessageCircle, RotateCw, Send, Trash2 } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ArtistCreditLine } from '@/components/music/artist-credit-line'
import { CoverArt } from '@/components/music/cover-art'
import { LetterboxdStars } from '@/components/music/letterboxd-stars'
import { UserAvatar } from '@/components/profile/user-avatar'
import { addReviewComment, deleteReviewComment, getReviewById, toggleReviewLike } from '@/lib/auth-api'
import { releaseHref, reviewLikesHref, tagHref, userHref } from '@/lib/routes'
import { formatDate, formatDateTime } from '@/lib/utils'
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
  const [spoilerRevealed, setSpoilerRevealed] = useState(false)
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
        setSpoilerRevealed(!data.containsSpoilers)
      } catch {
        setError('Review not found or unavailable.')
      } finally {
        setLoading(false)
      }
    }

    void loadReview()
  }, [params.id])

  async function handleToggleLike() {
    if (!review || likePending || !user || user.id === review.user.id) return
    setLikePending(true)
    const previous = review
    const wasLiked = Boolean(review.isLiked)
    setReview({
      ...review,
      isLiked: !wasLiked,
      likesCount: Math.max(0, review.likesCount + (wasLiked ? -1 : 1)),
    })

    try {
      const next = await toggleReviewLike(review.id)
      setReview((current) =>
        current
          ? {
              ...current,
              isLiked: next.isLiked,
              likesCount: Math.max(0, previous.likesCount + (next.isLiked ? 1 : 0) - (previous.isLiked ? 1 : 0)),
            }
          : current,
      )
    } catch {
      setReview(previous)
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
      setReview((current) => (current ? { ...current, comments: [...current.comments, comment] } : current))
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
      <main className="flex min-h-[70vh] items-center justify-center bg-[#14181c] text-[#99aabb]">
        <BrandLoader className="h-5 w-auto" />
      </main>
    )
  }

  if (error || !review) {
    return (
      <main className="min-h-screen bg-[#14181c] text-[#99aabb]">
        <div className="mx-auto max-w-[950px] px-4 py-12 sm:px-6">
          <section className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 p-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#667788]">Review</p>
            <h1 className="mt-2 font-['TiemposTextWeb',_Georgia,_serif] text-3xl font-bold text-white">Review unavailable</h1>
            <p className="mt-2 text-sm text-[#99aabb]">{error || 'This review could not be loaded.'}</p>
            <Link
              href="/reviews"
              className="mt-5 inline-flex rounded-[3px] bg-[#00c030] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629]"
            >
              Back to reviews
            </Link>
          </section>
        </div>
      </main>
    )
  }

  const canComment = Boolean(user)
  const canLike = Boolean(user && user.id !== review.user.id)
  const releaseTargetHref = releaseHref(review.release)
  const reviewerHref = userHref(review.user)
  const year = review.release.releaseDate ? new Date(review.release.releaseDate).getUTCFullYear() : null
  const activeRating = review.rating?.value ?? null

  return (
    <main
      className="min-h-screen text-[#99aabb]"
      style={{
        backgroundColor: '#14181c',
        backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 220px)',
      }}
    >
      <div className="mx-auto grid max-w-[950px] gap-8 px-4 py-8 pb-16 sm:px-6 md:grid-cols-[230px_1fr]">
        <aside className="space-y-3 md:sticky md:top-24 md:self-start">
          <Link
            href={releaseTargetHref}
            className="block aspect-square overflow-hidden rounded-[3px] border border-[#2c3440] bg-[#1f2b38] transition hover:border-[#00c030]"
          >
            <CoverArt title={review.release.title} artworkUrl={review.release.artworkUrl} className="h-full w-full rounded-none" />
          </Link>
          <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/65 p-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#667788]">Release</p>
            <Link
              href={releaseTargetHref}
              className="mt-1 block font-['TiemposTextWeb',_Georgia,_serif] text-[19px] font-bold leading-snug text-white transition hover:text-[#40bcf4]"
            >
              {review.release.title}
            </Link>
            <ArtistCreditLine credits={review.release.artistCredits} className="mt-1 block text-xs text-[#99aabb]" />
            {year ? (
              <Link
                href={`/releases/year/${year}`}
                className="mt-2 inline-block text-xs text-[#667788] transition hover:text-[#40bcf4]"
              >
                {year}
              </Link>
            ) : null}
          </div>
        </aside>

        <section className="min-w-0 space-y-6">
          <article className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/55 p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2c3440] pb-4">
              <div className="flex items-center gap-3">
                <Link href={reviewerHref} className="shrink-0">
                  <UserAvatar user={review.user} className="h-10 w-10" textClassName="text-xs" />
                </Link>
                <div>
                  <p className="text-[11px] uppercase tracking-[0.12em] text-[#667788]">
                    Review by{' '}
                    <Link href={reviewerHref} className="font-bold text-[#d8e0e8] transition hover:text-[#40bcf4]">
                      {review.user.displayName || review.user.username}
                    </Link>
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#667788]">
                    <span>{formatDate(review.createdAt)}</span>
                    {review.relisten ? (
                      <span className="inline-flex items-center gap-1 text-[#00c030]">
                        <RotateCw className="h-3 w-3" />
                        Re-listen
                      </span>
                    ) : null}
                    {review.reviewerLikedRelease ? (
                      <Heart className="h-3 w-3 fill-[#ff8000] text-[#ff8000]" aria-label="Liked release" />
                    ) : null}
                  </div>
                </div>
              </div>
              {activeRating ? <LetterboxdStars value={activeRating} /> : null}
            </div>

            {review.containsSpoilers && !spoilerRevealed ? (
              <div className="mt-5 rounded-[3px] border border-[#ff8000]/30 bg-[#ff8000]/10 p-4 text-sm text-[#ffd2a6]">
                <p>This review contains spoilers.</p>
                <button
                  type="button"
                  onClick={() => setSpoilerRevealed(true)}
                  className="mt-2 rounded-[3px] border border-[#ff8000]/40 bg-[#14181c] px-3 py-1 text-xs font-bold uppercase tracking-wider text-white transition hover:border-[#ff8000]"
                >
                  Reveal review
                </button>
              </div>
            ) : (
              <div className="mt-5 whitespace-pre-wrap font-['TiemposTextWeb',_Georgia,_serif] text-[16px] leading-[1.75] text-[#def]">
                {review.content}
              </div>
            )}

            {review.tags && review.tags.length > 0 ? (
              <div className="mt-5 flex flex-wrap gap-1.5">
                {review.tags.map((tag) => (
                  <Link
                    key={tag}
                    href={tagHref(tag)}
                    className="rounded-[2px] border border-[#2c3440] bg-[#14181c] px-2 py-0.5 text-[11px] text-[#99aabb] transition hover:border-[#445566] hover:text-white"
                  >
                    #{tag}
                  </Link>
                ))}
              </div>
            ) : null}

            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-[#2c3440] pt-4 text-xs">
              {canLike ? (
                <button
                  type="button"
                  onClick={handleToggleLike}
                  disabled={likePending}
                  className={
                    review.isLiked
                      ? 'inline-flex items-center gap-1.5 rounded-[3px] bg-[#ff8000] px-3 py-1.5 font-bold text-white transition hover:bg-[#e67300] disabled:opacity-60'
                      : 'inline-flex items-center gap-1.5 rounded-[3px] border border-[#445566] bg-[#2c3440] px-3 py-1.5 font-semibold text-[#d8e0e8] transition hover:text-white disabled:opacity-60'
                  }
                >
                  <Heart className={review.isLiked ? 'h-3.5 w-3.5 fill-current' : 'h-3.5 w-3.5'} />
                  {review.isLiked ? 'Liked' : 'Like review'}
                </button>
              ) : !user ? (
                <Link
                  href="/auth/login"
                  className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#445566] bg-[#2c3440] px-3 py-1.5 font-semibold text-[#d8e0e8] transition hover:text-white"
                >
                  <Heart className="h-3.5 w-3.5" />
                  Like
                </Link>
              ) : null}

              {review.likesCount > 0 ? (
                <Link
                  href={reviewLikesHref(review.user.username, review.release)}
                  className="inline-flex items-center gap-1 text-[#99aabb] transition hover:text-white"
                >
                  <Heart className="h-3.5 w-3.5 text-[#ff8000]" />
                  {review.likesCount.toLocaleString()} {review.likesCount === 1 ? 'like' : 'likes'}
                </Link>
              ) : (
                <span className="text-[#667788]">0 likes</span>
              )}

              <span className="inline-flex items-center gap-1 text-[#99aabb]">
                <MessageCircle className="h-3.5 w-3.5" />
                {review.comments.length} {review.comments.length === 1 ? 'comment' : 'comments'}
              </span>
            </div>
          </article>

          <section className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/55 p-6">
            <div className="border-b border-[#456] pb-2">
              <h2 className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#99aabb]">
                Comments ({review.comments.length})
              </h2>
            </div>

            <div className="divide-y divide-[#2c3440]">
              {review.comments.map((comment) => (
                <div key={comment.id} className="py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Link href={userHref(comment.user)} className="shrink-0">
                        <UserAvatar user={comment.user} className="h-7 w-7" textClassName="text-[10px]" />
                      </Link>
                      <Link
                        href={userHref(comment.user)}
                        className="text-xs font-bold text-[#d8e0e8] transition hover:text-[#40bcf4]"
                      >
                        {comment.user.displayName || comment.user.username}
                      </Link>
                      <span className="text-[11px] text-[#667788]">{formatDateTime(comment.createdAt)}</span>
                    </div>
                    {user?.id === comment.user.id ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteComment(comment.id)}
                        className="text-[#667788] transition hover:text-[#ff8000]"
                        aria-label="Delete comment"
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
              {!review.comments.length ? <p className="py-4 text-xs text-[#667788]">No comments yet.</p> : null}
            </div>

            {canComment ? (
              <form onSubmit={handleAddComment} className="mt-4 flex flex-col gap-2 sm:flex-row">
                <input
                  value={commentValue}
                  onChange={(event) => setCommentValue(event.target.value)}
                  placeholder="Write a comment…"
                  className="h-9 flex-1 rounded-[3px] border border-[#445566] bg-[#14181c] px-3 text-sm text-white placeholder:text-[#667788] outline-none focus:border-[#00c030]"
                />
                <button
                  type="submit"
                  disabled={commentPending || commentValue.trim().length < 2}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[3px] bg-[#00c030] px-4 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629] disabled:opacity-60"
                >
                  {commentPending ? <BrandLoader className="h-3.5 w-auto" /> : <Send className="h-3.5 w-3.5" />}
                  Reply
                </button>
              </form>
            ) : (
              <p className="mt-4 text-xs text-[#99aabb]">
                <Link href="/auth/login" className="font-semibold text-[#40bcf4] hover:text-white">
                  Sign in
                </Link>{' '}
                to join the conversation.
              </p>
            )}
          </section>
        </section>
      </div>
    </main>
  )
}
