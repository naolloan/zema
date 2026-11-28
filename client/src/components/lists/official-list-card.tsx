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
      className="z-card group block overflow-hidden transition"
    >
      <div className="flex h-full flex-col justify-between p-4">
        <ListPreview releases={previewReleases} />
        <div className="mt-4">
          <div className="flex items-center justify-between gap-3">
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-white/42">
              <AudioLines className="h-3.5 w-3.5" />
              Zeማa chart · {definition.limit} positions
            </p>
            <span className={`text-[0.65rem] font-semibold uppercase tracking-[0.14em] ${
              definition.status === 'live'
                ? 'text-[#9cc8da]'
                : 'text-white/65'
            }`}>
              {definition.status === 'live' ? 'Live' : 'Coming Soon'}
            </span>
          </div>
          <p className="mt-4 text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-white/38">
            {definition.releaseType === 'ALL' ? 'All releases' : definition.releaseType}
          </p>
          <h3 className="mt-2 text-2xl font-semibold text-white">{definition.title}</h3>
          <p className="mt-3 text-sm leading-6 text-white/64">{definition.description}</p>
        </div>
        <div className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-white/62 transition group-hover:text-white">
          Open chart
          <ArrowRight className="h-4 w-4" />
        </div>
      </div>
    </Link>
  )
}
