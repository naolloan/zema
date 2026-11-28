import { Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { TtlCache } from '../utils/ttlCache';

const RELEASE_STATS_CACHE_TTL_MS = 60 * 1000;
const RELEASE_STATS_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const releaseStatsCache = new TtlCache<ReleaseStats>(256);

type ReleaseStatsRow = {
  value: number;
  count: number;
  totalRatings: number;
  averageRating: number | null;
  totalLogs: number;
  totalListeners: number;
  totalReviews: number;
  totalLikes: number;
  memberRatingsThisWeek: number;
};

export type ReleaseStats = {
  totalLogs: number;
  totalListeners: number;
  totalRatings: number;
  averageRating: number;
  ratingHistogram: Array<{
    value: number;
    count: number;
  }>;
  totalReviews: number;
  totalLikes: number;
  memberRatingsThisWeek: number;
};

export function clearReleaseStatsCache() {
  releaseStatsCache.clear();
}

export function invalidateReleaseStatsCache(releaseId: string) {
  return releaseStatsCache.delete(releaseId);
}

export function getReleaseStats(releaseId: string) {
  return releaseStatsCache.getOrSet(releaseId, RELEASE_STATS_CACHE_TTL_MS, async () => {
    const windowStart = new Date(Date.now() - RELEASE_STATS_WINDOW_MS);
    const rows = await prisma.$queryRaw<ReleaseStatsRow[]>(Prisma.sql`
      WITH rating_counts AS (
        SELECT
          rating."value",
          COUNT(*)::integer AS "bucketCount",
          (COUNT(*) FILTER (WHERE rating."updatedAt" >= ${windowStart}))::integer AS "weeklyCount"
        FROM ratings AS rating
        WHERE rating."releaseId" = ${releaseId}
        GROUP BY rating."value"
      ),
      rating_summary AS (
        SELECT
          COALESCE(SUM("bucketCount"), 0)::integer AS "totalRatings",
          CASE
            WHEN COALESCE(SUM("bucketCount"), 0) = 0 THEN 0::double precision
            ELSE (SUM("value" * "bucketCount") / SUM("bucketCount"))::double precision
          END AS "averageRating",
          COALESCE(SUM("weeklyCount"), 0)::integer AS "memberRatingsThisWeek"
        FROM rating_counts
      ),
      content_summary AS (
        SELECT
          (SELECT COUNT(*)::integer FROM diary_entries WHERE "releaseId" = ${releaseId}) AS "totalLogs",
          (
            SELECT COUNT(DISTINCT listener."userId")::integer
            FROM (
              SELECT "userId" FROM release_listens WHERE "releaseId" = ${releaseId}
              UNION
              SELECT "userId" FROM diary_entries WHERE "releaseId" = ${releaseId}
            ) AS listener
          ) AS "totalListeners",
          (SELECT COUNT(*)::integer FROM reviews WHERE "releaseId" = ${releaseId}) AS "totalReviews",
          (SELECT COUNT(*)::integer FROM release_likes WHERE "releaseId" = ${releaseId}) AS "totalLikes"
      )
      SELECT
        (bucket.bucket / 2.0)::double precision AS "value",
        COALESCE(rating_count."bucketCount", 0)::integer AS "count",
        rating_summary."totalRatings",
        rating_summary."averageRating",
        content_summary."totalLogs",
        content_summary."totalListeners",
        content_summary."totalReviews",
        content_summary."totalLikes",
        rating_summary."memberRatingsThisWeek"
      FROM generate_series(1, 10) AS bucket(bucket)
      CROSS JOIN rating_summary
      CROSS JOIN content_summary
      LEFT JOIN rating_counts AS rating_count
        ON rating_count."value" = bucket.bucket / 2.0
      ORDER BY bucket.bucket ASC
    `);

    const summary = rows[0];
    return {
      totalLogs: summary?.totalLogs ?? 0,
      totalListeners: summary?.totalListeners ?? 0,
      totalRatings: summary?.totalRatings ?? 0,
      averageRating: summary?.averageRating ?? 0,
      ratingHistogram: rows.map((row) => ({
        value: Number(row.value),
        count: row.count,
      })),
      totalReviews: summary?.totalReviews ?? 0,
      totalLikes: summary?.totalLikes ?? 0,
      memberRatingsThisWeek: summary?.memberRatingsThisWeek ?? 0,
    };
  });
}
