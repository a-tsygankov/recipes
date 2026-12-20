# Exporting recipe comments

A guide for an agent moving the recipe comments — comments, visitor names
and photos — off the Cloudflare backend to another host. The system
itself is described in
[the design](superpowers/specs/2026-12-09-recipe-comments-design.md).

## What you are exporting

| Data | Lives in | Notes |
|---|---|---|
| Comments | D1 database `recipes-comments`, table `comments` | Includes soft-deleted rows (`deleted_at` set). |
| Visitors | D1, table `visitors` | `id`, latest `name`, `key_hash`. The secret keys themselves exist only in visitors' browsers. |
| Photo records | D1, table `photos` | One row per image, with its `r2_key`. |
| Photo files | R2 bucket `recipes-comment-photos` | Keys look like `photos/<comment_id>/<photo_id>.webp` (`.jpg` for a JPEG upload). Photos of deleted comments are already gone. |
| Owner's photos and links | D1, table `owner_media` | The owner's own photos (`kind = 'photo'`, with `r2_key` and `thumb_key`) and saved links (`kind = 'link'`, `url`) per recipe. Deleted items are removed, not soft-deleted. Photo files are in the same bucket under `owner/<slug>/<id>.webp` and `owner/<slug>/<id>-s.webp`. |

`rate_events` is a 24-hour rate-limit log of hashed IPs. Do **not** export it.

## What you need

- The Worker's base URL (the `commentsApi` value in `site/config.json`).
- `ADMIN_TOKEN`, from the owner. Never write it into a file in the repo,
  never print it, and pass it through an environment variable.
- Optional, for path B: `wrangler` logged in to the owner's Cloudflare account.

## Path A — admin export endpoint (preferred)

Needs nothing but the URL and the token. It produces the bundle below.

1. Page through each table, 500 rows at a time, until `next` is `null`:

   ```
   GET <api>/api/admin/export?table=visitors&after=<cursor>&limit=500
   GET <api>/api/admin/export?table=comments&after=<cursor>&limit=500
   GET <api>/api/admin/export?table=photos&after=<cursor>&limit=500
   GET <api>/api/admin/export?table=owner_media&after=<cursor>&limit=500
   Authorization: Bearer $ADMIN_TOKEN
   → {"rows": [...], "next": "<cursor>" | null}
   ```

   Rows come back with the column names from the schema, unchanged.
   Omit `after` on the first call; after that pass back the `next` value
   exactly as received (it is opaque).

2. Write each table's rows as JSON Lines (one object per line) into
   `visitors.jsonl`, `comments.jsonl`, `photos.jsonl`.

3. For every row in `photos.jsonl`, download `GET <api>/photos/<r2_key>` and save it under
   `photos/<r2_key>` in the bundle, keeping the same path. These URLs are
   public; no token needed. Check that each file's byte size equals the
   row's `bytes` value.

4. Write `manifest.json` (format below).

## Path B — directly from Cloudflare (if the Worker is down)

```
wrangler d1 export recipes-comments --remote --output=comments.sql
```

This gives a full SQL dump (schema + data) that loads straight into
SQLite: `sqlite3 comments.db < comments.sql`. Convert the three tables to
JSON Lines from there, and drop `rate_events`.

For the files, wrangler has no bulk download. Use R2's S3-compatible API
with `rclone` or `aws s3 sync`. This needs an R2 access key pair, which the owner
creates under R2 → Manage API tokens (read-only is enough):

```
aws s3 sync s3://recipes-comment-photos ./photos \
  --endpoint-url https://<ACCOUNT_ID>.r2.cloudflarestorage.com
```

## Bundle format

```
comments-export-YYYY-MM-DD/
  manifest.json
  visitors.jsonl
  comments.jsonl
  photos.jsonl
  photos/
    photos/<comment_id>/<photo_id>.webp
```

`manifest.json`:

```json
{
  "schemaVersion": 1,
  "exportedAt": "2026-12-09T12:00:00Z",
  "source": "https://recipes-comments.<account>.workers.dev",
  "counts": { "visitors": 0, "comments": 0, "deletedComments": 0, "photos": 0 },
  "photoBytes": 0
}
```

Field meanings, for whoever imports the bundle:

- All times are ISO 8601 in UTC.
- `comments.stars` is 1–5, or `null` for a comment without a rating.
- `comments.name` is the name at posting time. `visitors.name` is the
  latest one. Show `comments.name`.
- `comments.text` is plain text. Render it as text, never as HTML.
- `comments.lang` is the UI language when the comment was posted (`ru` or `en`).
  It is not the language of the text.
- Recipe rating: for each visitor, count only their most recent
  non-deleted comment on that recipe that has stars, then average those
  votes. Recompute it on import; it is not stored.

## Importing elsewhere

- Keep every `id` as is. Comment and photo IDs are ULIDs, so sorting by
  ID gives time order.
- Keep `visitors.key_hash` (hex SHA-256 of the visitor's secret key). This
  lets returning visitors keep deleting their own comments on the new
  host: the browser still holds the key under the `localStorage` key
  `infusion-visitor`, provided the site stays on the same origin.
- Photo URLs are not stored, only `r2_key`. The new host builds URLs from
  its own base plus the key.
- Decide whether to import soft-deleted comments. They carry
  `deleted_at` and `deleted_by` and have no photo files.

## Verify before you hand over

- The `counts` in the manifest match the line counts of the three `.jsonl` files.
- Every `photos.jsonl` row has its file, and the file sizes match.
- No `rate_events` data, IP hashes or `ADMIN_TOKEN` anywhere in the bundle.
- Spot-check three comments against the live site: name, stars, text, photo count.

## Moderation one-liner

On the site: triple-tap the icon at the top left, enter `ADMIN_TOKEN`, and every comment gets a delete button.

From a terminal (soft delete, removes its photos):

```
curl -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" <api>/api/comments/<comment_id>
```

Find `<comment_id>` in the `id` field of `GET <api>/api/recipes/<slug>/comments`, or in the `data-id` attribute of the comment's `li.comment` element on the page.
