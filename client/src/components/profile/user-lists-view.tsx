'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ListCard } from '@/components/lists/list-card'
import { ListLikeButton } from '@/components/lists/list-like-button'
import { getUserLists, getUserProfile } from '@/lib/auth-api'
import { userHref } from '@/lib/routes'
import type { List, Profile } from '@/types'

export function UserListsView({ userId }: { userId: string }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [lists, setLists] = useState<List[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadLists() {
      if (!userId) {
        return
      }

      setLoading(true)
      try {
        const [profileData, listData] = await Promise.all([
          getUserProfile(userId),
          getUserLists(userId, 50),
        ])
        setProfile(profileData)
        setLists(listData.data)
      } catch {
        setProfile(null)
      } finally {
        setLoading(false)
      }
    }

    void loadLists()
  }, [userId])

  if (loading) {
    return (
      <main className="min-h-screen bg-[#14181c] text-[#99aabb]">
        <div className="mx-auto flex min-h-[70vh] max-w-[950px] items-center justify-center px-4 py-10 sm:px-6">
          <BrandLoader className="h-5 w-auto" />
        </div>
      </main>
    )
  }

  if (!profile) {
    return (
      <main className="min-h-screen bg-[#14181c] text-[#99aabb]">
        <div className="mx-auto max-w-[950px] px-4 py-12 sm:px-6">
          <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 p-8 text-white">
            <h1 className="font-['TiemposTextWeb',_Georgia,_serif] text-3xl font-bold">User not found</h1>
          </div>
        </div>
      </main>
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
      <div className="mx-auto flex max-w-[950px] flex-col gap-7 px-4 py-8 pb-16 sm:px-6">
        <div>
          <Link
            href={userHref(profile)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-[#667788] transition hover:text-[#40bcf4]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to profile
          </Link>
        </div>

        <header className="border-b border-[#456] pb-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#40bcf4]">Lists by</p>
          <h1 className="mt-1 font-['TiemposTextWeb',_Georgia,_serif] text-[28px] font-bold text-white">
            {profile.displayName || profile.username}
          </h1>
          <p className="mt-1 text-sm text-[#99aabb]">Public collections from this listener.</p>
        </header>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
            <div className="col-span-full rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/40 p-6 text-sm text-[#99aabb]">
              No public lists yet.
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
