export * from '../../../shared/types'

export interface MobileApiEnvelope<T> {
  success: boolean
  data: T
  error?: string
  message?: string
}

export interface MobilePaginatedEnvelope<T> {
  success: boolean
  data: T[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

export type CommentPermission = 'ANYONE' | 'FOLLOWING' | 'SELF'
export type ListCategory = 'MIXED' | 'ALBUMS' | 'SINGLES' | 'EPS' | 'MIXTAPES'

export interface MobileUser {
  id: string
  email?: string
  username: string
  displayName: string | null
  bio: string | null
  avatarUrl: string | null
  emailVerifiedAt?: string | null
  createdAt?: string
  commentPermission?: CommentPermission
  counts?: {
    followers?: number
    following?: number
    reviews?: number
    likedReleases?: number
  }
  isFollowing?: boolean
  isFollowedBy?: boolean
  isFriend?: boolean
}

export type AuthUser = MobileUser

export interface Session {
  token: string
  user: AuthUser
}

export interface RegistrationResult {
  requiresEmailVerification: true
  email: string
  previewUrl: string | null
  deliveryMode?: 'email' | 'preview'
  deliveryReason?: string | null
}

export interface PasswordResetRequestResult {
  previewUrl: string | null
  deliveryMode?: 'email' | 'preview'
  deliveryReason?: string | null
}

export interface MobileArtistSummary {
  id: string
  slug?: string | null
  name: string
  type: 'INDIVIDUAL' | 'GROUP'
  disambiguation?: string | null
  bio?: string | null
  spotifyId?: string | null
  spotifyUrl?: string | null
}

export interface MobileArtistCredit {
  id: string
  role: 'MAIN_ARTIST' | 'FEATURED_ARTIST' | 'PRODUCER' | 'COMPOSER' | 'SONGWRITER' | 'LYRICIST' | 'ENGINEER' | 'REMIXER'
  joinPhrase: string | null
  position: number | null
  artist: MobileArtistSummary
}

export interface MobileReleaseCounts {
  ratings: number
  reviews: number
  logs: number
  likes: number
  lists: number
  listeners?: number
}

export interface MobileReleaseRanking {
  rank: number
  type: 'ALBUM' | 'EP' | 'SINGLE' | 'MIXTAPE'
}

export interface MobileReleaseRatingBreakdown {
  average: number
  total: number
  histogram: Array<{
    value: number
    count: number
  }>
}

export interface MobileUserRatingSummary {
  id: string
  value: number
}

export interface MobileReleaseSummary {
  id: string
  slug?: string | null
  title: string
  type: 'ALBUM' | 'EP' | 'SINGLE' | 'MIXTAPE'
  releaseDate: string | null
  disambiguation: string | null
  genres?: string[]
  artworkUrl: string | null
  musicBrainzId: string | null
  spotifyId?: string | null
  spotifyUrl?: string | null
  createdAt: string
  updatedAt?: string
  artist: MobileArtistSummary
  artistCredits: MobileArtistCredit[]
  averageRating?: number
  ratingCount?: number
  counts?: MobileReleaseCounts
  ranking?: MobileReleaseRanking | null
  isLiked?: boolean
  isWantToHear?: boolean
  isLogged?: boolean
  isListened?: boolean
}

export interface MobileTrack {
  id: string
  title: string
  duration: number | null
  trackNumber: number | null
  release: MobileReleaseSummary | null
  artistCredits: MobileArtistCredit[]
}

export interface MobileReleaseDetail extends MobileReleaseSummary {
  tracks?: MobileTrack[]
  ratingBreakdown?: MobileReleaseRatingBreakdown
  userRating?: MobileUserRatingSummary | null
}

export interface MobileFavoriteRelease {
  id: string
  position: number
  section: 'ALBUMS' | 'SONGS'
  createdAt: string
  user?: MobileUser
  release: MobileReleaseSummary
}

export interface MobileFavoriteArtist {
  id: string
  position: number
  createdAt: string
  user?: MobileUser
  artist: MobileArtistSummary
}

export interface MobileListSummary {
  id: string
  slug?: string | null
  title: string
  description: string | null
  category: ListCategory
  isPublic: boolean
  isRanked?: boolean
  tags?: string[]
  clonedFromId?: string | null
  viewerListenedIds?: string[]
  createdAt: string
  updatedAt: string
  itemsCount: number
  likesCount?: number
  commentsCount?: number
  isLiked?: boolean
  user?: MobileUser
  previewReleases?: MobileReleaseSummary[]
}

export interface MobileDiaryEntry {
  id: string
  listenedAt: string
  notes: string | null
  rating?: number | null
  relisten?: boolean
  containsSpoilers?: boolean
  tags?: string[]
  createdAt?: string
  user?: MobileUser
  release: MobileReleaseSummary
  review?: MobileReview | null
}

export interface MobileReviewComment {
  id: string
  content: string
  createdAt: string
  updatedAt: string
  user: MobileUser
}

export interface MobileReview {
  id: string
  content: string
  rating?: number | null
  relisten?: boolean
  containsSpoilers?: boolean
  tags?: string[]
  reviewerLikedRelease?: boolean
  createdAt: string
  updatedAt: string
  user: MobileUser
  release: MobileReleaseSummary | null
  likesCount: number
  isLiked?: boolean
  diaryEntryId?: string | null
  comments: MobileReviewComment[]
  commentsCount?: number
}

export interface MobileListItem {
  id: string
  position: number
  notes: string | null
  release: MobileReleaseSummary
}

export interface MobileListComment {
  id: string
  content: string
  createdAt: string
  updatedAt: string
  user: MobileUser
}

export interface MobileListDetail extends MobileListSummary {
  items: MobileListItem[]
  comments: MobileListComment[]
}

export interface MobileChartItem {
  release: MobileReleaseSummary
  rank: number
  averageRating: number
  ratingCount: number
}

export interface MobileChartResponse {
  items: MobileChartItem[]
  total: number
  type: string
}

export interface MobileRating {
  id: string
  value: number
  createdAt: string
  updatedAt?: string
}

export interface MobileWantToHearItem {
  id: string
  createdAt: string
  release: MobileReleaseSummary
}

export interface MobileLikedReleaseItem {
  id: string
  createdAt: string
  release: MobileReleaseSummary
}

export interface MobileNotificationItem {
  id: string
  type: 'follow' | 'review_like' | 'review_comment' | 'list_like'
  createdAt: string
  text: string
  user: MobileUser
  unread?: boolean
  targetUrl?: string
  release?: MobileReleaseSummary
  list?: {
    id: string
    title: string
  }
}

export interface MobileProfile extends MobileUser {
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
  favoriteAlbums: MobileFavoriteRelease[]
  favoriteSongs: MobileFavoriteRelease[]
  favoriteArtists: MobileFavoriteArtist[]
  counts?: {
    followers: number
    following: number
    likedReleases?: number
  }
}

export interface MobileFollowState {
  isFollowing: boolean
  isFollowedBy: boolean
  isFriend: boolean
}

export interface MobileNavItem {
  label: string
  href: string
}

export type MobileReleaseCatalogSort =
  | 'popular'
  | 'popular-week'
  | 'popular-month'
  | 'popular-year'
  | 'recent'
  | 'recent-earliest'
  | 'rating'
  | 'rating-lowest'
  | 'name'

export interface MobileReleaseCatalogFilters {
  q?: string
  genre?: string
  decade?: number
  yearFrom?: number
  yearTo?: number
  ratingMin?: number
  ratingMax?: number
  sort?: MobileReleaseCatalogSort
  type?: 'ALBUM' | 'EP' | 'SINGLE' | 'MIXTAPE'
  limit?: number
  offset?: number
}

export interface MobileArtistDetail extends MobileArtistSummary {
  releases: MobileReleaseSummary[]
  releaseCount?: number
}

export type MobileListDiscoverySort = 'popular' | 'recent' | 'network'

export interface MobileListenedReleaseItem {
  id: string
  createdAt: string
  release: MobileReleaseSummary
}

export interface MobileUsernameAvailabilityResult {
  username: string
  available: boolean
  reason?: string
}

export interface MobilePopularTagItem {
  tag: string
  count: number
}

export interface MobileTagFeedData {
  tag: string
  scopedUser: MobileUser | null
  counts: {
    releases: number
    reviews: number
    diaryEntries: number
    lists: number
  }
  releases: MobileReleaseSummary[]
  reviews: MobileReview[]
  diaryEntries: MobileDiaryEntry[]
  lists: MobileListSummary[]
}

export interface MobileUserStatsData {
  user: MobileUser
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
    artist: MobileArtistSummary
    releaseCount: number
    logCount: number
    averageRating: number | null
  }>
  topTags: Array<{
    tag: string
    count: number
  }>
  highestRated: MobileReleaseSummary[]
}
