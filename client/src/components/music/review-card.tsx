'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { Heart, MessageCircle, RotateCcw, Send, Trash2 } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { LetterboxdStars } from '@/components/music/letterboxd-stars'
import { UserAvatar } from '@/components/profile/user-avatar'
import { addReviewComment, deleteReviewComment, toggleReviewLike } from '@/lib/auth-api'
import { releaseHref, reviewLikesHref, tagHref, userHref } from '@/lib/routes'
import { formatDate } from '@/lib/utils'
import { useAuthStore } from '@/store/auth-store'
import type { Review } from '@/types'

interface ReviewCardProps {
  review: Review
  onReviewChange?: (review: Review) => void
  showReleaseLink?: boolean
}

export function ReviewCard({ review, onReviewChange, showReleaseLink = true }: ReviewCardProps) {
  const { user, hydrated, hydrate } = useAuthStore((state) => ({
    user: state.user,
    hydrated: state.hydrated,
    hydrate: state.hydrate,
  }))
  const [pending, setPending] = useState(false)
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [spoilerRevealed, setSpoilerRevealed] = useState(!review.containsSpoilers)
  const [commentValue, setCommentValue] = useState('')
  const [commentPending, setCommentPending] = useState(false)
  const [commentError, setCommentError] = useState<string | null>(null)
  const [localReview, setLocalReview] = useState(review)
  const canLike = useMemo(() => Boolean(user && user.id !== localReview.user.id), [localReview.user.id, user])
  const canComment = useMemo(() => Boolean(user), [user])

  function getErrorMessage(caught: any) {
    return caught?.response?.data?.error || caught?.response?.data?.error?.message || 'Unable to complete that action right now.'
  }

  useEffect(() => {
    if (!hydrated) {
      hydrate()
    }
  }, [hydrate, hydrated])

  useEffect(() => {
    setLocalReview(review)
    setSpoilerRevealed(!review.containsSpoilers)
  }, [review])

  async function handleToggleLike() {
    if (!canLike || pending) {
      return
    }

    setPending(true)
    const previousReview = localReview
    const optimisticIsLiked = !Boolean(localReview.isLiked)
    const optimisticReview = {
      ...localReview,
      isLiked: optimisticIsLiked,
      likesCount: Math.max(0, localReview.likesCount + (optimisticIsLiked ? 1 : -1)),
    }
    setLocalReview(optimisticReview)
    onReviewChange?.(optimisticReview)

    try {
      const result = await toggleReviewLike(localReview.id)
      const nextReview = {
        ...optimisticReview,
        isLiked: result.isLiked,
        likesCount: Math.max(0, previousReview.likesCount + (result.isLiked ? 1 : 0) - (previousReview.isLiked ? 1 : 0)),
      }
      setLocalReview(nextReview)
      onReviewChange?.(nextReview)
    } catch {
      setLocalReview(previousReview)
      onReviewChange?.(previousReview)
    } finally {
      setPending(false)
    }
  }

  async function handleAddComment() {
    if (!canComment || !commentValue.trim() || commentPending) {
      return
    }

    setCommentPending(true)
    setCommentError(null)

    try {
      const comment = await addReviewComment(localReview.id, { content: commentValue.trim() })
      const nextReview = {
        ...localReview,
        comments: [...localReview.comments, comment],
      }
      setLocalReview(nextReview)
      onReviewChange?.(nextReview)
      setCommentValue('')
    } catch (caught: any) {
      setCommentError(getErrorMessage(caught))
    } finally {
      setCommentPending(false)
    }
  }

  async function handleDeleteComment(commentId: string) {
    if (!user || commentPending) {
      return
    }

    setCommentPending(true)
    setCommentError(null)

    try {
      await deleteReviewComment(localReview.id, commentId)
      const nextReview = {
        ...localReview,
        comments: localReview.comments.filter((comment) => comment.id !== commentId),
      }
      setLocalReview(nextReview)
      onReviewChange?.(nextReview)
    } catch (caught: any) {
      setCommentError(getErrorMessage(caught))
    } finally {
      setCommentPending(false)
    }
  }

  const shouldClamp = localReview.content.length > 320

  return (
    <article id={`review-${localReview.id}`} className="border-b border-[#2c3440] py-4 last:border-b-0">
      <div className="flex items-start gap-3">
        <Link href={userHref(localReview.user)} className="shrink-0">
          <UserAvatar user={localReview.user} className="h-8 w-8" textClassName="text-[11px]" />
        </Link>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[#678]">
            <span>
              Review by{' '}
              <Link href={userHref(localReview.user)} className="font-bold text-[#bcd] transition hover:text-white">
                {localReview.user.displayName || localReview.user.username}
              </Link>
            </span>

            {localReview.rating ? <LetterboxdStars value={localReview.rating.value} /> : null}

            {localReview.reviewerLikedRelease ? (
              <Heart aria-label="Liked" className="h-3.5 w-3.5 fill-[#ff8000] text-[#ff8000]" />
            ) : null}

            {localReview.relisten ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-[#89a]" title="Re-listen">
                <RotateCcw className="h-3 w-3 text-[#00c030]" />
                Re-listen
              </span>
            ) : null}

            <span className="text-[11px] text-[#678]">{formatDate(localReview.createdAt)}</span>
          </div>

          {localReview.containsSpoilers && !spoilerRevealed ? (
            <div className="rounded-[3px] border border-[#445566]/60 bg-[#1f2b38] px-3 py-2.5 text-[13px] text-[#9ab]">
              <span>This review may contain spoilers. </span>
              <button
                type="button"
                onClick={() => setSpoilerRevealed(true)}
                className="font-semibold text-[#40bcf4] hover:text-white"
              >
                Show review
              </button>
            </div>
          ) : (
            <>
              <p
                className="font-['TiemposTextWeb',_Georgia,_serif] text-[15px] leading-[1.6] text-[#9ab]"
                style={!expanded && shouldClamp ? {
                  display: '-webkit-box',
                  WebkitLineClamp: 4,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                } : undefined}
              >
                {localReview.content}
              </p>
              {shouldClamp ? (
                <button
                  type="button"
                  onClick={() => setExpanded((current) => !current)}
                  className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#89a] transition hover:text-white"
                >
                  {expanded ? 'Less' : 'More'}
                </button>
              ) : null}
            </>
          )}

          {localReview.tags?.length ? (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {localReview.tags.map((tag) => (
                <Link
                  key={tag}
                  href={tagHref(tag)}
                  className="rounded-[2px] bg-[#283038] px-2 py-0.5 text-[11px] text-[#9ab] transition hover:bg-[#384452] hover:text-white"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-4 pt-1 text-[12px] text-[#89a]">
            {canLike ? (
              <button
                type="button"
                onClick={handleToggleLike}
                disabled={pending}
                className={localReview.isLiked
                  ? 'inline-flex items-center gap-1.5 font-semibold text-[#ff8000] transition disabled:opacity-60'
                  : 'inline-flex items-center gap-1.5 font-semibold text-[#89a] transition hover:text-white disabled:opacity-60'}
              >
                <Heart className={localReview.isLiked ? 'h-3.5 w-3.5 fill-current' : 'h-3.5 w-3.5'} />
                <span>{localReview.isLiked ? 'Liked' : 'Like review'}</span>
              </button>
            ) : null}

            {localReview.likesCount > 0 && localReview.release ? (
              <Link href={reviewLikesHref(localReview.user.username, localReview.release)} className="text-[#89a] transition hover:text-white">
                {localReview.likesCount.toLocaleString()} {localReview.likesCount === 1 ? 'like' : 'likes'}
              </Link>
            ) : (
              <span className="text-[#678]">{localReview.likesCount} likes</span>
            )}

            <button
              type="button"
              onClick={() => setCommentsOpen((current) => !current)}
              className="inline-flex items-center gap-1 text-[#89a] transition hover:text-white"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>{localReview.comments.length}</span>
            </button>

            {showReleaseLink && localReview.release ? (
              <Link href={releaseHref(localReview.release)} className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#678] transition hover:text-[#40bcf4]">
                {localReview.release.title}
              </Link>
            ) : null}
          </div>

          {commentsOpen ? (
            <div className="mt-3 rounded-[3px] border border-[#2c3440] bg-[#1a222b] p-3">
              <div className="divide-y divide-[#2c3440]">
                {localReview.comments.map((comment) => (
                  <div key={comment.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <UserAvatar user={comment.user} className="h-6 w-6" textClassName="text-[9px]" />
                        <Link href={userHref(comment.user)} className="text-xs font-bold text-[#cde] hover:text-white">
                          {comment.user.displayName || comment.user.username}
                        </Link>
                        <span className="text-[11px] text-[#678]">{formatDate(comment.createdAt)}</span>
                      </div>
                      {user?.id === comment.user.id ? (
                        <button type="button" onClick={() => handleDeleteComment(comment.id)} className="text-[#678] transition hover:text-[#ffb4a2]">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[#9ab]">{comment.content}</p>
                  </div>
                ))}
              </div>

              {canComment ? (
                <div className="mt-3">
                  <div className="flex gap-2">
                    <input
                      value={commentValue}
                      onChange={(event) => setCommentValue(event.target.value)}
                      placeholder="Reply to review…"
                      className="h-9 flex-1 rounded-[3px] border border-[#445566]/60 bg-[#14181c] px-3 text-xs text-white placeholder:text-[#678] outline-none focus:border-[#00c030]"
                    />
                    <button
                      type="button"
                      onClick={handleAddComment}
                      disabled={commentPending || commentValue.trim().length < 2}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[3px] bg-[#00c030] px-3 text-xs font-bold text-white transition hover:bg-[#00a629] disabled:opacity-55"
                    >
                      {commentPending ? <BrandLoader className="h-3.5 w-auto" /> : <Send className="h-3.5 w-3.5" />}
                      Post
                    </button>
                  </div>
                  {commentError ? <p className="mt-1.5 text-xs text-[#ffb4a2]">{commentError}</p> : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  )
}
