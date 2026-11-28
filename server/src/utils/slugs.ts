import { prisma } from '../prisma';

export const RESERVED_USERNAMES = new Set([
  'activity',
  'api',
  'artist',
  'artists',
  'auth',
  'brand',
  'diary',
  'dynamic-lists',
  'explore',
  'health',
  'list',
  'lists',
  'members',
  'notifications',
  'profile',
  'release',
  'releases',
  'review',
  'reviews',
  'search',
  'settings',
  'track',
  'tracks',
  'u',
  'user',
  'users',
]);

export function isReservedUsername(username: string): boolean {
  return RESERVED_USERNAMES.has(username.trim().toLowerCase());
}

export function slugifyText(value: string, fallback = 'item'): string {
  const normalized = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

  return normalized || fallback;
}

export function buildReleaseSlugBase(title: string, releaseDate?: Date | string | null): string {
  const base = slugifyText(title, 'release');
  if (!releaseDate) {
    return base;
  }

  const parsed = releaseDate instanceof Date ? releaseDate : new Date(releaseDate);
  if (Number.isNaN(parsed.getTime())) {
    return base;
  }

  return `${base}-${parsed.getUTCFullYear()}`;
}

export async function allocateUniqueSlug(
  base: string,
  exists: (candidate: string) => Promise<boolean>,
): Promise<string> {
  const normalizedBase = slugifyText(base);
  if (!(await exists(normalizedBase))) {
    return normalizedBase;
  }

  for (let suffix = 2; suffix <= 20; suffix += 1) {
    const candidate = `${normalizedBase}-${suffix}`;
    if (!(await exists(candidate))) {
      return candidate;
    }
  }

  return `${normalizedBase}-${Date.now().toString(36)}`;
}

export async function resolveUser(idOrUsername: string): Promise<{ id: string; username: string } | null> {
  const byId = await prisma.user.findUnique({
    where: { id: idOrUsername },
    select: { id: true, username: true },
  });
  if (byId) {
    return byId;
  }

  return prisma.user.findFirst({
    where: { username: { equals: idOrUsername, mode: 'insensitive' } },
    select: { id: true, username: true },
  });
}

export async function resolveUserIdOrFallback(idOrUsername: string): Promise<string> {
  const resolved = await resolveUser(idOrUsername);
  return resolved?.id ?? idOrUsername;
}

export async function resolveRelease(idOrSlug: string, include?: any): Promise<any> {
  const byId = await prisma.release.findUnique({
    where: { id: idOrSlug },
    ...(include ? { include } : {}),
  });
  if (byId) {
    return byId;
  }

  const bySlug = await prisma.release.findFirst({
    where: { slug: idOrSlug.toLowerCase() },
    ...(include ? { include } : {}),
  });
  if (bySlug) {
    return bySlug;
  }

  return prisma.release.findFirst({
    where: { spotifyId: idOrSlug },
    ...(include ? { include } : {}),
  });
}

export async function resolveArtist(idOrSlug: string): Promise<any> {
  const byId = await prisma.artist.findUnique({ where: { id: idOrSlug } });
  if (byId) {
    return byId;
  }

  const bySlug = await prisma.artist.findFirst({
    where: { slug: idOrSlug.toLowerCase() },
  });
  if (bySlug) {
    return bySlug;
  }

  const bySpotify = await prisma.artist.findFirst({ where: { spotifyId: idOrSlug } });
  if (bySpotify) {
    return bySpotify;
  }

  return prisma.artist.findFirst({ where: { musicBrainzId: idOrSlug } });
}

export async function resolveList(idOrSlug: string, include?: any): Promise<any> {
  const byId = await prisma.list.findUnique({
    where: { id: idOrSlug },
    ...(include ? { include } : {}),
  });
  if (byId) {
    return byId;
  }

  return prisma.list.findFirst({
    where: { slug: idOrSlug.toLowerCase() },
    ...(include ? { include } : {}),
  });
}
