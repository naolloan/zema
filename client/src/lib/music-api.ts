import type {
  ArtistDetail,
  ChartResponse,
  HomepageData,
  DiaryEntry,
  Rating,
  DynamicListDefinition,
  PaginatedEnvelope,
  ReleaseLikeEntry,
  ReleaseLogEntry,
  Release,
  ReleaseCatalogFilters,
  ReleaseCatalogResponse,
  ReleaseFriendActivity,
  ReleaseStats,
  Track,
  TrackReview,
  Review,
  SearchResult,
  List,
  User,
  PopularTagItem,
  TagFeedData,
  UserStatsData,
} from '@/types'

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5000'

function buildHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
  }
}

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/api${path}`, {
    headers: buildHeaders(),
    cache: 'no-store',
    credentials: 'include',
  })

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`)
  }

  const payload = await response.json()
  return payload.data as T
}

async function fetchCachedJson<T>(path: string, revalidateSeconds: number): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/api${path}`, {
    headers: buildHeaders(),
    credentials: 'include',
    next: { revalidate: revalidateSeconds },
  })

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`)
  }

  const payload = await response.json()
  return payload.data as T
}

async function fetchEnvelope<
  T,
  TEnvelope extends PaginatedEnvelope<T> = PaginatedEnvelope<T>,
>(path: string): Promise<TEnvelope> {
  const response = await fetch(`${API_BASE_URL}/api${path}`, {
    headers: buildHeaders(),
    cache: 'no-store',
    credentials: 'include',
  })

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`)
  }

  return (await response.json()) as TEnvelope
}

export function getApiAssetFallback(seed: string): string {
  const safeSeed = seed || 'default'
  const hues = ['from-[#ff7b54]', 'from-[#2a9d8f]', 'from-[#264653]', 'from-[#e76f51]']
  const secondary = ['to-[#f4d35e]', 'to-[#84a59d]', 'to-[#8ecae6]', 'to-[#f7b267]']
  const index = Math.abs(safeSeed.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0)) % hues.length
  return `${hues[index]} ${secondary[index]}`
}

export async function getTopReleases(type?: string, limit = 10): Promise<ChartResponse | null> {
  const params = new URLSearchParams({ limit: String(limit) })
  if (type) params.set('type', type)

  try {
    return await fetchCachedJson<ChartResponse>(`/charts/top-releases?${params.toString()}`, 60)
  } catch {
    return null
  }
}

export async function getTrendingReleases(type?: string, limit = 10): Promise<ChartResponse | null> {
  const params = new URLSearchParams({ limit: String(limit) })
  if (type) params.set('type', type)

  try {
    return await fetchCachedJson<ChartResponse>(`/charts/trending?${params.toString()}`, 30)
  } catch {
    return null
  }
}

export async function getPopularReleases(type?: string, limit = 10, offset = 0): Promise<ChartResponse | null> {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) })
  if (type) params.set('type', type)

  try {
    return await fetchCachedJson<ChartResponse>(`/releases/popular?${params.toString()}`, 30)
  } catch {
    return null
  }
}

export async function getReleases(filters: ReleaseCatalogFilters = {}): Promise<ReleaseCatalogResponse | null> {
  const params = new URLSearchParams()
  if (filters.query) params.set('q', filters.query)
  if (filters.genre) params.set('genre', filters.genre)
  if (filters.decade) params.set('decade', filters.decade)
  if (filters.year !== undefined) {
    params.set('yearFrom', String(filters.year))
    params.set('yearTo', String(filters.year))
  }
  if (filters.yearFrom !== undefined) params.set('yearFrom', String(filters.yearFrom))
  if (filters.yearTo !== undefined) params.set('yearTo', String(filters.yearTo))
  if (filters.ratingMin !== undefined) params.set('ratingMin', String(filters.ratingMin))
  if (filters.ratingMax !== undefined) params.set('ratingMax', String(filters.ratingMax))
  if (filters.sort) params.set('sort', filters.sort)
  if (filters.type) params.set('type', filters.type)
  if (filters.limit !== undefined) params.set('limit', String(filters.limit))
  if (filters.offset !== undefined) params.set('offset', String(filters.offset))

  try {
    return await fetchEnvelope<Release, ReleaseCatalogResponse>(`/releases?${params.toString()}`)
  } catch {
    return null
  }
}

export async function getHomepageData(): Promise<HomepageData | null> {
  try {
    return await fetchCachedJson<HomepageData>('/home', 30)
  } catch {
    return null
  }
}

export function getDynamicListDefinitions(): DynamicListDefinition[] {
  return [
    {
      slug: 'top-250-community-canon',
      title: 'Top 250 Community Canon',
      description: 'The biggest cross-format consensus list on the platform, ranked continuously by community ratings.',
      releaseType: 'ALL',
      source: 'chart',
      accent: 'from-[#ff7b54] to-[#f4d35e]',
      limit: 250,
      section: 'core',
      status: 'live',
    },
    {
      slug: 'popular-this-week',
      title: 'Popular This Week',
      description: 'The releases generating the strongest weighted mix of logs, reviews, ratings, and likes this week.',
      releaseType: 'ALL',
      source: 'trending',
      accent: 'from-[#f4d35e] to-[#8ecae6]',
      limit: 250,
      section: 'core',
      status: 'live',
    },
    {
      slug: 'recently-liked',
      title: 'Recently Liked',
      description: 'Releases collecting the most listener likes in the last seven days.',
      releaseType: 'ALL',
      source: 'recent_release_likes',
      accent: 'from-[#8ecae6] to-[#2a9d8f]',
      limit: 250,
      section: 'core',
      status: 'live',
    },
    {
      slug: 'top-250-albums',
      title: 'Top 250 Albums',
      description: 'Full-length records with the strongest long-form consensus on the site.',
      releaseType: 'ALBUM',
      source: 'chart',
      accent: 'from-[#264653] to-[#f4d35e]',
      limit: 250,
      section: 'core',
      status: 'live',
    },
    {
      slug: 'top-250-eps',
      title: 'Top 250 EPs',
      description: 'Compact releases with outsized impact, ranked by community ratings.',
      releaseType: 'EP',
      source: 'chart',
      accent: 'from-[#2a9d8f] to-[#84a59d]',
      limit: 250,
      section: 'core',
      status: 'live',
    },
    {
      slug: 'top-250-songs',
      title: 'Top 250 Songs',
      description: 'Singles and one-off tracks with the strongest community rating consensus.',
      releaseType: 'SINGLE',
      source: 'chart',
      accent: 'from-[#5b8def] to-[#8ecae6]',
      limit: 250,
      section: 'core',
      status: 'live',
    },
    {
      slug: 'top-250-mixtapes',
      title: 'Top 250 Mixtapes',
      description: 'The site’s leading mixtapes, ranked live from listener ratings.',
      releaseType: 'MIXTAPE',
      source: 'chart',
      accent: 'from-[#e76f51] to-[#f7b267]',
      limit: 250,
      section: 'core',
      status: 'live',
    },
    {
      slug: 'top-250-rap-albums',
      title: 'Top 250 Rap Albums',
      description: 'A genre-focused official list for rap full-lengths once genre metadata lands across the catalog.',
      releaseType: 'ALBUM',
      source: 'chart',
      accent: 'from-[#3a0f0f] to-[#c65d3b]',
      limit: 250,
      section: 'genre',
      status: 'planned',
    },
    {
      slug: 'top-250-pop-albums',
      title: 'Top 250 Pop Albums',
      description: 'A pop-focused album chart planned for when the catalog has stable genre tagging.',
      releaseType: 'ALBUM',
      source: 'chart',
      accent: 'from-[#ff6fa3] to-[#ffd166]',
      limit: 250,
      section: 'genre',
      status: 'planned',
    },
    {
      slug: 'top-250-rnb-albums',
      title: 'Top 250 R&B Albums',
      description: 'A dedicated R&B albums chart that will go live once genre-level ranking becomes available.',
      releaseType: 'ALBUM',
      source: 'chart',
      accent: 'from-[#5b2a86] to-[#84dcc6]',
      limit: 250,
      section: 'genre',
      status: 'planned',
    },
    {
      slug: 'top-250-rap-eps',
      title: 'Top 250 Rap EPs',
      description: 'Short-form rap releases will get their own official list in the next metadata expansion.',
      releaseType: 'EP',
      source: 'chart',
      accent: 'from-[#7f5539] to-[#ddb892]',
      limit: 250,
      section: 'genre',
      status: 'planned',
    },
    {
      slug: 'top-250-pop-eps',
      title: 'Top 250 Pop EPs',
      description: 'Pop EPs are queued as a dedicated official list once genre filtering is live.',
      releaseType: 'EP',
      source: 'chart',
      accent: 'from-[#ff9f9f] to-[#f6bd60]',
      limit: 250,
      section: 'genre',
      status: 'planned',
    },
    {
      slug: 'top-250-rap-songs',
      title: 'Top 250 Rap Songs',
      description: 'A songs-focused rap chart is planned for when single-release genre ranking is supported.',
      releaseType: 'SINGLE',
      source: 'chart',
      accent: 'from-[#1d3557] to-[#e76f51]',
      limit: 250,
      section: 'genre',
      status: 'planned',
    },
    {
      slug: 'top-250-pop-songs',
      title: 'Top 250 Pop Songs',
      description: 'Pop singles and songs will get their own live official ranking once genre tags are in place.',
      releaseType: 'SINGLE',
      source: 'chart',
      accent: 'from-[#ff8fab] to-[#fb6f92]',
      limit: 250,
      section: 'genre',
      status: 'planned',
    },
    {
      slug: 'top-250-latin-albums',
      title: 'Top 250 Latin Albums',
      description: 'A region-focused albums chart for Latin releases is planned as the catalog gains territory metadata.',
      releaseType: 'ALBUM',
      source: 'chart',
      accent: 'from-[#e63946] to-[#ffb703]',
      limit: 250,
      section: 'region',
      status: 'planned',
    },
    {
      slug: 'top-250-ethiopian-albums',
      title: 'Top 250 Ethiopian Albums',
      description: 'An Ethiopian albums list is planned as soon as country-aware charting becomes available.',
      releaseType: 'ALBUM',
      source: 'chart',
      accent: 'from-[#2a9d8f] to-[#f4d35e]',
      limit: 250,
      section: 'region',
      status: 'planned',
    },
    {
      slug: 'top-250-latin-eps',
      title: 'Top 250 Latin EPs',
      description: 'Latin EPs will join the official lists once territory metadata is supported.',
      releaseType: 'EP',
      source: 'chart',
      accent: 'from-[#f28482] to-[#f6bd60]',
      limit: 250,
      section: 'region',
      status: 'planned',
    },
    {
      slug: 'top-250-latin-songs',
      title: 'Top 250 Latin Songs',
      description: 'A Latin songs chart is planned for the next wave of country and region support.',
      releaseType: 'SINGLE',
      source: 'chart',
      accent: 'from-[#4361ee] to-[#4cc9f0]',
      limit: 250,
      section: 'region',
      status: 'planned',
    },
  ]
}

export function getDynamicListDefinition(slug: string): DynamicListDefinition | null {
  return getDynamicListDefinitions().find((item) => item.slug === slug) || null
}

export async function getOfficialListData(definition: DynamicListDefinition, limit = 10): Promise<ChartResponse | null> {
  if (definition.status === 'planned') {
    return null
  }

  const resolvedLimit = Math.min(limit, definition.limit)
  try {
    return await fetchCachedJson<ChartResponse>(`/charts/official/${definition.slug}?limit=${resolvedLimit}`, 60)
  } catch {
    return null
  }
}

export async function getOfficialListPreviews(limit = 4): Promise<Record<string, ChartResponse>> {
  try {
    return await fetchCachedJson<Record<string, ChartResponse>>(`/charts/official-previews?limit=${Math.min(limit, 12)}`, 60)
  } catch {
    return {}
  }
}

export async function searchMusic(query: string, type: 'all' | 'artist' | 'release' | 'track' | 'list' = 'all'): Promise<SearchResult | null> {
  if (!query.trim()) {
    return {
      artists: [],
      releases: [],
      tracks: [],
      lists: [],
      total: { artists: 0, releases: 0, tracks: 0, lists: 0 },
    }
  }

  try {
    return await fetchJson<SearchResult>(`/search?q=${encodeURIComponent(query)}&type=${type}`)
  } catch {
    return null
  }
}

export async function getArtist(id: string): Promise<ArtistDetail | null> {
  try {
    return await fetchJson<ArtistDetail>(`/artists/${id}`)
  } catch {
    return null
  }
}

export async function getRelease(id: string): Promise<Release | null> {
  try {
    return await fetchJson<Release>(`/releases/${id}`)
  } catch {
    return null
  }
}

export async function getReleaseStats(id: string): Promise<ReleaseStats | null> {
  try {
    return await fetchCachedJson<ReleaseStats>(`/releases/${id}/stats`, 30)
  } catch {
    return null
  }
}

export async function getTrack(id: string): Promise<Track | null> {
  try {
    return await fetchJson<Track>(`/tracks/${id}`)
  } catch {
    return null
  }
}

export async function getTrackReviews(id: string, limit = 12, offset = 0): Promise<PaginatedEnvelope<TrackReview> | null> {
  try {
    return await fetchEnvelope<TrackReview>(`/tracks/${id}/reviews?limit=${limit}&offset=${offset}`)
  } catch {
    return null
  }
}

export async function getReleaseReviews(
  id: string,
  limit = 8,
  offset = 0,
  options?: { sort?: 'recent' | 'oldest' | 'popular' | 'following'; filter?: 'all' | 'diary' | 'standalone' },
): Promise<PaginatedEnvelope<Review> | null> {
  try {
    const params = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    })

    if (options?.sort) {
      params.set('sort', options.sort)
    }

    if (options?.filter) {
      params.set('filter', options.filter)
    }

    return await fetchEnvelope<Review>(`/releases/${id}/reviews?${params.toString()}`)
  } catch {
    return null
  }
}

export async function getReleaseFriends(id: string): Promise<ReleaseFriendActivity[]> {
  try {
    return await fetchJson<ReleaseFriendActivity[]>(`/releases/${id}/friends`)
  } catch {
    return []
  }
}

export async function getSimilarReleases(id: string, limit = 6): Promise<Release[]> {
  try {
    return await fetchCachedJson<Release[]>(`/releases/${id}/similar?limit=${limit}`, 60)
  } catch {
    return []
  }
}

export async function getReleaseRatings(
  id: string,
  value: number,
  limit = 30,
  offset = 0,
): Promise<PaginatedEnvelope<Rating> | null> {
  try {
    return await fetchEnvelope<Rating>(`/releases/${id}/ratings?value=${value}&limit=${limit}&offset=${offset}`)
  } catch {
    return null
  }
}

export async function getReleaseLogs(id: string, limit = 30, offset = 0): Promise<PaginatedEnvelope<ReleaseLogEntry> | null> {
  try {
    return await fetchEnvelope<ReleaseLogEntry>(`/releases/${id}/logs?limit=${limit}&offset=${offset}`)
  } catch {
    return null
  }
}

export async function getReleaseLists(id: string, limit = 30, offset = 0, sort: 'recent' | 'popular' = 'recent'): Promise<PaginatedEnvelope<List> | null> {
  try {
    return await fetchEnvelope<List>(`/releases/${id}/lists?limit=${limit}&offset=${offset}&sort=${sort}`)
  } catch {
    return null
  }
}

export async function getReleaseLikes(id: string, limit = 30, offset = 0): Promise<PaginatedEnvelope<ReleaseLikeEntry> | null> {
  try {
    return await fetchEnvelope<ReleaseLikeEntry>(`/releases/${id}/likes?limit=${limit}&offset=${offset}`)
  } catch {
    return null
  }
}

export async function getRecentReviews(limit = 12, offset = 0): Promise<PaginatedEnvelope<Review> | null> {
  try {
    return await fetchEnvelope<Review>(`/reviews/recent?limit=${limit}&offset=${offset}`)
  } catch {
    return null
  }
}

export async function getPopularReviews(timeframe = 'week', page = 1, limit = 20): Promise<PaginatedEnvelope<Review> | null> {
  try {
    return await fetchEnvelope<Review>(`/reviews/popular?timeframe=${timeframe}&page=${page}&limit=${limit}`)
  } catch {
    return null
  }
}

export async function getRecentDiaryEntries(limit = 12, offset = 0): Promise<PaginatedEnvelope<DiaryEntry> | null> {
  try {
    return await fetchEnvelope<DiaryEntry>(`/diary/recent?limit=${limit}&offset=${offset}`)
  } catch {
    return null
  }
}

export async function toggleReleaseLike(releaseId: string): Promise<{ liked: boolean }> {
  const { addReleaseLike, removeReleaseLike } = await import('@/lib/auth-api')
  try {
    await addReleaseLike(releaseId)
    return { liked: true }
  } catch {
    await removeReleaseLike(releaseId)
    return { liked: false }
  }
}

export async function toggleWantToHear(releaseId: string): Promise<{ wantToHear: boolean }> {
  const { addWantToHear, removeWantToHear } = await import('@/lib/auth-api')
  try {
    await addWantToHear(releaseId)
    return { wantToHear: true }
  } catch {
    await removeWantToHear(releaseId)
  }
  return { wantToHear: false }
}

export async function getPopularLists(limit = 6): Promise<List[]> {
  try {
    const envelope = await fetchEnvelope<List>(`/lists/popular?sort=popular&limit=${limit}`)
    return envelope.data || []
  } catch {
    return []
  }
}

export async function getPopularMembers(limit = 5, page = 1): Promise<{ data: User[]; total: number }> {
  try {
    const offset = (page - 1) * limit
    const envelope = await fetchEnvelope<User>(`/users/directory?sort=popular&limit=${limit}&offset=${offset}`)
    return { data: envelope.data || [], total: envelope.pagination?.total || 0 }
  } catch {
    return { data: [], total: 0 }
  }
}

export interface ReviewLikerUser extends User {
  rating?: number | null
  isLikedRelease?: boolean
  hasReview?: boolean
}

type ReviewLikesRelease = Pick<Release, 'id' | 'title' | 'releaseDate' | 'artworkUrl' | 'artist' | 'counts'> & {
  coverArtUrl?: string | null
  _count?: {
    diaryEntries?: number
    listItems?: number
    likes?: number
  }
}

export interface ReviewLikersData {
  review: {
    id: string
    content: string
    createdAt: string
    likeCount: number
    user: {
      id: string
      username: string
      displayName: string
      avatarUrl?: string | null
    }
    release: ReviewLikesRelease
    rating?: {
      id: string
      value: number
    } | null
  }
  likers: ReviewLikerUser[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

export async function getReviewLikesDetails(reviewId: string, page = 1, limit = 25): Promise<ReviewLikersData | null> {
  try {
    return await fetchJson<ReviewLikersData>(`/reviews/${reviewId}/likes?page=${page}&limit=${limit}`)
  } catch {
    return null
  }
}

export async function getReviewLikesByUserAndRelease(username: string, release: string, page = 1, limit = 25): Promise<ReviewLikersData | null> {
  try {
    return await fetchJson<ReviewLikersData>(`/reviews/by-user-release/likes?username=${encodeURIComponent(username)}&release=${encodeURIComponent(release)}&page=${page}&limit=${limit}`)
  } catch {
    return null
  }
}

export async function getPopularTags(limit = 24): Promise<PopularTagItem[]> {
  try {
    return await fetchJson<PopularTagItem[]>(`/tags/popular?limit=${limit}`)
  } catch {
    return []
  }
}

export async function getTagFeed(tag: string, username?: string, limit = 18): Promise<TagFeedData | null> {
  try {
    const params = new URLSearchParams({ limit: String(limit) })
    if (username) params.set('username', username)
    return await fetchJson<TagFeedData>(`/tags/${encodeURIComponent(tag)}?${params.toString()}`)
  } catch {
    return null
  }
}

export async function getUserStats(userId: string, year?: number): Promise<UserStatsData | null> {
  try {
    const params = year ? `?year=${year}` : ''
    return await fetchJson<UserStatsData>(`/users/${encodeURIComponent(userId)}/stats${params}`)
  } catch {
    return null
  }
}
