-- Support recipient-scoped notification lookups without scanning global
-- review/list engagement tables as the community grows.
CREATE INDEX "review_likes_reviewId_createdAt_idx"
ON "review_likes"("reviewId", "createdAt");

CREATE INDEX "lists_userId_createdAt_idx"
ON "lists"("userId", "createdAt");

CREATE INDEX "list_likes_listId_createdAt_idx"
ON "list_likes"("listId", "createdAt");
