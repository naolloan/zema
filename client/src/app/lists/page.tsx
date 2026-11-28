'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, AudioLines } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { OfficialListCard } from '@/components/lists/official-list-card'
import { getRankedLists } from '@/lib/auth-api'
import { ListCard } from '@/components/lists/list-card'
import { ListLikeButton } from '@/components/lists/list-like-button'
import { getDynamicListDefinitions, getOfficialListPreviews } from '@/lib/music-api'
import type { List, ListDiscoverySort, Release } from '@/types'
import { useAuthStore } from '@/store/auth-store'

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
  const featuredLists = liveOfficialLists.filter((list) => ['top-250-community-canon', 'top-250-albums', 'top-250-songs'].includes(list.slug))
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
      <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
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
        <div className="z-panel mt-8 flex min-h-[120px] items-center justify-center text-white/70">
          <BrandLoader className="h-5 w-auto" />
        </div>
      )
    }

    if (!items.length) {
      return (
        <div className="z-panel mt-8 p-6 text-sm text-white/60">
          {emptyMessage}
        </div>
      )
    }

    return (
      <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map((list) => (
          <ListCard
            key={list.id}
            list={list}
            action={<ListLikeButton listId={list.id} ownerId={list.user.id} initialLikesCount={list.likesCount} initialIsLiked={list.isLiked} />}
          />
        ))}
      </div>
    )
  }

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-12 px-4 py-10 sm:px-6 lg:px-8">
      <section className="z-page-intro p-6 text-white sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <p className="z-kicker inline-flex items-center gap-2"><AudioLines className="h-4 w-4" /> Lists</p>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl">Lists in rotation</h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-white/66">
              Albums, songs, and scenes sequenced by listeners—or ranked live by the community.
            </p>
          </div>
          <Link
            href="/lists/official"
            className="inline-flex items-center justify-center gap-2 rounded-md border border-white/14 bg-white/[0.04] px-5 py-3 text-sm font-semibold text-white transition hover:border-white/24 hover:bg-white/[0.07]"
          >
            Browse community charts
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <section>
        <div className="z-section-heading flex items-end justify-between gap-4">
          <div>
            <p className="z-kicker">Official lists</p>
            <h2 className="mt-2 text-3xl font-semibold text-white">Charts, updated live</h2>
          </div>
          <Link href="/lists/official" className="text-sm font-semibold text-[#8ecae6] transition hover:text-white">
            View all charts
          </Link>
        </div>
        {renderOfficialCards(featuredLists)}
      </section>

      <section>
        <div className="z-section-heading flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="z-kicker">Community lists</p>
            <h2 className="mt-2 text-3xl font-semibold text-white">
              {communitySort === 'popular'
                ? 'Most discussed and liked'
                : communitySort === 'recent'
                  ? 'New sequences from listeners'
                  : 'Lists from people you follow'}
            </h2>
            {communityTotal ? <p className="mt-2 text-sm text-white/48">{communityTotal} public lists</p> : null}
          </div>
          <div className="inline-flex w-fit rounded-md border border-white/10 bg-black/15 p-1" aria-label="Sort community lists">
            {COMMUNITY_SORTS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setCommunitySort(option.value)}
                aria-pressed={communitySort === option.value}
                className={communitySort === option.value
                  ? 'rounded bg-[#00c030] px-4 py-2 text-sm font-semibold text-[#14181c]'
                  : 'rounded px-4 py-2 text-sm font-semibold text-white/58 transition hover:text-white'}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        {communitySort === 'network' && hydrated && !user ? (
          <div className="z-panel mt-8 p-6 text-sm text-white/64">
            <Link href="/auth/login" className="font-semibold text-[#40bcf4] hover:text-white">Sign in</Link>
            {' '}to see new lists from people you follow.
          </div>
        ) : communityError ? (
          <div className="z-panel mt-8 p-6 text-sm text-[#ff9a7d]">{communityError}</div>
        ) : renderCommunityLists(
          communityLists,
          communitySort === 'network'
            ? 'Nobody in your network has published a list yet.'
            : communitySort === 'recent'
              ? 'No public lists have been published yet.'
              : 'No public lists have gained community activity yet.',
        )}
      </section>
    </main>
  )
}
