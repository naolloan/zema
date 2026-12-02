import { Request, Response, NextFunction } from 'express';
import { createError } from '../middleware/errorHandler';
import { prisma } from '../prisma';
import { AuthRequest } from '../middleware/auth';
import { reviewInclude, serializeReview } from '../utils/serializers';
import { getRecentReviewFeed } from '../services/publicFeedService';
import { normalizeTags, parseRatingValue } from '../utils/domain';


class ReviewController {
  constructor() {
    this.createReview = this.createReview.bind(this);
    this.updateReview = this.updateReview.bind(this);
    this.deleteReview = this.deleteReview.bind(this);
    this.getRecentReviews = this.getRecentReviews.bind(this);
    this.getPopularReviews = this.getPopularReviews.bind(this);
    this.getReviewById = this.getReviewById.bind(this);
    this.getReviewLikes = this.getReviewLikes.bind(this);
    this.toggleLike = this.toggleLike.bind(this);
    this.addComment = this.addComment.bind(this);
    this.deleteComment = this.deleteComment.bind(this);
  }

  async createReview(req: Request, res: Response, next: NextFunction) {
    try {
      const {
        content,
        releaseId,
        rating,
        relisten,
        containsSpoilers,
        tags,
        diaryEntryId,
      } = req.body;
      const userId = (req as AuthRequest).user!.id;
      const normalizedContent = typeof content === 'string' ? content.trim() : '';

      if (!normalizedContent || !releaseId) {
        return next(createError('Content and releaseId are required', 400));
      }

      const hasRatingInput = rating !== undefined && rating !== null && rating !== '' && rating !== 0;
      const parsedRating = hasRatingInput ? parseRatingValue(rating) : null;
      if (hasRatingInput && parsedRating === null) {
        return next(createError('Rating value must be between 0.5 and 5 in 0.5 increments', 400));
      }

      const release = await prisma.release.findUnique({ where: { id: releaseId } });
      if (!release) {
        return next(createError('Release not found', 404));
      }

      const normalizedTags = normalizeTags(tags);

      const createData = {
        content: normalizedContent,
        userId,
        releaseId,
        ratingValue: parsedRating,
        relisten: Boolean(relisten),
        containsSpoilers: Boolean(containsSpoilers),
        tags: normalizedTags,
        ...(typeof diaryEntryId === 'string' && diaryEntryId ? { diaryEntryId } : {}),
      };

      const review = parsedRating !== null
        ? await prisma.$transaction(async (tx) => {
            const ops: Promise<unknown>[] = [
              tx.rating.upsert({
                where: {
                  userId_releaseId: {
                    userId,
                    releaseId,
                  },
                },
                update: { value: parsedRating },
                create: {
                  userId,
                  releaseId,
                  value: parsedRating,
                },
              }),
            ];

            if (tx.releaseListen) {
              ops.push(
                tx.releaseListen.upsert({
                  where: {
                    userId_releaseId: {
                      userId,
                      releaseId,
                    },
                  },
                  update: {},
                  create: {
                    userId,
                    releaseId,
                  },
                }),
              );
            }

            if (tx.wantToHear) {
              ops.push(
                tx.wantToHear.deleteMany({
                  where: {
                    userId,
                    releaseId,
                  },
                }),
              );
            }

            const [createdReview] = await Promise.all([
              tx.review.create({
                data: createData,
                include: reviewInclude,
              }),
              ...ops,
            ]);
            return createdReview;
          }, { maxWait: 10000, timeout: 15000 })
        : await prisma.review.create({
            data: createData,
            include: reviewInclude,
          });

      if (res.locals) {
        res.locals.cacheReleaseId = release.id;
      }
      res.status(201).json({
        success: true,
        data: serializeReview(review, false),
      });
    } catch (error) {
      next(error);
    }
  }

  async updateReview(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { content, relisten, containsSpoilers, tags } = req.body;
      const userId = (req as AuthRequest).user!.id;
      const normalizedContent = typeof content === 'string' ? content.trim() : '';

      if (!normalizedContent) {
        return next(createError('Content is required', 400));
      }

      const review = await prisma.review.findUnique({ where: { id } });
      if (!review) {
        return next(createError('Review not found', 404));
      }

      if (review.userId !== userId) {
        return next(createError('You can only update your own reviews', 403));
      }

      const normalizedTags = tags !== undefined ? normalizeTags(tags) : undefined;

      const updatedReview = await prisma.review.update({
        where: { id },
        data: {
          content: normalizedContent,
          ...(relisten !== undefined ? { relisten: Boolean(relisten) } : {}),
          ...(containsSpoilers !== undefined ? { containsSpoilers: Boolean(containsSpoilers) } : {}),
          ...(normalizedTags !== undefined ? { tags: normalizedTags } : {}),
        },
        include: reviewInclude,
      });

      res.json({
        success: true,
        data: serializeReview(updatedReview, false),
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteReview(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const userId = (req as AuthRequest).user!.id;

      const review = await prisma.review.findUnique({ where: { id } });
      if (!review) {
        return next(createError('Review not found', 404));
      }

      if (review.userId !== userId) {
        return next(createError('You can only delete your own reviews', 403));
      }

      await prisma.review.delete({ where: { id } });
      res.json({ success: true, message: 'Review deleted successfully' });
    } catch (error) {
      next(error);
    }
  }


  async getRecentReviews(req: Request, res: Response, next: NextFunction) {
    try {
      const { limit = '20', offset = '0' } = req.query;
      const userId = (req as AuthRequest).user?.id;
      const parsedLimit = Math.min(parseInt(limit as string, 10), 50);
      const parsedOffset = parseInt(offset as string, 10);

      const { reviews, total } = await getRecentReviewFeed(parsedLimit, parsedOffset);

      const likedReviewIds = new Set<string>();
      if (userId && reviews.length > 0) {
        const likes = await prisma.reviewLike.findMany({
          where: {
            userId,
            reviewId: { in: reviews.map((review) => review.id) },
          },
          select: { reviewId: true },
        });

        for (const like of likes) {
          likedReviewIds.add(like.reviewId);
        }
      }

      // Bulk-fetch ratings AND reviewer release-likes in parallel
      const pairKeys = reviews.map((r: any) => ({ userId: r.user.id, releaseId: r.release.id }));
      const [ratingRows, reviewerLikeRows] = pairKeys.length > 0
        ? await Promise.all([
            prisma.rating.findMany({
              where: { OR: pairKeys },
              select: { id: true, value: true, userId: true, releaseId: true },
            }),
            prisma.releaseLike.findMany({
              where: { OR: pairKeys },
              select: { userId: true, releaseId: true },
            }),
          ])
        : [[], []];

      const ratingMap = new Map<string, { id: string; value: number }>();
      for (const r of ratingRows) ratingMap.set(`${r.userId}:${r.releaseId}`, { id: r.id, value: r.value });

      const reviewerLikeSet = new Set<string>();
      for (const l of reviewerLikeRows) reviewerLikeSet.add(`${l.userId}:${l.releaseId}`);

      res.setHeader(
        'Cache-Control',
        userId ? 'private, no-store' : 'public, max-age=15, stale-while-revalidate=30',
      );
      res.json({
        success: true,
        data: reviews.map((review: any) => {
          const key = `${review.user.id}:${review.release.id}`;
          return {
            ...serializeReview(review, likedReviewIds.has(review.id)),
            rating: typeof review.ratingValue === 'number'
              ? { value: review.ratingValue }
              : (ratingMap.get(key) ?? null),
            reviewerLikedRelease: reviewerLikeSet.has(key),
          };
        }),
        pagination: {
          page: Math.floor(parsedOffset / parsedLimit) + 1,
          limit: parsedLimit,
          total,
          totalPages: Math.ceil(total / parsedLimit),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getPopularReviews(req: Request, res: Response, next: NextFunction) {
    try {
      const { timeframe = 'week', page = '1', limit = '20' } = req.query;
      const userId = (req as AuthRequest).user?.id;
      const parsedLimit = Math.min(Math.max(parseInt(limit as string, 10) || 20, 1), 50);
      const parsedPage = Math.max(parseInt(page as string, 10) || 1, 1);
      const skip = (parsedPage - 1) * parsedLimit;

      let dateCutoff: Date | undefined;
      const now = new Date();

      if (timeframe === 'week') {
        dateCutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      } else if (timeframe === 'month') {
        dateCutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      } else if (timeframe === 'year') {
        dateCutoff = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
      }

      const whereClause = dateCutoff ? { createdAt: { gte: dateCutoff } } : {};

      const [reviews, total] = await Promise.all([
        prisma.review.findMany({
          where: whereClause,
          include: reviewInclude,
          orderBy: [
            { likes: { _count: 'desc' } },
            { createdAt: 'desc' },
          ],
          take: parsedLimit,
          skip,
        }),
        prisma.review.count({ where: whereClause }),
      ]);

      const likedReviewIds = new Set<string>();
      if (userId && reviews.length > 0) {
        const likes = await prisma.reviewLike.findMany({
          where: {
            userId,
            reviewId: { in: reviews.map((review) => review.id) },
          },
          select: { reviewId: true },
        });

        for (const like of likes) {
          likedReviewIds.add(like.reviewId);
        }
      }

      // Bulk-fetch ratings AND reviewer release-likes in parallel
      const pairKeys = reviews.map((r: any) => ({ userId: r.user.id, releaseId: r.release.id }));
      const [ratingRows, reviewerLikeRows] = pairKeys.length > 0
        ? await Promise.all([
            prisma.rating.findMany({
              where: { OR: pairKeys },
              select: { id: true, value: true, userId: true, releaseId: true },
            }),
            prisma.releaseLike.findMany({
              where: { OR: pairKeys },
              select: { userId: true, releaseId: true },
            }),
          ])
        : [[], []];

      const ratingMap = new Map<string, { id: string; value: number }>();
      for (const r of ratingRows) ratingMap.set(`${r.userId}:${r.releaseId}`, { id: r.id, value: r.value });

      const reviewerLikeSet = new Set<string>();
      for (const l of reviewerLikeRows) reviewerLikeSet.add(`${l.userId}:${l.releaseId}`);

      res.setHeader(
        'Cache-Control',
        userId ? 'private, no-store' : 'public, max-age=15, stale-while-revalidate=30',
      );
      res.json({
        success: true,
        data: reviews.map((review: any) => {
          const key = `${review.user.id}:${review.release.id}`;
          return {
            ...serializeReview(review, likedReviewIds.has(review.id)),
            rating: typeof review.ratingValue === 'number'
              ? { value: review.ratingValue }
              : (ratingMap.get(key) ?? null),
            reviewerLikedRelease: reviewerLikeSet.has(key),
          };
        }),
        pagination: {
          page: parsedPage,
          limit: parsedLimit,
          total,
          totalPages: Math.ceil(total / parsedLimit),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getReviewById(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const userId = (req as AuthRequest).user?.id;

      const review = await prisma.review.findUnique({
        where: { id },
        include: reviewInclude,
      });

      if (!review) {
        return next(createError('Review not found', 404));
      }

      let isLiked = false;
      if (userId) {
        const like = await prisma.reviewLike.findUnique({
          where: {
            userId_reviewId: {
              userId,
              reviewId: id,
            },
          },
        });
        isLiked = Boolean(like);
      }

      res.json({
        success: true,
        data: serializeReview(review, isLiked),
      });
    } catch (error) {
      next(error);
    }
  }

  async getReviewLikes(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { username, release, page = '1', limit = '25' } = req.query;
      const currentUserId = (req as AuthRequest).user?.id;
      const parsedLimit = Math.min(Math.max(parseInt(limit as string, 10) || 25, 1), 50);
      const parsedPage = Math.max(parseInt(page as string, 10) || 1, 1);
      const skip = (parsedPage - 1) * parsedLimit;

      let review: any = null;
      if (id && id !== 'by-user-release') {
        review = await prisma.review.findUnique({
          where: { id },
          include: reviewInclude,
        });
      }

      if (!review && (username || release)) {
        review = await prisma.review.findFirst({
          where: {
            ...(username ? {
              user: {
                OR: [
                  { username: { equals: username as string, mode: 'insensitive' } },
                  { id: username as string },
                ],
              },
            } : {}),
            ...(release ? {
              release: {
                OR: [
                  { slug: release as string },
                  { id: release as string },
                  { title: { equals: release as string, mode: 'insensitive' } },
                ],
              },
            } : {}),
          },
          orderBy: { createdAt: 'desc' },
          include: reviewInclude,
        });
      }

      if (!review) {
        return next(createError('Review not found', 404));
      }

      const [rating, likesRows, totalLikers] = await Promise.all([
        prisma.rating.findFirst({
          where: {
            userId: review.userId,
            releaseId: review.releaseId,
          },
          select: { id: true, value: true },
        }),
        prisma.reviewLike.findMany({
          where: { reviewId: review.id },
          include: {
            user: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
                _count: {
                  select: {
                    reviews: true,
                    diaryEntries: true,
                    followers: true,
                    following: true,
                  },
                },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: parsedLimit,
        }),
        prisma.reviewLike.count({
          where: { reviewId: review.id },
        }),
      ]);

      const likerUserIds = likesRows.map((l) => l.user.id);
      const followingSet = new Set<string>();
      const ratingMap = new Map<string, number>();
      const releaseLikeSet = new Set<string>();
      const reviewSet = new Set<string>();

      if (likerUserIds.length > 0) {
        const queries: Promise<any>[] = [
          prisma.rating.findMany({
            where: { releaseId: review.releaseId, userId: { in: likerUserIds } },
            select: { userId: true, value: true },
          }),
          prisma.releaseLike.findMany({
            where: { releaseId: review.releaseId, userId: { in: likerUserIds } },
            select: { userId: true },
          }),
          prisma.review.findMany({
            where: { releaseId: review.releaseId, userId: { in: likerUserIds } },
            select: { userId: true },
          }),
        ];

        if (currentUserId) {
          queries.push(
            prisma.userFollow.findMany({
              where: {
                followerId: currentUserId,
                followingId: { in: likerUserIds },
              },
              select: { followingId: true },
            }),
          );
        }

        const [ratings, releaseLikes, reviews, follows] = await Promise.all(queries);

        for (const r of ratings) {
          ratingMap.set(r.userId, r.value);
        }
        for (const l of releaseLikes) {
          releaseLikeSet.add(l.userId);
        }
        for (const rev of reviews) {
          reviewSet.add(rev.userId);
        }
        if (follows) {
          for (const f of follows) {
            followingSet.add(f.followingId);
          }
        }
      }

      res.setHeader(
        'Cache-Control',
        currentUserId ? 'private, no-store' : 'public, max-age=15, stale-while-revalidate=30',
      );

      res.json({
        success: true,
        data: {
          review: {
            id: review.id,
            content: review.content,
            createdAt: review.createdAt,
            likeCount: review._count?.likes ?? 0,
            user: review.user,
            release: review.release,
            rating: rating ? { id: rating.id, value: rating.value } : null,
          },
          likers: likesRows.map((l) => ({
            id: l.user.id,
            username: l.user.username,
            displayName: l.user.displayName,
            avatarUrl: l.user.avatarUrl,
            counts: {
              reviews: l.user._count.reviews,
              diaryEntries: l.user._count.diaryEntries,
              followers: l.user._count.followers,
              following: l.user._count.following,
            },
            isFollowing: followingSet.has(l.user.id),
            rating: ratingMap.get(l.user.id) ?? null,
            isLikedRelease: releaseLikeSet.has(l.user.id),
            hasReview: reviewSet.has(l.user.id),
          })),
          pagination: {
            page: parsedPage,
            limit: parsedLimit,
            total: totalLikers,
            totalPages: Math.ceil(totalLikers / parsedLimit),
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async toggleLike(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const userId = (req as AuthRequest).user!.id;

      const review = await prisma.review.findUnique({ where: { id } });
      if (!review) {
        return next(createError('Review not found', 404));
      }

      const existingLike = await prisma.reviewLike.findUnique({
        where: {
          userId_reviewId: {
            userId,
            reviewId: id,
          },
        },
      });

      if (existingLike) {
        await prisma.reviewLike.delete({ where: { id: existingLike.id } });
        res.json({ success: true, data: { isLiked: false, message: 'Review unliked' } });
      } else {
        await prisma.reviewLike.create({
          data: {
            userId,
            reviewId: id,
          },
        });
        res.json({ success: true, data: { isLiked: true, message: 'Review liked' } });
      }
    } catch (error) {
      next(error);
    }
  }

  async addComment(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { content } = req.body;
      const userId = (req as AuthRequest).user!.id;

      if (!content || typeof content !== 'string' || content.trim().length < 2) {
        return next(createError('Comment content must be at least 2 characters long', 400));
      }

      const review = await prisma.review.findUnique({
        where: { id },
        select: {
          id: true,
          userId: true,
          user: {
            select: {
              commentPermission: true,
            },
          },
        },
      });

      if (!review) {
        return next(createError('Review not found', 404));
      }

      const canComment = await this.canCommentOnUserContent(userId, review.userId, review.user.commentPermission);
      if (!canComment) {
        return next(createError('You do not have permission to comment on this review', 403));
      }

      const comment = await prisma.reviewComment.create({
        data: {
          content: content.trim(),
          reviewId: id,
          userId,
        },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
            },
          },
        },
      });

      res.status(201).json({
        success: true,
        data: comment,
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteComment(req: Request, res: Response, next: NextFunction) {
    try {
      const { commentId } = req.params;
      const userId = (req as AuthRequest).user!.id;

      const comment = await prisma.reviewComment.findUnique({
        where: { id: commentId },
        select: {
          id: true,
          userId: true,
        },
      });

      if (!comment) {
        return next(createError('Comment not found', 404));
      }

      if (comment.userId !== userId) {
        return next(createError('You can only delete your own comments', 403));
      }

      await prisma.reviewComment.delete({ where: { id: commentId } });
      res.json({ success: true, message: 'Comment deleted successfully' });
    } catch (error) {
      next(error);
    }
  }

  private async canCommentOnUserContent(
    actorUserId: string,
    ownerUserId: string,
    permission: 'ANYONE' | 'FOLLOWING' | 'SELF' | null | undefined,
  ) {
    if (actorUserId === ownerUserId) {
      return true;
    }

    if (permission === 'ANYONE') {
      return true;
    }

    if (permission === 'SELF') {
      return false;
    }

    const followsActor = await prisma.userFollow.findUnique({
      where: {
        followerId_followingId: {
          followerId: ownerUserId,
          followingId: actorUserId,
        },
      },
    });

    return Boolean(followsActor);
  }
}

export const reviewController = new ReviewController();
