import test from "node:test";
import assert from "node:assert/strict";
import { fakeD1, fakeR2 } from "./fakes.mjs";
import {
  getVisitor, createComment, listComments, ratingRows, allRatingRows,
  countSince, softDelete, getComment, exportPage,
} from "../src/store.js";
import { ratingFor } from "../src/rating.js";
import { ulid } from "../src/ids.js";

const T0 = Date.parse("2026-12-09T10:00:00Z");
const iso = (n) => new Date(T0 + n * 1000).toISOString();

function input(over = {}) {
  const n = over.n ?? 0;
  const id = over.id ?? ulid(T0 + n * 1000);
  return {
    visitor: { id: over.vid ?? "v1", keyHash: "h1", name: over.name ?? "Anna", isNew: over.isNew ?? true },
    comment: { id, slug: over.slug ?? "lemon", name: over.name ?? "Anna", text: over.text ?? "hi",
      stars: over.stars === undefined ? 5 : over.stars, lang: "en", createdAt: iso(n) },
    photos: over.photos ?? [],
    rateBuckets: over.rateBuckets ?? ["v:" + (over.vid ?? "v1"), "ip:abc"],
  };
}
const photo = (cid, i) => ({ id: ulid(T0 + i), r2Key: `photos/${cid}/p${i}.webp`, contentType: "image/webp", width: 10, height: 20, bytes: 99, position: i });

test("create, list and rating round trip", async () => {
  const db = fakeD1();
  const inp = input({ photos: [] });
  inp.photos = [photo(inp.comment.id, 1), photo(inp.comment.id, 0)];
  await createComment(db, inp);
  assert.deepEqual(await getVisitor(db, "v1"), { id: "v1", key_hash: "h1", name: "Anna" });
  const { rows, next } = await listComments(db, "lemon", {});
  assert.equal(next, null);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].text, "hi");
  assert.deepEqual(rows[0].photos.map((p) => p.position), [0, 1]);
  assert.deepEqual(Object.keys(rows[0].photos[0]).sort(), ["height", "position", "r2_key", "width"]);
  assert.deepEqual(ratingFor(await ratingRows(db, "lemon")), { avg: 5, count: 1 });
  assert.equal((await allRatingRows(db))[0].recipe_slug, "lemon");
  assert.equal((await getComment(db, inp.comment.id)).id, inp.comment.id);
  assert.equal(await getVisitor(db, "nope"), null);
});

test("returning visitor updates name and last_seen_at; rate events counted", async () => {
  const db = fakeD1();
  await createComment(db, input({ n: 0 }));
  await createComment(db, input({ n: 5, name: "Anya", isNew: false }));
  assert.equal((await getVisitor(db, "v1")).name, "Anya");
  assert.equal(await countSince(db, "v:v1", iso(-1)), 2);
  assert.equal(await countSince(db, "v:v1", iso(3)), 1);
  assert.equal(await countSince(db, "ip:other", iso(-1)), 0);
});

test("old rate_events are pruned on create", async () => {
  const db = fakeD1();
  await createComment(db, input({ n: 0 }));
  await createComment(db, input({ n: 25 * 3600 }));
  assert.equal(await countSince(db, "ip:abc", iso(-1)), 1);
});

test("listComments pages by before", async () => {
  const db = fakeD1();
  for (let i = 0; i < 25; i++) await createComment(db, input({ n: i, text: "c" + i }));
  const p1 = await listComments(db, "lemon", {});
  assert.equal(p1.rows.length, 20);
  assert.equal(p1.rows[0].text, "c24");
  assert.equal(p1.next, p1.rows[19].id);
  const p2 = await listComments(db, "lemon", { before: p1.next });
  assert.equal(p2.rows.length, 5);
  assert.equal(p2.next, null);
  assert.equal(p2.rows[4].text, "c0");
  const exact = await listComments(db, "lemon", { limit: 5, before: p1.rows[4].id });
  assert.equal(exact.rows.length, 5);
  assert.ok(exact.next);
});

test("soft delete hides comment, rating and photo rows", async () => {
  const db = fakeD1();
  const a = input({ n: 0, vid: "v1" });
  a.photos = [photo(a.comment.id, 0)];
  await createComment(db, a);
  await createComment(db, input({ n: 1, vid: "v2", stars: 3 }));
  assert.deepEqual(ratingFor(await ratingRows(db, "lemon")), { avg: 4, count: 2 });
  const keys = await softDelete(db, a.comment.id, "author");
  assert.deepEqual(keys, [a.photos[0].r2Key]);
  const { rows } = await listComments(db, "lemon", {});
  assert.equal(rows.length, 1);
  assert.deepEqual(ratingFor(await ratingRows(db, "lemon")), { avg: 3, count: 1 });
  const c = await getComment(db, a.comment.id);
  assert.equal(c.deleted_by, "author");
  assert.ok(c.deleted_at);
  const photos = await exportPage(db, "photos", null, 10);
  assert.equal(photos.rows.length, 0);
});

test("a failing statement inside createComment leaves no rows", async () => {
  const db = fakeD1();
  const a = input({ n: 0 });
  await createComment(db, a);
  const dup = input({ n: 1, vid: "v9", id: a.comment.id });
  dup.photos = [photo(dup.comment.id, 0)];
  await assert.rejects(createComment(db, dup));
  assert.equal(await getVisitor(db, "v9"), null);
  assert.equal((await exportPage(db, "photos", null, 10)).rows.length, 0);
  assert.equal(await countSince(db, "v:v9", iso(-1)), 0);
});

test("exportPage pages by rowid and refuses other tables", async () => {
  const db = fakeD1();
  for (let i = 0; i < 3; i++) await createComment(db, input({ n: i, vid: "v" + i }));
  const p1 = await exportPage(db, "visitors", null, 2);
  assert.equal(p1.rows.length, 2);
  assert.equal(p1.next, "2");
  const p2 = await exportPage(db, "visitors", p1.next, 2);
  assert.equal(p2.rows.length, 1);
  assert.equal(p2.next, null);
  await assert.rejects(exportPage(db, "rate_events", null, 2));
  await assert.rejects(exportPage(db, "visitors; DROP TABLE comments", null, 2));
});

test("fakeR2 put/get/delete/keys", async () => {
  const r2 = fakeR2();
  await r2.put("a", new Uint8Array([1, 2, 3]), { httpMetadata: { contentType: "image/webp" } });
  await r2.put("b", new Blob([new Uint8Array([4])]));
  await r2.put("c", new Uint8Array([5]).buffer);
  assert.deepEqual(r2.keys().sort(), ["a", "b", "c"]);
  const o = await r2.get("a");
  assert.equal(o.size, 3);
  assert.equal(o.httpMetadata.contentType, "image/webp");
  assert.deepEqual([...new Uint8Array(await o.arrayBuffer())], [1, 2, 3]);
  assert.deepEqual([...new Uint8Array(await new Response(o.body).arrayBuffer())], [1, 2, 3]);
  assert.equal(await r2.get("zzz"), null);
  await r2.delete("a");
  await r2.delete(["b", "c"]);
  assert.deepEqual(r2.keys(), []);
});
