import { Prisma, ReleaseType } from '@prisma/client';
import { prisma } from '../prisma';
import { TtlCache } from '../utils/ttlCache';

interface WeightedRatingRow {
  releaseId: string | null;
  averageRating: number | null;
  ratingCount: number | null;
  weightedScore: number | null;
  minimumRatings: number;
}

export interface WeightedRatingRanking {
  rankedGroups: Array<{
    releaseId: string;
    averageRating: number;
    ratingCount: number;
    weightedScore: number;
  }>;
  minimumRatings: number;
}

const RANKING_CACHE_TTL_MS = 5 * 60 * 1000;
const rankingCache = new TtlCache<WeightedRatingRanking>(8);

export function clearWeightedRatingRankingCache() {
  rankingCache.clear();
}

export async function buildWeightedRatingRanking(releaseType?: ReleaseType) {
  const cacheKey = releaseType || 'ALL';
  return rankingCache.getOrSet(cacheKey, RANKING_CACHE_TTL_MS, async () => {
    const typePredicate = releaseType
      ? Prisma.sql`AND release."type"::text = ${releaseType}`
      : Prisma.sql``;

    const rows = await prisma.$queryRaw<WeightedRatingRow[]>(Prisma.sql`
      WITH rating_stats AS (
        SELECT
          COUNT(DISTINCT rating."userId")::integer AS "eligibleRaterCount",
          COALESCE(AVG(rating."value"), 3)::double precision AS "globalAverage"
        FROM "ratings" AS rating
        INNER JOIN "releases" AS release ON release."id" = rating."releaseId"
        WHERE 1 = 1 ${typePredicate}
      ),
      eligibility AS (
        SELECT
          LEAST(
            25000,
            GREATEST(3, CEIL("eligibleRaterCount" * 0.0025)::integer)
          ) AS "minimumRatings",
          "globalAverage"
        FROM rating_stats
      ),
      threshold AS (
        SELECT
          "minimumRatings",
          GREATEST(5, "minimumRatings")::double precision AS "priorStrength",
          "globalAverage"
        FROM eligibility
      ),
      rating_groups AS (
        SELECT
          rating."releaseId" AS "releaseId",
          AVG(rating."value")::double precision AS "averageRating",
          COUNT(rating."value")::integer AS "ratingCount"
        FROM "ratings" AS rating
        INNER JOIN "releases" AS release ON release."id" = rating."releaseId"
        WHERE 1 = 1 ${typePredicate}
        GROUP BY rating."releaseId"
      ),
      scored AS (
        SELECT
          rating_groups."releaseId",
          rating_groups."averageRating",
          rating_groups."ratingCount",
          (
            (rating_groups."ratingCount"::double precision / (rating_groups."ratingCount" + threshold."priorStrength"))
              * rating_groups."averageRating"
            + (threshold."priorStrength" / (rating_groups."ratingCount" + threshold."priorStrength"))
              * threshold."globalAverage"
          )::double precision AS "weightedScore"
        FROM rating_groups
        CROSS JOIN threshold
        WHERE rating_groups."ratingCount" >= threshold."minimumRatings"
      )
      SELECT
        scored."releaseId",
        scored."averageRating",
        scored."ratingCount",
        scored."weightedScore",
        threshold."minimumRatings"
      FROM threshold
      LEFT JOIN scored ON TRUE
      ORDER BY
        scored."weightedScore" DESC NULLS LAST,
        scored."averageRating" DESC NULLS LAST,
        scored."ratingCount" DESC NULLS LAST,
        scored."releaseId" ASC NULLS LAST
    `);

    const minimumRatings = rows[0]?.minimumRatings ?? 3;
    const rankedGroups = rows
      .filter(
        (row): row is WeightedRatingRow & {
          releaseId: string;
          averageRating: number;
          ratingCount: number;
          weightedScore: number;
        } =>
          row.releaseId !== null &&
          row.averageRating !== null &&
          row.ratingCount !== null &&
          row.weightedScore !== null,
      )
      .map((row) => ({
        releaseId: row.releaseId,
        averageRating: row.averageRating,
        ratingCount: row.ratingCount,
        weightedScore: row.weightedScore,
      }));

    return { rankedGroups, minimumRatings };
  });
}
