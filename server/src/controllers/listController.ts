import { Request, Response, NextFunction } from 'express';
import { createError } from '../middleware/errorHandler';
import { prisma } from '../prisma';
import { listPreviewInclude, releaseSummaryInclude, serializeListComment, serializeListSummary, serializeReleaseSummary } from '../utils/serializers';
import { AuthRequest } from '../middleware/auth';
import { TtlCache } from '../utils/ttlCache';
import { clearListRankingCache, getRankedLists, invalidateListRankingCache, ListDiscoverySort } from '../services/listRankingService';
import { normalizeTags } from '../utils/domain';
import { allocateUniqueSlug, resolveList, resolveUserIdOrFallback, slugifyText } from '../utils/slugs';

const WEEKLY_LIST_HALF_LIFE_MS = 72 * 60 * 60 * 1000;
const WEEKLY_LIST_EVENT_LIMIT = 5_000;
const WEEKLY_LIST_MINIMUM_ITEMS = 3;
const DISCOVER_LIST_CACHE_TTL_MS = 45 * 1000;

const discoverListCache = new TtlCache<{ lists: any[]; total: number }>(32);

export function clearListControllerCaches() {
  discoverListCache.clear();
  clearListRankingCache();
}

export function invalidateListControllerCaches(options: { includePublic?: boolean; userId?: string } = {}) {
  if (options.includePublic !== false) {
    discoverListCache.clear();
  }
  invalidateListRankingCache(options);
}


class ListController {
  constructor() {
    this.createList = this.createList.bind(this);
    this.updateList = this.updateList.bind(this);
    this.cloneList = this.cloneList.bind(this);
    this.deleteList = this.deleteList.bind(this);
    this.getListById = this.getListById.bind(this);
    this.getDiscoverLists = this.getDiscoverLists.bind(this);
    this.getPopularLists = this.getPopularLists.bind(this);
    this.getUserLists = this.getUserLists.bind(this);
    this.likeList = this.likeList.bind(this);
    this.unlikeList = this.unlikeList.bind(this);
    this.addComment = this.addComment.bind(this);
    this.deleteComment = this.deleteComment.bind(this);
    this.addListItem = this.addListItem.bind(this);
    this.updateListItem = this.updateListItem.bind(this);
    this.removeListItem = this.removeListItem.bind(this);
    this.reorderListItems = this.reorderListItems.bind(this);
  }

  private async resolveLikedIds(currentUserId: string | undefined, listIds: string[]) {
    if (!currentUserId || listIds.length === 0) {
      return new Set<string>();
    }

    const likes = await prisma.listLike.findMany({
      where: {
        userId: currentUserId,
        listId: { in: listIds },
      },
      select: { listId: true },
    });

    return new Set(likes.map((like) => like.listId));
  }

  private serializeListCollection(lists: any[], likedIds: Set<string>) {
    return lists.map((list) => serializeListSummary(list, likedIds.has(list.id)));
  }

  async createList(req: Request, res: Response, next: NextFunction) {
    try {
      const { title, description, category = 'MIXED', isPublic = false, isRanked = false, tags } = req.body;
      const userId = (req as AuthRequest).user!.id;

      if (!title || title.trim().length === 0) {
        return next(createError('Title is required', 400));
      }

      const slug = await allocateUniqueSlug(
        slugifyText(title.trim(), 'list'),
        async (candidate) => Boolean(await prisma.list.findFirst({ where: { slug: candidate }, select: { id: true } })),
      );

      const list = await prisma.list.create({
        data: {
          slug,
          title: title.trim(),
          description: description?.trim() || null,
          category,
          isPublic,
          isRanked: Boolean(isRanked),
          tags: normalizeTags(tags),
          userId,
        },
        include: listPreviewInclude,
      });

      res.status(201).json({
        success: true,
        data: serializeListSummary(list, false),
      });
    } catch (error) {
      next(error);
    }
  }

  async updateList(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { title, description, category, isPublic, isRanked, tags } = req.body;
      const userId = (req as AuthRequest).user!.id;

      const list = await prisma.list.findUnique({ where: { id } });
      if (!list) {
        return next(createError('List not found', 404));
      }

      if (list.userId !== userId) {
        return next(createError('You can only update your own lists', 403));
      }

      const updatedList = await prisma.list.update({
        where: { id },
        data: {
          title: title?.trim() || list.title,
          description: description !== undefined ? description?.trim() || null : list.description,
          category: category !== undefined ? category : list.category,
          isPublic: isPublic !== undefined ? isPublic : list.isPublic,
          ...(isRanked !== undefined ? { isRanked: Boolean(isRanked) } : {}),
          ...(tags !== undefined ? { tags: normalizeTags(tags) } : {}),
        },
        include: listPreviewInclude,
      });

      res.json({
        success: true,
        data: serializeListSummary(updatedList, false),
      });
    } catch (error) {
      next(error);
    }
  }

  async cloneList(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { title, isPublic = false } = req.body || {};
      const userId = (req as AuthRequest).user!.id;

      const sourceList = await prisma.list.findUnique({
        where: { id },
        include: {
          items: {
            orderBy: { position: 'asc' },
          },
        },
      });

      if (!sourceList) {
        return next(createError('List not found', 404));
      }

      if (!sourceList.isPublic && sourceList.userId !== userId) {
        return next(createError('This list is private', 403));
      }

      const clonedTitle = typeof title === 'string' && title.trim()
        ? title.trim()
        : `${sourceList.title} (Copy)`;
      const slug = await allocateUniqueSlug(
        slugifyText(clonedTitle, 'list'),
        async (candidate) => Boolean(await prisma.list.findFirst({ where: { slug: candidate }, select: { id: true } })),
      );

      const clonedList = await prisma.$transaction(async (tx) => {
        const created = await tx.list.create({
          data: {
            slug,
            title: clonedTitle,
            description: sourceList.description,
            category: sourceList.category,
            isPublic: Boolean(isPublic),
            isRanked: sourceList.isRanked,
            tags: sourceList.tags ?? [],
            clonedFromId: sourceList.id,
            userId,
          },
        });

        if (sourceList.items.length > 0) {
          await tx.listItem.createMany({
            data: sourceList.items.map((item, index) => ({
              listId: created.id,
              releaseId: item.releaseId,
              position: index + 1,
              notes: item.notes,
            })),
          });
        }

        return tx.list.findUnique({
          where: { id: created.id },
          include: listPreviewInclude,
        });
      }, { maxWait: 10000, timeout: 15000 });

      res.status(201).json({
        success: true,
        data: serializeListSummary(clonedList, false),
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteList(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const userId = (req as AuthRequest).user!.id;

      const list = await prisma.list.findUnique({ where: { id } });
      if (!list) {
        return next(createError('List not found', 404));
      }

      if (list.userId !== userId) {
        return next(createError('You can only delete your own lists', 403));
      }

      await prisma.list.delete({ where: { id } });
      res.json({ success: true, message: 'List deleted successfully' });
    } catch (error) {
      next(error);
    }
  }

  async getListById(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const userId = (req as AuthRequest).user?.id;

      const list = await resolveList(id, {
          user: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
              commentPermission: true,
            },
          },
          items: {
            include: {
              release: {
                include: releaseSummaryInclude,
              },
            },
            orderBy: { position: 'asc' },
          },
          _count: {
            select: {
              likes: true,
            },
          },
          comments: {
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
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          },
      });

      if (!list) {
        return next(createError('List not found', 404));
      }

      if (!list.isPublic && list.userId !== userId) {
        return next(createError('This list is private', 403));
      }

      const itemReleaseIds = list.items.map((item) => item.releaseId);
      const [likeRow, viewerListens, viewerDiary] = userId
        ? await Promise.all([
            prisma.listLike.findUnique({
              where: {
                userId_listId: {
                  userId,
                  listId: list.id,
                },
              },
            }),
            itemReleaseIds.length > 0
              ? prisma.releaseListen.findMany({
                  where: { userId, releaseId: { in: itemReleaseIds } },
                  select: { releaseId: true },
                })
              : Promise.resolve([]),
            itemReleaseIds.length > 0
              ? prisma.diaryEntry.findMany({
                  where: { userId, releaseId: { in: itemReleaseIds } },
                  select: { releaseId: true },
                })
              : Promise.resolve([]),
          ])
        : [null, [], []];

      const isLiked = Boolean(likeRow);
      const viewerListenedIds = Array.from(
        new Set([
          ...viewerListens.map((entry) => entry.releaseId),
          ...viewerDiary.map((entry) => entry.releaseId),
        ]),
      );

      res.json({
        success: true,
        data: {
          ...list,
          items: list.items.map((item) => ({
            ...item,
            release: serializeReleaseSummary(item.release),
          })),
          comments: list.comments.map(serializeListComment),
          itemsCount: list.items.length,
          likesCount: list._count.likes,
          isLiked,
          isRanked: Boolean(list.isRanked),
          tags: list.tags ?? [],
          clonedFromId: list.clonedFromId ?? null,
          viewerListenedIds,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserLists(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = await resolveUserIdOrFallback(req.params.userId);
      const { limit = '10', offset = '0' } = req.query;
      const currentUserId = (req as AuthRequest).user?.id;
      const parsedLimit = Math.min(parseInt(limit as string, 10), 50);
      const parsedOffset = parseInt(offset as string, 10);

      const whereClause = {
        userId,
        ...(currentUserId !== userId ? { isPublic: true } : {}),
      };

      const [lists, total] = await Promise.all([
        prisma.list.findMany({
          relationLoadStrategy: 'join',
          where: whereClause,
          include: listPreviewInclude,
          orderBy: { createdAt: 'desc' },
          take: parsedLimit,
          skip: parsedOffset,
        }),
        prisma.list.count({ where: whereClause }),
      ]);
      const likedIds = await this.resolveLikedIds(currentUserId, lists.map((list) => list.id));

      res.json({
        success: true,
        data: this.serializeListCollection(lists, likedIds),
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

  async getDiscoverLists(req: Request, res: Response, next: NextFunction) {
    try {
      const { limit = '12', offset = '0', sort = 'weekly' } = req.query;
      const parsedLimit = Math.min(parseInt(limit as string, 10), 50);
      const parsedOffset = parseInt(offset as string, 10);
      const currentUserId = (req as AuthRequest).user?.id;

      const fetchDiscoverData = async () => {
        const weeklyBoundary = new Date();
        weeklyBoundary.setDate(weeklyBoundary.getDate() - 7);
        let lists: any[] = [];
        let total = 0;

        if (sort === 'liked') {
          const [likes, likedTotal] = await Promise.all([
            prisma.listLike.findMany({
              relationLoadStrategy: 'join',
              where: {
                list: { isPublic: true },
              },
              include: {
                list: {
                  include: listPreviewInclude,
                },
              },
              orderBy: { createdAt: 'desc' },
              take: Math.max((parsedOffset + parsedLimit) * 5, 40),
            }),
            prisma.list.count({
              where: {
                isPublic: true,
                likes: { some: {} },
              },
            }),
          ]);

          const deduped: any[] = [];
          const seen = new Set<string>();

          for (const like of likes) {
            if (seen.has(like.listId)) {
              continue;
            }

            seen.add(like.listId);
            deduped.push(like.list);
          }

          lists = deduped.slice(parsedOffset, parsedOffset + parsedLimit);
          total = likedTotal;
        } else if (sort === 'weekly') {
          const [recentLikes, recentComments] = await Promise.all([
            prisma.listLike.findMany({
              relationLoadStrategy: 'join',
              where: {
                createdAt: { gte: weeklyBoundary },
                list: { isPublic: true },
              },
              select: {
                listId: true,
                userId: true,
                createdAt: true,
                list: { select: { userId: true } },
              },
              orderBy: { createdAt: 'desc' },
              take: WEEKLY_LIST_EVENT_LIMIT,
            }),
            prisma.listComment.findMany({
              relationLoadStrategy: 'join',
              where: {
                createdAt: { gte: weeklyBoundary },
                list: { isPublic: true },
              },
              select: {
                listId: true,
                userId: true,
                createdAt: true,
                list: { select: { userId: true } },
              },
              orderBy: { createdAt: 'desc' },
              take: WEEKLY_LIST_EVENT_LIMIT,
            }),
          ]);

          const now = Date.now();
          const engagement = new Map<
            string,
            {
              signals: Map<string, { score: number; occurredAt: Date }>;
              users: Set<string>;
              latestActivityAt: Date;
            }
          >();

          const recordEngagement = (
            listId: string,
            userId: string,
            ownerId: string,
            signal: 'like' | 'comment',
            occurredAt: Date,
          ) => {
            if (userId === ownerId) {
              return;
            }

            const ageMs = Math.max(0, now - occurredAt.getTime());
            const weight = signal === 'like' ? 3 : 2;
            const score = weight * Math.pow(0.5, ageMs / WEEKLY_LIST_HALF_LIFE_MS);
            const entry = engagement.get(listId) || {
              signals: new Map(),
              users: new Set<string>(),
              latestActivityAt: weeklyBoundary,
            };
            const signalKey = `${signal}:${userId}`;
            const existing = entry.signals.get(signalKey);

            if (!existing || occurredAt > existing.occurredAt) {
              entry.signals.set(signalKey, { score, occurredAt });
            }
            entry.users.add(userId);
            if (occurredAt > entry.latestActivityAt) {
              entry.latestActivityAt = occurredAt;
            }
            engagement.set(listId, entry);
          };

          for (const like of recentLikes) {
            recordEngagement(like.listId, like.userId, like.list.userId, 'like', like.createdAt);
          }
          for (const comment of recentComments) {
            recordEngagement(comment.listId, comment.userId, comment.list.userId, 'comment', comment.createdAt);
          }

          const candidateIds = Array.from(engagement.keys());
          const candidates = candidateIds.length
            ? await prisma.list.findMany({
                relationLoadStrategy: 'join',
                where: {
                  id: { in: candidateIds },
                  isPublic: true,
                },
                select: {
                  id: true,
                  title: true,
                  _count: { select: { items: true } },
                },
              })
            : [];

          const rankedCandidates = candidates
            .filter((list) => list._count.items >= WEEKLY_LIST_MINIMUM_ITEMS)
            .map((list) => {
              const listEngagement = engagement.get(list.id)!;
              const score = Array.from(listEngagement.signals.values()).reduce(
                (sum, signal) => sum + signal.score,
                0,
              );
              return {
                id: list.id,
                title: list.title,
                score,
                uniqueUsers: listEngagement.users.size,
                latestActivityAt: listEngagement.latestActivityAt,
              };
            })
            .sort(
              (a, b) =>
                b.score - a.score ||
                b.uniqueUsers - a.uniqueUsers ||
                b.latestActivityAt.getTime() - a.latestActivityAt.getTime() ||
                a.title.localeCompare(b.title) ||
                a.id.localeCompare(b.id),
            );

          const pageIds = rankedCandidates.slice(parsedOffset, parsedOffset + parsedLimit).map((list) => list.id);
          const pageLists = pageIds.length
            ? await prisma.list.findMany({
                relationLoadStrategy: 'join',
                where: { id: { in: pageIds }, isPublic: true },
                include: listPreviewInclude,
              })
            : [];
          const pageListMap = new Map(pageLists.map((list) => [list.id, list]));
          lists = pageIds.map((id) => pageListMap.get(id)).filter(Boolean);
          total = rankedCandidates.length;
        } else {
          const whereClause = { isPublic: true };
          [lists, total] = await Promise.all([
            prisma.list.findMany({
              relationLoadStrategy: 'join',
              where: whereClause,
              include: listPreviewInclude,
              orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
              take: parsedLimit,
              skip: parsedOffset,
            }),
            prisma.list.count({ where: whereClause }),
          ]);
        }

        return { lists, total };
      };

      const { lists, total } = currentUserId
        ? await fetchDiscoverData()
        : await discoverListCache.getOrSet(`${sort}:${parsedLimit}:${parsedOffset}`, DISCOVER_LIST_CACHE_TTL_MS, fetchDiscoverData);


      const likedIds = await this.resolveLikedIds(currentUserId, lists.map((list) => list.id));

      res.setHeader(
        'Cache-Control',
        currentUserId ? 'private, no-store' : 'public, max-age=15, stale-while-revalidate=30',
      );

      res.json({
        success: true,
        data: this.serializeListCollection(lists, likedIds),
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

  async getPopularLists(req: Request, res: Response, next: NextFunction) {
    try {
      const sortValue = req.query.sort ?? 'popular';
      const limitValue = req.query.limit ?? '12';
      const offsetValue = req.query.offset ?? '0';
      if (typeof sortValue !== 'string') {
        return next(createError('sort must be a single value', 400));
      }
      if (typeof limitValue !== 'string' || !/^\d+$/.test(limitValue)) {
        return next(createError('limit must be a whole number', 400));
      }
      if (typeof offsetValue !== 'string' || !/^\d+$/.test(offsetValue)) {
        return next(createError('offset must be a whole number', 400));
      }

      const sort = sortValue.toLowerCase() as ListDiscoverySort;
      if (!['popular', 'recent', 'network'].includes(sort)) {
        return next(createError('sort must be one of popular, recent, or network', 400));
      }
      const limit = Number.parseInt(limitValue, 10);
      const offset = Number.parseInt(offsetValue, 10);
      if (limit < 1 || limit > 50) {
        return next(createError('limit must be between 1 and 50', 400));
      }
      if (offset > 1_000_000) {
        return next(createError('offset must not exceed 1000000', 400));
      }

      const currentUserId = (req as AuthRequest).user?.id;
      if (sort === 'network' && !currentUserId) {
        return next(createError('Sign in to browse lists from your network', 401));
      }

      const ranking = await getRankedLists(
        sort,
        sort === 'network' ? currentUserId : undefined,
        limit,
        offset,
      );
      const listIds = ranking.items.map((item) => item.listId);
      const lists = listIds.length
        ? await prisma.list.findMany({
            relationLoadStrategy: 'join',
            where: { id: { in: listIds }, isPublic: true },
            include: listPreviewInclude,
          })
        : [];
      const listMap = new Map(lists.map((list) => [list.id, list]));
      const metricsMap = new Map(ranking.items.map((item) => [item.listId, item]));
      const likedIds = await this.resolveLikedIds(currentUserId, listIds);
      const data = listIds.flatMap((listId) => {
        const list = listMap.get(listId);
        const metrics = metricsMap.get(listId);
        if (!list || !metrics) {
          return [];
        }

        return [serializeListSummary({
          ...list,
          likesCount: metrics.likesCount,
          commentsCount: metrics.commentsCount,
          recentActivityBonus: metrics.recentActivityBonus,
          popularityScore: metrics.popularityScore,
        }, likedIds.has(listId))];
      });

      res.setHeader(
        'Cache-Control',
        currentUserId ? 'private, no-store' : 'public, max-age=15, stale-while-revalidate=30',
      );
      res.json({
        success: true,
        data,
        sort,
        pagination: {
          page: Math.floor(offset / limit) + 1,
          limit,
          total: ranking.total,
          totalPages: Math.ceil(ranking.total / limit),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async likeList(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const userId = (req as AuthRequest).user!.id;

      const list = await prisma.list.findUnique({ where: { id } });
      if (!list) {
        return next(createError('List not found', 404));
      }

      if (!list.isPublic) {
        return next(createError('Only public lists can be liked', 403));
      }

      if (list.userId === userId) {
        return next(createError('You cannot like your own list', 400));
      }

      await prisma.listLike.upsert({
        where: {
          userId_listId: {
            userId,
            listId: id,
          },
        },
        update: {},
        create: {
          userId,
          listId: id,
        },
      });

      const likesCount = await prisma.listLike.count({ where: { listId: id } });
      res.json({ success: true, data: { isLiked: true, likesCount } });
    } catch (error) {
      next(error);
    }
  }

  async unlikeList(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const userId = (req as AuthRequest).user!.id;

      const existingLike = await prisma.listLike.findUnique({
        where: {
          userId_listId: {
            userId,
            listId: id,
          },
        },
      });

      if (existingLike) {
        await prisma.listLike.delete({ where: { id: existingLike.id } });
      }

      const likesCount = await prisma.listLike.count({ where: { listId: id } });
      res.json({ success: true, data: { isLiked: false, likesCount } });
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

      const list = await prisma.list.findUnique({
        where: { id },
        select: {
          id: true,
          isPublic: true,
          userId: true,
          user: {
            select: {
              commentPermission: true,
            },
          },
        },
      });

      if (!list) {
        return next(createError('List not found', 404));
      }

      if (!list.isPublic && list.userId !== userId) {
        return next(createError('This list is private', 403));
      }

      const canComment = await this.canCommentOnUserContent(userId, list.userId, list.user.commentPermission);
      if (!canComment) {
        return next(createError('You do not have permission to comment on this list', 403));
      }

      const comment = await prisma.listComment.create({
        data: {
          content: content.trim(),
          listId: id,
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
        data: serializeListComment(comment),
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteComment(req: Request, res: Response, next: NextFunction) {
    try {
      const { commentId } = req.params;
      const userId = (req as AuthRequest).user!.id;

      const comment = await prisma.listComment.findUnique({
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

      await prisma.listComment.delete({ where: { id: commentId } });
      res.json({ success: true, message: 'Comment deleted successfully' });
    } catch (error) {
      next(error);
    }
  }

  async addListItem(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { releaseId, position, notes } = req.body;
      const userId = (req as AuthRequest).user!.id;

      if (!releaseId) {
        return next(createError('ReleaseId is required', 400));
      }

      const list = await prisma.list.findUnique({ where: { id } });
      if (!list) {
        return next(createError('List not found', 404));
      }

      if (list.userId !== userId) {
        return next(createError('You can only modify your own lists', 403));
      }

      const release = await prisma.release.findUnique({ where: { id: releaseId } });
      if (!release) {
        return next(createError('Release not found', 404));
      }

      const categoryReleaseMap = {
        ALBUMS: 'ALBUM',
        SINGLES: 'SINGLE',
        EPS: 'EP',
        MIXTAPES: 'MIXTAPE',
      } as const;
      const requiredType = list.category ? categoryReleaseMap[list.category as keyof typeof categoryReleaseMap] : undefined;
      if (requiredType && release.type !== requiredType) {
        return next(createError(`This list only accepts ${requiredType.toLowerCase()} releases`, 400));
      }

      const existingItem = await prisma.listItem.findUnique({
        where: {
          listId_releaseId: {
            listId: id,
            releaseId,
          },
        },
      });

      if (existingItem) {
        return next(createError('Release already in list', 409));
      }

      const listItem = await prisma.$transaction(async (tx) => {
        const itemCount = await tx.listItem.count({ where: { listId: id } });
        const normalizedPosition = Math.min(Math.max(Number(position) || itemCount + 1, 1), itemCount + 1);
        const itemsToShift = await tx.listItem.findMany({
          where: {
            listId: id,
            position: {
              gte: normalizedPosition,
            },
          },
          orderBy: { position: 'desc' },
        });

        for (const item of itemsToShift) {
          await tx.listItem.update({
            where: { id: item.id },
            data: { position: item.position + 1 },
          });
        }

        return tx.listItem.create({
          data: {
            listId: id,
            releaseId,
            position: normalizedPosition,
            notes: notes?.trim() || null,
          },
          include: {
            release: {
              include: releaseSummaryInclude,
            },
          },
        });
      });

      res.status(201).json({
        success: true,
        data: {
          ...listItem,
          release: serializeReleaseSummary(listItem.release),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async updateListItem(req: Request, res: Response, next: NextFunction) {
    try {
      const { id, itemId } = req.params;
      const { notes } = req.body;
      const userId = (req as AuthRequest).user!.id;

      const list = await prisma.list.findUnique({ where: { id } });
      if (!list) {
        return next(createError('List not found', 404));
      }

      if (list.userId !== userId) {
        return next(createError('You can only modify your own lists', 403));
      }

      const listItem = await prisma.listItem.findUnique({ where: { id: itemId } });
      if (!listItem) {
        return next(createError('List item not found', 404));
      }

      if (listItem.listId !== id) {
        return next(createError('List item does not belong to this list', 400));
      }

      const updatedItem = await prisma.listItem.update({
        where: { id: itemId },
        data: {
          notes: notes !== undefined ? notes?.trim() || null : listItem.notes,
        },
        include: {
          release: {
            include: {
              artist: {
                select: {
                  id: true,
                  name: true,
                  type: true,
                },
              },
            },
          },
        },
      });

      res.json({
        success: true,
        data: {
          ...updatedItem,
          release: serializeReleaseSummary(updatedItem.release),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async removeListItem(req: Request, res: Response, next: NextFunction) {
    try {
      const { id, itemId } = req.params;
      const userId = (req as AuthRequest).user!.id;

      const list = await prisma.list.findUnique({ where: { id } });
      if (!list) {
        return next(createError('List not found', 404));
      }

      if (list.userId !== userId) {
        return next(createError('You can only modify your own lists', 403));
      }

      const listItem = await prisma.listItem.findUnique({ where: { id: itemId } });
      if (!listItem) {
        return next(createError('List item not found', 404));
      }

      if (listItem.listId !== id) {
        return next(createError('List item does not belong to this list', 400));
      }

      await prisma.$transaction(async (tx) => {
        await tx.listItem.delete({ where: { id: itemId } });
        const remainingItems = await tx.listItem.findMany({
          where: { listId: id },
          orderBy: { position: 'asc' },
        });

        for (let index = 0; index < remainingItems.length; index += 1) {
          if (remainingItems[index].position !== index + 1) {
            await tx.listItem.update({
              where: { id: remainingItems[index].id },
              data: { position: index + 1 },
            });
          }
        }
      });

      res.json({ success: true, message: 'Item removed from list successfully' });
    } catch (error) {
      next(error);
    }
  }

  async reorderListItems(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { itemIds } = req.body;
      const userId = (req as AuthRequest).user!.id;

      if (!Array.isArray(itemIds) || itemIds.length === 0) {
        return next(createError('ItemIds array is required', 400));
      }

      const list = await prisma.list.findUnique({ where: { id } });
      if (!list) {
        return next(createError('List not found', 404));
      }

      if (list.userId !== userId) {
        return next(createError('You can only modify your own lists', 403));
      }

      const items = await prisma.listItem.findMany({
        where: {
          id: { in: itemIds },
          listId: id,
        },
      });

      if (items.length !== itemIds.length) {
        return next(createError('Some items do not belong to this list', 400));
      }

      await prisma.$transaction(async (tx) => {
        await Promise.all(
          itemIds.map((itemId: string, index: number) =>
            tx.listItem.update({
              where: { id: itemId },
              data: { position: -(index + 1) },
            }),
          ),
        );

        await Promise.all(
          itemIds.map((itemId: string, index: number) =>
            tx.listItem.update({
              where: { id: itemId },
              data: { position: index + 1 },
            }),
          ),
        );
      }, { maxWait: 10000, timeout: 15000 });

      if (res.locals) {
        res.locals.cacheReleaseId = undefined;
      }

      res.json({ success: true, message: 'List items reordered successfully' });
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

export const listController = new ListController();
