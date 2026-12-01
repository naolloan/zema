'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Plus, Search, Trash2 } from 'lucide-react'
import { BrandLoader } from '@/components/brand/brand-logo'
import { ReleaseQuickMenu } from '@/components/music/release-quick-menu'
import type { List, Release } from '@/types'
import { addListItem, createList, deleteList, getMyLists } from '@/lib/auth-api'
import { searchMusic } from '@/lib/music-api'
import { listHref } from '@/lib/routes'
import { parseTagInput } from '@/lib/utils'

const listCategoryOptions = [
  { value: 'MIXED', label: 'Mixed' },
  { value: 'ALBUMS', label: 'Albums' },
  { value: 'SINGLES', label: 'Singles' },
  { value: 'EPS', label: 'EPs' },
  { value: 'MIXTAPES', label: 'Mixtapes' },
] as const

function formatListCategory(category: (typeof listCategoryOptions)[number]['value']) {
  return listCategoryOptions.find((option) => option.value === category)?.label || 'Mixed'
}

function formatReleaseType(type: Release['type']) {
  return {
    ALBUM: 'Album',
    SINGLE: 'Single',
    EP: 'EP',
    MIXTAPE: 'Mixtape',
  }[type]
}

function filterResultsForCategory(releases: Release[], category: List['category'] | undefined) {
  if (!category || category === 'MIXED') {
    return releases
  }

  const categoryReleaseMap: Record<Exclude<List['category'], 'MIXED'>, Release['type']> = {
    ALBUMS: 'ALBUM',
    SINGLES: 'SINGLE',
    EPS: 'EP',
    MIXTAPES: 'MIXTAPE',
  }

  return releases.filter((release) => release.type === categoryReleaseMap[category as Exclude<List['category'], 'MIXED'>])
}

interface ListManagerProps {
  userId: string
  lists: List[]
  onListsChange: (lists: List[]) => void
}

export function ListManager({ userId, lists, onListsChange }: ListManagerProps) {
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'MIXED' as (typeof listCategoryOptions)[number]['value'],
    isPublic: true,
    isRanked: false,
    tagsInput: '',
  })
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Release[]>([])
  const [selectedListId, setSelectedListId] = useState<string>('')
  const [loading, setLoading] = useState(false)
  const [searching, setSearching] = useState(false)
  const [mutatingId, setMutatingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const orderedLists = useMemo(
    () => [...lists].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [lists],
  )
  const selectedList = orderedLists.find((list) => list.id === selectedListId) || null

  function getErrorMessage(caught: any, fallback: string) {
    const raw = caught?.response?.data?.error
    if (typeof raw === 'string' && raw.trim()) return raw
    if (typeof raw?.message === 'string' && raw.message.trim()) return raw.message
    return fallback
  }

  async function refreshLists() {
    const fresh = await getMyLists(userId)
    onListsChange(fresh)
    if (fresh.length && !fresh.some((list) => list.id === selectedListId)) {
      setSelectedListId(fresh[0].id)
    }
  }

  async function handleCreateList(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const tags = parseTagInput(form.tagsInput)
      const created = await createList({
        title: form.title,
        description: form.description,
        category: form.category,
        isPublic: form.isPublic,
        isRanked: form.isRanked,
        tags: tags.length ? tags : undefined,
      })
      await refreshLists()
      setSelectedListId(created.id)
      setForm({ title: '', description: '', category: 'MIXED', isPublic: true, isRanked: false, tagsInput: '' })
    } catch (caught: any) {
      setError(getErrorMessage(caught, 'Unable to create list right now.'))
    } finally {
      setLoading(false)
    }
  }

  async function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSearching(true)
    setError(null)
    try {
      const data = await searchMusic(query, 'release')
      setResults(filterResultsForCategory(data?.releases || [], selectedList?.category))
    } catch {
      setError('Unable to search releases right now.')
    } finally {
      setSearching(false)
    }
  }

  async function handleAdd(releaseId: string) {
    if (!selectedListId) return
    setMutatingId(releaseId)
    setError(null)
    try {
      await addListItem(selectedListId, { releaseId })
      await refreshLists()
    } catch (caught: any) {
      setError(getErrorMessage(caught, 'Unable to add that release right now.'))
    } finally {
      setMutatingId(null)
    }
  }

  async function handleDeleteList(listId: string) {
    setMutatingId(listId)
    setError(null)
    try {
      await deleteList(listId)
      await refreshLists()
      if (selectedListId === listId) {
        setSelectedListId('')
      }
    } catch (caught: any) {
      setError(getErrorMessage(caught, 'Unable to delete this list right now.'))
    } finally {
      setMutatingId(null)
    }
  }

  return (
    <div id="manage-lists" className="grid gap-8 xl:grid-cols-[0.95fr_1.05fr]">
      <div className="space-y-4 rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 p-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#667788]">Create list</p>
          <h3 className="mt-1 font-['TiemposTextWeb',_Georgia,_serif] text-2xl font-bold text-white">Start a new collection</h3>
        </div>
        <form onSubmit={handleCreateList} className="space-y-3">
          <input
            value={form.title}
            onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
            placeholder="List title"
            className="h-10 w-full rounded-[3px] border border-[#445566] bg-[#14181c] px-3 text-sm text-white placeholder:text-[#667788] outline-none focus:border-[#00c030]"
          />
          <textarea
            value={form.description}
            onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
            placeholder="Description (optional)"
            className="min-h-[100px] w-full rounded-[3px] border border-[#445566] bg-[#14181c] px-3 py-2 text-sm text-white placeholder:text-[#667788] outline-none focus:border-[#00c030]"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              value={form.category}
              onChange={(event) => setForm((current) => ({ ...current, category: event.target.value as typeof form.category }))}
              className="h-10 w-full rounded-[3px] border border-[#445566] bg-[#14181c] px-3 text-sm text-white outline-none focus:border-[#00c030]"
            >
              {listCategoryOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <input
              value={form.tagsInput}
              onChange={(event) => setForm((current) => ({ ...current, tagsInput: event.target.value }))}
              placeholder="Tags (comma separated)"
              className="h-10 w-full rounded-[3px] border border-[#445566] bg-[#14181c] px-3 text-sm text-white placeholder:text-[#667788] outline-none focus:border-[#00c030]"
            />
          </div>
          <div className="flex flex-wrap gap-5 pt-1 text-xs text-[#d8e0e8]">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.isPublic}
                onChange={(event) => setForm((current) => ({ ...current, isPublic: event.target.checked }))}
                className="accent-[#00c030]"
              />
              Public list
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.isRanked}
                onChange={(event) => setForm((current) => ({ ...current, isRanked: event.target.checked }))}
                className="accent-[#00c030]"
              />
              Ranked list (numbered 1…N)
            </label>
          </div>
          <button
            type="submit"
            disabled={loading || !form.title.trim()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[3px] bg-[#00c030] px-5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {loading ? <BrandLoader className="h-4 w-auto" /> : <Plus className="h-4 w-4" />}
            Create list
          </button>
        </form>

        <div className="space-y-2.5 pt-2">
          {orderedLists.map((list) => (
            <div
              key={list.id}
              onClick={() => setSelectedListId(list.id)}
              className={
                selectedListId === list.id
                  ? 'flex cursor-pointer items-center justify-between rounded-[3px] border border-[#00c030]/50 bg-[#00c030]/10 px-4 py-3 transition'
                  : 'flex cursor-pointer items-center justify-between rounded-[3px] border border-[#2c3440] bg-[#14181c]/70 px-4 py-3 transition hover:border-[#445566]'
              }
            >
              <div className="min-w-0 pr-3 text-left">
                <p className="truncate font-semibold text-white">{list.title}</p>
                <p className="text-xs text-[#667788]">
                  {formatListCategory(list.category)} · {list.itemsCount} items
                  {list.isRanked ? ' · Ranked' : ''}
                  {!list.isPublic ? ' · Private' : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Link
                  href={listHref(list)}
                  onClick={(event) => event.stopPropagation()}
                  className="rounded-[3px] border border-[#445566] bg-[#2c3440] px-3 py-1.5 text-xs font-semibold text-[#d8e0e8] transition hover:text-white"
                >
                  Open
                </Link>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    void handleDeleteList(list.id)
                  }}
                  aria-label={`Delete ${list.title}`}
                  className="rounded-[3px] border border-[#445566] bg-[#2c3440] px-2.5 py-1.5 text-xs font-semibold text-[#99aabb] transition hover:text-[#ff8000]"
                >
                  {mutatingId === list.id ? <BrandLoader className="h-4 w-auto" /> : <Trash2 className="h-4 w-4" />}
                </button>
              </div>
            </div>
          ))}
          {!orderedLists.length ? (
            <div className="rounded-[3px] border border-dashed border-[#445566] bg-[#14181c]/50 px-4 py-5">
              <p className="text-sm font-semibold text-white">No lists yet</p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#99aabb]">
                Start with one public or private list, then search on the right to fill it.
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="space-y-4 rounded-[3px] border border-[#2c3440] bg-[#1f2b38]/60 p-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#40bcf4]">Add releases</p>
          <h3 className="mt-1 font-['TiemposTextWeb',_Georgia,_serif] text-2xl font-bold text-white">Fill a list from search</h3>
          <p className="mt-1.5 text-xs text-[#99aabb]">
            {selectedList
              ? `Adding to "${selectedList.title}" (${formatListCategory(selectedList.category)})`
              : 'Select one of your lists on the left first to add releases.'}
          </p>
        </div>
        <form onSubmit={handleSearch} className="flex flex-col gap-2.5 sm:flex-row">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search releases"
            className="h-10 flex-1 rounded-[3px] border border-[#445566] bg-[#14181c] px-3 text-sm text-white placeholder:text-[#667788] outline-none focus:border-[#00c030]"
          />
          <button
            type="submit"
            disabled={searching}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[3px] bg-[#00c030] px-5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {searching ? <BrandLoader className="h-4 w-auto" /> : <Search className="h-4 w-4" />}
            Search
          </button>
        </form>
        {error ? (
          <p className="rounded-[3px] border border-[#ff8000]/40 bg-[#ff8000]/10 px-4 py-2.5 text-xs text-[#ffd2a6]">{error}</p>
        ) : null}
        <div className="space-y-2.5">
          {results.slice(0, 8).map((release) => (
            <div key={release.id} className="flex items-center justify-between gap-4 rounded-[3px] border border-[#2c3440] bg-[#14181c]/70 px-4 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-semibold text-white">{release.title}</p>
                  <span className="rounded-[2px] border border-[#445566] bg-[#2c3440] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#40bcf4]">
                    {formatReleaseType(release.type)}
                  </span>
                </div>
                <p className="truncate text-xs text-[#99aabb]">{release.artistCredits.map((credit) => credit.artist.name).join(', ')}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <ReleaseQuickMenu
                  release={release}
                  buttonClassName="inline-flex h-8 w-8 items-center justify-center rounded-[3px] border border-[#445566] bg-[#2c3440] text-[#d8e0e8] transition hover:text-white"
                />
                <button
                  type="button"
                  disabled={!selectedListId || mutatingId === release.id}
                  onClick={() => handleAdd(release.id)}
                  className="rounded-[3px] bg-[#00c030] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00a629] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {mutatingId === release.id ? <BrandLoader className="h-4 w-auto" /> : 'Add'}
                </button>
              </div>
            </div>
          ))}
          {query.trim() && !searching && results.length === 0 ? (
            <p className="rounded-[3px] border border-[#2c3440] bg-[#14181c]/60 px-4 py-3 text-xs text-[#99aabb]">
              {selectedList?.category && selectedList.category !== 'MIXED'
                ? `No ${formatListCategory(selectedList.category).toLowerCase()} matched that search.`
                : 'No releases matched that search.'}
            </p>
          ) : null}
          {!query.trim() && !results.length ? (
            <div className="rounded-[3px] border border-dashed border-[#445566] bg-[#14181c]/50 px-4 py-5">
              <p className="text-sm font-semibold text-white">Search to add releases</p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#99aabb]">
                Select a list on the left, search by title or artist, and click Add to append it.
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
