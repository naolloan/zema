import { Request, Response, NextFunction } from 'express';
import { spotifyService } from '../services/spotifyService';
import { musicBrainzService } from '../services/musicBrainzService';
import { catalogDescriptionService } from '../services/catalogDescriptionService';
import { createError } from '../middleware/errorHandler';
import { prisma } from '../prisma';
import { releaseDetailInclude, serializeReleaseDetail } from '../utils/serializers';
import { allocateUniqueSlug, resolveArtist, slugifyText } from '../utils/slugs';
import {
  findOrCreateCanonicalArtist,
  findOrCreateCanonicalReleaseFromSpotify,
  safeAttachArtistExternalId,
} from '../services/catalogSyncService';

class ArtistController {
  searchArtists = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { q: query, limit = '10' } = req.query;

      if (!query || typeof query !== 'string') {
        return next(createError('Search query is required', 400));
      }

      const searchLimit = Math.min(parseInt(limit as string, 10), 50);
      const localArtists = await prisma.artist.findMany({
        where: {
          name: {
            contains: query,
            mode: 'insensitive',
          },
          OR: [{ spotifyId: { not: null } }, { musicBrainzId: { not: null } }],
        },
        take: searchLimit,
        orderBy: {
          name: 'asc',
        },
      });

      if (localArtists.length >= searchLimit) {
        return res.json({
          success: true,
          data: localArtists.map((artist) => ({
            ...artist,
            spotifyUrl: spotifyService.artistUrl(artist.spotifyId),
          })),
        });
      }

      const remaining = searchLimit - localArtists.length;
      const remoteArtists: any[] = [];

      if (spotifyService.isConfigured()) {
        const spotifyResults = await spotifyService.searchArtists(query, remaining);
        remoteArtists.push(
          ...spotifyResults
            .map((artist) => this.serializeRemoteSpotifyArtist(artist))
            .filter(
              (artist) =>
                !localArtists.some(
                  (localArtist) =>
                    localArtist.id === artist.id ||
                    localArtist.spotifyId === artist.spotifyId
                )
            )
        );
      }

      if (remoteArtists.length < remaining) {
        const mbResults = await musicBrainzService.searchArtists(query, remaining - remoteArtists.length);
        remoteArtists.push(
          ...mbResults
            .map((artist) => this.serializeRemoteMusicBrainzArtist(artist))
            .filter(
              (artist) =>
                !localArtists.some(
                  (localArtist) =>
                    localArtist.id === artist.id ||
                    localArtist.musicBrainzId === artist.musicBrainzId
                ) &&
                !remoteArtists.some(
                  (remoteArtist) =>
                    remoteArtist.id === artist.id ||
                    (remoteArtist.musicBrainzId && remoteArtist.musicBrainzId === artist.musicBrainzId)
                )
            )
        );
      }

      res.json({
        success: true,
        data: [
          ...localArtists.map((artist) => ({
            ...artist,
            spotifyUrl: spotifyService.artistUrl(artist.spotifyId),
          })),
          ...remoteArtists,
        ].slice(0, searchLimit),
      });
    } catch (error) {
      next(error);
    }
  };

  getArtistById = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      let artist = await resolveArtist(id);

      if (!artist) {
        const spotifyArtist = spotifyService.isConfigured() ? await spotifyService.getArtistById(id) : null;
        if (spotifyArtist) {
          const slug = await allocateUniqueSlug(
            slugifyText(spotifyArtist.name, 'artist'),
            async (candidate) => Boolean(await prisma.artist.findFirst({ where: { slug: candidate }, select: { id: true } })),
          );
          artist = await prisma.artist.create({
            data: {
              slug,
              spotifyId: spotifyArtist.id,
              name: spotifyArtist.name,
              type: 'INDIVIDUAL',
              spotifyPopularity: spotifyArtist.popularity ?? null,
              spotifyFollowers: spotifyArtist.followers?.total ?? null,
              spotifyGenres: spotifyArtist.genres ?? [],
            },
          });
        }
      }

      if (!artist) {
        const mbArtist = await musicBrainzService.getArtistById(id);
        if (mbArtist) {
          const slug = await allocateUniqueSlug(
            slugifyText(mbArtist.name, 'artist'),
            async (candidate) => Boolean(await prisma.artist.findFirst({ where: { slug: candidate }, select: { id: true } })),
          );
          artist = await prisma.artist.create({
            data: {
              slug,
              musicBrainzId: mbArtist.id,
              name: mbArtist.name,
              type: musicBrainzService.mapArtistType(mbArtist.type),
              disambiguation: mbArtist.disambiguation || null,
            },
          });
        }
      }

      if (!artist) {
        return next(createError('Artist not found', 404));
      }

      artist = await this.ensureMusicBrainzIdentity(artist);
      artist = await this.ensureSpotifyIdentity(artist);

      const whereClause = this.artistReleaseWhere(artist.id, true);
      const existingReleaseCount = await prisma.release.count({ where: whereClause });

      if (existingReleaseCount === 0) {
        if (artist.musicBrainzId) {
          await this.syncMusicBrainzArtistCatalog(artist.id, artist.musicBrainzId);
        }

        if (artist.spotifyId) {
          await this.syncSpotifyArtistCatalog(artist.id, artist.spotifyId);
        }
      }

      artist = await this.hydrateSpotifyArtistMetadata(artist);
      artist = await this.hydrateArtistDescription(artist);

      const [releases, releaseCount] = await Promise.all([
        prisma.release.findMany({
          relationLoadStrategy: 'join',
          where: whereClause,
          include: releaseDetailInclude,
          orderBy: [{ releaseDate: 'desc' }, { createdAt: 'desc' }],
          take: 120,
        }),
        existingReleaseCount > 0 ? Promise.resolve(existingReleaseCount) : prisma.release.count({ where: whereClause }),
      ]);

      const releasesWithRatings = await this.attachReleaseRatings(releases);

      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
      res.json({
        success: true,
        data: {
          ...artist,
          spotifyUrl: spotifyService.artistUrl(artist.spotifyId),
          releases: releasesWithRatings.map(serializeReleaseDetail),
          releaseCount,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  getArtistReleases = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { limit = '20', offset = '0' } = req.query;
      const parsedLimit = Math.min(parseInt(limit as string, 10), 50);
      const parsedOffset = parseInt(offset as string, 10);

      let artist = await resolveArtist(id);
      if (!artist) {
        return next(createError('Artist not found', 404));
      }

      artist = await this.ensureMusicBrainzIdentity(artist);
      artist = await this.ensureSpotifyIdentity(artist);

      const whereClause = this.artistReleaseWhere(artist.id, true);
      const existingCount = await prisma.release.count({ where: whereClause });

      if (existingCount === 0) {
        if (artist.musicBrainzId) {
          await this.syncMusicBrainzArtistCatalog(artist.id, artist.musicBrainzId);
        }

        if (artist.spotifyId) {
          await this.syncSpotifyArtistCatalog(artist.id, artist.spotifyId);
        }
      }

      const [releases, total] = await Promise.all([
        prisma.release.findMany({
          relationLoadStrategy: 'join',
          where: whereClause,
          include: releaseDetailInclude,
          orderBy: [{ releaseDate: 'desc' }, { createdAt: 'desc' }],
          take: parsedLimit,
          skip: parsedOffset,
        }),
        existingCount > 0 && parsedOffset === 0 ? Promise.resolve(existingCount) : prisma.release.count({ where: whereClause }),
      ]);

      const releasesWithRatings = await this.attachReleaseRatings(releases);

      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
      res.json({
        success: true,
        data: releasesWithRatings.map(serializeReleaseDetail),
        pagination: {
          page: Math.floor(parsedOffset / parsedLimit) + 1,
          limit: parsedLimit,
          total,
          totalPages: Math.ceil(total / parsedLimit),
        },
      });
    } catch (error) {
      next(error);
    }
  };

  private async ensureSpotifyIdentity(artist: any) {
    if (artist.spotifyId || !spotifyService.isConfigured()) {
      return artist;
    }

    const spotifyMatches = await spotifyService.searchArtists(artist.name, 5);
    if (spotifyMatches.length === 0) {
      return artist;
    }

    const exact = spotifyMatches.find(
      (candidate) => candidate.name.toLowerCase() === String(artist.name).toLowerCase()
    );
    const best = exact || spotifyMatches[0];

    const updated = await safeAttachArtistExternalId(artist.id, 'spotifyId', best.id);
    return updated || artist;
  }

  private async ensureMusicBrainzIdentity(artist: any) {
    if (artist.musicBrainzId) {
      return artist;
    }

    const matches = await musicBrainzService.searchArtists(artist.name, 5);
    if (matches.length === 0) {
      return artist;
    }

    const exact = matches.find(
      (candidate) => candidate.name.toLowerCase() === String(artist.name).toLowerCase()
    );
    const best = exact || matches[0];

    const updated = await safeAttachArtistExternalId(artist.id, 'musicBrainzId', best.id);
    return updated || artist;
  }

  private artistReleaseWhere(artistId: string, requireExternalId = false) {
    const relationFilter: any = {
      OR: [
        { artistId },
        {
          artistCredits: {
            some: {
              artistId,
            },
          },
        },
      ],
    };

    if (!requireExternalId) {
      return relationFilter;
    }

    return {
      ...relationFilter,
      AND: [
        {
          OR: [{ spotifyId: { not: null } }, { musicBrainzId: { not: null } }],
        },
      ],
    };
  }

  private async findOrCreateMusicBrainzArtist(mbArtist: any) {
    if (!mbArtist?.id) {
      return null;
    }

    return findOrCreateCanonicalArtist({
      name: mbArtist.name || 'Unknown Artist',
      musicBrainzId: mbArtist.id,
      type: musicBrainzService.mapArtistType(mbArtist.type),
      disambiguation: mbArtist.disambiguation || null,
    });
  }

  private async syncMusicBrainzArtistCatalog(localArtistId: string, musicBrainzArtistId: string) {
    const releases = await musicBrainzService.getArtistReleases(musicBrainzArtistId, 100);

    for (const mbRelease of releases) {
      if (!mbRelease?.id) continue;

      const credits = mbRelease['artist-credit'] || [];
      const creditedArtists: Array<{ id: string }> = [];

      for (const credit of credits) {
        const linked = await this.findOrCreateMusicBrainzArtist(credit.artist);
        if (linked) {
          creditedArtists.push({ id: linked.id });
        }
      }

      const primaryArtistId = creditedArtists[0]?.id || localArtistId;
      const releaseType = musicBrainzService.mapReleaseType(
        mbRelease['release-group']?.['primary-type'],
        mbRelease['release-group']?.['secondary-types'] || []
      );
      const releaseDate = musicBrainzService.parseReleaseDate(mbRelease.date);
      const existingByMb = await prisma.release.findUnique({ where: { musicBrainzId: mbRelease.id } });
      const release = existingByMb
        ? await prisma.release.update({
            where: { id: existingByMb.id },
            data: {
              title: mbRelease.title,
              type: releaseType,
              releaseDate,
              disambiguation: mbRelease.disambiguation || null,
              artworkUrl: musicBrainzService.getCoverArtUrl(mbRelease.id),
              artistId: primaryArtistId,
            },
          })
        : await prisma.release.create({
            data: {
              slug: await allocateUniqueSlug(
                `${slugifyText(mbRelease.title, 'release')}${releaseDate ? `-${releaseDate.getUTCFullYear()}` : ''}`,
                async (candidate) => Boolean(await prisma.release.findFirst({ where: { slug: candidate }, select: { id: true } })),
              ),
              musicBrainzId: mbRelease.id,
              title: mbRelease.title,
              type: releaseType,
              releaseDate,
              disambiguation: mbRelease.disambiguation || null,
              artworkUrl: musicBrainzService.getCoverArtUrl(mbRelease.id),
              artistId: primaryArtistId,
            },
          });

      if (creditedArtists.length > 0) {
        await prisma.artistCredit.deleteMany({ where: { releaseId: release.id } });
        await prisma.artistCredit.createMany({
          data: creditedArtists.map((artist, index) => ({
            artistId: artist.id,
            releaseId: release.id,
            role: index === 0 ? 'MAIN_ARTIST' : 'FEATURED_ARTIST',
            joinPhrase: null,
            position: index + 1,
          })),
        });
      }
    }
  }

  private async syncSpotifyArtistCatalog(_localArtistId: string, spotifyArtistId: string) {
    const albums = await spotifyService.getArtistAlbums(spotifyArtistId, 50);

    for (const album of albums) {
      await findOrCreateCanonicalReleaseFromSpotify(album);
    }
  }

  private async hydrateSpotifyArtistMetadata(artist: any) {
    if (!artist.spotifyId || !spotifyService.isConfigured()) {
      return artist;
    }

    const spotifyArtist = await spotifyService.getArtistById(artist.spotifyId);
    if (!spotifyArtist) {
      return artist;
    }

    return prisma.artist.update({
      where: { id: artist.id },
      data: {
        spotifyPopularity: spotifyArtist.popularity ?? null,
        spotifyFollowers: spotifyArtist.followers?.total ?? null,
        spotifyGenres: spotifyArtist.genres ?? [],
      },
    });
  }

  private async hydrateArtistDescription(artist: any) {
    if (!artist.musicBrainzId) {
      return artist;
    }

    const description = await catalogDescriptionService.resolveArtistDescription(artist.musicBrainzId);
    if (!description) {
      return artist;
    }

    const nextData: any = {};
    if (!artist.bio && description.description) {
      nextData.bio = description.description;
    }
    if (!artist.disambiguation && description.disambiguation) {
      nextData.disambiguation = description.disambiguation;
    }
    if (!artist.wikidataId && description.wikidataId) {
      nextData.wikidataId = description.wikidataId;
    }
    if (!artist.wikipediaUrl && description.wikipediaUrl) {
      nextData.wikipediaUrl = description.wikipediaUrl;
    }

    if (Object.keys(nextData).length === 0) {
      return artist;
    }

    return prisma.artist.update({
      where: { id: artist.id },
      data: nextData,
    });
  }

  private async attachReleaseRatings(releases: any[]) {
    if (releases.length === 0) {
      return releases;
    }

    const groupedRatings = await prisma.rating.groupBy({
      by: ['releaseId'],
      where: {
        releaseId: {
          in: releases.map((release) => release.id),
        },
      },
      _avg: {
        value: true,
      },
      _count: {
        value: true,
      },
    });

    const ratingMap = new Map(
      groupedRatings.map((group) => [
        group.releaseId,
        {
          averageRating: group._avg.value || 0,
          ratingCount: group._count.value || 0,
        },
      ])
    );

    return releases.map((release) => ({
      ...release,
      averageRating: ratingMap.get(release.id)?.averageRating || 0,
      ratingCount: ratingMap.get(release.id)?.ratingCount || 0,
    }));
  }

  private serializeRemoteSpotifyArtist(artist: { id: string; name: string }) {
    return {
      id: artist.id,
      spotifyId: artist.id,
      spotifyUrl: spotifyService.artistUrl(artist.id),
      musicBrainzId: null,
      name: artist.name,
      type: 'INDIVIDUAL',
      disambiguation: null,
      bio: null,
      spotifyPopularity: null,
      spotifyFollowers: null,
      spotifyGenres: [],
      wikidataId: null,
      wikipediaUrl: null,
      createdAt: null,
      updatedAt: null,
    };
  }

  private serializeRemoteMusicBrainzArtist(artist: { id: string; name: string; type?: string; disambiguation?: string }) {
    return {
      id: artist.id,
      spotifyId: null,
      spotifyUrl: null,
      musicBrainzId: artist.id,
      name: artist.name,
      type: musicBrainzService.mapArtistType(artist.type),
      disambiguation: artist.disambiguation || null,
      bio: null,
      spotifyPopularity: null,
      spotifyFollowers: null,
      spotifyGenres: [],
      wikidataId: null,
      wikipediaUrl: null,
      createdAt: null,
      updatedAt: null,
    };
  }
}

export const artistController = new ArtistController();
