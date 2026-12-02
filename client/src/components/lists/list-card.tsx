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
    <article className="group rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/65 p-3.5 transition-colors hover:border-[#445566]">
      <Link href={listHref(list)} className="block">
        <ListPreview releases={list.previewReleases || []} />
      </Link>
      <div className="mt-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#667788]">
            {formatListCategory(list.category)} · {list.itemsCount} {list.itemsCount === 1 ? 'release' : 'releases'}
            {typeof list.commentsCount === 'number'
              ? ` · ${list.commentsCount} ${list.commentsCount === 1 ? 'comment' : 'comments'}`
              : ''}
          </p>
          <Link
            href={listHref(list)}
            className="mt-1 block truncate font-['TiemposTextWeb',_Georgia,_serif] text-[18px] font-bold text-white transition hover:text-[#40bcf4]"
          >
            {list.title}
          </Link>
          {!compact ? (
            <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-[#99aabb]">
              {list.description || 'Public community list.'}
            </p>
          ) : null}
        </div>
        {action ? <div onClick={(event) => event.stopPropagation()}>{action}</div> : null}
      </div>
      <Link
        href={userHref(list.user)}
        className="mt-3 flex items-center gap-2 border-t border-[#2c3440] pt-2.5 text-xs transition hover:opacity-90"
      >
        <UserAvatar user={list.user} className="h-6 w-6" textClassName="text-[10px]" />
        <span className="truncate font-semibold text-[#d8e0e8]">
          {list.user.displayName || list.user.username}
        </span>
        <span className="truncate text-[#667788]">@{list.user.username}</span>
      </Link>
    </article>
  )
}
