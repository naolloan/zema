'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Bell } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { UserAvatar } from '@/components/profile/user-avatar'
import {
  getMyNotificationsPage,
  markMyNotificationsRead,
  markMyNotificationsUnread,
  markNotificationReadState,
} from '@/lib/auth-api'
import { emitNotificationCount } from '@/lib/notification-events'
import { listHref, releaseHref, userHref } from '@/lib/routes'
import { formatDateTime } from '@/lib/utils'
import { useAuthStore } from '@/store/auth-store'
import type { NotificationItem } from '@/types'

const PAGE_SIZE = 12

export default function NotificationsPage() {
  const { user, hydrated, hydrate } = useAuthStore((state) => ({
    user: state.user,
    hydrated: state.hydrated,
    hydrate: state.hydrate,
  }))
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [offset, setOffset] = useState(0)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [updatingState, setUpdatingState] = useState<'read' | 'unread' | null>(null)

  useEffect(() => {
    hydrate()
  }, [hydrate])

  useEffect(() => {
    async function loadNotifications() {
      if (!user) {
        setLoading(false)
        emitNotificationCount(0)
        return
      }

      try {
        const data = await getMyNotificationsPage(PAGE_SIZE, offset, filter)
        setNotifications((current) => (offset === 0 ? data.data : [...current, ...data.data]))
        setTotal(data.pagination.total)
        const unreadData = await getMyNotificationsPage(1, 0, 'unread')
        emitNotificationCount(unreadData.pagination.total)
      } finally {
        setLoading(false)
        setLoadingMore(false)
      }
    }

    if (hydrated) {
      void loadNotifications()
    }
  }, [filter, hydrated, offset, user])

  useEffect(() => {
    setOffset(0)
    setNotifications([])
    setTotal(0)
    setLoading(true)
  }, [filter])

  async function handleNotificationState(nextState: 'read' | 'unread') {
    setUpdatingState(nextState)
    try {
      if (nextState === 'read') {
        await markMyNotificationsRead()
      } else {
        await markMyNotificationsUnread()
      }
      const [data, unreadData] = await Promise.all([
        getMyNotificationsPage(PAGE_SIZE, 0, filter),
        getMyNotificationsPage(1, 0, 'unread'),
      ])
      setOffset(0)
      setNotifications(data.data)
      setTotal(data.pagination.total)
      emitNotificationCount(unreadData.pagination.total)
    } finally {
      setUpdatingState(null)
    }
  }

  async function handleNotificationItemState(notificationId: string, nextState: 'read' | 'unread') {
    await markNotificationReadState(notificationId, nextState)
    const unreadData = await getMyNotificationsPage(1, 0, 'unread')
    emitNotificationCount(unreadData.pagination.total)
    setNotifications((current) => {
      const next = current.map((item) =>
        item.id === notificationId ? { ...item, unread: nextState === 'unread' } : item,
      )
      return filter === 'unread' ? next.filter((item) => item.unread) : next
    })
    setTotal((current) => {
      if (filter === 'all') {
        return current
      }
      return nextState === 'unread' ? current : Math.max(current - 1, 0)
    })
  }

  function handleLoadMore() {
    setLoadingMore(true)
    setOffset((current) => current + PAGE_SIZE)
  }

  if (!hydrated || loading) {
    return (
      <main className="min-h-screen bg-[#14181c] text-[#99aabb]">
        <div className="mx-auto flex min-h-[70vh] max-w-[950px] items-center justify-center px-4 py-10 sm:px-6">
          <BrandLoader className="h-5 w-auto" />
        </div>
      </main>
    )
  }

  if (!user) {
    return (
      <main className="min-h-screen bg-[#14181c] text-[#99aabb]">
        <div className="mx-auto max-w-[950px] px-4 py-12 sm:px-6">
          <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 p-8 text-white">
            <h1 className="font-['TiemposTextWeb',_Georgia,_serif] text-3xl font-bold">
              Sign in to view notifications
            </h1>
            <p className="mt-3 text-sm text-[#99aabb]">
              Follows, review likes, comments, and list likes will appear here.
            </p>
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
      <div className="mx-auto flex max-w-[950px] flex-col gap-6 px-4 py-8 pb-16 sm:px-6">
        <header className="flex flex-col gap-4 border-b border-[#2c3440] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#667788]">
              <Bell className="h-3.5 w-3.5 text-[#ff8000]" />
              Notifications
            </p>
            <h1 className="mt-1.5 font-['TiemposTextWeb',_Georgia,_serif] text-[30px] font-bold leading-tight text-white">
              Activity for you
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleNotificationState('read')}
              disabled={updatingState !== null}
              className="rounded-[3px] border border-[#445566] bg-[#2c3440] px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#d8e0e8] transition hover:text-white disabled:opacity-60"
            >
              {updatingState === 'read' ? 'Marking...' : 'Mark All Read'}
            </button>
            <button
              type="button"
              onClick={() => handleNotificationState('unread')}
              disabled={updatingState !== null}
              className="rounded-[3px] border border-[#ff8000]/40 bg-[#ff8000]/10 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#ffaa55] transition hover:bg-[#ff8000]/20 disabled:opacity-60"
            >
              {updatingState === 'unread' ? 'Restoring...' : 'Mark All Unread'}
            </button>
          </div>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#456] pb-2">
          <div className="inline-flex rounded-[3px] border border-[#2c3440] bg-[#14181c] p-0.5">
            {(['all', 'unread'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={
                  filter === tab
                    ? 'rounded-[2px] bg-[#00c030] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-white'
                    : 'rounded-[2px] px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#99aabb] transition hover:text-white'
                }
              >
                {tab === 'all' ? 'All' : 'Unread'}
              </button>
            ))}
          </div>
          <p className="text-xs text-[#667788]">
            Showing {notifications.length} of {total} {filter === 'unread' ? 'unread' : 'total'} notifications
          </p>
        </div>

        <section className="space-y-5">
          {notifications.length ? (
            <>
              {buildNotificationGroups(notifications).map((group) => (
                <div key={group.label} className="space-y-2">
                  <div className="flex items-center gap-3">
                    <div className="h-px flex-1 bg-[#2c3440]" />
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#667788]">{group.label}</p>
                    <div className="h-px flex-1 bg-[#2c3440]" />
                  </div>
                  <div className="divide-y divide-[#2c3440] rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/50">
                    {group.items.map((item) => {
                      const targetLink =
                        item.targetUrl ||
                        (item.release ? releaseHref(item.release) : item.list ? listHref(item.list) : userHref(item.user))
                      return (
                        <div
                          key={item.id}
                          className={
                            item.unread
                              ? 'border-l-2 border-l-[#00c030] bg-[#00c030]/[0.05] p-4'
                              : 'p-4'
                          }
                        >
                          <div className="flex items-start gap-3.5">
                            <Link href={userHref(item.user)} className="shrink-0">
                              <UserAvatar user={item.user} className="h-10 w-10" textClassName="text-xs" />
                            </Link>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="text-sm leading-6 text-[#d8e0e8]">{item.text}</p>
                                  <p className="mt-0.5 text-[11px] uppercase tracking-[0.08em] text-[#667788]">
                                    {formatDateTime(item.createdAt)}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleNotificationItemState(item.id, item.unread ? 'read' : 'unread')}
                                  className="rounded-[3px] border border-[#445566] bg-[#14181c] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#99aabb] transition hover:text-white"
                                >
                                  Mark {item.unread ? 'Read' : 'Unread'}
                                </button>
                              </div>
                              <div className="mt-2 flex flex-wrap gap-4 text-xs">
                                <Link href={targetLink} className="font-semibold text-[#40bcf4] transition hover:text-white">
                                  Open →
                                </Link>
                                {item.release && item.targetUrl ? (
                                  <Link href={releaseHref(item.release)} className="text-[#99aabb] transition hover:text-white">
                                    {item.release.title}
                                  </Link>
                                ) : null}
                                {item.list ? (
                                  <Link href={listHref(item.list)} className="text-[#99aabb] transition hover:text-white">
                                    {item.list.title}
                                  </Link>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
              {notifications.length < total ? (
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="inline-flex items-center gap-2 rounded-[3px] border border-[#303840] bg-[#283038] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#99aabb] transition hover:text-white disabled:opacity-60"
                >
                  {loadingMore ? <BrandLoader className="h-3.5 w-auto" /> : null}
                  Load More
                </button>
              ) : null}
            </>
          ) : (
            <div className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/40 p-6 text-sm text-[#99aabb]">
              {filter === 'unread'
                ? 'No unread notifications right now.'
                : 'No notifications yet. When people follow you, like your reviews, comment on them, or like your lists, they will appear here.'}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}

function buildNotificationGroups(notifications: NotificationItem[]) {
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startOfWeek = startOfToday - 6 * 24 * 60 * 60 * 1000

  const groups = [
    { label: 'Today', items: [] as NotificationItem[] },
    { label: 'This Week', items: [] as NotificationItem[] },
    { label: 'Earlier', items: [] as NotificationItem[] },
  ]

  notifications.forEach((notification) => {
    const createdAt = new Date(notification.createdAt).getTime()
    if (createdAt >= startOfToday) {
      groups[0].items.push(notification)
    } else if (createdAt >= startOfWeek) {
      groups[1].items.push(notification)
    } else {
      groups[2].items.push(notification)
    }
  })

  return groups.filter((group) => group.items.length > 0)
}
