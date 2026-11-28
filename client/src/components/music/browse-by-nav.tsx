'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

// ── CSS Hover Dropdown Component ──────────────────────────────────────────────
function NavDropdown({
  label,
  children,
  isFirst = false,
  isLast = false,
}: {
  label: string
  children: React.ReactNode
  isFirst?: boolean
  isLast?: boolean
}) {
  return (
    <div className="group relative">
      {/* Button Header — DOES NOT navigate on click */}
      <button
        type="button"
        className={[
          'flex items-center gap-1.5 px-3.5 py-1.5 border border-[#445566] text-[#99aabb] bg-[#1a222d] group-hover:bg-[#2c3440] group-hover:text-white group-hover:border-[#677788] transition-colors text-[12px] font-semibold uppercase tracking-[0.08em] select-none focus:outline-none cursor-default',
          isFirst ? 'rounded-l-[3px]' : '',
          isLast ? 'rounded-r-[3px]' : '',
          !isFirst ? '-ml-px' : '',
        ].join(' ')}
      >
        <span>{label}</span>
        <svg
          width="8"
          height="5"
          viewBox="0 0 8 5"
          fill="currentColor"
          className="opacity-70 group-hover:rotate-180 group-hover:opacity-100 transition-transform duration-150"
        >
          <path d="M0 0l4 5 4-5z" />
        </svg>
      </button>

      {/* Dropdown Menu — Drops on CSS Hover seamlessly */}
      <div className="hidden group-hover:block absolute left-0 top-full z-50 pt-1 min-w-[170px]">
        <div className="rounded-[4px] border border-[#445566] bg-[#2c3440] py-1.5 shadow-2xl">
          {children}
        </div>
      </div>
    </div>
  )
}

// ── BrowseByNav Component ────────────────────────────────────────────────────
export function BrowseByNav() {
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState('')

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (searchQuery.trim()) {
      router.push(`/releases/popular?q=${encodeURIComponent(searchQuery.trim())}`)
    }
  }

  const decades = ['2020s', '2010s', '2000s', '1990s', '1980s', '1970s', '1960s']
  const recentYears = [2026, 2025, 2024, 2023, 2022, 2021, 2020]

  const genres = [
    'Hip Hop',
    'Pop',
    'R&B',
    'Rock',
    'Electronic',
    'Jazz',
    'Indie',
    'Alternative',
    'Soul',
    'Country',
    'Metal',
    'Ambient',
    'Classical',
  ]

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-y-3 border-b border-[#2c3440] pb-3.5">
      <div className="flex items-center">
        <span className="mr-3.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#677788] shrink-0">
          Browse by
        </span>

        {/* Connected Pill Buttons — Size Increased & Pure CSS Hover Dropdowns */}
        <div className="flex">
          {/* 1. YEAR Dropdown */}
          <NavDropdown label="Year" isFirst>
            <div className="px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[#677788]">
              Decades
            </div>
            {decades.map((d) => (
              <Link
                key={d}
                href={`/releases/year/${d}`}
                className="block px-3.5 py-1.5 text-[12px] text-[#bbccdd] hover:bg-[#3a4b5c] hover:text-white transition-colors"
              >
                {d}
              </Link>
            ))}
            <div className="my-1 border-t border-[#3d4856]" />
            <div className="px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[#677788]">
              Years
            </div>
            {recentYears.map((yr) => (
              <Link
                key={yr}
                href={`/releases/year/${yr}`}
                className="block px-3.5 py-1.5 text-[12px] text-[#bbccdd] hover:bg-[#3a4b5c] hover:text-white transition-colors"
              >
                {yr}
              </Link>
            ))}
          </NavDropdown>

          {/* 2. POPULAR Dropdown */}
          <NavDropdown label="Popular">
            {[
              { label: 'All Time', href: '/releases/popular' },
              { label: 'This Year', href: '/releases/popular?timeframe=year' },
              { label: 'This Month', href: '/releases/popular?timeframe=month' },
              { label: 'This Week', href: '/releases/popular?timeframe=week' },
            ].map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="block px-3.5 py-1.5 text-[12px] text-[#bbccdd] hover:bg-[#3a4b5c] hover:text-white transition-colors"
              >
                {item.label}
              </Link>
            ))}
          </NavDropdown>

          {/* 3. GENRE Dropdown */}
          <NavDropdown label="Genre">
            <div className="max-h-[260px] overflow-y-auto">
              {genres.map((g) => (
                <Link
                  key={g}
                  href={`/releases/genre/${encodeURIComponent(g.toLowerCase())}`}
                  className="block px-3.5 py-1.5 text-[12px] text-[#bbccdd] hover:bg-[#3a4b5c] hover:text-white transition-colors"
                >
                  {g}
                </Link>
              ))}
            </div>
          </NavDropdown>

          {/* 4. FORMAT Dropdown */}
          <NavDropdown label="Format" isLast>
            {[
              { label: 'Albums', href: '/releases/popular?type=ALBUM' },
              { label: 'EPs', href: '/releases/popular?type=EP' },
              { label: 'Singles', href: '/releases/popular?type=SINGLE' },
              { label: 'Mixtapes', href: '/releases/popular?type=MIXTAPE' },
            ].map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="block px-3.5 py-1.5 text-[12px] text-[#bbccdd] hover:bg-[#3a4b5c] hover:text-white transition-colors"
              >
                {item.label}
              </Link>
            ))}
          </NavDropdown>
        </div>
      </div>

      {/* Find a Release Search Input */}
      <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#677788]">
          Find a release
        </span>
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search catalog..."
            className="w-[170px] h-[28px] rounded-[3px] border border-[#2c3440] bg-[#1a2230] px-2.5 text-[12px] text-white placeholder-[#556677] transition-colors focus:border-[#445566] focus:bg-[#202938] focus:outline-none"
          />
        </div>
      </form>
    </div>
  )
}
