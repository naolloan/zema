import { clearChartControllerCaches } from '../controllers/chartController';
import { clearHomeCache } from '../controllers/homeController';
import { clearDiaryControllerCaches } from '../controllers/diaryController';
import { clearListControllerCaches } from '../controllers/listController';
import { clearWeightedRatingRankingCache } from './chartRankingService';
import { clearPublicFeedCaches } from './publicFeedService';
import { clearReleaseStatsCache } from './releaseStatsService';
import { clearReleaseCatalogCache } from './releaseCatalogService';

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
