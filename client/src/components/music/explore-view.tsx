'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { CalendarDays, ListMusic, MessageCircle, Search, Star, UserPlus } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ListCard } from '@/components/lists/list-card'
import { ListLikeButton } from '@/components/lists/list-like-button'
import { ArtistCreditLine } from '@/components/music/artist-credit-line'
import { CoverArt } from '@/components/music/cover-art'
import { LetterboxdStars } from '@/components/music/letterboxd-stars'
import { ReviewCard } from '@/components/music/review-card'
import { FollowButton } from '@/components/profile/follow-button'
import { UserAvatar } from '@/components/profile/user-avatar'
import { getRankedLists, searchUsers } from '@/lib/auth-api'
import { getRecentDiaryEntries, getRecentReviews, getReleases } from '@/lib/music-api'
import { releaseHref, userHref } from '@/lib/routes'
import { formatDate } from '@/lib/utils'
import { useAuthStore } from '@/store/auth-store'
import type {
  DiaryEntry,
  List,
  ListDiscoverySort,
  Release,
  ReleaseCatalogFilters,
  ReleaseCatalogSort,
  Review,
  User,
} from '@/types'

type ExploreTab = 'releases' | 'members' | 'lists' | 'reviews' | 'diary'

const tabs: Array<{ value: ExploreTab; label: string }> = [
  { value: 'releases', label: 'Releases' },
  { value: 'members', label: 'Members' },
  { value: 'lists', label: 'Lists' },
  { value: 'reviews', label: 'Reviews' },
  { value: 'diary', label: 'Diary' },
]

const decadeOptions = [
  { value: '', label: 'Any decade' },
  { value: '2020s', label: '2020s' },
  { value: '2010s', label: '2010s' },
  { value: '2000s', label: '2000s' },
  { value: '1990s', label: '1990s' },
  { value: '1980s', label: '1980s' },
  { value: '1970s', label: '1970s' },
]

const genreOptions = [
  { value: '', label: 'Any genre' },
  { value: 'pop', label: 'Pop' },
  { value: 'hip hop', label: 'Hip hop' },
  { value: 'r&b', label: 'R&B' },
  { value: 'rock', label: 'Rock' },
  { value: 'jazz', label: 'Jazz' },
  { value: 'electronic', label: 'Electronic' },
  { value: 'ethiopian', label: 'Ethiopian' },
]

const releaseSortOptions: Array<{ value: ReleaseCatalogSort; label: string }> = [
  { value: 'popular', label: 'Popular' },
  { value: 'rating', label: 'Rating' },
  { value: 'recent', label: 'New' },
  { value: 'name', label: 'Name' },
]

function formatCompactCount(value: number) {
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: value >= 1000 ? 1 : 0,
  }).format(value)
}

export function ExploreView() {
  const searchParams = useSearchParams()
  const initialQuery = searchParams.get('q') || ''
  const user = useAuthStore((state) => state.user)
  const [activeTab, setActiveTab] = useState<ExploreTab>('releases')
  const [releaseQueryDraft, setReleaseQueryDraft] = useState(initialQuery)
  const [releaseFilters, setReleaseFilters] = useState<ReleaseCatalogFilters>({
    query: initialQuery,
    decade: '',
    genre: '',
    type: undefined,
    sort: 'popular',
    limit: 30,
    offset: 0,
  })
  const [releases, setReleases] = useState<Release[]>([])
  const [releaseTotal, setReleaseTotal] = useState(0)
  const [memberQuery, setMemberQuery] = useState(initialQuery)
  const [members, setMembers] = useState<User[]>([])
  const [membersTotal, setMembersTotal] = useState(0)
  const [listSort, setListSort] = useState<ListDiscoverySort>('popular')
  const [lists, setLists] = useState<List[]>([])
  const [listsTotal, setListsTotal] = useState(0)
  const [reviews, setReviews] = useState<Review[]>([])
  const [reviewsTotal, setReviewsTotal] = useState(0)
  const [diary, setDiary] = useState<DiaryEntry[]>([])
  const [diaryTotal, setDiaryTotal] = useState(0)
  const [loading, setLoading] = useState<ExploreTab | null>('releases')
  const [error, setError] = useState<string | null>(null)

  const canLoadMoreReleases = releases.length < releaseTotal
  const canLoadMoreMembers = members.length < membersTotal && memberQuery.trim().length > 0
  const canLoadMoreLists = lists.length < listsTotal
  const canLoadMoreReviews = reviews.length < reviewsTotal
  const canLoadMoreDiary = diary.length < diaryTotal

  useEffect(() => {
    const q = searchParams.get('q') || ''
    setReleaseQueryDraft(q)
    setReleaseFilters((current) => (current.query === q ? current : { ...current, query: q, offset: 0 }))
    if (q) {
      setMemberQuery(q)
    }
  }, [searchParams])

  useEffect(() => {
    void loadReleases({ ...releaseFilters, offset: 0 }, false)
  }, [releaseFilters.query, releaseFilters.decade, releaseFilters.genre, releaseFilters.type, releaseFilters.sort])

  useEffect(() => {
    if (activeTab === 'members' && memberQuery.trim() && !members.length) {
      void loadMembers(memberQuery, 0, false)
    }
    if (activeTab === 'lists' && !lists.length) {
      void loadLists(listSort, 0, false)
    }
    if (activeTab === 'reviews' && !reviews.length) {
      void loadReviews(0, false)
    }
    if (activeTab === 'diary' && !diary.length) {
      void loadDiary(0, false)
    }
  }, [activeTab])

  useEffect(() => {
    if (activeTab === 'lists') {
      void loadLists(listSort, 0, false)
    }
  }, [listSort])

  async function loadReleases(filters: ReleaseCatalogFilters, append: boolean) {
    setLoading('releases')
    setError(null)
    try {
      const response = await getReleases(filters)
      setReleases((current) => (append ? [...current, ...(response?.data || [])] : response?.data || []))
      setReleaseTotal(response?.pagination.total || 0)
      setReleaseFilters((current) => ({ ...current, offset: filters.offset || 0 }))
    } catch {
      setError('Unable to load releases right now.')
    } finally {
      setLoading(null)
    }
  }

  async function loadMembers(query: string, offset: number, append: boolean) {
    const normalized = query.trim()
    if (!normalized) {
      setMembers([])
      setMembersTotal(0)
      return
    }

    setLoading('members')
    setError(null)
    try {
      const response = await searchUsers(normalized, 20, offset)
      setMembers((current) => (append ? [...current, ...response.data] : response.data))
      setMembersTotal(response.pagination.total)
    } catch {
      setError('Unable to search members right now.')
    } finally {
      setLoading(null)
    }
  }

  async function loadLists(sort: ListDiscoverySort, offset: number, append: boolean) {
    if (sort === 'network' && !user) {
      setLists([])
      setListsTotal(0)
      setError('Sign in and follow members to browse network lists.')
      return
    }

    setLoading('lists')
    setError(null)
    try {
      const response = await getRankedLists(sort, 12, offset)
      setLists((current) => (append ? [...current, ...response.data] : response.data))
      setListsTotal(response.pagination.total)
    } catch {
      setLists([])
      setListsTotal(0)
      setError(sort === 'network' ? 'Sign in and follow members to browse network lists.' : 'Unable to load lists right now.')
    } finally {
      setLoading(null)
    }
  }

  async function loadReviews(offset: number, append: boolean) {
    setLoading('reviews')
    setError(null)
    try {
      const response = await getRecentReviews(12, offset)
      setReviews((current) => (append ? [...current, ...(response?.data || [])] : response?.data || []))
      setReviewsTotal(response?.pagination.total || 0)
    } catch {
      setError('Unable to load reviews right now.')
    } finally {
      setLoading(null)
    }
  }

  async function loadDiary(offset: number, append: boolean) {
    setLoading('diary')
    setError(null)
    try {
      const response = await getRecentDiaryEntries(12, offset)
      setDiary((current) => (append ? [...current, ...(response?.data || [])] : response?.data || []))
      setDiaryTotal(response?.pagination.total || 0)
    } catch {
      setError('Unable to load diary entries right now.')
    } finally {
      setLoading(null)
    }
  }

  function handleReleaseSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setReleaseFilters((current) => ({ ...current, query: releaseQueryDraft.trim(), offset: 0 }))
  }

  function handleMemberSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void loadMembers(memberQuery, 0, false)
  }

  function handleReviewChange(nextReview: Review) {
    setReviews((current) => current.map((review) => (review.id === nextReview.id ? nextReview : review)))
  }

  function handleLoadMore() {
    if (activeTab === 'releases' && canLoadMoreReleases) {
      void loadReleases({ ...releaseFilters, offset: releases.length }, true)
    }
    if (activeTab === 'members' && canLoadMoreMembers) {
      void loadMembers(memberQuery, members.length, true)
    }
    if (activeTab === 'lists' && canLoadMoreLists) {
      void loadLists(listSort, lists.length, true)
    }
    if (activeTab === 'reviews' && canLoadMoreReviews) {
      void loadReviews(reviews.length, true)
    }
    if (activeTab === 'diary' && canLoadMoreDiary) {
      void loadDiary(diary.length, true)
    }
  }

  const canLoadMore = useMemo(() => {
    if (activeTab === 'releases') return canLoadMoreReleases
    if (activeTab === 'members') return canLoadMoreMembers
    if (activeTab === 'lists') return canLoadMoreLists
    if (activeTab === 'reviews') return canLoadMoreReviews
    return canLoadMoreDiary
  }, [activeTab, canLoadMoreDiary, canLoadMoreLists, canLoadMoreMembers, canLoadMoreReleases, canLoadMoreReviews])

  return (
    <main
      className="min-h-screen text-[#99aabb]"
      style={{
        backgroundColor: '#14181c',
        backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 220px)',
      }}
    >
      <div className="mx-auto max-w-[950px] px-4 py-8 pb-16 sm:px-6">
        <header className="border-b border-[#2c3440] pb-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#667788]">Explore</p>
          <h1 className="mt-1.5 font-['TiemposTextWeb',_Georgia,_serif] text-[30px] font-bold leading-tight text-white">
            Browse the community
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#99aabb]">
            Find releases, members, lists, reviews, and diary activity from across Zeማa.
          </p>
        </header>

        <nav className="mt-4 border-b border-[#2c3440]" aria-label="Explore categories">
          <div className="flex gap-6 overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setActiveTab(tab.value)}
                className={
                  activeTab === tab.value
                    ? 'border-b-2 border-[#00c030] py-3 text-xs font-bold uppercase tracking-[0.12em] text-white'
                    : 'border-b-2 border-transparent py-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#667788] transition hover:text-white'
                }
              >
                {tab.label}
              </button>
            ))}
          </div>
        </nav>

        {error ? (
          <p className="mt-5 rounded-[3px] border border-[#ff8000]/40 bg-[#ff8000]/10 px-4 py-3 text-sm text-[#ffd2a6]">
            {error}
          </p>
        ) : null}

        <div className="mt-6">
          {activeTab === 'releases' ? (
            <section>
              <FilterBar>
                <form onSubmit={handleReleaseSearch} className="flex min-w-[220px] flex-1 items-end gap-2">
                  <label className="block flex-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#667788]">
                    Search
                    <span className="relative mt-1.5 block">
                      <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#667788]" />
                      <input
                        value={releaseQueryDraft}
                        onChange={(event) => setReleaseQueryDraft(event.target.value)}
                        placeholder="Title or artist..."
                        className="h-9 w-full rounded-[3px] border border-[#445566] bg-[#14181c] pl-8 pr-3 text-xs normal-case tracking-normal text-white placeholder:text-[#667788] outline-none focus:border-[#00c030]"
                      />
                    </span>
                  </label>
                  <button
                    type="submit"
                    className="h-9 rounded-[3px] bg-[#00c030] px-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629]"
                  >
                    Filter
                  </button>
                </form>
                <FilterSelect
                  label="Decade"
                  value={releaseFilters.decade || ''}
                  onChange={(value) => setReleaseFilters((current) => ({ ...current, decade: value, offset: 0 }))}
                  options={decadeOptions}
                />
                <FilterSelect
                  label="Genre"
                  value={releaseFilters.genre || ''}
                  onChange={(value) => setReleaseFilters((current) => ({ ...current, genre: value, offset: 0 }))}
                  options={genreOptions}
                />
                <FilterSelect
                  label="Format"
                  value={releaseFilters.type || ''}
                  onChange={(value) =>
                    setReleaseFilters((current) => ({
                      ...current,
                      type: value ? (value as Release['type']) : undefined,
                      offset: 0,
                    }))
                  }
                  options={[
                    { value: '', label: 'Any format' },
                    { value: 'ALBUM', label: 'Albums' },
                    { value: 'EP', label: 'EPs' },
                    { value: 'SINGLE', label: 'Singles' },
                    { value: 'MIXTAPE', label: 'Mixtapes' },
                  ]}
                />
                <FilterSelect
                  label="Sort"
                  value={releaseFilters.sort || 'popular'}
                  onChange={(value) =>
                    setReleaseFilters((current) => ({ ...current, sort: value as ReleaseCatalogSort, offset: 0 }))
                  }
                  options={releaseSortOptions}
                />
              </FilterBar>

              <ReleasePosterGrid releases={releases} loading={loading === 'releases'} />
            </section>
          ) : null}

          {activeTab === 'members' ? (
            <section>
              <form onSubmit={handleMemberSearch} className="flex flex-col gap-3 border-b border-[#2c3440] pb-5 sm:flex-row">
                <input
                  value={memberQuery}
                  onChange={(event) => setMemberQuery(event.target.value)}
                  placeholder="Search members by username or display name"
                  className="h-9 flex-1 rounded-[3px] border border-[#445566] bg-[#14181c] px-3 text-sm text-white placeholder:text-[#667788] outline-none focus:border-[#00c030]"
                />
                <button
                  type="submit"
                  className="h-9 rounded-[3px] bg-[#00c030] px-4 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629]"
                >
                  Search Members
                </button>
              </form>
              <div className="mt-4 grid gap-x-6 md:grid-cols-2">
                {members.length ? (
                  members.map((member) => <MemberRow key={member.id} member={member} currentUserId={user?.id} />)
                ) : (
                  <EmptyState icon={<UserPlus className="h-4 w-4" />} text="Search for members to follow and explore their music life." />
                )}
              </div>
            </section>
          ) : null}

          {activeTab === 'lists' ? (
            <section>
              <FilterBar>
                <SegmentedButton value="popular" active={listSort === 'popular'} onClick={() => setListSort('popular')}>
                  Popular
                </SegmentedButton>
                <SegmentedButton value="recent" active={listSort === 'recent'} onClick={() => setListSort('recent')}>
                  Recent
                </SegmentedButton>
                <SegmentedButton value="network" active={listSort === 'network'} onClick={() => setListSort('network')}>
                  Your Network
                </SegmentedButton>
              </FilterBar>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {lists.length ? (
                  lists.map((list) => (
                    <ListCard
                      key={list.id}
                      list={list}
                      action={
                        <ListLikeButton
                          listId={list.id}
                          ownerId={list.user.id}
                          initialLikesCount={list.likesCount}
                          initialIsLiked={list.isLiked}
                        />
                      }
                    />
                  ))
                ) : (
                  <EmptyState icon={<ListMusic className="h-4 w-4" />} text="No lists match this view yet." />
                )}
              </div>
            </section>
          ) : null}

          {activeTab === 'reviews' ? (
            <section className="divide-y divide-[#2c3440]">
              {reviews.length ? (
                reviews.map((review) => (
                  <ReviewCard key={review.id} review={review} onReviewChange={handleReviewChange} />
                ))
              ) : (
                <EmptyState icon={<MessageCircle className="h-4 w-4" />} text="No reviews yet." />
              )}
            </section>
          ) : null}

          {activeTab === 'diary' ? (
            <section className="divide-y divide-[#2c3440]">
              {diary.length ? (
                diary.map((entry) => <DiaryEntryRow key={entry.id} entry={entry} />)
              ) : (
                <EmptyState icon={<CalendarDays className="h-4 w-4" />} text="No diary activity yet." />
              )}
            </section>
          ) : null}

          {loading === activeTab ? (
            <div className="mt-6 flex items-center gap-2 text-xs text-[#99aabb]">
              <BrandLoader className="h-4 w-auto" />
              Loading...
            </div>
          ) : null}

          {canLoadMore ? (
            <button
              type="button"
              onClick={handleLoadMore}
              disabled={loading !== null}
              className="mt-6 inline-flex items-center gap-2 rounded-[3px] border border-[#303840] bg-[#283038] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#99aabb] transition hover:text-white disabled:opacity-60"
            >
              {loading ? <BrandLoader className="h-3.5 w-auto" /> : null}
              Load more
            </button>
          ) : null}
        </div>
      </div>
    </main>
  )
}

function FilterBar({ children }: { children: ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-end gap-3 border-b border-[#2c3440] pb-5">{children}</div>
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: Array<{ value: string; label: string }>
}) {
  return (
    <label className="block min-w-[130px] text-[11px] font-semibold uppercase tracking-[0.12em] text-[#667788]">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1.5 h-9 w-full rounded-[3px] border border-[#445566] bg-[#1f2b38] px-2.5 text-xs normal-case tracking-normal text-[#d8e0e8] outline-none focus:border-[#00c030]"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} className="bg-[#14181c] text-white">
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}

function SegmentedButton({
  active,
  onClick,
  children,
}: {
  value: string
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        active
          ? 'rounded-[3px] bg-[#00c030] px-3.5 py-1.5 text-xs font-bold text-white'
          : 'rounded-[3px] border border-[#2c3440] bg-[#1f2b38] px-3.5 py-1.5 text-xs font-semibold text-[#99aabb] transition hover:text-white'
      }
    >
      {children}
    </button>
  )
}

function ReleasePosterGrid({ releases, loading }: { releases: Release[]; loading: boolean }) {
  if (!releases.length && !loading) {
    return <EmptyState icon={<Star className="h-4 w-4" />} text="No releases match these filters." />
  }

  return (
    <div className="grid grid-cols-2 gap-x-3.5 gap-y-6 sm:grid-cols-4 md:grid-cols-5">
      {releases.map((release) => (
        <ExploreReleaseCard key={release.id} release={release} />
      ))}
    </div>
  )
}

function ExploreReleaseCard({ release }: { release: Release }) {
  return (
    <div className="min-w-0">
      <Link href={releaseHref(release)} className="group block">
        <div className="overflow-hidden rounded-[3px] border border-[#2c3440] bg-[#1f2b38] transition group-hover:border-[#00c030]">
          <CoverArt title={release.title} artworkUrl={release.artworkUrl} className="rounded-none" />
        </div>
        <p className="mt-1.5 truncate text-[13px] font-bold text-[#def] transition group-hover:text-[#40bcf4]">
          {release.title}
        </p>
      </Link>
      <ArtistCreditLine credits={release.artistCredits} className="mt-0.5 block truncate text-[11px] text-[#89a]" />
      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#667788]">
        {typeof release.averageRating === 'number' && release.averageRating > 0 ? (
          <LetterboxdStars value={release.averageRating} />
        ) : null}
        <span>{formatCompactCount(release.counts?.logs || 0)} logs</span>
      </div>
    </div>
  )
}

function MemberRow({ member, currentUserId }: { member: User; currentUserId?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[#2c3440] py-3.5">
      <Link href={userHref(member)} className="flex min-w-0 items-center gap-3">
        <UserAvatar user={member} className="h-11 w-11" textClassName="text-xs" />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-white hover:text-[#40bcf4]">{member.displayName || member.username}</p>
          <p className="truncate text-xs text-[#667788]">@{member.username}</p>
          <p className="mt-0.5 text-[11px] text-[#99aabb]">
            {formatCompactCount(member.counts?.followers || 0)} followers · {formatCompactCount(member.counts?.reviews || 0)} reviews
          </p>
        </div>
      </Link>
      {currentUserId && currentUserId !== member.id ? (
        <FollowButton userId={member.id} initialIsFollowing={Boolean(member.isFollowing)} />
      ) : null}
    </div>
  )
}

function DiaryEntryRow({ entry }: { entry: DiaryEntry }) {
  const activeRating = entry.rating?.value ?? null
  return (
    <article className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3 py-4 sm:grid-cols-[4rem_minmax(0,1fr)_auto]">
      <Link href={releaseHref(entry.release)} className="overflow-hidden rounded-[2px] border border-[#2c3440]">
        <CoverArt title={entry.release.title} artworkUrl={entry.release.artworkUrl} className="rounded-none" />
      </Link>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#667788]">
          <span>{formatDate(entry.listenedAt)}</span>
          {entry.user ? (
            <Link href={userHref(entry.user)} className="font-semibold text-[#40bcf4] hover:text-white">
              {entry.user.displayName || entry.user.username}
            </Link>
          ) : null}
        </div>
        <Link
          href={releaseHref(entry.release)}
          className="mt-0.5 block truncate font-['TiemposTextWeb',_Georgia,_serif] text-[17px] font-bold text-white transition hover:text-[#40bcf4]"
        >
          {entry.release.title}
        </Link>
        <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#99aabb]">
          {entry.notes || entry.review?.content || 'Logged in the community diary.'}
        </p>
      </div>
      {activeRating ? (
        <div className="hidden self-start pt-1 sm:block">
          <LetterboxdStars value={activeRating} />
        </div>
      ) : null}
    </article>
  )
}

function EmptyState({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="col-span-full flex items-center gap-3 rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/40 px-4 py-5 text-sm text-[#99aabb]">
      <span className="text-[#667788]">{icon}</span>
      {text}
    </div>
  )
}
