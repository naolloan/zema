'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Search, UserPlus, UsersRound } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { FollowButton } from '@/components/profile/follow-button'
import { UserAvatar } from '@/components/profile/user-avatar'
import { getMemberDirectory } from '@/lib/auth-api'
import { userHref, userSectionHref } from '@/lib/routes'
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
    setMembers((current) => current.map((member) => (member.id === memberId ? { ...member, ...state } : member)))
  }

  return (
    <main
      className="min-h-screen text-[#99aabb]"
      style={{
        backgroundColor: '#14181c',
        backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 220px)',
      }}
    >
      <div className="mx-auto flex max-w-[950px] flex-col gap-7 px-4 py-8 pb-16 sm:px-6">
        <header className="border-b border-[#2c3440] pb-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#667788]">Members</p>
          <h1 className="mt-1.5 font-['TiemposTextWeb',_Georgia,_serif] text-[30px] font-bold leading-tight text-white">
            Find listeners to follow
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#99aabb]">
            Search listeners, follow taste you trust, and keep your activity feed alive.
          </p>
        </header>

        <section className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/65 p-4">
          <div className="grid gap-3 md:grid-cols-[1fr_auto]">
            <label className="relative block">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667788]" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by username or display name"
                className="h-9 w-full rounded-[3px] border border-[#445566] bg-[#14181c] pl-9 pr-3 text-sm text-white placeholder:text-[#667788] outline-none focus:border-[#00c030]"
              />
            </label>
            <div className="inline-flex w-fit rounded-[3px] border border-[#2c3440] bg-[#14181c] p-0.5">
              {MEMBER_SORTS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setSort(item.value)}
                  className={
                    sort === item.value
                      ? 'rounded-[2px] bg-[#00c030] px-3.5 py-1.5 text-xs font-bold text-white'
                      : 'rounded-[2px] px-3.5 py-1.5 text-xs font-semibold text-[#99aabb] transition hover:text-white'
                  }
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <p className="mt-2.5 text-xs text-[#667788]">{activeSort.description}</p>
        </section>

        {sort === 'network' && hydrated && !user ? (
          <section className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/40 p-6 text-sm text-[#99aabb]">
            <Link href="/auth/login" className="font-semibold text-[#40bcf4] hover:text-white">
              Sign in
            </Link>{' '}
            to browse your network.
          </section>
        ) : error ? (
          <section className="rounded-[3px] border border-[#ff8000]/40 bg-[#ff8000]/10 p-5 text-sm text-[#ffd2a6]">
            {error}
          </section>
        ) : loading ? (
          <div className="flex min-h-[30vh] items-center justify-center text-[#99aabb]">
            <BrandLoader className="h-5 w-auto" />
          </div>
        ) : members.length ? (
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {members.map((member) => {
              const memberHref = userHref(member)
              return (
                <article
                  key={member.id}
                  className="flex flex-col justify-between gap-4 rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/65 p-4 transition-colors hover:border-[#445566]"
                >
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <Link href={memberHref} className="shrink-0">
                        <UserAvatar user={member} className="h-12 w-12" textClassName="text-sm" />
                      </Link>
                      <div className="min-w-0">
                        <Link
                          href={memberHref}
                          className="block truncate text-[16px] font-bold text-white transition hover:text-[#40bcf4]"
                        >
                          {member.displayName || member.username}
                        </Link>
                        <p className="truncate text-xs text-[#667788]">@{member.username}</p>
                      </div>
                    </div>

                    <p className="line-clamp-2 min-h-[2.5rem] text-xs leading-5 text-[#99aabb]">
                      {member.bio || `Joined ${formatDate(member.createdAt)}.`}
                    </p>

                    <div className="grid grid-cols-3 gap-2 border-y border-[#2c3440] py-2.5 text-center">
                      <Link href={userSectionHref(member, 'followers')} className="group">
                        <p className="text-sm font-bold text-white group-hover:text-[#40bcf4]">
                          {formatCompactCount(member.counts?.followers)}
                        </p>
                        <p className="text-[10px] uppercase tracking-[0.12em] text-[#667788]">Followers</p>
                      </Link>
                      <Link href={userSectionHref(member, 'following')} className="group">
                        <p className="text-sm font-bold text-white group-hover:text-[#40bcf4]">
                          {formatCompactCount(member.counts?.following)}
                        </p>
                        <p className="text-[10px] uppercase tracking-[0.12em] text-[#667788]">Following</p>
                      </Link>
                      <Link href={userSectionHref(member, 'reviews')} className="group">
                        <p className="text-sm font-bold text-white group-hover:text-[#40bcf4]">
                          {formatCompactCount(member.counts?.reviews)}
                        </p>
                        <p className="text-[10px] uppercase tracking-[0.12em] text-[#667788]">Reviews</p>
                      </Link>
                    </div>

                    <div className="min-h-[2.25rem]">
                      {member.recentActivity ? (
                        <Link
                          href={member.recentActivity.targetUrl}
                          className="inline-flex items-start gap-2 text-xs leading-5 text-[#99aabb] transition hover:text-white"
                        >
                          <UsersRound className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#40bcf4]" />
                          <span className="line-clamp-2">{member.recentActivity.text}</span>
                        </Link>
                      ) : (
                        <p className="inline-flex items-center gap-1.5 text-xs text-[#667788]">
                          <UserPlus className="h-3.5 w-3.5" />
                          No recent activity yet.
                        </p>
                      )}
                    </div>
                  </div>

                  {user?.id !== member.id ? (
                    hydrated && user ? (
                      <FollowButton
                        userId={member.id}
                        initialIsFollowing={Boolean(member.isFollowing)}
                        onRelationshipChange={(state) => updateRelationship(member.id, state)}
                      />
                    ) : (
                      <Link
                        href="/auth/login"
                        className="inline-flex items-center justify-center rounded-[3px] border border-[#445566] bg-[#2c3440] px-3 py-1.5 text-xs font-semibold text-[#d8e0e8] transition hover:text-white"
                      >
                        Sign in to follow
                      </Link>
                    )
                  ) : null}
                </article>
              )
            })}
          </section>
        ) : (
          <section className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/40 p-6 text-sm text-[#99aabb]">
            No members matched that view.
          </section>
        )}

        {!loading && members.length < total ? (
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={loadingMore}
            className="w-fit rounded-[3px] border border-[#303840] bg-[#283038] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#99aabb] transition hover:text-white disabled:opacity-60"
          >
            {loadingMore ? 'Loading...' : 'Load more members'}
          </button>
        ) : null}
      </div>
    </main>
  )
}
