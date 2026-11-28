'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { UserAvatar } from '@/components/profile/user-avatar'
import { ListPreview } from '@/components/lists/list-preview'
import { listHref, userHref } from '@/lib/routes'
import type { List } from '@/types'

function formatListCategory(category: List['category']) {
  return {
    MIXED: 'Mixed',
    ALBUMS: 'Albums',
    SINGLES: 'Singles',
    EPS: 'EPs',
    MIXTAPES: 'Mixtapes',
  }[category]
}

interface ListCardProps {
  list: List
  action?: ReactNode
  compact?: boolean
}

export function ListCard({ list, action, compact = false }: ListCardProps) {
  return (
    <article className="z-card group p-4 transition">
      <Link href={listHref(list)} className="block">
        <ListPreview releases={list.previewReleases || []} />
      </Link>
      <div className="mt-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/42">
            {formatListCategory(list.category)} · {list.itemsCount} releases
            {typeof list.commentsCount === 'number' ? ` · ${list.commentsCount} comments` : ''}
          </p>
          <Link href={listHref(list)} className="mt-2 block truncate text-xl font-semibold text-white transition hover:text-[#b9dceb]">
            {list.title}
          </Link>
          {!compact ? (
            <p className="mt-3 text-sm leading-6 text-white/66">
              {list.description || 'Public community list.'}
            </p>
          ) : null}
        </div>
        {action ? <div onClick={(event) => event.stopPropagation()}>{action}</div> : null}
      </div>
      <Link href={userHref(list.user)} className="mt-4 flex items-center gap-3 border-t border-white/8 pt-4 transition hover:opacity-90">
        <UserAvatar user={list.user} className="h-10 w-10" textClassName="text-sm" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">{list.user.displayName || list.user.username}</p>
          <p className="truncate text-xs uppercase tracking-[0.18em] text-white/42">@{list.user.username}</p>
        </div>
      </Link>
    </article>
  )
}
