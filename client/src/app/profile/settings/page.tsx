'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ProfileEditor } from '@/components/profile/profile-editor'
import { getMyProfile } from '@/lib/auth-api'
import { useAuthStore } from '@/store/auth-store'
import type { Profile } from '@/types'

export default function ProfileSettingsPage() {
  const { user, hydrated, hydrate, clearSession } = useAuthStore((state) => ({
    user: state.user,
    hydrated: state.hydrated,
    hydrate: state.hydrate,
    clearSession: state.clearSession,
  }))
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    hydrate()
  }, [hydrate])

  useEffect(() => {
    async function loadProfile() {
      if (!user) {
        setLoading(false)
        return
      }

      try {
        const data = await getMyProfile()
        setProfile(data)
      } catch {
        clearSession()
      } finally {
        setLoading(false)
      }
    }

    if (hydrated) {
      void loadProfile()
    }
  }, [clearSession, hydrated, user])

  if (!hydrated || loading) {
    return (
      <main className="min-h-screen bg-[#14181c] text-[#99aabb]">
        <div className="mx-auto flex min-h-[70vh] max-w-[950px] items-center justify-center px-4 py-10 sm:px-6">
          <BrandLoader className="h-5 w-auto" />
        </div>
      </main>
    )
  }

  if (!user || !profile) {
    return (
      <main className="min-h-screen bg-[#14181c] text-[#99aabb]">
        <div className="mx-auto max-w-[950px] px-4 py-12 sm:px-6">
          <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 p-8 text-white">
            <h1 className="font-['TiemposTextWeb',_Georgia,_serif] text-3xl font-bold">
              Sign in to edit account settings
            </h1>
            <p className="mt-3 text-sm text-[#99aabb]">Update your profile, privacy, password, or account.</p>
            <div className="mt-6 flex gap-3">
              <Link
                href="/auth/login"
                className="rounded-[3px] bg-[#00c030] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629]"
              >
                Sign in
              </Link>
              <Link
                href="/auth/register"
                className="rounded-[3px] border border-[#445566] bg-[#2c3440] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#d8e0e8] transition hover:text-white"
              >
                Create account
              </Link>
            </div>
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
            href="/profile"
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-[#667788] transition hover:text-[#40bcf4]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to profile
          </Link>
        </div>

        <header className="mb-6 border-b border-[#456] pb-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#667788]">Account Settings</p>
          <h1 className="mt-1 font-['TiemposTextWeb',_Georgia,_serif] text-[28px] font-bold text-white">
            Your account
          </h1>
          <p className="mt-1 text-sm text-[#99aabb]">
            Profile details, privacy, security, and account controls.
          </p>
        </header>

        <ProfileEditor profile={profile} onProfileChange={setProfile} />
      </div>
    </main>
  )
}
