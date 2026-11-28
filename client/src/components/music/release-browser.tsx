'use client'

import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { Input } from '@/components/ui/input'
import { getReleases } from '@/lib/music-api'
import { ReleaseCard } from '@/components/music/release-card'
import type { Release, ReleaseCatalogSort } from '@/types'

type ReleaseTypeFilter = 'ALL' | 'ALBUM' | 'SINGLE' | 'EP' | 'MIXTAPE'
type DecadeFilter = 'ALL' | '2020s' | '2010s' | '2000s' | '1990s' | '1980s' | '1970s'
type RatingFilter = 'ALL' | '4' | '3' | '2'

interface ReleaseBrowserProps {
  seedReleases: Release[]
  seedTotal?: number
}

function dedupeReleases(releases: Release[]) {
  const seen = new Set<string>()
  return releases.filter((release) => {
    if (seen.has(release.id)) {
      return false
    }

    seen.add(release.id)
    return true
  })
}

export function ReleaseBrowser({ seedReleases, seedTotal = seedReleases.length }: ReleaseBrowserProps) {
  const [query, setQuery] = useState('')
  const [genre, setGenre] = useState('')
  const [type, setType] = useState<ReleaseTypeFilter>('ALL')
  const [decade, setDecade] = useState<DecadeFilter>('ALL')
  const [rating, setRating] = useState<RatingFilter>('ALL')
  const [sort, setSort] = useState<ReleaseCatalogSort>('popular')
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<Release[]>([])
  const [resultTotal, setResultTotal] = useState(seedTotal)
  const [hasSearched, setHasSearched] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const displayedReleases = useMemo(() => {
    return dedupeReleases(hasSearched ? results : seedReleases)
  }, [hasSearched, results, seedReleases])

  async function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSearching(true)
    setError(null)

    try {
      const response = await getReleases({
        query: query.trim() || undefined,
        genre: genre.trim() || undefined,
        decade: decade === 'ALL' ? undefined : decade,
        ratingMin: rating === 'ALL' ? undefined : Number(rating),
        sort,
        type: type === 'ALL' ? undefined : type,
        limit: 48,
      })

      if (!response) {
        setError('The catalog could not be loaded. Please try again.')
        return
      }

      setResults(response.data)
      setResultTotal(response.pagination.total)
      setHasSearched(true)
    } finally {
      setSearching(false)
    }
  }

  return (
    <section className="z-panel p-6">
      <div className="mb-6">
        <p className="z-kicker text-[#8ecae6]">Search and filter</p>
        <h2 className="mt-2 text-3xl font-semibold text-white">Find a release</h2>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-white/64">
          Narrow the catalog by format, decade, rating, or release date.
        </p>
      </div>

      <form onSubmit={handleSearch} className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Release or artist"
          aria-label="Search by release or artist"
          className="z-input h-12 border-white/12 bg-white/10 px-5 text-white placeholder:text-white/40 xl:col-span-2"
        />
        <Input
          value={genre}
          onChange={(event) => setGenre(event.target.value)}
          placeholder="Genre (for example, hip hop)"
          aria-label="Filter by genre"
          className="z-input h-12 border-white/12 bg-white/10 px-5 text-white placeholder:text-white/40"
        />
        <select aria-label="Filter by release type" value={type} onChange={(event) => setType(event.target.value as ReleaseTypeFilter)} className="z-input h-12 border border-white/12 bg-white/10 px-4 text-sm text-white outline-none">
          <option value="ALL">All types</option>
          <option value="ALBUM">Albums</option>
          <option value="SINGLE">Songs</option>
          <option value="EP">EPs</option>
          <option value="MIXTAPE">Mixtapes</option>
        </select>
        <select aria-label="Filter by decade" value={decade} onChange={(event) => setDecade(event.target.value as DecadeFilter)} className="z-input h-12 border border-white/12 bg-white/10 px-4 text-sm text-white outline-none">
          <option value="ALL">Any decade</option>
          <option value="2020s">2020s</option>
          <option value="2010s">2010s</option>
          <option value="2000s">2000s</option>
          <option value="1990s">1990s</option>
          <option value="1980s">1980s</option>
          <option value="1970s">1970s</option>
        </select>
        <select aria-label="Filter by minimum rating" value={rating} onChange={(event) => setRating(event.target.value as RatingFilter)} className="z-input h-12 border border-white/12 bg-white/10 px-4 text-sm text-white outline-none">
          <option value="ALL">All ratings</option>
          <option value="4">Rated 4.0+</option>
          <option value="3">Rated 3.0+</option>
          <option value="2">Rated 2.0+</option>
        </select>
        <select aria-label="Sort releases" value={sort} onChange={(event) => setSort(event.target.value as ReleaseCatalogSort)} className="z-input h-12 border border-white/12 bg-white/10 px-4 text-sm text-white outline-none">
          <option value="popular">Most popular</option>
          <option value="recent">Newest releases</option>
          <option value="rating">Highest rated</option>
          <option value="name">Title A–Z</option>
        </select>
        <button
          type="submit"
          disabled={searching}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-[#00c030] px-6 text-sm font-semibold text-[#14181c] transition hover:bg-[#00a629] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {searching ? <BrandLoader className="h-4 w-auto" /> : <Search className="h-4 w-4" />}
          Apply filters
        </button>
      </form>

      <div className="mt-6 flex items-center justify-between gap-4">
        <p className="text-sm text-white/60">
          {hasSearched
            ? `${resultTotal} matching release${resultTotal === 1 ? '' : 's'}`
            : `Showing ${displayedReleases.length} of ${resultTotal} popular releases.`}
        </p>
      </div>

      {error ? <p className="mt-4 text-sm text-[#ff8f70]">{error}</p> : null}

      {displayedReleases.length ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {displayedReleases.map((release) => (
            <ReleaseCard key={`browse-${release.id}`} release={release} />
          ))}
        </div>
      ) : (
        <div className="z-card mt-6 p-6 text-white/60">
          No releases matched this search and filter combination.
        </div>
      )}
    </section>
  )
}
