import { router } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AppHeading } from '@/components/app-heading'
import { InfoBanner } from '@/components/info-banner'
import { ListCard } from '@/components/list-card'
import { PrimaryButton } from '@/components/primary-button'
import { ScreenShell } from '@/components/screen-shell'
import { TextField } from '@/components/text-field'
import { createList, getDiscoverLists, getMyLists, getRankedLists } from '@/lib/auth-api'
import { useAuthStore } from '@/store/auth-store'
import { colors, radius, spacing } from '@/theme/tokens'
import type { ListCategory, MobileListDiscoverySort } from '@/types'

type ListSortTab = MobileListDiscoverySort | 'weekly'

const SORT_TABS: Array<{ label: string; value: ListSortTab }> = [
  { label: 'Popular', value: 'popular' },
  { label: 'Recent', value: 'recent' },
  { label: 'Network', value: 'network' },
  { label: 'Weekly', value: 'weekly' },
]

const CATEGORY_OPTIONS: ListCategory[] = ['MIXED', 'ALBUMS', 'EPS', 'SINGLES', 'MIXTAPES']

function parseTagsInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((item) => item.trim().replace(/^#/, '').toLowerCase())
        .filter(Boolean),
    ),
  ).slice(0, 12)
}

export default function ListsScreen() {
  const token = useAuthStore((state) => state.token)
  const user = useAuthStore((state) => state.user)
  const queryClient = useQueryClient()

  const [sort, setSort] = useState<ListSortTab>('popular')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<ListCategory>('MIXED')
  const [isPublic, setIsPublic] = useState(true)
  const [isRanked, setIsRanked] = useState(false)
  const [tagsText, setTagsText] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const discoverQuery = useQuery({
    queryKey: ['mobile-lists-discover', sort],
    queryFn: () =>
      sort === 'weekly'
        ? getDiscoverLists('weekly', 12, 0)
        : getRankedLists(sort, 12, 0),
  })

  const myListsQuery = useQuery({
    queryKey: ['mobile-my-lists', user?.id],
    queryFn: () => getMyLists(user!.id),
    enabled: Boolean(token && user?.id),
  })

  const createMutation = useMutation({
    mutationFn: () =>
      createList({
        title: title.trim(),
        description: description.trim() || undefined,
        category,
        isPublic,
        isRanked,
        tags: parseTagsInput(tagsText),
      }),
    onSuccess: (created) => {
      setTitle('')
      setDescription('')
      setTagsText('')
      setIsRanked(false)
      setErrorMessage(null)
      setFeedback(`Created "${created.title}".`)
      queryClient.invalidateQueries({ queryKey: ['mobile-lists-discover'] })
      queryClient.invalidateQueries({ queryKey: ['mobile-my-lists'] })
      router.push(`/lists/${encodeURIComponent(created.slug || created.id)}`)
    },
    onError: (caught: any) => {
      setFeedback(null)
      setErrorMessage(caught?.response?.data?.error || 'Could not create that list.')
    },
  })

  return (
    <ScreenShell>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppHeading eyebrow="Lists" title="Community lists & collections">
          Browse ranked and themed collections, or build and order your own list from mobile.
        </AppHeading>

        <View style={styles.sortRow}>
          {SORT_TABS.map((tab) => {
            const active = sort === tab.value
            return (
              <Pressable
                key={tab.value}
                onPress={() => setSort(tab.value)}
                style={[styles.sortChip, active ? styles.sortChipActive : null]}
              >
                <Text style={[styles.sortText, active ? styles.sortTextActive : null]}>{tab.label}</Text>
              </Pressable>
            )
          })}
        </View>

        {discoverQuery.isLoading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.loadingText}>Loading community lists…</Text>
          </View>
        ) : discoverQuery.isError ? (
          <InfoBanner tone="error" text="Could not load lists right now." />
        ) : discoverQuery.data?.data?.length ? (
          <View style={styles.listStack}>
            {discoverQuery.data.data.map((list) => (
              <ListCard key={list.id} list={list} />
            ))}
          </View>
        ) : (
          <InfoBanner tone="info" text="No public lists matched that sort yet." />
        )}

        {token && user ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Create a list</Text>
            <View style={styles.formCard}>
              <TextField
                label="Title"
                value={title}
                onChangeText={setTitle}
                placeholder="Late night headphones rotation"
              />
              <TextField
                label="Description"
                value={description}
                onChangeText={setDescription}
                placeholder="Optional note or curatorial premise"
                multiline
              />
              <TextField
                label="Tags"
                value={tagsText}
                onChangeText={setTagsText}
                placeholder="ambient, late-night, 2020s"
              />

              <Text style={styles.fieldLabel}>Category</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>
                {CATEGORY_OPTIONS.map((option) => {
                  const active = category === option
                  return (
                    <Pressable
                      key={option}
                      onPress={() => setCategory(option)}
                      style={[styles.categoryChip, active ? styles.categoryChipActive : null]}
                    >
                      <Text style={[styles.categoryText, active ? styles.categoryTextActive : null]}>{option}</Text>
                    </Pressable>
                  )
                })}
              </ScrollView>

              <View style={styles.toggleRow}>
                <Pressable
                  onPress={() => setIsPublic((current) => !current)}
                  style={[styles.toggleChip, isPublic ? styles.toggleChipActive : null]}
                >
                  <Text style={[styles.toggleText, isPublic ? styles.toggleTextActive : null]}>
                    {isPublic ? 'Public list' : 'Private list'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setIsRanked((current) => !current)}
                  style={[styles.toggleChip, isRanked ? styles.toggleChipActive : null]}
                >
                  <Text style={[styles.toggleText, isRanked ? styles.toggleTextActive : null]}>
                    {isRanked ? 'Ranked (#1, #2…)' : 'Unranked'}
                  </Text>
                </Pressable>
              </View>

              {feedback ? <InfoBanner tone="success" text={feedback} /> : null}
              {errorMessage ? <InfoBanner tone="error" text={errorMessage} /> : null}

              <PrimaryButton
                label={createMutation.isPending ? 'Creating…' : 'Create list'}
                loading={createMutation.isPending}
                disabled={createMutation.isPending || title.trim().length === 0}
                onPress={() => createMutation.mutate()}
              />
            </View>

            <Text style={styles.sectionTitle}>Your lists</Text>
            {myListsQuery.isLoading ? (
              <Text style={styles.loadingText}>Loading your lists…</Text>
            ) : myListsQuery.data?.length ? (
              <View style={styles.listStack}>
                {myListsQuery.data.map((list) => (
                  <ListCard key={list.id} list={list} />
                ))}
              </View>
            ) : (
              <InfoBanner tone="info" text="You haven't created a list yet." />
            )}
          </View>
        ) : (
          <View style={styles.formCard}>
            <InfoBanner tone="info" text="Sign in to create ranked collections and save releases to lists." />
            <PrimaryButton label="Sign in" onPress={() => router.push('/(auth)/login')} />
          </View>
        )}
      </ScrollView>
    </ScreenShell>
  )
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  sortRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  sortChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  sortChipActive: {
    borderColor: colors.accent,
    backgroundColor: 'rgba(244,211,94,0.12)',
  },
  sortText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  sortTextActive: {
    color: colors.accent,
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
  listStack: {
    gap: spacing.sm,
  },
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  formCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: spacing.md,
  },
  fieldLabel: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  categoryRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  categoryChip: {
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  categoryChipActive: {
    borderColor: colors.accentSoft,
    backgroundColor: 'rgba(142,202,230,0.12)',
  },
  categoryText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  categoryTextActive: {
    color: colors.accentSoft,
  },
  toggleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  toggleChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  toggleChipActive: {
    borderColor: colors.success,
    backgroundColor: 'rgba(72,199,116,0.14)',
  },
  toggleText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  toggleTextActive: {
    color: colors.success,
  },
})
