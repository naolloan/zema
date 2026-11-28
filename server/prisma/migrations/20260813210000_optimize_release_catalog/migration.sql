-- Support catalog filtering and stable release/date ordering as the catalog grows.
CREATE INDEX "artists_spotifyGenres_idx"
ON "artists" USING GIN ("spotifyGenres");

CREATE INDEX "releases_releaseDate_idx"
ON "releases"("releaseDate");

CREATE INDEX "releases_title_idx"
ON "releases"("title");
