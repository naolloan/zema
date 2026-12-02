import { useLocalSearchParams } from 'expo-router'
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { AppHeading } from '@/components/app-heading'
import { FeatureCard } from '@/components/feature-card'
import { InfoBanner } from '@/components/info-banner'
import { PrimaryButton } from '@/components/primary-button'
import { ReleaseCard } from '@/components/release-card'
import { ScreenShell } from '@/components/screen-shell'
import { getArtist } from '@/lib/music-api'
import { colors, spacing } from '@/theme/tokens'

export default function ArtistDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const artistKey = Array.isArray(id) ? id[0] : id

  const artistQuery = useQuery({
    queryKey: ['mobile-artist-detail', artistKey],
    queryFn: () => getArtist(artistKey),
    enabled: Boolean(artistKey),
  })

  const artist = artistQuery.data

  return (
    <ScreenShell>
      <ScrollView contentContainerStyle={styles.content}>
        {artistQuery.isLoading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.loadingText}>Loading artist discography…</Text>
          </View>
        ) : artistQuery.isError || !artist ? (
          <InfoBanner tone="error" text="Could not load that artist right now." />
        ) : (
          <>
            <AppHeading
              eyebrow={artist.type === 'GROUP' ? 'Group' : 'Artist'}
              title={artist.name}
            >
              {artist.disambiguation || `${artist.releaseCount ?? artist.releases.length} releases in the catalog`}
            </AppHeading>

            {artist.bio ? <FeatureCard title="About">{artist.bio}</FeatureCard> : null}

            {artist.spotifyUrl ? (
              <PrimaryButton
                label="Open in Spotify"
                onPress={() => {
                  void Linking.openURL(artist.spotifyUrl!)
                }}
                variant="ghost"
              />
            ) : null}

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Discography</Text>
              {artist.releases.length ? (
                <View style={styles.stack}>
                  {artist.releases.map((release) => (
                    <ReleaseCard key={release.id} release={release} />
                  ))}
                </View>
              ) : (
                <InfoBanner tone="info" text="No releases indexed for this artist yet." />
              )}
            </View>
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
})
