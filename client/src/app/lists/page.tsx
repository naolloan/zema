'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Plus } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ListCard } from '@/components/lists/list-card'
import { ListLikeButton } from '@/components/lists/list-like-button'
import { OfficialListCard } from '@/components/lists/official-list-card'
import { getRankedLists } from '@/lib/auth-api'
import { getDynamicListDefinitions, getOfficialListPreviews } from '@/lib/music-api'
import { useAuthStore } from '@/store/auth-store'
import type { List, ListDiscoverySort, Release } from '@/types'

const COMMUNITY_SORTS: Array<{ value: ListDiscoverySort; label: string }> = [
  { value: 'popular', label: 'Popular' },
  { value: 'recent', label: 'Recent' },
  { value: 'network', label: 'Your network' },
]

export default function ListsPage() {
  const { user, hydrated, hydrate } = useAuthStore((state) => ({
    user: state.user,
    hydrated: state.hydrated,
    hydrate: state.hydrate,
  }))
  const officialLists = getDynamicListDefinitions()
  const liveOfficialLists = officialLists.filter((list) => list.status === 'live')
  const featuredLists = liveOfficialLists.filter((list) =>
    ['top-250-community-canon', 'top-250-albums', 'top-250-songs'].includes(list.slug),
  )
  const [communitySort, setCommunitySort] = useState<ListDiscoverySort>('popular')
  const [communityLists, setCommunityLists] = useState<List[]>([])
  const [communityTotal, setCommunityTotal] = useState(0)
  const [officialPreviews, setOfficialPreviews] = useState<Record<string, Release[]>>({})
  const [loading, setLoading] = useState(true)
  const [communityError, setCommunityError] = useState<string | null>(null)

  useEffect(() => {
    if (!hydrated) {
      hydrate()
    }
  }, [hydrate, hydrated])

  useEffect(() => {
    async function loadCommunityLists() {
      if (!hydrated) {
        return
      }
      if (communitySort === 'network' && !user) {
        setCommunityLists([])
        setCommunityTotal(0)
        setCommunityError(null)
        setLoading(false)
        return
      }

      setLoading(true)
      setCommunityError(null)
      try {
        const response = await getRankedLists(communitySort, 12, 0)
        setCommunityLists(response.data)
        setCommunityTotal(response.pagination.total)
      } catch {
        setCommunityLists([])
        setCommunityTotal(0)
        setCommunityError('Community lists could not be loaded. Please try again.')
      } finally {
        setLoading(false)
      }
    }

    void loadCommunityLists()
  }, [communitySort, hydrated, user])

  useEffect(() => {
    async function loadOfficialPreviews() {
      const previews = await getOfficialListPreviews(4)
      setOfficialPreviews(
        Object.fromEntries(
          featuredLists.map((definition) => [
            definition.slug,
            previews[definition.slug]?.items.map((item) => item.release) || [],
          ]),
        ) as Record<string, Release[]>,
      )
    }

    void loadOfficialPreviews()
  }, [])

  function renderOfficialCards(items: typeof officialLists) {
    return (
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((list) => (
          <OfficialListCard
            key={list.slug}
            definition={list}
            previewReleases={officialPreviews[list.slug] || []}
          />
        ))}
      </div>
    )
  }

  function renderCommunityLists(items: List[], emptyMessage: string) {
    if (loading) {
      return (
        <div className="mt-4 flex min-h-[140px] items-center justify-center rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/40 text-[#99aabb]">
          <BrandLoader className="h-5 w-auto" />
        </div>
      )
    }

    if (!items.length) {
      return (
        <div className="mt-4 rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/40 p-6 text-sm text-[#99aabb]">
          {emptyMessage}
        </div>
      )
    }

    return (
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((list) => (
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
        ))}
      </div>
    )
  }

  return (
    <main
      className="min-h-screen text-[#99aabb]"
      style={{
        backgroundColor: '#14181c',
        backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 220px)',
      }}
    >
      <div className="mx-auto flex max-w-[950px] flex-col gap-10 px-4 py-8 pb-16 sm:px-6">
        <header className="flex flex-col gap-4 border-b border-[#2c3440] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#667788]">Lists</p>
            <h1 className="mt-1.5 font-['TiemposTextWeb',_Georgia,_serif] text-[30px] font-bold leading-tight text-white">
              Collect, curate, and share.
            </h1>
            <p className="mt-2 max-w-xl text-sm text-[#99aabb]">
              Albums, songs, and scenes sequenced by listeners—or ranked live by the community.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={user ? '/profile#manage-lists' : '/auth/login'}
              className="inline-flex items-center gap-1.5 rounded-[3px] bg-[#00c030] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629]"
            >
              <Plus className="h-3.5 w-3.5" />
              Start your own list
            </Link>
            <Link
              href="/lists/official"
              className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#445566] bg-[#2c3440] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#d8e0e8] transition hover:text-white"
            >
              Community charts
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </header>

        <section>
          <div className="flex items-baseline justify-between border-b border-[#456] pb-[6px]">
            <h2 className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#99aabb]">
              Official Charts
            </h2>
            <Link
              href="/lists/official"
              className="text-[11px] uppercase tracking-[0.08em] text-[#667788] transition hover:text-[#40bcf4]"
            >
              More
            </Link>
          </div>
          {renderOfficialCards(featuredLists)}
        </section>

        <section>
          <div className="flex flex-col gap-3 border-b border-[#456] pb-[8px] sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#99aabb]">
                Community Lists
                {communityTotal ? (
                  <span className="ml-2 text-[11px] normal-case tracking-normal text-[#667788]">
                    ({communityTotal.toLocaleString()} public)
                  </span>
                ) : null}
              </h2>
            </div>
            <div
              className="inline-flex w-fit rounded-[3px] border border-[#2c3440] bg-[#14181c] p-0.5"
              aria-label="Sort community lists"
            >
              {COMMUNITY_SORTS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setCommunitySort(option.value)}
                  aria-pressed={communitySort === option.value}
                  className={
                    communitySort === option.value
                      ? 'rounded-[2px] bg-[#00c030] px-3 py-1 text-xs font-bold text-white'
                      : 'rounded-[2px] px-3 py-1 text-xs font-semibold text-[#99aabb] transition hover:text-white'
                  }
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {communitySort === 'network' && hydrated && !user ? (
            <div className="mt-4 rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/40 p-6 text-sm text-[#99aabb]">
              <Link href="/auth/login" className="font-semibold text-[#40bcf4] hover:text-white">
                Sign in
              </Link>{' '}
              to see new lists from people you follow.
            </div>
          ) : communityError ? (
            <div className="mt-4 rounded-[3px] border border-[#ff8000]/40 bg-[#ff8000]/10 p-5 text-sm text-[#ffd2a6]">
              {communityError}
            </div>
          ) : (
            renderCommunityLists(
              communityLists,
              communitySort === 'network'
                ? 'Nobody in your network has published a list yet.'
                : communitySort === 'recent'
                  ? 'No public lists have been published yet.'
                  : 'No public lists have gained community activity yet.',
            )
          )}
        </section>
      </div>
    </main>
  )
}
