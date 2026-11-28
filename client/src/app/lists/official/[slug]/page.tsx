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
    <main className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8">
      <section className="z-page-intro p-6 text-white sm:p-8">
        <div>
          <Link
            href="/lists/official"
            className="inline-flex items-center gap-2 text-sm font-semibold text-white/68 transition hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Official Lists
          </Link>
          <p className="z-kicker mt-6 inline-flex items-center gap-2">
            <AudioLines className="h-4 w-4" />
            {definition.releaseType === 'ALL' ? 'All Releases' : definition.releaseType}
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-white sm:text-5xl">{definition.title}</h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-white/68">{definition.description}</p>
          <div className="mt-5 flex flex-wrap gap-3 text-sm">
            <span className="border-r border-white/12 pr-3 text-white/72">{definition.limit} ranked spots</span>
            <span className="text-white/72">
              {definition.status === 'live' ? 'Live official list' : 'Planned official list'}
            </span>
          </div>
        </div>
      </section>

      {data?.items?.length ? (
        <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {data.items.map((item) => (
            <ReleaseCard key={`${definition.slug}-${item.release.id}`} release={item.release} eyebrow={`#${item.rank}`} />
          ))}
        </section>
      ) : (
        <section className="z-panel px-6 py-8 text-white/64">
          {definition.status === 'planned'
            ? 'This list is not available yet.'
            : 'No releases have qualified for this list yet.'}
        </section>
      )}
    </main>
  )
}
