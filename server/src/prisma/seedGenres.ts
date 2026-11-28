/**
 * One-time script to populate artist genres based on known artist mappings.
 * Run with: npx tsx src/prisma/seedGenres.ts
 *
 * Genres currently live on Artist.spotifyGenres in the active Prisma schema.
 * Release-level genres would need a dedicated schema migration before this
 * script can safely write them.
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const ARTIST_GENRE_MAP: Record<string, string[]> = {
  // Hip Hop / Rap
  'Kendrick Lamar': ['Hip Hop', 'Rap'],
  'Tyler, The Creator': ['Hip Hop', 'Rap', 'Alternative'],
  'MF DOOM': ['Hip Hop', 'Rap', 'Underground'],
  'DANGERDOOM': ['Hip Hop', 'Rap'],
  'Too $hort': ['Hip Hop', 'Rap', 'West Coast'],
  'OsamaSon': ['Hip Hop', 'Rap'],
  'HBeatsK9': ['Hip Hop', 'Rap'],

  // Pop
  'Ariana Grande': ['Pop', 'R&B'],
  'Taylor Swift': ['Pop', 'Country'],
  'Calvin Harris': ['Pop', 'Electronic', 'Dance'],
  'Wicked Movie Cast': ['Pop', 'Musical'],

  // R&B / Soul
  'Frank Ocean': ['R&B', 'Soul', 'Alternative'],
  'Vocal Soul': ['R&B', 'Soul'],

  // Rock / Alternative
  'Blondie': ['Rock', 'New Wave', 'Punk'],
  'Monia Fleur': ['Indie', 'Alternative'],

  // Electronic / Dance
  'Bronco': ['Electronic', 'Dance'],
};

async function main() {
  console.log('Seeding artist genres based on known mappings...');

  let updatedCount = 0;
  let skippedCount = 0;

  for (const [artistName, genres] of Object.entries(ARTIST_GENRE_MAP)) {
    const artist = await prisma.artist.findFirst({
      where: { name: { equals: artistName, mode: 'insensitive' } },
      include: { releases: { select: { id: true, title: true } } },
    });

    if (!artist) {
      console.log(`  ⚠ Artist not found: ${artistName}`);
      skippedCount++;
      continue;
    }

    const result = await prisma.artist.updateMany({
      where: { id: artist.id },
      data: { spotifyGenres: genres },
    });

    console.log(
      `  ✓ ${artistName} → [${genres.join(', ')}] — updated ${result.count} artist record(s)`,
    );
    updatedCount += result.count;
  }

  console.log(`\nDone! Updated ${updatedCount} artist record(s), skipped ${skippedCount} artist(s).`);
}

main()
  .catch((err) => {
    console.error('Seed genres error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
