import test from "node:test";
import assert from "node:assert/strict";
import worker, { resetSlugCache } from "../src/index.js";
import { fakeD1, fakeR2 } from "./fakes.mjs";

const ORIGIN = "https://a-tsygankov.github.io";
const KEY = "A".repeat(43);
const KEY2 = "B".repeat(43);
const V1 = "11111111-1111-4111-8111-111111111111";
const V2 = "22222222-2222-4222-8222-222222222222";
const ADMIN = "admin-token-for-tests";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]);

function makeEnv(over = {}) {
  return {
    DB: fakeD1(), PHOTOS: fakeR2(), ADMIN_TOKEN: ADMIN, IP_SALT: "salt",
    ALLOWED_ORIGINS: `${ORIGIN},http://localhost:8000`,
    SITE_URL: "https://a-tsygankov.github.io/recipes", ...over,
  };
}

const realFetch = globalThis.fetch;
let calls;
function stubFetch({ recipes = true, turnstile = true } = {}) {
  calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push(String(url));
    if (String(url).endsWith("/recipes.json")) {
      if (!recipes) throw new Error("network");
      return new Response(JSON.stringify([{ slug: "anise" }, { slug: "lemon" }]), { status: 200 });
    }
    if (String(url).includes("siteverify")) {
      return new Response(JSON.stringify({ success: turnstile }), { status: 200 });
    }
    throw new Error("unexpected fetch " + url);
  };
}
test.beforeEach(() => { resetSlugCache(); stubFetch(); });
test.after(() => { globalThis.fetch = realFetch; });

function form(over = {}, photos = [[JPEG, [800, 600]]]) {
  const fd = new FormData();
  const f = { visitorId: V1, visitorKey: KEY, name: "Anna", text: "nice", stars: "5", lang: "en", website: "", ...over };
  for (const [k, v] of Object.entries(f)) if (v !== null) fd.append(k, v);
  for (const [bytes] of photos) fd.append("photo", new Blob([bytes], { type: "image/jpeg" }), "p.jpg");
  if (photos.length && f.photoSizes === undefined) fd.append("photoSizes", JSON.stringify(photos.map((p) => p[1])));
  return fd;
}
async function rawPost(fd, headers, slug, lenHeader) {
  const res = new Response(fd);
  const type = res.headers.get("content-type");
  const bytes = new Uint8Array(await res.arrayBuffer());
  const h = { "CF-Connecting-IP": "1.2.3.4", "Content-Type": type, ...headers };
  if (lenHeader !== null && !("Content-Length" in h)) h["Content-Length"] = String(bytes.length);
  return { bytes, h, url: `https://api.test/api/recipes/${slug}/comments` };
}
const post = async (env, fd, headers = {}, slug = "anise") => {
  const { bytes, h, url } = await rawPost(fd, headers, slug);
  return worker.fetch(new Request(url, { method: "POST", body: bytes, headers: h }), env);
};
const list = (env, headers = {}, qs = "") =>
  worker.fetch(new Request(`https://api.test/api/recipes/anise/comments${qs}`, { headers }), env);
const del = (env, id, headers) => worker.fetch(new Request(`https://api.test/api/comments/${id}`, { method: "DELETE", headers }), env);
const author = (id = V1, key = KEY) => ({ "X-Visitor-Id": id, "X-Visitor-Key": key });
const admin = (t = ADMIN) => ({ Authorization: `Bearer ${t}` });

test("happy path: post, list, mine, photo, rating", async () => {
  const env = makeEnv();
  const r = await post(env, form());
  assert.equal(r.status, 201);
  const c = await r.json();
  assert.equal(c.mine, true);
  assert.equal(c.name, "Anna");
  assert.equal(c.stars, 5);
  assert.equal(c.photos.length, 1);
  assert.ok(!("visitor_id" in c) && !("visitorId" in c));

  const anon = await (await list(env)).json();
  assert.equal(anon.comments.length, 1);
  assert.equal(anon.comments[0].mine, false);
  assert.deepEqual(anon.rating, { avg: 5, count: 1 });
  assert.equal(anon.next, null);
  assert.ok(!JSON.stringify(anon).includes(V1));
  const mine = await (await list(env, { "X-Visitor-Id": V1 })).json();
  assert.equal(mine.comments[0].mine, true);

  const p = anon.comments[0].photos[0];
  assert.deepEqual([p.width, p.height], [800, 600]);
  assert.ok(p.url.startsWith("https://api.test/photos/photos/"));
  const pr = await worker.fetch(new Request(p.url), env);
  assert.equal(pr.status, 200);
  assert.equal(pr.headers.get("Cache-Control"), "public, max-age=31536000, immutable");
  assert.equal(pr.headers.get("Content-Type"), "image/jpeg");
  assert.equal(pr.headers.get("X-Content-Type-Options"), "nosniff");
  assert.deepEqual(new Uint8Array(await pr.arrayBuffer()), JPEG);

  const rr = await worker.fetch(new Request("https://api.test/api/ratings"), env);
  assert.deepEqual(await rr.json(), { anise: { avg: 5, count: 1 } });
  assert.equal(rr.headers.get("Cache-Control"), "public, max-age=300");
});

test("photo route rejects keys outside photos/ and missing objects", async () => {
  const env = makeEnv();
  assert.equal((await worker.fetch(new Request("https://api.test/photos/secret/x"), env)).status, 404);
  assert.equal((await worker.fetch(new Request("https://api.test/photos/photos/nope.webp"), env)).status, 404);
});

test("wrong key 403, unknown slug 404, honeypot 400, png 415", async () => {
  const env = makeEnv();
  assert.equal((await post(env, form())).status, 201);
  const r = await post(env, form({ visitorKey: KEY2 }));
  assert.equal(r.status, 403);
  assert.deepEqual(await r.json(), { error: "visitor-key" });
  assert.equal((await post(env, form(), {}, "nope")).status, 404);
  const h = await post(env, form({ website: "http://spam" }));
  assert.equal(h.status, 400);
  assert.deepEqual(await h.json(), { error: "honeypot" });
  assert.equal((await post(env, form({}, [[PNG, [10, 10]]]))).status, 415);
  assert.equal((await post(env, form({ visitorId: "not-a-uuid" }))).status, 400);
  assert.equal((await post(env, form({ visitorKey: "short" }))).status, 400);
  assert.equal((await post(env, form({ name: "" }))).status, 400);
});

test("Content-Length is required and must be numeric", async () => {
  const env = makeEnv();
  const { bytes, h, url } = await rawPost(form(), {}, "anise", null);
  const stream = () => new ReadableStream({ start(c) { c.enqueue(bytes); c.close(); } });
  const noLen = new Request(url, { method: "POST", body: stream(), headers: h, duplex: "half" });
  assert.equal(noLen.headers.get("content-length"), null);
  const r = await worker.fetch(noLen, env);
  assert.equal(r.status, 411);
  assert.deepEqual(await r.json(), { error: "length-required" });
  const bad = await post(env, form(), { "Content-Length": "abc" });
  assert.equal(bad.status, 400);
  assert.equal((await post(env, form(), { "Content-Length": "8388609" })).status, 413);
});

test("missing IP_SALT yields 500 and is logged", async () => {
  const env = makeEnv({ IP_SALT: undefined });
  const orig = console.error;
  const logged = [];
  console.error = (...a) => logged.push(a);
  try {
    const r = await post(env, form({}, []));
    assert.equal(r.status, 500);
    assert.deepEqual(await r.json(), { error: "internal" });
  } finally {
    console.error = orig;
  }
  assert.ok(logged.length >= 1);
});

test("photo dimension and size rules", async () => {
  const env = makeEnv();
  assert.equal((await post(env, form({}, [[JPEG, [0, 5]]]))).status, 400);
  assert.equal((await post(env, form({}, [[JPEG, [5000, 5]]]))).status, 400);
  assert.equal((await post(env, form({ photoSizes: "[[1,1],[2,2]]" }))).status, 400);
  assert.equal((await post(env, form({ photoSizes: "garbage" }))).status, 400);
  const big = new Uint8Array(1572865); big.set(JPEG);
  assert.equal((await post(env, form({}, [[big, [10, 10]]]))).status, 413);
  const r = await post(env, form(), { "Content-Length": String(9 * 1024 * 1024) });
  assert.equal(r.status, 413);
  assert.equal(env.PHOTOS.keys().length, 0);
});

test("6th post in 10 minutes is 429; rejected posts do not count", async () => {
  const env = makeEnv();
  for (let i = 0; i < 3; i++) assert.equal((await post(env, form({}, []))).status, 201);
  assert.equal((await post(env, form({}, [[PNG, [1, 1]]]))).status, 415);
  assert.equal((await post(env, form({ website: "x" }, []))).status, 400);
  for (let i = 0; i < 2; i++) assert.equal((await post(env, form({}, []))).status, 201);
  const r = await post(env, form({}, []));
  assert.equal(r.status, 429);
  assert.deepEqual(await r.json(), { error: "rate" });
  // another visitor from the same IP is still fine
  assert.equal((await post(env, form({ visitorId: V2 }, []))).status, 201);
});

test("per-IP daily limit is 20", async () => {
  const env = makeEnv();
  for (let i = 0; i < 20; i++) {
    const id = `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
    assert.equal((await post(env, form({ visitorId: id }, []))).status, 201);
  }
  assert.equal((await post(env, form({ visitorId: V2 }, []))).status, 429);
  assert.equal((await post(env, form({ visitorId: V2 }, []), { "CF-Connecting-IP": "9.9.9.9" })).status, 201);
});

test("author delete removes comment and R2 object; others rejected; admin ok", async () => {
  const env = makeEnv();
  const c = await (await post(env, form())).json();
  assert.equal(env.PHOTOS.keys().length, 1);
  assert.equal((await del(env, c.id, author(V2, KEY2))).status, 403);
  assert.equal((await del(env, c.id, author(V1, KEY2))).status, 403);
  assert.equal((await del(env, c.id, {})).status, 401);
  assert.equal((await del(env, c.id, admin("wrong"))).status, 401);
  assert.equal((await del(env, c.id, author())).status, 200);
  assert.equal((await (await list(env)).json()).comments.length, 0);
  assert.equal(env.PHOTOS.keys().length, 0);
  assert.equal((await del(env, c.id, author())).status, 404);

  const c2 = await (await post(env, form())).json();
  assert.equal((await del(env, c2.id, admin())).status, 200);
  assert.equal(env.PHOTOS.keys().length, 0);
  assert.equal((await del(env, "01ARZ3NDEKTSV4RRFFQ69G5FAV", admin())).status, 404);
});

test("admin check: 200 for the admin token, 401 otherwise, GET only, CORS for the site", async () => {
  const env = makeEnv();
  const check = (headers, method = "GET") => worker.fetch(new Request("https://api.test/api/admin/check", { method, headers }), env);
  const ok = await check({ ...admin(), Origin: ORIGIN });
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { ok: true });
  assert.equal(ok.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  assert.equal((await check(admin("wrong"))).status, 401);
  assert.equal((await check({})).status, 401);
  assert.equal((await check(admin(), "POST")).status, 405);
  assert.equal((await check(admin(), "DELETE")).status, 405);
});

test("admin calls are always 401 when ADMIN_TOKEN is unset", async () => {
  const env = makeEnv({ ADMIN_TOKEN: undefined });
  assert.equal((await worker.fetch(new Request("https://api.test/api/admin/check", { headers: { Authorization: "Bearer undefined" } }), env)).status, 401);
  const c = await (await post(env, form())).json();
  assert.equal((await del(env, c.id, { Authorization: "Bearer undefined" })).status, 401);
  assert.equal((await del(env, c.id, { Authorization: "Bearer " })).status, 401);
});

test("admin export", async () => {
  const env = makeEnv();
  await post(env, form({}, []));
  await post(env, form({ visitorId: V2, visitorKey: KEY2 }, []));
  const ex = (qs, h) => worker.fetch(new Request(`https://api.test/api/admin/export?${qs}`, { headers: h }), env);
  assert.equal((await ex("table=comments", {})).status, 401);
  assert.equal((await ex("table=comments", admin("nope"))).status, 401);
  const p1 = await (await ex("table=comments&limit=1", admin())).json();
  assert.equal(p1.rows.length, 1);
  assert.ok(p1.next);
  const p2 = await (await ex(`table=comments&limit=1&after=${p1.next}`, admin())).json();
  assert.equal(p2.rows.length, 1);
  assert.equal(p2.next, null);
  assert.equal((await ex("table=rate_events", admin())).status, 400);
  assert.equal((await ex("table=comments&after=1;drop", admin())).status, 400);
  assert.equal((await ex("table=visitors", admin())).status, 200);
});

test("turnstile only when TURNSTILE_SECRET is set", async () => {
  const env = makeEnv({ TURNSTILE_SECRET: "s" });
  stubFetch({ turnstile: false });
  const r = await post(env, form({ turnstile: "tok" }));
  assert.equal(r.status, 403);
  assert.deepEqual(await r.json(), { error: "turnstile" });
  stubFetch({ turnstile: true });
  assert.equal((await post(env, form({ turnstile: "tok" }))).status, 201);
  stubFetch();
  const plain = makeEnv();
  await post(plain, form());
  assert.ok(!calls.some((u) => u.includes("siteverify")));
});

test("CORS", async () => {
  const env = makeEnv();
  const ok = await list(env, { Origin: ORIGIN });
  assert.equal(ok.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  const bad = await list(env, { Origin: "https://evil.example" });
  assert.equal(bad.headers.get("Access-Control-Allow-Origin"), null);
  const pre = await worker.fetch(new Request("https://api.test/api/recipes/anise/comments", { method: "OPTIONS", headers: { Origin: ORIGIN } }), env);
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("Access-Control-Allow-Headers"), "Content-Type, X-Visitor-Id, X-Visitor-Key, Authorization");
  assert.equal(pre.headers.get("Access-Control-Allow-Methods"), "GET, POST, DELETE, OPTIONS");
  const err = await post(env, form(), { Origin: ORIGIN }, "nope");
  assert.equal(err.headers.get("Access-Control-Allow-Origin"), ORIGIN);
});

test("slug list: 503 without cache, stale cache kept", async () => {
  const env = makeEnv();
  stubFetch({ recipes: false });
  assert.equal((await post(env, form())).status, 503);
  stubFetch();
  assert.equal((await post(env, form())).status, 201);
  stubFetch({ recipes: false });
  assert.equal((await post(env, form({ visitorId: V2 }))).status, 201);
});

test("slug list: refresh failing after the TTL keeps the stale list", async () => {
  const env = makeEnv();
  const realNow = Date.now;
  let t = realNow();
  Date.now = () => t;
  try {
    assert.equal((await post(env, form({}, []))).status, 201);
    t += 2 * 3600 * 1000;
    stubFetch({ recipes: false });
    assert.equal((await post(env, form({ visitorId: V2 }, []))).status, 201);
    assert.ok(calls.some((u) => u.endsWith("/recipes.json")), "a refresh was attempted");
  } finally { Date.now = realNow; }
});

test("slug list: a miss refreshes at most once a minute", async () => {
  const env = makeEnv();
  const realNow = Date.now;
  let t = realNow();
  Date.now = () => t;
  const fetches = () => calls.filter((u) => u.endsWith("/recipes.json")).length;
  try {
    assert.equal((await list(env)).status, 200);
    assert.equal(fetches(), 1);
    const other = (slug) => worker.fetch(new Request(`https://api.test/api/recipes/${slug}/comments`), env);
    // newly published recipe: unknown now, known after the next refresh
    globalThis.fetch = async (url) => {
      calls.push(String(url));
      return new Response(JSON.stringify([{ slug: "anise" }, { slug: "fresh" }]), { status: 200 });
    };
    t += 10 * 1000;
    assert.equal((await other("fresh")).status, 404);
    assert.equal(fetches(), 1, "no refresh within a minute");
    t += 61 * 1000;
    assert.equal((await other("fresh")).status, 200);
    assert.equal(fetches(), 2);
    assert.equal((await other("nope")).status, 404);
    assert.equal(fetches(), 2, "second miss within a minute does not refetch");
  } finally { Date.now = realNow; }
});

test("per-IP limit counts an IPv6 /64 as one address", async () => {
  const env = makeEnv();
  for (let i = 0; i < 20; i++) {
    const id = `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
    const r = await post(env, form({ visitorId: id }, []), { "CF-Connecting-IP": `2001:db8:1:2:${i + 1}::${i + 1}` });
    assert.equal(r.status, 201);
  }
  assert.equal((await post(env, form({ visitorId: V2 }, []), { "CF-Connecting-IP": "2001:db8:1:2:ffff::1" })).status, 429);
  assert.equal((await post(env, form({ visitorId: V2 }, []), { "CF-Connecting-IP": "2001:db8:1:3::1" })).status, 201);
});

test("routing: 404 and 405, bad list params", async () => {
  const env = makeEnv();
  const g = (path, method = "GET") => worker.fetch(new Request("https://api.test" + path, { method }), env);
  const nf = await g("/nothing");
  assert.equal(nf.status, 404);
  assert.deepEqual(await nf.json(), { error: "not-found" });
  assert.equal((await g("/api/ratings", "POST")).status, 405);
  assert.equal((await g("/api/recipes/anise/comments", "DELETE")).status, 405);
  assert.equal((await list(env, {}, "?before=bad!")).status, 400);
  assert.equal((await list(env, {}, "?before=01ARZ3NDEKTSV4RRFFQ69G5FAV")).status, 200);
});

test("pagination: 20 per page with next cursor", async () => {
  const env = makeEnv();
  for (let i = 0; i < 21; i++) {
    const id = `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
    await post(env, form({ visitorId: id }, []), { "CF-Connecting-IP": `5.5.5.${i}` });
  }
  const p1 = await (await list(env)).json();
  assert.equal(p1.comments.length, 20);
  assert.ok(p1.next);
  const p2 = await (await list(env, {}, `?before=${p1.next}`)).json();
  assert.equal(p2.comments.length, 1);
});

test("text is stored literally, not interpreted", async () => {
  const env = makeEnv();
  const t = "<img src=x onerror=alert(1)>";
  const c = await (await post(env, form({ text: t }, []))).json();
  assert.equal(c.text, t);
});
