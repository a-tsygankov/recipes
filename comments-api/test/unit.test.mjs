import test from "node:test";
import assert from "node:assert/strict";
import { cleanText, validateComment, sniffImage } from "../src/validate.js";
import { ratingFor } from "../src/rating.js";
import { ulid } from "../src/ids.js";
import { sha256Hex, hmacHex, isSlug, ipKey } from "../src/crypto.js";

const base = { name: "Anna", text: "", stars: "", lang: "en" };

test("validateComment accepts Cyrillic+emoji name and parses stars", () => {
  const r = validateComment({ name: "Андрей 🍋", text: "", stars: "5", lang: "ru" }, 0);
  assert.equal(r.ok, true);
  assert.equal(r.value.stars, 5);
  assert.equal(r.value.name, "Андрей 🍋");
  assert.equal(r.value.lang, "ru");
});

test("validateComment name limits are in code points", () => {
  assert.equal(validateComment({ ...base, stars: "5", name: "🍋".repeat(40) }, 0).ok, true);
  assert.deepEqual(validateComment({ ...base, stars: "5", name: "🍋".repeat(41) }, 0), { ok: false, error: "name" });
  assert.deepEqual(validateComment({ ...base, stars: "5", name: "   " }, 0), { ok: false, error: "name" });
});

test("validateComment text limit is 2000 code points", () => {
  assert.equal(validateComment({ ...base, text: "🍋".repeat(2000) }, 0).ok, true);
  assert.deepEqual(validateComment({ ...base, text: "🍋".repeat(2001) }, 0), { ok: false, error: "text" });
});

test("validateComment stars must be an integer 1-5", () => {
  for (const s of ["0", "6", "4.5"]) {
    assert.deepEqual(validateComment({ ...base, text: "x", stars: s }, 0), { ok: false, error: "stars" }, s);
  }
  assert.equal(validateComment({ ...base, text: "x", stars: "" }, 0).value.stars, null);
});

test("validateComment lang must be ru or en", () => {
  assert.deepEqual(validateComment({ ...base, text: "x", lang: "de" }, 0), { ok: false, error: "lang" });
});

test("validateComment needs stars, text or a photo; at most 4 photos", () => {
  assert.deepEqual(validateComment({ ...base, text: "  " }, 0), { ok: false, error: "empty" });
  assert.equal(validateComment({ ...base, text: "  " }, 1).ok, true);
  assert.deepEqual(validateComment({ ...base, text: "x" }, 5), { ok: false, error: "photos" });
  assert.equal(validateComment({ ...base, text: "x" }, 4).ok, true);
});

test("cleanText trims, strips control chars, normalizes newlines", () => {
  assert.equal(cleanText("a\u0000b\r\nc "), "ab\nc");
});

test("sniffImage recognizes JPEG and WebP only", () => {
  assert.equal(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10])), "image/jpeg");
  const webp = new TextEncoder().encode("RIFF\u0001\u0002\u0003\u0004WEBPVP8 ");
  assert.equal(sniffImage(webp), "image/webp");
  assert.equal(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), null);
  assert.equal(sniffImage(new Uint8Array([])), null);
});

const row = (visitor_id, stars, created_at, deleted_at = null) => ({ visitor_id, stars, created_at, deleted_at });

test("ratingFor uses each visitor's latest non-deleted starred row", () => {
  assert.deepEqual(ratingFor([row("A", 5, 1), row("A", 3, 2)]), { avg: 3, count: 1 });
  assert.deepEqual(ratingFor([row("A", 5, 1), row("A", 3, 2, 9)]), { avg: 5, count: 1 });
  assert.deepEqual(ratingFor([row("A", 5, 1), row("A", null, 2)]), { avg: 5, count: 1 });
  assert.deepEqual(ratingFor([]), { avg: null, count: 0 });
  assert.deepEqual(ratingFor([row("A", 5, 1), row("B", 4, 1), row("C", 4, 1)]), { avg: 4.3, count: 3 });
});

test("ulid is 26 chars, Crockford, time-sortable", () => {
  const id = ulid();
  assert.equal(id.length, 26);
  assert.match(id, /^[0-9A-HJKMNP-TV-Z]{26}$/);
  assert.ok(ulid(1000) < ulid(2000));
});

test("sha256Hex, hmacHex, isSlug", async () => {
  assert.equal(await sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.equal(
    await hmacHex("key", "The quick brown fox jumps over the lazy dog"),
    "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8",
  );
  assert.equal(isSlug("anise-infusion"), true);
  assert.equal(isSlug("Bad"), false);
  assert.equal(isSlug(""), false);
  assert.equal(isSlug("a".repeat(61)), false);
});

test("cleanText and validateComment drop zero-width and bidi control characters", () => {
  assert.equal(cleanText("a​b‮c﻿d⁠e⁦f⁩"), "abcdef");
  assert.deepEqual(validateComment({ ...base, stars: "5", name: "​" }, 0), { ok: false, error: "name" });
  assert.deepEqual(validateComment({ ...base, stars: "5", name: " ‏‪ " }, 0), { ok: false, error: "name" });
});

test("text keeps ZWJ emoji and joiners; names keep a ZWJ only inside an emoji", () => {
  const chef = "👩‍🍳", family = "👨‍👩‍👧", rainbow = "🏳️‍🌈", skin = "👩🏽‍🍳";
  for (const e of [chef, family, rainbow, skin]) {
    assert.equal(cleanText(`Готовила ${e} вкусно`), `Готовила ${e} вкусно`);
    assert.equal(validateComment({ ...base, stars: "5", name: `Аня ${e}`, text: e }, 0).value.name, `Аня ${e}`);
    assert.equal(validateComment({ ...base, text: e }, 0).value.text, e);
  }
  assert.equal(cleanText("می‌خواهم"), "می‌خواهم");
  assert.equal(validateComment({ ...base, stars: "5", name: "Ad‍min" }, 0).value.name, "Admin");
  assert.equal(validateComment({ ...base, stars: "5", name: "Ad‌min" }, 0).value.name, "Admin");
  assert.equal(validateComment({ ...base, stars: "5", name: "👩‍x" }, 0).value.name, "👩x");
  assert.deepEqual(validateComment({ ...base, stars: "5", name: "‍‌" }, 0), { ok: false, error: "name" });
});

test("ipKey keeps IPv4, reduces IPv6 to its /64, unwraps IPv4-mapped", () => {
  assert.equal(ipKey("203.0.113.5"), "203.0.113.5");
  assert.equal(ipKey("unknown"), "unknown");
  assert.equal(ipKey("2001:db8:1:2:aaaa::1"), ipKey("2001:0db8:0001:0002:ffff:ffff:ffff:ffff"));
  assert.equal(ipKey("2001:DB8:1:2::1"), "2001:0db8:0001:0002");
  assert.notEqual(ipKey("2001:db8:1:2::1"), ipKey("2001:db8:1:3::1"));
  assert.equal(ipKey("::ffff:203.0.113.5"), "203.0.113.5");
  assert.equal(ipKey("::1"), "0000:0000:0000:0000");
  assert.equal(ipKey("2001:db8::"), "2001:0db8:0000:0000");
  assert.equal(ipKey("fe80::1%eth0"), "fe80:0000:0000:0000");
});
