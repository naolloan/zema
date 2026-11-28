'use client'

import Link from 'next/link'
import { Heart } from 'lucide-react'
import { CoverArt } from '@/components/music/cover-art'
import { UserAvatar } from '@/components/profile/user-avatar'
import { listHref } from '@/lib/routes'
import type { List } from '@/types'

interface HomePopularListsProps {
  lists: List[]
  columns?: 1 | 2 | 3
}

export function HomePopularLists({ lists, columns = 3 }: HomePopularListsProps) {
  if (!lists || lists.length === 0) return null

  const gridClass =
    columns === 1
      ? 'grid gap-3 grid-cols-1'
      : 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3'

  return (
    <div className={gridClass}>
      {lists.slice(0, 6).map((list) => {
        const items = list.items || []
        const posterItems = items.slice(0, 5)

        return (
          <Link
            key={list.id}
            href={listHref(list)}
            className="group flex flex-col rounded border border-white/8 bg-[#1f2b38] p-3.5 transition-all duration-200 hover:border-white/20 hover:bg-[#2c3440]"
          >
            {/* Stacked Posters Preview Fan Container */}
            <div className="relative flex h-28 w-full items-center justify-start overflow-hidden rounded-md bg-[#12161b] px-3 py-2">
              <div className="flex items-center -space-x-7">
                {posterItems.length > 0 ? (
                  posterItems.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      style={{
                        zIndex: posterItems.length - idx,
                      }}
                      className={`aspect-[2/3] w-14 shrink-0 overflow-hidden rounded border border-white/15 bg-[#14181c] shadow-lg transition-all duration-200 ${
                        idx === 0
                          ? 'group-hover:border-[#00c030]'
                          : ''
                      }`}
                    >
                      <CoverArt
                        title={item.release?.title || 'Release'}
                        artworkUrl={item.release?.artworkUrl}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ))
                ) : (
                  <div className="flex h-20 w-14 items-center justify-center rounded bg-white/5 text-[10px] text-white/40">
                    Empty
                  </div>
                )}
              </div>
            </div>

            {/* List Info */}
            <div className="mt-3 flex flex-1 flex-col justify-between space-y-2">
              <div>
                <h3 className="font-['Georgia',_'Times_New_Roman',_serif] text-[22px] font-bold leading-snug text-white transition group-hover:text-[#40bcf4]">
                  {list.title}
                </h3>
                {list.description ? (
                  <p className="mt-1 line-clamp-2 text-[14px] leading-snug text-[#89a]">
                    {list.description}
                  </p>
                ) : null}
              </div>

              <div className="flex items-center justify-between border-t border-white/8 pt-2.5 text-[13px]">
                <div className="flex items-center gap-2">
                  {list.user ? (
                    <UserAvatar user={list.user} className="h-4 w-4" textClassName="text-[9px]" />
                  ) : null}
                  <span className="font-normal text-[#89a] transition group-hover:text-white">
                    {list.user?.displayName || list.user?.username || 'Community'}
                  </span>
                </div>

                <div className="flex items-center gap-2.5 text-[#678]">
                  <span>{list.itemsCount || items.length} records</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-white/80">
                    <Heart className="h-3 w-3 fill-current text-[#ff8000]" />
                    {list.likesCount || 0}
                  </span>
                </div>
              </div>
            </div>
          </Link>
        )
      })}
    </div>
  )
}
