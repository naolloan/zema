import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { createError } from '../middleware/errorHandler';
import { prisma } from '../prisma';
import { AuthRequest } from '../middleware/auth';
import { releaseSummaryInclude, serializeReleaseSummary } from '../utils/serializers';
import { TtlCache } from '../utils/ttlCache';
import { normalizeTags, parseRatingValue } from '../utils/domain';
import { resolveUserIdOrFallback } from '../utils/slugs';

const diaryEntryInclude: any = {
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

const PUBLIC_DIARY_CACHE_TTL_MS = 45 * 1000;
const recentDiaryCache = new TtlCache<{ diaryEntries: any[]; total: number }>(24);
const userDiaryCache = new TtlCache<{
  groups: Array<{ month: string; entries: any[] }>;
  pagination: { limit: number; hasMore: boolean; nextCursor: string | null };
}>(128);

type DiaryCursor = {
  listenedAt: Date;
  id: string;
};

function parseDiaryLimit(value: unknown, fallback = 20) {
  if (value === undefined) {
    return { value: fallback };
  }
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    return { error: 'limit must be a whole number' };
  }

  const parsed = Number.parseInt(value, 10);
  if (parsed < 1 || parsed > 50) {
    return { error: 'limit must be between 1 and 50' };
  }
  return { value: parsed };
}

function encodeDiaryCursor(entry: { listenedAt: Date | string; id: string }) {
  return Buffer.from(JSON.stringify({
    listenedAt: new Date(entry.listenedAt).toISOString(),
    id: entry.id,
  })).toString('base64url');
}

function decodeDiaryCursor(value: unknown): DiaryCursor | null {
  if (typeof value !== 'string' || !value) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    const listenedAt = new Date(decoded.listenedAt);
    if (
      typeof decoded.id !== 'string' ||
      !decoded.id ||
      typeof decoded.listenedAt !== 'string' ||
      Number.isNaN(listenedAt.getTime())
    ) {
      return null;
    }
    return { listenedAt, id: decoded.id };
  } catch {
    return null;
  }
}

function diaryMonth(value: Date | string) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value));
}

export function clearDiaryControllerCaches() {
  recentDiaryCache.clear();
  userDiaryCache.clear();
}

export function invalidateDiaryControllerCaches(options: { userId?: string } = {}) {
  recentDiaryCache.clear();
  if (options.userId) {
    const marker = `"userId":"${options.userId}"`;
    userDiaryCache.deleteWhere((key) => key.includes(marker));
  } else {
    userDiaryCache.clear();
  }
}

class DiaryController {
  createDiaryEntry = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const {
        releaseId,
        listenedAt,
        notes,
        rating,
        relisten,
        containsSpoilers,
        tags,
        createReview,
        reviewContent,
        isLiked,
      } = req.body;
      const userId = (req as AuthRequest).user!.id;
      const normalizedReviewContent = typeof reviewContent === 'string' ? reviewContent.trim() : '';
      const hasRatingInput = rating !== undefined && rating !== null && rating !== '' && rating !== 0;
      const parsedRating = hasRatingInput ? parseRatingValue(rating) : null;

      if (hasRatingInput && parsedRating === null) {
        return next(createError('Rating value must be between 0.5 and 5 in 0.5 increments', 400));
      }

      if (!releaseId || !listenedAt) {
        return next(createError('ReleaseId and listenedAt are required', 400));
      }

      const normalizedTags = normalizeTags(tags);
      const shouldCreateReview = createReview !== false && normalizedReviewContent.length > 0;

      const createdEntry = await prisma.$transaction(async (tx) => {
        const release = await tx.release.findUnique({ where: { id: releaseId } });
        if (!release) {
          throw createError('Release not found', 404);
        }

        const diaryEntry = await tx.diaryEntry.create({
          data: {
            userId,
            releaseId,
            listenedAt: new Date(listenedAt),
            notes: notes || null,
            rating: parsedRating,
            relisten: Boolean(relisten),
            containsSpoilers: Boolean(containsSpoilers),
            tags: normalizedTags,
          },
        });

        const sideEffects: Promise<unknown>[] = [];

        if (tx.releaseListen) {
          sideEffects.push(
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

        sideEffects.push(
          tx.wantToHear.deleteMany({
            where: {
              userId,
              releaseId,
            },
          }),
        );

        if (parsedRating !== null && tx.rating) {
          sideEffects.push(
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
          );
        }

        if (isLiked === true && tx.releaseLike) {
          sideEffects.push(
            tx.releaseLike.upsert({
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
        } else if (isLiked === false && tx.releaseLike) {
          sideEffects.push(
            tx.releaseLike.deleteMany({
              where: {
                userId,
                releaseId,
              },
            }),
          );
        }

        if (shouldCreateReview) {
          sideEffects.push(
            tx.review.create({
              data: {
                content: normalizedReviewContent,
                userId,
                releaseId,
                diaryEntryId: diaryEntry.id,
                ratingValue: parsedRating,
                relisten: Boolean(relisten),
                containsSpoilers: Boolean(containsSpoilers),
                tags: normalizedTags,
              },
            }),
          );
        }

        await Promise.all(sideEffects);
        return tx.diaryEntry.findUnique({
          where: { id: diaryEntry.id },
          include: diaryEntryInclude,
        });
      }, { maxWait: 10000, timeout: 15000 });

      const [entryWithRating] = await this.attachRatings(createdEntry ? [createdEntry] : []);
      if (res.locals) {
        res.locals.cacheReleaseId = releaseId;
      }
      res.status(201).json({
        success: true,
        data: this.serializeDiaryEntry(entryWithRating ?? createdEntry),
      });
    } catch (error) {
      next(error);
    }
  }


  getUserDiaryByCursor = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = await resolveUserIdOrFallback(req.params.userId);
      const parsedLimit = parseDiaryLimit(req.query.limit);
      if (parsedLimit.error) {
        return next(createError(parsedLimit.error, 400));
      }

      const cursor = req.query.cursor === undefined ? undefined : decodeDiaryCursor(req.query.cursor);
      if (req.query.cursor !== undefined && !cursor) {
        return next(createError('cursor is invalid', 400));
      }
      if (req.query.releaseId !== undefined && typeof req.query.releaseId !== 'string') {
        return next(createError('releaseId must be a single value', 400));
      }

      const limit = parsedLimit.value!;
      const releaseId = typeof req.query.releaseId === 'string' && req.query.releaseId
        ? req.query.releaseId
        : undefined;
      const cacheKey = JSON.stringify({
        userId,
        limit,
        cursor: typeof req.query.cursor === 'string' ? req.query.cursor : null,
        releaseId: releaseId ?? null,
      });
      const result = await userDiaryCache.getOrSet(cacheKey, PUBLIC_DIARY_CACHE_TTL_MS, async () => {
        const cursorPredicate: Prisma.DiaryEntryWhereInput | undefined = cursor
          ? {
              OR: [
                { listenedAt: { lt: cursor.listenedAt } },
                { listenedAt: cursor.listenedAt, id: { lt: cursor.id } },
              ],
            }
          : undefined;
        const where: Prisma.DiaryEntryWhereInput = {
          userId,
          ...(releaseId ? { releaseId } : {}),
          ...(cursorPredicate ? { AND: [cursorPredicate] } : {}),
        };
        const rows = await prisma.diaryEntry.findMany({
          relationLoadStrategy: 'join',
          where,
          include: diaryEntryInclude,
          orderBy: [{ listenedAt: 'desc' }, { id: 'desc' }],
          take: limit + 1,
        });
        const hasMore = rows.length > limit;
        const pageRows = rows.slice(0, limit);
        const entriesWithRatings = await this.attachRatings(pageRows);
        const groups: Array<{ month: string; entries: any[] }> = [];

        for (const entry of entriesWithRatings) {
          const month = diaryMonth(entry.listenedAt);
          const serialized = this.serializeDiaryEntry(entry);
          const currentGroup = groups[groups.length - 1];
          if (currentGroup?.month === month) {
            currentGroup.entries.push(serialized);
          } else {
            groups.push({ month, entries: [serialized] });
          }
        }

        return {
          groups,
          pagination: {
            limit,
            hasMore,
            nextCursor: hasMore && pageRows.length
              ? encodeDiaryCursor(pageRows[pageRows.length - 1])
              : null,
          },
        };
      });

      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
      res.json({ success: true, data: result.groups, pagination: result.pagination });
    } catch (error) {
      next(error);
    }
  };


  getRecentDiaryEntries = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { limit = '20', offset = '0' } = req.query;
      const parsedLimit = Math.min(parseInt(limit as string, 10), 50);
      const parsedOffset = parseInt(offset as string, 10);

      const { diaryEntries, total } = await recentDiaryCache.getOrSet(
        `${parsedLimit}:${parsedOffset}`,
        PUBLIC_DIARY_CACHE_TTL_MS,
        async () => {
          const [entries, count] = await Promise.all([
            prisma.diaryEntry.findMany({
              relationLoadStrategy: 'join',
              include: diaryEntryInclude,
              orderBy: { listenedAt: 'desc' },
              take: parsedLimit,
              skip: parsedOffset,
            }),
            prisma.diaryEntry.count(),
          ]);
          return { diaryEntries: await this.attachRatings(entries), total: count };
        },
      );
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
      res.json({
        success: true,
        data: diaryEntries.map((entry) => this.serializeDiaryEntry(entry)),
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
  };

  getMyDiaryEntries = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as AuthRequest).user!.id;
      const { limit = '20', offset = '0', releaseId } = req.query;

      const whereClause: { userId: string; releaseId?: string } = { userId };
      if (typeof releaseId === 'string') {
        whereClause.releaseId = releaseId;
      }

      const parsedLimit = parseInt(limit as string, 10);
      const parsedOffset = parseInt(offset as string, 10);
      const [diaryEntries, total] = await Promise.all([
        prisma.diaryEntry.findMany({
          relationLoadStrategy: 'join',
          where: whereClause,
          include: diaryEntryInclude,
          orderBy: { listenedAt: 'desc' },
          take: Math.min(parsedLimit, 50),
          skip: parsedOffset,
        }),
        prisma.diaryEntry.count({ where: whereClause }),
      ]);

      const entriesWithRatings = await this.attachRatings(diaryEntries);
      res.json({
        success: true,
        data: entriesWithRatings.map((entry) => this.serializeDiaryEntry(entry)),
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
  };

  getUserDiaryEntries = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = await resolveUserIdOrFallback(req.params.userId);
      const { limit = '20', offset = '0', releaseId } = req.query;

      const whereClause: { userId: string; releaseId?: string } = { userId };
      if (typeof releaseId === 'string') {
        whereClause.releaseId = releaseId;
      }

      const parsedLimit = parseInt(limit as string, 10);
      const parsedOffset = parseInt(offset as string, 10);
      const [diaryEntries, total] = await Promise.all([
        prisma.diaryEntry.findMany({
          relationLoadStrategy: 'join',
          where: whereClause,
          include: diaryEntryInclude,
          orderBy: { listenedAt: 'desc' },
          take: Math.min(parsedLimit, 50),
          skip: parsedOffset,
        }),
        prisma.diaryEntry.count({ where: whereClause }),
      ]);

      const entriesWithRatings = await this.attachRatings(diaryEntries);
      res.json({
        success: true,
        data: entriesWithRatings.map((entry) => this.serializeDiaryEntry(entry)),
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
  };

  updateDiaryEntry = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { listenedAt, notes, rating, relisten, containsSpoilers, tags } = req.body;
      const userId = (req as AuthRequest).user!.id;

      const hasRatingInput = rating !== undefined && rating !== null && rating !== '' && rating !== 0;
      const parsedRating = rating === null || rating === 0
        ? null
        : hasRatingInput
          ? parseRatingValue(rating)
          : undefined;

      if (hasRatingInput && parsedRating === null) {
        return next(createError('Rating value must be between 0.5 and 5 in 0.5 increments', 400));
      }

      const diaryEntry = await prisma.diaryEntry.findUnique({ where: { id } });
      if (!diaryEntry) {
        return next(createError('Diary entry not found', 404));
      }

      if (diaryEntry.userId !== userId) {
        return next(createError('You can only update your own diary entries', 403));
      }

      const normalizedTags = tags !== undefined ? normalizeTags(tags) : undefined;

      const updatedEntry = await prisma.diaryEntry.update({
        where: { id },
        data: {
          listenedAt: listenedAt ? new Date(listenedAt) : diaryEntry.listenedAt,
          notes: notes !== undefined ? notes : diaryEntry.notes,
          ...(parsedRating !== undefined ? { rating: parsedRating } : {}),
          ...(relisten !== undefined ? { relisten: Boolean(relisten) } : {}),
          ...(containsSpoilers !== undefined ? { containsSpoilers: Boolean(containsSpoilers) } : {}),
          ...(normalizedTags !== undefined ? { tags: normalizedTags } : {}),
        },
        include: diaryEntryInclude,
      });

      const [entryWithRating] = await this.attachRatings([updatedEntry]);
      res.json({
        success: true,
        data: this.serializeDiaryEntry(entryWithRating ?? updatedEntry),
      });
    } catch (error) {
      next(error);
    }
  };

  deleteDiaryEntry = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const userId = (req as AuthRequest).user!.id;

      const diaryEntry = await prisma.diaryEntry.findUnique({ where: { id } });
      if (!diaryEntry) {
        return next(createError('Diary entry not found', 404));
      }

      if (diaryEntry.userId !== userId) {
        return next(createError('You can only delete your own diary entries', 403));
      }

      await prisma.diaryEntry.delete({ where: { id } });

      res.json({ success: true, message: 'Diary entry deleted successfully' });
    } catch (error) {
      next(error);
    }
  };

  private async attachRatings(entries: any[]) {
    if (!entries.length) {
      return entries;
    }

    const pairs = Array.from(new Map(
      entries.map((entry) => [
        `${entry.userId}:${entry.releaseId}`,
        { userId: entry.userId, releaseId: entry.releaseId },
      ]),
    ).values());
    const ratings = await prisma.rating.findMany({
      where: { OR: pairs },
      select: {
        id: true,
        value: true,
        createdAt: true,
        updatedAt: true,
        userId: true,
        releaseId: true,
      },
    });
    const ratingMap = new Map(
      ratings.map((rating) => [`${rating.userId}:${rating.releaseId}`, rating]),
    );

    return entries.map((entry) => {
      const snapshotRating =
        typeof entry.rating === 'number'
          ? {
              id: entry.id,
              value: entry.rating,
              createdAt: entry.createdAt ?? entry.listenedAt,
              updatedAt: entry.createdAt ?? entry.listenedAt,
            }
          : null;

      return {
        ...entry,
        rating: snapshotRating ?? ratingMap.get(`${entry.userId}:${entry.releaseId}`) ?? null,
      };
    });
  }

  private serializeDiaryEntry(entry: any) {
    if (!entry) {
      return entry;
    }

    const rating = typeof entry.rating === 'number'
      ? {
          id: entry.id,
          value: entry.rating,
          createdAt: entry.createdAt ?? entry.listenedAt,
          updatedAt: entry.createdAt ?? entry.listenedAt,
        }
      : (entry.rating ?? null);

    return {
      ...entry,
      relisten: Boolean(entry.relisten),
      containsSpoilers: Boolean(entry.containsSpoilers),
      tags: entry.tags ?? [],
      release: entry.release ? serializeReleaseSummary(entry.release) : null,
      review: entry.review ?? null,
      rating,
    };
  }
}

export const diaryController = new DiaryController();
