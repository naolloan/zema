export interface User {
  id: string
  email?: string
  emailVerifiedAt?: string | null
  username: string
  displayName: string | null
  bio: string | null
  avatarUrl: string | null
  createdAt: string
  commentPermission?: 'ANYONE' | 'FOLLOWING' | 'SELF'
  counts?: {
    followers?: number
    following?: number
    reviews?: number
    likedReleases?: number
    diaryEntries?: number
  }
  isFollowing?: boolean
  isFollowedBy?: boolean
  isFriend?: boolean
  recentActivity?: {
    type: 'review' | 'diary'
    text: string
    targetUrl: string
    createdAt: string
  } | null
}

export interface ReviewComment {
  id: string
  content: string
  createdAt: string
  updatedAt: string
  user: User
}

export interface ListComment {
  id: string
  content: string
  createdAt: string
  updatedAt: string
  user: User
}

export interface Artist {
  id: string
  slug?: string | null
  name: string
  type: 'INDIVIDUAL' | 'GROUP'
  disambiguation: string | null
  bio: string | null
  spotifyPopularity?: number | null
  spotifyFollowers?: number | null
  spotifyGenres?: string[]
  wikidataId?: string | null
  wikipediaUrl?: string | null
  musicBrainzId: string | null
  spotifyId?: string | null
  spotifyUrl?: string | null
  createdAt: string
  updatedAt?: string
}

export interface ArtistCredit {
  id: string
  artist: Artist
  role: 'MAIN_ARTIST' | 'FEATURED_ARTIST' | 'PRODUCER' | 'COMPOSER' | 'SONGWRITER' | 'LYRICIST' | 'ENGINEER' | 'REMIXER'
  joinPhrase: string | null
  position: number | null
}

export interface ReleaseCounts {
  ratings: number
  reviews: number
  logs: number
  listeners?: number
  likes: number
  lists: number
}

export interface ReleaseRanking {
  rank: number
  type: 'ALBUM' | 'EP' | 'SINGLE' | 'MIXTAPE'
}

export interface ReleaseRatingBreakdown {
  average: number
  total: number
  histogram: Array<{
    value: number
    count: number
  }>
}

export interface ReleaseStats {
  totalLogs: number
  totalListeners: number
  totalRatings: number
  averageRating: number
  ratingHistogram: Array<{
    value: number
    count: number
  }>
  totalReviews: number
  totalLikes: number
  memberRatingsThisWeek: number
}

export interface ReleaseFriendActivity {
  user: User
  listenedAt: string
}

export type ReleaseCatalogSort = 'popular' | 'popular-week' | 'popular-month' | 'popular-year' | 'recent' | 'recent-earliest' | 'rating' | 'rating-lowest' | 'name'

export interface ReleaseCatalogFilters {
  query?: string
  genre?: string
  decade?: string
  year?: number
  yearFrom?: number
  yearTo?: number
  ratingMin?: number
  ratingMax?: number
  sort?: ReleaseCatalogSort
  type?: Release['type']
  limit?: number
  offset?: number
}

export interface TrackRatingBreakdown {
  average: number
  total: number
  histogram: Array<{
    value: number
    count: number
  }>
}

export interface UserRatingSummary {
  id: string
  value: number
}

export interface Release {
  id: string
  slug?: string | null
  title: string
  type: 'ALBUM' | 'EP' | 'SINGLE' | 'MIXTAPE'
  releaseDate: string | null
  disambiguation: string | null
  artworkUrl: string | null
  description?: string | null
  label?: string | null
  copyrights?: string[]
  genres?: string[]
  country?: string | null
  language?: string | null
  spotifyPopularity?: number | null
  wikidataId?: string | null
  wikipediaUrl?: string | null
  musicBrainzId: string | null
  spotifyId?: string | null
  spotifyUrl?: string | null
  artist: Artist
  artistCredits: ArtistCredit[]
  createdAt: string
  updatedAt?: string
  averageRating?: number
  ratingCount?: number
  counts?: ReleaseCounts
  ranking?: ReleaseRanking | null
  ratingBreakdown?: ReleaseRatingBreakdown
  stats?: ReleaseStats
  tracks?: Track[]
  userRating?: UserRatingSummary | null
  isLiked?: boolean
  isWantToHear?: boolean
  isListened?: boolean
  isLogged?: boolean
}

export interface Track {
  id: string
  title: string
  duration: number | null
  discNumber: number | null
  trackNumber: number | null
  disambiguation: string | null
  musicBrainzId: string | null
  spotifyId?: string | null
  spotifyUrl?: string | null
  createdAt?: string
  updatedAt?: string
  averageRating?: number
  ratingCount?: number
  counts?: {
    ratings: number
  }
  ratingBreakdown?: TrackRatingBreakdown
  userRating?: UserRatingSummary | null
  release: Release | null
  artistCredits: ArtistCredit[]
}

export interface Review {
  id: string
  content: string
  createdAt: string
  updatedAt: string
  user: User
  release: Release
  rating?: { id?: string; value: number } | null
  likesCount: number
  isLiked?: boolean
  reviewerLikedRelease?: boolean
  diaryEntryId?: string | null
  relisten?: boolean
  containsSpoilers?: boolean
  tags?: string[]
  comments: ReviewComment[]
}

export interface TrackReview {
  id: string
  content: string
  createdAt: string
  updatedAt: string
  user: User
  track: Track | null
}

export interface Rating {
  id: string
  value: number
  createdAt: string
  updatedAt?: string
  userId?: string
  releaseId?: string
  user?: User
  release: Release
}

export interface DiaryEntry {
  id: string
  listenedAt: string
  notes: string | null
  relisten?: boolean
  containsSpoilers?: boolean
  tags?: string[]
  createdAt?: string
  user?: User
  release: Release
  review?: Review | null
  rating?: {
    id: string
    value: number
    createdAt: string
    updatedAt: string
  } | null
}

export interface DiaryMonthGroup {
  month: string
  entries: DiaryEntry[]
}

export interface GroupedDiaryEnvelope {
  success: boolean
  data: DiaryMonthGroup[]
  pagination: {
    limit: number
    hasMore: boolean
    nextCursor: string | null
  }
}

export interface ReleaseLogEntry {
  id: string
  listenedAt: string
  notes: string | null
  createdAt: string
  user: User
  review?: Review | null
}

export interface ReleaseLikeEntry {
  id: string
  createdAt: string
  user: User
}

export interface Favorite {
  id: string
  position: number
  section: 'ALBUMS' | 'SONGS'
  createdAt: string
  user?: User
  release: Release
}

export interface FavoriteArtist {
  id: string
  position: number
  createdAt: string
  user?: User
  artist: Artist
}

export interface WantToHearItem {
  id: string
  createdAt: string
  release: Release
}

export interface LikedReleaseItem {
  id: string
  createdAt: string
  release: Release
}

export interface NotificationItem {
  id: string
  type: 'follow' | 'review_like' | 'review_comment' | 'list_like' | 'list_comment'
  createdAt: string
  text: string
  user: User
  unread?: boolean
  targetUrl?: string
  release?: Release
  list?: {
    id: string
    title: string
  }
}

export interface ListItem {
  id: string
  position: number
  notes: string | null
  createdAt?: string
  release: Release
}

export interface List {
  id: string
  slug?: string | null
  title: string
  description: string | null
  category: 'MIXED' | 'ALBUMS' | 'SINGLES' | 'EPS' | 'MIXTAPES'
  isPublic: boolean
  isRanked?: boolean
  tags?: string[]
  clonedFromId?: string | null
  createdAt: string
  updatedAt: string
  user: User
  itemsCount: number
  likesCount?: number
  commentsCount?: number
  recentActivityBonus?: number
  popularityScore?: number
  isLiked?: boolean
  items?: ListItem[]
  comments?: ListComment[]
  previewReleases?: Release[]
  viewerListenedIds?: string[]
}

export type ListDiscoverySort = 'popular' | 'recent' | 'network'

export interface RankedListEnvelope extends PaginatedEnvelope<List> {
  sort: ListDiscoverySort
}

export interface SearchResult {
  artists: Artist[]
  releases: Release[]
  tracks: Track[]
  lists: List[]
  total: {
    artists: number
    releases: number
    tracks: number
    lists: number
  }
}

export interface ChartItem {
  release: Release
  rank: number
  averageRating: number
  ratingCount: number
  weightedScore?: number
  popularityScore?: number
  trendingScore?: number
  activityCount?: number
  uniqueUsers?: number
  logsThisWeek?: number
  ratingsThisWeek?: number
  reviewsThisWeek?: number
  likesThisWeek?: number
}

export interface ChartResponse {
  items: ChartItem[]
  total: number
  type: string
  minimumRatings?: number
}

export interface HomepageData {
  trending: ChartResponse
  albums: ChartResponse
  songs: ChartResponse
  recentReviews: Review[]
  stats?: {
    diaryEntries: number
    reviews: number
    lists: number
    members: number
  }
  generatedAt: string
}

export interface ActivityItem {
  id: string
  type: 'REVIEW' | 'LOG' | 'LISTEN' | 'RATING' | 'LIST_CREATE' | 'LIST_LIKE' | 'REVIEW_LIKE' | 'RELEASE_LIKE' | 'FOLLOW' | 'WATCHLIST_ADD'
  createdAt: string
  actor: User
  subjectUser: User | null
  release: Release | null
  review: {
    id: string
    content: string
    createdAt: string
    updatedAt: string
    diaryEntryId: string | null
    likesCount: number
    commentsCount: number
  } | null
  list: List | null
  artist: Artist | null
  ratingValue: number | null
}

export type ActivityFilter = 'all' | 'reviews' | 'ratings' | 'lists' | 'likes'

export interface ActivityFeedEnvelope {
  success: boolean
  data: ActivityItem[]
  pagination: {
    limit: number
    hasMore: boolean
    nextCursor: string | null
  }
}

export interface RecentFriendRelease {
  release: Release
  users: User[]
  listenedAt: string
  ratingValue?: number | null
  isLiked?: boolean
  relisten?: boolean
  hasReview?: boolean
}

export interface HomeDashboardData {
  popularThisWeek: ChartResponse
  justReviewed: Review[]
  popularReviews: Review[]
  recentByFriends: RecentFriendRelease[]
  generatedAt: string
}

export interface DynamicListDefinition {
  slug: string
  title: string
  description: string
  releaseType: 'ALBUM' | 'EP' | 'SINGLE' | 'MIXTAPE' | 'ALL'
  source: 'chart' | 'trending' | 'recent_release_likes'
  accent: string
  limit: number
  section: 'core' | 'genre' | 'region'
  status: 'live' | 'planned'
}

export interface ArtistDetail extends Artist {
  releases: Release[]
  releaseCount: number
}

export interface Profile extends User {
  _count: {
    reviews: number
    ratings: number
    diaryEntries: number
    thisYearDiaryEntries?: number
    listened?: number
    lists: number
    wantToHear: number
    followers?: number
    following?: number
  }
  ratingHistogram?: Array<{
    value: number
    count: number
  }>
  averageRating?: number
  favoriteAlbums: Favorite[]
  favoriteSongs: Favorite[]
  favoriteArtists: FavoriteArtist[]
  counts?: {
    followers: number
    following: number
    likedReleases?: number
  }
}

export interface ListenedReleaseItem {
  id: string
  createdAt: string
  release: Release
}

export interface UserSearchResult {
  success: boolean
  data: User[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

export interface AuthSession {
  user: User
  token?: string | null
}

export interface ApiResponse<T = unknown> {
  success: boolean
  data?: T
  error?: string
  message?: string
}

export interface PaginatedEnvelope<T> {
  success: boolean
  data: T[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

export interface ReleaseCatalogResponse extends PaginatedEnvelope<Release> {
  filters: {
    query: string | null
    genre: string | null
    yearFrom: number | null
    yearTo: number | null
    ratingMin: number | null
    ratingMax: number | null
    sort: ReleaseCatalogSort
    type: Release['type'] | null
  }
}

export interface PopularTagItem {
  tag: string
  count: number
}

export interface TagFeedData {
  tag: string
  scopedUser: User | null
  counts: {
    releases: number
    reviews: number
    diaryEntries: number
    lists: number
  }
  releases: Release[]
  reviews: Review[]
  diaryEntries: DiaryEntry[]
  lists: List[]
}

export interface UserStatsData {
  user: User
  selectedYear: number | null
  availableYears: number[]
  monthlyYear: number
  totals: {
    listenedReleases: number
    diaryLogs: number
    reviews: number
    ratings: number
    likedReleases: number
    lists: number
    relistens: number
    averageRating: number
  }
  ratingHistogram: Array<{
    value: number
    count: number
  }>
  monthlyLogs: Array<{
    month: string
    count: number
  }>
  decades: Array<{
    decade: string
    count: number
  }>
  topGenres: Array<{
    genre: string
    count: number
    averageRating: number | null
  }>
  topArtists: Array<{
    artist: Artist
    releaseCount: number
    logCount: number
    averageRating: number | null
  }>
  topTags: Array<{
    tag: string
    count: number
  }>
  highestRated: Release[]
}
