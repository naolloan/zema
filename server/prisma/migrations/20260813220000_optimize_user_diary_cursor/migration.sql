-- Deterministic cursor pagination for a user's listening diary.
CREATE INDEX "diary_entries_userId_listenedAt_id_idx"
ON "diary_entries"("userId", "listenedAt", "id");
