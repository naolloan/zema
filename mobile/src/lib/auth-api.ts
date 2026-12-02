import { api } from './api'
import type {
  CommentPermission,
  MobileApiEnvelope,
  MobileDiaryEntry,
  MobileFollowState,
  MobileListComment,
  MobileListDetail,
  MobileListDiscoverySort,
  MobileListItem,
  MobileListSummary,
  MobileLikedReleaseItem,
  MobileListenedReleaseItem,
  MobileNotificationItem,
  MobilePaginatedEnvelope,
  MobileProfile,
  MobileReviewComment,
  MobileUsernameAvailabilityResult,
  MobileWantToHearItem,
  PasswordResetRequestResult,
  RegistrationResult,
  Session,
} from '@/types'

export async function loginUser(payload: { email: string; password: string }) {
  const response = await api.post<MobileApiEnvelope<Session>>('/api/auth/login', payload)
  return response.data.data
}

export async function registerUser(payload: {
  email: string
  username: string
  password: string
  displayName?: string
  bio?: string
}) {
  const response = await api.post<MobileApiEnvelope<RegistrationResult>>('/api/auth/register', payload)
  return response.data.data
}

export async function requestPasswordReset(email: string) {
  const response = await api.post<MobileApiEnvelope<PasswordResetRequestResult>>('/api/auth/forgot-password', { email })
  return response.data.data
}

export async function logoutUser() {
  await api.post('/api/auth/logout')
}

export async function getMyProfile() {
  const response = await api.get<MobileApiEnvelope<MobileProfile>>('/api/users/me')
  return response.data.data
}

export async function getUserProfile(userId: string) {
  const response = await api.get<MobileApiEnvelope<MobileProfile>>(`/api/users/${userId}`)
  return response.data.data
}

export async function updateMyProfile(payload: {
  username?: string
  displayName?: string
  bio?: string
  avatarUrl?: string
  commentPermission?: CommentPermission
}) {
  const response = await api.put<MobileApiEnvelope<MobileProfile>>('/api/users/me', payload)
  return response.data.data
}

export async function changePassword(payload: {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}) {
  await api.post('/api/auth/change-password', payload)
}

export async function deleteMyAccount(payload: {
  confirmation: string
  currentPassword?: string
}) {
  await api.delete('/api/auth/delete-account', {
    data: payload,
  })
}

export async function getMyNotificationsPage(limit = 20, offset = 0, filter: 'all' | 'unread' = 'all') {
  const response = await api.get<MobilePaginatedEnvelope<MobileNotificationItem>>('/api/users/me/notifications', {
    params: { limit, offset, filter },
  })
  return response.data
}

export async function markMyNotificationsRead() {
  await api.post('/api/users/me/notifications/read', { state: 'read' })
}

export async function markMyNotificationsUnread() {
  await api.post('/api/users/me/notifications/read', { state: 'unread' })
}

export async function markNotificationReadState(notificationId: string, state: 'read' | 'unread') {
  await api.post(`/api/users/me/notifications/${notificationId}/read`, { state })
}

export async function followUser(userId: string) {
  const response = await api.post<MobileApiEnvelope<MobileFollowState>>(`/api/users/${userId}/follow`)
  return response.data.data
}

export async function unfollowUser(userId: string) {
  const response = await api.delete<MobileApiEnvelope<MobileFollowState>>(`/api/users/${userId}/follow`)
  return response.data.data
}

export async function getMyLists(userId: string) {
  const response = await api.get<MobileApiEnvelope<MobileListSummary[]>>(`/api/lists/user/${userId}`)
  return response.data.data
}

export async function getUserLists(userId: string, limit = 24, offset = 0) {
  const response = await api.get<MobilePaginatedEnvelope<MobileListSummary>>(`/api/users/${userId}/lists`, {
    params: { limit, offset },
  })
  return response.data
}

export async function getDiscoverLists(sort: 'weekly' | 'recent' | 'liked' = 'weekly', limit = 12, offset = 0) {
  const response = await api.get<MobilePaginatedEnvelope<MobileListSummary>>('/api/lists/discover', {
    params: { sort, limit, offset },
  })

  return response.data
}

export async function getRankedLists(sort: MobileListDiscoverySort = 'popular', limit = 12, offset = 0) {
  const response = await api.get<MobilePaginatedEnvelope<MobileListSummary>>('/api/lists/popular', {
    params: { sort, limit, offset },
  })

  return response.data
}

export async function getListById(listId: string) {
  const response = await api.get<MobileApiEnvelope<MobileListDetail>>(`/api/lists/${listId}`)
  return response.data.data
}

export async function createList(payload: {
  title: string
  description?: string
  category?: 'MIXED' | 'ALBUMS' | 'SINGLES' | 'EPS' | 'MIXTAPES'
  isPublic?: boolean
  isRanked?: boolean
  tags?: string[]
}) {
  const response = await api.post<MobileApiEnvelope<MobileListSummary>>('/api/lists', payload)
  return response.data.data
}

export async function updateList(
  listId: string,
  payload: {
    title?: string
    description?: string
    category?: 'MIXED' | 'ALBUMS' | 'SINGLES' | 'EPS' | 'MIXTAPES'
    isPublic?: boolean
    isRanked?: boolean
    tags?: string[]
  },
) {
  const response = await api.put<MobileApiEnvelope<MobileListSummary>>(`/api/lists/${listId}`, payload)
  return response.data.data
}

export async function cloneList(listId: string, payload?: { title?: string; isPublic?: boolean }) {
  const response = await api.post<MobileApiEnvelope<MobileListSummary>>(`/api/lists/${listId}/clone`, payload || {})
  return response.data.data
}

export async function deleteList(listId: string) {
  await api.delete(`/api/lists/${listId}`)
}

export async function likeList(listId: string) {
  const response = await api.post<MobileApiEnvelope<{ isLiked: boolean; likesCount: number }>>(`/api/lists/${listId}/like`)
  return response.data.data
}

export async function unlikeList(listId: string) {
  const response = await api.delete<MobileApiEnvelope<{ isLiked: boolean; likesCount: number }>>(`/api/lists/${listId}/like`)
  return response.data.data
}

export async function addListComment(listId: string, payload: { content: string }) {
  const response = await api.post<MobileApiEnvelope<MobileListComment>>(`/api/lists/${listId}/comments`, payload)
  return response.data.data
}

export async function deleteListComment(listId: string, commentId: string) {
  await api.delete(`/api/lists/${listId}/comments/${commentId}`)
}

export async function addListItem(listId: string, payload: { releaseId: string; notes?: string; position?: number }) {
  const response = await api.post<MobileApiEnvelope<MobileListItem>>(`/api/lists/${listId}/items`, payload)
  return response.data.data
}

export async function updateListItem(listId: string, itemId: string, payload: { notes?: string }) {
  const response = await api.put<MobileApiEnvelope<MobileListItem>>(`/api/lists/${listId}/items/${itemId}`, payload)
  return response.data.data
}

export async function removeListItem(listId: string, itemId: string) {
  await api.delete(`/api/lists/${listId}/items/${itemId}`)
}

export async function reorderListItems(listId: string, itemIds: string[]) {
  await api.put(`/api/lists/${listId}/reorder`, { itemIds })
}

export async function createDiaryEntry(payload: {
  releaseId: string
  listenedAt: string
  notes?: string
  rating?: number
  relisten?: boolean
  containsSpoilers?: boolean
  tags?: string[]
  isLiked?: boolean
  createReview?: boolean
  reviewContent?: string
}) {
  const response = await api.post<MobileApiEnvelope<MobileDiaryEntry>>('/api/diary', payload)
  return response.data.data
}

export async function updateDiaryEntry(
  entryId: string,
  payload: {
    listenedAt?: string
    notes?: string | null
    rating?: number | null
    relisten?: boolean
    containsSpoilers?: boolean
    tags?: string[]
  },
) {
  const response = await api.put<MobileApiEnvelope<MobileDiaryEntry>>(`/api/diary/${entryId}`, payload)
  return response.data.data
}

export async function deleteDiaryEntry(entryId: string) {
  await api.delete(`/api/diary/${entryId}`)
}

export async function getMyDiary(limit = 20, offset = 0, releaseId?: string) {
  const response = await api.get<MobilePaginatedEnvelope<MobileDiaryEntry>>('/api/diary/my-entries', {
    params: {
      limit,
      offset,
      ...(releaseId ? { releaseId } : {}),
    },
  })

  return response.data
}

export async function getUserDiaryByCursor(userId: string, limit = 20, cursor?: string) {
  const response = await api.get<MobileApiEnvelope<{ items: MobileDiaryEntry[]; nextCursor: string | null }>>(
    `/api/diary/${encodeURIComponent(userId)}`,
    {
      params: {
        limit,
        ...(cursor ? { cursor } : {}),
      },
    },
  )

  return response.data.data
}

export async function getUserWantToHear(userId: string, limit = 12, offset = 0) {
  const response = await api.get<MobilePaginatedEnvelope<MobileWantToHearItem>>(`/api/users/${userId}/want-to-hear`, {
    params: { limit, offset },
  })
  return response.data
}

export async function getUserReleaseLikes(userId: string, limit = 12, offset = 0) {
  const response = await api.get<MobilePaginatedEnvelope<MobileLikedReleaseItem>>(`/api/users/${userId}/release-likes`, {
    params: { limit, offset },
  })
  return response.data
}

export async function getUserListenedReleases(userId: string, limit = 18, offset = 0) {
  const response = await api.get<MobilePaginatedEnvelope<MobileListenedReleaseItem>>(`/api/users/${userId}/releases`, {
    params: { limit, offset },
  })
  return response.data
}

export async function checkUsernameAvailability(username: string) {
  const response = await api.get<MobileApiEnvelope<MobileUsernameAvailabilityResult>>('/api/users/check-username', {
    params: { username },
  })
  return response.data.data
}

export async function addReviewComment(reviewId: string, payload: { content: string }) {
  const response = await api.post<MobileApiEnvelope<MobileReviewComment>>(`/api/reviews/${reviewId}/comments`, payload)
  return response.data.data
}

export async function deleteReviewComment(reviewId: string, commentId: string) {
  await api.delete(`/api/reviews/${reviewId}/comments/${commentId}`)
}
