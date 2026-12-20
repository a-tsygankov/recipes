-- The owner's own photos and saved links on recipes, added in admin mode.
CREATE TABLE owner_media (
  id           TEXT PRIMARY KEY,          -- ULID (sortable by time)
  recipe_slug  TEXT NOT NULL,
  kind         TEXT NOT NULL CHECK (kind IN ('photo', 'link')),
  r2_key       TEXT UNIQUE,               -- photo: 'owner/<slug>/<id>.<ext>'
  thumb_key    TEXT UNIQUE,               -- photo: 'owner/<slug>/<id>-s.<ext>'
  content_type TEXT,                      -- photo: image/webp or image/jpeg
  width        INTEGER,
  height       INTEGER,
  bytes        INTEGER,
  url          TEXT,                      -- link: https URL
  title        TEXT NOT NULL DEFAULT '',  -- link title or photo caption, 0–120 chars
  created_at   TEXT NOT NULL
);
CREATE INDEX owner_media_recipe ON owner_media(recipe_slug, id);
