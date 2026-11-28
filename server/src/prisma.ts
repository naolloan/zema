import 'dotenv/config';
import { Prisma, PrismaClient } from '@prisma/client';

declare global {
  var __musicPlatformPrisma: PrismaClient | undefined;
}

export function resolveRuntimeDatabaseUrl(environment: NodeJS.ProcessEnv = process.env) {
  const configuredUrl = environment.DATABASE_POOL_URL || environment.DATABASE_URL;
  if (!configuredUrl) {
    return undefined;
  }

  try {
    const url = new URL(configuredUrl);
    if (url.hostname.endsWith('.neon.tech')) {
      const [endpoint, ...hostnameParts] = url.hostname.split('.');
      if (!endpoint.endsWith('-pooler')) {
        url.hostname = `${endpoint}-pooler.${hostnameParts.join('.')}`;
      }

      // Prisma 5.x needs this compatibility flag for transaction-mode PgBouncer.
      url.searchParams.set('pgbouncer', 'true');
    }
    return url.toString();
  } catch {
    return configuredUrl;
  }
}

function createPrismaClient() {
  const runtimeDatabaseUrl = resolveRuntimeDatabaseUrl();
  const queryTimingEnabled = process.env.PRISMA_LOG_QUERIES === 'true';
  const options: Prisma.PrismaClientOptions = {
    ...(runtimeDatabaseUrl
      ? {
          datasources: {
            db: { url: runtimeDatabaseUrl },
          },
        }
      : {}),
    ...(queryTimingEnabled
      ? {
          log: [{ emit: 'event' as const, level: 'query' as const }],
        }
      : {}),
  };

  const client = new PrismaClient(options);
  if (queryTimingEnabled) {
    (client as any).$on('query', (event: { duration: number; target: string }) => {
      console.info(`Prisma query ${event.duration}ms (${event.target})`);
    });
  }

  return client;
}

export const prisma = globalThis.__musicPlatformPrisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalThis.__musicPlatformPrisma = prisma;
}
