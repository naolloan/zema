import { Prisma } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { createError } from '../middleware/errorHandler';
import { prisma } from '../prisma';
import {
  artistSummarySelect,
  listPreviewInclude,
  releaseSummaryInclude,
  serializeArtistSummary,
  serializeListSummary,
  serializeReleaseSummary,
  serializeUserSummary,
} from '../utils/serializers';

const ACTIVITY_TYPES = {
  REVIEW: 'REVIEW',
  LOG: 'LOG',
  LISTEN: 'LISTEN',
  RATING: 'RATING',
  LIST_CREATE: 'LIST_CREATE',
  LIST_LIKE: 'LIST_LIKE',
  REVIEW_LIKE: 'REVIEW_LIKE',
  RELEASE_LIKE: 'RELEASE_LIKE',
  FOLLOW: 'FOLLOW',
  WATCHLIST_ADD: 'WATCHLIST_ADD',
} as const;

type ActivityTypeValue = typeof ACTIVITY_TYPES[keyof typeof ACTIVITY_TYPES];

const ACTIVITY_FILTERS = {
  all: null,
  reviews: [ACTIVITY_TYPES.REVIEW],
  ratings: [ACTIVITY_TYPES.RATING],
  lists: [ACTIVITY_TYPES.LIST_CREATE],
  likes: [ACTIVITY_TYPES.RELEASE_LIKE, ACTIVITY_TYPES.REVIEW_LIKE, ACTIVITY_TYPES.LIST_LIKE],
} satisfies Record<string, ActivityTypeValue[] | null>;

type ActivityRow = {
  id: string;
  type: ActivityTypeValue;
  metadata: Prisma.JsonValue | null;
  createdAt: Date;
  actorId: string;
  subjectUserId: string | null;
  releaseId: string | null;
  reviewId: string | null;
  listId: string | null;
  artistId: string | null;
};

function uniqueIds(values: Array<string | null>) {
  return [...new Set(values.filter((value): value is string => Boolean(value)))];
}

function mapById<T extends { id: string }>(values: T[]) {
  return new Map(values.map((value) => [value.id, value]));
}

class ActivityController {
  getFeed = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as AuthRequest).user!.id;
      const rawLimit = Number.parseInt(String(req.query.limit ?? '20'), 10);
      const limit = Math.max(1, Math.min(Number.isFinite(rawLimit) ? rawLimit : 20, 50));
      const cursor = typeof req.query.cursor === 'string' && req.query.cursor.trim()
        ? req.query.cursor.trim()
        : null;
      const filter = String(req.query.filter ?? 'all').toLowerCase();

      if (!(filter in ACTIVITY_FILTERS)) {
        return next(createError('Invalid activity filter. Use: all, reviews, ratings, lists, or likes', 400));
      }

      const activityTypes = ACTIVITY_FILTERS[filter as keyof typeof ACTIVITY_FILTERS];
      const typeFilter = activityTypes
        ? Prisma.sql`AND activity."type"::text IN (${Prisma.join(activityTypes)})`
        : Prisma.empty;
      const cursorFilter = cursor
        ? Prisma.sql`
            AND (activity."createdAt", activity."id") < (
              SELECT cursor_activity."createdAt", cursor_activity."id"
              FROM activities AS cursor_activity
              WHERE cursor_activity."id" = ${cursor}
            )
          `
        : Prisma.empty;

      // Raw SQL keeps this migration-safe even when a deploy runs before Prisma's
      // generated client has been refreshed with the new Activity model.
      const rows = await prisma.$queryRaw<ActivityRow[]>(Prisma.sql`
        SELECT
          activity."id",
          activity."type"::text AS "type",
          activity."metadata",
          activity."createdAt",
          activity."actorId",
          activity."subjectUserId",
          activity."releaseId",
          activity."reviewId",
          activity."listId",
          activity."artistId"
        FROM activities AS activity
        WHERE (
          activity."actorId" = ${userId}
          OR EXISTS (
            SELECT 1
            FROM user_follows AS follow
            WHERE follow."followingId" = activity."actorId"
              AND follow."followerId" = ${userId}
          )
        )
          AND (
            activity."actorId" = ${userId}
            OR activity."listId" IS NULL
            OR EXISTS (
              SELECT 1
              FROM lists AS visible_list
              WHERE visible_list."id" = activity."listId"
                AND visible_list."isPublic" = true
            )
          )
          ${typeFilter}
          ${cursorFilter}
        ORDER BY activity."createdAt" DESC, activity."id" DESC
        LIMIT ${limit + 1}
      `);

      const hasMore = rows.length > limit;
      const page = hasMore ? rows.slice(0, limit) : rows;
      const userIds = uniqueIds(page.flatMap((activity) => [activity.actorId, activity.subjectUserId]));
      const releaseIds = uniqueIds(page.map((activity) => activity.releaseId));
      const reviewIds = uniqueIds(page.map((activity) => activity.reviewId));
      const listIds = uniqueIds(page.map((activity) => activity.listId));
      const artistIds = uniqueIds(page.map((activity) => activity.artistId));

      const [users, releases, reviews, lists, artists] = await Promise.all([
        prisma.user.findMany({
          where: { id: { in: userIds } },
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
            createdAt: true,
          },
        }),
        prisma.release.findMany({
          where: { id: { in: releaseIds } },
          include: releaseSummaryInclude,
        }),
        prisma.review.findMany({
          where: { id: { in: reviewIds } },
          select: {
            id: true,
            content: true,
            createdAt: true,
            updatedAt: true,
            diaryEntryId: true,
            _count: {
              select: {
                likes: true,
                comments: true,
              },
            },
          },
        }),
        prisma.list.findMany({
          where: { id: { in: listIds } },
          include: {
            ...listPreviewInclude,
            _count: {
              select: {
                items: true,
                likes: true,
                comments: true,
              },
            },
          },
        }),
        prisma.artist.findMany({
          where: { id: { in: artistIds } },
          select: artistSummarySelect,
        }),
      ]);

      const usersById = mapById(users);
      const releasesById = mapById(releases);
      const reviewsById = mapById(reviews);
      const listsById = mapById(lists);
      const artistsById = mapById(artists);

      const data = page.map((activity) => {
        const actor = usersById.get(activity.actorId)!;
        const subjectUser = activity.subjectUserId ? usersById.get(activity.subjectUserId) : null;
        const release = activity.releaseId ? releasesById.get(activity.releaseId) : null;
        const review = activity.reviewId ? reviewsById.get(activity.reviewId) : null;
        const list = activity.listId ? listsById.get(activity.listId) : null;
        const artist = activity.artistId ? artistsById.get(activity.artistId) : null;
        const metadata = activity.metadata && typeof activity.metadata === 'object' && !Array.isArray(activity.metadata)
          ? activity.metadata
          : null;

        return {
          id: activity.id,
          type: activity.type,
          createdAt: activity.createdAt,
          actor: serializeUserSummary(actor),
          subjectUser: subjectUser ? serializeUserSummary(subjectUser) : null,
          release: release ? serializeReleaseSummary(release) : null,
          review: review
            ? {
                id: review.id,
                content: review.content,
                createdAt: review.createdAt,
                updatedAt: review.updatedAt,
                diaryEntryId: review.diaryEntryId ?? null,
                likesCount: review._count.likes,
                commentsCount: review._count.comments,
              }
            : null,
          list: list
            ? {
                ...serializeListSummary(list, false),
                commentsCount: (list as any)._count?.comments ?? 0,
              }
            : null,
          artist: artist ? serializeArtistSummary(artist) : null,
          ratingValue: typeof metadata?.ratingValue === 'number' ? metadata.ratingValue : null,
        };
      });

      res.setHeader('Cache-Control', 'private, no-store');
      res.json({
        success: true,
        data,
        pagination: {
          limit,
          hasMore,
          nextCursor: hasMore && page.length ? page[page.length - 1].id : null,
        },
      });
    } catch (error) {
      next(error);
    }
  };
}

export const activityController = new ActivityController();
