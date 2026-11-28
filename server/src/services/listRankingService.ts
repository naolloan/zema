import { Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { TtlCache } from '../utils/ttlCache';

export type ListDiscoverySort = 'popular' | 'recent' | 'network';

export type RankedListItem = {
  listId: string;
  likesCount: number;
  commentsCount: number;
  recentActivityBonus: number;
  popularityScore: number;
};

export type RankedListPage = {
  items: RankedListItem[];
  total: number;
};

type RankedListQueryRow = {
  items: Array<{
    listId: string;
    likesCount: number;
    commentsCount: number;
    recentActivityBonus: number;
    popularityScore: number;
  }>;
  total: number;
};

const LIST_RANKING_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const LIST_RANKING_CACHE_TTL_MS = 45 * 1000;
const listRankingCache = new TtlCache<RankedListPage>(128);

export function clearListRankingCache() {
  listRankingCache.clear();
}

export function invalidateListRankingCache(options: { includePublic?: boolean; userId?: string } = {}) {
  if (options.includePublic !== false) {
    listRankingCache.clear();
    return;
  }
  if (options.userId) {
    const marker = `"currentUserId":"${options.userId}"`;
    listRankingCache.deleteWhere((key) => key.includes(marker));
  }
}

function normalizePage(row: RankedListQueryRow | undefined): RankedListPage {
  return {
    items: (row?.items ?? []).map((item) => ({
      listId: item.listId,
      likesCount: Number(item.likesCount) || 0,
      commentsCount: Number(item.commentsCount) || 0,
      recentActivityBonus: Number(item.recentActivityBonus) || 0,
      popularityScore: Number(item.popularityScore) || 0,
    })),
    total: row?.total ?? 0,
  };
}

async function queryPopularLists(limit: number, offset: number, recentBoundary: Date) {
  const rows = await prisma.$queryRaw<RankedListQueryRow[]>(Prisma.sql`
    WITH candidates AS (
      SELECT
        list."id" AS "listId",
        list."createdAt",
        list."updatedAt",
        list."title"
      FROM "lists" AS list
      WHERE list."isPublic" = TRUE
    ),
    like_metrics AS (
      SELECT
        list_like."listId",
        COUNT(*)::integer AS "likesCount",
        (COUNT(*) FILTER (WHERE list_like."createdAt" >= ${recentBoundary}))::integer AS "recentLikes",
        MAX(list_like."createdAt") AS "latestLikeAt"
      FROM "list_likes" AS list_like
      INNER JOIN candidates ON candidates."listId" = list_like."listId"
      GROUP BY list_like."listId"
    ),
    comment_metrics AS (
      SELECT
        comment."listId",
        COUNT(*)::integer AS "commentsCount",
        (COUNT(*) FILTER (WHERE comment."createdAt" >= ${recentBoundary}))::integer AS "recentComments",
        MAX(comment."createdAt") AS "latestCommentAt"
      FROM "list_comments" AS comment
      INNER JOIN candidates ON candidates."listId" = comment."listId"
      GROUP BY comment."listId"
    ),
    scored AS (
      SELECT
        candidates.*,
        COALESCE(like_metrics."likesCount", 0)::integer AS "likesCount",
        COALESCE(comment_metrics."commentsCount", 0)::integer AS "commentsCount",
        (
          COALESCE(like_metrics."recentLikes", 0)
          + COALESCE(comment_metrics."recentComments", 0) * 2
        )::integer AS "recentActivityBonus",
        (
          COALESCE(like_metrics."likesCount", 0)
          + COALESCE(comment_metrics."commentsCount", 0) * 2
          + COALESCE(like_metrics."recentLikes", 0)
          + COALESCE(comment_metrics."recentComments", 0) * 2
        )::integer AS "popularityScore",
        GREATEST(
          COALESCE(like_metrics."latestLikeAt", candidates."updatedAt"),
          COALESCE(comment_metrics."latestCommentAt", candidates."updatedAt"),
          candidates."updatedAt"
        ) AS "latestActivityAt"
      FROM candidates
      LEFT JOIN like_metrics ON like_metrics."listId" = candidates."listId"
      LEFT JOIN comment_metrics ON comment_metrics."listId" = candidates."listId"
    ),
    ranked AS (
      SELECT
        scored.*,
        ROW_NUMBER() OVER (
          ORDER BY
            scored."popularityScore" DESC,
            scored."latestActivityAt" DESC,
            scored."createdAt" DESC,
            scored."title" ASC,
            scored."listId" ASC
        )::integer AS "position"
      FROM scored
    ),
    page_rows AS (
      SELECT *
      FROM ranked
      ORDER BY "position"
      LIMIT ${limit}
      OFFSET ${offset}
    )
    SELECT
      COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'listId', page_rows."listId",
            'likesCount', page_rows."likesCount",
            'commentsCount', page_rows."commentsCount",
            'recentActivityBonus', page_rows."recentActivityBonus",
            'popularityScore', page_rows."popularityScore"
          )
          ORDER BY page_rows."position"
        ),
        '[]'::jsonb
      ) AS "items",
      (SELECT COUNT(*)::integer FROM candidates) AS "total"
    FROM page_rows
  `);

  return normalizePage(rows[0]);
}

async function queryChronologicalLists(
  sort: 'recent' | 'network',
  currentUserId: string | undefined,
  limit: number,
  offset: number,
  recentBoundary: Date,
) {
  const networkPredicate = sort === 'network'
    ? Prisma.sql`
        AND EXISTS (
          SELECT 1
          FROM "user_follows" AS follow
          WHERE follow."followerId" = ${currentUserId!}
            AND follow."followingId" = list."userId"
        )
      `
    : Prisma.sql``;
  const rows = await prisma.$queryRaw<RankedListQueryRow[]>(Prisma.sql`
    WITH candidates AS (
      SELECT
        list."id" AS "listId",
        list."createdAt",
        list."title"
      FROM "lists" AS list
      WHERE list."isPublic" = TRUE
        ${networkPredicate}
    ),
    page_rows AS (
      SELECT
        candidates.*,
        ROW_NUMBER() OVER (
          ORDER BY candidates."createdAt" DESC, candidates."title" ASC, candidates."listId" ASC
        )::integer AS "position"
      FROM candidates
      ORDER BY candidates."createdAt" DESC, candidates."title" ASC, candidates."listId" ASC
      LIMIT ${limit}
      OFFSET ${offset}
    ),
    like_metrics AS (
      SELECT
        list_like."listId",
        COUNT(*)::integer AS "likesCount",
        (COUNT(*) FILTER (WHERE list_like."createdAt" >= ${recentBoundary}))::integer AS "recentLikes"
      FROM "list_likes" AS list_like
      INNER JOIN page_rows ON page_rows."listId" = list_like."listId"
      GROUP BY list_like."listId"
    ),
    comment_metrics AS (
      SELECT
        comment."listId",
        COUNT(*)::integer AS "commentsCount",
        (COUNT(*) FILTER (WHERE comment."createdAt" >= ${recentBoundary}))::integer AS "recentComments"
      FROM "list_comments" AS comment
      INNER JOIN page_rows ON page_rows."listId" = comment."listId"
      GROUP BY comment."listId"
    ),
    metrics AS (
      SELECT
        page_rows.*,
        COALESCE(like_metrics."likesCount", 0)::integer AS "likesCount",
        COALESCE(comment_metrics."commentsCount", 0)::integer AS "commentsCount",
        (
          COALESCE(like_metrics."recentLikes", 0)
          + COALESCE(comment_metrics."recentComments", 0) * 2
        )::integer AS "recentActivityBonus"
      FROM page_rows
      LEFT JOIN like_metrics ON like_metrics."listId" = page_rows."listId"
      LEFT JOIN comment_metrics ON comment_metrics."listId" = page_rows."listId"
    )
    SELECT
      COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'listId', metrics."listId",
            'likesCount', metrics."likesCount",
            'commentsCount', metrics."commentsCount",
            'recentActivityBonus', metrics."recentActivityBonus",
            'popularityScore', (
              metrics."likesCount"
              + metrics."commentsCount" * 2
              + metrics."recentActivityBonus"
            )
          )
          ORDER BY metrics."position"
        ),
        '[]'::jsonb
      ) AS "items",
      (SELECT COUNT(*)::integer FROM candidates) AS "total"
    FROM metrics
  `);

  return normalizePage(rows[0]);
}

export function getRankedLists(
  sort: ListDiscoverySort,
  currentUserId: string | undefined,
  limit: number,
  offset: number,
) {
  const cacheKey = JSON.stringify({ sort, currentUserId: currentUserId ?? null, limit, offset });
  return listRankingCache.getOrSet(cacheKey, LIST_RANKING_CACHE_TTL_MS, async () => {
    const recentBoundary = new Date(Date.now() - LIST_RANKING_WINDOW_MS);
    return sort === 'popular'
      ? queryPopularLists(limit, offset, recentBoundary)
      : queryChronologicalLists(sort, currentUserId, limit, offset, recentBoundary);
  });
}
