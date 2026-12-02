import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { AuthRequest } from '../middleware/auth';
import { createError } from '../middleware/errorHandler';
import { normalizeTags } from '../utils/domain';
import {
  listPreviewInclude,
  releaseSummaryInclude,
  reviewInclude,
  serializeListSummary,
  serializeReleaseSummary,
  serializeReview,
  serializeUserSummary,
} from '../utils/serializers';

const diaryTagInclude: any = {
  user: {
    select: {
      id: true,
      username: true,
      displayName: true,
      avatarUrl: true,
    },
  },
  release: {
    include: releaseSummaryInclude,
  },
  review: {
    select: {
      id: true,
      content: true,
      ratingValue: true,
      relisten: true,
      containsSpoilers: true,
      tags: true,
      createdAt: true,
      updatedAt: true,
      diaryEntryId: true,
    },
  },
};

function normalizeSingleTag(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const decoded = decodeURIComponent(raw);
  const parsed = normalizeTags([decoded]);
  return parsed[0] || null;
}

class TagController {
  async getPopularTags(req: Request, res: Response, next: NextFunction) {
    try {
      const limit = Math.min(Math.max(parseInt(String(req.query.limit || '24'), 10) || 24, 1), 50);
      const rows = await prisma.$queryRaw<Array<{ tag: string; count: number }>>(Prisma.sql`
        SELECT tag, SUM(cnt)::int AS count
        FROM (
          SELECT unnest(tags) AS tag, COUNT(*)::int AS cnt FROM reviews WHERE cardinality(tags) > 0 GROUP BY tag
          UNION ALL
          SELECT unnest(tags) AS tag, COUNT(*)::int AS cnt FROM diary_entries WHERE cardinality(tags) > 0 GROUP BY tag
          UNION ALL
          SELECT unnest(tags) AS tag, COUNT(*)::int AS cnt FROM lists WHERE "isPublic" = true AND cardinality(tags) > 0 GROUP BY tag
        ) combined
        GROUP BY tag
        ORDER BY count DESC, tag ASC
        LIMIT ${limit}
      `);

      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
      res.json({ success: true, data: rows });
    } catch (error) {
      next(error);
    }
  }

  async getTagFeed(req: Request, res: Response, next: NextFunction) {
    try {
      const normalizedTag = normalizeSingleTag(req.params.tag);
      if (!normalizedTag) {
        return next(createError('Valid tag parameter is required', 400));
      }

      const currentUserId = (req as AuthRequest).user?.id;
      const rawUsername = typeof req.query.username === 'string' ? req.query.username.trim() : '';
      const limit = Math.min(Math.max(parseInt(String(req.query.limit || '18'), 10) || 18, 1), 40);

      let scopedUser: any = null;
      if (rawUsername) {
        scopedUser = await prisma.user.findFirst({
          where: {
            OR: [
              { username: { equals: rawUsername, mode: 'insensitive' } },
              { id: rawUsername },
            ],
          },
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
            createdAt: true,
          },
        });
        if (!scopedUser) {
          return next(createError('User not found', 404));
        }
      }

      const userFilter = scopedUser ? { userId: scopedUser.id } : {};
      const listVisibilityFilter = scopedUser && currentUserId === scopedUser.id ? {} : { isPublic: true };

      const [reviews, reviewsTotal, diaryEntries, diaryTotal, lists, listsTotal]: [
        any[],
        number,
        any[],
        number,
        any[],
        number,
      ] = await Promise.all([
        prisma.review.findMany({
          where: {
            ...userFilter,
            tags: { has: normalizedTag },
          },
          include: reviewInclude,
          orderBy: { createdAt: 'desc' },
          take: limit,
        }),
        prisma.review.count({
          where: {
            ...userFilter,
            tags: { has: normalizedTag },
          },
        }),
        prisma.diaryEntry.findMany({
          where: {
            ...userFilter,
            tags: { has: normalizedTag },
          },
          include: diaryTagInclude,
          orderBy: { listenedAt: 'desc' },
          take: limit,
        }),
        prisma.diaryEntry.count({
          where: {
            ...userFilter,
            tags: { has: normalizedTag },
          },
        }),
        prisma.list.findMany({
          where: {
            ...userFilter,
            ...listVisibilityFilter,
            tags: { has: normalizedTag },
          },
          include: listPreviewInclude,
          orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
          take: limit,
        }),
        prisma.list.count({
          where: {
            ...userFilter,
            ...listVisibilityFilter,
            tags: { has: normalizedTag },
          },
        }),
      ]);

      const reviewIds = reviews.map((r) => r.id);
      const listIds = lists.map((l) => l.id);
      const reviewPairs = reviews.map((r) => ({ userId: r.userId, releaseId: r.releaseId }));
      const diaryPairs = diaryEntries.map((d) => ({ userId: d.userId, releaseId: d.releaseId }));
      const combinedPairs = [...reviewPairs, ...diaryPairs];

      const [likedReviewRows, likedListRows, ratings] = await Promise.all([
        currentUserId && reviewIds.length
          ? prisma.reviewLike.findMany({
              where: { userId: currentUserId, reviewId: { in: reviewIds } },
              select: { reviewId: true },
            })
          : Promise.resolve([]),
        currentUserId && listIds.length
          ? prisma.listLike.findMany({
              where: { userId: currentUserId, listId: { in: listIds } },
              select: { listId: true },
            })
          : Promise.resolve([]),
        combinedPairs.length
          ? prisma.rating.findMany({
              where: {
                OR: combinedPairs.map((p) => ({ userId: p.userId, releaseId: p.releaseId })),
              },
            })
          : Promise.resolve([]),
      ]);

      const likedReviewSet = new Set(likedReviewRows.map((row) => row.reviewId));
      const likedListSet = new Set(likedListRows.map((row) => row.listId));
      const ratingMap = new Map(ratings.map((rating) => [`${rating.userId}:${rating.releaseId}`, rating]));

      const releaseMap = new Map<string, any>();
      for (const review of reviews) {
        if (review.release && !releaseMap.has(review.release.id)) {
          releaseMap.set(review.release.id, serializeReleaseSummary(review.release));
        }
      }
      for (const entry of diaryEntries) {
        if (entry.release && !releaseMap.has(entry.release.id)) {
          releaseMap.set(entry.release.id, serializeReleaseSummary(entry.release));
        }
      }

      const serializedReviews = reviews.map((review) =>
        serializeReview(
          {
            ...review,
            rating: ratingMap.get(`${review.userId}:${review.releaseId}`) || null,
          },
          likedReviewSet.has(review.id),
        ),
      );

      const serializedDiary = diaryEntries.map((entry: any) => ({
        id: entry.id,
        listenedAt: entry.listenedAt,
        notes: entry.notes,
        relisten: entry.relisten,
        containsSpoilers: entry.containsSpoilers,
        tags: entry.tags ?? [],
        createdAt: entry.createdAt,
        user: entry.user,
        release: serializeReleaseSummary(entry.release),
        review: entry.review || null,
        rating:
          ratingMap.get(`${entry.userId}:${entry.releaseId}`) ||
          (typeof entry.rating === 'number'
            ? {
                id: `snapshot-${entry.id}`,
                value: entry.rating,
                createdAt: entry.createdAt,
                updatedAt: entry.updatedAt,
              }
            : null),
      }));

      const serializedLists = lists.map((list) => serializeListSummary(list, likedListSet.has(list.id)));
      const releases = Array.from(releaseMap.values());

      res.setHeader(
        'Cache-Control',
        currentUserId ? 'private, no-store' : 'public, max-age=15, stale-while-revalidate=30',
      );
      res.json({
        success: true,
        data: {
          tag: normalizedTag,
          scopedUser: scopedUser ? serializeUserSummary(scopedUser) : null,
          counts: {
            releases: releases.length,
            reviews: reviewsTotal,
            diaryEntries: diaryTotal,
            lists: listsTotal,
          },
          releases,
          reviews: serializedReviews,
          diaryEntries: serializedDiary,
          lists: serializedLists,
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

export const tagController = new TagController();
