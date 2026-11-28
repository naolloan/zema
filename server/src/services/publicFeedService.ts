import { prisma } from '../prisma';
import { publicReviewQuery } from '../utils/serializers';
import { TtlCache } from '../utils/ttlCache';

const PUBLIC_FEED_CACHE_TTL_MS = 45 * 1000;
const recentReviewCache = new TtlCache<{ reviews: any[]; total: number }>(24);

export function clearPublicFeedCaches() {
  recentReviewCache.clear();
}

export function getRecentReviewFeed(limit: number, offset: number) {
  return recentReviewCache.getOrSet(`${limit}:${offset}`, PUBLIC_FEED_CACHE_TTL_MS, async () => {
    const [reviews, total] = await Promise.all([
      prisma.review.findMany({
        ...publicReviewQuery,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.review.count(),
    ]);

    return { reviews, total };
  });
}
