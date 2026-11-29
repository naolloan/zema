import { AudioLines } from 'lucide-react'
import { CoverArt } from '@/components/music/cover-art'
import type { Release } from '@/types'

interface ListPreviewProps {
  releases?: Release[]
}

export function ListPreview({ releases = [] }: ListPreviewProps) {
  const previews = releases.slice(0, 4)

  return (
    <div className="relative aspect-[1.9/1] overflow-hidden rounded-md border border-white/10 bg-[#0b1016]">
      <div className="absolute inset-x-3 bottom-3 top-3">
        {Array.from({ length: 4 }, (_, index) => previews[index] || null).map((release, index) => (
          <div
            key={release?.id || `list-preview-${index}`}
            className="absolute bottom-0 aspect-square w-[38%] overflow-hidden rounded-[0.3rem] border border-white/10 bg-[#151b23] shadow-[8px_0_22px_rgba(0,0,0,0.34)]"
            style={{ left: `${index * 20.5}%`, zIndex: release ? index + 5 : 4 - index }}
          >
            {release ? (
              <CoverArt
                title={release.title}
                artworkUrl={release.artworkUrl}
                className="h-full rounded-[0.3rem] object-cover brightness-[0.78] saturate-[0.62] transition duration-200 group-hover:brightness-90 group-hover:saturate-100"
              />
            ) : (
              <div className="flex h-full flex-col justify-end gap-1.5 p-3">
                <span className="h-px w-3/4 bg-white/12" />
                <span className="h-px w-1/2 bg-white/8" />
              </div>
            )}
          </div>
        ))}
      </div>

      {!previews.length ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-[#0b1016]/90">
            <AudioLines className="h-5 w-5 text-white/40" />
          </span>
        </div>
      ) : null}
    </div>
  )
}
