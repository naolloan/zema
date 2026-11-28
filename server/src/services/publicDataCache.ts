import { clearChartControllerCaches, invalidateChartControllerCaches } from '../controllers/chartController';
import { clearHomeCache } from '../controllers/homeController';
import { clearDiaryControllerCaches, invalidateDiaryControllerCaches } from '../controllers/diaryController';
import { clearListControllerCaches, invalidateListControllerCaches } from '../controllers/listController';
import { invalidateListRankingCache } from './listRankingService';
import { clearWeightedRatingRankingCache } from './chartRankingService';
import { clearPublicFeedCaches } from './publicFeedService';
import { clearReleaseStatsCache, invalidateReleaseStatsCache } from './releaseStatsService';
import { clearReleaseCatalogCache } from './releaseCatalogService';

export interface MutationCacheContext {
  method: string;
  path: string;
  releaseId?: string;
  userId?: string;
}

export function clearPublicDataCaches() {
  clearHomeCache();
  clearDiaryControllerCaches();
  clearChartControllerCaches();
  clearListControllerCaches();
  clearWeightedRatingRankingCache();
  clearPublicFeedCaches();
  clearReleaseStatsCache();
  clearReleaseCatalogCache();
}

export function invalidateCachesForMutation({ path, releaseId, userId }: MutationCacheContext) {
  const normalized = path.toLowerCase();

  // Auth, notification reads, profile/favorites settings, want-to-hear, and track actions
  // do not mutate public release stats, home charts, reviews, diary feeds, or public lists.
  if (
    normalized.startsWith('/auth') ||
    normalized.startsWith('/notifications') ||
    normalized.startsWith('/users/me') ||
    normalized.startsWith('/tracks') ||
    /^\/releases\/[^/]+\/want-to-hear(?:\/|$)/.test(normalized)
  ) {
    return;
  }

  // Follow / unfollow only changes the follower's personalized "network" list feed.
  if (/^\/users\/[^/]+\/follow(?:\/|$)/.test(normalized)) {
    invalidateListRankingCache({ includePublic: false, userId });
    return;
  }

  // Release listen toggle updates release stats + weekly activity home/trending only.
  if (/^\/releases\/[^/]+\/listen(?:\/|$)/.test(normalized)) {
    if (releaseId) {
      invalidateReleaseStatsCache(releaseId);
    } else {
      clearReleaseStatsCache();
    }
    clearHomeCache();
    invalidateChartControllerCaches({ charts: false, trending: true });
    return;
  }

  // Release like toggle updates release stats + trending + catalog popularity.
  if (/^\/releases\/[^/]+\/like(?:\/|$)/.test(normalized)) {
    if (releaseId) {
      invalidateReleaseStatsCache(releaseId);
    } else {
      clearReleaseStatsCache();
    }
    clearHomeCache();
    invalidateChartControllerCaches({ charts: false, trending: true });
    clearReleaseCatalogCache();
    return;
  }

  // Ratings affect release stats, weighted rankings, top/trending charts, catalog, and home.
  if (
    /^\/releases\/[^/]+\/rate(?:\/|$)/.test(normalized) ||
    normalized.startsWith('/ratings')
  ) {
    if (releaseId) {
      invalidateReleaseStatsCache(releaseId);
    } else {
      clearReleaseStatsCache();
    }
    clearWeightedRatingRankingCache();
    clearReleaseCatalogCache();
    invalidateChartControllerCaches({ charts: true, trending: true });
    clearHomeCache();
    return;
  }

  // Diary writes affect the user's diary cursor pages, release stats (targeted), home, and trending/ratings.
  if (normalized.startsWith('/diary')) {
    invalidateDiaryControllerCaches({ userId });
    if (releaseId) {
      invalidateReleaseStatsCache(releaseId);
    } else {
      clearReleaseStatsCache();
    }
    clearHomeCache();
    invalidateChartControllerCaches({ charts: true, trending: true });
    clearWeightedRatingRankingCache();
    clearPublicFeedCaches();
    clearReleaseCatalogCache();
    return;
  }

  // Review likes & comments affect public review feeds & home without invalidating release stats or charts.
  if (/^\/reviews\/[^/]+\/(like|comments)(?:\/|$)/.test(normalized)) {
    clearPublicFeedCaches();
    clearHomeCache();
    return;
  }

  // Review create/update/delete affects feeds, home, trending, and the target release's stats.
  if (normalized.startsWith('/reviews') || /^\/releases\/[^/]+\/reviews(?:\/|$)/.test(normalized)) {
    if (releaseId) {
      invalidateReleaseStatsCache(releaseId);
    } else {
      clearReleaseStatsCache();
    }
    clearPublicFeedCaches();
    clearHomeCache();
    invalidateChartControllerCaches({ charts: true, trending: true });
    clearWeightedRatingRankingCache();
    clearReleaseCatalogCache();
    return;
  }

  // List mutations invalidate list discovery/ranking & home without flushing release/diary/review caches.
  if (normalized.startsWith('/lists')) {
    invalidateListControllerCaches({ includePublic: true, userId });
    clearHomeCache();
    return;
  }

  clearPublicDataCaches();
}
