CREATE TABLE visitors (
  id          TEXT PRIMARY KEY,          -- UUID from the browser
  key_hash    TEXT NOT NULL,             -- hex sha256 of the secret key
  name        TEXT NOT NULL,             -- latest name used
  created_at  TEXT NOT NULL,             -- ISO 8601 UTC
  last_seen_at TEXT NOT NULL
);

CREATE TABLE comments (
  id          TEXT PRIMARY KEY,          -- ULID (sortable by time)
  recipe_slug TEXT NOT NULL,
  visitor_id  TEXT NOT NULL REFERENCES visitors(id),
  name        TEXT NOT NULL,             -- name at posting time
  text        TEXT NOT NULL DEFAULT '',  -- 0–2000 chars, plain text
  stars       INTEGER CHECK (stars BETWEEN 1 AND 5),  -- NULL = no rating
  lang        TEXT NOT NULL,             -- 'ru' | 'en', UI language when posted
  created_at  TEXT NOT NULL,
  deleted_at  TEXT,                      -- soft delete (owner or author)
  deleted_by  TEXT                       -- 'author' | 'admin'
);
CREATE INDEX comments_recipe ON comments(recipe_slug, created_at);

CREATE TABLE photos (
  id          TEXT PRIMARY KEY,          -- ULID
  comment_id  TEXT NOT NULL REFERENCES comments(id),
  r2_key      TEXT NOT NULL UNIQUE,      -- 'photos/<comment_id>/<photo_id>.webp'
  content_type TEXT NOT NULL,            -- image/webp or image/jpeg
  width       INTEGER NOT NULL,
  height      INTEGER NOT NULL,
  bytes       INTEGER NOT NULL,
  position    INTEGER NOT NULL           -- 0..3, display order
);

CREATE TABLE rate_events (               -- pruned after 24 h
  bucket      TEXT NOT NULL,             -- 'v:<visitor_id>' or 'ip:<hmac(ip)>'
  at          TEXT NOT NULL
);
CREATE INDEX rate_events_bucket ON rate_events(bucket, at);
