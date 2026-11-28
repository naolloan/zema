'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { BrandLoader } from '@/components/brand/brand-logo'
import { CoverArt } from '@/components/music/cover-art'
import { getReleases } from '@/lib/music-api'
import { releaseHref } from '@/lib/routes'
import type { Release, ReleaseCatalogSort } from '@/types'

// ── Clean SVG Icons matching Letterboxd ───────────────────────────────────────

function IconSmallGrid({ active }: { active: boolean }) {
  // Exact Letterboxd sprite path for small grid (2×2 poster density blocks)
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 9 11"
      width="9"
      height="11"
      fill="currentColor"
      className={`transition-colors duration-150 ${active ? 'text-white' : 'text-[#667788] hover:text-[#99aabb]'}`}
    >
      <path d="M0,0 L4,0 L4,5 L0,5 Z M0,6 L4,6 L4,11 L0,11 Z M5,0 L9,0 L9,5 L5,5 Z M5,6 L9,6 L9,11 L5,11 Z" />
    </svg>
  )
}

function IconLargeGrid({ active }: { active: boolean }) {
  // Exact Letterboxd sprite path for large grid (single rounded poster card block)
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 8 11"
      width="8"
      height="11"
      fill="currentColor"
      className={`transition-colors duration-150 ${active ? 'text-white' : 'text-[#667788] hover:text-[#99aabb]'}`}
    >
      <path d="M1,0 L7,0 C7.55,0 8,0.45 8,1 L8,10 C8,10.55 7.55,11 7,11 L1,11 C0.45,11 0,10.55 0,10 L0,1 C0,0.45 0.45,0 1,0 Z" />
    </svg>
  )
}

function IconEye({ active }: { active: boolean }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 18 12"
      width="16"
      height="11"
      fill="currentColor"
      className={`transition-colors duration-150 ${active ? 'text-[#00e054]' : 'text-[#99aabb] group-hover:text-white'}`}
    >
      <path d="M9 1.5C4.5 1.5 0.75 5 0.75 6C0.75 7 4.5 10.5 9 10.5C13.5 10.5 17.25 7 17.25 6C17.25 5 13.5 1.5 9 1.5ZM9 9C7.34 9 6 7.66 6 6C6 4.34 7.34 3 9 3C10.66 3 12 4.34 12 6C12 7.66 10.66 9 9 9ZM9 4.5C8.17 4.5 7.5 5.17 7.5 6C7.5 6.83 8.17 7.5 9 7.5C9.83 7.5 10.5 6.83 10.5 6C10.5 5.17 9.83 4.5 9 4.5Z" />
    </svg>
  )
}

function IconChevronDown() {
  // Line arrow chevron
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 10 6"
      width="9"
      height="5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ marginLeft: 3 }}
    >
      <path d="M1 1l4 4 4-4" />
    </svg>
  )
}

// ── Hover dropdown wrapper ────────────────────────────────────────────────────
function HoverDropdown({ trigger, children }: { trigger: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function enter() {
    if (timer.current) clearTimeout(timer.current)
    setOpen(true)
  }
  function leave() {
    timer.current = setTimeout(() => setOpen(false), 120)
  }

  return (
    <div className="relative" onMouseEnter={enter} onMouseLeave={leave}>
      {trigger}
      {open && (
        <div
          className="absolute right-0 top-full z-50 mt-1"
          onMouseEnter={enter}
          onMouseLeave={leave}
        >
          {children}
        </div>
      )}
    </div>
  )
}

// ── Component ─────────────────────────────────────────────────────────────────
interface ReleaseCatalogViewProps {
  initialYear?: number
  initialDecade?: number
  initialGenre?: string
}

const CURRENT_MAX_YEAR = 2026

export function ReleaseCatalogView({ initialYear, initialDecade, initialGenre }: ReleaseCatalogViewProps) {
  const router = useRouter()

  const [currentYear, setCurrentYear] = useState<number | undefined>(initialYear)
  const [currentGenre, setCurrentGenre] = useState<string | undefined>(initialGenre)
  const [selectedSort, setSelectedSort] = useState<ReleaseCatalogSort>('popular')
  const [selectedType, setSelectedType] = useState<Release['type'] | undefined>(undefined)
  const [activeDecade, setActiveDecade] = useState<number | undefined>(
    initialDecade ?? (initialYear ? Math.floor(initialYear / 10) * 10 : undefined),
  )
  const [gridSize, setGridSize] = useState<'small' | 'large'>('small')
  const [hideLogged, setHideLogged] = useState(false)
  const [hideWantToHear, setHideWantToHear] = useState(false)

  const [releases, setReleases] = useState<Release[]>([])
  const [totalCount, setTotalCount] = useState<number>(0)
  const [loading, setLoading] = useState(true)
  const [currentPage, setCurrentPage] = useState(1)

  // Items per page: 6 rows for small grid (6 * 12 = 72), 3 rows for large grid (3 * 6 = 18)
  const limit = gridSize === 'small' ? 72 : 18

  // Decade nav state
  const effectiveYear = currentYear ?? new Date().getFullYear()
  const decadeStart = Math.floor(effectiveYear / 10) * 10
  const navDecadeStart = currentYear !== undefined ? decadeStart : (activeDecade ?? decadeStart)
  const navDecadeLabel = `${navDecadeStart}s`
  const navDecadeYears = Array.from({ length: 10 }, (_, i) => navDecadeStart + i).filter((y) => y <= CURRENT_MAX_YEAR)
  const canGoNextDecade = navDecadeStart + 10 <= CURRENT_MAX_YEAR
  const showDecadeNav = currentYear !== undefined || activeDecade !== undefined

  const currentYear_ = CURRENT_MAX_YEAR
  const decades = []
  for (let d = Math.floor(currentYear_ / 10) * 10; d >= 1960; d -= 10) decades.push(d)

  const genres = [
    'Hip Hop', 'Pop', 'R&B', 'Rock', 'Electronic', 'Jazz',
    'Indie', 'Alternative', 'Soul', 'Country', 'Metal', 'Ambient', 'Classical',
  ]

  // Sort groups for the "Sort by" dropdown
  const sortGroups: { label: string; options: { value: ReleaseCatalogSort; label: string }[] }[] = [
    {
      label: 'Name',
      options: [{ value: 'name', label: 'Name (A–Z)' }],
    },
    {
      label: 'Release Date',
      options: [
        { value: 'recent', label: 'Newest First' },
        { value: 'recent-earliest', label: 'Earliest First' },
      ],
    },
    {
      label: 'Average Rating',
      options: [
        { value: 'rating', label: 'Highest First' },
        { value: 'rating-lowest', label: 'Lowest First' },
      ],
    },
    {
      label: 'Release Popularity',
      options: [
        { value: 'popular', label: 'All Time' },
        { value: 'popular-year', label: 'This Year' },
        { value: 'popular-month', label: 'This Month' },
        { value: 'popular-week', label: 'This Week' },
      ],
    },
  ]

  const sortShortLabel = (s: ReleaseCatalogSort): string => {
    const labelMap: Record<ReleaseCatalogSort, string> = {
      'popular': 'POPULARITY',
      'popular-week': 'POPULARITY THIS WEEK',
      'popular-month': 'POPULARITY THIS MONTH',
      'popular-year': 'POPULARITY THIS YEAR',
      'recent': 'RELEASE DATE',
      'recent-earliest': 'RELEASE DATE EARLIEST',
      'rating': 'AVERAGE RATING',
      'rating-lowest': 'AVERAGE RATING LOWEST',
      'name': 'NAME',
    }
    return labelMap[s] ?? s.toUpperCase()
  }

  useEffect(() => {
    setCurrentYear(initialYear)
    setCurrentGenre(initialGenre)
    setCurrentPage(1)
    setActiveDecade(initialDecade ?? (initialYear ? Math.floor(initialYear / 10) * 10 : undefined))
  }, [initialYear, initialDecade, initialGenre])

  useEffect(() => {
    async function load() {
      setLoading(true)
      const offset = (currentPage - 1) * limit
      let decadeParam: string | undefined
      if (activeDecade !== undefined && currentYear === undefined) {
        decadeParam = `${activeDecade}s`
      }

      const res = await getReleases({
        year: currentYear,
        decade: decadeParam,
        genre: currentGenre,
        type: selectedType,
        limit,
        offset,
        sort: selectedSort,
      })
      setReleases(res?.data || [])
      setTotalCount(res?.pagination?.total || res?.data?.length || 0)
      setLoading(false)
    }
    load()
  }, [currentYear, currentGenre, activeDecade, selectedType, currentPage, limit, selectedSort])

  const filteredReleases = releases.filter((r) => {
    if (hideLogged && r.isLogged) return false
    if (hideWantToHear && r.isWantToHear) return false
    return true
  })

  const totalPages = Math.ceil(totalCount / limit) || 1

  function navigateWithFilters(newYear?: number, newGenre?: string) {
    const yr = newYear !== undefined ? newYear : currentYear
    const g = newGenre !== undefined ? newGenre : currentGenre
    const genreSlug = g ? encodeURIComponent(g.toLowerCase()) : undefined
    if (yr && genreSlug) router.push(`/releases/year/${yr}/genre/${genreSlug}`)
    else if (yr) router.push(`/releases/year/${yr}`)
    else if (genreSlug) router.push(`/releases/genre/${genreSlug}`)
    else router.push('/releases/popular')
  }

  function navigateDecade(decade: number, genre?: string) {
    const genreSlug = genre ? encodeURIComponent(genre.toLowerCase()) : undefined
    if (genreSlug) router.push(`/releases/year/${decade}s/genre/${genreSlug}`)
    else router.push(`/releases/year/${decade}s`)
  }

  const genreLabel = currentGenre
    ? currentGenre.charAt(0).toUpperCase() + currentGenre.slice(1).toLowerCase()
    : null

  return (
    <main
      className="min-h-screen text-[#99aabb] font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif]"
      style={{ backgroundColor: '#14181c', backgroundImage: 'linear-gradient(to bottom, #2c3440 0px, #14181c 364px)' }}
    >
      <div className="mx-auto max-w-[950px] px-4 py-6">

        {/* ── Filter Bar ── */}
        <div className="relative flex h-[32px] items-center justify-between">
          <div className="flex items-center">
            <Link
              href="/releases/popular"
              className="text-[11px] font-normal uppercase tracking-[0.1em] text-[#99aabb] hover:text-white transition-colors"
            >
              Releases
            </Link>
          </div>

          <div className="flex items-center gap-4 text-[11px] font-normal uppercase tracking-[0.1em] text-[#99aabb]">

            {/* Decade Dropdown */}
            <HoverDropdown
              trigger={
                <button
                  type="button"
                  className="flex items-center hover:text-white transition-colors duration-150 focus:outline-none"
                >
                  <span>{(currentYear || activeDecade) ? navDecadeLabel : 'DECADE'}</span>
                  <IconChevronDown />
                </button>
              }
            >
              <div className="min-w-[150px] rounded-[4px] border border-[#445566] bg-[#2c3440] py-1 shadow-xl">
                {(currentYear || activeDecade) && (
                  <button
                    type="button"
                    onClick={() => { setActiveDecade(undefined); setCurrentYear(undefined); router.push(currentGenre ? `/releases/genre/${encodeURIComponent(currentGenre.toLowerCase())}` : '/releases/popular') }}
                    className={`flex w-full items-center border-b border-[#3d4856] px-3 py-1.5 text-left text-[12px] transition-colors hover:bg-[#3a4b5c] hover:text-white ${
                      currentYear === undefined && activeDecade === undefined ? 'font-bold text-white' : 'text-[#bbccdd]'
                    }`}
                  >
                    <span>Any decade</span>
                  </button>
                )}
                {decades.map((d) => {
                  const isSelected = d === navDecadeStart && (currentYear !== undefined || activeDecade !== undefined)
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => { setActiveDecade(d); setCurrentYear(undefined); navigateDecade(d, currentGenre) }}
                      className={`flex w-full items-center px-3 py-1.5 text-left text-[12px] transition-colors hover:bg-[#3a4b5c] hover:text-white ${
                        isSelected ? 'font-bold text-white' : 'text-[#bbccdd]'
                      }`}
                    >
                      <span>{d}s</span>
                    </button>
                  )
                })}
              </div>
            </HoverDropdown>

            {/* Genre Dropdown */}
            <HoverDropdown
              trigger={
                <button
                  type="button"
                  className="flex items-center hover:text-white transition-colors duration-150 focus:outline-none"
                >
                  <span>{currentGenre ? genreLabel?.toUpperCase() : 'GENRE'}</span>
                  <IconChevronDown />
                </button>
              }
            >
              <div className="min-w-[160px] max-h-[300px] overflow-y-auto rounded-[4px] border border-[#445566] bg-[#2c3440] py-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => { setCurrentGenre(undefined); if (currentYear) router.push(`/releases/year/${currentYear}`); else if (activeDecade) router.push(`/releases/year/${activeDecade}s`); else router.push('/releases/popular') }}
                  className={`flex w-full items-center px-3 py-1.5 text-left text-[12px] transition-colors hover:bg-[#3a4b5c] hover:text-white ${
                    !currentGenre ? 'font-bold text-white' : 'text-[#bbccdd]'
                  }`}
                >
                  <span>Any genre</span>
                </button>
                {genres.map((g) => {
                  const isSelected = currentGenre?.toLowerCase() === g.toLowerCase()
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => navigateWithFilters(currentYear, g)}
                      className={`flex w-full items-center px-3 py-1.5 text-left text-[12px] transition-colors hover:bg-[#3a4b5c] hover:text-white ${
                        isSelected ? 'font-bold text-white' : 'text-[#bbccdd]'
                      }`}
                    >
                      <span>{g}</span>
                    </button>
                  )
                })}
              </div>
            </HoverDropdown>

            {/* Format Dropdown */}
            <HoverDropdown
              trigger={
                <button
                  type="button"
                  className="flex items-center hover:text-white transition-colors duration-150 focus:outline-none"
                >
                  <span>
                    {selectedType === 'ALBUM'
                      ? 'ALBUMS'
                      : selectedType === 'SINGLE'
                      ? 'SINGLES'
                      : selectedType === 'MIXTAPE'
                      ? 'MIXTAPES'
                      : selectedType === 'EP'
                      ? 'EPS'
                      : 'FORMAT'}
                  </span>
                  <IconChevronDown />
                </button>
              }
            >
              <div className="min-w-[150px] rounded-[4px] border border-[#445566] bg-[#2c3440] py-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => { setSelectedType(undefined); setCurrentPage(1) }}
                  className={`flex w-full items-center px-3 py-1.5 text-left text-[12px] transition-colors hover:bg-[#3a4b5c] hover:text-white ${
                    selectedType === undefined ? 'font-bold text-white' : 'text-[#bbccdd]'
                  }`}
                >
                  <span>Any format</span>
                </button>
                {([
                  { value: 'ALBUM', label: 'Albums' },
                  { value: 'SINGLE', label: 'Singles' },
                  { value: 'MIXTAPE', label: 'Mixtapes' },
                  { value: 'EP', label: 'EPs' },
                ] as const).map((fmt) => {
                  const isSelected = selectedType === fmt.value
                  return (
                    <button
                      key={fmt.value}
                      type="button"
                      onClick={() => { setSelectedType(fmt.value); setCurrentPage(1) }}
                      className={`flex w-full items-center px-3 py-1.5 text-left text-[12px] transition-colors hover:bg-[#3a4b5c] hover:text-white ${
                        isSelected ? 'font-bold text-white' : 'text-[#bbccdd]'
                      }`}
                    >
                      <span>{fmt.label}</span>
                    </button>
                  )
                })}
              </div>
            </HoverDropdown>

            {/* Sort Dropdown */}
            <div className="flex items-center gap-1">
              <span className="text-[11px] font-normal normal-case tracking-normal text-[#99aabb] select-none">Sort by</span>
              <HoverDropdown
                trigger={
                  <button
                    type="button"
                    className="flex items-center hover:text-white transition-colors duration-150 focus:outline-none font-normal"
                  >
                    <span>{sortShortLabel(selectedSort)}</span>
                    <IconChevronDown />
                  </button>
                }
            >
              <div className="min-w-[230px] rounded-[4px] border border-[#445566] bg-[#2c3440] py-1 shadow-xl">
                {sortGroups.map((group, gi) => (
                  <div key={group.label}>
                    {gi > 0 && <div className="my-1 border-t border-[#3d4856]" />}
                    <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-[#6a7b8b]">
                      {group.label}
                    </div>
                    {group.options.map((opt) => {
                      const isSelected = selectedSort === opt.value
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => { setSelectedSort(opt.value); setCurrentPage(1) }}
                          className={`flex w-full items-center px-3 py-1.5 text-left text-[12px] transition-colors hover:bg-[#3a4b5c] hover:text-white ${
                            isSelected ? 'font-bold text-white' : 'text-[#bbccdd]'
                          }`}
                        >
                          <span>{opt.label}</span>
                        </button>
                      )
                    })}
                  </div>
                ))}
              </div>
            </HoverDropdown>
            </div>

            {/* Eye Dropdown */}
            <HoverDropdown
              trigger={
                <button
                  type="button"
                  className="group flex items-center gap-0 transition-colors duration-150 focus:outline-none"
                  title="Content Filters"
                >
                  <IconEye active={hideLogged || hideWantToHear} />
                  <IconChevronDown />
                </button>
              }
            >
              <div className="min-w-[210px] rounded-[4px] border border-[#445566] bg-[#2c3440] py-2 shadow-xl">
                <div className="border-b border-[#3b4754] px-3 pb-1.5 mb-1 text-[10px] font-bold uppercase tracking-[0.08em] text-[#8899aa]">
                  Content Filters
                </div>
                {[
                  { label: 'Show all releases', active: !hideLogged && !hideWantToHear, onClick: () => { setHideLogged(false); setHideWantToHear(false) } },
                  { label: 'Hide logged releases', active: hideLogged, onClick: () => setHideLogged(!hideLogged) },
                  { label: 'Hide want-to-hear', active: hideWantToHear, onClick: () => setHideWantToHear(!hideWantToHear) },
                ].map(({ label, active, onClick }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={onClick}
                    className={`flex w-full items-center px-3 py-1.5 text-left text-[12px] transition-colors hover:bg-[#3a4b5c] hover:text-white ${
                      active ? 'font-bold text-white' : 'text-[#bbccdd]'
                    }`}
                  >
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </HoverDropdown>

            {/* Grid Size Toggle — even smaller gap (1px) */}
            <div className="flex items-center gap-[1px] ml-0">
              <button
                type="button"
                onClick={() => { setGridSize('small'); setCurrentPage(1) }}
                className="p-[2px] focus:outline-none"
                title="Small poster view"
              >
                <IconSmallGrid active={gridSize === 'small'} />
              </button>
              <button
                type="button"
                onClick={() => { setGridSize('large'); setCurrentPage(1) }}
                className="p-[2px] focus:outline-none font-bold"
                title="Large poster view"
              >
                <IconLargeGrid active={gridSize === 'large'} />
              </button>
            </div>
          </div>
        </div>

        {/* ── Stronger Divider Line Under Filters Bar ── */}
        <div className="mb-[15px] border-b border-[#445566]" />

        {/* ── Decade / Year Sub-nav Bar — extended wider sideways ── */}
        {showDecadeNav && (
          <div className="mb-[15px] flex items-center justify-center w-full">
            {/* Prev decade solid arrow */}
            <button
              type="button"
              onClick={() => { const p = navDecadeStart - 10; setActiveDecade(p); setCurrentYear(undefined); navigateDecade(p, currentGenre) }}
              className="flex items-center justify-center text-[#99aabb] hover:text-white transition-colors mr-4 p-1"
              title="Previous decade"
            >
              <svg viewBox="0 0 8 10" width="10" height="12" fill="currentColor">
                <polygon points="8,0 0,5 8,10" />
              </svg>
            </button>

            {/* Years grid box (extended wider sideways) */}
            <div className="flex items-center overflow-hidden rounded-[3px] border border-[#384455] text-[12px] shadow-sm flex-1 max-w-[760px]">
              {/* Decade label button */}
              <button
                type="button"
                onClick={() => {
                  setCurrentYear(undefined)
                  setActiveDecade(navDecadeStart)
                  navigateDecade(navDecadeStart, currentGenre)
                }}
                className={`flex h-[32px] items-center justify-center border-r border-[#384455] px-6 transition-colors font-medium ${
                  currentYear === undefined && activeDecade === navDecadeStart
                    ? 'bg-[#6c7a8a] font-bold text-white'
                    : 'bg-[#1b2127] text-[#99aabb] hover:text-white'
                }`}
              >
                {navDecadeLabel}
              </button>

              {/* Year pills */}
              {navDecadeYears.map((yr, idx) => {
                const isSelected = yr === currentYear
                const isLast = idx === navDecadeYears.length - 1
                const targetUrl = currentGenre
                  ? `/releases/year/${yr}/genre/${encodeURIComponent(currentGenre.toLowerCase())}`
                  : `/releases/year/${yr}`
                return (
                  <Link
                    key={yr}
                    href={targetUrl}
                    className={`flex h-[32px] flex-1 items-center justify-center px-4 transition-colors ${
                      !isLast ? 'border-r border-[#384455]' : ''
                    } ${
                      isSelected ? 'bg-[#6c7a8a] font-bold text-white' : 'bg-[#1b2127] text-[#99aabb] hover:text-white'
                    }`}
                  >
                    {yr}
                  </Link>
                )
              })}
            </div>

            {/* Next decade solid arrow — only if navDecadeStart + 10 <= 2026 */}
            {canGoNextDecade && (
              <button
                type="button"
                onClick={() => { const n = navDecadeStart + 10; setActiveDecade(n); setCurrentYear(undefined); navigateDecade(n, currentGenre) }}
                className="flex items-center justify-center text-[#99aabb] hover:text-white transition-colors ml-4 p-1"
                title="Next decade"
              >
                <svg viewBox="0 0 8 10" width="10" height="12" fill="currentColor">
                  <polygon points="0,0 8,5 0,10" />
                </svg>
              </button>
            )}
          </div>
        )}

        {/* ── Count Banner — matches Letterboxd exact phrasing ── */}
        <div
          className="mb-[15px] w-full border-t border-b border-[#2c3440] px-[32px] py-[10px] text-center"
          style={{ background: '#1c252d' }}
        >
          <p className="text-[13px] text-[#99aabb]">
            There are {totalCount.toLocaleString()}{' '}
            {genreLabel ? <>{genreLabel.toLowerCase()}{' '}</> : null}
            releases
            {currentYear ? (
              <> released in <Link href={`/releases/year/${currentYear}`} className="font-bold text-white hover:underline">{currentYear}</Link></>
            ) : null}
            {!currentYear && activeDecade ? (
              <> released in the <Link href={`/releases/year/${navDecadeLabel}`} className="font-bold text-white hover:underline">{navDecadeLabel}</Link></>
            ) : null}
            .
          </p>
        </div>

        {/* ── Poster Grid ── Letterboxd style: pure posters with hover tooltip for BOTH small & large grids */}
        {loading ? (
          <div className="flex min-h-[300px] items-center justify-center">
            <BrandLoader className="h-6 w-auto" />
          </div>
        ) : filteredReleases.length > 0 ? (
          <div
            className={`my-4 grid ${
              gridSize === 'small'
                ? 'grid-cols-6 sm:grid-cols-12 gap-[6px]'
                : 'grid-cols-3 sm:grid-cols-6 gap-[10px]'
            }`}
          >
            {filteredReleases.map((release) => {
              const releaseYear = release.releaseDate ? new Date(release.releaseDate).getFullYear() : currentYear
              const averageRating =
                release.averageRating || release.ratingBreakdown?.average || release.stats?.averageRating

              const artworkUrl = release.artworkUrl

              return (
                <div key={release.id} className="group relative flex flex-col">
                  {/* Tooltip on hover (Title, Year, Rating without star icon) */}
                  <div className="pointer-events-none absolute -top-8 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-[4px] bg-[#445566] px-2.5 py-1 text-[11px] font-bold text-[#bbccdd] opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100">
                    {release.title} {releaseYear ? `(${releaseYear})` : ''}{averageRating && averageRating > 0 ? ` ${averageRating.toFixed(1)}` : ''}
                    <div className="absolute -bottom-1 left-1/2 h-0 w-0 -translate-x-1/2 border-x-4 border-t-4 border-x-transparent border-t-[#445566]" />
                  </div>

                  <Link href={releaseHref(release)}>
                    <div className="relative aspect-[2/3] w-full overflow-hidden rounded-[3px] bg-[#1c232b] shadow-md border-2 border-transparent transition-all duration-150 group-hover:border-[#00e054] group-hover:shadow-lg">
                      <CoverArt
                        title={release.title}
                        artworkUrl={artworkUrl}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </Link>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="my-12 text-center text-[#667788]">
            <p className="text-[14px]">No releases found matching your filter selection.</p>
          </div>
        )}

        {/* ── Thin divider before pagination ── */}
        {totalPages > 1 && <div className="mt-3 border-t border-[#2c3440]" />}

        {/* ── Letterboxd Pagination Controls (Boxed Previous / Next without arrows) ── */}
        {totalPages > 1 && (
          <div className="mt-3 flex items-center justify-between text-[12px]">
            {currentPage > 1 ? (
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="rounded-[3px] border border-transparent bg-[#1b2127] px-4 py-1.5 font-bold text-[#99aabb] transition-colors hover:bg-[#2c3440] hover:text-white"
              >
                Previous
              </button>
            ) : <div />}

            {currentPage < totalPages ? (
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="ml-auto rounded-[3px] border border-transparent bg-[#1b2127] px-4 py-1.5 font-bold text-[#99aabb] transition-colors hover:bg-[#2c3440] hover:text-white"
              >
                Next
              </button>
            ) : <div />}
          </div>
        )}
      </div>
    </main>
  )
}
