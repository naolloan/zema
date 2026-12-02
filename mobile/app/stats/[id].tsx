import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { AppHeading } from '@/components/app-heading'
import { ArtistCard } from '@/components/artist-card'
import { FeatureCard } from '@/components/feature-card'
import { InfoBanner } from '@/components/info-banner'
import { PrimaryButton } from '@/components/primary-button'
import { ReleaseCard } from '@/components/release-card'
import { ScreenShell } from '@/components/screen-shell'
import { formatRatingValue } from '@/lib/format'
import { getUserStats } from '@/lib/music-api'
import { colors, radius, spacing } from '@/theme/tokens'

export default function UserStatsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const userKey = Array.isArray(id) ? id[0] : id
  const [selectedYear, setSelectedYear] = useState<number | undefined>(undefined)

  const statsQuery = useQuery({
    queryKey: ['mobile-user-stats', userKey, selectedYear ?? 'all'],
    queryFn: () => getUserStats(userKey, selectedYear),
    enabled: Boolean(userKey),
  })

  const stats = statsQuery.data
  const maxHistogram = Math.max(1, ...(stats?.ratingHistogram || []).map((item) => item.count))
  const maxMonth = Math.max(1, ...(stats?.monthlyLogs || []).map((item) => item.count))

  return (
    <ScreenShell>
      <ScrollView contentContainerStyle={styles.content}>
        <AppHeading
          eyebrow={stats?.selectedYear ? `Year in Music · ${stats.selectedYear}` : 'Member Stats · All Time'}
          title={stats ? stats.user.displayName || stats.user.username : 'Listening Stats'}
        >
          {stats ? `@${stats.user.username}'s ratings, monthly cadence, genres, artists, and tags.` : undefined}
        </AppHeading>

        {stats?.user ? (
          <PrimaryButton
            label="Back to member profile"
            onPress={() => router.push(`/users/${encodeURIComponent(stats.user.username || stats.user.id)}`)}
            variant="ghost"
          />
        ) : null}

        {statsQuery.isLoading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.loadingText}>Crunching listening stats…</Text>
          </View>
        ) : statsQuery.isError || !stats ? (
          <InfoBanner tone="error" text="Could not load stats for this member." />
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.yearRow}>
              <Pressable
                onPress={() => setSelectedYear(undefined)}
                style={[styles.yearChip, selectedYear === undefined ? styles.yearChipActive : null]}
              >
                <Text style={[styles.yearText, selectedYear === undefined ? styles.yearTextActive : null]}>All time</Text>
              </Pressable>
              {stats.availableYears.map((year) => {
                const active = selectedYear === year
                return (
                  <Pressable
                    key={year}
                    onPress={() => setSelectedYear(year)}
                    style={[styles.yearChip, active ? styles.yearChipActive : null]}
                  >
                    <Text style={[styles.yearText, active ? styles.yearTextActive : null]}>{year}</Text>
                  </Pressable>
                )
              })}
            </ScrollView>

            <View style={styles.grid}>
              <StatTile label="Listened" value={String(stats.totals.listenedReleases)} />
              <StatTile label="Diary logs" value={String(stats.totals.diaryLogs)} />
              <StatTile label="Reviews" value={String(stats.totals.reviews)} />
              <StatTile label="Ratings" value={String(stats.totals.ratings)} />
              <StatTile label="Avg rating" value={stats.totals.averageRating ? formatRatingValue(stats.totals.averageRating) : '—'} />
              <StatTile label="Relistens" value={String(stats.totals.relistens)} />
              <StatTile label="Liked" value={String(stats.totals.likedReleases)} />
              <StatTile label="Lists" value={String(stats.totals.lists)} />
            </View>

            <FeatureCard title="Rating distribution">
              <View style={styles.barStack}>
                {stats.ratingHistogram.map((bucket) => (
                  <View key={bucket.value} style={styles.barRow}>
                    <Text style={styles.barLabel}>★ {formatRatingValue(bucket.value)}</Text>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { width: `${Math.round((bucket.count / maxHistogram) * 100)}%` }]} />
                    </View>
                    <Text style={styles.barCount}>{bucket.count}</Text>
                  </View>
                ))}
              </View>
            </FeatureCard>

            <FeatureCard title={`Monthly cadence (${stats.monthlyYear})`}>
              <View style={styles.barStack}>
                {stats.monthlyLogs.map((month) => (
                  <View key={month.month} style={styles.barRow}>
                    <Text style={styles.barLabel}>{month.month}</Text>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFillSoft,
                          { width: `${Math.round((month.count / maxMonth) * 100)}%` },
                        ]}
                      />
                    </View>
                    <Text style={styles.barCount}>{month.count}</Text>
                  </View>
                ))}
              </View>
            </FeatureCard>

            {stats.topGenres.length ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Top genres</Text>
                <View style={styles.chipWrap}>
                  {stats.topGenres.map((item) => (
                    <View key={item.genre} style={styles.chip}>
                      <Text style={styles.chipText}>
                        {item.genre} · {item.count}
                        {item.averageRating ? ` (★ ${formatRatingValue(item.averageRating)})` : ''}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {stats.decades.length ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Decades</Text>
                <View style={styles.chipWrap}>
                  {stats.decades.map((item) => (
                    <View key={item.decade} style={styles.chip}>
                      <Text style={styles.chipText}>
                        {item.decade} · {item.count}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {stats.topTags.length ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Top tags</Text>
                <View style={styles.chipWrap}>
                  {stats.topTags.map((item) => (
                    <Pressable
                      key={item.tag}
                      onPress={() =>
                        router.push(
                          `/tag/${encodeURIComponent(item.tag)}?username=${encodeURIComponent(stats.user.username)}` as any,
                        )
                      }
                      style={styles.tagChip}
                    >
                      <Text style={styles.tagText}>
                        #{item.tag} ({item.count})
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            {stats.topArtists.length ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Top artists</Text>
                <View style={styles.stack}>
                  {stats.topArtists.map((entry) => (
                    <View key={entry.artist.id} style={styles.artistEntry}>
                      <ArtistCard artist={entry.artist} />
                      <Text style={styles.artistMeta}>
                        {entry.releaseCount} releases · {entry.logCount} logs
                        {entry.averageRating ? ` · avg ★ ${formatRatingValue(entry.averageRating)}` : ''}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {stats.highestRated.length ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Highest rated</Text>
                <View style={styles.stack}>
                  {stats.highestRated.map((release) => (
                    <ReleaseCard key={release.id} release={release} />
                  ))}
                </View>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </ScreenShell>
  )
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileValue}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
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
  yearRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  yearChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  yearChipActive: {
    borderColor: colors.accent,
    backgroundColor: 'rgba(244,211,94,0.12)',
  },
  yearText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  yearTextActive: {
    color: colors.accent,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tile: {
    width: '48%',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: 2,
  },
  tileValue: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '700',
  },
  tileLabel: {
    color: colors.textSoft,
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  barStack: {
    gap: 8,
    marginTop: 6,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  barLabel: {
    width: 44,
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  barTrack: {
    flex: 1,
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  barFillSoft: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.success,
  },
  barCount: {
    width: 28,
    textAlign: 'right',
    color: colors.textSoft,
    fontSize: 12,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  tagChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(142,202,230,0.28)',
    backgroundColor: 'rgba(142,202,230,0.08)',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  tagText: {
    color: colors.accentSoft,
    fontSize: 12,
    fontWeight: '700',
  },
  stack: {
    gap: spacing.sm,
  },
  artistEntry: {
    gap: 4,
  },
  artistMeta: {
    color: colors.textSoft,
    fontSize: 12,
    paddingHorizontal: 4,
  },
})
