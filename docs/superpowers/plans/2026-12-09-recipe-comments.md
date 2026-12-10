# Recipe Comments Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Public comments with a remembered visitor name, 1–5 stars and up to 4 photos on every recipe, served by a Cloudflare Worker while the site stays on GitHub Pages.

**Architecture:** A dependency-free Worker in `comments-api/` (plain `fetch` handler, D1 for rows, R2 for photos) is tested in Node against an in-memory D1 fake built on `node:sqlite` and a `Map`-backed R2 fake. The site gains `site/comments.mjs`, mounted under each recipe, configured by `site/config.json`; an empty API URL hides the section. A new CI job deploys the Worker; the Pages job is unchanged.

**Tech Stack:** Cloudflare Workers, D1, R2, Turnstile (optional); Node 22 `node:test` + `node:sqlite`; Playwright 1.51.1 (already used by CI); vanilla ES modules in the site.

**Spec:** `docs/superpowers/specs/2026-12-09-recipe-comments-design.md` (approved 2026-12-09). Export contract: `docs/comments-export.md`.

## Global Constraints

- Site stays static on GitHub Pages; no build step and no npm dependencies in `site/`.
- The Worker has **no runtime dependencies** (no router, no ULID package). Tests use only Node built-ins (`node:sqlite` needs Node ≥ 22.13; CI's `node-version: '22'` resolves to the latest 22.x). CI may install `wrangler` only inside the deploy job.
- Names: Worker `recipes-comments`; D1 `recipes-comments` (binding `DB`); R2 `recipes-comment-photos` (binding `PHOTOS`).
- Limits: name 1–40 chars, text 0–2000 chars, counted in code points (`[...s].length`) after trim and control-character removal; ≤ 4 photos; each ≤ 1.5 MB (1 572 864 bytes); JPEG (`FF D8 FF`) or WebP (`RIFF....WEBP`) only, else 415; request ≤ 8 MB, else 413.
- A comment needs at least one of: stars, non-empty text, a photo (else 400).
- Rate limits: 5 accepted comments per visitor per 10 min, 20 per IP per 24 h → 429. IP bucket is `ip:` + hex `HMAC-SHA256(IP_SALT, CF-Connecting-IP)`.
- Visitor: `localStorage` key `infusion-visitor` = `{"id": UUID, "key": base64url(32 random bytes), "name": string}`. Server stores hex `sha256(key)`. Unknown id registers; known id with wrong key → 403.
- Rating: per recipe, each visitor's most recent non-deleted comment with stars; `{avg: round(mean, 1), count}`; `{avg: null, count: 0}` when none.
- CORS origins (Worker var `ALLOWED_ORIGINS`, comma-separated): `https://a-tsygankov.github.io,http://127.0.0.1:8000,http://localhost:8000`. `SITE_URL` = `https://a-tsygankov.github.io/recipes`.
- Photos: client resizes to longest side ≤ 1600 px, WebP q 0.8 (JPEG fallback), re-encoding strips EXIF. R2 key `photos/<comment_id>/<photo_id>.<webp|jpg>`; served at `GET /photos/<r2_key>` with `Cache-Control: public, max-age=31536000, immutable`.
- Text is rendered with `textContent` only, never `innerHTML`.
- UI copy (exact): unavailable line «Отзывы сейчас недоступны» / "Comments are unavailable right now".
- Repo rules: commit and push only when the owner asks; never write secrets to any file; while working run only the tests for what you touched, the full suite once before the PR.

## Review Focus

1. A 12-megapixel phone photo (4–6 MB) must upload: the client keeps lowering quality until the blob is ≤ 1.5 MB. Pinned in Task 5 (`encodeUnderLimit`).
2. Comment text containing HTML (`<img src=x onerror=alert(1)>`) must show as literal text. Pinned in Task 6 (UI test).
3. Names in Cyrillic and with emoji: «Андрей 🍋» is 8 code points, not 9 UTF-16 units. Pinned in Task 1.
4. `localStorage` throwing (Safari private mode, blocked storage): the form still posts with an in-memory visitor. Pinned in Task 5.
5. Double-tapping Submit posts once. Pinned in Task 6.

---

### Task 1: Worker pure helpers

**Files:**
- Create: `comments-api/src/validate.js`, `comments-api/src/rating.js`, `comments-api/src/ids.js`, `comments-api/src/crypto.js`
- Test: `comments-api/test/unit.test.mjs`

**Interfaces:**
- Produces:
  - `cleanText(s: string): string`: trims and removes control characters except `\n`, collapsing `\r\n` to `\n`.
  - `validateComment(fields: {name, text, stars, lang}, photoCount: number): {ok: true, value: {name, text, stars: number|null, lang: "ru"|"en"}} | {ok: false, error: string}`. Error codes: `name`, `text`, `stars`, `lang`, `empty`, `photos`.
  - `sniffImage(bytes: Uint8Array): "image/jpeg" | "image/webp" | null`
  - `ratingFor(rows: {visitor_id, stars, created_at, deleted_at}[]): {avg: number|null, count: number}`
  - `ulid(now?: number): string`: 26-char Crockford base32, time-sortable.
  - `sha256Hex(s: string): Promise<string>`, `hmacHex(secret: string, s: string): Promise<string>`, `isSlug(s): boolean` (`/^[a-z0-9-]{1,60}$/`).

- [ ] **Step 1: Write failing tests** in `comments-api/test/unit.test.mjs`:
  - `validateComment({name:"Андрей 🍋",text:"",stars:"5",lang:"ru"},0)` → ok, `stars === 5`; a 41-code-point name → `error:"name"`; `name:"   "` → `"name"`.
  - text of 2001 code points → `"text"`; `stars:"0"` and `"6"` and `"4.5"` → `"stars"`; `lang:"de"` → `"lang"`.
  - no stars, blank text, 0 photos → `"empty"`; same with 1 photo → ok; 5 photos → `"photos"`.
  - `cleanText("a\u0000b\r\nc ")` → `"ab\nc"`.
  - `sniffImage` on `FF D8 FF E0…` → jpeg; `RIFF????WEBPVP8 ` → webp; PNG signature → null.
  - `ratingFor`: visitor A rates 5 then 3 → counts 3; deleted latest falls back to the earlier one; rows without stars ignored; `[]` → `{avg:null,count:0}`; avg of 5,4,4 → `4.3`.
  - `ulid()` length 26; `ulid(1000) < ulid(2000)`.
- [ ] **Step 2:** `node --test comments-api/test/unit.test.mjs` → FAIL (modules missing).
- [ ] **Step 3:** Implement the four modules with Web Crypto (`crypto.subtle`), available in both Workers and Node 22.
- [ ] **Step 4:** Same command → PASS.

### Task 2: Schema, fakes and store

**Files:**
- Create: `comments-api/migrations/0001_init.sql` (the four tables and two indexes from the spec, verbatim)
- Create: `comments-api/test/fakes.mjs`, `comments-api/src/store.js`
- Test: `comments-api/test/store.test.mjs`

**Interfaces:**
- Produces (fakes):
  - `fakeD1(): D1Database-like`: `node:sqlite` `DatabaseSync(":memory:")` with every `migrations/*.sql` applied in order. Supports `prepare(sql).bind(...args)` → `{all(): {results}, first(col?), run()}` (all async) and `batch(stmts)`, which runs them in `BEGIN/COMMIT` and rolls back on error.
  - `fakeR2(): {put(key, body, {httpMetadata}), get(key) → {body, httpMetadata, size}|null, delete(key|keys), keys(): string[]}`.
- Produces (store, all `async`, first arg `db`):
  - `getVisitor(db, id) → {id, key_hash, name}|null`
  - `createComment(db, {visitor: {id, keyHash, name, isNew}, comment: {id, slug, name, text, stars, lang, createdAt}, photos: [{id, r2Key, contentType, width, height, bytes, position}], rateBuckets: string[]})`: one `db.batch`: visitor insert or update of `name`/`last_seen_at`, comment, photos, one `rate_events` row per bucket, and the delete of `rate_events` older than 24 h.
  - `listComments(db, slug, {before, limit = 20}) → {rows: [...comment + photos[]], next: string|null}`: newest first, `deleted_at IS NULL`.
  - `ratingRows(db, slug)`, `allRatingRows(db)`: inputs for `ratingFor`.
  - `countSince(db, bucket, isoSince) → number`
  - `softDelete(db, commentId, by: "author"|"admin") → r2Keys: string[]`: sets `deleted_at`/`deleted_by` and deletes the photo rows.
  - `getComment(db, id)`
  - `exportPage(db, table: "visitors"|"comments"|"photos", after: string|null, limit: number) → {rows, next}`: ordered by `rowid`, cursor = last rowid as a string; any other table name throws.

- [ ] **Step 1: Write failing tests:** create, list and rating round trip; `listComments` pages by `before` (25 comments → 20 + `next`, then 5 + `null`); soft-deleted comments vanish from the list and the rating, and their photo rows are gone; a failing statement inside `createComment` leaves no rows (force it with a duplicate comment id); `exportPage` pages visitors by rowid and refuses `"rate_events"`.
- [ ] **Step 2:** `node --test comments-api/test/store.test.mjs` → FAIL.
- [ ] **Step 3:** Implement `fakes.mjs` and `store.js`.
- [ ] **Step 4:** → PASS. Also re-run `unit.test.mjs`.

### Task 3: HTTP API

**Files:**
- Create: `comments-api/src/index.js` (`export default { fetch(request, env, ctx) }`), `comments-api/src/turnstile.js`
- Test: `comments-api/test/api.test.mjs`

**Interfaces:**
- Consumes: Tasks 1–2.
- `env`: `DB`, `PHOTOS`, `ADMIN_TOKEN`, `IP_SALT`, `TURNSTILE_SECRET?`, `ALLOWED_ORIGINS`, `SITE_URL`.
- Routes and bodies: exactly the spec's API table. Error body is always `{error: code}`. Status codes: 400 validation (with the `validateComment` code, `honeypot` for a filled `website` field), 403 wrong visitor key or not the author, 401 bad admin token, 404 unknown slug, comment or photo, 413, 415, 429, 503 when the slug list can't be fetched and there is no cached list.
- Slug list: module-level cache `{slugs: Set, at}` refreshed from `${SITE_URL}/recipes.json` when older than 1 h; if a refresh fails, keep the stale list.
- Upload order: validate everything → `PHOTOS.put` each file → `createComment` batch → on batch failure `PHOTOS.delete` the keys and return 500.
- `verifyTurnstile(secret, token, ip) → Promise<boolean>` posts to `https://challenges.cloudflare.com/turnstile/v0/siteverify`; it is only called when `TURNSTILE_SECRET` is set.
- Every response carries CORS headers when the `Origin` is allowed; `OPTIONS` preflight → 204 with `Access-Control-Allow-Headers: Content-Type, X-Visitor-Id, X-Visitor-Key, Authorization` and `Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS`.
- `mine` is true when the `X-Visitor-Id` request header equals the row's `visitor_id`. `visitor_id` is never returned by the public endpoints.
- Photo URLs in responses are absolute: `new URL("/photos/" + r2Key, request.url)`.

- [ ] **Step 1: Write failing tests**, driving `worker.fetch(new Request(...), env)` with `fakeD1`/`fakeR2` and `globalThis.fetch` stubbed for `recipes.json` and Turnstile:
  - happy path: POST multipart with name, stars 5 and one JPEG → 201; GET lists it with `mine` true only when `X-Visitor-Id` is sent, photo URL fetches the same bytes with the immutable cache header; rating `{avg:5,count:1}`.
  - same visitor id with a different key → 403; unknown slug → 404; honeypot → 400 `honeypot`; PNG → 415; 6th post in 10 min → 429, while a rejected post does not count.
  - author DELETE removes the comment from the list and its R2 object; DELETE by a different visitor → 403; admin DELETE with the token → 200, wrong token → 401.
  - `/api/admin/export?table=comments` without the token → 401; with it, it pages; `table=rate_events` → 400.
  - Turnstile: with `TURNSTILE_SECRET` set and siteverify stubbed `{success:false}` → 403; `{success:true}` → 201.
  - CORS: allowed origin echoed; `https://evil.example` gets no `Access-Control-Allow-Origin`; OPTIONS → 204.
  - `recipes.json` fetch failing with no cache → 503 on POST; with a warm cache → still 201.
  - `GET /api/ratings` → `{anise:{avg:5,count:1}}` after the happy path, with `Cache-Control: public, max-age=300`.
- [ ] **Step 2:** `node --test comments-api/test/api.test.mjs` → FAIL.
- [ ] **Step 3:** Implement `index.js` and `turnstile.js`.
- [ ] **Step 4:** → PASS, then all three `comments-api/test/*.test.mjs`.

### Task 4: Wrangler config and CI

**Files:**
- Create: `comments-api/wrangler.toml`: `name = "recipes-comments"`, `main = "src/index.js"`, a current `compatibility_date`, `[vars]` `ALLOWED_ORIGINS` and `SITE_URL` (values from Global Constraints), `[[d1_databases]]` binding `DB`, `database_name = "recipes-comments"`, `database_id = "REPLACE_AFTER_PROVISIONING"`, `migrations_dir = "migrations"`, `[[r2_buckets]]` binding `PHOTOS`, `bucket_name = "recipes-comment-photos"`.
- Modify: `.github/workflows/pages.yml`

- [ ] **Step 1:** In the `build` job, add `node --test comments-api/test/*.test.mjs` to the validation step.
- [ ] **Step 2:** Add `workflow_dispatch` handling and a job `deploy-api`: `needs: build`; runs when the event is `workflow_dispatch`, or a push to `main` whose changes touch `comments-api/**`. Detect this with `dorny/paths-filter@v3` in a tiny `changes` job; `contents: read` is enough. Steps: checkout, `cloudflare/wrangler-action@v3` with `apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}`, `accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}`, `workingDirectory: comments-api`, `command: d1 migrations apply recipes-comments --remote`, then a second step with `command: deploy`. It never runs on `pull_request`.
- [ ] **Step 3:** Verify locally: `python -c "import yaml,sys;yaml.safe_load(open('.github/workflows/pages.yml'))"` parses; the existing `deploy` job's `needs` and `if` are unchanged (`git diff` shows only additions).

### Task 5: Site module

**Files:**
- Create: `site/config.json` = `{"commentsApi": "", "turnstileSiteKey": ""}`
- Create: `site/comments.mjs`
- Modify: `site/app.js`: add strings to both `strings.ru` and `strings.en`; `import {mountComments} from "./comments.mjs"`; call it at the end of `detail()` and `coldDetail()`.
- Modify: `site/style.css`: `.comments` block styles, following `scripts/test_styles.py` rules (component rules global, no nesting depth issues).
- Test: `scripts/test_comments.mjs`; add it to the `node --test` list in `pages.yml`.

**Interfaces:**
- Produces (pure, exported for tests):
  - `loadVisitor(storage) → {id, key, name}`: creates and saves one when absent; if `storage` throws, returns an in-memory visitor kept in a module variable for the page's life.
  - `saveName(storage, visitor, name)`
  - `toggleStar(current: number|null, clicked: 1..5) → number|null`: the same star clears it.
  - `fitWithin(w, h, max = 1600) → {width, height}`: keeps the aspect ratio, never upscales, integer pixels.
  - `encodeUnderLimit(encode: (type, quality) => Promise<Blob>, limit = 1572864) → Promise<Blob>`: tries `image/webp` at 0.8, falls back to `image/jpeg` if the WebP blob's type isn't `image/webp`, then lowers quality by 0.1 down to 0.4, then throws `"too-large"`.
  - `draftError({name, text, stars, photos}) → null | "name" | "text" | "empty" | "photos"`: mirrors the server rules.
- Produces (DOM): `mountComments(container: Element, {slug, lang, t, storage, fetchImpl = fetch}) → Promise<void>`: loads `./config.json` (it gets `?v=` stamped by `version_assets.py` because it is a `./` literal); with an empty `commentsApi` or a failed config fetch it renders nothing. Then it renders the rating, form and list, and pages with «Показать ещё» / "Show more". The Turnstile script loads only when `turnstileSiteKey` is set.
- New string keys (ru / en): `comments` «Отзывы» / "Comments"; `commentsUnavailable` (exact copy above); `yourName` «Имя» / "Name"; `rating` «Оценка» / "Rating"; `commentPlaceholder` «Как получилось?» / "How did it turn out?"; `addPhoto` «Добавить фото» / "Add photo"; `send` «Отправить» / "Send"; `showMore` «Показать ещё» / "Show more"; `deleteComment` «Удалить» / "Delete"; `ratingCount` → «{n} оценок» with Russian plural forms (оценка/оценки/оценок) / "{n} ratings"; error messages for each `draftError` code and for 429 («Слишком часто, попробуйте позже» / "Too many comments, try again later").

- [ ] **Step 1: Write failing tests** in `scripts/test_comments.mjs`:
  - `loadVisitor` on an empty fake storage creates a UUID id and a 43-char base64url key and persists them; a second call returns the same values; a storage whose methods throw → still returns a visitor, and the same one on the next call.
  - `toggleStar(null,4)` → 4; `toggleStar(4,4)` → null; `toggleStar(4,2)` → 2.
  - `fitWithin(4032,3024)` → `{width:1600,height:1200}`; `fitWithin(800,600)` → unchanged; `fitWithin(3024,4032)` → `{1200,1600}`.
  - `encodeUnderLimit` with a fake encoder whose size shrinks with quality returns the first blob ≤ limit; with an encoder that returns `image/png` for webp, it switches to jpeg; when nothing fits, it rejects `"too-large"`.
  - `draftError` cases matching Task 1's.
- [ ] **Step 2:** `node --test scripts/test_comments.mjs` → FAIL.
- [ ] **Step 3:** Implement the module, strings, mount calls and CSS. Stars are `<button aria-pressed>` with `aria-label` «N из 5» / "N of 5". The file input has `accept="image/*" multiple`. Thumbnails use `loading="lazy"` and open a full-size overlay that closes on Escape, a tap, or the close button. Submit is disabled from click until the response arrives. Dates use `Intl.DateTimeFormat(lang, {day:"numeric", month:"short"})`, adding the year when it isn't the current one.
- [ ] **Step 4:** → PASS; also run `python scripts/test_styles.py` and `node --test scripts/test_recipes_text.mjs` (touched files).

### Task 6: Browser tests

**Files:**
- Modify: `scripts/test_ui.mjs`
- Create: `scripts/fixtures/comments-stub.mjs`: wraps `comments-api/src/index.js` with `fakeD1`/`fakeR2` so Playwright's `page.route` can answer API calls in-process. Its env uses `ALLOWED_ORIGINS="http://127.0.0.1:8000"` and stubs the slug fetch with the local `site/recipes.json`.

- [ ] **Step 1: Add failing cases** (Chromium and WebKit, width 375 only):
  - Route `**/config.json*` → `{"commentsApi":"https://api.test"}` and `https://api.test/**` → the stub. On `?recipe=anise&lang=ru`: type a name, tap 4 stars, type `<img src=x onerror=alert(1)>`, attach `scripts/fixtures/` JPEG (create a small one), double-click Send → exactly one comment appears at the top. It shows the literal text, no `img[src="x"]` in the list, one thumbnail, rating «4» with «1 оценка». No horizontal scroll, no page errors. After reload the name field is pre-filled.
  - The delete button on own comment removes it.
  - API down (route returns `abort()`): the recipe renders, `#jar` is visible, and the section shows «Отзывы сейчас недоступны».
  - Default `site/config.json` (no route): no `.comments` element at all.
- [ ] **Step 2:** Run against the local server (`python -m http.server 8000 --directory site` with the Windows mimetype fix used before) → new cases FAIL before Task 5, PASS after. If Task 5 is already done, confirm they pass and check that each assertion fails when its feature is broken.
- [ ] **Step 3:** Run `node scripts/test_pwa.mjs` too. `config.json` is now precached, and offline the section must render nothing or the quiet line, never throw.

### Task 7: Docs and full suite

**Files:**
- Modify: `README.md` (a "Comments" section: what it is, where the code lives, link to the spec and the export guide); `AGENTS.md` (one line pointing at `comments-api/` and `docs/comments-export.md`); `docs/comments-export.md` only if the implementation changed a contract it states.

- [ ] **Step 1:** Run the full suite: the Python tests, every `node --test` file in `pages.yml`, `comments-api/test/*.test.mjs`, `test_ui.mjs`, `test_pwa.mjs`. Report the counts.
- [ ] **Step 2:** Ask the owner for permission to commit, push and open the PR. The site ships with an empty `commentsApi`, so merging changes nothing visible.

### Task 8: Provisioning and first deploy (each step needs the owner's go-ahead)

- [ ] **Step 1:** The owner creates the R2 bucket `recipes-comment-photos` (dashboard), or grants the token *Workers R2 Storage:Edit* so `wrangler r2 bucket create` works.
- [ ] **Step 2:** `wrangler d1 create recipes-comments` → put the `database_id` into `wrangler.toml` (not secret, committed).
- [ ] **Step 3:** With the owner's OK, set the repository variable `COMMENTS_API_ENABLED=true` only after the secrets and `database_id` are in place (it gates the `deploy-api` job), then set GitHub secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (`gh secret set`, value from stdin), and Worker secrets `ADMIN_TOKEN` and `IP_SALT` (`wrangler secret put`, 32 random bytes each, never printed). Give `ADMIN_TOKEN` to the owner through a local file outside the repo that they choose.
- [ ] **Step 4:** Run the workflow by `workflow_dispatch` → `deploy-api` green. Then `curl https://recipes-comments.<sub>.workers.dev/api/recipes/anise/comments` → `{"rating":{"avg":null,"count":0},"comments":[],"next":null}`.
- [ ] **Step 5:** A follow-up PR sets `site/config.json` `commentsApi` to the real URL. After merge, post one test comment with a photo on the live site from the browser pane at 375 px, then delete it with the admin `curl` from the export guide.
