'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { FollowButton } from '@/components/profile/follow-button'
import { UserAvatar } from '@/components/profile/user-avatar'
import { getFollowers, getFollowing, getUserProfile } from '@/lib/auth-api'
import { userHref } from '@/lib/routes'
import { useAuthStore } from '@/store/auth-store'
import type { Profile, User } from '@/types'

interface RelationshipListViewProps {
  userId: string
  mode: 'followers' | 'following'
}

export function RelationshipListView({ userId, mode }: RelationshipListViewProps) {
  const { user, hydrated, hydrate } = useAuthStore((state) => ({
    user: state.user,
    hydrated: state.hydrated,
    hydrate: state.hydrate,
  }))
  const [profile, setProfile] = useState<Profile | null>(null)
  const [people, setPeople] = useState<User[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!hydrated) {
      hydrate()
    }
  }, [hydrate, hydrated])

  useEffect(() => {
    async function load() {
      setLoading(true)
      try {
        const [profileData, relationshipData] = await Promise.all([
          getUserProfile(userId),
          mode === 'followers' ? getFollowers(userId) : getFollowing(userId),
        ])
        setProfile(profileData)
        setPeople(relationshipData.data)
      } finally {
        setLoading(false)
      }
    }

    void load()
  }, [mode, userId])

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
            <h1 className="font-['TiemposTextWeb',_Georgia,_serif] text-3xl font-bold">Profile not found</h1>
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
      <div className="mx-auto max-w-[950px] px-4 py-8 pb-16 sm:px-6">
        <div className="mb-4">
          <Link
            href={userHref(profile)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-[#667788] transition hover:text-[#40bcf4]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to {profile.displayName || profile.username}
          </Link>
        </div>

        <header className="border-b border-[#456] pb-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#40bcf4]">
            {mode === 'followers' ? 'Followers' : 'Following'}
          </p>
          <h1 className="mt-1 font-['TiemposTextWeb',_Georgia,_serif] text-[28px] font-bold text-white">
            {profile.displayName || profile.username}
          </h1>
          <p className="mt-0.5 text-xs text-[#667788]">@{profile.username}</p>
        </header>

        <div className="divide-y divide-[#2c3440]">
          {people.length ? (
            people.map((person) => (
              <div key={person.id} className="flex items-center justify-between gap-4 py-3.5">
                <Link href={userHref(person)} className="flex min-w-0 items-center gap-3">
                  <UserAvatar user={person} className="h-11 w-11" textClassName="text-sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-white hover:text-[#40bcf4]">
                      {person.displayName || person.username}
                    </p>
                    <p className="truncate text-xs text-[#667788]">@{person.username}</p>
                    {person.bio ? <p className="mt-0.5 truncate text-xs text-[#99aabb]">{person.bio}</p> : null}
                  </div>
                </Link>
                {user && user.id !== person.id ? (
                  <FollowButton
                    userId={person.id}
                    initialIsFollowing={Boolean(person.isFollowing)}
                    onRelationshipChange={(next) => {
                      setPeople((current) =>
                        current.map((entry) => (entry.id === person.id ? { ...entry, ...next } : entry)),
                      )
                    }}
                  />
                ) : null}
              </div>
            ))
          ) : (
            <div className="mt-4 rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/40 p-6 text-sm text-[#99aabb]">
              {mode === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
