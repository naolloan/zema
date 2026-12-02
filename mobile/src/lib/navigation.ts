const RESERVED_WEB_ROOTS = new Set([
  'activity',
  'api',
  'artist',
  'artists',
  'charts',
  'diary',
  'explore',
  'forgot-password',
  'lists',
  'login',
  'notifications',
  'profile',
  'register',
  'release',
  'releases',
  'reviews',
  'search',
  'settings',
  'stats',
  'tag',
  'tags',
  'users',
])

export function mapWebTargetToMobilePath(targetUrl?: string | null) {
  if (!targetUrl) {
    return null
  }

  const normalized = targetUrl.replace(/^https?:\/\/[^/]+/i, '').split('#')[0]
  const path = normalized.split('?')[0].replace(/\/+$/, '') || '/'

  const legacyReleaseMatch = path.match(/^\/releases\/([^/]+)/)
  if (legacyReleaseMatch) {
    return `/releases/${legacyReleaseMatch[1]}`
  }

  const canonicalReleaseMatch = path.match(/^\/release\/([^/]+)/)
  if (canonicalReleaseMatch) {
    return `/releases/${canonicalReleaseMatch[1]}`
  }

  const legacyArtistMatch = path.match(/^\/artists?\/([^/]+)/)
  if (legacyArtistMatch) {
    return `/artists/${legacyArtistMatch[1]}`
  }

  const legacyListMatch = path.match(/^\/lists\/([^/]+)/)
  if (legacyListMatch) {
    return `/lists/${legacyListMatch[1]}`
  }

  const canonicalUserListMatch = path.match(/^\/([^/]+)\/list\/([^/]+)/)
  if (canonicalUserListMatch && !RESERVED_WEB_ROOTS.has(canonicalUserListMatch[1])) {
    return `/lists/${canonicalUserListMatch[2]}`
  }

  const canonicalUserReleaseMatch = path.match(/^\/([^/]+)\/release\/([^/]+)/)
  if (canonicalUserReleaseMatch && !RESERVED_WEB_ROOTS.has(canonicalUserReleaseMatch[1])) {
    return `/releases/${canonicalUserReleaseMatch[2]}`
  }

  const canonicalUserStatsMatch = path.match(/^\/([^/]+)\/stats$/)
  if (canonicalUserStatsMatch && !RESERVED_WEB_ROOTS.has(canonicalUserStatsMatch[1])) {
    return `/stats/${canonicalUserStatsMatch[1]}`
  }

  const canonicalUserTagMatch = path.match(/^\/([^/]+)\/tag\/([^/]+)$/)
  if (canonicalUserTagMatch && !RESERVED_WEB_ROOTS.has(canonicalUserTagMatch[1])) {
    return `/tag/${canonicalUserTagMatch[2]}?username=${encodeURIComponent(canonicalUserTagMatch[1])}`
  }

  const tagMatch = path.match(/^\/tag\/([^/]+)$/)
  if (tagMatch) {
    return `/tag/${tagMatch[1]}`
  }

  const reviewMatch = path.match(/^\/reviews\/([^/]+)/)
  if (reviewMatch) {
    return `/reviews/${reviewMatch[1]}`
  }

  const userMatch = path.match(/^\/users\/([^/]+)/)
  if (userMatch) {
    return `/users/${userMatch[1]}`
  }

  if (path === '/profile' || path === '/settings') {
    return path === '/settings' ? '/profile/settings' : '/profile'
  }

  if (path === '/notifications' || path === '/activity' || path === '/diary') {
    return '/activity'
  }

  if (path === '/lists') {
    return '/lists'
  }

  if (path === '/explore' || path === '/charts' || path === '/search' || path === '/tags') {
    return '/explore'
  }

  const canonicalUserMatch = path.match(/^\/([^/]+)$/)
  if (canonicalUserMatch && !RESERVED_WEB_ROOTS.has(canonicalUserMatch[1])) {
    return `/users/${canonicalUserMatch[1]}`
  }

  return null
}
