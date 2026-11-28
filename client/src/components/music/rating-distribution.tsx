'use client'

import { LetterboxdStars } from '@/components/music/letterboxd-stars'
import { formatRatingValue } from '@/lib/utils'

interface RatingBucket {
  value: number
  count: number
}

interface RatingDistributionProps {
  title?: string
  histogram: RatingBucket[]
  total: number
  average: number
  countSuffix?: string
  onBucketClick?: (value: number, count: number) => void
}

function formatCompactCount(value: number) {
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: value >= 1000 ? 1 : 0,
  }).format(value)
}

export function RatingDistribution({
  title = 'Ratings',
  histogram,
  total,
  average,
  countSuffix = '',
  onBucketClick,
}: RatingDistributionProps) {
  const normalized = Array.from({ length: 10 }, (_, index) => {
    const value = (index + 1) / 2
    const found = histogram.find((bucket) => Number(bucket.value) === value)
    return { value, count: found?.count ?? 0 }
  })
  const maxCount = Math.max(...normalized.map((bucket) => bucket.count), 1)

  return (
    <section>
      <div className="mb-2.5 flex items-baseline justify-between border-b border-[#2c3440] pb-1.5">
        <span className="text-[12px] font-normal uppercase tracking-[0.08em] text-[#9ab]">{title}</span>
        <span className="text-[11px] text-[#678]">
          {formatCompactCount(total)}
          {countSuffix ? ` ${countSuffix}` : ''}
        </span>
      </div>

      <div className="flex items-end gap-3">
        <div className="flex h-14 flex-1 items-end gap-[3px]">
          {normalized.map((bucket) => {
            const heightPct = bucket.count > 0 ? Math.max(12, Math.round((bucket.count / maxCount) * 100)) : 6
            const interactive = Boolean(onBucketClick && bucket.count > 0)
            const barClass =
              bucket.count > 0
                ? 'block w-full rounded-t-[1px] bg-[#445566] transition-colors group-hover:bg-[#00c030]'
                : 'block w-full rounded-t-[1px] bg-[#2c3440]/60'

            if (interactive && onBucketClick) {
              return (
                <button
                  key={bucket.value}
                  type="button"
                  onClick={() => onBucketClick(bucket.value, bucket.count)}
                  title={`${formatRatingValue(bucket.value)}★ (${bucket.count})`}
                  className="group relative flex h-full flex-1 items-end"
                >
                  <span className={barClass} style={{ height: `${heightPct}%` }} />
                </button>
              )
            }

            return (
              <div
                key={bucket.value}
                title={`${formatRatingValue(bucket.value)}★ (${bucket.count})`}
                className="group relative flex h-full flex-1 items-end"
              >
                <span className={barClass} style={{ height: `${heightPct}%` }} />
              </div>
            )
          })}
        </div>

        <div className="shrink-0 text-right leading-none">
          <p className="text-[24px] font-normal tracking-tight text-[#cde]">{average ? average.toFixed(1) : '—'}</p>
          <LetterboxdStars value={average} className="mt-1" />
        </div>
      </div>
    </section>
  )
}
