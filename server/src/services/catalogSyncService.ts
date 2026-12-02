import { ArtistRole, ArtistType, ReleaseType } from '@prisma/client';
import { prisma } from '../prisma';
import { allocateUniqueSlug, buildReleaseSlugBase, slugifyText } from '../utils/slugs';
import { releaseSummaryInclude, trackInclude } from '../utils/serializers';

export function normalizeCatalogText(value: string | null | undefined): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function getCatalogReleaseYear(value: Date | string | null | undefined): number | null {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.getUTCFullYear();
}

export function parseCatalogDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  if (/^\d{4}$/.test(value)) {
    return new Date(`${value}-01-01T00:00:00.000Z`);
  }
  if (/^\d{4}-\d{2}$/.test(value)) {
    return new Date(`${value}-01T00:00:00.000Z`);
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function mapSpotifyReleaseType(albumType: string | null | undefined, title: string): ReleaseType {
  const normalizedTitle = (title || '').toLowerCase();
  if (normalizedTitle.includes('mixtape')) {
    return 'MIXTAPE';
  }
  if ((albumType || '').toLowerCase() === 'single') {
    return 'SINGLE';
  }
  return 'ALBUM';
}

export function isSameCanonicalReleaseCandidate(
  candidate: {
    title: string;
    artistName: string;
    type: ReleaseType;
    releaseDate: Date | string | null | undefined;
  },
  existing: {
    title: string;
    artistName: string;
    type: ReleaseType;
    releaseDate: Date | string | null | undefined;
  },
): boolean {
  const candidateArtist = normalizeCatalogText(candidate.artistName);
  const existingArtist = normalizeCatalogText(existing.artistName);
  if (!candidateArtist || candidateArtist === 'various artists' || candidateArtist !== existingArtist) {
    return false;
  }

  if (candidate.type !== existing.type) {
    return false;
  }

  if (normalizeCatalogText(candidate.title) !== normalizeCatalogText(existing.title)) {
    return false;
  }

  const candidateYear = getCatalogReleaseYear(candidate.releaseDate);
  const existingYear = getCatalogReleaseYear(existing.releaseDate);
  if (candidateYear !== null && existingYear !== null && candidateYear !== existingYear) {
    return false;
  }

  return true;
}

export async function findOrCreateCanonicalArtist(input: {
  name: string;
  spotifyId?: string | null;
  musicBrainzId?: string | null;
  type?: ArtistType;
  disambiguation?: string | null;
}) {
  if (input.spotifyId) {
    const bySpotify = await prisma.artist.findFirst({ where: { spotifyId: input.spotifyId } });
    if (bySpotify) {
      if (!bySpotify.slug) {
        const slug = await allocateUniqueSlug(
          slugifyText(bySpotify.name, 'artist'),
          async (candidate) => Boolean(await prisma.artist.findFirst({ where: { slug: candidate }, select: { id: true } })),
        );
        return prisma.artist.update({ where: { id: bySpotify.id }, data: { slug } });
      }
      return bySpotify;
    }
  }

  if (input.musicBrainzId) {
    const byMb = await prisma.artist.findFirst({ where: { musicBrainzId: input.musicBrainzId } });
    if (byMb) {
      if (!byMb.slug) {
        const slug = await allocateUniqueSlug(
          slugifyText(byMb.name, 'artist'),
          async (candidate) => Boolean(await prisma.artist.findFirst({ where: { slug: candidate }, select: { id: true } })),
        );
        return prisma.artist.update({ where: { id: byMb.id }, data: { slug } });
      }
      return byMb;
    }
  }

  const trimmedName = (input.name || 'Unknown Artist').trim();
  if (normalizeCatalogText(trimmedName) !== 'various artists') {
    const byName = await prisma.artist.findFirst({
      where: {
        name: { equals: trimmedName, mode: 'insensitive' },
        ...(input.spotifyId ? { spotifyId: null } : {}),
        ...(input.musicBrainzId ? { musicBrainzId: null } : {}),
      },
    });
    if (byName) {
      const updates: Record<string, any> = {};
      if (input.spotifyId && !byName.spotifyId) updates.spotifyId = input.spotifyId;
      if (input.musicBrainzId && !byName.musicBrainzId) updates.musicBrainzId = input.musicBrainzId;
      if (!byName.slug) {
        updates.slug = await allocateUniqueSlug(
          slugifyText(byName.name, 'artist'),
          async (candidate) => Boolean(await prisma.artist.findFirst({ where: { slug: candidate }, select: { id: true } })),
        );
      }
      if (Object.keys(updates).length > 0) {
        return prisma.artist.update({ where: { id: byName.id }, data: updates });
      }
      return byName;
    }
  }

  const slug = await allocateUniqueSlug(
    slugifyText(trimmedName, 'artist'),
    async (candidate) => Boolean(await prisma.artist.findFirst({ where: { slug: candidate }, select: { id: true } })),
  );

  return prisma.artist.create({
    data: {
      slug,
      spotifyId: input.spotifyId || null,
      musicBrainzId: input.musicBrainzId || null,
      name: trimmedName,
      type: input.type || 'INDIVIDUAL',
      disambiguation: input.disambiguation || null,
    },
  });
}

export async function findOrCreateCanonicalReleaseFromSpotify(
  album: any,
  options: {
    include?: any;
    onCreated?: (release: any) => Promise<void>;
  } = {},
) {
  const include = options.include ?? releaseSummaryInclude;

  const existingBySpotify = await prisma.release.findFirst({
    where: { spotifyId: album.id },
    include,
  });
  if (existingBySpotify) {
    return existingBySpotify;
  }

  const credits = album.artists || [];
  if (credits.length === 0) {
    return null;
  }

  const artists = [];
  for (const credit of credits) {
    artists.push(await findOrCreateCanonicalArtist({ name: credit.name, spotifyId: credit.id }));
  }

  const primaryArtist = artists[0];
  const parsedReleaseDate = parseCatalogDate(album.release_date);
  const releaseType = mapSpotifyReleaseType(album.album_type, album.name);

  if (normalizeCatalogText(primaryArtist.name) !== 'various artists') {
    const candidatePool = await prisma.release.findMany({
      where: {
        artistId: primaryArtist.id,
        type: releaseType,
        title: { equals: (album.name || '').trim(), mode: 'insensitive' },
      },
      include,
      orderBy: [{ createdAt: 'asc' }],
    });

    const match = candidatePool.find((existing) =>
      isSameCanonicalReleaseCandidate(
        {
          title: album.name,
          artistName: primaryArtist.name,
          type: releaseType,
          releaseDate: parsedReleaseDate,
        },
        {
          title: existing.title,
          artistName: primaryArtist.name,
          type: existing.type,
          releaseDate: existing.releaseDate,
        },
      ),
    );

    if (match) {
      const updates: Record<string, any> = {};
      if (!match.spotifyId && album.id) updates.spotifyId = album.id;
      if (!match.artworkUrl && album.images?.[0]?.url) updates.artworkUrl = album.images[0].url;
      if (!match.releaseDate && parsedReleaseDate) updates.releaseDate = parsedReleaseDate;
      if (!match.slug) {
        updates.slug = await allocateUniqueSlug(
          buildReleaseSlugBase(match.title, match.releaseDate || parsedReleaseDate),
          async (candidate) => Boolean(await prisma.release.findFirst({ where: { slug: candidate }, select: { id: true } })),
        );
      }

      if (Object.keys(updates).length > 0) {
        return prisma.release.update({
          where: { id: match.id },
          data: updates,
          include,
        });
      }
      return match;
    }
  }

  const releaseSlug = await allocateUniqueSlug(
    buildReleaseSlugBase(album.name, parsedReleaseDate),
    async (candidate) => Boolean(await prisma.release.findFirst({ where: { slug: candidate }, select: { id: true } })),
  );

  const created = await prisma.release.create({
    data: {
      slug: releaseSlug,
      spotifyId: album.id,
      title: album.name,
      type: releaseType,
      releaseDate: parsedReleaseDate,
      artworkUrl: album.images?.[0]?.url || null,
      artistId: primaryArtist.id,
      artistCredits: {
        create: artists.map((artist, index) => ({
          artistId: artist.id,
          role: (index === 0 ? 'MAIN_ARTIST' : 'FEATURED_ARTIST') as ArtistRole,
          joinPhrase: null,
          position: index + 1,
        })),
      },
    },
    include,
  });

  if (options.onCreated) {
    await options.onCreated(created);
  }

  return created;
}

export async function findOrCreateCanonicalTrackFromSpotify(spotifyTrack: any, include: any = trackInclude) {
  const existingTrack = await prisma.track.findFirst({
    where: { spotifyId: spotifyTrack.id },
    include,
  });
  if (existingTrack) {
    return existingTrack;
  }

  const credits = spotifyTrack.artists || [];
  if (credits.length === 0) {
    return null;
  }

  const createdArtists = [];
  for (const credit of credits) {
    createdArtists.push(await findOrCreateCanonicalArtist({ name: credit.name, spotifyId: credit.id }));
  }

  let releaseId: string | null = null;
  if (spotifyTrack.album?.id) {
    const albumRelease = await findOrCreateCanonicalReleaseFromSpotify({
      id: spotifyTrack.album.id,
      name: spotifyTrack.album.name,
      album_type: spotifyTrack.album.album_type || 'album',
      release_date: spotifyTrack.album.release_date,
      images: spotifyTrack.album.images || [],
      artists: credits,
    });
    releaseId = albumRelease?.id || null;
  }

  return prisma.track.create({
    data: {
      spotifyId: spotifyTrack.id,
      title: spotifyTrack.name,
      duration: spotifyTrack.duration_ms ? Math.round(spotifyTrack.duration_ms / 1000) : null,
      discNumber: spotifyTrack.disc_number ? parseInt(String(spotifyTrack.disc_number), 10) || null : null,
      trackNumber: spotifyTrack.track_number ? parseInt(String(spotifyTrack.track_number), 10) || null : null,
      releaseId,
      artistCredits: {
        create: createdArtists.map((artist, index) => ({
          artistId: artist.id,
          role: (index === 0 ? 'MAIN_ARTIST' : 'FEATURED_ARTIST') as ArtistRole,
          joinPhrase: null,
          position: index + 1,
        })),
      },
    },
    include,
  });
}

export async function safeAttachArtistExternalId(
  artistId: string,
  field: 'spotifyId' | 'musicBrainzId',
  value: string,
) {
  const conflict = await prisma.artist.findFirst({
    where: { [field]: value, NOT: { id: artistId } },
    select: { id: true },
  });
  if (conflict) {
    return null;
  }
  return prisma.artist.update({
    where: { id: artistId },
    data: { [field]: value },
  });
}

export async function safeAttachReleaseMusicBrainzId(
  releaseId: string,
  data: { musicBrainzId: string; disambiguation?: string | null; releaseDate?: Date | null },
  include: any,
) {
  const conflict = await prisma.release.findFirst({
    where: { musicBrainzId: data.musicBrainzId, NOT: { id: releaseId } },
    select: { id: true },
  });
  if (conflict) {
    return null;
  }
  return prisma.release.update({
    where: { id: releaseId },
    data,
    include,
  });
}
