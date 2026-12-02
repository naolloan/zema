export function userHref(user: { id: string; username?: string | null }) {
  if (user.username) {
    return `/${encodeURIComponent(user.username)}`
  }
  return `/users/${encodeURIComponent(user.id)}`
}

export function userSectionHref(
  user: { id: string; username?: string | null },
  section: 'diary' | 'reviews' | 'lists' | 'likes' | 'followers' | 'following' | 'watchlist' | 'releases' | 'stats',
) {
  if (section === 'watchlist' || section === 'releases') {
    return `${userHref(user)}?tab=${section}`
  }
  if (user.username) {
    return `/${encodeURIComponent(user.username)}/${section}`
  }
  if (section === 'lists' || section === 'followers' || section === 'following') {
    return `/users/${encodeURIComponent(user.id)}/${section}`
  }
  return `/users/${encodeURIComponent(user.id)}?tab=${section}`
}

export function releaseHref(release: { id: string; slug?: string | null }) {
  return `/release/${encodeURIComponent(release.slug || release.id)}`
}

export function artistHref(artist: { id: string; slug?: string | null }) {
  return `/artist/${encodeURIComponent(artist.slug || artist.id)}`
}

export function listHref(list: {
  id: string
  slug?: string | null
  user?: { username?: string | null } | null
}) {
  if (list.user?.username && list.slug) {
    return `/${encodeURIComponent(list.user.username)}/list/${encodeURIComponent(list.slug)}`
  }
  return `/lists/${encodeURIComponent(list.slug || list.id)}`
}

export function reviewLikesHref(
  username: string,
  release: { id: string; slug?: string | null },
) {
  return `/${encodeURIComponent(username)}/release/${encodeURIComponent(release.slug || release.id)}/likes`
}

export function tagHref(tag: string, username?: string | null) {
  const normalized = tag.trim().toLowerCase()
  if (username) {
    return `/${encodeURIComponent(username)}/tag/${encodeURIComponent(normalized)}`
  }
  return `/tag/${encodeURIComponent(normalized)}`
}
