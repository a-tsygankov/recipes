// Answers the comments API inside Playwright: the real Worker code runs in
// this Node process on in-memory D1/R2 fakes, so the browser tests need no network.
import worker, {resetSlugCache} from "../../comments-api/src/index.js";
import {fakeD1, fakeR2} from "../../comments-api/test/fakes.mjs";

export async function routeComments(page, {api = "https://api.test", base} = {}) {
  const origin = new URL(base).origin;
  const env = {
    DB: fakeD1(),
    PHOTOS: fakeR2(),
    ADMIN_TOKEN: "test-admin-token",
    IP_SALT: "test-salt",
    ALLOWED_ORIGINS: origin,
    SITE_URL: base.replace(/\/$/, ""),
  };
  resetSlugCache();
  await page.route("**/config.json*", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({commentsApi: api, turnstileSiteKey: ""})
  }));
  await page.route(api + "/**", async route => {
    const r = route.request();
    const headers = new Headers(await r.allHeaders());
    headers.set("CF-Connecting-IP", "203.0.113.7");
    const body = r.postDataBuffer();
    const init = {method: r.method(), headers};
    if (body) {
      init.body = body;
      headers.set("Content-Length", String(body.length));
    }
    const res = await worker.fetch(new Request(r.url(), init), env);
    const out = {};
    res.headers.forEach((v, k) => { out[k] = v; });
    await route.fulfill({status: res.status, headers: out, body: Buffer.from(await res.arrayBuffer())});
  });
}
