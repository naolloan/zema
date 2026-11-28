import { OfficialListCard } from '@/components/lists/official-list-card'
import { getDynamicListDefinitions, getOfficialListPreviews } from '@/lib/music-api'
import { AudioLines } from 'lucide-react'

export default async function OfficialListsPage() {
  const definitions = getDynamicListDefinitions()
  const liveLists = definitions.filter((definition) => definition.status === 'live')
  const livePreviews = await getOfficialListPreviews(4)

  function renderListGrid(items: typeof definitions) {
    return (
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {items.map((definition) => (
          <OfficialListCard
            key={definition.slug}
            definition={definition}
            previewReleases={livePreviews[definition.slug]?.items.map((item) => item.release) || []}
          />
        ))}
      </div>
    )
  }

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8">
      <section className="z-page-intro p-6 text-white sm:p-8">
        <p className="z-kicker inline-flex items-center gap-2"><AudioLines className="h-4 w-4" /> Community charts</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl">The charts in rotation</h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-white/66">
          A quieter view of what listeners are rating, reviewing, and returning to.
        </p>
      </section>
      <section>
        <div>
          <p className="z-kicker">Live now</p>
          <h2 className="mt-2 text-3xl font-semibold text-white">Every community chart</h2>
        </div>
        <div className="mt-6">{renderListGrid(liveLists)}</div>
      </section>

    </main>
  )
}
