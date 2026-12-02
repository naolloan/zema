import { router } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { AppHeading } from '@/components/app-heading'
import { InfoBanner } from '@/components/info-banner'
import { PrimaryButton } from '@/components/primary-button'
import { ReleaseCard } from '@/components/release-card'
import { ScreenShell } from '@/components/screen-shell'
import { TextField } from '@/components/text-field'
import { getPopularTags, getReleases, searchReleases } from '@/lib/music-api'
import { colors, radius, spacing } from '@/theme/tokens'
import type { MobileReleaseCatalogSort, MobileReleaseSummary } from '@/types'

const TYPE_FILTERS: Array<{ label: string; value?: MobileReleaseSummary['type'] }> = [
  { label: 'All' },
  { label: 'Albums', value: 'ALBUM' },
  { label: 'EPs', value: 'EP' },
  { label: 'Songs', value: 'SINGLE' },
  { label: 'Mixtapes', value: 'MIXTAPE' },
]

const SORT_OPTIONS: Array<{ label: string; value: MobileReleaseCatalogSort }> = [
  { label: 'Popular', value: 'popular' },
  { label: 'Top rated', value: 'rating' },
  { label: 'Newest', value: 'recent' },
]

export default function ExploreScreen() {
  const [queryText, setQueryText] = useState('')
  const [submittedQuery, setSubmittedQuery] = useState('')
  const [selectedType, setSelectedType] = useState<MobileReleaseSummary['type'] | undefined>(undefined)
  const [selectedSort, setSelectedSort] = useState<MobileReleaseCatalogSort>('popular')

  const isSearching = submittedQuery.trim().length > 0

  const searchQuery = useQuery({
    queryKey: ['mobile-search-releases', submittedQuery],
    queryFn: () => searchReleases(submittedQuery, 16),
    enabled: isSearching,
  })

  const catalogQuery = useQuery({
    queryKey: ['mobile-catalog-releases', selectedType ?? 'ALL', selectedSort],
    queryFn: () =>
      getReleases({
        type: selectedType,
        sort: selectedSort,
        limit: 16,
      }),
    enabled: !isSearching,
  })

  const popularTagsQuery = useQuery({
    queryKey: ['mobile-popular-tags'],
    queryFn: () => getPopularTags(14),
  })

  const items: MobileReleaseSummary[] = isSearching
    ? searchQuery.data || []
    : catalogQuery.data?.data || []

  const isLoading = isSearching ? searchQuery.isLoading : catalogQuery.isLoading
  const isError = isSearching ? searchQuery.isError : catalogQuery.isError

  function submitSearch() {
    setSubmittedQuery(queryText.trim())
  }

  return (
    <ScreenShell>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppHeading eyebrow="Explore" title="Browse & search the catalog">
          Filter releases by format and sort order, jump into community tags, or look up any record.
        </AppHeading>

        <View style={styles.searchCard}>
          <TextField
            label="Search albums, EPs, songs, and mixtapes"
            value={queryText}
            onChangeText={setQueryText}
            placeholder="Search by release title or artist"
            returnKeyType="search"
            onSubmitEditing={submitSearch}
          />
          <View style={styles.searchActions}>
            <View style={styles.flexOne}>
              <PrimaryButton label="Search catalog" onPress={submitSearch} />
            </View>
            {isSearching ? (
              <PrimaryButton
                label="Clear"
                onPress={() => {
                  setQueryText('')
                  setSubmittedQuery('')
                }}
                variant="ghost"
              />
            ) : null}
          </View>
        </View>

        {popularTagsQuery.data?.length ? (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Community tags</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
              {popularTagsQuery.data.map((item) => (
                <Pressable
                  key={item.tag}
                  onPress={() => router.push(`/tag/${encodeURIComponent(item.tag)}` as any)}
                  style={({ pressed }) => [styles.tagChip, pressed ? styles.pressed : null]}
                >
                  <Text style={styles.tagChipText}>#{item.tag}</Text>
                  <Text style={styles.tagChipCount}>{item.count}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {!isSearching ? (
          <View style={styles.section}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
              {TYPE_FILTERS.map((filter) => {
                const active = selectedType === filter.value
                return (
                  <Pressable
                    key={filter.label}
                    onPress={() => setSelectedType(filter.value)}
                    style={[styles.filterChip, active ? styles.filterChipActive : null]}
                  >
                    <Text style={[styles.filterText, active ? styles.filterTextActive : null]}>{filter.label}</Text>
                  </Pressable>
                )
              })}
            </ScrollView>

            <View style={styles.sortRow}>
              {SORT_OPTIONS.map((option) => {
                const active = selectedSort === option.value
                return (
                  <Pressable
                    key={option.value}
                    onPress={() => setSelectedSort(option.value)}
                    style={[styles.sortChip, active ? styles.sortChipActive : null]}
                  >
                    <Text style={[styles.sortText, active ? styles.sortTextActive : null]}>{option.label}</Text>
                  </Pressable>
                )
              })}
            </View>
          </View>
        ) : null}

        {isLoading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.loadingText}>{isSearching ? 'Searching releases…' : 'Loading catalog…'}</Text>
          </View>
        ) : null}

        {isError ? (
          <InfoBanner
            tone="error"
            text={isSearching ? 'Could not search right now.' : 'Could not load catalog releases right now.'}
          />
        ) : null}

        {items.length ? (
          <View style={styles.list}>
            {items.map((release) => (
              <ReleaseCard key={release.id} release={release} />
            ))}
          </View>
        ) : !isLoading && !isError ? (
          <InfoBanner
            tone="info"
            text={
              isSearching
                ? `No releases matched "${submittedQuery}".`
                : 'No releases matched that filter yet.'
            }
          />
        ) : null}
      </ScrollView>
    </ScreenShell>
  )
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  searchCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: spacing.sm,
  },
  searchActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flexOne: {
    flex: 1,
  },
  section: {
    gap: spacing.sm,
  },
  sectionLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  pillRow: {
    gap: spacing.xs,
    flexDirection: 'row',
  },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  tagChipText: {
    color: colors.accentSoft,
    fontSize: 12,
    fontWeight: '700',
  },
  tagChipCount: {
    color: colors.textSoft,
    fontSize: 11,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.8,
  },
  filterChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  filterChipActive: {
    borderColor: colors.accent,
    backgroundColor: 'rgba(244,211,94,0.12)',
  },
  filterText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  filterTextActive: {
    color: colors.accent,
  },
  sortRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  sortChip: {
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  sortChipActive: {
    borderColor: colors.accentSoft,
    backgroundColor: 'rgba(142,202,230,0.12)',
  },
  sortText: {
    color: colors.textSoft,
    fontSize: 12,
    fontWeight: '600',
  },
  sortTextActive: {
    color: colors.accentSoft,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    color: colors.textMuted,
    fontSize: 14,
  },
  list: {
    gap: spacing.sm,
  },
})
