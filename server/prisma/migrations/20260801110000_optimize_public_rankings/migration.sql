-- Time-window and join indexes for homepage activity, charts, and weekly lists.
CREATE INDEX "releases_type_releaseDate_idx" ON "releases"("type", "releaseDate");

CREATE INDEX "reviews_createdAt_releaseId_idx" ON "reviews"("createdAt", "releaseId");
CREATE INDEX "reviews_releaseId_createdAt_idx" ON "reviews"("releaseId", "createdAt");

CREATE INDEX "ratings_releaseId_idx" ON "ratings"("releaseId");
CREATE INDEX "ratings_updatedAt_releaseId_idx" ON "ratings"("updatedAt", "releaseId");

CREATE INDEX "release_likes_createdAt_releaseId_idx" ON "release_likes"("createdAt", "releaseId");
CREATE INDEX "release_likes_releaseId_createdAt_idx" ON "release_likes"("releaseId", "createdAt");

CREATE INDEX "want_to_hear_createdAt_releaseId_idx" ON "want_to_hear"("createdAt", "releaseId");

CREATE INDEX "diary_entries_createdAt_releaseId_idx" ON "diary_entries"("createdAt", "releaseId");
CREATE INDEX "diary_entries_releaseId_createdAt_idx" ON "diary_entries"("releaseId", "createdAt");

CREATE INDEX "list_items_createdAt_releaseId_idx" ON "list_items"("createdAt", "releaseId");
CREATE INDEX "list_items_releaseId_idx" ON "list_items"("releaseId");

CREATE INDEX "list_likes_createdAt_listId_idx" ON "list_likes"("createdAt", "listId");
CREATE INDEX "list_comments_createdAt_listId_idx" ON "list_comments"("createdAt", "listId");
