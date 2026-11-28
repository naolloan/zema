-- Public-list filtering and chronological discovery ordering.
CREATE INDEX "lists_isPublic_createdAt_idx"
ON "lists"("isPublic", "createdAt");
