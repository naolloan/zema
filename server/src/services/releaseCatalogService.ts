import { Prisma, ReleaseType } from '@prisma/client';
import { prisma } from '../prisma';
import { TtlCache } from '../utils/ttlCache';

export type ReleaseCatalogSort =
  | 'popular'
  | 'popular-week'
  | 'popular-month'
  | 'popular-year'
  | 'recent'
  | 'recent-earliest'
  | 'rating'
  | 'rating-lowest'
  | 'name';

export type ReleaseCatalogFilters = {
  query?: string;
  genre?: string;
  yearFrom?: number;
  yearTo?: number;
  ratingMin?: number;
  ratingMax?: number;
  sort: ReleaseCatalogSort;
  type?: ReleaseType;
  limit: number;
  offset: number;
};

export type ReleaseCatalogItem = {
  releaseId: string;
  averageRating: number;
  ratingCount: number;
};

export type ReleaseCatalogPage = {
  items: ReleaseCatalogItem[];
  total: number;
};

type ReleaseCatalogQueryRow = {
  items: Array<{
    releaseId: string;
    averageRating: number;
    ratingCount: number;
  }>;
  total: number;
};

type ParseResult =
  | { filters: ReleaseCatalogFilters; error?: never }
  | { filters?: never; error: string };

const RELEASE_CATALOG_CACHE_TTL_MS = 30 * 1000;
const RELEASE_TYPES = new Set<ReleaseType>(['ALBUM', 'EP', 'SINGLE', 'MIXTAPE']);
const RELEASE_SORTS = new Set<ReleaseCatalogSort>([
  'popular',
  'popular-week',
  'popular-month',
  'popular-year',
  'recent',
  'recent-earliest',
  'rating',
  'rating-lowest',
  'name',
]);
const releaseCatalogCache = new TtlCache<ReleaseCatalogPage>(128);

function singleQueryValue(value: unknown, name: string): { value?: string; error?: string } {
  if (value === undefined || value === null || value === '') {
    return {};
  }

  if (typeof value !== 'string') {
    return { error: `${name} must be a single value` };
  }

  return { value: value.trim() };
}

function parseInteger(value: string | undefined, name: string, minimum: number, maximum: number) {
  if (value === undefined) {
    return { value: undefined as number | undefined };
  }

  if (!/^\d+$/.test(value)) {
    return { error: `${name} must be a whole number` };
  }

  const parsed = Number.parseInt(value, 10);
  if (parsed < minimum || parsed > maximum) {
    return { error: `${name} must be between ${minimum} and ${maximum}` };
  }

  return { value: parsed };
}

function parseRating(value: string | undefined, name: string) {
  if (value === undefined) {
    return { value: undefined as number | undefined };
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0.5 || parsed > 5) {
    return { error: `${name} must be between 0.5 and 5` };
  }

  return { value: parsed };
}

export function parseReleaseCatalogQuery(query: Record<string, unknown>): ParseResult {
  const names = [
    'q',
    'genre',
    'decade',
    'yearFrom',
    'yearTo',
    'ratingMin',
    'ratingMax',
    'sort',
    'type',
    'limit',
    'offset',
  ] as const;
  const values: Partial<Record<(typeof names)[number], string>> = {};

  for (const name of names) {
    const parsed = singleQueryValue(query[name], name);
    if (parsed.error) {
      return { error: parsed.error };
    }
    if (parsed.value) {
      values[name] = parsed.value;
    }
  }

  if (values.q && values.q.length > 100) {
    return { error: 'q must be 100 characters or fewer' };
  }
  if (values.genre && values.genre.length > 64) {
    return { error: 'genre must be 64 characters or fewer' };
  }

  const parsedYearFrom = parseInteger(values.yearFrom, 'yearFrom', 1000, 2999);
  const parsedYearTo = parseInteger(values.yearTo, 'yearTo', 1000, 2999);
  const parsedLimit = parseInteger(values.limit, 'limit', 1, 100);
  const parsedOffset = parseInteger(values.offset, 'offset', 0, 1_000_000);
  const parsedRatingMin = parseRating(values.ratingMin, 'ratingMin');
  const parsedRatingMax = parseRating(values.ratingMax, 'ratingMax');
  const parseError =
    parsedYearFrom.error ||
    parsedYearTo.error ||
    parsedLimit.error ||
    parsedOffset.error ||
    parsedRatingMin.error ||
    parsedRatingMax.error;
  if (parseError) {
    return { error: parseError };
  }

  let yearFrom = parsedYearFrom.value;
  let yearTo = parsedYearTo.value;
  if (values.decade) {
    const decadeMatch = values.decade.match(/^(\d{4})s?$/);
    const decade = decadeMatch ? Number.parseInt(decadeMatch[1], 10) : Number.NaN;
    if (!Number.isFinite(decade) || decade < 1000 || decade > 2990 || decade % 10 !== 0) {
      return { error: 'decade must be a decade such as 1990 or 1990s' };
    }
    yearFrom = Math.max(yearFrom ?? decade, decade);
    yearTo = Math.min(yearTo ?? decade + 9, decade + 9);
  }

  if (yearFrom !== undefined && yearTo !== undefined && yearFrom > yearTo) {
    return { error: 'yearFrom must not be later than yearTo' };
  }
  if (
    parsedRatingMin.value !== undefined &&
    parsedRatingMax.value !== undefined &&
    parsedRatingMin.value > parsedRatingMax.value
  ) {
    return { error: 'ratingMin must not be greater than ratingMax' };
  }

  const sort = (values.sort?.toLowerCase() || 'popular') as ReleaseCatalogSort;
  if (!RELEASE_SORTS.has(sort)) {
    return { error: 'sort must be one of popular, popular-week, popular-month, popular-year, recent, recent-earliest, rating, rating-lowest, or name' };
  }

  const type = values.type?.toUpperCase() as ReleaseType | undefined;
  if (type && !RELEASE_TYPES.has(type)) {
    return { error: 'type must be one of ALBUM, EP, SINGLE, or MIXTAPE' };
  }

  return {
    filters: {
      query: values.q || undefined,
      genre: values.genre?.toLowerCase() || undefined,
      yearFrom,
      yearTo,
      ratingMin: parsedRatingMin.value,
      ratingMax: parsedRatingMax.value,
      sort,
      type,
      limit: parsedLimit.value ?? 24,
      offset: parsedOffset.value ?? 0,
    },
  };
}

export function clearReleaseCatalogCache() {
  releaseCatalogCache.clear();
}

function catalogCacheKey(filters: ReleaseCatalogFilters) {
  return JSON.stringify(filters);
}

function catalogOrder(sort: ReleaseCatalogSort) {
  if (sort === 'recent') {
    return Prisma.sql`metrics."releaseDate" DESC NULLS LAST, metrics."createdAt" DESC, metrics."releaseId" ASC`;
  }
  if (sort === 'recent-earliest') {
    return Prisma.sql`metrics."releaseDate" ASC NULLS LAST, metrics."createdAt" ASC, metrics."releaseId" ASC`;
  }
  if (sort === 'rating') {
    return Prisma.sql`metrics."averageRating" DESC NULLS LAST, metrics."ratingCount" DESC, metrics."releaseId" ASC`;
  }
  if (sort === 'rating-lowest') {
    return Prisma.sql`metrics."averageRating" ASC NULLS LAST, metrics."ratingCount" DESC, metrics."releaseId" ASC`;
  }
  if (sort === 'name') {
    return Prisma.sql`metrics."title" ASC, metrics."releaseId" ASC`;
  }
  // Time-windowed popularity sorts use the pre-computed windowScore column
  if (sort === 'popular-week' || sort === 'popular-month' || sort === 'popular-year') {
    return Prisma.sql`metrics."windowScore" DESC, metrics."ratingCount" DESC, metrics."averageRating" DESC, metrics."releaseId" ASC`;
  }

  return Prisma.sql`metrics."popularityScore" DESC, metrics."ratingCount" DESC, metrics."averageRating" DESC, metrics."releaseId" ASC`;
}

export function getReleaseCatalog(filters: ReleaseCatalogFilters) {
  return releaseCatalogCache.getOrSet(
    catalogCacheKey(filters),
    RELEASE_CATALOG_CACHE_TTL_MS,
    async () => {
      const candidatePredicates: Prisma.Sql[] = [Prisma.sql`TRUE`];
      const metricPredicates: Prisma.Sql[] = [Prisma.sql`TRUE`];

      if (filters.query) {
        const searchPattern = `%${filters.query}%`;
        candidatePredicates.push(Prisma.sql`(
          release."title" ILIKE ${searchPattern}
          OR primary_artist."name" ILIKE ${searchPattern}
          OR EXISTS (
            SELECT 1
            FROM "artist_credits" AS credit
            INNER JOIN "artists" AS credited_artist ON credited_artist."id" = credit."artistId"
            WHERE credit."releaseId" = release."id"
              AND credited_artist."name" ILIKE ${searchPattern}
          )
        )`);
      }
      if (filters.genre) {
        const rawGenre = filters.genre.toLowerCase();
        const genrePattern = `%${rawGenre.replace(/-/g, '%')}%`;
        candidatePredicates.push(Prisma.sql`(
          EXISTS (
            SELECT 1
            FROM unnest(release."genres") AS g
            WHERE g ILIKE ${genrePattern}
          )
          OR EXISTS (
            SELECT 1
            FROM unnest(primary_artist."spotifyGenres") AS g
            WHERE g ILIKE ${genrePattern}
          )
          OR EXISTS (
            SELECT 1
            FROM "artist_credits" AS credit
            INNER JOIN "artists" AS credited_artist ON credited_artist."id" = credit."artistId"
            CROSS JOIN unnest(credited_artist."spotifyGenres") AS g
            WHERE credit."releaseId" = release."id"
              AND g ILIKE ${genrePattern}
          )
        )`);
      }
      if (filters.type) {
        candidatePredicates.push(Prisma.sql`release."type"::text = ${filters.type}`);
      }
      if (filters.yearFrom !== undefined) {
        candidatePredicates.push(
          Prisma.sql`release."releaseDate" >= ${new Date(Date.UTC(filters.yearFrom, 0, 1))}`,
        );
      }
      if (filters.yearTo !== undefined) {
        candidatePredicates.push(
          Prisma.sql`release."releaseDate" < ${new Date(Date.UTC(filters.yearTo + 1, 0, 1))}`,
        );
      }
      if (filters.ratingMin !== undefined || filters.ratingMax !== undefined) {
        metricPredicates.push(Prisma.sql`metrics."ratingCount" > 0`);
      }
      if (filters.ratingMin !== undefined) {
        metricPredicates.push(Prisma.sql`metrics."averageRating" >= ${filters.ratingMin}`);
      }
      if (filters.ratingMax !== undefined) {
        metricPredicates.push(Prisma.sql`metrics."averageRating" <= ${filters.ratingMax}`);
      }

      const orderBy = catalogOrder(filters.sort);
      const isWindowedSort = filters.sort === 'popular-week' || filters.sort === 'popular-month' || filters.sort === 'popular-year';
      const windowStart = isWindowedSort
        ? new Date(
            filters.sort === 'popular-week'
              ? Date.now() - 7 * 24 * 60 * 60 * 1000
              : filters.sort === 'popular-month'
                ? Date.now() - 30 * 24 * 60 * 60 * 1000
                : Date.now() - 365 * 24 * 60 * 60 * 1000,
          )
        : null;

      const rows = await prisma.$queryRaw<ReleaseCatalogQueryRow[]>(Prisma.sql`
        WITH candidates AS (
          SELECT
            release."id" AS "releaseId",
            release."title",
            release."releaseDate",
            release."createdAt"
          FROM "releases" AS release
          INNER JOIN "artists" AS primary_artist ON primary_artist."id" = release."artistId"
          WHERE ${Prisma.join(candidatePredicates, ' AND ')}
        ),
        metrics AS (
          SELECT
            candidate."releaseId",
            candidate."title",
            candidate."releaseDate",
            candidate."createdAt",
            COALESCE(rating_metric."averageRating", 0)::double precision AS "averageRating",
            COALESCE(rating_metric."ratingCount", 0)::integer AS "ratingCount",
            (
              COALESCE(log_metric."count", 0) * 3
              + COALESCE(rating_metric."ratingCount", 0) * 2
              + COALESCE(review_metric."count", 0) * 4
              + COALESCE(like_metric."count", 0)
            )::integer AS "popularityScore",
            (
              COALESCE(window_log_metric."count", 0) * 3
              + COALESCE(window_rating_metric."count", 0) * 2
              + COALESCE(window_review_metric."count", 0) * 4
              + COALESCE(window_like_metric."count", 0)
            )::integer AS "windowScore"
          FROM candidates AS candidate
          LEFT JOIN LATERAL (
            SELECT
              AVG(rating."value")::double precision AS "averageRating",
              COUNT(*)::integer AS "ratingCount"
            FROM "ratings" AS rating
            WHERE rating."releaseId" = candidate."releaseId"
          ) AS rating_metric ON TRUE
          LEFT JOIN LATERAL (
            SELECT COUNT(*)::integer AS "count"
            FROM "diary_entries" AS entry
            WHERE entry."releaseId" = candidate."releaseId"
          ) AS log_metric ON TRUE
          LEFT JOIN LATERAL (
            SELECT COUNT(*)::integer AS "count"
            FROM "reviews" AS review
            WHERE review."releaseId" = candidate."releaseId"
          ) AS review_metric ON TRUE
          LEFT JOIN LATERAL (
            SELECT COUNT(*)::integer AS "count"
            FROM "release_likes" AS release_like
            WHERE release_like."releaseId" = candidate."releaseId"
          ) AS like_metric ON TRUE
          LEFT JOIN LATERAL (
            SELECT COUNT(*)::integer AS "count"
            FROM "diary_entries" AS entry
            WHERE entry."releaseId" = candidate."releaseId"
              AND (${windowStart}::timestamptz IS NULL OR entry."createdAt" >= ${windowStart}::timestamptz)
          ) AS window_log_metric ON TRUE
          LEFT JOIN LATERAL (
            SELECT COUNT(*)::integer AS "count"
            FROM "ratings" AS rating
            WHERE rating."releaseId" = candidate."releaseId"
              AND (${windowStart}::timestamptz IS NULL OR rating."createdAt" >= ${windowStart}::timestamptz)
          ) AS window_rating_metric ON TRUE
          LEFT JOIN LATERAL (
            SELECT COUNT(*)::integer AS "count"
            FROM "reviews" AS review
            WHERE review."releaseId" = candidate."releaseId"
              AND (${windowStart}::timestamptz IS NULL OR review."createdAt" >= ${windowStart}::timestamptz)
          ) AS window_review_metric ON TRUE
          LEFT JOIN LATERAL (
            SELECT COUNT(*)::integer AS "count"
            FROM "release_likes" AS release_like
            WHERE release_like."releaseId" = candidate."releaseId"
              AND (${windowStart}::timestamptz IS NULL OR release_like."createdAt" >= ${windowStart}::timestamptz)
          ) AS window_like_metric ON TRUE
        ),
        filtered AS (
          SELECT metrics.*
          FROM metrics
          WHERE ${Prisma.join(metricPredicates, ' AND ')}
        ),
        ranked AS (
          SELECT
            metrics.*,
            ROW_NUMBER() OVER (ORDER BY ${orderBy})::integer AS "position"
          FROM filtered AS metrics
        ),
        page_rows AS (
          SELECT *
          FROM ranked
          ORDER BY "position"
          LIMIT ${filters.limit}
          OFFSET ${filters.offset}
        )
        SELECT
          COALESCE(
            jsonb_agg(
              jsonb_build_object(
                'releaseId', page_rows."releaseId",
                'averageRating', page_rows."averageRating",
                'ratingCount', page_rows."ratingCount"
              )
              ORDER BY page_rows."position"
            ),
            '[]'::jsonb
          ) AS "items",
          (SELECT COUNT(*)::integer FROM filtered) AS "total"
        FROM page_rows
      `);

      const row = rows[0];
      return {
        items: (row?.items ?? []).map((item) => ({
          releaseId: item.releaseId,
          averageRating: Number(item.averageRating) || 0,
          ratingCount: Number(item.ratingCount) || 0,
        })),
        total: row?.total ?? 0,
      };
    },
  );
}
