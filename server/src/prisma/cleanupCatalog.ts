/**
 * Deduplicates duplicate releases (e.g. Spotify clean/explicit editions or
 * MusicBrainz + Spotify twins sharing title, primary artist, type, and year),
 * backfills missing release genres from credited artists' spotifyGenres, and
 * repairs any missing canonical slugs.
 *
 * Run dry-run: npx ts-node src/prisma/cleanupCatalog.ts
 * Apply edits: npx ts-node src/prisma/cleanupCatalog.ts --apply
 */
import dotenv from 'dotenv';
import { prisma } from '../prisma';
import {
  getCatalogReleaseYear,
  normalizeCatalogText,
} from '../services/catalogSyncService';
import { allocateUniqueSlug, buildReleaseSlugBase, slugifyText } from '../utils/slugs';

dotenv.config();

type ReleaseCandidate = {
  id: string;
  slug: string | null;
  title: string;
  type: string;
  releaseDate: Date | null;
  artworkUrl: string | null;
  description: string | null;
  label: string | null;
  genres: string[];
  musicBrainzId: string | null;
  spotifyId: string | null;
  createdAt: Date;
  artist: {
    id: string;
    name: string;
    spotifyGenres: string[];
  };
  artistCredits: Array<{
    artist: {
      spotifyGenres: string[];
    };
  }>;
  _count: {
    tracks: number;
    ratings: number;
    reviews: number;
    diaryEntries: number;
    likes: number;
    listens: number;
    wantToHear: number;
    listItems: number;
    favorites: number;
  };
};

function releaseScore(release: ReleaseCandidate): number {
  const userEngagement =
    release._count.ratings +
    release._count.reviews * 3 +
    release._count.diaryEntries * 2 +
    release._count.likes * 2 +
    release._count.listens +
    release._count.wantToHear +
    release._count.listItems * 2 +
    release._count.favorites * 3;
  const catalogCompleteness =
    (release._count.tracks > 0 ? 10 : 0) +
    (release.musicBrainzId ? 5 : 0) +
    (release.spotifyId ? 3 : 0) +
    (release.artworkUrl ? 2 : 0) +
    (release.description ? 2 : 0);

  return userEngagement * 100 + catalogCompleteness;
}

async function mergeReleaseIntoWinner(winner: ReleaseCandidate, loser: ReleaseCandidate) {
  await prisma.$transaction(async (tx) => {
    // Migrate single-row foreign keys without unique user/release constraints
    await Promise.all([
      tx.review.updateMany({ where: { releaseId: loser.id }, data: { releaseId: winner.id } }),
      tx.diaryEntry.updateMany({ where: { releaseId: loser.id }, data: { releaseId: winner.id } }),
      tx.favorite.updateMany({ where: { releaseId: loser.id }, data: { releaseId: winner.id } }),
      tx.activity.updateMany({ where: { releaseId: loser.id }, data: { releaseId: winner.id } }),
    ]);

    // Migrate unique-constrained join tables cleanly
    const [loserRatings, loserLikes, loserListens, loserWantToHear, loserListItems, winnerTracks, loserTracks] =
      await Promise.all([
        tx.rating.findMany({ where: { releaseId: loser.id } }),
        tx.releaseLike.findMany({ where: { releaseId: loser.id } }),
        tx.releaseListen.findMany({ where: { releaseId: loser.id } }),
        tx.wantToHear.findMany({ where: { releaseId: loser.id } }),
        tx.listItem.findMany({ where: { releaseId: loser.id } }),
        tx.track.findMany({ where: { releaseId: winner.id }, select: { title: true, trackNumber: true } }),
        tx.track.findMany({ where: { releaseId: loser.id }, select: { id: true, title: true, trackNumber: true } }),
      ]);

    for (const r of loserRatings) {
      const exists = await tx.rating.findUnique({
        where: { userId_releaseId: { userId: r.userId, releaseId: winner.id } },
        select: { id: true },
      });
      if (!exists) {
        await tx.rating.update({ where: { id: r.id }, data: { releaseId: winner.id } });
      }
    }

    for (const like of loserLikes) {
      const exists = await tx.releaseLike.findUnique({
        where: { userId_releaseId: { userId: like.userId, releaseId: winner.id } },
        select: { id: true },
      });
      if (!exists) {
        await tx.releaseLike.update({ where: { id: like.id }, data: { releaseId: winner.id } });
      }
    }

    for (const listen of loserListens) {
      const exists = await tx.releaseListen.findUnique({
        where: { userId_releaseId: { userId: listen.userId, releaseId: winner.id } },
        select: { id: true },
      });
      if (!exists) {
        await tx.releaseListen.update({ where: { id: listen.id }, data: { releaseId: winner.id } });
      }
    }

    for (const wth of loserWantToHear) {
      const exists = await tx.wantToHear.findUnique({
        where: { userId_releaseId: { userId: wth.userId, releaseId: winner.id } },
        select: { id: true },
      });
      if (!exists) {
        await tx.wantToHear.update({ where: { id: wth.id }, data: { releaseId: winner.id } });
      }
    }

    for (const item of loserListItems) {
      const exists = await tx.listItem.findUnique({
        where: { listId_releaseId: { listId: item.listId, releaseId: winner.id } },
        select: { id: true },
      });
      if (!exists) {
        await tx.listItem.update({ where: { id: item.id }, data: { releaseId: winner.id } });
      }
    }

    // Move loser tracks only if winner has no tracks yet
    if (winnerTracks.length === 0 && loserTracks.length > 0) {
      await tx.track.updateMany({ where: { releaseId: loser.id }, data: { releaseId: winner.id } });
    }

    // Preserve missing metadata on winner
    const nextMeta: Record<string, any> = {};
    if (!winner.artworkUrl && loser.artworkUrl) nextMeta.artworkUrl = loser.artworkUrl;
    if (!winner.description && loser.description) nextMeta.description = loser.description;
    if (!winner.label && loser.label) nextMeta.label = loser.label;
    if (!winner.releaseDate && loser.releaseDate) nextMeta.releaseDate = loser.releaseDate;
    if (winner.genres.length === 0 && loser.genres.length > 0) nextMeta.genres = loser.genres;

    await tx.release.delete({ where: { id: loser.id } });

    if (Object.keys(nextMeta).length > 0) {
      await tx.release.update({ where: { id: winner.id }, data: nextMeta });
    }
  }, { maxWait: 10000, timeout: 20000 });
}

async function main() {
  const apply = process.argv.includes('--apply');
  console.log(`Catalog cleanup starting (${apply ? 'APPLY' : 'DRY RUN'})...`);

  const releases = (await prisma.release.findMany({
    select: {
      id: true,
      slug: true,
      title: true,
      type: true,
      releaseDate: true,
      artworkUrl: true,
      description: true,
      label: true,
      genres: true,
      musicBrainzId: true,
      spotifyId: true,
      createdAt: true,
      artist: {
        select: {
          id: true,
          name: true,
          spotifyGenres: true,
        },
      },
      artistCredits: {
        select: {
          artist: {
            select: {
              spotifyGenres: true,
            },
          },
        },
      },
      _count: {
        select: {
          tracks: true,
          ratings: true,
          reviews: true,
          diaryEntries: true,
          likes: true,
          listens: true,
          wantToHear: true,
          listItems: true,
          favorites: true,
        },
      },
    },
    orderBy: [{ createdAt: 'asc' }],
  })) as ReleaseCandidate[];

  const groups = new Map<string, ReleaseCandidate[]>();
  for (const rel of releases) {
    const artistKey = normalizeCatalogText(rel.artist.name);
    if (!artistKey || artistKey === 'various artists') {
      continue;
    }
    const year = getCatalogReleaseYear(rel.releaseDate) ?? 'unknown';
    const key = `${normalizeCatalogText(rel.title)}::${artistKey}::${rel.type}::${year}`;
    const list = groups.get(key) || [];
    list.push(rel);
    groups.set(key, list);
  }

  const dupGroups = Array.from(groups.entries()).filter(([, items]) => items.length > 1);
  console.log(`Duplicate release groups detected: ${dupGroups.length}`);

  let mergedCount = 0;
  for (const [key, items] of dupGroups) {
    const sorted = [...items].sort((a, b) => releaseScore(b) - releaseScore(a));
    const [winner, ...losers] = sorted;
    console.log(`  [${key}] keep=${winner.slug || winner.id} drop=${losers.map((l) => l.slug || l.id).join(', ')}`);
    if (apply) {
      for (const loser of losers) {
        await mergeReleaseIntoWinner(winner, loser);
        mergedCount += 1;
      }
    }
  }

  // Backfill release genres from artist.spotifyGenres when empty
  let genresUpdated = 0;
  const remainingReleases = apply
    ? await prisma.release.findMany({
        where: { genres: { isEmpty: true } },
        select: {
          id: true,
          title: true,
          releaseDate: true,
          slug: true,
          artist: { select: { spotifyGenres: true } },
          artistCredits: { select: { artist: { select: { spotifyGenres: true } } } },
        },
      })
    : releases.filter((r) => r.genres.length === 0);

  for (const rel of remainingReleases) {
    const rawGenres = [
      ...(rel.artist.spotifyGenres || []),
      ...rel.artistCredits.flatMap((c) => c.artist.spotifyGenres || []),
    ];
    const dedupedGenres = Array.from(
      new Set(rawGenres.map((g) => g.trim().toLowerCase()).filter(Boolean)),
    ).slice(0, 8);

    if (dedupedGenres.length > 0) {
      genresUpdated += 1;
      if (apply) {
        await prisma.release.update({
          where: { id: rel.id },
          data: { genres: dedupedGenres },
        });
      }
    }
  }

  // Repair missing slugs if any exist
  let slugsFixed = 0;
  const nullSlugArtists = await prisma.artist.findMany({ where: { slug: null }, select: { id: true, name: true } });
  const nullSlugReleases = await prisma.release.findMany({ where: { slug: null }, select: { id: true, title: true, releaseDate: true } });

  for (const a of nullSlugArtists) {
    slugsFixed += 1;
    if (apply) {
      const slug = await allocateUniqueSlug(
        slugifyText(a.name, 'artist'),
        async (c) => Boolean(await prisma.artist.findFirst({ where: { slug: c }, select: { id: true } })),
      );
      await prisma.artist.update({ where: { id: a.id }, data: { slug } });
    }
  }
  for (const r of nullSlugReleases) {
    slugsFixed += 1;
    if (apply) {
      const slug = await allocateUniqueSlug(
        buildReleaseSlugBase(r.title, r.releaseDate),
        async (c) => Boolean(await prisma.release.findFirst({ where: { slug: c }, select: { id: true } })),
      );
      await prisma.release.update({ where: { id: r.id }, data: { slug } });
    }
  }

  console.log({
    mode: apply ? 'APPLIED' : 'DRY_RUN',
    duplicateGroups: dupGroups.length,
    mergedReleases: apply ? mergedCount : dupGroups.reduce((sum, [, items]) => sum + items.length - 1, 0),
    releasesEligibleForGenreBackfill: genresUpdated,
    missingSlugsToRepair: slugsFixed,
  });
}

main()
  .catch((error) => {
    console.error('Catalog cleanup failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
