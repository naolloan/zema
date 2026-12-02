import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AppHeading } from '@/components/app-heading'
import { InfoBanner } from '@/components/info-banner'
import { ListCard } from '@/components/list-card'
import { PrimaryButton } from '@/components/primary-button'
import { ReleaseCard } from '@/components/release-card'
import { ReviewCard } from '@/components/review-card'
import { ScreenShell } from '@/components/screen-shell'
import { addReviewComment } from '@/lib/auth-api'
import { formatRatingValue } from '@/lib/format'
import { getTagFeed, toggleReviewLike } from '@/lib/music-api'
import { useAuthStore } from '@/store/auth-store'
import { colors, radius, spacing } from '@/theme/tokens'

type TagSection = 'all' | 'reviews' | 'lists' | 'releases' | 'diary'

export default function TagFeedScreen() {
  const { tag, username } = useLocalSearchParams<{ tag: string; username?: string }>()
  const rawTag = Array.isArray(tag) ? tag[0] : tag
  const decodedTag = rawTag ? decodeURIComponent(rawTag) : ''
  const scopedUsername = Array.isArray(username) ? username[0] : username
  const token = useAuthStore((state) => state.token)
  const queryClient = useQueryClient()
  const [section, setSection] = useState<TagSection>('all')

  const tagQuery = useQuery({
    queryKey: ['mobile-tag-feed', decodedTag, scopedUsername || 'global'],
    queryFn: () => getTagFeed(decodedTag, scopedUsername, 18),
    enabled: Boolean(decodedTag),
  })

  const likeReviewMutation = useMutation({
    mutationFn: (reviewId: string) => toggleReviewLike(reviewId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['mobile-tag-feed', decodedTag] })
    },
  })

  const commentReviewMutation = useMutation({
    mutationFn: ({ reviewId, content }: { reviewId: string; content: string }) =>
      addReviewComment(reviewId, { content }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['mobile-tag-feed', decodedTag] })
    },
  })

  const data = tagQuery.data

  const tabs: Array<{ key: TagSection; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'reviews', label: `Reviews (${data?.counts.reviews || 0})` },
    { key: 'lists', label: `Lists (${data?.counts.lists || 0})` },
    { key: 'releases', label: `Releases (${data?.counts.releases || 0})` },
    { key: 'diary', label: `Diary (${data?.counts.diaryEntries || 0})` },
  ]

  return (
    <ScreenShell>
      <ScrollView contentContainerStyle={styles.content}>
        <AppHeading
          eyebrow={data?.scopedUser ? `@${data.scopedUser.username} · Tag` : 'Community Tag'}
          title={`#${decodedTag || 'tag'}`}
        >
          {data?.scopedUser
            ? `Everything tagged #${decodedTag} by ${data.scopedUser.displayName || data.scopedUser.username}.`
            : `Releases, reviews, lists, and diary logs tagged #${decodedTag}.`}
        </AppHeading>

        {scopedUsername ? (
          <PrimaryButton
            label="View across all members"
            onPress={() => router.replace(`/tag/${encodeURIComponent(decodedTag)}` as any)}
            variant="ghost"
          />
        ) : null}

        {tagQuery.isLoading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.loadingText}>Loading #{decodedTag} feed…</Text>
          </View>
        ) : tagQuery.isError || !data ? (
          <InfoBanner tone="error" text="Could not load this tag feed right now." />
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
              {tabs.map((tab) => {
                const active = section === tab.key
                return (
                  <Pressable
                    key={tab.key}
                    onPress={() => setSection(tab.key)}
                    style={[styles.tabChip, active ? styles.tabChipActive : null]}
                  >
                    <Text style={[styles.tabText, active ? styles.tabTextActive : null]}>{tab.label}</Text>
                  </Pressable>
                )
              })}
            </ScrollView>

            {(section === 'all' || section === 'reviews') && data.reviews.length ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Reviews</Text>
                <View style={styles.stack}>
                  {data.reviews.map((review) => (
                    <ReviewCard
                      key={review.id}
                      review={review}
                      onToggleLike={token ? (id) => likeReviewMutation.mutate(id) : undefined}
                      onAddComment={token ? (reviewId, content) => commentReviewMutation.mutate({ reviewId, content }) : undefined}
                      liking={likeReviewMutation.isPending}
                      commenting={commentReviewMutation.isPending}
                      allowComments={Boolean(token)}
                    />
                  ))}
                </View>
              </View>
            ) : null}

            {(section === 'all' || section === 'lists') && data.lists.length ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Lists</Text>
                <View style={styles.stack}>
                  {data.lists.map((list) => (
                    <ListCard key={list.id} list={list} />
                  ))}
                </View>
              </View>
            ) : null}

            {(section === 'all' || section === 'releases') && data.releases.length ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Tagged releases</Text>
                <View style={styles.stack}>
                  {data.releases.map((release) => (
                    <ReleaseCard key={release.id} release={release} />
                  ))}
                </View>
              </View>
            ) : null}

            {(section === 'all' || section === 'diary') && data.diaryEntries.length ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Diary entries</Text>
                <View style={styles.stack}>
                  {data.diaryEntries.map((entry) => (
                    <View key={entry.id} style={styles.entryCard}>
                      <ReleaseCard release={entry.release} />
                      <Text style={styles.entryMeta}>
                        {entry.user ? `@${entry.user.username} · ` : ''}
                        {new Date(entry.listenedAt).toLocaleDateString()}
                        {entry.rating ? ` · ★ ${formatRatingValue(entry.rating)}` : ''}
                        {entry.relisten ? ' · Relisten' : ''}
                        {entry.notes ? ` · ${entry.notes}` : ''}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {!data.reviews.length && !data.lists.length && !data.releases.length && !data.diaryEntries.length ? (
              <InfoBanner tone="info" text={`Nothing is tagged #${decodedTag} yet.`} />
            ) : null}
          </>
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
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    color: colors.textMuted,
    fontSize: 14,
  },
  tabRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  tabChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  tabChipActive: {
    borderColor: colors.accent,
    backgroundColor: 'rgba(244,211,94,0.12)',
  },
  tabText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  tabTextActive: {
    color: colors.accent,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  stack: {
    gap: spacing.sm,
  },
  entryCard: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: spacing.sm,
  },
  entryMeta: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
  },
})
