'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Search, UserPlus, UsersRound } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { UserAvatar } from '@/components/profile/user-avatar'
import { FollowButton } from '@/components/profile/follow-button'
import { getMemberDirectory } from '@/lib/auth-api'
import { formatDate } from '@/lib/utils'
import { useAuthStore } from '@/store/auth-store'
import type { User } from '@/types'

type MemberSort = 'popular' | 'new' | 'network'

const MEMBER_SORTS: Array<{ value: MemberSort; label: string; description: string }> = [
  { value: 'popular', label: 'Popular', description: 'Members with the biggest audience.' },
  { value: 'new', label: 'New', description: 'Recently joined listeners.' },
  { value: 'network', label: 'Your network', description: 'People you already follow.' },
]

function formatCompactCount(value?: number) {
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: value && value >= 1000 ? 1 : 0,
  }).format(value || 0)
}

export default function MembersPage() {
  const { user, hydrated, hydrate } = useAuthStore((state) => ({
    user: state.user,
    hydrated: state.hydrated,
    hydrate: state.hydrate,
  }))
  const [members, setMembers] = useState<User[]>([])
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<MemberSort>('popular')
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!hydrated) hydrate()
  }, [hydrate, hydrated])

  const activeSort = useMemo(() => MEMBER_SORTS.find((item) => item.value === sort) || MEMBER_SORTS[0], [sort])

  useEffect(() => {
    const timer = setTimeout(async () => {
      setLoading(true)
      setError(null)
      try {
        const response = await getMemberDirectory(sort, 18, 0, query.trim() || undefined)
        setMembers(response.data)
        setTotal(response.pagination.total)
      } catch {
        setError('Unable to load members right now.')
      } finally {
        setLoading(false)
      }
    }, 220)

    return () => clearTimeout(timer)
  }, [query, sort])

  async function handleLoadMore() {
    if (loadingMore || members.length >= total) return
    setLoadingMore(true)
    try {
      const response = await getMemberDirectory(sort, 18, members.length, query.trim() || undefined)
      setMembers((current) => [...current, ...response.data])
      setTotal(response.pagination.total)
    } finally {
      setLoadingMore(false)
    }
  }

  function updateRelationship(memberId: string, state: { isFollowing: boolean; isFollowedBy: boolean; isFriend: boolean }) {
    setMembers((current) => current.map((member) => member.id === memberId ? { ...member, ...state } : member))
  }

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8">
      <section className="z-page-intro p-6 sm:p-8">
        <p className="z-kicker">Members</p>
        <h1 className="mt-4 font-['Georgia',_'Times_New_Roman',_serif] text-4xl text-white sm:text-5xl">Find your people</h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-[#89a]">
          Search listeners, follow interesting taste, and keep your homepage feed alive.
        </p>
      </section>

      <section className="z-panel p-4 sm:p-5">
        <div className="grid gap-3 lg:grid-cols-[1fr_auto]">
          <label className="relative block">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#678]" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by username or display name"
              className="z-input h-11 w-full border border-white/10 bg-[#14181c] pl-10 pr-4 text-sm text-white placeholder:text-white/38 outline-none focus:border-[#00c030]"
            />
          </label>
          <div className="inline-flex w-fit rounded border border-white/10 bg-[#14181c] p-1">
            {MEMBER_SORTS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setSort(item.value)}
                className={sort === item.value
                  ? 'rounded bg-[#00c030] px-4 py-2 text-sm font-semibold text-[#14181c]'
                  : 'rounded px-4 py-2 text-sm font-semibold text-white/58 transition hover:text-white'}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-3 text-sm text-[#678]">{activeSort.description}</p>
      </section>

      {sort === 'network' && hydrated && !user ? (
        <section className="z-panel p-6 text-sm text-[#89a]">
          <Link href="/auth/login" className="font-semibold text-[#40bcf4] hover:text-white">Sign in</Link>
          {' '}to browse your network.
        </section>
      ) : error ? (
        <section className="z-panel p-6 text-sm text-[#ff9a7d]">{error}</section>
      ) : loading ? (
        <div className="flex min-h-[36vh] items-center justify-center text-white/70">
          <BrandLoader className="h-5 w-auto" />
        </div>
      ) : members.length ? (
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {members.map((member) => (
            <article key={member.id} className="z-card flex flex-col gap-5 p-5">
              <div className="flex items-start gap-3">
                <UserAvatar user={member} className="h-14 w-14" textClassName="text-sm" />
                <div className="min-w-0">
                  <Link href={`/users/${member.id}`} className="block truncate text-lg font-semibold text-white transition hover:text-[#40bcf4]">
                    {member.displayName || member.username}
                  </Link>
                  <p className="text-sm text-[#678]">@{member.username}</p>
                </div>
              </div>

              <p className="line-clamp-2 min-h-[3rem] text-sm leading-6 text-[#9ab]">
                {member.bio || `Joined ${formatDate(member.createdAt)}.`}
              </p>

              <div className="grid grid-cols-3 gap-2 border-y border-white/10 py-3 text-center">
                <div>
                  <p className="text-sm font-semibold text-white">{formatCompactCount(member.counts?.followers)}</p>
                  <p className="text-[11px] uppercase tracking-[0.16em] text-[#678]">Followers</p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{formatCompactCount(member.counts?.following)}</p>
                  <p className="text-[11px] uppercase tracking-[0.16em] text-[#678]">Following</p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{formatCompactCount(member.counts?.reviews)}</p>
                  <p className="text-[11px] uppercase tracking-[0.16em] text-[#678]">Reviews</p>
                </div>
              </div>

              <div className="min-h-[2.5rem]">
                {member.recentActivity ? (
                  <Link href={member.recentActivity.targetUrl} className="inline-flex items-start gap-2 text-sm leading-6 text-[#89a] transition hover:text-white">
                    <UsersRound className="mt-1 h-4 w-4 shrink-0 text-[#40bcf4]" />
                    <span>{member.recentActivity.text}</span>
                  </Link>
                ) : (
                  <p className="inline-flex items-center gap-2 text-sm text-[#678]">
                    <UserPlus className="h-4 w-4" />
                    No recent activity yet.
                  </p>
                )}
              </div>

              {user?.id !== member.id ? (
                hydrated && user ? (
                  <FollowButton
                    userId={member.id}
                    initialIsFollowing={Boolean(member.isFollowing)}
                    onRelationshipChange={(state) => updateRelationship(member.id, state)}
                  />
                ) : (
                  <Link href="/auth/login" className="inline-flex items-center justify-center rounded border border-white/12 bg-white/[0.04] px-4 py-2 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/[0.08]">
                    Sign in to follow
                  </Link>
                )
              ) : null}
            </article>
          ))}
        </section>
      ) : (
        <section className="z-panel p-8 text-sm text-[#89a]">No members matched that view.</section>
      )}

      {!loading && members.length < total ? (
        <button
          type="button"
          onClick={handleLoadMore}
          disabled={loadingMore}
          className="w-fit rounded bg-[#00c030] px-5 py-3 text-sm font-semibold text-[#14181c] transition hover:bg-[#00a629] disabled:opacity-70"
        >
          {loadingMore ? 'Loading...' : 'Load more members'}
        </button>
      ) : null}
    </main>
  )
}
