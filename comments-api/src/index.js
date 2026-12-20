import { sha256Hex, hmacHex, isSlug, ipKey } from "./crypto.js";
import { ulid } from "./ids.js";
import { ratingFor } from "./rating.js";
import { validateComment, sniffImage } from "./validate.js";
import { verifyTurnstile } from "./turnstile.js";
import {
  getVisitor, getComment, createComment, listComments, ratingRows,
  allRatingRows, countSince, softDelete, exportPage,
} from "./store.js";
import { cleanUrl, cleanTitle, listMedia, coverRows, insertMedia, getMedia, deleteMedia } from "./media.js";

const MAX_REQUEST = 8 * 1024 * 1024;
const MAX_PHOTO = 1572864;
const MAX_THUMB = 262144;
const MAX_DIM = 4096;
const PAGE = 20;
const SLUG_TTL = 3600 * 1000;
const SLUG_MISS_REFRESH = 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY_RE = /^[A-Za-z0-9_-]{43}$/;
const ULID_RE = /^[0-9A-HJKMNP-TV-Z]{26}$/;
const ALLOW_HEADERS = "Content-Type, X-Visitor-Id, X-Visitor-Key, Authorization";
const ALLOW_METHODS = "GET, POST, DELETE, OPTIONS";

let slugCache = { slugs: null, at: 0, tried: 0 };
export function resetSlugCache() {
  slugCache = { slugs: null, at: 0, tried: 0 };
}

class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}
const fail = (status, code) => new HttpError(status, code);

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...headers },
  });

function withCors(res, request, env) {
  const origin = request.headers.get("Origin");
  const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const out = new Response(res.body, res);
  out.headers.append("Vary", "Origin");
  if (origin && allowed.includes(origin)) {
    out.headers.set("Access-Control-Allow-Origin", origin);
    if (request.method === "OPTIONS") {
      out.headers.set("Access-Control-Allow-Headers", ALLOW_HEADERS);
      out.headers.set("Access-Control-Allow-Methods", ALLOW_METHODS);
      out.headers.set("Access-Control-Max-Age", "86400");
    }
  }
  return out;
}

async function knownSlug(env, slug) {
  const now = Date.now();
  // Refresh when the list is missing or older than an hour; on a miss for a well-formed
  // slug, at most once a minute, so a newly published recipe takes comments quickly.
  const stale = !slugCache.slugs || now - slugCache.at > SLUG_TTL;
  const missed = !stale && !slugCache.slugs.has(slug) && now - Math.max(slugCache.at, slugCache.tried) > SLUG_MISS_REFRESH;
  if (stale || missed) {
    try {
      const res = await fetch(`${env.SITE_URL}/recipes.json`);
      if (!res.ok) throw new Error("status " + res.status);
      const list = await res.json();
      slugCache = { slugs: new Set(list.map((r) => r.slug).filter(isSlug)), at: now, tried: now };
    } catch {
      if (!slugCache.slugs) throw fail(503, "unavailable");
      slugCache.tried = now;
    }
  }
  return slugCache.slugs.has(slug);
}

async function requireSlug(env, slug) {
  if (!isSlug(slug) || !(await knownSlug(env, slug))) throw fail(404, "not-found");
}

async function isAdmin(request, env) {
  const m = /^Bearer (.+)$/.exec(request.headers.get("Authorization") || "");
  if (!m || !env.ADMIN_TOKEN) return false;
  const [a, b] = await Promise.all([sha256Hex(m[1]), sha256Hex(env.ADMIN_TOKEN)]);
  return a === b;
}

function shape(row, photos, request, mine) {
  return {
    id: row.id,
    name: row.name,
    text: row.text,
    stars: row.stars,
    lang: row.lang,
    createdAt: row.created_at,
    photos: photos.map((p) => ({
      url: new URL("/photos/" + p.r2_key, request.url).href,
      width: p.width,
      height: p.height,
    })),
    mine,
  };
}

async function listRoute(request, env, slug) {
  await requireSlug(env, slug);
  const before = new URL(request.url).searchParams.get("before");
  if (before !== null && !ULID_RE.test(before)) throw fail(400, "before");
  const me = request.headers.get("X-Visitor-Id");
  const { rows, next } = await listComments(env.DB, slug, { before: before || undefined, limit: PAGE });
  const rating = ratingFor(await ratingRows(env.DB, slug));
  const comments = rows.map((r) => shape(r, r.photos || [], request, !!me && me === r.visitor_id));
  return json({ rating, comments, next });
}

function parsePhotos(form) {
  const files = form.getAll("photo");
  if (files.some((f) => typeof f === "string")) throw fail(400, "photos");
  let sizes = [];
  if (files.length) {
    try {
      sizes = JSON.parse(form.get("photoSizes"));
    } catch {
      throw fail(400, "photos");
    }
    const okDim = (n) => Number.isInteger(n) && n > 0 && n <= MAX_DIM;
    if (
      !Array.isArray(sizes) || sizes.length !== files.length ||
      !sizes.every((s) => Array.isArray(s) && s.length === 2 && okDim(s[0]) && okDim(s[1]))
    ) throw fail(400, "photos");
  }
  return { files, sizes };
}

async function postRoute(request, env, slug) {
  await requireSlug(env, slug);
  const rawLen = request.headers.get("Content-Length");
  if (rawLen === null) throw fail(411, "length-required");
  if (!/^\d+$/.test(rawLen.trim())) throw fail(400, "length");
  if (Number(rawLen) > MAX_REQUEST) throw fail(413, "too-large");

  let form;
  try {
    form = await request.formData();
  } catch {
    throw fail(400, "form");
  }
  if (String(form.get("website") ?? "") !== "") throw fail(400, "honeypot");

  const visitorId = String(form.get("visitorId") ?? "");
  const visitorKey = String(form.get("visitorKey") ?? "");
  if (!UUID.test(visitorId) || !KEY_RE.test(visitorKey)) throw fail(400, "visitor");

  const { files, sizes } = parsePhotos(form);
  const fields = Object.fromEntries(["name", "text", "stars", "lang"].map((k) => [k, form.get(k)]));
  for (const k of Object.keys(fields)) if (typeof fields[k] !== "string" && fields[k] !== null) throw fail(400, k);
  const v = validateComment(fields, files.length);
  if (!v.ok) throw fail(400, v.error);

  const photoBytes = [];
  for (const f of files) {
    if (f.size > MAX_PHOTO) throw fail(413, "photo-too-large");
    const bytes = new Uint8Array(await f.arrayBuffer());
    const type = sniffImage(bytes);
    if (!type) throw fail(415, "unsupported-type");
    photoBytes.push({ bytes, type });
  }

  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (env.TURNSTILE_SECRET) {
    if (!(await verifyTurnstile(env.TURNSTILE_SECRET, form.get("turnstile"), ip))) throw fail(403, "turnstile");
  }

  const keyHash = await sha256Hex(visitorKey);
  const existing = await getVisitor(env.DB, visitorId);
  if (existing && existing.key_hash !== keyHash) throw fail(403, "visitor-key");

  const now = Date.now();
  const vBucket = "v:" + visitorId;
  const ipBucket = "ip:" + (await hmacHex(env.IP_SALT, ipKey(ip)));
  if ((await countSince(env.DB, vBucket, new Date(now - 600000).toISOString())) >= 5) throw fail(429, "rate");
  if ((await countSince(env.DB, ipBucket, new Date(now - 86400000).toISOString())) >= 20) throw fail(429, "rate");

  const commentId = ulid(now);
  const photos = photoBytes.map((p, i) => {
    const id = ulid(now);
    const ext = p.type === "image/webp" ? "webp" : "jpg";
    return {
      id, r2Key: `photos/${commentId}/${id}.${ext}`, contentType: p.type,
      width: sizes[i][0], height: sizes[i][1], bytes: p.bytes.length, position: i,
    };
  });
  const keys = photos.map((p) => p.r2Key);
  try {
    for (let i = 0; i < photos.length; i++) {
      await env.PHOTOS.put(photos[i].r2Key, photoBytes[i].bytes, { httpMetadata: { contentType: photos[i].contentType } });
    }
    await createComment(env.DB, {
      visitor: { id: visitorId, keyHash, name: v.value.name, isNew: !existing },
      comment: { id: commentId, slug, ...v.value, createdAt: new Date(now).toISOString() },
      photos,
      rateBuckets: [vBucket, ipBucket],
    });
  } catch (e) {
    console.error("comment write failed", e);
    if (keys.length) {
      await env.PHOTOS.delete(keys).catch((e2) => console.error("photo cleanup failed", e2));
    }
    throw fail(500, "internal");
  }
  const row = {
    id: commentId, name: v.value.name, text: v.value.text, stars: v.value.stars,
    lang: v.value.lang, created_at: new Date(now).toISOString(),
  };
  return json(shape(row, photos.map((p) => ({ r2_key: p.r2Key, width: p.width, height: p.height })), request, true), 201);
}

async function deleteRoute(request, env, id) {
  const hasAuth = request.headers.has("Authorization");
  let by;
  if (hasAuth) {
    if (!(await isAdmin(request, env))) throw fail(401, "unauthorized");
    by = "admin";
  }
  const row = ULID_RE.test(id) ? await getComment(env.DB, id) : null;
  if (!row || row.deleted_at) throw fail(404, "not-found");
  if (!by) {
    const vid = request.headers.get("X-Visitor-Id");
    const vkey = request.headers.get("X-Visitor-Key");
    if (!vid || !vkey) throw fail(401, "unauthorized");
    const visitor = await getVisitor(env.DB, row.visitor_id);
    if (vid !== row.visitor_id || !visitor || visitor.key_hash !== (await sha256Hex(vkey))) throw fail(403, "forbidden");
    by = "author";
  }
  const keys = await softDelete(env.DB, id, by);
  if (keys.length) await env.PHOTOS.delete(keys);
  return json({ ok: true });
}

// --- Owner media: the owner's photos and saved links on recipes -----------------
const mediaUrl = (key, request) => new URL("/photos/" + key, request.url).href;
function shapeMedia(row, request) {
  return row.kind === "photo"
    ? { id: row.id, url: mediaUrl(row.r2_key, request), thumb: mediaUrl(row.thumb_key || row.r2_key, request),
        width: row.width, height: row.height, title: row.title, createdAt: row.created_at }
    : { id: row.id, url: row.url, title: row.title, createdAt: row.created_at };
}

async function mediaListRoute(request, env, slug) {
  if (!isSlug(slug)) throw fail(404, "not-found");
  const rows = await listMedia(env.DB, slug);
  return json({
    photos: rows.filter((r) => r.kind === "photo").map((r) => shapeMedia(r, request)),
    links: rows.filter((r) => r.kind === "link").map((r) => shapeMedia(r, request)),
  }, 200, { "Cache-Control": "no-cache" });
}

async function coversRoute(request, env) {
  const out = {};
  for (const r of await coverRows(env.DB)) out[r.recipe_slug] = mediaUrl(r.thumb_key || r.r2_key, request);
  return json(out, 200, { "Cache-Control": "no-cache" });
}

async function imageFile(form, field, limit, required) {
  const f = form.get(field);
  if (f === null && !required) return null;
  if (f === null || typeof f === "string") throw fail(400, field);
  if (f.size > limit) throw fail(413, "photo-too-large");
  const bytes = new Uint8Array(await f.arrayBuffer());
  const type = sniffImage(bytes);
  if (!type) throw fail(415, "unsupported-type");
  return { bytes, type };
}

async function mediaPostRoute(request, env, slug) {
  if (!(await isAdmin(request, env))) throw fail(401, "unauthorized");
  await requireSlug(env, slug);
  const rawLen = request.headers.get("Content-Length");
  if (rawLen === null) throw fail(411, "length-required");
  if (!/^\d+$/.test(rawLen.trim())) throw fail(400, "length");
  if (Number(rawLen) > MAX_REQUEST) throw fail(413, "too-large");
  let form;
  try {
    form = await request.formData();
  } catch {
    throw fail(400, "form");
  }
  const title = cleanTitle(typeof form.get("title") === "string" ? form.get("title") : "");
  if (title === null) throw fail(400, "title");
  const now = Date.now();
  const id = ulid(now);
  const createdAt = new Date(now).toISOString();

  if (form.has("url")) {
    const url = cleanUrl(form.get("url"));
    if (!url) throw fail(400, "url");
    const row = { id, slug, kind: "link", url, title, createdAt };
    await insertMedia(env.DB, row);
    return json(shapeMedia({ ...row, recipe_slug: slug, created_at: createdAt }, request), 201);
  }

  const photo = await imageFile(form, "photo", MAX_PHOTO, true);
  const thumb = await imageFile(form, "thumb", MAX_THUMB, false);
  const dim = (k) => {
    const n = Number(form.get(k));
    if (!Number.isInteger(n) || n < 1 || n > MAX_DIM) throw fail(400, "photos");
    return n;
  };
  const width = dim("width"), height = dim("height");
  const ext = (t) => (t === "image/webp" ? "webp" : "jpg");
  const r2Key = `owner/${slug}/${id}.${ext(photo.type)}`;
  const thumbKey = thumb ? `owner/${slug}/${id}-s.${ext(thumb.type)}` : null;
  const keys = [r2Key, ...(thumbKey ? [thumbKey] : [])];
  try {
    await env.PHOTOS.put(r2Key, photo.bytes, { httpMetadata: { contentType: photo.type } });
    if (thumb) await env.PHOTOS.put(thumbKey, thumb.bytes, { httpMetadata: { contentType: thumb.type } });
    await insertMedia(env.DB, {
      id, slug, kind: "photo", r2Key, thumbKey, contentType: photo.type,
      width, height, bytes: photo.bytes.length, title, createdAt,
    });
  } catch (e) {
    console.error("owner photo write failed", e);
    await env.PHOTOS.delete(keys).catch((e2) => console.error("photo cleanup failed", e2));
    throw fail(500, "internal");
  }
  return json(shapeMedia({
    id, kind: "photo", r2_key: r2Key, thumb_key: thumbKey, width, height, title, created_at: createdAt,
  }, request), 201);
}

async function mediaDeleteRoute(request, env, id) {
  if (!(await isAdmin(request, env))) throw fail(401, "unauthorized");
  const row = ULID_RE.test(id) ? await getMedia(env.DB, id) : null;
  if (!row) throw fail(404, "not-found");
  await deleteMedia(env.DB, id);
  const keys = [row.r2_key, row.thumb_key].filter(Boolean);
  if (keys.length) await env.PHOTOS.delete(keys);
  return json({ ok: true });
}

async function exportRoute(request, env) {
  if (!(await isAdmin(request, env))) throw fail(401, "unauthorized");
  const q = new URL(request.url).searchParams;
  const table = q.get("table");
  if (!["visitors", "comments", "photos", "owner_media"].includes(table)) throw fail(400, "table");
  const after = q.get("after");
  if (after !== null && !/^\d+$/.test(after)) throw fail(400, "after");
  const limitRaw = q.get("limit");
  let limit = 500;
  if (limitRaw !== null) {
    const n = parseInt(limitRaw, 10);
    limit = Math.min(500, Math.max(1, Number.isFinite(n) ? n : 500));
  }
  return json(await exportPage(env.DB, table, after, limit), 200, { "Cache-Control": "no-store" });
}

async function ratingsRoute(env) {
  const by = new Map();
  for (const r of await allRatingRows(env.DB)) {
    if (!by.has(r.recipe_slug)) by.set(r.recipe_slug, []);
    by.get(r.recipe_slug).push(r);
  }
  const out = {};
  for (const [slug, rows] of by) out[slug] = ratingFor(rows);
  return json(out, 200, { "Cache-Control": "public, max-age=300" });
}

async function photoRoute(env, key) {
  if (!key.startsWith("photos/") && !key.startsWith("owner/")) throw fail(404, "not-found");
  const obj = await env.PHOTOS.get(key);
  if (!obj) throw fail(404, "not-found");
  return new Response(obj.body, {
    headers: {
      "Content-Type": obj.httpMetadata?.contentType || "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function allow(request, ...methods) {
  if (!methods.includes(request.method)) throw fail(405, "method-not-allowed");
}

async function route(request, env) {
  const { pathname } = new URL(request.url);
  let m;
  if ((m = /^\/api\/recipes\/([^/]+)\/comments$/.exec(pathname))) {
    allow(request, "GET", "POST");
    return request.method === "GET" ? listRoute(request, env, m[1]) : postRoute(request, env, m[1]);
  }
  if ((m = /^\/api\/comments\/([^/]+)$/.exec(pathname))) {
    allow(request, "DELETE");
    return deleteRoute(request, env, m[1]);
  }
  if ((m = /^\/api\/recipes\/([^/]+)\/media$/.exec(pathname))) {
    allow(request, "GET", "POST");
    return request.method === "GET" ? mediaListRoute(request, env, m[1]) : mediaPostRoute(request, env, m[1]);
  }
  if (pathname === "/api/media/covers") {
    allow(request, "GET");
    return coversRoute(request, env);
  }
  if ((m = /^\/api\/media\/([^/]+)$/.exec(pathname))) {
    allow(request, "DELETE");
    return mediaDeleteRoute(request, env, m[1]);
  }
  if (pathname === "/api/ratings") {
    allow(request, "GET");
    return ratingsRoute(env);
  }
  if (pathname === "/api/admin/check") {
    allow(request, "GET");
    if (!(await isAdmin(request, env))) throw fail(401, "unauthorized");
    return json({ ok: true });
  }
  if (pathname === "/api/admin/export") {
    allow(request, "GET");
    return exportRoute(request, env);
  }
  if (pathname.startsWith("/photos/")) {
    allow(request, "GET");
    let key;
    try { key = decodeURIComponent(pathname.slice(8)); } catch { throw fail(404, "not-found"); }
    return photoRoute(env, key);
  }
  throw fail(404, "not-found");
}

export default {
  async fetch(request, env, ctx) {
    let res;
    if (request.method === "OPTIONS") {
      res = new Response(null, { status: 204 });
    } else {
      try {
        res = await route(request, env);
      } catch (e) {
        if (!(e instanceof HttpError)) console.error("unhandled error", e);
        res = e instanceof HttpError ? json({ error: e.code }, e.status) : json({ error: "internal" }, 500);
      }
    }
    return withCors(res, request, env);
  },
};
