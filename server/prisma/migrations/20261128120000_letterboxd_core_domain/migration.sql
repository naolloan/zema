-- Letterboxd core domain semantics:
-- 1. ReleaseListen decouples timeless "listened" state from dated DiaryEntry rows.
-- 2. Multiple reviews/logs per user per release with relisten, spoiler flag, rating snapshot, and tags.
-- 3. List ranking, tags, and cloning provenance.
-- 4. Direct release genre, country, and language catalog metadata.

ALTER TYPE "ActivityType" ADD VALUE IF NOT EXISTS 'LISTEN';

ALTER TABLE "releases"
  ADD COLUMN IF NOT EXISTS "genres" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "country" TEXT,
  ADD COLUMN IF NOT EXISTS "language" TEXT;

CREATE INDEX IF NOT EXISTS "releases_genres_idx" ON "releases" USING GIN ("genres");

-- Allow multiple reviews per user per release (tied to separate diary logs or re-listens)
DROP INDEX IF EXISTS "reviews_userId_releaseId_key";

ALTER TABLE "reviews"
  ADD COLUMN IF NOT EXISTS "ratingValue" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "relisten" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "containsSpoilers" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE INDEX IF NOT EXISTS "reviews_userId_releaseId_createdAt_idx"
  ON "reviews"("userId", "releaseId", "createdAt");
CREATE INDEX IF NOT EXISTS "reviews_tags_idx"
  ON "reviews" USING GIN ("tags");

ALTER TABLE "diary_entries"
  ADD COLUMN IF NOT EXISTS "rating" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "relisten" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "containsSpoilers" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE INDEX IF NOT EXISTS "diary_entries_tags_idx"
  ON "diary_entries" USING GIN ("tags");

ALTER TABLE "lists"
  ADD COLUMN IF NOT EXISTS "isRanked" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "clonedFromId" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'lists_clonedFromId_fkey'
  ) THEN
    ALTER TABLE "lists"
      ADD CONSTRAINT "lists_clonedFromId_fkey"
      FOREIGN KEY ("clonedFromId") REFERENCES "lists"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "lists_tags_idx" ON "lists" USING GIN ("tags");
CREATE INDEX IF NOT EXISTS "lists_clonedFromId_idx" ON "lists"("clonedFromId");

CREATE TABLE IF NOT EXISTS "release_listens" (
  "id" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT NOT NULL,
  "releaseId" TEXT NOT NULL,

  CONSTRAINT "release_listens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "release_listens_userId_releaseId_key"
  ON "release_listens"("userId", "releaseId");
CREATE INDEX IF NOT EXISTS "release_listens_releaseId_createdAt_idx"
  ON "release_listens"("releaseId", "createdAt");
CREATE INDEX IF NOT EXISTS "release_listens_userId_createdAt_idx"
  ON "release_listens"("userId", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'release_listens_userId_fkey'
  ) THEN
    ALTER TABLE "release_listens"
      ADD CONSTRAINT "release_listens_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "users"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'release_listens_releaseId_fkey'
  ) THEN
    ALTER TABLE "release_listens"
      ADD CONSTRAINT "release_listens_releaseId_fkey"
      FOREIGN KEY ("releaseId") REFERENCES "releases"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Backfill ReleaseListen from existing diary logs and ratings
INSERT INTO "release_listens" ("id", "createdAt", "userId", "releaseId")
SELECT
  'listen:' || src."userId" || ':' || src."releaseId",
  MIN(src."createdAt"),
  src."userId",
  src."releaseId"
FROM (
  SELECT "userId", "releaseId", "createdAt" FROM "diary_entries"
  UNION ALL
  SELECT "userId", "releaseId", "createdAt" FROM "ratings"
) AS src
GROUP BY src."userId", src."releaseId"
ON CONFLICT ("userId", "releaseId") DO NOTHING;

-- Keep activities synced when users mark/unmark releases as listened
CREATE OR REPLACE FUNCTION sync_release_listen_activity() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM "activities" WHERE "sourceKey" = 'listen:' || OLD."id";
    RETURN OLD;
  END IF;

  INSERT INTO "activities" ("id", "type", "sourceKey", "actorId", "releaseId", "createdAt")
  VALUES ('activity:listen:' || NEW."id", 'LISTEN', 'listen:' || NEW."id",
    NEW."userId", NEW."releaseId", NEW."createdAt")
  ON CONFLICT ("sourceKey") DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "release_listens_activity_sync" ON "release_listens";
CREATE TRIGGER "release_listens_activity_sync"
AFTER INSERT OR DELETE ON "release_listens"
FOR EACH ROW EXECUTE FUNCTION sync_release_listen_activity();
