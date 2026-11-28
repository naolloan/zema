/**
 * seedCatalog.ts — Zema bulk catalog importer (search-only, idempotent)
 * Run: npx ts-node --transpile-only src/prisma/seedCatalog.ts
 */

import path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

import { PrismaClient, ReleaseType } from '@prisma/client';
import axios from 'axios';
import https from 'https';

// Force IPv4 to match spotifyService behaviour
const httpsAgent = new https.Agent({ family: 4 });

const prisma = new PrismaClient();

// ── Spotify auth ──────────────────────────────────────────────────────────────
let _token: { value: string; expiresAt: number } | null = null;

async function getToken(): Promise<string> {
  if (_token && _token.expiresAt > Date.now() + 10_000) return _token.value;
  const id = process.env.SPOTIFY_CLIENT_ID;
  const secret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!id || !secret) throw new Error('Missing SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET in .env');
  const basic = Buffer.from(`${id}:${secret}`).toString('base64');
  const res = await axios.post<{ access_token: string; expires_in: number }>(
    'https://accounts.spotify.com/api/token',
    'grant_type=client_credentials',
    {
      headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      httpsAgent,
      timeout: 20_000,
    },
  );
  _token = { value: res.data.access_token, expiresAt: Date.now() + res.data.expires_in * 1000 };
  return _token.value;
}

async function spotifySearch(q: string, limit = 10, offset = 0): Promise<any[]> {
  const token = await getToken();
  await sleep(200);
  try {
    const res = await axios.get('https://api.spotify.com/v1/search', {
      headers: { Authorization: `Bearer ${token}` },
      params: { q, type: 'album', market: 'US', limit, offset },
      httpsAgent,
      timeout: 20_000,
    });
    return res.data.albums?.items ?? [];
  } catch (err: any) {
    if (err.response?.status === 429) {
      const retryAfter = Number(err.response.headers['retry-after'] || 3);
      await sleep(retryAfter * 1000);
      return spotifySearch(q, limit, offset);
    }
    console.error(`\n  Search failed "${q}": ${err.response?.status} ${err.message} - ${JSON.stringify(err.response?.data)}`);
    return [];
  }
}

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }

// ── Search queries ─────────────────────────────────────────────────────────────
// Spotify album search doesn't support year: filter at the API level.
// We use genre keywords + tag:new for recent, and plain genre for catalog depth.
const QUERIES: string[] = [];

const GENRES = [
  'hip hop', 'pop', 'r&b', 'rock', 'jazz', 'soul', 'electronic',
  'indie', 'afrobeats', 'latin', 'reggae', 'country', 'metal',
  'funk', 'blues', 'folk', 'punk', 'alternative', 'classical', 'gospel',
  'dancehall', 'bossa nova', 'trap', 'lo-fi', 'ambient', 'house', 'techno',
];

// Broad catalog per genre
for (const genre of GENRES) {
  QUERIES.push(genre);
}

// Artist-name deep dives — gets full discography pages
const ICONIC_ARTISTS = [
  'Kendrick Lamar', 'Drake', 'Beyoncé', 'Taylor Swift', 'Kanye West',
  'Jay-Z', 'Nas', 'The Notorious B.I.G.', '2Pac', 'Eminem',
  'Frank Ocean', 'SZA', 'The Weeknd', 'J. Cole', 'Tyler the Creator',
  'OutKast', 'Lauryn Hill', 'Erykah Badu', "D'Angelo", 'Maxwell',
  'Michael Jackson', 'Prince', 'Stevie Wonder', 'Marvin Gaye', 'James Brown',
  'Miles Davis', 'John Coltrane', 'Nina Simone', 'Herbie Hancock', 'Kamasi Washington',
  'Radiohead', 'Pink Floyd', 'The Beatles', 'David Bowie', 'Led Zeppelin',
  'Daft Punk', 'Aphex Twin', 'Four Tet', 'Jamie xx', 'Burial',
  'Burna Boy', 'Wizkid', 'Tems', 'Davido', 'Fela Kuti', 'Ama Lou',
  'Bad Bunny', 'J Balvin', 'Shakira', 'Rosalía', 'Karol G',
  'Mulatu Astatke', 'Tilahun Gessesse', 'Mahmoud Ahmed', 'Aster Aweke',
  'Mac Miller', 'Childish Gambino', 'Chance the Rapper', 'Kid Cudi',
  'Adele', 'Amy Winehouse', 'Lana Del Rey', 'Billie Eilish', 'Olivia Rodrigo',
  'Tame Impala', 'Arctic Monkeys', 'Bon Iver', 'Sufjan Stevens',
  'Thundercat', 'Robert Glasper', 'Esperanza Spalding', 'Anderson .Paak',
  'Khruangbin', 'Leon Bridges', 'Gary Clark Jr.', 'Luke Combs',
  'Post Malone', 'Travis Scott', 'Future', 'Young Thug', 'Cardi B',
  'Doja Cat', 'Lizzo', 'Harry Styles', 'Ed Sheeran', 'Bruno Mars',
  'Bob Marley', 'Peter Tosh', 'Damian Marley', 'Sean Paul',
  'Sade', 'Tracy Chapman', 'Lauryn Hill', 'India.Arie',
  'Bob Dylan', 'Neil Young', 'Joni Mitchell', 'Tom Waits',
  'Arcade Fire', 'LCD Soundsystem', 'Vampire Weekend', 'Fleet Foxes',
];
for (const artist of ICONIC_ARTISTS) {
  QUERIES.push(`artist:"${artist}"`);
}



// ── DB helpers ─────────────────────────────────────────────────────────────────
function mapType(albumType: string, title: string): ReleaseType {
  if ((title || '').toLowerCase().includes('mixtape')) return 'MIXTAPE';
  if ((albumType || '').toLowerCase() === 'single') return 'SINGLE';
  return 'ALBUM';
}

function parseDate(v: string | null | undefined): Date | null {
  if (!v) return null;
  if (/^\d{4}$/.test(v)) return new Date(`${v}-01-01T00:00:00.000Z`);
  if (/^\d{4}-\d{2}$/.test(v)) return new Date(`${v}-01T00:00:00.000Z`);
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

async function withDbRetry<T>(fn: () => Promise<T>, maxRetries = 5, delayMs = 2000): Promise<T> {
  let lastErr: any;
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (err: any) {
      lastErr = err;
      if (i < maxRetries - 1) {
        await sleep(delayMs * (i + 1));
      }
    }
  }
  throw lastErr;
}

async function findOrCreateArtist(sp: { id: string; name: string }, genreTag?: string) {
  const existing = await withDbRetry(() => prisma.artist.findFirst({ where: { spotifyId: sp.id } }));
  if (existing) {
    if (genreTag && !existing.spotifyGenres.includes(genreTag)) {
      await withDbRetry(() => prisma.artist.update({
        where: { id: existing.id },
        data: { spotifyGenres: [...existing.spotifyGenres, genreTag] },
      }));
    }
    return existing;
  }
  return withDbRetry(() => prisma.artist.create({
    data: {
      spotifyId: sp.id,
      name: sp.name,
      type: 'INDIVIDUAL',
      spotifyGenres: genreTag ? [genreTag] : [],
    },
  }));
}

async function importAlbum(album: any, genreTag?: string): Promise<'imported' | 'skipped' | 'failed'> {
  if (!album?.id || !album?.name || !album?.artists?.length) return 'failed';
  try {
    const existing = await withDbRetry(() => prisma.release.findFirst({ where: { spotifyId: album.id } }));
    if (existing) {
      if (genreTag && album.artists?.[0]) {
        await findOrCreateArtist(album.artists[0], genreTag);
      }
      return 'skipped';
    }
    const artists = [];
    for (const credit of album.artists) {
      artists.push(await findOrCreateArtist(credit, genreTag));
    }
    await withDbRetry(() => prisma.release.create({
      data: {
        spotifyId: album.id,
        title: album.name,
        type: mapType(album.album_type, album.name),
        releaseDate: parseDate(album.release_date),
        artworkUrl: album.images?.[0]?.url ?? null,
        artistId: artists[0].id,
        artistCredits: {
          create: artists.map((a, i) => ({
            artistId: a.id,
            role: i === 0 ? 'MAIN_ARTIST' : 'FEATURED_ARTIST',
            joinPhrase: null,
            position: i + 1,
          })),
        },
      },
    }));
    return 'imported';
  } catch {
    return 'failed';
  }
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  console.log('🎵  Zema Catalog Seed — warming up DB connection...');
  // Warm up Neon connection with retries
  await withDbRetry(() => prisma.$queryRaw`SELECT 1`, 8, 3000);
  console.log('  DB ready.\n');

  let imported = 0, skipped = 0, failed = 0;
  const seen = new Set<string>(); // avoid duplicate importAlbum calls in same run

  for (let qi = 0; qi < QUERIES.length; qi++) {
    const q = QUERIES[qi];
    const page1 = await spotifySearch(q, 10, 0);
    const page2 = await spotifySearch(q, 10, 10);
    const page3 = await spotifySearch(q, 10, 20);
    const albums = [...page1, ...page2, ...page3];

    const genreTag = q.startsWith('artist:') ? undefined : q.toLowerCase();
    for (const album of albums) {
      if (!album?.id || seen.has(album.id)) continue;
      seen.add(album.id);
      const result = await importAlbum(album, genreTag);
      if (result === 'imported') imported++;
      else if (result === 'skipped') skipped++;
      else failed++;
    }

    const pct = Math.round((qi + 1) / QUERIES.length * 100);
    process.stdout.write(`\r  [${pct}%] ${qi + 1}/${QUERIES.length} queries | ${imported} imported, ${skipped} skipped — "${q.slice(0, 45)}"`);
  }

  const total = await withDbRetry(() => prisma.release.count());
  console.log('\n\n' + '─'.repeat(55));
  console.log('✅  Seed complete!');
  console.log(`   Newly imported : ${imported}`);
  console.log(`   Already existed: ${skipped}`);
  console.log(`   Failed         : ${failed}`);
  console.log(`   Total in DB    : ${total}`);
  console.log('─'.repeat(55));
}

main()
  .catch(e => { console.error('Fatal:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());
