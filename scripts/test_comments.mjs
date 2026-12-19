// Pure parts of the comments module (site/comments.mjs); the DOM is covered by test_ui.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {cleanName as workerCleanName} from "../comments-api/src/validate.js";
import {
  loadVisitor, peekVisitor, saveName, toggleStar, fitWithin, encodeUnderLimit, draftError,
  ruPlural, ratingCountText, errorKey, formatDate, mountComments, sniffType,
  adminToken, setAdminToken, tapCounter, dropStrayJoiners,
} from "../site/comments.mjs";

test("sniffType reads the same JPEG and WebP signatures the Worker accepts", () => {
  const bytes = (...xs) => new Uint8Array(xs.flatMap((x) => typeof x === "string" ? [...x].map((c) => c.charCodeAt(0)) : [x]));
  assert.equal(sniffType(bytes(0xff, 0xd8, 0xff, 0xe0)), "image/jpeg");
  assert.equal(sniffType(bytes("RIFF", 0, 0, 0, 0, "WEBP")), "image/webp");
  assert.equal(sniffType(bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0)), null);
  assert.equal(sniffType(bytes("RIFF", 0, 0, 0, 0, "WAVE")), null);
  assert.equal(sniffType(new Uint8Array(0)), null);
});

const KEY = "infusion-visitor";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fake = (init) => {
  const m = new Map(init ? [[KEY, init]] : []);
  return {getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m};
};
const broken = {getItem() { throw new Error("SecurityError"); }, setItem() { throw new Error("SecurityError"); }};

test("loadVisitor creates and persists a visitor, then returns the same one", () => {
  const st = fake();
  const v = loadVisitor(st);
  assert.match(v.id, UUID);
  assert.match(v.key, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(v.name, "");
  assert.deepEqual(JSON.parse(st.m.get(KEY)), v);
  assert.deepEqual(loadVisitor(st), v);
});

test("loadVisitor keeps a stored visitor and replaces a malformed one", () => {
  const stored = {id: "0b5a1c1e-58d4-4e9f-9d3b-2f6a1c0e7d11", key: "A".repeat(43), name: "Андрей 🍋"};
  assert.deepEqual(loadVisitor(fake(JSON.stringify(stored))), stored);
  for (const bad of ["{", "null", JSON.stringify({id: "x", key: "y", name: ""})]) {
    const st = fake(bad);
    const v = loadVisitor(st);
    assert.match(v.id, UUID, bad);
    assert.deepEqual(JSON.parse(st.m.get(KEY)), v, bad);
  }
});

test("loadVisitor works when storage throws, with one visitor for the page's life", () => {
  const v = loadVisitor(broken);
  assert.match(v.id, UUID);
  assert.match(v.key, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(loadVisitor(broken), v);
  assert.doesNotThrow(() => saveName(broken, v, "Anna"));
  assert.equal(v.name, "Anna");
  assert.equal(loadVisitor(broken).name, "Anna");
});

test("saveName stores the name with the visitor", () => {
  const st = fake();
  const v = loadVisitor(st);
  saveName(st, v, "Андрей 🍋");
  assert.equal(JSON.parse(st.m.get(KEY)).name, "Андрей 🍋");
  assert.equal(loadVisitor(st).name, "Андрей 🍋");
});

test("toggleStar sets a star and clears it on a second tap", () => {
  assert.equal(toggleStar(null, 4), 4);
  assert.equal(toggleStar(4, 4), null);
  assert.equal(toggleStar(4, 2), 2);
});

test("fitWithin keeps the aspect ratio, never upscales, gives integers", () => {
  assert.deepEqual(fitWithin(4032, 3024), {width: 1600, height: 1200});
  assert.deepEqual(fitWithin(3024, 4032), {width: 1200, height: 1600});
  assert.deepEqual(fitWithin(800, 600), {width: 800, height: 600});
  assert.deepEqual(fitWithin(3000, 2001), {width: 1600, height: 1067});
  assert.deepEqual(fitWithin(10000, 3), {width: 1600, height: 1});
  assert.deepEqual(fitWithin(500, 400, 100), {width: 100, height: 80});
});

// A 12-megapixel photo: the WebP size drops with quality; only q <= 0.5 fits 1.5 MB.
const shrinking = (calls, kind = "image/webp") => async (type, quality) => {
  calls.push([type, quality]);
  return {type: type === "image/webp" ? kind : type, size: Math.round(quality * 3000000)};
};

test("encodeUnderLimit lowers quality until the blob fits", async () => {
  const calls = [];
  const blob = await encodeUnderLimit(shrinking(calls));
  assert.deepEqual(calls, [["image/webp", 0.8], ["image/webp", 0.7], ["image/webp", 0.6], ["image/webp", 0.5]]);
  assert.deepEqual(blob, {type: "image/webp", size: 1500000});
  const first = [];
  assert.equal((await encodeUnderLimit(shrinking(first), 5000000)).size, 2400000);
  assert.deepEqual(first, [["image/webp", 0.8]]);
});

test("encodeUnderLimit falls back to JPEG when WebP encoding is unsupported", async () => {
  const calls = [];
  const blob = await encodeUnderLimit(shrinking(calls, "image/png"));
  assert.equal(blob.type, "image/jpeg");
  assert.deepEqual(calls[0], ["image/webp", 0.8]);
  assert.deepEqual(calls.slice(1), [["image/jpeg", 0.8], ["image/jpeg", 0.7], ["image/jpeg", 0.6], ["image/jpeg", 0.5]]);
  const nulls = [];
  const fromNull = await encodeUnderLimit(async (type, q) => { nulls.push(type); return type === "image/webp" ? null : {type, size: 10}; });
  assert.equal(fromNull.type, "image/jpeg");
  assert.deepEqual(nulls, ["image/webp", "image/jpeg"]);
});

test("encodeUnderLimit rejects encode when the browser can encode neither WebP nor JPEG", async () => {
  await assert.rejects(encodeUnderLimit(async () => ({type: "image/png", size: 10})), {message: "encode"});
  await assert.rejects(encodeUnderLimit(async () => null), {message: "encode"});
});

test("encodeUnderLimit rejects too-large when even quality 0.4 does not fit", async () => {
  const calls = [];
  await assert.rejects(encodeUnderLimit(async (type, quality) => { calls.push(quality); return {type, size: 9e9}; }), {message: "too-large"});
  assert.deepEqual(calls, [0.8, 0.7, 0.6, 0.5, 0.4]);
});

test("draftError mirrors the server rules", () => {
  const ok = {name: "Anna", text: "", stars: 5, photos: []};
  assert.equal(draftError(ok), null);
  assert.equal(draftError({...ok, name: "Андрей 🍋"}), null);
  assert.equal(draftError({...ok, name: "🍋".repeat(40)}), null);
  assert.equal(draftError({...ok, name: "🍋".repeat(41)}), "name");
  assert.equal(draftError({...ok, name: "   "}), "name");
  assert.equal(draftError({...ok, name: "\u0007"}), "name");
  assert.equal(draftError({...ok, stars: null, text: "🍋".repeat(2000)}), null);
  assert.equal(draftError({...ok, stars: null, text: "🍋".repeat(2001)}), "text");
  assert.equal(draftError({...ok, stars: null, text: "  "}), "empty");
  assert.equal(draftError({...ok, stars: null, text: "  ", photos: [{}]}), null);
  assert.equal(draftError({...ok, stars: null, text: "x", photos: [{}, {}, {}, {}]}), null);
  assert.equal(draftError({...ok, stars: null, text: "x", photos: [{}, {}, {}, {}, {}]}), "photos");
  assert.equal(draftError({...ok, stars: null, text: "", photos: 1}), null);
});

test("ruPlural picks оценка / оценки / оценок", () => {
  const forms = (n) => n + " " + ruPlural(n, "оценка", "оценки", "оценок");
  assert.deepEqual([1, 2, 5, 11, 21, 22, 12, 14, 111, 104, 0].map(forms),
    ["1 оценка", "2 оценки", "5 оценок", "11 оценок", "21 оценка", "22 оценки", "12 оценок", "14 оценок", "111 оценок", "104 оценки", "0 оценок"]);
});

test("ratingCountText uses the page language's plural forms", () => {
  const strings = {
    ru: {ratingCountOne: "{n} оценка", ratingCountFew: "{n} оценки", ratingCount: "{n} оценок"},
    en: {ratingCountOne: "{n} rating", ratingCountFew: "{n} ratings", ratingCount: "{n} ratings"},
  };
  const ru = (k) => strings.ru[k], en = (k) => strings.en[k];
  assert.deepEqual([1, 2, 5, 11, 21, 22].map((n) => ratingCountText(n, "ru", ru)),
    ["1 оценка", "2 оценки", "5 оценок", "11 оценок", "21 оценка", "22 оценки"]);
  assert.deepEqual([1, 2, 21].map((n) => ratingCountText(n, "en", en)), ["1 rating", "2 ratings", "21 ratings"]);
});

test("errorKey maps API failures to messages", () => {
  assert.equal(errorKey(429, "rate"), "errRate");
  assert.equal(errorKey(400, "name"), "errName");
  assert.equal(errorKey(400, "text"), "errText");
  assert.equal(errorKey(400, "empty"), "errEmpty");
  assert.equal(errorKey(400, "photos"), "errPhotos");
  assert.equal(errorKey(413, "photo-too-large"), "errPhoto");
  assert.equal(errorKey(415, "unsupported-type"), "errPhoto");
  for (const [s, c] of [[400, "honeypot"], [403, "visitor-key"], [500, "internal"], [0, "network"]]) assert.equal(errorKey(s, c), "errSend");
});

test("formatDate shows day and month, and the year only when it is not the current one", () => {
  const now = new Date("2026-12-09T12:00:00Z");
  assert.equal(formatDate("2026-12-03T10:00:00Z", "en", now), new Intl.DateTimeFormat("en", {day: "numeric", month: "short"}).format(new Date("2026-12-03T10:00:00Z")));
  assert.match(formatDate("2026-12-03T10:00:00Z", "ru", now), /^3 дек/);
  assert.doesNotMatch(formatDate("2026-12-03T10:00:00Z", "ru", now), /2026/);
  assert.match(formatDate("2025-06-01T10:00:00Z", "ru", now), /2025/);
});

test("mountComments renders nothing without an API address or config", async () => {
  // Any DOM access would throw: there is no document in Node and the container has no methods.
  const container = {};
  const base = {slug: "cherry", lang: "ru", t: (k) => k, storage: fake()};
  const reply = (body, ok = true) => async () => ({ok, status: ok ? 200 : 404, json: async () => body});
  const urls = [];
  await mountComments(container, {...base, fetchImpl: async (u) => { urls.push(u); return reply({commentsApi: "", turnstileSiteKey: ""})(); }});
  assert.match(urls[0], /^\.\/config\.json/);
  assert.equal(urls.length, 1);
  await mountComments(container, {...base, fetchImpl: reply({}, false)});
  await mountComments(container, {...base, fetchImpl: async () => { throw new TypeError("offline"); }});
  await mountComments(container, {...base, fetchImpl: async () => ({ok: true, status: 200, json: async () => { throw new SyntaxError("bad"); }})});
  assert.deepEqual(container, {});
});

// --- mountComments with a minimal fake DOM -----------------------------------------
// Just enough of the DOM for comments.mjs: elements, text, attributes, events, simple selectors.
class FakeNode {
  constructor() { this.parentNode = null; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n.connected === true; }
  detach() { if (this.parentNode) { const k = this.parentNode.childNodes; k.splice(k.indexOf(this), 1); this.parentNode = null; } }
  remove() { this.detach(); }
}
class FakeText extends FakeNode {
  constructor(s) { super(); this.data = String(s); }
  get textContent() { return this.data; }
}
class FakeElement extends FakeNode {
  constructor(tag) { super(); this.tagName = tag.toUpperCase(); this.attrs = new Map(); this.childNodes = []; this.listeners = {}; this.dataset = {}; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); if (k.startsWith("data-")) this.dataset[k.slice(5)] = String(v); }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  removeAttribute(k) { this.attrs.delete(k); }
  get hidden() { return this.attrs.has("hidden"); }
  set hidden(v) { if (v) this.attrs.set("hidden", ""); else this.attrs.delete("hidden"); }
  get children() { return this.childNodes.filter((n) => n instanceof FakeElement); }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(""); }
  set textContent(v) { this.replaceChildren(String(v)); }
  adopt(xs) { return xs.map((x) => { const n = typeof x === "string" ? new FakeText(x) : x; n.detach(); n.parentNode = this; return n; }); }
  append(...xs) { this.childNodes.push(...this.adopt(xs)); }
  prepend(...xs) { this.childNodes.unshift(...this.adopt(xs)); }
  replaceChildren(...xs) { for (const n of [...this.childNodes]) n.detach(); this.append(...xs); }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  dispatch(type) {
    const e = {type, target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }};
    for (let n = this; n; n = n.parentNode) for (const fn of n.listeners?.[type] ?? []) fn(e);
  }
  matches(sel) {
    const m = /^([a-z]*)((?:[#.][\w-]+)*)((?:\[[\w-]+(?:="[^"]*")?\])*)$/i.exec(sel);
    if (!m) throw new Error("unsupported selector " + sel);
    if (m[1] && m[1].toUpperCase() !== this.tagName) return false;
    for (const [, kind, name] of m[2].matchAll(/([#.])([\w-]+)/g)) {
      if (kind === "#" ? this.getAttribute("id") !== name : !(this.getAttribute("class") || "").split(" ").includes(name)) return false;
    }
    for (const [, name, val] of m[3].matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)) {
      if (!this.attrs.has(name) || (val !== undefined && this.attrs.get(name) !== val)) return false;
    }
    return true;
  }
  closest(sel) { for (let n = this; n instanceof FakeElement; n = n.parentNode) if (n.matches(sel)) return n; return null; }
  querySelectorAll(sel) {
    const parts = sel.trim().split(/\s+/), out = [];
    const above = (el, rest) => {
      let i = rest.length - 1;
      for (let n = el.parentNode; n && i >= 0 && n !== this.parentNode; n = n.parentNode) if (n instanceof FakeElement && n.matches(rest[i])) i--;
      return i < 0;
    };
    const walk = (el) => { for (const c of el.children) { if (c.matches(parts.at(-1)) && above(c, parts.slice(0, -1))) out.push(c); walk(c); } };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
}

const API = "https://api.test";
const respond = (body, status = 200) => ({ok: status >= 200 && status < 300, status, json: async () => {
  if (typeof body === "string") throw new SyntaxError("Unexpected token");
  return body;
}});
const goodComment = {id: "01J00000000000000000000001", name: "Мария", text: "вкусно", stars: 4, lang: "ru",
  createdAt: "2026-12-01T10:00:00Z", photos: [], mine: false};
const settle = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); };

// Mounts into a connected fake root. `page` is the GET body (a string means non-JSON), or
// `pages` gives one body per GET in order; `post` is the POST body.
async function mount({page, post = null, pages = [], storage = fake(), onFetch = null}) {
  const prevDoc = globalThis.document, prevWarn = console.warn;
  globalThis.document = {createElement: (tag) => new FakeElement(tag), head: new FakeElement("head")};
  console.warn = () => {};
  const calls = [];
  const fetchImpl = async (url, opts = {}) => {
    calls.push({url, method: opts.method || "GET", body: opts.body, headers: opts.headers, signal: opts.signal});
    if (url.startsWith("./config.json")) return respond({commentsApi: API, turnstileSiteKey: ""});
    const custom = onFetch && await onFetch(url, opts);
    if (custom) return custom;
    if (opts.method === "POST") return respond(post ?? {...goodComment, id: "01J00000000000000000000009", mine: true}, 201);
    return respond(pages.length ? pages.shift() : page);
  };
  const root = new FakeElement("div");
  root.connected = true;
  const restore = () => { globalThis.document = prevDoc; console.warn = prevWarn; };
  try {
    await mountComments(root, {slug: "mandarin", lang: "ru", t: (k) => k, storage, fetchImpl});
  } catch (e) { restore(); throw e; }
  return {root, calls, restore, $: (s) => root.querySelector(s), $$: (s) => root.querySelectorAll(s)};
}

test("mountComments shows the quiet line when the first page is not JSON", async () => {
  const m = await mount({page: "<html>oops</html>"});
  try {
    assert.equal(m.$$(".comments").length, 1);
    assert.equal(m.$(".comments-unavailable").textContent, "commentsUnavailable");
    assert.equal(m.$("#comment-form"), null);
  } finally { m.restore(); }
});

test("mountComments shows the quiet line when the first page has no comments array", async () => {
  for (const page of [{rating: {avg: null, count: 0}, next: null}, {comments: "nope"}, null, [1, 2]]) {
    const m = await mount({page});
    try {
      assert.equal(m.$(".comments-unavailable")?.textContent, "commentsUnavailable", JSON.stringify(page));
      assert.equal(m.$("#comment-form"), null);
    } finally { m.restore(); }
  }
});

test("one malformed comment renders without breaking the list", async () => {
  const bad = {...goodComment, id: "01J00000000000000000000002", name: "Bad", text: "still here", createdAt: "not a date", stars: 9, photos: "x"};
  const m = await mount({page: {rating: {avg: "x", count: 3}, comments: [goodComment, bad, null], next: 42}});
  try {
    assert.notEqual(m.$("#comment-form"), null);
    const items = m.$$(".comment-list .comment");
    assert.equal(items.length, 2);
    assert.equal(items[1].querySelector(".comment-text").textContent, "still here");
    assert.equal(items[1].querySelector("time"), null);
    assert.equal(items[1].querySelector(".comment-score"), null);
    assert.equal(items[0].querySelector(".comment-score").textContent, "★★★★☆");
    assert.equal(m.$(".comments-rating").hidden, true);
    assert.equal(m.$("#comments-more").hidden, true);
  } finally { m.restore(); }
});

test("a created comment with a malformed POST body reloads the first page instead of erroring", async () => {
  const mineNow = {...goodComment, id: "01J00000000000000000000009", text: "мой", mine: true};
  const m = await mount({pages: [{rating: {avg: null, count: 0}, comments: [goodComment], next: null},
    {rating: {avg: 4, count: 1}, comments: [mineNow, goodComment], next: null}], post: "not json"});
  try {
    m.$("#comment-name").value = "Anna";
    m.$("#comment-text").value = "мой";
    m.$("#comment-form").dispatch("submit");
    await settle();
    assert.equal(m.calls.filter((c) => c.method === "POST").length, 1);
    assert.equal(m.$(".comment-error").textContent, "");
    assert.deepEqual(m.$$(".comment-list .comment").map((li) => li.querySelector(".comment-text").textContent), ["мой", "вкусно"]);
    assert.equal(m.$("#comment-text").value, "");
  } finally { m.restore(); }
});

test("a photo that fails while Send waits aborts the post and shows the photo error", async () => {
  const m = await mount({page: {rating: {avg: null, count: 0}, comments: [], next: null}});
  const prevBitmap = globalThis.createImageBitmap;
  globalThis.createImageBitmap = async () => { await new Promise((r) => setTimeout(r, 5)); throw new Error("decode"); };
  try {
    m.$("#comment-name").value = "Anna";
    m.$("#comment-text").value = "with a photo";
    const file = m.$("#comment-photos");
    file.files = [{name: "big.heic", type: "image/heic", size: 5e6}];
    file.dispatch("change");
    m.$("#comment-form").dispatch("submit");
    await new Promise((r) => setTimeout(r, 30));
    await settle();
    assert.equal(m.calls.filter((c) => c.method === "POST").length, 0, "nothing posted without the photo");
    assert.equal(m.$(".comment-error").textContent, "errPhoto");
    assert.equal(m.$("#comment-send").disabled, false);
    // The visitor has now seen the error: sending again posts the text alone.
    m.$("#comment-form").dispatch("submit");
    await settle();
    assert.equal(m.calls.filter((c) => c.method === "POST").length, 1);
  } finally { globalThis.createImageBitmap = prevBitmap; m.restore(); }
});

const emptyPage = {rating: {avg: null, count: 0}, comments: [], next: null};

test("peekVisitor reads a stored visitor and never creates one", () => {
  const st = fake();
  assert.equal(peekVisitor(st), null);
  assert.equal(st.m.has(KEY), false);
  const stored = {id: "11111111-1111-4111-8111-111111111111", key: "A".repeat(43), name: "Anna"};
  assert.deepEqual(peekVisitor(fake(JSON.stringify(stored))), stored);
  assert.equal(peekVisitor(fake("{not json")), null);
  assert.equal(peekVisitor(fake(JSON.stringify({id: "x", key: "y"}))), null);
  assert.equal(peekVisitor(broken), null);
});

test("mounting creates no visitor and sends no X-Visitor-Id; a stored visitor is sent", async () => {
  const storage = fake();
  const m = await mount({page: emptyPage, storage});
  try {
    assert.equal(storage.m.has(KEY), false, "no identity for a reader");
    assert.equal(m.calls.filter((c) => c.url.startsWith(API)).every((c) => !c.headers || !("X-Visitor-Id" in c.headers)), true);
    assert.equal(m.$("#comment-name").value, "");
  } finally { m.restore(); }
  const stored = {id: "11111111-1111-4111-8111-111111111111", key: "A".repeat(43), name: "Anna"};
  const m2 = await mount({page: emptyPage, storage: fake(JSON.stringify(stored))});
  try {
    assert.equal(m2.calls.find((c) => c.url.startsWith(API)).headers["X-Visitor-Id"], stored.id);
    assert.equal(m2.$("#comment-name").value, "Anna");
  } finally { m2.restore(); }
});

test("the first comment creates the visitor", async () => {
  const storage = fake();
  const m = await mount({page: emptyPage, storage});
  try {
    m.$("#comment-name").value = "Anna";
    m.$("#comment-text").value = "hi";
    m.$("#comment-form").dispatch("submit");
    await settle();
    assert.equal(m.calls.filter((c) => c.method === "POST").length, 1);
    assert.match(JSON.parse(storage.m.get(KEY)).id, UUID);
  } finally { m.restore(); }
});

test("draftError ignores zero-width and bidi control characters", () => {
  assert.equal(draftError({name: "\u200B", text: "x", stars: 5, photos: 0}), "name");
  assert.equal(draftError({name: "\u202E\uFEFF\u2060", text: "", stars: 5, photos: 0}), "name");
  assert.equal(draftError({name: "Anna", text: "\u200B", stars: null, photos: 0}), "empty");
});

test("deleting a comment that is already gone (404) removes it quietly", async () => {
  const mine = {...goodComment, mine: true};
  const stored = {id: "11111111-1111-4111-8111-111111111111", key: "A".repeat(43), name: ""};
  const m = await mount({page: {rating: {avg: 4, count: 1}, comments: [mine], next: null}, storage: fake(JSON.stringify(stored)),
    onFetch: (url, opts) => (opts.method === "DELETE" ? respond({error: "not-found"}, 404) : null)});
  try {
    m.$(".comment-delete").dispatch("click");
    await settle();
    assert.equal(m.$$(".comment-list .comment").length, 0);
    assert.equal(m.$(".comment-error").textContent, "");
  } finally { m.restore(); }
});

test("deleting fails loudly on other errors and keeps the comment", async () => {
  const mine = {...goodComment, mine: true};
  const stored = {id: "11111111-1111-4111-8111-111111111111", key: "A".repeat(43), name: ""};
  const m = await mount({page: {rating: {avg: 4, count: 1}, comments: [mine], next: null}, storage: fake(JSON.stringify(stored)),
    onFetch: (url, opts) => (opts.method === "DELETE" ? respond({error: "forbidden"}, 403) : null)});
  try {
    m.$(".comment-delete").dispatch("click");
    await settle();
    assert.equal(m.$$(".comment-list .comment").length, 1);
    assert.equal(m.$(".comment-error").textContent, "errDelete");
  } finally { m.restore(); }
});

test("API calls carry a timeout signal, and a hanging API ends in the quiet line", async () => {
  const prevDoc = globalThis.document, prevWarn = console.warn, prevTimeout = AbortSignal.timeout;
  globalThis.document = {createElement: (tag) => new FakeElement(tag), head: new FakeElement("head")};
  console.warn = () => {};
  const asked = [];
  AbortSignal.timeout = (ms) => { asked.push(ms); const c = new AbortController(); setTimeout(() => c.abort(), 5); return c.signal; };
  const fetchImpl = (url, opts = {}) => {
    if (url.startsWith("./config.json")) return Promise.resolve(respond({commentsApi: API, turnstileSiteKey: ""}));
    return new Promise((_, reject) => opts.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
  };
  try {
    const root = new FakeElement("div");
    root.connected = true;
    await mountComments(root, {slug: "mandarin", lang: "ru", t: (k) => k, storage: fake(), fetchImpl});
    assert.deepEqual(asked, [8000]);
    assert.equal(root.querySelector(".comments-unavailable").textContent, "commentsUnavailable");
  } finally { AbortSignal.timeout = prevTimeout; globalThis.document = prevDoc; console.warn = prevWarn; }
});

test("several photos are processed one at a time", async () => {
  const m = await mount({page: emptyPage});
  const prevBitmap = globalThis.createImageBitmap;
  let active = 0, peak = 0, seen = 0;
  globalThis.createImageBitmap = async () => {
    seen++; active++; peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 5));
    active--;
    throw new Error("decode");
  };
  try {
    const file = m.$("#comment-photos");
    file.files = [{name: "a.jpg"}, {name: "b.jpg"}, {name: "c.jpg"}];
    file.dispatch("change");
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(seen, 3);
    assert.equal(peak, 1);
  } finally { globalThis.createImageBitmap = prevBitmap; m.restore(); }
});

test("draftError keeps ZWJ emoji: text and names made of them are not empty", () => {
  assert.equal(draftError({name: "👩‍🍳", text: "", stars: 5, photos: 0}), null);
  assert.equal(draftError({name: "Anna", text: "👨‍👩‍👧", stars: null, photos: 0}), null);
  assert.equal(draftError({name: "‍‌", text: "x", stars: 5, photos: 0}), "name");
});

test("name joiner cleaning matches the Worker without regex lookbehind (Safari < 16.4)", () => {
  const src = readFileSync(new URL("../site/comments.mjs", import.meta.url), "utf8");
  assert.ok(!/\(\?<[!=]/.test(src), "site/comments.mjs must not use lookbehind");
  const zwj = "\u200D", zwnj = "\u200C";
  for (const s of ["👩‍🍳", "👨‍👩‍👧", "🏳️‍🌈", "👩🏽‍🍳", `Ad${zwj}min`, `Ad${zwnj}min`, `👩${zwj}x`, `x${zwj}👩`,
    `${zwj}${zwnj}`, `👩${zwj}${zwj}🍳`, `${zwj}👩`, `👩${zwj}`, "Аня 👩‍🍳"]) {
    assert.equal(dropStrayJoiners(s), workerCleanName(s), JSON.stringify(s));
  }
});

test("adminToken round-trips through storage and survives storage that throws", () => {
  const s = fake();
  assert.equal(adminToken(s), null);
  setAdminToken(s, "tok");
  assert.equal(adminToken(s), "tok");
  setAdminToken(s, null);
  assert.equal(adminToken(s), null);
  assert.equal(adminToken(broken), null);
  setAdminToken(broken, "tok");
});

test("tapCounter fires on the third quick tap and follows the link after a short run", () => {
  let now = 0, pending = null;
  const timers = {setTimeout: (fn, ms) => (pending = {fn, at: now + ms}), clearTimeout: (t) => { if (t === pending) pending = null; }};
  const wait = (ms) => { now += ms; if (pending && pending.at <= now) { const {fn} = pending; pending = null; fn(); } };
  const log = [];
  const tap = tapCounter({onBurst: () => log.push("burst"), onShort: () => log.push("short"), timers});
  tap(); wait(200); tap(); wait(200); tap();
  assert.deepEqual(log, ["burst"]);
  wait(1000);
  assert.deepEqual(log, ["burst"], "a burst leaves no pending navigation");
  tap(); wait(500);
  assert.deepEqual(log, ["burst", "short"]);
  tap(); wait(200); tap(); wait(500);
  assert.deepEqual(log, ["burst", "short", "short"], "two taps then a pause follow the link once");
  tap(); wait(500); tap(); wait(200); tap();
  assert.deepEqual(log, ["burst", "short", "short", "short"], "a slow first tap does not count toward the next burst");
});

const ADMIN_PAGE = {rating: {avg: 4, count: 2}, comments: [goodComment, {...goodComment, id: "01J00000000000000000000002", mine: true}], next: null};
const VISITOR = JSON.stringify({id: "11111111-1111-4111-8111-111111111111", key: "A".repeat(43), name: ""});

test("without admin mode only the author's comment has a delete button", async () => {
  const m = await mount({page: ADMIN_PAGE, storage: fake(VISITOR)});
  try {
    const buttons = m.$$(".comment-list .comment").map((li) => !!li.querySelector(".comment-delete"));
    assert.deepEqual(buttons, [false, true]);
  } finally { m.restore(); }
});

test("admin mode puts a delete button on every comment and deletes with the admin token", async () => {
  const storage = fake(VISITOR);
  storage.setItem("infusion-admin", "admin-secret");
  const prevConfirm = globalThis.confirm, asked = [];
  globalThis.confirm = (q) => { asked.push(q); return asked.length > 1; };
  const m = await mount({page: ADMIN_PAGE, storage, onFetch: (url, opts) => (opts.method === "DELETE" ? respond({ok: true}) : null)});
  try {
    assert.equal(m.$$(".comment-list .comment-delete").length, 2);
    m.$(".comment-delete").dispatch("click");
    await settle();
    assert.equal(m.calls.filter((c) => c.method === "DELETE").length, 0, "a declined confirm sends nothing");
    m.$(".comment-delete").dispatch("click");
    await settle();
    const del = m.calls.find((c) => c.method === "DELETE");
    assert.equal(del.url, `${API}/api/comments/${goodComment.id}`);
    assert.deepEqual(del.headers, {Authorization: "Bearer admin-secret"});
    assert.equal(m.$$(".comment-list .comment").length, 1);
    assert.deepEqual(asked, ["confirmDelete", "confirmDelete"]);
  } finally { m.restore(); globalThis.confirm = prevConfirm; }
});

test("a rejected admin token leaves admin mode and keeps only the author's delete button", async () => {
  const storage = fake(VISITOR);
  storage.setItem("infusion-admin", "old-secret");
  const prevConfirm = globalThis.confirm;
  globalThis.confirm = () => true;
  const m = await mount({page: ADMIN_PAGE, storage, onFetch: (url, opts) => (opts.method === "DELETE" ? respond({error: "unauthorized"}, 401) : null)});
  try {
    m.$(".comment-delete").dispatch("click");
    await settle();
    assert.equal(adminToken(storage), null);
    assert.equal(m.$$(".comment-list .comment").length, 2);
    assert.deepEqual(m.$$(".comment-list .comment").map((li) => !!li.querySelector(".comment-delete")), [false, true]);
    assert.equal(m.$(".comment-error").textContent, "errAdminToken");
  } finally { m.restore(); globalThis.confirm = prevConfirm; }
});
