'use client'

import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { useEffect } from 'react'
import { useAuthStore } from '@/store/auth-store'

export function HomeHeroActions({ centered = false }: { centered?: boolean }) {
  const { user, hydrated, hydrate } = useAuthStore((state) => ({
    user: state.user,
    hydrated: state.hydrated,
    hydrate: state.hydrate,
  }))

  const wrapperClassName = centered
    ? 'flex flex-col gap-3 sm:flex-row sm:justify-center'
    : 'mt-8 flex flex-col gap-3 sm:flex-row'

  useEffect(() => {
    hydrate()
  }, [hydrate])

  if (!hydrated) {
    return (
      <div className={wrapperClassName}>
        <Link
          href="/auth/register"
          className="inline-flex items-center justify-center rounded bg-[#00b020] px-[22px] py-2 text-[18px] font-bold tracking-normal text-white transition hover:bg-[#008f1a] shadow-md shadow-[#00c030]/20"
        >
          Get started — it's free!
        </Link>
      </div>
    )
  }

  if (user) {
    return (
      <div className={wrapperClassName}>
        <Link
          href="/explore"
          className="inline-flex items-center justify-center gap-2 rounded bg-[#00c030] px-8 py-3.5 text-[18px] font-bold tracking-normal text-white transition hover:bg-[#00a028]"
        >
          Continue exploring
        </Link>
        <Link
          href="/diary"
          className="inline-flex items-center justify-center gap-2 rounded border border-white/16 bg-white/[0.06] px-7 py-3 text-sm font-semibold text-white transition hover:border-white/28 hover:bg-white/[0.12]"
        >
          Open Your Diary
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    )
  }

  return (
    <div className={wrapperClassName}>
      <Link
        href="/auth/register"
        className="inline-flex items-center justify-center rounded bg-[#00b020] px-[22px] py-2 text-[18px] font-bold tracking-normal text-white transition hover:bg-[#008f1a] shadow-md shadow-[#00c030]/20"
      >
        Get started — it's free!
      </Link>
    </div>
  )
}

export function HomeSidebarActions() {
  const { user, hydrated, hydrate } = useAuthStore((state) => ({
    user: state.user,
    hydrated: state.hydrated,
    hydrate: state.hydrate,
  }))

  useEffect(() => {
    hydrate()
  }, [hydrate])

  if (!hydrated) {
    return (
      <div className="mt-5 flex flex-col gap-3">
        <div className="h-11 rounded-full bg-white/8" />
        <div className="h-11 rounded-full bg-white/8" />
      </div>
    )
  }

  if (user) {
    return (
      <>
        <p className="z-kicker">Your library</p>
        <h2 className="mt-2 text-xl font-semibold text-white">Pick up where you left off.</h2>
        <p className="mt-3 text-sm leading-7 text-white/70">
          Return to your diary, lists, and saved releases.
        </p>
        <div className="mt-5 flex flex-col gap-3">
          <Link
            href="/profile"
            className="inline-flex items-center justify-center rounded-md bg-[#00c030] px-5 py-3 text-sm font-semibold text-[#14181c] transition hover:bg-[#00a629]"
          >
            Open profile
          </Link>
          <Link
            href="/lists"
            className="inline-flex items-center justify-center rounded-md border border-white/12 bg-white/[0.04] px-5 py-3 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/[0.08]"
          >
            Browse lists
          </Link>
        </div>
      </>
    )
  }

  return (
    <>
      <p className="z-kicker">Keep your own record</p>
      <h2 className="mt-2 text-xl font-semibold text-white">Remember what you heard.</h2>
      <p className="mt-3 text-sm leading-7 text-white/70">
        Build a diary, collect favorites, and share the records that stay with you.
      </p>
      <div className="mt-5 flex flex-col gap-3">
        <Link
          href="/auth/register"
          className="inline-flex items-center justify-center rounded-md bg-[#00c030] px-5 py-3 text-sm font-semibold text-[#14181c] transition hover:bg-[#00a629]"
        >
          Join now
        </Link>
        <Link
          href="/auth/login"
          className="inline-flex items-center justify-center rounded-md border border-white/12 bg-white/[0.04] px-5 py-3 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/[0.08]"
        >
          Sign in
        </Link>
      </div>
    </>
  )
}
