import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, AudioLines } from 'lucide-react'
import { ReleaseCard } from '@/components/music/release-card'
import { getDynamicListDefinition, getOfficialListData } from '@/lib/music-api'

interface OfficialListDetailPageProps {
  params: {
    slug: string
  }
}

export default async function OfficialListDetailPage({ params }: OfficialListDetailPageProps) {
  const definition = getDynamicListDefinition(params.slug)

  if (!definition) {
    notFound()
  }

  const data = definition.status === 'live'
    ? await getOfficialListData(definition, definition.limit)
    : null

  return (
    <main
      className="min-h-screen text-[#99aabb]"
      style={{
        backgroundColor: '#14181c',
        backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 220px)',
      }}
    >
      <div className="mx-auto flex max-w-[950px] flex-col gap-8 px-4 py-8 pb-16 sm:px-6">
        <div>
          <Link
            href="/lists/official"
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-[#667788] transition hover:text-[#40bcf4]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Official Charts
          </Link>
        </div>

        <header className="border-b border-[#2c3440] pb-6">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#667788]">
            <AudioLines className="h-3.5 w-3.5 text-[#40bcf4]" />
            <span>{definition.releaseType === 'ALL' ? 'All Releases' : definition.releaseType}</span>
            <span>·</span>
            <span>{definition.limit} spots</span>
            <span>·</span>
            <span className={definition.status === 'live' ? 'text-[#00c030]' : 'text-[#99aabb]'}>
              {definition.status === 'live' ? 'Live chart' : 'Planned chart'}
            </span>
          </div>
          <h1 className="mt-2 font-['TiemposTextWeb',_Georgia,_serif] text-[30px] font-bold leading-tight text-white">
            {definition.title}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#99aabb]">{definition.description}</p>
        </header>

        {data?.items?.length ? (
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((item) => (
              <ReleaseCard key={`${definition.slug}-${item.release.id}`} release={item.release} eyebrow={`#${item.rank}`} />
            ))}
          </section>
        ) : (
          <section className="rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/40 px-6 py-8 text-sm text-[#99aabb]">
            {definition.status === 'planned'
              ? 'This chart is not available yet.'
              : 'No releases have qualified for this chart yet.'}
          </section>
        )}
      </div>
    </main>
  )
}
