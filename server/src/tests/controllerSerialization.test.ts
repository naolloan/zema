import test from 'node:test';
import assert from 'node:assert/strict';
import { releaseController } from '../controllers/releaseController';
import { chartController, clearChartControllerCaches } from '../controllers/chartController';
import { artistController } from '../controllers/artistController';
import { clearListControllerCaches, listController } from '../controllers/listController';
import { searchController } from '../controllers/searchController';
import { reviewController } from '../controllers/reviewController';
import { ratingController } from '../controllers/ratingController';
import { userController } from '../controllers/userController';
import { diaryController } from '../controllers/diaryController';
import { prisma, resolveRuntimeDatabaseUrl } from '../prisma';
import { spotifyService } from '../services/spotifyService';
import { clearWeightedRatingRankingCache } from '../services/chartRankingService';
import { clearHomeCache, homeController } from '../controllers/homeController';
import { activityController } from '../controllers/activityController';
import { TtlCache } from '../utils/ttlCache';
import { clearReleaseStatsCache, getReleaseStats } from '../services/releaseStatsService';
import {
  clearReleaseCatalogCache,
  getReleaseCatalog,
  parseReleaseCatalogQuery,
} from '../services/releaseCatalogService';
import { getRankedLists } from '../services/listRankingService';
import { invalidateCachesForMutation } from '../services/publicDataCache';
import { buildReleaseSlugBase, isReservedUsername, slugifyText } from '../utils/slugs';
import { tagController } from '../controllers/tagController';
import { isSameCanonicalReleaseCandidate } from '../services/catalogSyncService';

type MockResponse = {
  statusCode: number;
  body: any;
  headers: Record<string, string>;
  status: (code: number) => MockResponse;
  setHeader: (name: string, value: string) => MockResponse;
  json: (payload: any) => MockResponse;
};

function createResponse(): MockResponse {
  return {
    statusCode: 200,
    body: undefined,
    headers: {},
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    setHeader(name: string, value: string) {
      this.headers[name.toLowerCase()] = String(value);
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
  };
}

function createNext() {
  const calls: any[] = [];
  const next = (error?: any) => {
    if (error) {
      calls.push(error);
    }
  };

  return { next, calls };
}

function createReleaseFixture(overrides: Record<string, any> = {}) {
  return {
    id: 'release-1',
    title: 'Midnight Signals',
    type: 'ALBUM',
    releaseDate: new Date('2024-01-01T00:00:00.000Z'),
    disambiguation: null,
    artworkUrl: 'https://example.com/cover.jpg',
    musicBrainzId: 'mb-release-1',
    createdAt: new Date('2024-01-10T00:00:00.000Z'),
    updatedAt: new Date('2024-01-11T00:00:00.000Z'),
    artist: {
      id: 'artist-main',
      name: 'Signal Bloom',
      type: 'INDIVIDUAL',
      musicBrainzId: 'mb-artist-main',
    },
    artistCredits: [
      {
        id: 'credit-1',
        role: 'MAIN_ARTIST',
        position: 1,
        artistId: 'artist-main',
        releaseId: 'release-1',
        trackId: null,
        artist: {
          id: 'artist-main',
          name: 'Signal Bloom',
          type: 'INDIVIDUAL',
          musicBrainzId: 'mb-artist-main',
        },
      },
      {
        id: 'credit-2',
        role: 'FEATURED_ARTIST',
        position: 2,
        artistId: 'artist-feature',
        releaseId: 'release-1',
        trackId: null,
        artist: {
          id: 'artist-feature',
          name: 'Night Static',
          type: 'GROUP',
          musicBrainzId: 'mb-artist-feature',
        },
      },
    ],
    ...overrides,
  };
}

function createTrackFixture(overrides: Record<string, any> = {}) {
  return {
    id: 'track-1',
    title: 'Northbound',
    duration: 245,
    trackNumber: 1,
    disambiguation: null,
    musicBrainzId: 'mb-track-1',
    createdAt: new Date('2024-01-10T00:00:00.000Z'),
    updatedAt: new Date('2024-01-11T00:00:00.000Z'),
    release: createReleaseFixture(),
    artistCredits: [
      {
        id: 'track-credit-1',
        role: 'MAIN_ARTIST',
        position: 1,
        artistId: 'artist-main',
        releaseId: null,
        trackId: 'track-1',
        artist: {
          id: 'artist-main',
          name: 'Signal Bloom',
          type: 'INDIVIDUAL',
          musicBrainzId: 'mb-artist-main',
        },
      },
    ],
    ...overrides,
  };
}

function createReviewFixture(overrides: Record<string, any> = {}) {
  return {
    id: 'review-1',
    content: 'This record grows more detailed every time I revisit it.',
    createdAt: new Date('2024-02-01T00:00:00.000Z'),
    updatedAt: new Date('2024-02-02T00:00:00.000Z'),
    diaryEntryId: 'diary-1',
    user: {
      id: 'user-2',
      username: 'listener',
      displayName: 'Daily Listener',
      avatarUrl: null,
    },
    release: createReleaseFixture(),
    _count: { likes: 3 },
    ...overrides,
  };
}

function createListFixture(overrides: Record<string, any> = {}) {
  return {
    id: 'list-1',
    title: 'After Midnight',
    description: 'Records for when the city goes quiet.',
    category: 'MIXED',
    isPublic: true,
    createdAt: new Date('2026-08-01T00:00:00.000Z'),
    updatedAt: new Date('2026-08-02T00:00:00.000Z'),
    userId: 'user-2',
    user: {
      id: 'user-2',
      username: 'listener',
      displayName: 'Daily Listener',
      avatarUrl: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    },
    items: [],
    _count: { items: 4, likes: 99 },
    ...overrides,
  };
}

function createReleaseStatsRows(overrides: Record<string, any> = {}) {
  const counts = new Map<number, number>([[4.5, 4], [5, 8]]);
  return Array.from({ length: 10 }, (_, index) => {
    const value = (index + 1) / 2;
    return {
      value,
      count: counts.get(value) || 0,
      totalRatings: 12,
      averageRating: 4.6,
      totalLogs: 7,
      totalListeners: 5,
      totalReviews: 4,
      totalLikes: 9,
      memberRatingsThisWeek: 3,
      ...overrides,
    };
  });
}

function resetPrismaMocks() {
  const prismaMock = prisma as any;
  clearChartControllerCaches();
  clearWeightedRatingRankingCache();
  clearHomeCache();
  clearReleaseStatsCache();
  clearReleaseCatalogCache();
  clearListControllerCaches();
  prismaMock.$queryRaw = async () => [{
    releaseId: null,
    averageRating: null,
    ratingCount: null,
    weightedScore: null,
    minimumRatings: 3,
  }];
  prismaMock.$executeRaw = async () => 0;
  prismaMock.release.findUnique = async () => null;
  prismaMock.release.findFirst = async () => null;
  prismaMock.rating.aggregate = async () => ({ _avg: { value: null }, _count: { value: 0 } });
  prismaMock.user.count = async () => 0;
  prismaMock.user.findUnique = async () => null;
  prismaMock.user.findFirst = async () => null;
  prismaMock.user.findMany = async () => [];
  prismaMock.rating.findUnique = async () => null;
  prismaMock.favorite.findUnique = async () => null;
  prismaMock.review.findUnique = async () => null;
  prismaMock.review.findMany = async () => [];
  prismaMock.review.count = async () => 0;
  prismaMock.reviewLike.findUnique = async () => null;
  prismaMock.reviewLike.findMany = async () => [];
  prismaMock.releaseLike.findUnique = async () => null;
  prismaMock.releaseLike.findMany = async () => [];
  prismaMock.wantToHear.findUnique = async () => null;
  prismaMock.wantToHear.findMany = async () => [];
  prismaMock.releaseListen.findUnique = async () => null;
  prismaMock.releaseListen.findMany = async () => [];
  prismaMock.diaryEntry.findFirst = async () => null;
  prismaMock.diaryEntry.findMany = async () => [];
  prismaMock.diaryEntry.count = async () => 0;
  prismaMock.rating.groupBy = async () => [];
  prismaMock.trackRating.groupBy = async () => [];
  prismaMock.trackRating.findMany = async () => [];
  prismaMock.release.findMany = async () => [];
  prismaMock.listItem.findMany = async () => [];
  prismaMock.list.findUnique = async () => null;
  prismaMock.list.findFirst = async () => null;
  prismaMock.list.findMany = async () => [];
  prismaMock.list.count = async () => 0;
  prismaMock.listLike.findUnique = async () => null;
  prismaMock.listLike.findMany = async () => [];
  prismaMock.listLike.count = async () => 0;
  prismaMock.listComment.findMany = async () => [];
  prismaMock.artist.findMany = async () => [];
  prismaMock.artist.count = async () => 0;
  prismaMock.track.findMany = async () => [];
  prismaMock.track.count = async () => 0;
  prismaMock.artist.findUnique = async () => null;
  prismaMock.artist.findFirst = async () => null;
  prismaMock.release.count = async () => 0;
  prismaMock.rating.findMany = async () => [];
  prismaMock.rating.count = async () => 0;
  spotifyService.isConfigured = () => false;
  spotifyService.searchArtists = async () => [];
  spotifyService.searchAlbums = async () => [];
  spotifyService.searchTracks = async () => [];
  spotifyService.getArtistById = async () => null;
  spotifyService.getAlbumById = async () => null;
  spotifyService.getTrackById = async () => null;
  spotifyService.getArtistAlbums = async () => [];
  spotifyService.getAlbumTracks = async () => [];
  prismaMock.$transaction = async (callback: (tx: any) => Promise<any>) => callback({
    release: { findUnique: async () => null },
    review: { findUnique: async () => null, create: async () => null },
    diaryEntry: { create: async () => null, findUnique: async () => null },
  });
}

test('parseReleaseCatalogQuery normalizes every supported catalog filter', () => {
  const result = parseReleaseCatalogQuery({
    q: '  midnight  ',
    genre: 'Hip Hop',
    decade: '2020s',
    yearFrom: '2022',
    ratingMin: '3.5',
    ratingMax: '5',
    sort: 'RATING',
    type: 'album',
    limit: '40',
    offset: '80',
  });

  assert.equal(result.error, undefined);
  assert.deepEqual(result.filters, {
    query: 'midnight',
    genre: 'hip hop',
    yearFrom: 2022,
    yearTo: 2029,
    ratingMin: 3.5,
    ratingMax: 5,
    sort: 'rating',
    type: 'ALBUM',
    limit: 40,
    offset: 80,
  });
});

test('parseReleaseCatalogQuery rejects inverted rating and year ranges', () => {
  assert.equal(
    parseReleaseCatalogQuery({ ratingMin: '4.5', ratingMax: '3' }).error,
    'ratingMin must not be greater than ratingMax',
  );
  assert.equal(
    parseReleaseCatalogQuery({ yearFrom: '2025', yearTo: '2020' }).error,
    'yearFrom must not be later than yearTo',
  );
});

test('getReleases returns a filtered catalog page with rating and liked state', async () => {
  const prismaMock = prisma as any;
  let capturedQuery: any = null;
  prismaMock.$queryRaw = async (query: any) => {
    capturedQuery = query;
    return [{
      items: [{ releaseId: 'release-1', averageRating: 4.25, ratingCount: 16 }],
      total: 5,
    }];
  };
  prismaMock.release.findMany = async () => [createReleaseFixture()];
  prismaMock.releaseLike.findMany = async () => [{ releaseId: 'release-1' }];

  const req: any = {
    query: {
      genre: 'Hip Hop',
      decade: '2020s',
      ratingMin: '4',
      sort: 'rating',
      type: 'album',
      limit: '10',
      offset: '0',
    },
    user: { id: 'user-1' },
  };
  const res = createResponse();
  const { next, calls } = createNext();

  await releaseController.getReleases(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['cache-control'], 'private, no-store');
  assert.equal(res.body.data.length, 1);
  assert.equal(res.body.data[0].id, 'release-1');
  assert.equal(res.body.data[0].averageRating, 4.25);
  assert.equal(res.body.data[0].ratingCount, 16);
  assert.equal(res.body.data[0].isLiked, true);
  assert.deepEqual(res.body.pagination, { page: 1, limit: 10, total: 5, totalPages: 1 });
  assert.deepEqual(res.body.filters, {
    query: null,
    genre: 'hip hop',
    yearFrom: 2020,
    yearTo: 2029,
    ratingMin: 4,
    ratingMax: null,
    sort: 'rating',
    type: 'ALBUM',
  });
  assert.ok(capturedQuery.values.includes('%hip hop%'));
  assert.ok(capturedQuery.values.includes('ALBUM'));
  assert.ok(capturedQuery.values.includes(4));
  assert.ok(capturedQuery.strings.join(' ').includes('LEFT JOIN LATERAL'));
  assert.ok(capturedQuery.strings.join(' ').includes('ROW_NUMBER() OVER'));
});

test('getReleaseCatalog coalesces identical in-flight catalog queries', async () => {
  const prismaMock = prisma as any;
  let queryCount = 0;
  prismaMock.$queryRaw = async () => {
    queryCount += 1;
    return [{ items: [], total: 0 }];
  };
  const filters = {
    sort: 'name' as const,
    limit: 24,
    offset: 0,
  };

  const [first, second] = await Promise.all([
    getReleaseCatalog(filters),
    getReleaseCatalog(filters),
  ]);

  assert.equal(queryCount, 1);
  assert.deepEqual(first, { items: [], total: 0 });
  assert.deepEqual(second, first);
});

test.beforeEach(() => {
  resetPrismaMocks();
});

test('resolveRuntimeDatabaseUrl routes Neon application traffic through the pooler', () => {
  const resolved = resolveRuntimeDatabaseUrl({
    DATABASE_URL: 'postgresql://user:password@ep-example.us-east-1.aws.neon.tech/neondb?sslmode=require',
  });

  assert.ok(resolved);
  const parsed = new URL(resolved);
  assert.equal(parsed.hostname, 'ep-example-pooler.us-east-1.aws.neon.tech');
  assert.equal(parsed.searchParams.get('pgbouncer'), 'true');
  assert.equal(parsed.searchParams.get('sslmode'), 'require');
});

test('TtlCache coalesces concurrent cache misses', async () => {
  const cache = new TtlCache<number>();
  let loads = 0;
  const loader = async () => {
    loads += 1;
    return 42;
  };

  const [first, second] = await Promise.all([
    cache.getOrSet('answer', 1_000, loader),
    cache.getOrSet('answer', 1_000, loader),
  ]);

  assert.equal(first, 42);
  assert.equal(second, 42);
  assert.equal(loads, 1);
});

test('getReleaseById returns normalized release details with artist and track credits', async () => {
  const prismaMock = prisma as any;
  const release = createReleaseFixture({
    tracks: [createTrackFixture()],
    _count: { ratings: 12, reviews: 4 },
  });

  prismaMock.release.findUnique = async () => release;
  prismaMock.$queryRaw = async (query: any) => {
    const sql = query.strings?.join('') || '';
    if (sql.includes('generate_series')) {
      return createReleaseStatsRows();
    }
    return [{
      releaseId: null,
      averageRating: null,
      ratingCount: null,
      weightedScore: null,
      minimumRatings: 3,
    }];
  };
  prismaMock.rating.findUnique = async () => ({ id: 'rating-1', value: 5 });
  prismaMock.releaseLike.findUnique = async () => ({ id: 'release-like-1' });

  const req: any = { params: { id: 'release-1' }, user: { id: 'user-1' } };
  const res = createResponse();
  const { next, calls } = createNext();

  await releaseController.getReleaseById(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.id, 'release-1');
  assert.equal(res.body.data.artistCredits.length, 2);
  assert.equal(res.body.data.artistCredits[1].artist.name, 'Night Static');
  assert.equal(res.body.data.tracks.length, 1);
  assert.equal(res.body.data.tracks[0].artistCredits[0].artist.name, 'Signal Bloom');
  assert.equal(res.body.data.averageRating, 4.6);
  assert.equal(res.body.data.ratingCount, 12);
  assert.deepEqual(res.body.data.userRating, { id: 'rating-1', value: 5 });
  assert.equal(res.body.data.isLiked, true);
  assert.deepEqual(res.body.data.counts, { ratings: 12, reviews: 4, logs: 7, listeners: 5, likes: 9, lists: 0 });
  assert.equal(res.body.data.stats.memberRatingsThisWeek, 3);
  assert.equal(res.body.data.stats.ratingHistogram.length, 10);
  assert.equal(res.body.data.ratingBreakdown.histogram[9].count, 8);
});

test('getReleaseStats returns and coalesces the cached aggregate response', async () => {
  const prismaMock = prisma as any;
  let aggregateQueries = 0;
  prismaMock.release.findFirst = async () => ({ id: 'release-1' });
  prismaMock.$queryRaw = async (query: any) => {
    const sql = query.strings?.join('') || '';
    assert.match(sql, /generate_series/);
    assert.match(sql, /diary_entries/);
    assert.match(sql, /reviews/);
    assert.match(sql, /release_likes/);
    assert.match(sql, /"updatedAt"/);
    aggregateQueries += 1;
    return createReleaseStatsRows();
  };

  const req: any = { params: { id: 'release-1' } };
  const first = createResponse();
  const second = createResponse();
  const firstNext = createNext();
  const secondNext = createNext();

  await Promise.all([
    releaseController.getReleaseStats(req, first as any, firstNext.next as any),
    releaseController.getReleaseStats(req, second as any, secondNext.next as any),
  ]);

  assert.equal(firstNext.calls.length, 0);
  assert.equal(secondNext.calls.length, 0);
  assert.equal(aggregateQueries, 1);
  assert.equal(first.headers['cache-control'], 'public, max-age=15, stale-while-revalidate=45');
  assert.deepEqual(first.body.data, second.body.data);
  assert.equal(first.body.data.totalLogs, 7);
  assert.equal(first.body.data.totalListeners, 5);
  assert.equal(first.body.data.totalRatings, 12);
  assert.equal(first.body.data.averageRating, 4.6);
  assert.equal(first.body.data.totalReviews, 4);
  assert.equal(first.body.data.totalLikes, 9);
  assert.equal(first.body.data.memberRatingsThisWeek, 3);
});

test('getReviewById returns normalized review payload with liked state', async () => {
  const prismaMock = prisma as any;
  prismaMock.review.findUnique = async () => createReviewFixture();
  prismaMock.reviewLike.findUnique = async () => ({ id: 'like-1' });

  const req: any = { params: { id: 'review-1' }, user: { id: 'user-1' } };
  const res = createResponse();
  const { next, calls } = createNext();

  await reviewController.getReviewById(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.id, 'review-1');
  assert.equal(res.body.data.isLiked, true);
  assert.equal(res.body.data.likesCount, 3);
  assert.equal(res.body.data.diaryEntryId, 'diary-1');
  assert.equal(res.body.data.release.artistCredits[0].artist.name, 'Signal Bloom');
});

test('getUserReviews applies liked flags while preserving normalized release summaries', async () => {
  const prismaMock = prisma as any;
  prismaMock.review.findMany = async () => [createReviewFixture({ id: 'review-1' })];
  prismaMock.reviewLike.findMany = async () => [{ reviewId: 'review-1' }];
  prismaMock.review.count = async () => 1;

  const req: any = {
    params: { id: 'user-2' },
    query: { limit: '10', offset: '0' },
    user: { id: 'user-1' },
  };
  const res = createResponse();
  const { next, calls } = createNext();

  await userController.getUserReviews(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.length, 1);
  assert.equal(res.body.data[0].isLiked, true);
  assert.equal(res.body.data[0].release.artistCredits.length, 2);
  assert.equal(res.body.pagination.total, 1);
  assert.equal(res.body.pagination.totalPages, 1);
});

test('createDiaryEntry creates a linked review and returns normalized nested payloads', async () => {
  const prismaMock = prisma as any;
  prismaMock.$transaction = async (callback: (tx: any) => Promise<any>) => callback({
    release: {
      findUnique: async ({ where }: any) => where.id === 'release-1' ? { id: 'release-1' } : null,
    },
    review: {
      findUnique: async () => null,
      create: async () => ({ id: 'review-1' }),
    },
    wantToHear: {
      deleteMany: async () => ({ count: 1 }),
    },
    diaryEntry: {
      create: async () => ({ id: 'diary-1' }),
      findUnique: async () => ({
        id: 'diary-1',
        listenedAt: new Date('2024-03-10T00:00:00.000Z'),
        notes: 'Late-night replay',
        release: createReleaseFixture(),
        review: createReviewFixture(),
      }),
    },
  });

  const req: any = {
    body: {
      releaseId: 'release-1',
      listenedAt: '2024-03-10T00:00:00.000Z',
      notes: 'Late-night replay',
      createReview: true,
      reviewContent: 'This record grows more detailed every time I revisit it.',
    },
    user: { id: 'user-1' },
  };
  const res = createResponse();
  const { next, calls } = createNext();

  await diaryController.createDiaryEntry(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.data.id, 'diary-1');
  assert.equal(res.body.data.release.artistCredits[1].artist.name, 'Night Static');
  assert.equal(res.body.data.review.id, 'review-1');
  assert.equal(res.body.data.review.diaryEntryId, 'diary-1');
  assert.equal(res.body.data.review.release.id, 'release-1');
});


test('getTopReleases returns ranked normalized release summaries with total chart size', async () => {
  const prismaMock = prisma as any;
  prismaMock.$queryRaw = async () => [
    { releaseId: 'release-1', averageRating: 4.8, ratingCount: 10, weightedScore: 4.2, minimumRatings: 3 },
    { releaseId: 'release-2', averageRating: 4.7, ratingCount: 8, weightedScore: 4.0462, minimumRatings: 3 },
  ];
  prismaMock.release.findMany = async ({ where }: any) =>
    where.id.in.map((id: string) =>
      createReleaseFixture({
        id,
        title: id === 'release-1' ? 'Midnight Signals' : 'Harbor Lights',
        musicBrainzId: `mb-${id}`,
      }),
    );

  const req: any = { query: { limit: '1', offset: '0', type: 'album' } };
  const res = createResponse();
  const { next, calls } = createNext();

  await chartController.getTopReleases(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.total, 2);
  assert.equal(res.body.data.type, 'ALBUM');
  assert.equal(res.body.data.items.length, 1);
  assert.equal(res.body.data.items[0].rank, 1);
  assert.equal(res.body.data.items[0].averageRating, 4.8);
  assert.equal(res.body.data.minimumRatings, 3);
  assert.equal(typeof res.body.data.items[0].weightedScore, 'number');
  assert.equal(res.body.data.items[0].release.artistCredits.length, 2);
});

test('getTopReleases uses an adaptive eligibility floor and Bayesian ranking', async () => {
  const prismaMock = prisma as any;
  prismaMock.$queryRaw = async () => [
    { releaseId: 'release-consensus', averageRating: 4.8, ratingCount: 100, weightedScore: 4.7273, minimumRatings: 10 },
    { releaseId: 'release-perfect', averageRating: 5, ratingCount: 10, weightedScore: 4.5, minimumRatings: 10 },
  ];
  prismaMock.release.findMany = async ({ where }: any) =>
    where.id.in.map((id: string) => createReleaseFixture({ id, title: id, musicBrainzId: `mb-${id}` }));

  const req: any = { query: { limit: '10', offset: '0' } };
  const res = createResponse();
  const { next, calls } = createNext();

  await chartController.getTopReleases(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.body.data.minimumRatings, 10);
  assert.equal(res.body.data.items[0].release.id, 'release-consensus');
  assert.equal(res.body.data.items[0].weightedScore, 4.7273);
});

test('getPopularReleases applies the exact weekly 3/2/4/1 activity weights', async () => {
  const prismaMock = prisma as any;
  const recent = new Date(Date.now() - 60 * 60 * 1000);
  let capturedQuery: any = null;
  prismaMock.$queryRaw = async (query: any) => {
    capturedQuery = query;
    return [
      {
        releaseId: 'release-1',
        popularityScore: 19,
        logsThisWeek: 2,
        ratingsThisWeek: 2,
        reviewsThisWeek: 2,
        likesThisWeek: 1,
        activityCount: 7,
        uniqueUsers: 4,
        lastActivityAt: recent,
        total: 2,
      },
      {
        releaseId: 'release-2',
        popularityScore: 6,
        logsThisWeek: 0,
        ratingsThisWeek: 1,
        reviewsThisWeek: 1,
        likesThisWeek: 0,
        activityCount: 2,
        uniqueUsers: 2,
        lastActivityAt: recent,
        total: 2,
      },
    ];
  };
  prismaMock.rating.groupBy = async () => [
    { releaseId: 'release-1', _avg: { value: 4.7 }, _count: { value: 4 } },
    { releaseId: 'release-2', _avg: { value: 4.3 }, _count: { value: 8 } },
  ];
  prismaMock.release.findMany = async ({ where }: any) =>
    where.id.in.map((id: string) => createReleaseFixture({ id, title: id, musicBrainzId: `mb-${id}` }));

  const req: any = { query: { limit: '10', offset: '0' } };
  const res = createResponse();
  const { next, calls } = createNext();

  await chartController.getPopularReleases(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.body.data.total, 2);
  assert.equal(res.body.data.items[0].release.id, 'release-1');
  assert.equal(res.body.data.items[0].popularityScore, 19);
  assert.equal(res.body.data.items[0].logsThisWeek, 2);
  assert.equal(res.body.data.items[0].ratingsThisWeek, 2);
  assert.equal(res.body.data.items[0].reviewsThisWeek, 2);
  assert.equal(res.body.data.items[0].likesThisWeek, 1);
  assert.equal(res.body.data.items[0].activityCount, 7);
  assert.equal(res.body.data.items[0].uniqueUsers, 4);
  assert.equal(res.body.data.items[0].ratingCount, 4);
  const sql = capturedQuery.strings.join('');
  assert.match(sql, /diary_entries/);
  assert.match(sql, /ratings/);
  assert.match(sql, /reviews/);
  assert.match(sql, /release_likes/);
  assert.doesNotMatch(sql, /list_items/);
  assert.doesNotMatch(sql, /want_to_hear/);
  assert.ok(capturedQuery.values.includes(4));
  assert.ok(capturedQuery.values.includes(3));
  assert.ok(capturedQuery.values.includes(2));
  assert.ok(capturedQuery.values.includes(1));
});

test('getHome returns the public homepage sections through one lean response', async () => {
  const prismaMock = prisma as any;
  const recent = new Date();
  prismaMock.$queryRaw = async (query: any) => {
    const sql = query.strings?.join('') || '';
    if (sql.includes('weekly_activity')) {
      return [{
        releaseId: 'release-1',
        popularityScore: 8,
        logsThisWeek: 0,
        ratingsThisWeek: 0,
        reviewsThisWeek: 2,
        likesThisWeek: 0,
        activityCount: 2,
        uniqueUsers: 1,
        lastActivityAt: recent,
        total: 1,
      }];
    }

    return [{
      releaseId: null,
      averageRating: null,
      ratingCount: null,
      weightedScore: null,
      minimumRatings: 3,
    }];
  };
  prismaMock.release.findMany = async ({ where }: any) =>
    where.id.in.map((id: string) => createReleaseFixture({ id, _count: { ratings: 4, reviews: 1 } }));
  prismaMock.rating.groupBy = async () => [
    { releaseId: 'release-1', _avg: { value: 4.5 }, _count: { value: 4 } },
  ];
  prismaMock.review.findMany = async () => [createReviewFixture({ createdAt: recent })];

  const req: any = {};
  const res = createResponse() as any;
  res.setHeader = () => res;
  const { next, calls } = createNext();

  await homeController.getHome(req, res, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.body.data.trending.items[0].release.id, 'release-1');
  assert.equal(res.body.data.recentReviews.length, 1);
  assert.equal('description' in res.body.data.trending.items[0].release, false);
  assert.equal(res.body.data.albums.minimumRatings, 3);
});

test('getDashboard enriches recentByFriends and popularReviews with ratings, likes, relisten, and review flags', async () => {
  const prismaMock = prisma as any;
  const recent = new Date();
  prismaMock.$queryRaw = async () => [{
    releaseId: 'release-1',
    popularityScore: 8,
    logsThisWeek: 1,
    ratingsThisWeek: 1,
    reviewsThisWeek: 1,
    likesThisWeek: 1,
    activityCount: 4,
    uniqueUsers: 1,
    lastActivityAt: recent,
    total: 1,
  }];
  prismaMock.release.findMany = async ({ where }: any) =>
    where.id.in.map((id: string) => createReleaseFixture({ id }));
  prismaMock.rating.groupBy = async () => [
    { releaseId: 'release-1', _avg: { value: 4.5 }, _count: { value: 1 } },
  ];
  prismaMock.review.findMany = async () => [createReviewFixture({ createdAt: recent })];
  prismaMock.diaryEntry.findMany = async () => [
    {
      id: 'diary-1',
      userId: 'friend-1',
      releaseId: 'release-1',
      listenedAt: recent,
      rating: null,
      relisten: true,
      notes: 'Late night spin',
      user: {
        id: 'friend-1',
        username: 'friendone',
        displayName: 'Friend One',
        avatarUrl: null,
        createdAt: recent,
      },
      release: createReleaseFixture({ id: 'release-1' }),
      review: { id: 'review-friend-1' },
    },
  ];
  prismaMock.rating.findMany = async () => [
    { id: 'rat-1', value: 4.5, userId: 'friend-1', releaseId: 'release-1' },
    { id: 'rat-2', value: 4.0, userId: 'user-2', releaseId: 'release-1' },
  ];
  prismaMock.releaseLike.findMany = async () => [
    { userId: 'friend-1', releaseId: 'release-1' },
  ];

  const req: any = { user: { id: 'viewer-1' } };
  const res = createResponse() as any;
  res.setHeader = () => res;
  const { next, calls } = createNext();

  await homeController.getDashboard(req, res, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.body.data.recentByFriends.length, 1);
  assert.equal(res.body.data.recentByFriends[0].ratingValue, 4.5);
  assert.equal(res.body.data.recentByFriends[0].isLiked, true);
  assert.equal(res.body.data.recentByFriends[0].relisten, true);
  assert.equal(res.body.data.recentByFriends[0].hasReview, true);
  assert.equal(res.body.data.popularReviews[0].rating.value, 4.0);
  assert.equal(res.body.data.popularReviews[0].reviewerLikedRelease, false);
});

test('getDiscoverLists ranks weekly public lists by recent outside engagement', async () => {
  const prismaMock = prisma as any;
  const recent = new Date(Date.now() - 60 * 60 * 1000);
  prismaMock.listLike.findMany = async () => [
    { listId: 'list-large', userId: 'user-1', createdAt: recent, list: { userId: 'owner-large' } },
    { listId: 'list-loved', userId: 'user-2', createdAt: recent, list: { userId: 'owner-loved' } },
    { listId: 'list-small', userId: 'user-3', createdAt: recent, list: { userId: 'owner-small' } },
  ];
  prismaMock.listComment.findMany = async () => [
    { listId: 'list-loved', userId: 'user-4', createdAt: recent, list: { userId: 'owner-loved' } },
    { listId: 'list-loved', userId: 'owner-loved', createdAt: recent, list: { userId: 'owner-loved' } },
    { listId: 'list-small', userId: 'user-5', createdAt: recent, list: { userId: 'owner-small' } },
  ];

  prismaMock.list.findMany = async (args: any) => {
    if (args.select) {
      return [
        { id: 'list-large', title: 'Large but quiet', _count: { items: 50 } },
        { id: 'list-loved', title: 'Small and discussed', _count: { items: 3 } },
        { id: 'list-small', title: 'Too short', _count: { items: 2 } },
      ];
    }

    return args.where.id.in.map((id: string) => ({
      id,
      title: id === 'list-loved' ? 'Small and discussed' : 'Large but quiet',
      description: null,
      category: 'MIXED',
      isPublic: true,
      createdAt: recent,
      updatedAt: recent,
      user: { id: `owner-${id}`, username: `owner-${id}`, displayName: null, avatarUrl: null },
      items: [],
      _count: { items: id === 'list-loved' ? 3 : 50, likes: 1 },
    }));
  };

  const req: any = { query: { limit: '10', offset: '0', sort: 'weekly' } };
  const res = createResponse();
  const { next, calls } = createNext();

  await listController.getDiscoverLists(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.body.pagination.total, 2);
  assert.equal(res.body.data[0].id, 'list-loved');
  assert.equal(res.body.data[1].id, 'list-large');
});

test('getPopularLists applies likes + comments times two + recent activity bonus', async () => {
  const prismaMock = prisma as any;
  let capturedQuery: any = null;
  prismaMock.$queryRaw = async (query: any) => {
    capturedQuery = query;
    return [{
      items: [{
        listId: 'list-1',
        likesCount: 7,
        commentsCount: 3,
        recentActivityBonus: 4,
        popularityScore: 17,
      }],
      total: 3,
    }];
  };
  prismaMock.list.findMany = async () => [createListFixture()];
  prismaMock.listLike.findMany = async () => [{ listId: 'list-1' }];

  const req: any = {
    query: { sort: 'popular', limit: '1', offset: '1' },
    user: { id: 'user-1' },
  };
  const res = createResponse();
  const { next, calls } = createNext();

  await listController.getPopularLists(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.headers['cache-control'], 'private, no-store');
  assert.equal(res.body.sort, 'popular');
  assert.deepEqual(res.body.pagination, { page: 2, limit: 1, total: 3, totalPages: 3 });
  assert.equal(res.body.data[0].likesCount, 7);
  assert.equal(res.body.data[0].commentsCount, 3);
  assert.equal(res.body.data[0].recentActivityBonus, 4);
  assert.equal(res.body.data[0].popularityScore, 17);
  assert.equal(res.body.data[0].isLiked, true);
  const sql = capturedQuery.strings.join('');
  assert.match(sql, /list_likes/);
  assert.match(sql, /list_comments/);
  assert.match(sql, /"commentsCount".*\* 2/s);
  assert.match(sql, /"recentComments".*\* 2/s);
  assert.match(sql, /"popularityScore" DESC/);
  assert.ok(capturedQuery.values.some((value: unknown) => value instanceof Date));
  assert.ok(capturedQuery.values.includes(1));
});

test('getRankedLists recent and network modes use chronological and follow-scoped queries', async () => {
  const prismaMock = prisma as any;
  const queries: any[] = [];
  prismaMock.$queryRaw = async (query: any) => {
    queries.push(query);
    return [{ items: [], total: 0 }];
  };

  await getRankedLists('recent', undefined, 12, 0);
  await getRankedLists('network', 'user-1', 12, 0);

  assert.equal(queries.length, 2);
  const recentSql = queries[0].strings.join('');
  const networkSql = queries[1].strings.join('');
  assert.match(recentSql, /ORDER BY candidates\."createdAt" DESC/);
  assert.doesNotMatch(recentSql, /user_follows/);
  assert.match(networkSql, /user_follows/);
  assert.match(networkSql, /"followerId"/);
  assert.match(networkSql, /"followingId" = list\."userId"/);
  assert.ok(queries[1].values.includes('user-1'));
});

test('getPopularLists requires authentication for Your network', async () => {
  const req: any = { query: { sort: 'network', limit: '12', offset: '0' } };
  const res = createResponse();
  const { next, calls } = createNext();

  await listController.getPopularLists(req, res as any, next as any);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].statusCode, 401);
  assert.equal(calls[0].message, 'Sign in to browse lists from your network');
  assert.equal(res.body, undefined);
});

test('getRankedLists coalesces identical popular ranking requests', async () => {
  const prismaMock = prisma as any;
  let queryCount = 0;
  prismaMock.$queryRaw = async () => {
    queryCount += 1;
    return [{ items: [], total: 0 }];
  };

  const [first, second] = await Promise.all([
    getRankedLists('popular', undefined, 12, 0),
    getRankedLists('popular', undefined, 12, 0),
  ]);

  assert.equal(queryCount, 1);
  assert.deepEqual(first, { items: [], total: 0 });
  assert.deepEqual(second, first);
});

test('getUserLists enforces public-only filtering for other viewers', async () => {
  const prismaMock = prisma as any;
  let whereSeen: any = null;
  prismaMock.list.findMany = async (args: any) => {
    whereSeen = args.where;
    return [
      {
        id: 'list-1',
        title: 'Public Picks',
        description: null,
        category: 'MIXED',
        isPublic: true,
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedAt: new Date('2024-01-02T00:00:00.000Z'),
        userId: 'user-2',
        user: { id: 'user-2', username: 'listener', displayName: 'Daily Listener' },
        _count: { items: 3 },
      },
    ];
  };
  prismaMock.list.count = async () => 1;

  const req: any = { params: { userId: 'user-2' }, query: { limit: '10', offset: '0' }, user: { id: 'user-1' } };
  const res = createResponse();
  const { next, calls } = createNext();

  await listController.getUserLists(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.deepEqual(whereSeen, { userId: 'user-2', isPublic: true });
  assert.equal(res.body.data[0].itemsCount, 3);
  assert.equal(res.body.pagination.total, 1);
});

test('getListById returns normalized list item release summaries', async () => {
  const prismaMock = prisma as any;
  prismaMock.list.findUnique = async () => ({
    id: 'list-1',
    title: 'Essential Night Drives',
    description: null,
    category: 'MIXED',
    isPublic: true,
    userId: 'user-2',
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-02T00:00:00.000Z'),
    user: { id: 'user-2', username: 'listener', displayName: 'Daily Listener', avatarUrl: null, commentPermission: 'FOLLOWING' },
    _count: {
      likes: 0,
    },
    comments: [],
    items: [
      {
        id: 'item-1',
        listId: 'list-1',
        releaseId: 'release-1',
        position: 1,
        notes: null,
        release: createReleaseFixture(),
      },
    ],
  });
  prismaMock.listLike.findUnique = async () => null;
  prismaMock.releaseListen.findMany = async () => [{ releaseId: 'release-1' }];
  prismaMock.diaryEntry.findMany = async () => [];

  const req: any = { params: { id: 'list-1' }, user: { id: 'user-1' } };
  const res = createResponse();
  const { next, calls } = createNext();

  await listController.getListById(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.body.data.itemsCount, 1);
  assert.equal(res.body.data.items[0].release.artistCredits.length, 2);
  assert.equal(res.body.data.items[0].release.artist.name, 'Signal Bloom');
  assert.deepEqual(res.body.data.viewerListenedIds, ['release-1']);
});

test('globalSearch returns normalized release and track results', async () => {
  const prismaMock = prisma as any;
  prismaMock.artist.findMany = async () => [];
  prismaMock.artist.count = async () => 0;
  prismaMock.release.findMany = async () => [createReleaseFixture()];
  prismaMock.release.count = async () => 1;
  prismaMock.track.findMany = async () => [createTrackFixture()];
  prismaMock.track.count = async () => 1;

  const req: any = { query: { q: 'signal', type: 'all', limit: '10', offset: '0' } };
  const res = createResponse();
  const { next, calls } = createNext();

  await searchController.globalSearch(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.releases[0].artistCredits.length, 2);
  assert.equal(res.body.data.tracks[0].artistCredits[0].artist.name, 'Signal Bloom');
  assert.equal(res.body.data.tracks[0].release.id, 'release-1');
});


test('getArtistById returns normalized collaborative releases with counts', async () => {
  const prismaMock = prisma as any;
  prismaMock.artist.findUnique = async ({ where }: any) => {
    if (where.id === 'artist-main') {
      return {
        id: 'artist-main',
        musicBrainzId: 'mb-artist-main',
        name: 'Signal Bloom',
        type: 'INDIVIDUAL',
        disambiguation: null,
        bio: null,
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedAt: new Date('2024-01-02T00:00:00.000Z'),
      };
    }
    return null;
  };
  prismaMock.release.findMany = async () => [
    createReleaseFixture({
      tracks: [createTrackFixture()],
      _count: { ratings: 7, reviews: 2 },
    }),
  ];
  prismaMock.release.count = async () => 1;
  prismaMock.rating.groupBy = async () => [
    { releaseId: 'release-1', _avg: { value: 4.4 }, _count: { value: 7 } },
  ];

  const req: any = { params: { id: 'artist-main' } };
  const res = createResponse();
  const { next, calls } = createNext();

  await artistController.getArtistById(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.name, 'Signal Bloom');
  assert.equal(res.body.data.releaseCount, 1);
  assert.equal(res.body.data.releases.length, 1);
  assert.equal(res.body.data.releases[0].artistCredits.length, 2);
  assert.equal(res.body.data.releases[0].tracks[0].artistCredits[0].artist.name, 'Signal Bloom');
  assert.equal(res.body.data.releases[0].averageRating, 4.4);
  assert.deepEqual(res.body.data.releases[0].counts, { ratings: 7, reviews: 2, logs: 0, likes: 0, lists: 0 });
});

test('getArtistReleases returns paginated normalized release details', async () => {
  const prismaMock = prisma as any;
  prismaMock.artist.findUnique = async () => ({ id: 'artist-main' });
  prismaMock.release.findMany = async () => [
    createReleaseFixture({
      id: 'release-2',
      title: 'Harbor Lights',
      tracks: [],
      _count: { ratings: 3, reviews: 1 },
    }),
  ];
  prismaMock.release.count = async () => 1;
  prismaMock.rating.groupBy = async () => [
    { releaseId: 'release-2', _avg: { value: 4.0 }, _count: { value: 3 } },
  ];

  const req: any = { params: { id: 'artist-main' }, query: { limit: '20', offset: '0' } };
  const res = createResponse();
  const { next, calls } = createNext();

  await artistController.getArtistReleases(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.body.data.length, 1);
  assert.equal(res.body.data[0].id, 'release-2');
  assert.equal(res.body.data[0].artistCredits[1].artist.name, 'Night Static');
  assert.equal(res.body.pagination.total, 1);
});

test('getUserRatings returns normalized release summaries for each rating', async () => {
  const prismaMock = prisma as any;
  prismaMock.rating.findMany = async () => [
    {
      id: 'rating-1',
      value: 5,
      createdAt: new Date('2024-02-01T00:00:00.000Z'),
      updatedAt: new Date('2024-02-02T00:00:00.000Z'),
      userId: 'user-1',
      releaseId: 'release-1',
      release: createReleaseFixture({ averageRating: 4.6, ratingCount: 12 }),
    },
  ];
  prismaMock.rating.count = async () => 1;

  const req: any = { user: { id: 'user-1' }, query: { limit: '20', offset: '0' } };
  const res = createResponse();
  const { next, calls } = createNext();

  await ratingController.getUserRatings(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.length, 1);
  assert.equal(res.body.data[0].value, 5);
  assert.equal(res.body.data[0].release.artistCredits.length, 2);
  assert.equal(res.body.data[0].release.artist.name, 'Signal Bloom');
  assert.equal(res.body.pagination.total, 1);
});


test('getRecentReviews returns normalized community review feed with liked state', async () => {
  const prismaMock = prisma as any;
  prismaMock.review.findMany = async () => [createReviewFixture({ id: 'review-1' })];
  prismaMock.reviewLike.findMany = async () => [{ reviewId: 'review-1' }];
  prismaMock.review.count = async () => 1;

  const req: any = {
    query: { limit: '12', offset: '0' },
    user: { id: 'user-1' },
  };
  const res = createResponse();
  const { next, calls } = createNext();

  await reviewController.getRecentReviews(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.length, 1);
  assert.equal(res.body.data[0].isLiked, true);
  assert.equal(res.body.data[0].release.artistCredits[0].artist.name, 'Signal Bloom');
  assert.equal(res.body.pagination.total, 1);
});

test('getRecentDiaryEntries returns normalized community diary feed', async () => {
  const prismaMock = prisma as any;
  prismaMock.diaryEntry.findMany = async () => [{
    id: 'diary-1',
    userId: 'user-1',
    releaseId: 'release-1',
    listenedAt: new Date('2024-03-10T00:00:00.000Z'),
    notes: 'Late-night replay',
    release: createReleaseFixture(),
    review: createReviewFixture(),
  }];
  prismaMock.rating.findMany = async () => [{
    id: 'rating-1',
    value: 4.5,
    createdAt: new Date('2024-03-10T00:00:00.000Z'),
    updatedAt: new Date('2024-03-10T00:00:00.000Z'),
    userId: 'user-1',
    releaseId: 'release-1',
  }];
  prismaMock.diaryEntry.count = async () => 1;

  const req: any = {
    query: { limit: '12', offset: '0' },
    user: { id: 'user-1' },
  };
  const res = createResponse();
  const { next, calls } = createNext();

  await diaryController.getRecentDiaryEntries(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.length, 1);
  assert.equal(res.body.data[0].release.artistCredits[1].artist.name, 'Night Static');
  assert.equal(res.body.data[0].review.diaryEntryId, 'diary-1');
  assert.equal(res.body.data[0].rating.value, 4.5);
  assert.equal(res.body.pagination.total, 1);
});

test('getUserDiaryByCursor groups entries by month with rating, review, and a stable cursor', async () => {
  const prismaMock = prisma as any;
  let capturedFindMany: any = null;
  let capturedRatingQuery: any = null;
  const entries = [
    {
      id: 'diary-3',
      userId: 'user-1',
      releaseId: 'release-1',
      listenedAt: new Date('2026-08-20T12:00:00.000Z'),
      notes: null,
      release: createReleaseFixture({ id: 'release-1' }),
      review: {
        id: 'review-1',
        content: 'Still opening up on repeat listens.',
        createdAt: new Date('2026-08-20T12:00:00.000Z'),
        updatedAt: new Date('2026-08-20T12:00:00.000Z'),
        diaryEntryId: 'diary-3',
      },
    },
    {
      id: 'diary-2',
      userId: 'user-1',
      releaseId: 'release-2',
      listenedAt: new Date('2026-08-10T12:00:00.000Z'),
      notes: 'Headphones after midnight.',
      release: createReleaseFixture({ id: 'release-2', title: 'After Midnight' }),
      review: null,
    },
    {
      id: 'diary-1',
      userId: 'user-1',
      releaseId: 'release-3',
      listenedAt: new Date('2026-07-31T12:00:00.000Z'),
      notes: null,
      release: createReleaseFixture({ id: 'release-3', title: 'July Static' }),
      review: null,
    },
  ];
  prismaMock.diaryEntry.findMany = async (args: any) => {
    capturedFindMany = args;
    return entries;
  };
  prismaMock.rating.findMany = async (args: any) => {
    capturedRatingQuery = args;
    return [{
      id: 'rating-1',
      value: 5,
      createdAt: new Date('2026-08-20T12:00:00.000Z'),
      updatedAt: new Date('2026-08-20T12:00:00.000Z'),
      userId: 'user-1',
      releaseId: 'release-1',
    }];
  };

  const req: any = { params: { userId: 'user-1' }, query: { limit: '2' } };
  const res = createResponse();
  const { next, calls } = createNext();

  await diaryController.getUserDiaryByCursor(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['cache-control'], 'public, max-age=15, stale-while-revalidate=30');
  assert.equal(res.body.data.length, 1);
  assert.equal(res.body.data[0].month, 'August 2026');
  assert.equal(res.body.data[0].entries.length, 2);
  assert.equal(res.body.data[0].entries[0].rating.value, 5);
  assert.equal(res.body.data[0].entries[0].review.id, 'review-1');
  assert.equal(res.body.data[0].entries[1].rating, null);
  assert.equal(res.body.pagination.limit, 2);
  assert.equal(res.body.pagination.hasMore, true);
  assert.ok(res.body.pagination.nextCursor);
  assert.deepEqual(capturedFindMany.orderBy, [{ listenedAt: 'desc' }, { id: 'desc' }]);
  assert.equal(capturedFindMany.take, 3);
  assert.deepEqual(capturedFindMany.where, { userId: 'user-1' });
  assert.equal(capturedRatingQuery.where.OR.length, 2);

  const decodedCursor = JSON.parse(
    Buffer.from(res.body.pagination.nextCursor, 'base64url').toString('utf8'),
  );
  assert.deepEqual(decodedCursor, {
    listenedAt: '2026-08-10T12:00:00.000Z',
    id: 'diary-2',
  });

  const nextPage = createResponse();
  const nextPageNext = createNext();
  await diaryController.getUserDiaryByCursor(
    {
      params: { userId: 'user-1' },
      query: { limit: '2', cursor: res.body.pagination.nextCursor },
    } as any,
    nextPage as any,
    nextPageNext.next as any,
  );
  assert.equal(nextPageNext.calls.length, 0);
  assert.deepEqual(capturedFindMany.where.AND, [{
    OR: [
      { listenedAt: { lt: new Date('2026-08-10T12:00:00.000Z') } },
      {
        listenedAt: new Date('2026-08-10T12:00:00.000Z'),
        id: { lt: 'diary-2' },
      },
    ],
  }]);
});

test('getUserDiaryByCursor rejects malformed cursors before querying the database', async () => {
  const req: any = {
    params: { userId: 'user-1' },
    query: { cursor: 'not-a-diary-cursor' },
  };
  const res = createResponse();
  const { next, calls } = createNext();

  await diaryController.getUserDiaryByCursor(req, res as any, next as any);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].statusCode, 400);
  assert.equal(calls[0].message, 'cursor is invalid');
  assert.equal(res.body, undefined);
});


test('getReleaseReviews supports sorting and diary-linked filtering', async () => {
  const prismaMock = prisma as any;
  let capturedFindMany: any = null;
  let capturedCount: any = null;
  prismaMock.release.findUnique = async () => ({ id: 'release-1' });
  prismaMock.review.findMany = async (args: any) => {
    capturedFindMany = args;
    return [createReviewFixture({ id: 'review-1' })];
  };
  prismaMock.review.count = async (args: any) => {
    capturedCount = args;
    return 1;
  };
  prismaMock.reviewLike.findMany = async () => [{ reviewId: 'review-1' }];

  const req: any = {
    params: { id: 'release-1' },
    query: { limit: '10', offset: '0', sort: 'popular', filter: 'diary' },
    user: { id: 'user-1' },
  };
  const res = createResponse();
  const { next, calls } = createNext();

  await releaseController.getReleaseReviews(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.length, 1);
  assert.equal(res.body.data[0].isLiked, true);
  assert.deepEqual(capturedFindMany.where, { releaseId: 'release-1', diaryEntryId: { not: null } });
  assert.deepEqual(capturedCount.where, { releaseId: 'release-1', diaryEntryId: { not: null } });
  assert.deepEqual(capturedFindMany.orderBy, [{ likes: { _count: 'desc' } }, { createdAt: 'desc' }]);
});

test('getActivityFeed returns a cursor-paginated followed activity page', async () => {
  const prismaMock = prisma as any;
  const createdAt = new Date('2024-04-01T12:00:00.000Z');
  let capturedQuery: any = null;

  prismaMock.$queryRaw = async (query: any) => {
    capturedQuery = query;
    return ['activity-3', 'activity-2', 'activity-1'].map((id) => ({
      id,
      type: 'RELEASE_LIKE',
      metadata: null,
      createdAt,
      actorId: 'user-2',
      subjectUserId: null,
      releaseId: 'release-1',
      reviewId: null,
      listId: null,
      artistId: null,
    }));
  };
  prismaMock.user.findMany = async () => [{
    id: 'user-2',
    username: 'listener',
    displayName: 'Daily Listener',
    avatarUrl: null,
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
  }];
  prismaMock.release.findMany = async () => [createReleaseFixture()];

  const req: any = {
    user: { id: 'user-1' },
    query: { limit: '2', filter: 'likes' },
  };
  const res = createResponse();
  const { next, calls } = createNext();

  await activityController.getFeed(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['cache-control'], 'private, no-store');
  assert.equal(res.body.data.length, 2);
  assert.equal(res.body.data[0].id, 'activity-3');
  assert.equal(res.body.data[0].actor.username, 'listener');
  assert.equal(res.body.data[0].release.id, 'release-1');
  assert.deepEqual(res.body.pagination, {
    limit: 2,
    hasMore: true,
    nextCursor: 'activity-2',
  });
  assert.ok(capturedQuery.values.includes('user-1'));
  assert.ok(capturedQuery.values.includes('RELEASE_LIKE'));
  assert.ok(capturedQuery.values.includes('REVIEW_LIKE'));
  assert.ok(capturedQuery.values.includes('LIST_LIKE'));
  assert.ok(capturedQuery.values.includes(3));
});

test('getMyNotifications returns unread list-comment notifications with exact pagination totals', async () => {
  const prismaMock = prisma as any;
  const createdAt = new Date('2024-04-02T12:00:00.000Z');
  let capturedQuery: any = null;

  prismaMock.$queryRaw = async (query: any) => {
    capturedQuery = query;
    return [{
      events: [{
        id: 'list-comment-comment-1',
        type: 'list_comment',
        createdAt,
        actorId: 'user-2',
        releaseId: null,
        reviewId: null,
        listId: 'list-1',
        unread: true,
      }],
      total: 1,
    }];
  };
  prismaMock.user.findMany = async () => [{
    id: 'user-2',
    username: 'listener',
    displayName: 'Daily Listener',
    avatarUrl: null,
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
  }];
  prismaMock.list.findMany = async () => [{ id: 'list-1', title: 'After Midnight' }];

  const req: any = {
    user: { id: 'user-1' },
    query: { limit: '12', offset: '0', filter: 'unread' },
  };
  const res = createResponse();
  const { next, calls } = createNext();

  await userController.getMyNotifications(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.headers['cache-control'], 'private, no-store');
  assert.equal(res.body.data.length, 1);
  assert.equal(res.body.data[0].type, 'list_comment');
  assert.equal(res.body.data[0].text, 'Daily Listener commented on your list After Midnight');
  assert.equal(res.body.data[0].targetUrl, '/lists/list-1');
  assert.equal(res.body.data[0].unread, true);
  assert.equal(res.body.pagination.total, 1);
  assert.equal(res.body.pagination.totalPages, 1);
  assert.match(capturedQuery.strings.join(''), /list_comments/);
  assert.match(capturedQuery.strings.join(''), /read_state\."id" IS NULL/);
  assert.ok(capturedQuery.values.includes(12));
});

test('markNotificationsRead records every current notification source in one statement', async () => {
  const prismaMock = prisma as any;
  let capturedQuery: any = null;
  prismaMock.$executeRaw = async (query: any) => {
    capturedQuery = query;
    return 5;
  };

  const req: any = {
    user: { id: 'user-1' },
    body: { state: 'read' },
  };
  const res = createResponse();
  const { next, calls } = createNext();

  await userController.markNotificationsRead(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.body.success, true);
  const sql = capturedQuery.strings.join('');
  assert.match(sql, /user_follows/);
  assert.match(sql, /review_likes/);
  assert.match(sql, /review_comments/);
  assert.match(sql, /list_likes/);
  assert.match(sql, /list_comments/);
  assert.match(sql, /ON CONFLICT/);
});

test('markListened and unmarkListened toggle listened state and clear wantToHear', async () => {
  const prismaMock = prisma as any;
  let clearedWantToHear = false;
  let deletedListens = false;

  prismaMock.release.findUnique = async () => ({ id: 'release-1' });
  prismaMock.$transaction = async (callback: (tx: any) => Promise<any>) => callback({
    releaseListen: {
      upsert: async () => ({ id: 'listen-1', userId: 'user-1', releaseId: 'release-1' }),
    },
    wantToHear: {
      deleteMany: async () => {
        clearedWantToHear = true;
        return { count: 1 };
      },
    },
  });
  prismaMock.releaseListen.deleteMany = async () => {
    deletedListens = true;
    return { count: 1 };
  };

  const markRes = createResponse();
  const markNext = createNext();
  await releaseController.markListened({ params: { id: 'release-1' }, user: { id: 'user-1' } } as any, markRes as any, markNext.next as any);
  assert.equal(markNext.calls.length, 0);
  assert.equal(markRes.body.data.isListened, true);
  assert.equal(clearedWantToHear, true);

  const unmarkRes = createResponse();
  const unmarkNext = createNext();
  await releaseController.unmarkListened({ params: { id: 'release-1' }, user: { id: 'user-1' } } as any, unmarkRes as any, unmarkNext.next as any);
  assert.equal(unmarkNext.calls.length, 0);
  assert.equal(unmarkRes.body.data.isListened, false);
  assert.equal(deletedListens, true);
});

test('rateRelease auto-marks release as listened and removes it from wantToHear', async () => {
  const prismaMock = prisma as any;
  let listenedUpserted = false;
  let wantToHearCleared = false;

  prismaMock.release.findUnique = async () => ({ id: 'release-1' });
  prismaMock.$transaction = async (callback: (tx: any) => Promise<any>) => callback({
    rating: {
      upsert: async () => ({ id: 'rating-1', value: 4.5, userId: 'user-1', releaseId: 'release-1' }),
    },
    releaseListen: {
      upsert: async () => {
        listenedUpserted = true;
        return { id: 'listen-1' };
      },
    },
    wantToHear: {
      deleteMany: async () => {
        wantToHearCleared = true;
        return { count: 1 };
      },
    },
  });

  const res = createResponse();
  const { next, calls } = createNext();
  await releaseController.rateRelease(
    { params: { id: 'release-1' }, body: { value: 4.5 }, user: { id: 'user-1' } } as any,
    res as any,
    next as any,
  );

  assert.equal(calls.length, 0);
  assert.equal(res.body.data.value, 4.5);
  assert.equal(res.body.isListened, true);
  assert.equal(listenedUpserted, true);
  assert.equal(wantToHearCleared, true);
});

test('createDiaryEntry atomically saves rating snapshot, relisten, spoilers, tags, like, and linked review', async () => {
  const prismaMock = prisma as any;
  let ratingSaved: number | null = null;
  let likedSaved = false;
  let capturedDiaryData: any = null;
  let capturedReviewData: any = null;

  prismaMock.$transaction = async (callback: (tx: any) => Promise<any>) => callback({
    release: {
      findUnique: async () => ({ id: 'release-1' }),
    },
    diaryEntry: {
      create: async ({ data }: any) => {
        capturedDiaryData = data;
        return { id: 'diary-2', ...data };
      },
      findUnique: async () => ({
        id: 'diary-2',
        listenedAt: new Date('2026-11-28T12:00:00.000Z'),
        createdAt: new Date('2026-11-28T12:00:00.000Z'),
        notes: null,
        rating: 4.5,
        relisten: true,
        containsSpoilers: true,
        tags: ['vinyl', 'late night'],
        release: createReleaseFixture(),
        review: createReviewFixture({
          id: 'review-2',
          diaryEntryId: 'diary-2',
          ratingValue: 4.5,
          relisten: true,
          containsSpoilers: true,
          tags: ['vinyl', 'late night'],
        }),
      }),
    },
    releaseListen: {
      upsert: async () => ({ id: 'listen-1' }),
    },
    wantToHear: {
      deleteMany: async () => ({ count: 0 }),
    },
    rating: {
      upsert: async ({ create }: any) => {
        ratingSaved = create.value;
        return { id: 'rating-1', value: create.value };
      },
    },
    releaseLike: {
      upsert: async () => {
        likedSaved = true;
        return { id: 'like-1' };
      },
    },
    review: {
      create: async ({ data }: any) => {
        capturedReviewData = data;
        return { id: 'review-2', ...data };
      },
    },
  });

  const req: any = {
    body: {
      releaseId: 'release-1',
      listenedAt: '2026-11-28T12:00:00.000Z',
      rating: 4.5,
      relisten: true,
      containsSpoilers: true,
      tags: [' #Vinyl ', 'late   night', 'vinyl'],
      isLiked: true,
      createReview: true,
      reviewContent: 'Second spin hit even harder.',
    },
    user: { id: 'user-1' },
  };
  const res = createResponse();
  const { next, calls } = createNext();

  await diaryController.createDiaryEntry(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.statusCode, 201);
  assert.equal(ratingSaved, 4.5);
  assert.equal(likedSaved, true);
  assert.deepEqual(capturedDiaryData.tags, ['vinyl', 'late night']);
  assert.equal(capturedDiaryData.relisten, true);
  assert.equal(capturedReviewData.containsSpoilers, true);
  assert.equal(capturedReviewData.ratingValue, 4.5);
  assert.equal(res.body.data.rating.value, 4.5);
  assert.equal(res.body.data.relisten, true);
  assert.equal(res.body.data.containsSpoilers, true);
  assert.deepEqual(res.body.data.tags, ['vinyl', 'late night']);
});

test('createReview allows multiple reviews per release with relisten, spoiler, and tag metadata', async () => {
  const prismaMock = prisma as any;
  prismaMock.release.findUnique = async () => ({ id: 'release-1' });
  prismaMock.review.create = async ({ data }: any) => createReviewFixture({
    id: 'review-second',
    content: data.content,
    relisten: data.relisten,
    containsSpoilers: data.containsSpoilers,
    tags: data.tags,
  });

  const res = createResponse();
  const { next, calls } = createNext();

  await reviewController.createReview(
    {
      body: {
        releaseId: 'release-1',
        content: 'Revisiting this album in winter.',
        relisten: true,
        containsSpoilers: true,
        tags: 'winter, headphones',
      },
      user: { id: 'user-1' },
    } as any,
    res as any,
    next as any,
  );

  assert.equal(calls.length, 0);
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.data.id, 'review-second');
  assert.equal(res.body.data.relisten, true);
  assert.equal(res.body.data.containsSpoilers, true);
  assert.deepEqual(res.body.data.tags, ['winter', 'headphones']);
});

test('cloneList duplicates a public list with items, ranking, tags, and clonedFromId provenance', async () => {
  const prismaMock = prisma as any;
  let capturedListCreate: any = null;
  let capturedItemsCreate: any = null;

  prismaMock.list.findUnique = async () => ({
    id: 'list-source',
    title: 'Essential 90s Jazz',
    description: 'Late-night standards.',
    category: 'ALBUMS',
    isPublic: true,
    isRanked: true,
    tags: ['jazz', '90s'],
    userId: 'user-2',
    items: [
      { releaseId: 'release-1', position: 1, notes: 'Track 2 stands out.' },
      { releaseId: 'release-2', position: 2, notes: null },
    ],
  });

  prismaMock.$transaction = async (callback: (tx: any) => Promise<any>) => callback({
    list: {
      create: async ({ data }: any) => {
        capturedListCreate = data;
        return { id: 'list-cloned', ...data };
      },
      findUnique: async () => createListFixture({
        id: 'list-cloned',
        title: capturedListCreate.title,
        isPublic: capturedListCreate.isPublic,
        isRanked: capturedListCreate.isRanked,
        tags: capturedListCreate.tags,
        clonedFromId: capturedListCreate.clonedFromId,
        _count: { items: 2, likes: 0 },
      }),
    },
    listItem: {
      createMany: async ({ data }: any) => {
        capturedItemsCreate = data;
        return { count: data.length };
      },
    },
  });

  const res = createResponse();
  const { next, calls } = createNext();
  await listController.cloneList(
    {
      params: { id: 'list-source' },
      body: { title: 'My 90s Jazz Spin', isPublic: true },
      user: { id: 'user-1' },
    } as any,
    res as any,
    next as any,
  );

  assert.equal(calls.length, 0);
  assert.equal(res.statusCode, 201);
  assert.equal(capturedListCreate.clonedFromId, 'list-source');
  assert.equal(capturedListCreate.isRanked, true);
  assert.deepEqual(capturedListCreate.tags, ['jazz', '90s']);
  assert.equal(capturedItemsCreate.length, 2);
  assert.equal(capturedItemsCreate[0].notes, 'Track 2 stands out.');
  assert.equal(res.body.data.clonedFromId, 'list-source');
  assert.equal(res.body.data.isRanked, true);
  assert.deepEqual(res.body.data.tags, ['jazz', '90s']);
});

test('slug helpers normalize titles and reject reserved usernames', () => {
  assert.equal(slugifyText('Kind of Blue (Remastered)'), 'kind-of-blue-remastered');
  assert.equal(buildReleaseSlugBase('Midnight Signals', '2024-03-01T00:00:00.000Z'), 'midnight-signals-2024');
  assert.equal(isReservedUsername('releases'), true);
  assert.equal(isReservedUsername('Explore'), true);
  assert.equal(isReservedUsername('midnight_listener'), false);
});

test('getReleaseById, getArtistById, and getListById resolve canonical slugs', async () => {
  const prismaMock = prisma as any;

  prismaMock.release.findFirst = async ({ where }: any) => {
    if (where.slug === 'midnight-signals-2024') {
      return createReleaseFixture({ slug: 'midnight-signals-2024', tracks: [] });
    }
    return null;
  };
  prismaMock.$queryRaw = async (query: any) => {
    const sql = query.strings?.join('') || '';
    if (sql.includes('generate_series')) {
      return createReleaseStatsRows();
    }
    return [{ releaseId: null, averageRating: null, ratingCount: null, weightedScore: null, minimumRatings: 3 }];
  };

  const releaseRes = createResponse();
  const releaseNext = createNext();
  await releaseController.getReleaseById({ params: { id: 'midnight-signals-2024' } } as any, releaseRes as any, releaseNext.next as any);
  assert.equal(releaseNext.calls.length, 0);
  assert.equal(releaseRes.body.data.id, 'release-1');
  assert.equal(releaseRes.body.data.slug, 'midnight-signals-2024');

  prismaMock.artist.findFirst = async ({ where }: any) => {
    if (where.slug === 'signal-bloom') {
      return {
        id: 'artist-main',
        slug: 'signal-bloom',
        name: 'Signal Bloom',
        type: 'INDIVIDUAL',
        musicBrainzId: 'mb-artist-main',
        spotifyId: 'sp-artist-main',
      };
    }
    return null;
  };
  prismaMock.release.count = async () => 1;
  prismaMock.release.findMany = async () => [createReleaseFixture({ slug: 'midnight-signals-2024', tracks: [] })];

  const artistRes = createResponse();
  const artistNext = createNext();
  await artistController.getArtistById({ params: { id: 'signal-bloom' } } as any, artistRes as any, artistNext.next as any);
  assert.equal(artistNext.calls.length, 0);
  assert.equal(artistRes.body.data.id, 'artist-main');
  assert.equal(artistRes.body.data.slug, 'signal-bloom');

  prismaMock.list.findFirst = async ({ where }: any) => {
    if (where.slug === 'late-night-cuts') {
      return createListFixture({
        id: 'list-1',
        slug: 'late-night-cuts',
        items: [],
        comments: [],
        _count: { likes: 2 },
      });
    }
    return null;
  };

  const listRes = createResponse();
  const listNext = createNext();
  await listController.getListById({ params: { id: 'late-night-cuts' } } as any, listRes as any, listNext.next as any);
  assert.equal(listNext.calls.length, 0);
  assert.equal(listRes.body.data.id, 'list-1');
  assert.equal(listRes.body.data.slug, 'late-night-cuts');
});

test('userController resolves profiles by username and blocks reserved usernames', async () => {
  const prismaMock = prisma as any;

  const availRes = createResponse();
  const availNext = createNext();
  await userController.checkUsernameAvailability({ query: { username: 'releases' } } as any, availRes as any, availNext.next as any);
  assert.equal(availNext.calls.length, 0);
  assert.equal(availRes.body.data.available, false);
  assert.equal(availRes.body.data.valid, false);

  prismaMock.user.findFirst = async ({ where }: any) => {
    if (where.username?.equals === 'midnight_listener') {
      return {
        id: 'user-99',
        username: 'midnight_listener',
        displayName: 'Midnight Listener',
        bio: null,
        avatarUrl: null,
        commentPermission: 'FOLLOWING',
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        _count: { reviews: 1, ratings: 2, diaryEntries: 3, lists: 1, followers: 4, following: 5 },
      };
    }
    return null;
  };
  prismaMock.favorite.findMany = async () => [];
  prismaMock.favoriteArtist.findMany = async () => [];
  prismaMock.releaseLike.count = async () => 0;
  prismaMock.wantToHear.count = async () => 0;
  prismaMock.releaseListen.count = async () => 3;
  prismaMock.rating.groupBy = async () => [
    { value: 4.5, _count: { value: 2 } },
  ];

  const profileRes = createResponse();
  const profileNext = createNext();
  await userController.getUserById({ params: { id: 'midnight_listener' } } as any, profileRes as any, profileNext.next as any);
  assert.equal(profileNext.calls.length, 0);
  assert.equal(profileRes.body.data.id, 'user-99');
  assert.equal(profileRes.body.data.username, 'midnight_listener');
  assert.equal(profileRes.body.data._count.listened, 3);
  assert.equal(profileRes.body.data.averageRating, 4.5);
  assert.equal(profileRes.body.data.ratingHistogram.find((b: any) => b.value === 4.5).count, 2);
});

test('getUserListenedReleases returns listened releases with userRating and isLiked enrichment', async () => {
  const prismaMock = prisma as any;
  const now = new Date('2026-11-28T00:00:00.000Z');
  prismaMock.user.findUnique = async () => ({ id: 'user-99' });
  prismaMock.releaseListen.findMany = async () => [
    {
      id: 'listen-1',
      userId: 'user-99',
      releaseId: 'release-1',
      createdAt: now,
      updatedAt: now,
      release: createReleaseFixture({ id: 'release-1' }),
    },
  ];
  prismaMock.releaseListen.count = async () => 1;
  prismaMock.rating.findMany = async () => [{ id: 'rating-1', releaseId: 'release-1', value: 5.0 }];
  prismaMock.releaseLike.findMany = async () => [{ releaseId: 'release-1' }];

  const req: any = { params: { id: 'user-99' }, query: { limit: '18', offset: '0' } };
  const res = createResponse();
  const { next, calls } = createNext();

  await userController.getUserListenedReleases(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.body.pagination.total, 1);
  assert.equal(res.body.data[0].release.userRating.value, 5.0);
  assert.equal(res.body.data[0].release.isLiked, true);
  assert.equal(res.body.data[0].release.isListened, true);
});

test('TtlCache supports targeted delete/deleteWhere and invalidateCachesForMutation avoids global flushes', async () => {
  const cache = new TtlCache<number>(10);
  await cache.getOrSet('user-1:p1', 60_000, async () => 1);
  await cache.getOrSet('user-1:p2', 60_000, async () => 2);
  await cache.getOrSet('user-2:p1', 60_000, async () => 3);

  assert.equal(cache.delete('user-1:p1'), true);
  assert.equal(cache.has('user-1:p1'), false);
  assert.equal(cache.has('user-1:p2'), true);

  const removed = cache.deleteWhere((key) => key.startsWith('user-1:'));
  assert.equal(removed, 1);
  assert.equal(cache.has('user-1:p2'), false);
  assert.equal(cache.has('user-2:p1'), true);

  const prismaMock = prisma as any;
  clearReleaseStatsCache();
  let statsQueries = 0;
  prismaMock.$queryRaw = async (query: any) => {
    statsQueries += 1;
    const sql = query.strings?.join('') || '';
    if (sql.includes('generate_series')) {
      return createReleaseStatsRows();
    }
    return [];
  };

  await getReleaseStats('rel-a');
  await getReleaseStats('rel-b');
  assert.equal(statsQueries, 2);

  // Notification & want-to-hear writes must keep both release stats warm.
  invalidateCachesForMutation({ method: 'POST', path: '/notifications/read', userId: 'u1' });
  invalidateCachesForMutation({ method: 'POST', path: '/releases/rel-a/want-to-hear', releaseId: 'rel-a', userId: 'u1' });
  await getReleaseStats('rel-a');
  await getReleaseStats('rel-b');
  assert.equal(statsQueries, 2);

  // Listening to rel-a must only evict rel-a while keeping rel-b warm.
  invalidateCachesForMutation({ method: 'POST', path: '/releases/rel-a/listen', releaseId: 'rel-a', userId: 'u1' });
  await getReleaseStats('rel-a');
  await getReleaseStats('rel-b');
  assert.equal(statsQueries, 3);
});

test('getReviewLikes resolves canonical release slug for by-user-release lookups', async () => {
  const prismaMock = prisma as any;
  let capturedWhere: any = null;
  const mockReview = {
    id: 'rev-slug-1',
    content: 'Classic summer record',
    createdAt: new Date('2026-08-01T00:00:00Z'),
    userId: 'u-1',
    releaseId: 'rel-1',
    user: { id: 'u-1', username: 'frankfan', displayName: 'Frank Fan', avatarUrl: null },
    release: { id: 'rel-1', slug: 'blonde-2016', title: 'Blonde', artworkUrl: null, releaseDate: null },
    _count: { likes: 1 },
  };

  prismaMock.review = {
    findFirst: async (args: any) => {
      capturedWhere = args?.where;
      return mockReview;
    },
    findMany: async () => [],
  };
  prismaMock.rating = {
    findFirst: async () => ({ id: 'rat-1', value: 4.5 }),
    findMany: async () => [],
  };
  prismaMock.reviewLike = {
    findMany: async () => [],
    count: async () => 0,
  };

  const req: any = {
    params: { id: 'by-user-release' },
    query: { username: 'frankfan', release: 'blonde-2016', page: '1', limit: '25' },
  };
  const res = createResponse();
  const { next, calls } = createNext();

  await reviewController.getReviewLikes(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.body.data.review.id, 'rev-slug-1');
  assert.equal(res.body.data.review.release.slug, 'blonde-2016');
  assert.equal(
    capturedWhere.release.OR.some((clause: any) => clause.slug === 'blonde-2016'),
    true,
  );
});

test('isSameCanonicalReleaseCandidate detects duplicate editions while preserving Various Artists and distinct years', () => {
  assert.equal(
    isSameCanonicalReleaseCandidate(
      { title: 'Ctrl', artistName: 'SZA', type: 'ALBUM', releaseDate: '2017-06-09' },
      { title: ' CTRL ', artistName: 'sza', type: 'ALBUM', releaseDate: new Date('2017-06-09T00:00:00Z') },
    ),
    true,
  );

  assert.equal(
    isSameCanonicalReleaseCandidate(
      { title: 'Indie', artistName: 'Various Artists', type: 'ALBUM', releaseDate: '2020-01-01' },
      { title: 'Indie', artistName: 'Various Artists', type: 'ALBUM', releaseDate: '2020-01-01' },
    ),
    false,
  );

  assert.equal(
    isSameCanonicalReleaseCandidate(
      { title: 'Greatest Hits', artistName: '2Pac', type: 'ALBUM', releaseDate: '1998-11-24' },
      { title: 'Greatest Hits', artistName: '2Pac', type: 'ALBUM', releaseDate: '2007-01-01' },
    ),
    false,
  );
});

test('tagController.getTagFeed returns normalized tag items across reviews, diary logs, and lists', async () => {
  const prismaMock = prisma as any;
  const baseRelease = createReleaseFixture({ id: 'rel-tag-1', slug: 'blonde-2016', title: 'Blonde' });
  prismaMock.user = {
    findFirst: async () => ({ id: 'u-tag', username: 'naolfeyisa', displayName: 'Naol', avatarUrl: null, createdAt: new Date() }),
  };
  prismaMock.review = {
    findMany: async () => [
      {
        id: 'rev-tag-1',
        content: 'Late night classic',
        ratingValue: 5,
        relisten: false,
        containsSpoilers: false,
        tags: ['late night'],
        createdAt: new Date('2026-09-01T00:00:00Z'),
        updatedAt: new Date('2026-09-01T00:00:00Z'),
        userId: 'u-tag',
        releaseId: 'rel-tag-1',
        diaryEntryId: null,
        user: { id: 'u-tag', username: 'naolfeyisa', displayName: 'Naol', avatarUrl: null },
        release: baseRelease,
        comments: [],
        _count: { likes: 0 },
      },
    ],
    count: async () => 1,
  };
  prismaMock.diaryEntry = {
    findMany: async () => [],
    count: async () => 0,
  };
  prismaMock.list = {
    findMany: async () => [],
    count: async () => 0,
  };
  prismaMock.rating = {
    findMany: async () => [{ id: 'rat-tag-1', userId: 'u-tag', releaseId: 'rel-tag-1', value: 5 }],
  };
  prismaMock.reviewLike = { findMany: async () => [] };
  prismaMock.listLike = { findMany: async () => [] };

  const req: any = { params: { tag: '%20%23Late%20Night%20' }, query: { username: 'naolfeyisa' } };
  const res = createResponse();
  const { next, calls } = createNext();

  await tagController.getTagFeed(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.body.data.tag, 'late night');
  assert.equal(res.body.data.scopedUser.username, 'naolfeyisa');
  assert.equal(res.body.data.counts.reviews, 1);
  assert.equal(res.body.data.releases[0].slug, 'blonde-2016');
});

test('userController.getUserStats aggregates totals, rating histogram, monthly logs, genres, artists, and tags', async () => {
  const prismaMock = prisma as any;
  const rel1 = createReleaseFixture({
    id: 'rel-s1',
    slug: 'blonde-2016',
    title: 'Blonde',
    genres: ['R&B', 'Soul'],
    releaseDate: new Date('2016-08-20T00:00:00Z'),
  });
  prismaMock.user = {
    findFirst: async () => ({ id: 'u-stats', username: 'naolfeyisa' }),
    findUnique: async () => ({ id: 'u-stats', username: 'naolfeyisa', displayName: 'Naol', avatarUrl: null, createdAt: new Date() }),
  };
  prismaMock.diaryEntry = {
    findMany: async () => [
      {
        id: 'd-1',
        listenedAt: new Date('2026-03-10T00:00:00Z'),
        relisten: true,
        ratingValue: 5,
        tags: ['vinyl', 'midnight'],
        releaseId: 'rel-s1',
        release: rel1,
      },
    ],
  };
  prismaMock.rating = {
    findMany: async () => [
      {
        id: 'rat-s1',
        value: 5,
        createdAt: new Date('2026-03-10T00:00:00Z'),
        releaseId: 'rel-s1',
        release: rel1,
      },
    ],
  };
  prismaMock.releaseListen = { findMany: async () => [] };
  prismaMock.releaseLike = { findMany: async () => [{ releaseId: 'rel-s1', createdAt: new Date('2026-03-10T00:00:00Z') }] };
  prismaMock.review = { findMany: async () => [{ id: 'rev-s1', createdAt: new Date('2026-03-10T00:00:00Z'), tags: ['vinyl'] }] };
  prismaMock.list = { findMany: async () => [] };

  const req: any = { params: { id: 'naolfeyisa' }, query: { year: '2026' } };
  const res = createResponse();
  const { next, calls } = createNext();

  await userController.getUserStats(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.body.data.selectedYear, 2026);
  assert.equal(res.body.data.totals.listenedReleases, 1);
  assert.equal(res.body.data.totals.relistens, 1);
  assert.equal(res.body.data.totals.averageRating, 5);
  assert.equal(res.body.data.monthlyLogs[2].count, 1);
  assert.equal(res.body.data.topGenres[0].genre, 'R&B');
  assert.equal(res.body.data.topTags[0].tag, 'vinyl');
});

test('listController.reorderListItems persists reordered positions inside a transaction', async () => {
  const prismaMock = prisma as any;
  const updates: Array<{ id: string; position: number }> = [];
  prismaMock.list = {
    findUnique: async () => ({ id: 'list-r1', userId: 'owner-1' }),
  };
  prismaMock.listItem = {
    findMany: async () => [{ id: 'item-a' }, { id: 'item-b' }],
  };
  prismaMock.$transaction = async (cb: any) =>
    cb({
      listItem: {
        update: async (args: any) => {
          updates.push({ id: args.where.id, position: args.data.position });
          return { id: args.where.id, position: args.data.position };
        },
      },
    });

  const req: any = {
    params: { id: 'list-r1' },
    body: { itemIds: ['item-b', 'item-a'] },
    user: { id: 'owner-1' },
  };
  const res = createResponse();
  const { next, calls } = createNext();

  await listController.reorderListItems(req, res as any, next as any);

  assert.equal(calls.length, 0);
  assert.equal(res.body.success, true);
  assert.deepEqual(updates.slice(-2), [
    { id: 'item-b', position: 1 },
    { id: 'item-a', position: 2 },
  ]);
});
