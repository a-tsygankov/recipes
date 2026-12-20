// The owner's photos and links on recipes (admin only to write, public to read).
import { cleanName } from "./validate.js";

export const MAX_TITLE = 120;
export const MAX_URL = 2000;

// A saved link: an absolute https URL without credentials, kept as the browser normalises it.
export function cleanUrl(raw) {
  const s = String(raw ?? "").trim();
  if (!s || s.length > MAX_URL) return null;
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || !u.hostname.includes(".")) return null;
  return u.href;
}

export function cleanTitle(raw) {
  const t = cleanName(raw);
  return [...t].length > MAX_TITLE ? null : t;
}

export async function listMedia(db, slug) {
  const { results } = await db
    .prepare("SELECT * FROM owner_media WHERE recipe_slug = ? ORDER BY id")
    .bind(slug)
    .all();
  return results;
}

export async function coverRows(db) {
  // The first photo of each recipe, by time.
  const { results } = await db
    .prepare(
      `SELECT recipe_slug, thumb_key, r2_key FROM owner_media m
       WHERE kind = 'photo' AND id = (SELECT MIN(id) FROM owner_media
         WHERE recipe_slug = m.recipe_slug AND kind = 'photo')`,
    )
    .all();
  return results;
}

export async function insertMedia(db, row) {
  await db
    .prepare(
      `INSERT INTO owner_media (id, recipe_slug, kind, r2_key, thumb_key, content_type, width, height, bytes, url, title, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(row.id, row.slug, row.kind, row.r2Key ?? null, row.thumbKey ?? null, row.contentType ?? null,
      row.width ?? null, row.height ?? null, row.bytes ?? null, row.url ?? null, row.title ?? "", row.createdAt)
    .run();
}

export async function getMedia(db, id) {
  return db.prepare("SELECT * FROM owner_media WHERE id = ?").bind(id).first();
}

export async function deleteMedia(db, id) {
  await db.prepare("DELETE FROM owner_media WHERE id = ?").bind(id).run();
}
