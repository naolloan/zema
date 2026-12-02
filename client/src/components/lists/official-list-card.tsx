import Link from 'next/link'
import { ArrowRight, AudioLines } from 'lucide-react'
import { ListPreview } from '@/components/lists/list-preview'
import type { DynamicListDefinition, Release } from '@/types'

interface OfficialListCardProps {
  definition: DynamicListDefinition
  previewReleases?: Release[]
}

export function OfficialListCard({ definition, previewReleases = [] }: OfficialListCardProps) {
  return (
    <Link
      href={`/lists/official/${definition.slug}`}
      className="group block overflow-hidden rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/65 transition-colors hover:border-[#445566]"
    >
      <div className="flex h-full flex-col justify-between p-3.5">
        <ListPreview releases={previewReleases} />
        <div className="mt-3">
          <div className="flex items-center justify-between gap-3">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#667788]">
              <AudioLines className="h-3.5 w-3.5 text-[#40bcf4]" />
              Zeማa chart · {definition.limit} spots
            </p>
            <span
              className={`rounded-[2px] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                definition.status === 'live'
                  ? 'bg-[#00c030]/15 text-[#00c030]'
                  : 'bg-[#2c3440] text-[#99aabb]'
              }`}
            >
              {definition.status === 'live' ? 'Live' : 'Planned'}
            </span>
          </div>
          <h3 className="mt-2 font-['TiemposTextWeb',_Georgia,_serif] text-[19px] font-bold text-white transition group-hover:text-[#40bcf4]">
            {definition.title}
          </h3>
          <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-[#99aabb]">{definition.description}</p>
        </div>
        <div className="mt-3 inline-flex items-center gap-1.5 border-t border-[#2c3440] pt-2.5 text-xs font-semibold uppercase tracking-wider text-[#99aabb] transition group-hover:text-white">
          Open chart
          <ArrowRight className="h-3.5 w-3.5" />
        </div>
      </div>
    </Link>
  )
}
