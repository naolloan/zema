'use client'

import { Star } from 'lucide-react'

interface RatingHistogramProps {
  distribution?: Record<string, number> | number[]
  totalRatings?: number
  averageRating?: number | null
}

export function RatingHistogram({ distribution, totalRatings = 0, averageRating }: RatingHistogramProps) {
  // Letterboxd uses 10 rating slots: 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0
  const slots = [0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0]

  let counts: number[] = Array(10).fill(0)

  if (Array.isArray(distribution)) {
    counts = distribution.slice(0, 10)
  } else if (distribution && typeof distribution === 'object') {
    counts = slots.map((s) => distribution[s.toString()] || distribution[s.toFixed(1)] || 0)
  }

  const maxCount = Math.max(...counts, 1)

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-2xl font-black text-white">{averageRating ? averageRating.toFixed(1) : '—'}</span>
          <div className="flex text-[#00c030]">
            <Star className="h-4 w-4 fill-current" />
          </div>
          <span className="text-xs text-[#678]">/ 5.0</span>
        </div>
        <span className="text-xs font-semibold uppercase tracking-wider text-[#678]">{totalRatings} ratings</span>
      </div>

      {/* 10-bar Histogram Grid */}
      <div className="flex h-16 items-end gap-1.5 rounded bg-[#14181c] p-2 border border-white/5">
        {counts.map((count, idx) => {
          const heightPercent = (count / maxCount) * 100
          const ratingVal = slots[idx]
          return (
            <div key={ratingVal} className="group relative flex flex-1 flex-col items-center h-full justify-end">
              {/* Bar */}
              <div
                style={{ height: `${Math.max(heightPercent, 6)}%` }}
                className={`w-full rounded-t transition-all ${
                  count > 0 ? 'bg-[#00c030] group-hover:bg-[#00a629]' : 'bg-white/5'
                }`}
              />

              {/* Tooltip */}
              <div className="pointer-events-none absolute -top-8 left-1/2 z-20 -translate-x-1/2 rounded bg-[#1f2730] px-2 py-0.5 text-[10px] font-bold text-white opacity-0 shadow transition-opacity group-hover:opacity-100 whitespace-nowrap border border-white/10">
                {ratingVal}★ ({count})
              </div>
            </div>
          )
        })}
      </div>

      <div className="flex justify-between px-1 text-[10px] font-semibold text-[#678]">
        <span>0.5★</span>
        <span>2.5★</span>
        <span>5.0★</span>
      </div>
    </div>
  )
}
