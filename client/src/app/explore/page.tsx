import { Suspense } from 'react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ExploreView } from '@/components/music/explore-view'

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-[70vh] items-center justify-center bg-[#14181c] text-[#99aabb]">
          <BrandLoader className="h-5 w-auto" />
        </main>
      }
    >
      <ExploreView />
    </Suspense>
  )
}
