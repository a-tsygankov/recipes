// Serves the comments API for the browser tests: the real Worker code runs in
// this Node process on in-memory D1/R2 fakes behind a local HTTP server.
// A real server (not page.route) is used because Playwright cannot hand a
// routed handler the file parts of a multipart body in every engine
// (WebKit passes them empty), so photo uploads must travel as real requests.
import {createServer} from "node:http";
import worker, {resetSlugCache} from "../../comments-api/src/index.js";
import {fakeD1, fakeR2} from "../../comments-api/test/fakes.mjs";

const servers = new Set();

async function startApi(base) {
  const env = {
    DB: fakeD1(),
    PHOTOS: fakeR2(),
    ADMIN_TOKEN: "test-admin-token",
    IP_SALT: "test-salt",
    ALLOWED_ORIGINS: new URL(base).origin,
    SITE_URL: base.replace(/\/$/, ""),
  };
  resetSlugCache();
  const server = createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = Buffer.concat(chunks);
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (v != null) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
      headers.set("CF-Connecting-IP", "203.0.113.7");
      const init = {method: req.method, headers};
      if (body.length) init.body = body;
      const out = await worker.fetch(new Request("http://" + req.headers.host + req.url, init), env);
      res.writeHead(out.status, Object.fromEntries(out.headers));
      res.end(Buffer.from(await out.arrayBuffer()));
    } catch (e) {
      res.writeHead(500).end(String(e));
    }
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  servers.add(server);
  return "http://127.0.0.1:" + server.address().port;
}

// Points the page's config at a fresh API (empty database) and returns its URL.
export async function routeComments(page, {base}) {
  const api = await startApi(base);
  await page.route("**/config.json*", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({commentsApi: api, turnstileSiteKey: ""}),
  }));
  return api;
}

export async function closeCommentServers() {
  await Promise.all([...servers].map((s) => new Promise((ok) => s.close(ok))));
  servers.clear();
}
