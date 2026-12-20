// The owner's photos and links (admin writes, public reads).
import test from "node:test";
import assert from "node:assert/strict";
import worker, { resetSlugCache } from "../src/index.js";
import { cleanUrl, cleanTitle } from "../src/media.js";
import { fakeD1, fakeR2 } from "./fakes.mjs";

const ADMIN = "admin-token-for-tests";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 1, 2]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]);
const env = () => ({ DB: fakeD1(), PHOTOS: fakeR2(), ADMIN_TOKEN: ADMIN, IP_SALT: "salt",
  ALLOWED_ORIGINS: "https://a-tsygankov.github.io", SITE_URL: "https://a-tsygankov.github.io/recipes" });

const realFetch = globalThis.fetch;
test.beforeEach(() => {
  resetSlugCache();
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/recipes.json")) return new Response(JSON.stringify([{ slug: "anise" }, { slug: "garlic-rice" }]));
    throw new Error("unexpected fetch " + url);
  };
});
test.after(() => { globalThis.fetch = realFetch; });

const call = async (e, method, path, { form, token = ADMIN } = {}) => {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  let body;
  if (form) {
    const res = new Response(form);
    headers["Content-Type"] = res.headers.get("content-type");
    body = new Uint8Array(await res.arrayBuffer());
    headers["Content-Length"] = String(body.length);
  }
  const res = await worker.fetch(new Request("https://api.test" + path, { method, body, headers }), e);
  return { status: res.status, body: res.headers.get("content-type")?.includes("json") ? await res.json() : null, res };
};
const fd = (fields, files = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  for (const [k, bytes] of Object.entries(files)) f.append(k, new Blob([bytes]), k + ".bin");
  return f;
};

test("cleanUrl keeps https links only", () => {
  assert.equal(cleanUrl(" https://www.instagram.com/reel/abc/ "), "https://www.instagram.com/reel/abc/");
  for (const bad of ["http://x.com", "javascript:alert(1)", "https://user:pw@x.com/", "https://localhost/", "", "x".repeat(10), "https://x.com/" + "a".repeat(2000)]) {
    assert.equal(cleanUrl(bad), null, bad);
  }
  assert.equal(cleanTitle("  Reel\u200B "), "Reel");
  assert.equal(cleanTitle("a".repeat(121)), null);
});

test("the owner adds a link and a photo; anyone reads them", async () => {
  const e = env();
  const link = await call(e, "POST", "/api/recipes/garlic-rice/media", { form: fd({ url: "https://www.instagram.com/reel/abc/", title: "Reel" }) });
  assert.equal(link.status, 201);
  assert.equal(link.body.url, "https://www.instagram.com/reel/abc/");
  const photo = await call(e, "POST", "/api/recipes/garlic-rice/media", { form: fd({ width: "1600", height: "1200" }, { photo: WEBP, thumb: JPEG }) });
  assert.equal(photo.status, 201);
  assert.match(photo.body.url, /^https:\/\/api\.test\/photos\/owner\/garlic-rice\/[0-9A-Z]{26}\.webp$/);
  assert.match(photo.body.thumb, /-s\.jpg$/);
  assert.equal(e.PHOTOS.keys().length, 2);

  const list = await call(e, "GET", "/api/recipes/garlic-rice/media", { token: null });
  assert.equal(list.status, 200);
  assert.equal(list.body.links.length, 1);
  assert.deepEqual(list.body.photos.map((p) => [p.width, p.height]), [[1600, 1200]]);
  const img = await worker.fetch(new Request(photo.body.url), e);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get("content-type"), "image/webp");

  const covers = await call(e, "GET", "/api/media/covers", { token: null });
  assert.deepEqual(covers.body, { "garlic-rice": photo.body.thumb });

  const del = await call(e, "DELETE", "/api/media/" + photo.body.id);
  assert.equal(del.status, 200);
  assert.equal(e.PHOTOS.keys().length, 0);
  assert.equal((await call(e, "GET", "/api/recipes/garlic-rice/media", { token: null })).body.photos.length, 0);
  assert.equal((await call(e, "DELETE", "/api/media/" + photo.body.id)).status, 404);
});

test("writes need the admin token", async () => {
  const e = env();
  const form = () => fd({ url: "https://youtu.be/x" });
  assert.equal((await call(e, "POST", "/api/recipes/anise/media", { form: form(), token: null })).status, 401);
  assert.equal((await call(e, "POST", "/api/recipes/anise/media", { form: form(), token: "wrong" })).status, 401);
  const ok = await call(e, "POST", "/api/recipes/anise/media", { form: form() });
  assert.equal(ok.status, 201);
  assert.equal((await call(e, "DELETE", "/api/media/" + ok.body.id, { token: null })).status, 401);
});

test("bad input is refused", async () => {
  const e = env();
  const post = (form, slug = "anise") => call(e, "POST", `/api/recipes/${slug}/media`, { form });
  assert.equal((await post(fd({ url: "http://x.com/" }))).status, 400);
  assert.equal((await post(fd({ url: "https://x.com/", title: "t".repeat(121) }))).status, 400);
  assert.equal((await post(fd({ url: "https://x.com/" }), "no-such-recipe")).status, 404);
  assert.equal((await post(fd({ width: "10", height: "10" }, { photo: PNG }))).status, 415);
  assert.equal((await post(fd({ width: "0", height: "10" }, { photo: JPEG }))).status, 400);
  assert.equal((await post(fd({ width: "10", height: "10" }))).status, 400);
  assert.equal((await post(fd({ width: "10", height: "10" }, { photo: new Uint8Array(1572865).fill(0xff) }))).status, 413);
  assert.equal(e.PHOTOS.keys().length, 0);
});

test("export includes owner media", async () => {
  const e = env();
  await call(e, "POST", "/api/recipes/anise/media", { form: fd({ url: "https://x.com/a" }) });
  const out = await call(e, "GET", "/api/admin/export?table=owner_media");
  assert.equal(out.status, 200);
  assert.equal(out.body.rows.length, 1);
  assert.equal(out.body.rows[0].url, "https://x.com/a");
});
