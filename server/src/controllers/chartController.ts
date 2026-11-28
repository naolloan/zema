import { Request, Response, NextFunction } from 'express';
import { Prisma, ReleaseType } from '@prisma/client';
import { createError } from '../middleware/errorHandler';
import { prisma } from '../prisma';
import { buildWeightedRatingRanking } from '../services/chartRankingService';
import { releaseSummaryInclude, serializeReleaseSummary } from '../utils/serializers';
import { TtlCache } from '../utils/ttlCache';

type OfficialListSource = 'chart' | 'trending' | 'recent_release_likes';
type TrendingSignal = 'review' | 'diary' | 'rating' | 'releaseLike';

interface OfficialListDefinition {
  slug: string;
  releaseType: ReleaseType | 'ALL';
  source: OfficialListSource;
  status: 'live' | 'planned';
}

interface TrendingRow {
  releaseId: string;
  popularityScore: number;
  logsThisWeek: number;
  ratingsThisWeek: number;
  reviewsThisWeek: number;
  likesThisWeek: number;
  activityCount: number;
  uniqueUsers: number;
  lastActivityAt: Date;
  total: number;
}

const OFFICIAL_LIST_DEFINITIONS: OfficialListDefinition[] = [
  { slug: 'top-250-community-canon', releaseType: 'ALL', source: 'chart', status: 'live' },
  { slug: 'popular-this-week', releaseType: 'ALL', source: 'trending', status: 'live' },
  { slug: 'recently-liked', releaseType: 'ALL', source: 'recent_release_likes', status: 'live' },
  { slug: 'top-250-albums', releaseType: ReleaseType.ALBUM, source: 'chart', status: 'live' },
  { slug: 'top-250-eps', releaseType: ReleaseType.EP, source: 'chart', status: 'live' },
  { slug: 'top-250-songs', releaseType: ReleaseType.SINGLE, source: 'chart', status: 'live' },
  { slug: 'top-250-mixtapes', releaseType: ReleaseType.MIXTAPE, source: 'chart', status: 'live' },
];

const TRENDING_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const TRENDING_CACHE_TTL_MS = 60 * 1000;
const CHART_RESPONSE_CACHE_TTL_MS = 5 * 60 * 1000;
const ALL_TRENDING_SIGNALS: TrendingSignal[] = ['review', 'diary', 'rating', 'releaseLike'];
const POPULARITY_WEIGHTS = {
  review: 4,
  diary: 3,
  rating: 2,
  releaseLike: 1,
} as const;
const chartResponseCache = new TtlCache<any>(32);
const trendingResponseCache = new TtlCache<any>(64);

export function clearChartControllerCaches() {
  chartResponseCache.clear();
  trendingResponseCache.clear();
}

export function invalidateChartControllerCaches(options: { charts?: boolean; trending?: boolean } = {}) {
  if (options.charts !== false) {
    chartResponseCache.clear();
  }
  if (options.trending !== false) {
    trendingResponseCache.clear();
  }
}

function parsePagination(limit: unknown, offset: unknown) {
  const parsedLimit = Number.parseInt(String(limit ?? '50'), 10);
  const parsedOffset = Number.parseInt(String(offset ?? '0'), 10);

  return {
    limit: Math.max(1, Math.min(Number.isFinite(parsedLimit) ? parsedLimit : 50, 250)),
    offset: Math.max(0, Number.isFinite(parsedOffset) ? parsedOffset : 0),
  };
}

function parseReleaseType(type: unknown): ReleaseType | undefined {
  if (typeof type !== 'string') {
    return undefined;
  }

  const normalizedType = type.toUpperCase() as ReleaseType;
  return [ReleaseType.ALBUM, ReleaseType.EP, ReleaseType.SINGLE, ReleaseType.MIXTAPE].includes(normalizedType)
    ? normalizedType
    : undefined;
}

class ChartController {
  getTopReleases = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { limit, offset } = parsePagination(req.query.limit, req.query.offset);
      const releaseType = parseReleaseType(req.query.type);
      const chart = await this.buildChart(releaseType ? { type: releaseType } : {}, limit, offset);

      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      res.json({
        success: true,
        data: {
          ...chart,
          type: releaseType || 'ALL',
        },
      });
    } catch (error) {
      next(error);
    }
  };

  getTrendingReleases = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { limit, offset } = parsePagination(req.query.limit, req.query.offset);
      const releaseType = parseReleaseType(req.query.type);
      const chart = await this.buildTrendingChart(releaseType ? { type: releaseType } : {}, limit, offset);

      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=45');
      res.json({
        success: true,
        data: {
          ...chart,
          type: releaseType || 'ALL',
        },
      });
    } catch (error) {
      next(error);
    }
  };

  // Canonical Letterboxd-style public endpoint. The older charts/trending
  // route remains an alias for compatibility with existing clients.
  getPopularReleases = this.getTrendingReleases;

  getChartByType = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const chartType = parseReleaseType(req.params.type);
      if (!chartType) {
        return next(createError('Invalid chart type. Must be one of: ALBUM, EP, SINGLE, MIXTAPE', 400));
      }

      const { limit, offset } = parsePagination(req.query.limit, req.query.offset);
      const chart = await this.buildChart({ type: chartType }, limit, offset);

      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      res.json({
        success: true,
        data: {
          ...chart,
          type: chartType,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  getOfficialList = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { slug } = req.params;
      const { limit, offset } = parsePagination(req.query.limit, req.query.offset);
      const definition = OFFICIAL_LIST_DEFINITIONS.find((item) => item.slug === slug);

      if (!definition) {
        return next(createError('Official list not found', 404));
      }

      if (definition.status !== 'live') {
        return res.json({
          success: true,
          data: {
            items: [],
            total: 0,
            type: definition.slug.toUpperCase(),
          },
        });
      }

      const chart = await this.buildOfficialChart(definition, limit, offset);

      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      res.json({
        success: true,
        data: {
          ...chart,
          type: definition.slug.toUpperCase(),
        },
      });
    } catch (error) {
      next(error);
    }
  };

  getOfficialPreviews = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { limit } = parsePagination(req.query.limit ?? 4, 0);
      const previewLimit = Math.min(limit, 12);
      const liveDefinitions = OFFICIAL_LIST_DEFINITIONS.filter((definition) => definition.status === 'live');
      const previews = await Promise.all(
        liveDefinitions.map(async (definition) => {
          const chart = await this.buildOfficialChart(definition, previewLimit, 0);
          return [
            definition.slug,
            {
              ...chart,
              type: definition.slug.toUpperCase(),
            },
          ] as const;
        }),
      );

      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      res.json({ success: true, data: Object.fromEntries(previews) });
    } catch (error) {
      next(error);
    }
  };

  private buildOfficialChart(definition: OfficialListDefinition, limit: number, offset: number) {
    const whereClause = definition.releaseType === 'ALL' ? {} : { type: definition.releaseType };
    if (definition.source === 'chart') {
      return this.buildChart(whereClause, limit, offset);
    }
    if (definition.source === 'recent_release_likes') {
      return this.buildTrendingChart(whereClause, limit, offset, ['releaseLike']);
    }
    return this.buildTrendingChart(whereClause, limit, offset);
  }

  async buildChart(whereClause: { type?: ReleaseType }, limit: number, offset: number) {
    const cacheKey = `${whereClause.type || 'ALL'}:${limit}:${offset}`;
    return chartResponseCache.getOrSet(cacheKey, CHART_RESPONSE_CACHE_TTL_MS, async () => {
      const { rankedGroups, minimumRatings } = await buildWeightedRatingRanking(whereClause.type);

      const pagedGroups = rankedGroups.slice(offset, offset + limit);
      const releases = pagedGroups.length
        ? await prisma.release.findMany({
            where: {
              id: { in: pagedGroups.map((group) => group.releaseId) },
            },
            include: releaseSummaryInclude,
          })
        : [];

      const releaseMap = new Map(releases.map((release) => [release.id, release]));
      const items = pagedGroups
        .map((group, index) => {
          const release = releaseMap.get(group.releaseId);
          if (!release) {
            return null;
          }

          return {
            release: serializeReleaseSummary(release),
            rank: offset + index + 1,
            averageRating: group.averageRating,
            ratingCount: group.ratingCount,
            weightedScore: Number(group.weightedScore.toFixed(4)),
          };
        })
        .filter(Boolean);

      return {
        items,
        total: rankedGroups.length,
        minimumRatings,
      };
    });
  }

  async buildTrendingChart(
    whereClause: { type?: ReleaseType },
    limit: number,
    offset: number,
    signals: TrendingSignal[] = ALL_TRENDING_SIGNALS,
  ) {
    const cacheKey = `${whereClause.type || 'ALL'}:${[...signals].sort().join(',')}:${limit}:${offset}`;
    return trendingResponseCache.getOrSet(cacheKey, TRENDING_CACHE_TTL_MS, async () => {
      const now = new Date();
      const windowStart = new Date(now.getTime() - TRENDING_WINDOW_MS);
      const enabledSignals = new Set(signals);
      const signalQueries: Prisma.Sql[] = [];

      if (enabledSignals.has('review')) {
        signalQueries.push(Prisma.sql`
          SELECT "releaseId", "userId", 'review'::text AS signal,
            ${POPULARITY_WEIGHTS.review}::double precision AS weight,
            "createdAt" AS "occurredAt"
          FROM "reviews"
          WHERE "createdAt" >= ${windowStart}
        `);
      }
      if (enabledSignals.has('diary')) {
        signalQueries.push(Prisma.sql`
          SELECT "releaseId", "userId", 'diary'::text AS signal,
            ${POPULARITY_WEIGHTS.diary}::double precision AS weight,
            "createdAt" AS "occurredAt"
          FROM "diary_entries"
          WHERE "createdAt" >= ${windowStart}
        `);
      }
      if (enabledSignals.has('rating')) {
        signalQueries.push(Prisma.sql`
          SELECT "releaseId", "userId", 'rating'::text AS signal,
            ${POPULARITY_WEIGHTS.rating}::double precision AS weight,
            "updatedAt" AS "occurredAt"
          FROM "ratings"
          WHERE "updatedAt" >= ${windowStart}
        `);
      }
      if (enabledSignals.has('releaseLike')) {
        signalQueries.push(Prisma.sql`
          SELECT "releaseId", "userId", 'releaseLike'::text AS signal,
            ${POPULARITY_WEIGHTS.releaseLike}::double precision AS weight,
            "createdAt" AS "occurredAt"
          FROM "release_likes"
          WHERE "createdAt" >= ${windowStart}
        `);
      }

      if (signalQueries.length === 0) {
        return { items: [], total: 0 };
      }

      const releaseTypePredicate = whereClause.type
        ? Prisma.sql`AND catalog_release."type"::text = ${whereClause.type}`
        : Prisma.sql``;
      const signalUnion = Prisma.join(signalQueries, ' UNION ALL ');
      const pagedEntries = await prisma.$queryRaw<TrendingRow[]>(Prisma.sql`
        WITH weekly_activity AS (
          ${signalUnion}
        ),
        eligible_activity AS (
          SELECT activity.*
          FROM weekly_activity AS activity
          INNER JOIN "releases" AS catalog_release ON catalog_release."id" = activity."releaseId"
          WHERE (catalog_release."releaseDate" IS NULL OR catalog_release."releaseDate" <= ${now})
            ${releaseTypePredicate}
        ),
        per_release AS (
          SELECT
            "releaseId",
            SUM(weight)::double precision AS "popularityScore",
            (COUNT(*) FILTER (WHERE signal = 'diary'))::integer AS "logsThisWeek",
            (COUNT(*) FILTER (WHERE signal = 'rating'))::integer AS "ratingsThisWeek",
            (COUNT(*) FILTER (WHERE signal = 'review'))::integer AS "reviewsThisWeek",
            (COUNT(*) FILTER (WHERE signal = 'releaseLike'))::integer AS "likesThisWeek",
            COUNT(*)::integer AS "activityCount",
            COUNT(DISTINCT "userId")::integer AS "uniqueUsers",
            MAX("occurredAt") AS "lastActivityAt"
          FROM eligible_activity
          GROUP BY "releaseId"
        )
        SELECT
          "releaseId",
          "popularityScore",
          "logsThisWeek",
          "ratingsThisWeek",
          "reviewsThisWeek",
          "likesThisWeek",
          "activityCount",
          "uniqueUsers",
          "lastActivityAt",
          COUNT(*) OVER()::integer AS total
        FROM per_release
        WHERE "popularityScore" > 0
        ORDER BY
          "popularityScore" DESC,
          "reviewsThisWeek" DESC,
          "logsThisWeek" DESC,
          "ratingsThisWeek" DESC,
          "likesThisWeek" DESC,
          "lastActivityAt" DESC,
          "releaseId" ASC
        LIMIT ${limit}
        OFFSET ${offset}
      `);

      const releaseIds = pagedEntries.map((entry) => entry.releaseId);
      const [releases, ratingGroups] = releaseIds.length
        ? await Promise.all([
            prisma.release.findMany({
              where: { id: { in: releaseIds } },
              include: releaseSummaryInclude,
            }),
            prisma.rating.groupBy({
              by: ['releaseId'],
              where: { releaseId: { in: releaseIds } },
              _avg: { value: true },
              _count: { value: true },
            }),
          ])
        : [[], []];

      const releaseMap = new Map(releases.map((release) => [release.id, release]));
      const ratingMap = new Map(
        ratingGroups.map((group) => [
          group.releaseId,
          { averageRating: group._avg.value ?? 0, ratingCount: group._count.value },
        ]),
      );

      const items = pagedEntries
        .map((entry, index) => {
          const release = releaseMap.get(entry.releaseId);
          if (!release) {
            return null;
          }

          const rating = ratingMap.get(entry.releaseId) || { averageRating: 0, ratingCount: 0 };
          return {
            release: {
              ...serializeReleaseSummary(release),
              averageRating: rating.averageRating,
              ratingCount: rating.ratingCount,
            },
            rank: offset + index + 1,
            averageRating: rating.averageRating,
            ratingCount: rating.ratingCount,
            popularityScore: Number(entry.popularityScore),
            // Kept during the API transition for older chart clients.
            trendingScore: Number(entry.popularityScore),
            logsThisWeek: entry.logsThisWeek,
            ratingsThisWeek: entry.ratingsThisWeek,
            reviewsThisWeek: entry.reviewsThisWeek,
            likesThisWeek: entry.likesThisWeek,
            activityCount: entry.activityCount,
            uniqueUsers: entry.uniqueUsers,
          };
        })
        .filter(Boolean);

      return {
        items,
        total: pagedEntries[0]?.total ?? 0,
      };
    });
  }
}

export const chartController = new ChartController();
