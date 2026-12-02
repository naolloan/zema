import { router, useLocalSearchParams } from 'expo-router'
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AppHeading } from '@/components/app-heading'
import { InfoBanner } from '@/components/info-banner'
import { PrimaryButton } from '@/components/primary-button'
import { ReleaseCard } from '@/components/release-card'
import { ReviewCard } from '@/components/review-card'
import { ScreenShell } from '@/components/screen-shell'
import { addReviewComment } from '@/lib/auth-api'
import { getReviewById, toggleReviewLike } from '@/lib/music-api'
import { useAuthStore } from '@/store/auth-store'
import { colors, spacing } from '@/theme/tokens'

export default function ReviewDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const reviewId = Array.isArray(id) ? id[0] : id
  const token = useAuthStore((state) => state.token)
  const queryClient = useQueryClient()

  const reviewQuery = useQuery({
    queryKey: ['mobile-review-detail', reviewId],
    queryFn: () => getReviewById(reviewId),
    enabled: Boolean(reviewId),
  })

  const likeMutation = useMutation({
    mutationFn: (targetId: string) => toggleReviewLike(targetId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['mobile-review-detail', reviewId] })
    },
  })

  const commentMutation = useMutation({
    mutationFn: ({ targetId, content }: { targetId: string; content: string }) =>
      addReviewComment(targetId, { content }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['mobile-review-detail', reviewId] })
    },
  })

  const review = reviewQuery.data

  return (
    <ScreenShell>
      <ScrollView contentContainerStyle={styles.content}>
        <AppHeading eyebrow="Review" title={review?.release?.title || 'Member review'} />

        {reviewQuery.isLoading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.loadingText}>Loading review…</Text>
          </View>
        ) : reviewQuery.isError || !review ? (
          <InfoBanner tone="error" text="Could not load this review right now." />
        ) : (
          <>
            {review.release ? <ReleaseCard release={review.release} /> : null}
            <ReviewCard
              review={review}
              onToggleLike={token ? (targetId) => likeMutation.mutate(targetId) : undefined}
              onAddComment={token ? (targetId, content) => commentMutation.mutate({ targetId, content }) : undefined}
              liking={likeMutation.isPending}
              commenting={commentMutation.isPending}
              allowComments={Boolean(token)}
            />
            {review.release ? (
              <PrimaryButton
                label="Open release page"
                onPress={() =>
                  router.push(`/releases/${encodeURIComponent(review.release!.slug || review.release!.id)}`)
                }
                variant="ghost"
              />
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
})
