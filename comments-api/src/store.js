// D1 queries for the comments Worker. Timestamps come from the caller.

const DAY_MS = 24 * 3600 * 1000;

export async function getVisitor(db, id) {
  return db.prepare("SELECT id, key_hash, name FROM visitors WHERE id = ?").bind(id).first();
}

export async function getComment(db, id) {
  return db.prepare("SELECT * FROM comments WHERE id = ?").bind(id).first();
}

export async function createComment(db, { visitor, comment, photos, rateBuckets }) {
  const c = comment;
  const stmts = [
    db.prepare(
      `INSERT INTO visitors (id, key_hash, name, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, last_seen_at = excluded.last_seen_at`,
    ).bind(visitor.id, visitor.keyHash, visitor.name, c.createdAt, c.createdAt),
    db.prepare(
      `INSERT INTO comments (id, recipe_slug, visitor_id, name, text, stars, lang, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(c.id, c.slug, visitor.id, c.name, c.text, c.stars ?? null, c.lang, c.createdAt),
  ];
  for (const p of photos) {
    stmts.push(
      db.prepare(
        `INSERT INTO photos (id, comment_id, r2_key, content_type, width, height, bytes, position)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(p.id, c.id, p.r2Key, p.contentType, p.width, p.height, p.bytes, p.position),
    );
  }
  for (const b of rateBuckets) {
    stmts.push(db.prepare("INSERT INTO rate_events (bucket, at) VALUES (?, ?)").bind(b, c.createdAt));
  }
  const cutoff = new Date(Date.parse(c.createdAt) - DAY_MS).toISOString();
  stmts.push(db.prepare("DELETE FROM rate_events WHERE at < ?").bind(cutoff));
  await db.batch(stmts);
}

export async function listComments(db, slug, { before, limit = 20 } = {}) {
  const args = [slug];
  let sql = "SELECT * FROM comments WHERE recipe_slug = ? AND deleted_at IS NULL";
  if (before) {
    sql += " AND id < ?";
    args.push(before);
  }
  sql += " ORDER BY id DESC LIMIT ?";
  args.push(limit + 1);
  const { results } = await db.prepare(sql).bind(...args).all();
  const more = results.length > limit;
  const rows = more ? results.slice(0, limit) : results;
  if (rows.length) {
    const marks = rows.map(() => "?").join(",");
    const ph = await db
      .prepare(
        `SELECT comment_id, r2_key, width, height, position FROM photos
         WHERE comment_id IN (${marks}) ORDER BY position`,
      )
      .bind(...rows.map((r) => r.id))
      .all();
    const by = new Map();
    for (const p of ph.results) {
      if (!by.has(p.comment_id)) by.set(p.comment_id, []);
      by.get(p.comment_id).push({ r2_key: p.r2_key, width: p.width, height: p.height, position: p.position });
    }
    for (const r of rows) r.photos = by.get(r.id) || [];
  }
  return { rows, next: more ? rows[rows.length - 1].id : null };
}

export async function ratingRows(db, slug) {
  const { results } = await db
    .prepare(
      `SELECT visitor_id, stars, created_at, deleted_at FROM comments
       WHERE recipe_slug = ? AND stars IS NOT NULL AND deleted_at IS NULL
       ORDER BY created_at, id`,
    )
    .bind(slug)
    .all();
  return results;
}

export async function allRatingRows(db) {
  const { results } = await db
    .prepare(
      `SELECT recipe_slug, visitor_id, stars, created_at, deleted_at FROM comments
       WHERE stars IS NOT NULL AND deleted_at IS NULL
       ORDER BY created_at, id`,
    )
    .all();
  return results;
}

export async function countSince(db, bucket, isoSince) {
  const n = await db
    .prepare("SELECT COUNT(*) AS n FROM rate_events WHERE bucket = ? AND at >= ?")
    .bind(bucket, isoSince)
    .first("n");
  return Number(n);
}

export async function softDelete(db, commentId, by) {
  const { results } = await db.prepare("SELECT r2_key FROM photos WHERE comment_id = ?").bind(commentId).all();
  const now = new Date().toISOString();
  await db.batch([
    db.prepare("UPDATE comments SET deleted_at = ?, deleted_by = ? WHERE id = ?").bind(now, by, commentId),
    db.prepare("DELETE FROM photos WHERE comment_id = ?").bind(commentId),
  ]);
  return results.map((r) => r.r2_key);
}

const EXPORT_TABLES = new Set(["visitors", "comments", "photos", "owner_media"]);

export async function exportPage(db, table, after, limit) {
  if (!EXPORT_TABLES.has(table)) throw new Error("exportPage: table not allowed");
  const { results } = await db
    .prepare(`SELECT rowid AS _rowid, * FROM ${table} WHERE rowid > ? ORDER BY rowid LIMIT ?`)
    .bind(after == null ? 0 : Number(after), limit + 1)
    .all();
  const more = results.length > limit;
  const page = more ? results.slice(0, limit) : results;
  const next = more ? String(page[page.length - 1]._rowid) : null;
  const rows = page.map(({ _rowid, ...rest }) => rest);
  return { rows, next };
}
