// Own photos and links from the API (site/owner-media.mjs): only safe URLs survive.
import test from "node:test";
import assert from "node:assert/strict";
import {cleanMedia, httpsUrl, loadCovers} from "../site/owner-media.mjs";

const BASE = "https://api.example.dev";

test("photos must come from the API, links must be https", () => {
  const m = cleanMedia({
    photos: [
      {id: "A", url: BASE + "/photos/owner/x/A.webp", thumb: BASE + "/photos/owner/x/A-s.webp", width: 1600, height: 1200, title: "Mine"},
      {id: "B", url: "https://evil.example/photos/x.jpg"},
      {id: "C", url: "javascript:alert(1)"},
      {url: BASE + "/photos/owner/x/D.webp"},
    ],
    links: [
      {id: "L1", url: "https://www.instagram.com/reel/abc/", title: "Reel"},
      {id: "L2", url: "javascript:alert(1)"},
      {id: "L3", url: "http://example.com/"},
      "junk",
    ],
  }, BASE);
  assert.deepEqual(m.photos.map((p) => [p.id, p.thumb, p.w, p.kind]), [["A", BASE + "/photos/owner/x/A-s.webp", 1600, "own"]]);
  assert.deepEqual(m.links.map((l) => l.url), ["https://www.instagram.com/reel/abc/"]);
  assert.deepEqual(cleanMedia(null, BASE), {photos: [], links: []});
  assert.equal(httpsUrl("data:text/html,x"), null);
});

test("covers keep only API photo URLs and valid slugs", async () => {
  const fetchImpl = async (url) => String(url) === "./config.json"
    ? new Response(JSON.stringify({commentsApi: BASE + "/"}))
    : new Response(JSON.stringify({rice: BASE + "/photos/owner/rice/A-s.webp", bad: "https://evil.example/x.jpg", "Bad Slug": BASE + "/photos/y"}));
  assert.deepEqual(await loadCovers({fetchImpl}), {rice: BASE + "/photos/owner/rice/A-s.webp"});
  const off = async () => new Response(JSON.stringify({commentsApi: ""}));
  assert.deepEqual(await loadCovers({fetchImpl: off}), {});
});
