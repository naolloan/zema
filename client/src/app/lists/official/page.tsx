import Link from 'next/link'
import { ArrowLeft, AudioLines } from 'lucide-react'
import { OfficialListCard } from '@/components/lists/official-list-card'
import { getDynamicListDefinitions, getOfficialListPreviews } from '@/lib/music-api'

export default async function OfficialListsPage() {
  const definitions = getDynamicListDefinitions()
  const liveLists = definitions.filter((definition) => definition.status === 'live')
  const livePreviews = await getOfficialListPreviews(4)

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
            href="/lists"
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-[#667788] transition hover:text-[#40bcf4]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Lists
          </Link>
        </div>

        <header className="border-b border-[#2c3440] pb-6">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#667788]">
            <AudioLines className="h-3.5 w-3.5 text-[#40bcf4]" />
            Community Charts
          </p>
          <h1 className="mt-1.5 font-['TiemposTextWeb',_Georgia,_serif] text-[30px] font-bold leading-tight text-white">
            The charts in rotation
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#99aabb]">
            Live rankings updated from listener ratings, reviews, and weekly activity across Zeማa.
          </p>
        </header>

        <section>
          <div className="flex items-baseline justify-between border-b border-[#456] pb-[6px]">
            <h2 className="text-[13px] font-normal uppercase tracking-[0.975px] text-[#99aabb]">
              Live Official Charts ({liveLists.length})
            </h2>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {liveLists.map((definition) => (
              <OfficialListCard
                key={definition.slug}
                definition={definition}
                previewReleases={livePreviews[definition.slug]?.items.map((item) => item.release) || []}
              />
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}
