import { Request, Response, NextFunction } from 'express';
import { ReleaseType } from '@prisma/client';
import { prisma } from '../prisma';
import { AuthRequest } from '../middleware/auth';
import { chartController } from './chartController';
import { TtlCache } from '../utils/ttlCache';
import { releaseSummaryInclude, reviewInclude, serializeReview, serializeReleaseSummary, serializeUserSummary } from '../utils/serializers';

const HOME_CACHE_TTL_MS = 60 * 1000;
const homeCache = new TtlCache<any>(2);

export function clearHomeCache() {
  homeCache.clear();
}

function serializeHomepageRelease(release: any) {
  return {
    id: release.id,
    slug: release.slug ?? null,
    title: release.title,
    type: release.type,
    releaseDate: release.releaseDate ?? null,
    artworkUrl: release.artworkUrl ?? null,
    artist: release.artist
      ? {
          id: release.artist.id,
          slug: release.artist.slug ?? null,
          name: release.artist.name,
          type: release.artist.type,
        }
      : null,
    artistCredits: (release.artistCredits ?? []).map((credit: any) => ({
      role: credit.role,
      position: credit.position,
      artist: {
        id: credit.artist.id,
        slug: credit.artist.slug ?? null,
        name: credit.artist.name,
        type: credit.artist.type,
      },
    })),
    averageRating: release.averageRating,
    ratingCount: release.ratingCount,
    counts:
      release.counts || release._count
        ? {
            ratings: release.counts?.ratings ?? release._count?.ratings ?? 0,
            reviews: release.counts?.reviews ?? release._count?.reviews ?? 0,
            logs: release.counts?.logs ?? release._count?.diaryEntries ?? 0,
            listeners: release.counts?.listeners ?? release._count?.diaryEntries ?? 0,
            likes: release.counts?.likes ?? release._count?.likes ?? 0,
            lists: release.counts?.lists ?? release.listsCount ?? release._count?.listItems ?? 0,
          }
        : undefined,
  };
}

function serializeHomepageChart(chart: any, type: string) {
  return {
    ...chart,
    type,
    items: chart.items.map((item: any) => ({
      ...item,
      release: serializeHomepageRelease(item.release),
    })),
  };
}

class HomeController {
  getHome = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await homeCache.getOrSet('public-home', HOME_CACHE_TTL_MS, async () => {
        const [trending, albums, songs, recentReviews, diaryEntriesCount, reviewsCount, listsCount, membersCount] = await Promise.all([
          chartController.buildTrendingChart({}, 8, 0),
          chartController.buildChart({ type: ReleaseType.ALBUM }, 12, 0),
          chartController.buildChart({ type: ReleaseType.SINGLE }, 10, 0),
          prisma.review.findMany({
            select: {
              id: true,
              content: true,
              createdAt: true,
              updatedAt: true,
              diaryEntryId: true,
              user: {
                select: {
                  id: true,
                  username: true,
                  displayName: true,
                  avatarUrl: true,
                },
              },
              release: {
                select: {
                  id: true,
                  title: true,
                  type: true,
                  releaseDate: true,
                  artworkUrl: true,
                  artist: {
                    select: {
                      id: true,
                      name: true,
                      type: true,
                    },
                  },
                  artistCredits: {
                    select: {
                      role: true,
                      position: true,
                      artist: {
                        select: {
                          id: true,
                          name: true,
                          type: true,
                        },
                      },
                    },
                    orderBy: [{ position: 'asc' }, { id: 'asc' }],
                  },
                },
              },
              _count: {
                select: { likes: true },
              },
            },
            orderBy: { createdAt: 'desc' },
            take: 12,
          }),
          prisma.diaryEntry.count(),
          prisma.review.count(),
          prisma.list.count({ where: { isPublic: true } }),
          prisma.user.count(),
        ]);

        // Bulk-fetch ratings AND reviewer release-likes in parallel
        const pairKeys = recentReviews.map((r) => ({ userId: r.user.id, releaseId: r.release.id }));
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

        return {
          trending: serializeHomepageChart(trending, 'ALL'),
          albums: serializeHomepageChart(albums, ReleaseType.ALBUM),
          songs: serializeHomepageChart(songs, ReleaseType.SINGLE),
          recentReviews: recentReviews.map((review) => {
            const serialized = serializeReview(review, false);
            const key = `${review.user.id}:${review.release.id}`;
            return {
              ...serialized,
              rating: ratingMap.get(key) ?? null,
              reviewerLikedRelease: reviewerLikeSet.has(key),
              release: serializeHomepageRelease(serialized.release),
            };
          }),
          stats: {
            diaryEntries: diaryEntriesCount,
            reviews: reviewsCount,
            lists: listsCount,
            members: membersCount,
          },
          generatedAt: new Date().toISOString(),
        };
      });

      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=45');
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  getDashboard = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as AuthRequest).user!.id;
      const weekStart = new Date();
      weekStart.setUTCDate(weekStart.getUTCDate() - 7);

      const [popularThisWeek, justReviewed, popularReviews, friendLogs] = await Promise.all([
        chartController.buildTrendingChart({}, 8, 0),
        prisma.review.findMany({
          include: reviewInclude,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 8,
        }),
        prisma.review.findMany({
          where: { createdAt: { gte: weekStart } },
          include: reviewInclude,
          orderBy: [{ likes: { _count: 'desc' } }, { createdAt: 'desc' }, { id: 'desc' }],
          take: 6,
        }),
        prisma.diaryEntry.findMany({
          where: {
            user: {
              followers: {
                some: { followerId: userId },
              },
            },
          },
          include: {
            user: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
                createdAt: true,
              },
            },
            release: {
              include: releaseSummaryInclude,
            },
            review: {
              select: { id: true },
            },
          },
          orderBy: [{ listenedAt: 'desc' }, { id: 'desc' }],
          take: 32,
        }),
      ]);

      const reviewPairKeys = [...justReviewed, ...popularReviews].map((r: any) => ({
        userId: r.userId ?? r.user?.id,
        releaseId: r.releaseId ?? r.release?.id,
      }));
      const friendPairKeys = friendLogs.map((entry: any) => ({
        userId: entry.userId ?? entry.user?.id,
        releaseId: entry.releaseId ?? entry.release?.id,
      }));
      const allPairKeys = [...reviewPairKeys, ...friendPairKeys];

      const [ratingRows, likeRows] = allPairKeys.length > 0
        ? await Promise.all([
            prisma.rating.findMany({
              where: { OR: allPairKeys },
              select: { id: true, value: true, userId: true, releaseId: true },
            }),
            prisma.releaseLike.findMany({
              where: { OR: allPairKeys },
              select: { userId: true, releaseId: true },
            }),
          ])
        : [[], []];

      const ratingMap = new Map<string, { id: string; value: number }>();
      for (const r of ratingRows) ratingMap.set(`${r.userId}:${r.releaseId}`, { id: r.id, value: r.value });

      const likeSet = new Set<string>();
      for (const l of likeRows) likeSet.add(`${l.userId}:${l.releaseId}`);

      const enrichReview = (review: any) => {
        const serialized = serializeReview(review, false);
        const key = `${review.userId ?? review.user?.id}:${review.releaseId ?? review.release?.id}`;
        return {
          ...serialized,
          rating: serialized.rating ?? ratingMap.get(key) ?? null,
          reviewerLikedRelease: likeSet.has(key),
        };
      };

      const recentByFriends = Array.from(
        friendLogs.reduce((groups, entry: any) => {
          const current = groups.get(entry.releaseId);
          if (current) {
            if (!current.users.some((user: any) => user.id === entry.user.id)) {
              current.users.push(serializeUserSummary(entry.user));
            }
            return groups;
          }

          const key = `${entry.user.id}:${entry.releaseId}`;
          const logRating = typeof entry.rating === 'number'
            ? entry.rating
            : (ratingMap.get(key)?.value ?? null);

          groups.set(entry.releaseId, {
            release: serializeReleaseSummary(entry.release),
            users: [serializeUserSummary(entry.user)],
            listenedAt: entry.listenedAt,
            ratingValue: logRating,
            isLiked: likeSet.has(key),
            relisten: Boolean(entry.relisten),
            hasReview: Boolean(entry.review),
          });
          return groups;
        }, new Map<string, any>()).values(),
      ).slice(0, 12);

      res.setHeader('Cache-Control', 'private, no-store');
      res.json({
        success: true,
        data: {
          popularThisWeek: serializeHomepageChart(popularThisWeek, 'ALL'),
          justReviewed: justReviewed.map(enrichReview),
          popularReviews: popularReviews.map(enrichReview),
          recentByFriends,
          generatedAt: new Date().toISOString(),
        },
      });
    } catch (error) {
      next(error);
    }
  };
}

export const homeController = new HomeController();
