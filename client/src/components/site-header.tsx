'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Bell, ChevronDown, LogOut, Menu, Plus, Search, UserCircle2, X } from 'lucide-react'
import { usePathname, useRouter } from 'next/navigation'
import { BrandMark, BrandWordmark } from '@/components/brand/brand-logo'
import { UserAvatar } from '@/components/profile/user-avatar'
import { LogModal } from '@/components/music/log-modal'
import { getMyNotificationsPage, logoutUser } from '@/lib/auth-api'
import { subscribeToNotificationCount } from '@/lib/notification-events'
import { userHref, userSectionHref } from '@/lib/routes'
import { useAuthStore } from '@/store/auth-store'
import type { NotificationItem } from '@/types'

const publicNavItems = [
  { href: '/releases', label: 'RELEASES' },
  { href: '/lists', label: 'LISTS' },
  { href: '/members', label: 'MEMBERS' },
  { href: '/explore', label: 'EXPLORE' },
]

const privateNavItems = [
  { href: '/releases', label: 'RELEASES' },
  { href: '/lists', label: 'LISTS' },
  { href: '/members', label: 'MEMBERS' },
  { href: '/activity', label: 'ACTIVITY' },
  { href: '/explore', label: 'EXPLORE' },
]

export function SiteHeader() {
  const pathname = usePathname()
  const router = useRouter()
  const isHomePage = pathname === '/'
  // Catalog pages (popular reviews, etc.) use Letterboxd-style non-sticky transparent header
  const isCatalogPage = pathname.startsWith('/reviews/popular')
  const notificationMenuRef = useRef<HTMLDivElement | null>(null)
  const accountMenuRef = useRef<HTMLDivElement | null>(null)
  const mobileNavRef = useRef<HTMLDivElement | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [notificationMenuOpen, setNotificationMenuOpen] = useState(false)
  const [notificationCount, setNotificationCount] = useState(0)
  const [notificationPreview, setNotificationPreview] = useState<NotificationItem[]>([])
  const [logModalOpen, setLogModalOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const { user, hydrated, hydrate, clearSession } = useAuthStore((state) => ({
    user: state.user,
    hydrated: state.hydrated,
    hydrate: state.hydrate,
    clearSession: state.clearSession,
  }))

  useEffect(() => {
    hydrate()
  }, [hydrate])

  useEffect(() => {
    async function loadNotifications() {
      if (!user) {
        setNotificationCount(0)
        return
      }

      try {
        const notifications = await getMyNotificationsPage(1, 0, 'unread')
        setNotificationCount(notifications.pagination.total)
      } catch {
        setNotificationCount(0)
      }
    }

    if (hydrated) {
      loadNotifications()
    }
  }, [hydrated, user])

  useEffect(() => subscribeToNotificationCount((unreadCount) => {
    setNotificationCount(unreadCount)
  }), [])

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (!notificationMenuRef.current?.contains(event.target as Node)) {
        setNotificationMenuOpen(false)
      }
      if (!accountMenuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false)
      }
      if (!mobileNavRef.current?.contains(event.target as Node)) {
        setMobileNavOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [])

  useEffect(() => {
    setMobileNavOpen(false)
  }, [pathname])

  const navItems = user ? privateNavItems : publicNavItems

  useEffect(() => {
    async function loadNotificationPreview() {
      if (!notificationMenuOpen || !user) {
        return
      }

      try {
        const notifications = await getMyNotificationsPage(5, 0, 'all')
        setNotificationPreview(notifications.data)
      } catch {
        setNotificationPreview([])
      }
    }

    loadNotificationPreview()
  }, [notificationMenuOpen, user])

  async function handleLogout() {
    try {
      await logoutUser()
    } catch {
      // Intentionally ignore logout transport issues and clear local auth state.
    } finally {
      setMenuOpen(false)
      clearSession()
      router.push('/')
      router.refresh()
    }
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (searchQuery.trim()) {
      router.push(`/explore?q=${encodeURIComponent(searchQuery.trim())}`)
    }
  }

  const headerBgClass = isHomePage
    ? 'group/header absolute left-0 right-0 top-0 z-50 bg-transparent transition-colors duration-150'
    : isCatalogPage
      ? 'group/header relative z-10 bg-transparent'
      : 'group/header sticky top-0 z-50 border-b border-white/10 bg-[#14181c]/[0.96] shadow-[0_1px_0_rgba(255,255,255,0.03)] backdrop-blur-md transition-colors'

  const headerInnerClass = isHomePage
    ? 'mx-auto flex h-[72px] max-w-[950px] items-center justify-between px-4 transition-colors duration-150 hover:bg-[#14181c]/[0.34] sm:px-6'
    : 'mx-auto flex h-[72px] max-w-[950px] items-center justify-between px-4 sm:px-6'

  return (
    <header className={headerBgClass}>
      <div className={headerInnerClass}>
        <Link href="/" className="group flex items-center gap-2.5 text-white">
          <BrandMark className="h-[26px] w-[45px] shrink-0 drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)] transition group-hover:opacity-90" />
          <BrandWordmark className="text-[27px] font-black leading-none tracking-[-0.055em] text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]" />
        </Link>

        <nav className={user ? 'hidden items-center gap-[16px] lg:flex' : 'hidden'}>
          {navItems.map((item) => {
            const active = item.href === '/'
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`)
            return (
              <Link
                key={item.href}
                href={item.href}
              className={
                active
                  ? 'text-[13px] font-bold uppercase leading-none tracking-[1px] text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.55)]'
                  : 'text-[13px] font-bold uppercase leading-none tracking-[1px] text-[#99aabb] drop-shadow-[0_1px_4px_rgba(0,0,0,0.55)] transition hover:text-white'
              }
              >
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="flex items-center gap-3">
          {user ? (
            <button
              type="button"
              onClick={() => setLogModalOpen(true)}
              className="inline-flex h-7 items-center justify-center gap-1.5 rounded bg-[#00c030] px-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629]"
            >
              <Plus className="h-4 w-4 stroke-[3]" />
              <span>LOG</span>
            </button>
          ) : null}

          {user ? (
          <form onSubmit={handleSearchSubmit} className="relative hidden sm:block">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search"
              className="h-[28px] w-[155px] rounded-full border border-white/10 bg-[#2c3440] pl-3 pr-8 text-[13px] text-white placeholder:text-[#9ab] outline-none shadow-[inset_0_1px_1px_rgba(0,0,0,0.35)] transition-colors focus:border-white/28 focus:bg-[#36424e]"
            />
            <button type="submit" className="absolute right-2.5 top-1.5 text-[#9ab] hover:text-white">
              <Search className="h-4 w-4" />
            </button>
          </form>
          ) : null}

          {!hydrated ? null : user ? (
            <>
              <div ref={notificationMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setNotificationMenuOpen((current) => !current)}
                  className="relative inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/12 bg-white/[0.05] text-white transition hover:border-white/20 hover:bg-white/[0.08]"
                >
                  <Bell className="h-4 w-4" />
                  {notificationCount ? (
                    <span className="absolute -right-1 -top-1 inline-flex min-h-[1.2rem] min-w-[1.2rem] items-center justify-center rounded-full bg-[#ff8000] px-1 text-[10px] font-bold text-[#14181c]">
                      {notificationCount > 9 ? '9+' : notificationCount}
                    </span>
                  ) : null}
                </button>

                {notificationMenuOpen ? (
                  <div className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-80 rounded-[3px] border border-[#445566] bg-[#2c3440] p-1.5 shadow-[0_14px_40px_rgba(0,0,0,0.55)]">
                    <div className="flex items-center justify-between border-b border-[#3d4856] px-3 py-2.5">
                      <div>
                        <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-white">Notifications</p>
                        <p className="mt-0.5 text-[11px] text-[#89a]">{notificationCount ? `${notificationCount} unread` : 'All caught up'}</p>
                      </div>
                      <Link
                        href="/notifications"
                        onClick={() => setNotificationMenuOpen(false)}
                        className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#40bcf4] hover:text-white"
                      >
                        View all
                      </Link>
                    </div>
                    <div className="max-h-[22rem] overflow-y-auto py-1">
                      {notificationPreview.length ? (
                        notificationPreview.map((item) => (
                          <Link
                            key={item.id}
                            href={item.targetUrl || '/notifications'}
                            onClick={() => setNotificationMenuOpen(false)}
                            className="flex items-start gap-2.5 rounded-[2px] px-3 py-2.5 transition hover:bg-[#3a4b5c]"
                          >
                            <UserAvatar user={item.user} className="h-8 w-8 shrink-0" textClassName="text-[10px]" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start gap-2">
                                {item.unread ? <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#ff8000]" /> : <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-white/15" />}
                                <p className="text-[13px] leading-snug text-[#cde]">{item.text}</p>
                              </div>
                            </div>
                          </Link>
                        ))
                      ) : (
                        <div className="px-3 py-4 text-[13px] text-[#89a]">No recent notifications yet.</div>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>

              <div ref={accountMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((current) => !current)}
                  className="inline-flex h-7 items-center gap-2 rounded-[3px] px-2 text-[13px] font-bold uppercase tracking-[0.06em] text-[#cde] transition hover:bg-[#2c3440] hover:text-white"
                >
                  {user.avatarUrl ? <UserAvatar user={user} className="h-5 w-5" textClassName="text-[9px]" /> : <UserCircle2 className="h-4 w-4" />}
                  <span className="hidden max-w-[110px] truncate sm:inline">{user.username}</span>
                  <ChevronDown className={`h-3.5 w-3.5 text-[#9ab] transition ${menuOpen ? 'rotate-180' : ''}`} />
                </button>

                {menuOpen ? (
                  <div className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-48 rounded-[3px] border border-[#445566] bg-[#2c3440] py-1 shadow-[0_14px_40px_rgba(0,0,0,0.55)]">
                    <div className="border-b border-[#3d4856] px-3 py-2">
                      <p className="truncate text-[13px] font-bold text-white">{user.displayName || user.username}</p>
                      <p className="truncate text-[11px] text-[#89a]">@{user.username}</p>
                    </div>
                    <div className="py-1 text-[13px] font-medium text-[#bbccdd]">
                      <Link href="/" onClick={() => setMenuOpen(false)} className="block px-3 py-1.5 transition hover:bg-[#3a4b5c] hover:text-white">
                        Home
                      </Link>
                      <Link href={userHref(user)} onClick={() => setMenuOpen(false)} className="block px-3 py-1.5 transition hover:bg-[#3a4b5c] hover:text-white">
                        Profile
                      </Link>
                      <Link href={userSectionHref(user, 'diary')} onClick={() => setMenuOpen(false)} className="block px-3 py-1.5 transition hover:bg-[#3a4b5c] hover:text-white">
                        Diary
                      </Link>
                      <Link href={userSectionHref(user, 'reviews')} onClick={() => setMenuOpen(false)} className="block px-3 py-1.5 transition hover:bg-[#3a4b5c] hover:text-white">
                        Reviews
                      </Link>
                      <Link href={userSectionHref(user, 'lists')} onClick={() => setMenuOpen(false)} className="block px-3 py-1.5 transition hover:bg-[#3a4b5c] hover:text-white">
                        Lists
                      </Link>
                      <Link href={userSectionHref(user, 'likes')} onClick={() => setMenuOpen(false)} className="block px-3 py-1.5 transition hover:bg-[#3a4b5c] hover:text-white">
                        Likes
                      </Link>
                      <Link href="/notifications" onClick={() => setMenuOpen(false)} className="block px-3 py-1.5 transition hover:bg-[#3a4b5c] hover:text-white">
                        Notifications
                      </Link>
                      <Link href="/profile/settings" onClick={() => setMenuOpen(false)} className="block border-t border-[#3d4856] px-3 py-1.5 pt-2 transition hover:bg-[#3a4b5c] hover:text-white">
                        Settings
                      </Link>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="inline-flex w-full items-center gap-2 px-3 py-1.5 text-left text-[#ffb4a2] transition hover:bg-[#3a4b5c] hover:text-white"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>

              <div ref={mobileNavRef} className="relative lg:hidden">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen((current) => !current)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/12 bg-white/[0.05] text-white transition hover:border-white/20 hover:bg-white/[0.08]"
                  aria-expanded={mobileNavOpen}
                  aria-label="Open navigation menu"
                >
                  {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                </button>

                {mobileNavOpen ? (
                  <div className="absolute right-0 top-[calc(100%+0.75rem)] z-50 w-72 rounded-[1.25rem] border border-white/10 bg-[#101720]/96 p-2 shadow-[0_22px_60px_rgba(0,0,0,0.3)] backdrop-blur">
                    <div className="border-b border-white/8 px-3 py-3">
                      <p className="text-sm font-semibold text-white">Navigate</p>
                      <p className="mt-1 text-xs text-white/45">Browse the app from mobile too.</p>
                    </div>
                    <div className="py-2">
                      {privateNavItems.map((item) => {
                        const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setMobileNavOpen(false)}
                            className={active ? 'block rounded bg-[#00c030]/12 px-3 py-2 text-sm font-medium text-white' : 'block rounded px-3 py-2 text-sm font-medium text-white/78 transition hover:bg-white/[0.06] hover:text-white'}
                          >
                            {item.label}
                          </Link>
                        )
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            </>
          ) : (
            <>
              <div className="hidden items-center gap-[15px] lg:flex">
                <Link href="/auth/login" className="text-[13px] font-bold uppercase leading-none tracking-[1px] text-[#99aabb] drop-shadow-[0_1px_4px_rgba(0,0,0,0.55)] transition hover:text-white">
                  Sign in
                </Link>
                <Link href="/auth/register" className="text-[13px] font-bold uppercase leading-none tracking-[1px] text-[#99aabb] drop-shadow-[0_1px_4px_rgba(0,0,0,0.55)] transition hover:text-white">
                  Create account
                </Link>
                {publicNavItems.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={active
                        ? 'text-[13px] font-bold uppercase leading-none tracking-[1px] text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.55)]'
                        : 'text-[13px] font-bold uppercase leading-none tracking-[1px] text-[#99aabb] drop-shadow-[0_1px_4px_rgba(0,0,0,0.55)] transition hover:text-white'}
                    >
                      {item.label}
                    </Link>
                  )
                })}
                <form onSubmit={handleSearchSubmit} className="relative">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="Search"
                    className="h-[28px] w-[155px] rounded-full border border-white/10 bg-[#2c3440] pl-3 pr-8 text-[13px] text-white placeholder:text-[#9ab] outline-none shadow-[inset_0_1px_1px_rgba(0,0,0,0.35)] transition-colors focus:border-white/35 focus:bg-white focus:text-[#2c3440] focus:placeholder:text-[#789]"
                  />
                  <button type="submit" className="absolute right-2.5 top-1.5 text-[#9ab] transition-colors hover:text-white">
                    <Search className="h-4 w-4" />
                  </button>
                </form>
              </div>

              <div ref={mobileNavRef} className="relative lg:hidden">
              <button
                type="button"
                onClick={() => setMobileNavOpen((current) => !current)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/12 bg-white/[0.05] text-white transition hover:border-white/20 hover:bg-white/[0.08]"
                aria-expanded={mobileNavOpen}
                aria-label="Open navigation menu"
              >
                {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>

              {mobileNavOpen ? (
                <div className="absolute right-0 top-[calc(100%+0.75rem)] z-50 w-72 rounded border border-white/10 bg-[#101720]/96 p-2 shadow-[0_22px_60px_rgba(0,0,0,0.3)] backdrop-blur">
                  <div className="border-b border-white/8 px-3 py-3">
                    <p className="text-sm font-semibold text-white">Navigate</p>
                    <p className="mt-1 text-xs text-white/45">Explore Zeማa from mobile view.</p>
                  </div>
                  <div className="py-2">
                    {publicNavItems.map((item) => {
                      const active = item.href === '/'
                        ? pathname === item.href
                        : pathname === item.href || pathname.startsWith(`${item.href}/`)
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setMobileNavOpen(false)}
                          className={active ? 'block rounded bg-[#00c030]/12 px-3 py-2 text-sm font-medium text-white' : 'block rounded px-3 py-2 text-sm font-medium text-white/78 transition hover:bg-white/[0.06] hover:text-white'}
                        >
                          {item.label}
                        </Link>
                      )
                    })}
                    <Link href="/auth/login" onClick={() => setMobileNavOpen(false)} className="mt-2 block rounded px-3 py-2 text-sm font-medium text-white/78 transition hover:bg-white/[0.06] hover:text-white">
                      Sign in
                    </Link>
                    <Link href="/auth/register" onClick={() => setMobileNavOpen(false)} className="mt-1 block rounded bg-[#00c030] px-3 py-2 text-sm font-bold text-white transition hover:bg-[#00a629]">
                      Create account
                    </Link>
                  </div>
                </div>
              ) : null}
            </div>
            </>
          )}
        </div>
      </div>
      <LogModal isOpen={logModalOpen} onClose={() => setLogModalOpen(false)} />
    </header>
  )
}
