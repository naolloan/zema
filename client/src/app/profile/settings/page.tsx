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
      loadProfile()
    }
  }, [clearSession, hydrated, user])

  if (!hydrated || loading) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-6xl items-center justify-center px-4 py-10 text-white/70">
        <BrandLoader className="h-5 w-auto" />
      </main>
    )
  }

  if (!user || !profile) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="z-auth-panel p-8 text-white">
          <h1 className="text-3xl font-semibold">Sign in to edit account settings</h1>
          <p className="mt-3 text-white/64">Update your profile, privacy, password, or account.</p>
          <div className="mt-6 flex gap-3">
            <Link href="/auth/login" className="rounded-md bg-[#f4d35e] px-5 py-3 text-sm font-semibold text-[#111318] transition hover:bg-[#ffe082]">Sign in</Link>
            <Link href="/auth/register" className="rounded-md border border-white/12 bg-white/[0.05] px-5 py-3 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/[0.08]">Create account</Link>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-5">
        <Link
          href="/profile"
          className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-white/60 transition hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to profile
        </Link>
      </div>

      <section className="z-page-intro mb-6 p-6">
        <p className="z-kicker text-[#f4d35e]">Account settings</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">Your account</h1>
        <p className="mt-2 text-sm leading-7 text-white/64">
          Profile details, privacy, security, and account controls.
        </p>
      </section>

      <ProfileEditor profile={profile} onProfileChange={setProfile} />
    </main>
  )
}
