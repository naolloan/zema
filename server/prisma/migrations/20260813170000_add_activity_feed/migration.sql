-- Durable social activity stream. Database triggers keep activity in sync no
-- matter which API/controller performs the source write.
CREATE TYPE "ActivityType" AS ENUM (
  'REVIEW',
  'LOG',
  'RATING',
  'LIST_CREATE',
  'LIST_LIKE',
  'REVIEW_LIKE',
  'RELEASE_LIKE',
  'FOLLOW',
  'WATCHLIST_ADD'
);

CREATE TABLE "activities" (
  "id" TEXT NOT NULL,
  "type" "ActivityType" NOT NULL,
  "sourceKey" TEXT NOT NULL,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actorId" TEXT NOT NULL,
  "subjectUserId" TEXT,
  "releaseId" TEXT,
  "reviewId" TEXT,
  "listId" TEXT,
  "artistId" TEXT,

  CONSTRAINT "activities_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "activities_sourceKey_key" ON "activities"("sourceKey");
CREATE INDEX "activities_actorId_createdAt_id_idx" ON "activities"("actorId", "createdAt", "id");
CREATE INDEX "activities_type_createdAt_id_idx" ON "activities"("type", "createdAt", "id");
CREATE INDEX "activities_subjectUserId_createdAt_idx" ON "activities"("subjectUserId", "createdAt");
CREATE INDEX "activities_releaseId_createdAt_idx" ON "activities"("releaseId", "createdAt");
CREATE INDEX "activities_reviewId_idx" ON "activities"("reviewId");
CREATE INDEX "activities_listId_createdAt_idx" ON "activities"("listId", "createdAt");
CREATE INDEX "activities_artistId_createdAt_idx" ON "activities"("artistId", "createdAt");

ALTER TABLE "activities" ADD CONSTRAINT "activities_actorId_fkey"
  FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "activities" ADD CONSTRAINT "activities_subjectUserId_fkey"
  FOREIGN KEY ("subjectUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "activities" ADD CONSTRAINT "activities_releaseId_fkey"
  FOREIGN KEY ("releaseId") REFERENCES "releases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "activities" ADD CONSTRAINT "activities_reviewId_fkey"
  FOREIGN KEY ("reviewId") REFERENCES "reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "activities" ADD CONSTRAINT "activities_listId_fkey"
  FOREIGN KEY ("listId") REFERENCES "lists"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "activities" ADD CONSTRAINT "activities_artistId_fkey"
  FOREIGN KEY ("artistId") REFERENCES "artists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Make the new feed immediately useful for existing accounts.
INSERT INTO "activities" ("id", "type", "sourceKey", "actorId", "releaseId", "reviewId", "createdAt")
SELECT 'activity:review:' || review."id", 'REVIEW', 'review:' || review."id",
  review."userId", review."releaseId", review."id", review."createdAt"
FROM "reviews" AS review
ON CONFLICT ("sourceKey") DO NOTHING;

INSERT INTO "activities" ("id", "type", "sourceKey", "actorId", "releaseId", "createdAt")
SELECT 'activity:log:' || entry."id", 'LOG', 'log:' || entry."id",
  entry."userId", entry."releaseId", entry."createdAt"
FROM "diary_entries" AS entry
ON CONFLICT ("sourceKey") DO NOTHING;

INSERT INTO "activities" ("id", "type", "sourceKey", "metadata", "actorId", "releaseId", "createdAt")
SELECT 'activity:rating:' || rating."id", 'RATING', 'rating:' || rating."id",
  jsonb_build_object('ratingValue', rating."value"), rating."userId", rating."releaseId", rating."updatedAt"
FROM "ratings" AS rating
ON CONFLICT ("sourceKey") DO NOTHING;

INSERT INTO "activities" ("id", "type", "sourceKey", "actorId", "listId", "createdAt")
SELECT 'activity:list:' || list."id", 'LIST_CREATE', 'list:' || list."id",
  list."userId", list."id", list."createdAt"
FROM "lists" AS list
ON CONFLICT ("sourceKey") DO NOTHING;

INSERT INTO "activities" ("id", "type", "sourceKey", "actorId", "listId", "createdAt")
SELECT 'activity:list-like:' || list_like."id", 'LIST_LIKE', 'list-like:' || list_like."id",
  list_like."userId", list_like."listId", list_like."createdAt"
FROM "list_likes" AS list_like
ON CONFLICT ("sourceKey") DO NOTHING;

INSERT INTO "activities" ("id", "type", "sourceKey", "actorId", "releaseId", "reviewId", "createdAt")
SELECT 'activity:review-like:' || review_like."id", 'REVIEW_LIKE', 'review-like:' || review_like."id",
  review_like."userId", review."releaseId", review_like."reviewId", review_like."createdAt"
FROM "review_likes" AS review_like
INNER JOIN "reviews" AS review ON review."id" = review_like."reviewId"
ON CONFLICT ("sourceKey") DO NOTHING;

INSERT INTO "activities" ("id", "type", "sourceKey", "actorId", "releaseId", "createdAt")
SELECT 'activity:release-like:' || release_like."id", 'RELEASE_LIKE', 'release-like:' || release_like."id",
  release_like."userId", release_like."releaseId", release_like."createdAt"
FROM "release_likes" AS release_like
ON CONFLICT ("sourceKey") DO NOTHING;

INSERT INTO "activities" ("id", "type", "sourceKey", "actorId", "subjectUserId", "createdAt")
SELECT 'activity:follow:' || follow."id", 'FOLLOW', 'follow:' || follow."id",
  follow."followerId", follow."followingId", follow."createdAt"
FROM "user_follows" AS follow
ON CONFLICT ("sourceKey") DO NOTHING;

INSERT INTO "activities" ("id", "type", "sourceKey", "actorId", "releaseId", "createdAt")
SELECT 'activity:watchlist:' || item."id", 'WATCHLIST_ADD', 'watchlist:' || item."id",
  item."userId", item."releaseId", item."createdAt"
FROM "want_to_hear" AS item
ON CONFLICT ("sourceKey") DO NOTHING;

CREATE OR REPLACE FUNCTION sync_review_activity() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM "activities" WHERE "sourceKey" = 'review:' || OLD."id";
    RETURN OLD;
  END IF;

  INSERT INTO "activities" ("id", "type", "sourceKey", "actorId", "releaseId", "reviewId", "createdAt")
  VALUES ('activity:review:' || NEW."id", 'REVIEW', 'review:' || NEW."id",
    NEW."userId", NEW."releaseId", NEW."id", NEW."createdAt")
  ON CONFLICT ("sourceKey") DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "reviews_activity_sync"
AFTER INSERT OR DELETE ON "reviews"
FOR EACH ROW EXECUTE FUNCTION sync_review_activity();

CREATE OR REPLACE FUNCTION sync_diary_activity() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM "activities" WHERE "sourceKey" = 'log:' || OLD."id";
    RETURN OLD;
  END IF;

  INSERT INTO "activities" ("id", "type", "sourceKey", "actorId", "releaseId", "createdAt")
  VALUES ('activity:log:' || NEW."id", 'LOG', 'log:' || NEW."id",
    NEW."userId", NEW."releaseId", NEW."createdAt")
  ON CONFLICT ("sourceKey") DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "diary_entries_activity_sync"
AFTER INSERT OR DELETE ON "diary_entries"
FOR EACH ROW EXECUTE FUNCTION sync_diary_activity();

CREATE OR REPLACE FUNCTION sync_rating_activity() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM "activities" WHERE "sourceKey" = 'rating:' || OLD."id";
    RETURN OLD;
  END IF;

  INSERT INTO "activities" ("id", "type", "sourceKey", "metadata", "actorId", "releaseId", "createdAt")
  VALUES ('activity:rating:' || NEW."id", 'RATING', 'rating:' || NEW."id",
    jsonb_build_object('ratingValue', NEW."value"), NEW."userId", NEW."releaseId", NEW."updatedAt")
  ON CONFLICT ("sourceKey") DO UPDATE SET
    "metadata" = EXCLUDED."metadata",
    "createdAt" = EXCLUDED."createdAt";
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "ratings_activity_sync"
AFTER INSERT OR UPDATE OR DELETE ON "ratings"
FOR EACH ROW EXECUTE FUNCTION sync_rating_activity();

CREATE OR REPLACE FUNCTION sync_list_activity() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM "activities" WHERE "sourceKey" = 'list:' || OLD."id";
    RETURN OLD;
  END IF;

  INSERT INTO "activities" ("id", "type", "sourceKey", "actorId", "listId", "createdAt")
  VALUES ('activity:list:' || NEW."id", 'LIST_CREATE', 'list:' || NEW."id",
    NEW."userId", NEW."id", NEW."createdAt")
  ON CONFLICT ("sourceKey") DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "lists_activity_sync"
AFTER INSERT OR DELETE ON "lists"
FOR EACH ROW EXECUTE FUNCTION sync_list_activity();

CREATE OR REPLACE FUNCTION sync_list_like_activity() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM "activities" WHERE "sourceKey" = 'list-like:' || OLD."id";
    RETURN OLD;
  END IF;

  INSERT INTO "activities" ("id", "type", "sourceKey", "actorId", "listId", "createdAt")
  VALUES ('activity:list-like:' || NEW."id", 'LIST_LIKE', 'list-like:' || NEW."id",
    NEW."userId", NEW."listId", NEW."createdAt")
  ON CONFLICT ("sourceKey") DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "list_likes_activity_sync"
AFTER INSERT OR DELETE ON "list_likes"
FOR EACH ROW EXECUTE FUNCTION sync_list_like_activity();

CREATE OR REPLACE FUNCTION sync_review_like_activity() RETURNS trigger AS $$
DECLARE linked_release_id TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM "activities" WHERE "sourceKey" = 'review-like:' || OLD."id";
    RETURN OLD;
  END IF;

  SELECT "releaseId" INTO linked_release_id FROM "reviews" WHERE "id" = NEW."reviewId";
  INSERT INTO "activities" ("id", "type", "sourceKey", "actorId", "releaseId", "reviewId", "createdAt")
  VALUES ('activity:review-like:' || NEW."id", 'REVIEW_LIKE', 'review-like:' || NEW."id",
    NEW."userId", linked_release_id, NEW."reviewId", NEW."createdAt")
  ON CONFLICT ("sourceKey") DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "review_likes_activity_sync"
AFTER INSERT OR DELETE ON "review_likes"
FOR EACH ROW EXECUTE FUNCTION sync_review_like_activity();

CREATE OR REPLACE FUNCTION sync_release_like_activity() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM "activities" WHERE "sourceKey" = 'release-like:' || OLD."id";
    RETURN OLD;
  END IF;

  INSERT INTO "activities" ("id", "type", "sourceKey", "actorId", "releaseId", "createdAt")
  VALUES ('activity:release-like:' || NEW."id", 'RELEASE_LIKE', 'release-like:' || NEW."id",
    NEW."userId", NEW."releaseId", NEW."createdAt")
  ON CONFLICT ("sourceKey") DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "release_likes_activity_sync"
AFTER INSERT OR DELETE ON "release_likes"
FOR EACH ROW EXECUTE FUNCTION sync_release_like_activity();

CREATE OR REPLACE FUNCTION sync_follow_activity() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM "activities" WHERE "sourceKey" = 'follow:' || OLD."id";
    RETURN OLD;
  END IF;

  INSERT INTO "activities" ("id", "type", "sourceKey", "actorId", "subjectUserId", "createdAt")
  VALUES ('activity:follow:' || NEW."id", 'FOLLOW', 'follow:' || NEW."id",
    NEW."followerId", NEW."followingId", NEW."createdAt")
  ON CONFLICT ("sourceKey") DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "user_follows_activity_sync"
AFTER INSERT OR DELETE ON "user_follows"
FOR EACH ROW EXECUTE FUNCTION sync_follow_activity();

CREATE OR REPLACE FUNCTION sync_watchlist_activity() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM "activities" WHERE "sourceKey" = 'watchlist:' || OLD."id";
    RETURN OLD;
  END IF;

  INSERT INTO "activities" ("id", "type", "sourceKey", "actorId", "releaseId", "createdAt")
  VALUES ('activity:watchlist:' || NEW."id", 'WATCHLIST_ADD', 'watchlist:' || NEW."id",
    NEW."userId", NEW."releaseId", NEW."createdAt")
  ON CONFLICT ("sourceKey") DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "want_to_hear_activity_sync"
AFTER INSERT OR DELETE ON "want_to_hear"
FOR EACH ROW EXECUTE FUNCTION sync_watchlist_activity();
