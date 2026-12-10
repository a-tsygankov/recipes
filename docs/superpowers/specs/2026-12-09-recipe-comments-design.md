# Recipe comments — design

Status: Approved by the owner (2026-12-09).

## Intent

Any visitor can leave a public comment on any recipe without signing in.
A comment has a name, an optional 1–5 star rating, optional text and
optional photos. The browser remembers the visitor and their name, so the
next comment takes one tap plus typing. The site itself stays a static
GitHub Pages site. All comments, names and photos can be exported by
another agent and moved to a different host (see
[docs/comments-export.md](../../comments-export.md)).

## Goals

- A comment form under every recipe that works on a 375 px phone.
- The visitor's ID and name are remembered between visits, on that device.
- A 1–5 star rating per recipe, with the recipe's average shown above the
  comments.
- Up to 4 photos per comment, taken with the camera or picked from the gallery.
- The site is still published by the existing Pages workflow; the
  comments backend deploys from the same repository.
- A complete, documented export: comments, names, visitor records, photos.

## Non-goals (v1)

- Accounts, sign-in, or identity across devices.
- Replies or threads, likes, notifications.
- Editing a comment after posting. A visitor can delete their own comment
  and post again.
- Showing ratings on the catalogue cards. The API returns the data, so
  this can be added later without backend changes.

## Anti-goals

- The recipe pages must never break or slow down because the comments
  backend is down, slow, or not deployed yet. Comments load after the
  recipe and fail quietly.
- Photos must not leak the poster's location: EXIF data, including GPS,
  is stripped before upload.
- No secret ever lands in the repository or in `site/`.

## Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| **Cloudflare Worker + D1 + R2** | Must write a small API (~200–300 lines). Free tier is ample, never pauses, photo egress is free. Turnstile is available for spam protection. | **Chosen by the owner.** |
| Supabase (direct from the browser, RLS) | Less code, but free projects pause after a week without traffic, and rate limiting without a server is awkward. | Rejected. |
| giscus / GitHub Discussions | Needs a GitHub login; no star ratings. | Rejected: sign-in is excluded. |
| Comments as files in the repo via a bot | Still needs a server holding a token; every comment rebuilds the site; photos bloat git. | Rejected. |
| Firebase | Storage now requires the paid plan. | Rejected. |

## Architecture

```
GitHub Pages (static, unchanged host)          Cloudflare
  site/index.html, app.js                       Worker  recipes-comments
  site/comments.mjs  ── fetch (CORS) ──────►     ├─ D1  recipes-comments   (rows)
  site/config.json  {commentsApi: URL}          └─ R2  recipes-comment-photos (images)
```

- The Worker lives in `comments-api/` in this repository: source, `wrangler.toml`,
  `migrations/` (D1 SQL migrations), tests.
- The site finds the API through `site/config.json`
  (`{"commentsApi": "https://recipes-comments.<account>.workers.dev"}`).
  If the key is empty or the file is missing (404, network error), the
  comments section is not rendered at all. This makes the deploy order
  safe: the first PR ships `config.json` with an empty `commentsApi`; after
  the Worker's first deploy, a one-line follow-up commit sets the real URL
  (the `workers.dev` subdomain is read from the Cloudflare account then).
  `config.json` and `comments.mjs` go through `scripts/version_assets.py`
  like the other modules and data files. *(Builder-check call.)*
- Site origin for CORS is `https://a-tsygankov.github.io` (an origin has
  no path). `SITE_URL` is `https://a-tsygankov.github.io/recipes`; the slug
  list comes from the `slug` field of each entry in `recipes.json`.
- The service worker ignores other origins already
  (`scripts/sw.template.js` returns early for URLs outside its scope), so
  API calls and Worker-served photos are never cached by it. No SW change
  is needed.

## Visitor identity

- On the first comment the browser creates, in `localStorage` under
  `infusion-visitor`:
  - `id`: a random UUID (`crypto.randomUUID()`), public;
  - `key`: 32 random bytes, base64url, secret, never displayed;
  - `name`: the last name the visitor typed.
- The server stores the visitor's `id`, `sha256(key)` and latest `name`.
  The first request with an unknown `id` registers it; later requests with
  that `id` must carry the matching `key`, or they get 403. This stops
  anyone who only knows a visitor ID from posting or deleting as them.
- This is not authentication: clearing site data or switching devices
  creates a new visitor. That is accepted.
- The name is free text, 1–40 characters after trimming, and is public.
  It is stored on each comment as written at posting time, so renaming
  later does not rewrite old comments.

## Data model (D1, SQLite)

```sql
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
```

A comment must have at least one of: stars, non-empty text, a photo.

**Recipe rating.** The average counts each visitor once per recipe: the
stars of their most recent non-deleted comment on that recipe that has
stars. So a visitor who comes back and rates 4 instead of 5 changes their
vote instead of adding a second one. The summary is `{avg, count}` with
`avg` rounded to one decimal.

## API

All responses are JSON unless noted. CORS allows
`https://a-tsygankov.github.io` and `http://127.0.0.1:8000` /
`http://localhost:8000` (the local test server); the list lives in a
Worker variable `ALLOWED_ORIGINS`.

| Method & path | Purpose |
|---|---|
| `GET /api/recipes/:slug/comments?before=<id>` | Newest first, 20 per page. Returns `{rating:{avg,count}, comments:[{id,name,text,stars,lang,createdAt,photos:[{url,width,height}],mine}], next}`. `mine` is true when the request carries `X-Visitor-Id` matching the author. |
| `POST /api/recipes/:slug/comments` | `multipart/form-data`: `visitorId`, `visitorKey`, `name`, `text`, `stars` (optional), `lang`, `photo` (0–4 files), `turnstile` (when enabled), `website` (honeypot, must be empty). Returns the created comment, 201. |
| `DELETE /api/comments/:id` | Author delete: headers `X-Visitor-Id` + `X-Visitor-Key`. Admin delete: `Authorization: Bearer <ADMIN_TOKEN>`. Soft delete of the comment row; its photo files are removed from R2 **and its `photos` rows are deleted**, so every exported photo row has a file. *(Builder-check call.)* |
| `GET /api/ratings` | `{<slug>: {avg, count}}` for all recipes; cached 5 min, and up to 5 min of staleness after a post or delete is accepted. For later catalogue use. The `rating` in `GET …/comments` is always computed live. |
| `GET /photos/<r2_key>` | Streams the image from R2 with `Cache-Control: public, max-age=31536000, immutable`. |
| `GET /api/admin/check` | Admin only: 200 `{ok:true}` for the admin token, 401 otherwise. The site calls it before it turns admin mode on. |
| `GET /api/admin/export?table=visitors\|comments\|photos&after=<cursor>&limit=500` | Admin only. Returns `{rows, next}` with raw rows, including soft-deleted comments; never `rate_events`. Rows are ordered by SQLite `rowid`; the cursor is an opaque string (the last `rowid`) that clients pass back unchanged. See the export guide. |

**Slug check.** The Worker accepts only slugs in the published catalogue:
it fetches `<SITE_URL>/recipes.json`, caches the slug list for one hour,
and returns 404 for anything else. `SITE_URL` is a Worker variable.

**Validation and limits** (server-side; the client mirrors them for
instant feedback):

- name 1–40 chars, text 0–2000 chars; both trimmed, control, bidi and
  zero-width characters removed, stored as plain text. The joiners
  U+200C/U+200D stay in the text (emoji such as 👩‍🍳 and some scripts need
  them); in a name a ZWJ stays only between two emoji, and a ZWNJ never; the client renders with `textContent`,
  never `innerHTML`.
- photos: at most 4; each at most 1.5 MB; the bytes must start with a
  JPEG or WebP signature; anything else is rejected with 415.
- whole request at most 8 MB.

## Photos

- The browser resizes each photo before upload: longest side 1600 px,
  re-encoded through a `<canvas>` as WebP (quality 0.8), with JPEG as the
  fallback where WebP encoding is unsupported (older Safari). Re-encoding
  drops all EXIF, including GPS.
- The file input uses `accept="image/*"` and `multiple`, so phones offer
  both the camera and the gallery. HEIC from iPhones is decoded by Safari
  itself before the canvas step.
- In the list, photos show as thumbnails (CSS-scaled, `loading="lazy"`)
  that open full size in a simple overlay; Escape or a tap closes it.

## Spam protection

Always on (cheap, invisible):

- a honeypot field `website` that real visitors never see;
- rate limits from `rate_events`: 5 comments per visitor per 10 minutes,
  20 per IP per day. IPs are never stored in clear: the bucket is
  `HMAC-SHA256(IP_SALT, ip)`, with the IP from the `CF-Connecting-IP`
  header. Rows older than 24 h are deleted on write.
- Only accepted comments count toward the limits; rejected requests and
  honeypot hits do not. A post's writes (visitor upsert, comment, photo
  rows, rate events) go in one D1 `batch()`, which runs as a transaction;
  photo files are uploaded to R2 first and removed again if the batch
  fails. *(Builder-check call.)*

Optional, off until the owner turns it on:

- Cloudflare Turnstile, built fully in v1 but switched off. When the
  Worker has a `TURNSTILE_SECRET` secret, it requires a valid token; the
  site reads `turnstileSiteKey` from `site/config.json` and loads the
  widget script only when the key is present. The site has no CSP today,
  so nothing blocks the script.

Moderation: the owner deletes a comment with the admin `DELETE` call. The
export guide's sibling section gives the exact `curl` line. No moderation
queue in v1: comments appear immediately.

## Site UI

New module `site/comments.mjs`, mounted by `detail()` in `site/app.js`
after the recipe has rendered. Strings for both languages live next to
the existing ones. Layout under the recipe, in this order:

```
★★★★☆ 4.3 · 12 оценок
┌──────────────────────────────────────────┐
│ Имя   [ Андрей            ]              │
│ Оценка ☆☆☆☆☆                             │
│ [ Как получилось?                       ]│
│ 📷 Добавить фото   [th][th]              │
│                         [ Отправить ]    │
└──────────────────────────────────────────┘
Андрей · ★★★★★ · 3 дек.         [удалить]
Получилась мягкой, бадьян чувствуется…
[th][th]
…
[ Показать ещё ]
```

- The name field is pre-filled from `localStorage`. Stars are five
  buttons with `aria-pressed`; tapping the current star clears it.
- Submit is disabled while sending; on success the new comment appears at
  the top without a reload and the text and photos are cleared.
- If the API is unreachable, the section shows one quiet line
  («Отзывы сейчас недоступны» / "Comments are unavailable right now") and
  the form is hidden. The recipe above is never affected.
- Dates use the page language (`Intl.DateTimeFormat`).
- Comment text is shown as posted, in whatever language it was written;
  it is not translated.
- Delete buttons: a visitor sees one only on their own comments; the
  server refuses anyone else (403) unless the admin token is sent.

### Admin mode

A triple tap (or click) on the icon at the top left opens a small dialog
that asks for `ADMIN_TOKEN`. The site checks it with
`GET /api/admin/check` and, if accepted, keeps it in `localStorage`
(`infusion-admin`) on that device. In admin mode the header shows an
«admin» tag, every comment has a delete button, and a delete asks for
confirmation first and is sent with `Authorization: Bearer`. A triple tap
in admin mode offers to leave it. If the server answers 401 (the token
was changed), the site drops admin mode. A single tap on the icon still
goes home, about half a second later than before.

## Configuration and secrets

| Name | Where | Kind |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | GitHub Actions secret (recipes repo) | Secret. Scopes: Workers Scripts:Edit, D1:Edit. |
| `CLOUDFLARE_ACCOUNT_ID` | GitHub Actions secret | Not secret, kept with the token. |
| `ADMIN_TOKEN` | Worker secret | Random 32 bytes; for delete and export. |
| `IP_SALT` | Worker secret | Random 32 bytes. |
| `TURNSTILE_SECRET` | Worker secret, optional | Enables Turnstile. |
| `ALLOWED_ORIGINS`, `SITE_URL` | `wrangler.toml` vars | Public. |
| `commentsApi`, `turnstileSiteKey` | `site/config.json` | Public. |

One-time provisioning (owner or agent with the owner's go-ahead):
`wrangler d1 create recipes-comments`, `wrangler r2 bucket create
recipes-comment-photos`. Creating the bucket needs an API token with
**Workers R2 Storage:Edit**, or it can be done once in the dashboard.

## Deploy

- `.github/workflows/pages.yml` keeps publishing `site/` exactly as now.
- A new job `deploy-api` runs on pushes to `main` that touch
  `comments-api/**` and on manual `workflow_dispatch` (for the first
  deploy), after `build` passes. The D1 `database_id` is not secret and is
  committed in `comments-api/wrangler.toml`. It runs the Worker tests, then
  `wrangler d1 migrations apply recipes-comments --remote`, then
  `wrangler deploy`, using `cloudflare/wrangler-action`.
- Pull requests run the Worker tests only; they never deploy the Worker.

## Testing

- Worker: unit tests for validation, rating calculation, slug check, rate
  limits, key checks and CORS; an integration test that runs the Worker
  locally (Miniflare / `wrangler dev --local`, local D1 and R2) and goes
  through post → list → delete with a photo.
- Site: `scripts/test_comments.mjs` (node:test) for the pure parts of
  `comments.mjs` (form validation, visitor storage, star toggle).
  `scripts/test_ui.mjs` gains a case with a stub API on the local server:
  post a comment with a photo at 375 px, see it listed, no horizontal
  scroll, no console errors; and a case with the API down, where the
  recipe still renders and the section shows the quiet line.

## Left to the builder

- Library choices inside the Worker (plain `fetch` handler vs a small
  router), the ULID implementation, and the test runner, as long as CI
  installs nothing permanent into the site.
- Exact styling, within the existing `style.css` conventions and the
  checks in `scripts/test_styles.py`.
