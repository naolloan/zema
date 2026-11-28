-- Canonical URL slugs for artists, releases, and lists.

ALTER TABLE "artists" ADD COLUMN IF NOT EXISTS "slug" TEXT;
ALTER TABLE "releases" ADD COLUMN IF NOT EXISTS "slug" TEXT;
ALTER TABLE "lists" ADD COLUMN IF NOT EXISTS "slug" TEXT;

-- Backfill Artist slugs deterministically
WITH artist_bases AS (
  SELECT
    "id",
    COALESCE(
      NULLIF(TRIM(BOTH '-' FROM regexp_replace(lower("name"), '[^a-z0-9]+', '-', 'g')), ''),
      'artist'
    ) AS "base",
    ROW_NUMBER() OVER (
      PARTITION BY COALESCE(
        NULLIF(TRIM(BOTH '-' FROM regexp_replace(lower("name"), '[^a-z0-9]+', '-', 'g')), ''),
        'artist'
      )
      ORDER BY "createdAt" ASC, "id" ASC
    ) AS "rn"
  FROM "artists"
  WHERE "slug" IS NULL
)
UPDATE "artists" AS a
SET "slug" = CASE
  WHEN b."rn" = 1 THEN b."base"
  ELSE b."base" || '-' || SUBSTRING(a."id" FROM GREATEST(1, LENGTH(a."id") - 5))
END
FROM artist_bases AS b
WHERE a."id" = b."id";

-- Backfill Release slugs (<title>-<year> when releaseDate is set)
WITH release_bases AS (
  SELECT
    "id",
    COALESCE(
      NULLIF(TRIM(BOTH '-' FROM regexp_replace(lower("title"), '[^a-z0-9]+', '-', 'g')), ''),
      'release'
    ) || COALESCE('-' || EXTRACT(YEAR FROM "releaseDate")::int::text, '') AS "base",
    ROW_NUMBER() OVER (
      PARTITION BY (
        COALESCE(
          NULLIF(TRIM(BOTH '-' FROM regexp_replace(lower("title"), '[^a-z0-9]+', '-', 'g')), ''),
          'release'
        ) || COALESCE('-' || EXTRACT(YEAR FROM "releaseDate")::int::text, '')
      )
      ORDER BY "createdAt" ASC, "id" ASC
    ) AS "rn"
  FROM "releases"
  WHERE "slug" IS NULL
)
UPDATE "releases" AS r
SET "slug" = CASE
  WHEN b."rn" = 1 THEN b."base"
  ELSE b."base" || '-' || SUBSTRING(r."id" FROM GREATEST(1, LENGTH(r."id") - 5))
END
FROM release_bases AS b
WHERE r."id" = b."id";

-- Backfill List slugs
WITH list_bases AS (
  SELECT
    "id",
    COALESCE(
      NULLIF(TRIM(BOTH '-' FROM regexp_replace(lower("title"), '[^a-z0-9]+', '-', 'g')), ''),
      'list'
    ) AS "base",
    ROW_NUMBER() OVER (
      PARTITION BY COALESCE(
        NULLIF(TRIM(BOTH '-' FROM regexp_replace(lower("title"), '[^a-z0-9]+', '-', 'g')), ''),
        'list'
      )
      ORDER BY "createdAt" ASC, "id" ASC
    ) AS "rn"
  FROM "lists"
  WHERE "slug" IS NULL
)
UPDATE "lists" AS l
SET "slug" = CASE
  WHEN b."rn" = 1 THEN b."base"
  ELSE b."base" || '-' || SUBSTRING(l."id" FROM GREATEST(1, LENGTH(l."id") - 5))
END
FROM list_bases AS b
WHERE l."id" = b."id";

CREATE UNIQUE INDEX IF NOT EXISTS "artists_slug_key" ON "artists"("slug");
CREATE UNIQUE INDEX IF NOT EXISTS "releases_slug_key" ON "releases"("slug");
CREATE UNIQUE INDEX IF NOT EXISTS "lists_slug_key" ON "lists"("slug");
